/* global setTimeout */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createTimerBridge } from '../../src/services/timer-bridge.js';
import { STORAGE_KEYS } from '../../src/config/storage-keys.js';

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
}

describe('i-Teacher Timer Bridge Service (v3.1.0)', () => {
  beforeEach(() => {
    const mem = createMemoryStorage();
    vi.stubGlobal('localStorage', mem);
  });

  it('stays completely inert with zero fetch calls when disabled by default', async () => {
    const fetchSpy = vi.fn();
    const statuses = [];
    const bridge = createTimerBridge({
      fetchImpl: fetchSpy,
      onStatusChange: (s) => statuses.push(s),
    });

    expect(bridge.isEnabled()).toBe(false);
    expect(bridge.getStatus()).toBe('off');
    expect(statuses).toEqual(['off']);
    expect(await bridge.pushState()).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();

    bridge.destroy();
  });

  it('persists enablement, pushes state, applies unique remote commands once, and acks', async () => {
    const commandsApplied = [];
    const ackBodies = [];
    let pollCalls = 0;

    const teams = [
      { id: 't1', name: 'Blue Rockets', color: '#6ec1ff', stars: 3 },
      { id: 't2', name: 'Sunflowers', color: '#ffd166', stars: 4 },
    ];
    let lastStarredTeamId = 't1';

    let bridge;
    const fetchSpy = vi.fn(async (url, opts = {}) => {
      if (url.endsWith('/state')) {
        return {
          ok: true,
          json: async () => ({ ok: true, sessionId: 'sess-1', commands: [] }),
        };
      }
      if (url.includes('/poll')) {
        pollCalls += 1;
        if (pollCalls === 1) {
          return {
            ok: true,
            json: async () => ({
              ok: true,
              sessionId: 'sess-1',
              commands: [
                { seq: 1, action: 'give', teamId: 't2' },
                { seq: 1, action: 'give', teamId: 't2' }, // duplicate seq ignored
              ],
            }),
          };
        }
        // Stop loop cleanly after first poll batch
        bridge.setEnabled(false, { persist: false });
        return {
          ok: true,
          json: async () => ({ ok: true, sessionId: 'sess-1', commands: [] }),
        };
      }
      if (url.endsWith('/ack')) {
        ackBodies.push(JSON.parse(opts.body));
        return { ok: true, json: async () => ({ ok: true }) };
      }
      if (url.endsWith('/disconnect')) {
        return { ok: true, json: async () => ({ ok: true }) };
      }
      return { ok: false, json: async () => ({}) };
    });

    bridge = createTimerBridge({
      fetchImpl: fetchSpy,
      baseUrl: 'http://127.0.0.1:47999',
      retryDelayMs: 10,
      getState: () => ({ teams, lastStarredTeamId }),
      onRemoteCommand: (cmd) => {
        commandsApplied.push(cmd);
        const t = teams.find((x) => x.id === cmd.teamId);
        if (t && cmd.action === 'give') {
          t.stars += 1;
          lastStarredTeamId = t.id;
        }
      },
    });

    bridge.setEnabled(true);
    expect(localStorage.getItem(STORAGE_KEYS.TIMER_LINK_ENABLED)).toBe('true');

    await new Promise((r) => setTimeout(r, 40));

    expect(commandsApplied).toEqual([{ seq: 1, action: 'give', teamId: 't2' }]);
    expect(teams[1].stars).toBe(5);
    expect(ackBodies.length).toBe(1);
    expect(ackBodies[0].seq).toBe(1);
    expect(ackBodies[0].lastStarredTeamId).toBe('t2');
    expect(ackBodies[0].teams[1].stars).toBe(5);

    bridge.destroy();
  });

  it('resets command sequence cursor when timer restarts with a new sessionId', async () => {
    const applied = [];
    let pollCalls = 0;
    let bridge;

    const fetchSpy = vi.fn(async (url) => {
      if (url.endsWith('/state')) {
        return {
          ok: true,
          json: async () => ({ ok: true, sessionId: 'sess-A', commands: [] }),
        };
      }
      if (url.includes('/poll')) {
        pollCalls += 1;
        if (pollCalls === 1) {
          return {
            ok: true,
            json: async () => ({
              ok: true,
              sessionId: 'sess-A',
              commands: [{ seq: 2, action: 'give', teamId: 't1' }],
            }),
          };
        }
        if (pollCalls === 2) {
          // New timer session restarted at seq=1 (lower than previous seq=2)
          return {
            ok: true,
            json: async () => ({
              ok: true,
              sessionId: 'sess-B',
              commands: [{ seq: 1, action: 'remove', teamId: 't1' }],
            }),
          };
        }
        bridge.setEnabled(false, { persist: false });
        return { ok: true, json: async () => ({ ok: true, sessionId: 'sess-B', commands: [] }) };
      }
      return { ok: true, json: async () => ({ ok: true }) };
    });

    bridge = createTimerBridge({
      fetchImpl: fetchSpy,
      baseUrl: 'http://127.0.0.1:47999',
      retryDelayMs: 10,
      getState: () => ({
        teams: [{ id: 't1', name: 'A', color: '#6ec1ff', stars: 2 }],
        lastStarredTeamId: null,
      }),
      onRemoteCommand: (cmd) => applied.push(cmd),
    });

    bridge.setEnabled(true);
    await new Promise((r) => setTimeout(r, 60));

    expect(applied).toEqual([
      { seq: 2, action: 'give', teamId: 't1' },
      { seq: 1, action: 'remove', teamId: 't1' },
    ]);

    bridge.destroy();
  });

  it('acquires and releases Web Lock and streams live SSE events via EventSource', async () => {
    let lockHeld = false;
    let lockReleased = false;
    vi.stubGlobal('navigator', {
      locks: {
        request: async (_name, cb) => {
          lockHeld = true;
          await cb();
          lockReleased = true;
        },
      },
    });

    const instances = [];
    class FakeEventSource {
      constructor(url) {
        this.url = url;
        this.closed = false;
        instances.push(this);
        setTimeout(() => {
          if (this.onopen) this.onopen();
          if (this.onmessage) {
            this.onmessage({
              data: JSON.stringify({
                ok: true,
                sessionId: 'sse-1',
                commands: [{ seq: 1, action: 'give', teamId: 't1' }],
              }),
            });
          }
        }, 5);
      }
      close() {
        this.closed = true;
      }
    }

    const applied = [];
    const fetchSpy = vi.fn(async () => ({
      ok: true,
      json: async () => ({ ok: true, sessionId: 'sse-1', commands: [] }),
    }));

    const bridge = createTimerBridge({
      fetchImpl: fetchSpy,
      eventSourceImpl: FakeEventSource,
      baseUrl: 'http://127.0.0.1:47999',
      getState: () => ({
        teams: [{ id: 't1', name: 'Alpha', color: '#6ec1ff', stars: 2 }],
        lastStarredTeamId: null,
      }),
      onRemoteCommand: (cmd) => applied.push(cmd),
    });

    bridge.setEnabled(true);
    await new Promise((r) => setTimeout(r, 35));

    expect(lockHeld).toBe(true);
    expect(instances.length).toBe(1);
    expect(instances[0].url).toContain('/events?after=0');
    expect(applied).toEqual([{ seq: 1, action: 'give', teamId: 't1' }]);

    bridge.setEnabled(false);
    await new Promise((r) => setTimeout(r, 10));
    expect(instances[0].closed).toBe(true);
    expect(lockReleased).toBe(true);

    bridge.destroy();
  });
});
