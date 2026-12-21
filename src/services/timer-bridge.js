/**
 * i-Teacher Timer Localhost Bridge Client
 *
 * Connects Vocab Suite to i-Teacher Timer V4.9.0+ over loopback (127.0.0.1:47831).
 * Uses persistent Server-Sent Events (/events) when available (with /poll fallback),
 * a Web Lock anti-freeze hint while active, and visibilitychange/focus catch-up so
 * stars awarded while teaching in another desktop app always reconcile cleanly.
 *
 * Opt-in and disabled by default so standalone classroom users and automated tests
 * generate zero network requests and zero console output.
 */

/* global window, document, fetch, AbortController, EventSource, navigator, setTimeout, clearTimeout, addEventListener, removeEventListener, Blob */

import { STORAGE_KEYS } from '../config/storage-keys.js';
import { StorageService } from './storage.js';

export const DEFAULT_TIMER_BRIDGE_URL = 'http://127.0.0.1:47831';

export function createTimerBridge(options = {}) {
  const {
    storageKey = STORAGE_KEYS.TIMER_LINK_ENABLED,
    getState = () => ({ teams: [], lastStarredTeamId: null }),
    onRemoteCommand = () => {},
    onStatusChange = () => {},
    baseUrl = null,
    fetchImpl = null,
    eventSourceImpl = null,
    retryDelayMs = 2500,
  } = options;

  const clientId = 'vs3-' + Math.random().toString(36).slice(2, 10);
  let enabled = StorageService.readString(storageKey, 'false') === 'true';
  let status = 'off';
  let destroyed = false;
  let loopActive = false;
  let pollController = null;
  let activeEventSource = null;
  let retryTimer = null;
  let lastAppliedSeq = 0;
  let currentSessionId = null;
  let statePushInFlight = false;
  let statePushQueued = false;
  let releaseWebLock = null;

  function resolveBaseUrl() {
    if (baseUrl) return String(baseUrl).replace(/\/+$/, '');
    if (typeof window !== 'undefined' && window.__VOCAB_TIMER_BRIDGE_URL__) {
      return String(window.__VOCAB_TIMER_BRIDGE_URL__).replace(/\/+$/, '');
    }
    return DEFAULT_TIMER_BRIDGE_URL;
  }

  function resolveFetch() {
    if (typeof fetchImpl === 'function') return fetchImpl;
    if (typeof fetch === 'function') return fetch;
    return null;
  }

  function resolveEventSource() {
    if (typeof eventSourceImpl === 'function') return eventSourceImpl;
    if (typeof fetchImpl === 'function') return null; // Custom fetch test doubles use /poll unless eventSourceImpl provided
    if (typeof EventSource === 'function') return EventSource;
    return null;
  }

  function acquireWebLock() {
    if (releaseWebLock || destroyed || !enabled) return;
    try {
      if (
        typeof navigator !== 'undefined' &&
        navigator.locks &&
        typeof navigator.locks.request === 'function'
      ) {
        void navigator.locks
          .request('vocab_suite_timer_link', () => {
            return new Promise((resolve) => {
              if (!enabled || destroyed) {
                resolve();
                return;
              }
              releaseWebLock = () => {
                releaseWebLock = null;
                resolve();
              };
            });
          })
          .catch(() => {});
      }
    } catch {
      // Web Locks API unavailable or restricted
    }
  }

  function freeWebLock() {
    if (typeof releaseWebLock === 'function') {
      try {
        releaseWebLock();
      } catch {
        releaseWebLock = null;
      }
    }
  }

  function setStatus(nextStatus) {
    if (status === nextStatus) return;
    status = nextStatus;
    try {
      onStatusChange(status);
    } catch {
      // Ignore UI callback failures
    }
  }

  function closeEventSource() {
    if (activeEventSource) {
      try {
        activeEventSource.close();
      } catch {
        // Ignore close errors
      }
      activeEventSource = null;
    }
  }

  function cancelPendingWait() {
    if (retryTimer !== null) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
    if (pollController) {
      try {
        pollController.abort();
      } catch {
        // Ignore abort errors
      }
      pollController = null;
    }
    closeEventSource();
  }

  function waitWithCancel(ms) {
    return new Promise((resolve) => {
      if (destroyed || !enabled) {
        resolve();
        return;
      }
      retryTimer = setTimeout(() => {
        retryTimer = null;
        resolve();
      }, ms);
    });
  }

  function syncSession(sessionId) {
    if (!sessionId) return;
    if (currentSessionId && currentSessionId !== sessionId) {
      // Timer restarted mid-lesson: reset command cursor so new taps are never skipped
      lastAppliedSeq = 0;
    }
    currentSessionId = sessionId;
  }

  function buildPayload(extra = {}) {
    const snapshot = getState() || {};
    const rawTeams = Array.isArray(snapshot.teams) ? snapshot.teams : [];
    const teams = rawTeams.map((t) => ({
      id: String(t.id || ''),
      name: String(t.name || 'Team'),
      color: String(t.color || '#ffd166'),
      stars: Math.max(0, Number(t.stars) || 0),
    }));
    return {
      protocol: 1,
      clientId,
      teams,
      lastStarredTeamId: snapshot.lastStarredTeamId ? String(snapshot.lastStarredTeamId) : '',
      ...extra,
    };
  }

  async function sendAck(seq) {
    const doFetch = resolveFetch();
    if (!doFetch || !enabled || destroyed) return;
    try {
      await doFetch(`${resolveBaseUrl()}/ack`, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
        body: JSON.stringify(buildPayload({ seq })),
      });
    } catch {
      // Next reconnect/catch-up sync will recover cleanly
    }
  }

  async function processCommands(commands) {
    if (!Array.isArray(commands) || commands.length === 0) return;
    const fresh = commands
      .filter((cmd) => cmd && typeof cmd.seq === 'number' && cmd.seq > lastAppliedSeq)
      .sort((a, b) => a.seq - b.seq);
    if (!fresh.length) return;

    let appliedAny = false;
    for (const cmd of fresh) {
      if (cmd.seq <= lastAppliedSeq) continue;
      lastAppliedSeq = cmd.seq;
      appliedAny = true;
      try {
        onRemoteCommand(cmd);
      } catch {
        // Keep applying subsequent commands safely
      }
    }
    if (appliedAny) {
      await sendAck(lastAppliedSeq);
    }
  }

  async function pushState() {
    if (!enabled || destroyed) return false;
    const doFetch = resolveFetch();
    if (!doFetch) return false;

    if (statePushInFlight) {
      statePushQueued = true;
      return true;
    }

    statePushInFlight = true;
    let ok = false;
    try {
      const res = await doFetch(`${resolveBaseUrl()}/state`, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
        body: JSON.stringify(buildPayload()),
      });
      if (res && res.ok) {
        const data = await res.json().catch(() => ({}));
        if (enabled && !destroyed) {
          syncSession(data.sessionId);
          setStatus('connected');
          ok = true;
          if (Array.isArray(data.commands) && data.commands.length > 0) {
            await processCommands(data.commands);
          }
        }
      } else if (enabled && !destroyed) {
        setStatus('waiting');
      }
    } catch {
      if (enabled && !destroyed) setStatus('waiting');
    } finally {
      statePushInFlight = false;
      if (statePushQueued && enabled && !destroyed) {
        statePushQueued = false;
        void pushState();
      }
    }
    return ok;
  }

  function sendDisconnect() {
    const url = `${resolveBaseUrl()}/disconnect`;
    const body = JSON.stringify({ protocol: 1, clientId });
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
        const blob =
          typeof Blob !== 'undefined'
            ? new Blob([body], { type: 'text/plain;charset=UTF-8' })
            : body;
        navigator.sendBeacon(url, blob);
        return;
      }
    } catch {
      // Fall back to fetch
    }
    const doFetch = resolveFetch();
    if (!doFetch) return;
    try {
      void doFetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
        body,
        keepalive: true,
      }).catch(() => {});
    } catch {
      // Ignore disconnect transport errors
    }
  }

  function openEventStreamSession(EventSourceCtor) {
    return new Promise((resolve) => {
      if (!enabled || destroyed) {
        resolve('stopped');
        return;
      }
      let settled = false;
      const finish = (reason) => {
        if (settled) return;
        settled = true;
        closeEventSource();
        resolve(reason);
      };

      let es;
      try {
        es = new EventSourceCtor(`${resolveBaseUrl()}/events?after=${lastAppliedSeq}`);
      } catch {
        finish('error');
        return;
      }
      activeEventSource = es;

      es.onopen = () => {
        if (!enabled || destroyed) {
          finish('stopped');
          return;
        }
        setStatus('connected');
      };

      es.onmessage = (evt) => {
        if (!enabled || destroyed) {
          finish('stopped');
          return;
        }
        let data;
        try {
          data = evt && evt.data ? JSON.parse(evt.data) : {};
        } catch {
          data = {};
        }
        const prevSession = currentSessionId;
        syncSession(data.sessionId);
        setStatus('connected');
        if (prevSession && data.sessionId && prevSession !== data.sessionId) {
          void pushState();
        }
        if (Array.isArray(data.commands) && data.commands.length > 0) {
          void processCommands(data.commands);
        }
      };

      es.onerror = () => {
        finish('error');
      };
    });
  }

  async function runConnectionLoop() {
    if (loopActive || !enabled || destroyed) return;
    const doFetch = resolveFetch();
    if (!doFetch) return;
    loopActive = true;

    try {
      let needsPush = true;
      while (enabled && !destroyed) {
        if (needsPush) {
          const pushed = await pushState();
          if (!enabled || destroyed) break;
          if (!pushed) {
            await waitWithCancel(retryDelayMs);
            continue;
          }
          needsPush = false;
        }

        const EventSourceCtor = resolveEventSource();
        if (EventSourceCtor) {
          const reason = await openEventStreamSession(EventSourceCtor);
          if (!enabled || destroyed || reason === 'stopped') break;
          setStatus('waiting');
          needsPush = true;
          await waitWithCancel(retryDelayMs);
          continue;
        }

        // Fallback to long-poll when EventSource is unavailable
        const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        pollController = ctrl;
        try {
          const res = await doFetch(`${resolveBaseUrl()}/poll?after=${lastAppliedSeq}`, {
            method: 'GET',
            signal: ctrl ? ctrl.signal : undefined,
          });
          pollController = null;
          if (!enabled || destroyed) break;

          if (!res || !res.ok) {
            setStatus('waiting');
            needsPush = true;
            await waitWithCancel(retryDelayMs);
            continue;
          }

          const data = await res.json().catch(() => ({}));
          if (!enabled || destroyed) break;

          const prevSession = currentSessionId;
          syncSession(data.sessionId);
          setStatus('connected');
          if (prevSession && data.sessionId && prevSession !== data.sessionId) {
            needsPush = true;
          }
          if (Array.isArray(data.commands) && data.commands.length > 0) {
            await processCommands(data.commands);
          }
        } catch {
          pollController = null;
          if (!enabled || destroyed) break;
          setStatus('waiting');
          needsPush = true;
          await waitWithCancel(retryDelayMs);
        }
      }
    } finally {
      loopActive = false;
    }
  }

  function triggerCatchUp() {
    if (!enabled || destroyed) return;
    void pushState();
    if (!loopActive) {
      void runConnectionLoop();
    }
  }

  function onVisibilityChange() {
    if (typeof document !== 'undefined' && document.hidden) return;
    triggerCatchUp();
  }

  function onWindowFocus() {
    triggerCatchUp();
  }

  function setEnabled(nextEnabled, { persist = true } = {}) {
    const target = Boolean(nextEnabled);
    enabled = target;
    if (persist) {
      StorageService.writeString(storageKey, enabled ? 'true' : 'false');
    }
    if (!enabled) {
      cancelPendingWait();
      freeWebLock();
      statePushQueued = false;
      currentSessionId = null;
      lastAppliedSeq = 0;
      setStatus('off');
      sendDisconnect();
      return;
    }
    acquireWebLock();
    setStatus('waiting');
    void runConnectionLoop();
  }

  function onPageHide() {
    if (enabled && !destroyed) {
      sendDisconnect();
    }
  }

  if (typeof addEventListener === 'function') {
    addEventListener('pagehide', onPageHide);
    addEventListener('focus', onWindowFocus);
  }
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', onVisibilityChange);
  }

  if (enabled) {
    acquireWebLock();
    setStatus('waiting');
    void runConnectionLoop();
  } else {
    try {
      onStatusChange('off');
    } catch {
      // Ignore UI callback failures
    }
  }

  return {
    isEnabled: () => enabled,
    getStatus: () => status,
    setEnabled,
    pushState,
    destroy() {
      destroyed = true;
      cancelPendingWait();
      freeWebLock();
      if (typeof removeEventListener === 'function') {
        removeEventListener('pagehide', onPageHide);
        removeEventListener('focus', onWindowFocus);
      }
      if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      }
      if (enabled) {
        sendDisconnect();
      }
    },
  };
}
