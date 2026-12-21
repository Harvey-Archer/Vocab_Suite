/* global setTimeout, clearTimeout, URL, Event */
import { test, expect } from '@playwright/test';
import http from 'http';
import path from 'path';
import { VERSION } from '../../../src/config/version.js';

const TARGET_URL = `file:///${path
  .resolve(`dist/Vocab_Suite_v${VERSION.MIGRATION_VERSION}.html`)
  .replace(/\\/g, '/')}`;

function createMockTimerBridgeServer() {
  let latestState = null;
  let disconnectCount = 0;
  let ackedSeq = 0;
  let nextSeq = 0;
  const pendingCommands = [];
  const waitingPolls = new Set();
  const sseClients = new Set();
  let sseConnectCount = 0;

  function sendJson(res, status, obj) {
    const body = JSON.stringify(obj);
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Allow-Private-Network': 'true',
      'Cache-Control': 'no-store',
    });
    res.end(body);
  }

  function flushPolls() {
    for (const sse of Array.from(sseClients)) {
      const cmds = pendingCommands.filter((c) => c.seq > sse.afterSeq);
      if (cmds.length > 0) {
        sse.afterSeq = cmds[cmds.length - 1].seq;
        sse.res.write(
          `data: ${JSON.stringify({ ok: true, sessionId: 'mock-timer-1', commands: cmds })}\n\n`,
        );
      }
    }
    for (const entry of Array.from(waitingPolls)) {
      const cmds = pendingCommands.filter((c) => c.seq > entry.afterSeq);
      if (cmds.length > 0) {
        clearTimeout(entry.timer);
        waitingPolls.delete(entry);
        sendJson(entry.res, 200, { ok: true, sessionId: 'mock-timer-1', commands: cmds });
      }
    }
  }

  const server = http.createServer((req, res) => {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Allow-Private-Network': 'true',
      });
      res.end();
      return;
    }

    const parsedUrl = new URL(req.url, 'http://127.0.0.1');
    if (req.method === 'GET' && parsedUrl.pathname === '/health') {
      sendJson(res, 200, { ok: true, app: 'i-Teacher_Timer', version: '4.9.1', protocol: 1 });
      return;
    }

    if (req.method === 'GET' && parsedUrl.pathname === '/events') {
      sseConnectCount += 1;
      const afterSeq = Number(parsedUrl.searchParams.get('after') || '0');
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-store',
        Connection: 'keep-alive',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Private-Network': 'true',
      });
      const cmds = pendingCommands.filter((c) => c.seq > afterSeq);
      const sse = { res, afterSeq: cmds.length ? cmds[cmds.length - 1].seq : afterSeq };
      res.write(
        `data: ${JSON.stringify({ ok: true, sessionId: 'mock-timer-1', commands: cmds })}\n\n`,
      );
      sseClients.add(sse);
      req.on('close', () => {
        sseClients.delete(sse);
      });
      return;
    }

    if (req.method === 'GET' && parsedUrl.pathname === '/poll') {
      const afterSeq = Number(parsedUrl.searchParams.get('after') || '0');
      const cmds = pendingCommands.filter((c) => c.seq > afterSeq);
      if (cmds.length > 0) {
        sendJson(res, 200, { ok: true, sessionId: 'mock-timer-1', commands: cmds });
        return;
      }
      const entry = { res, afterSeq, timer: null };
      entry.timer = setTimeout(() => {
        waitingPolls.delete(entry);
        sendJson(res, 200, { ok: true, sessionId: 'mock-timer-1', commands: [] });
      }, 4000);
      waitingPolls.add(entry);
      req.on('close', () => {
        clearTimeout(entry.timer);
        waitingPolls.delete(entry);
      });
      return;
    }

    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
    });
    req.on('end', () => {
      let body;
      try {
        body = raw ? JSON.parse(raw) : {};
      } catch {
        body = {};
      }
      if (req.method === 'POST' && parsedUrl.pathname === '/state') {
        latestState = body;
        const cmds = pendingCommands.filter((c) => c.seq > ackedSeq);
        sendJson(res, 200, { ok: true, sessionId: 'mock-timer-1', commands: cmds });
        return;
      }
      if (req.method === 'POST' && parsedUrl.pathname === '/ack') {
        if (typeof body.seq === 'number' && body.seq > ackedSeq) {
          ackedSeq = body.seq;
        }
        if (Array.isArray(body.teams)) {
          latestState = body;
        }
        sendJson(res, 200, { ok: true });
        return;
      }
      if (req.method === 'POST' && parsedUrl.pathname === '/disconnect') {
        disconnectCount += 1;
        sendJson(res, 200, { ok: true });
        return;
      }
      sendJson(res, 404, { ok: false });
    });
  });

  return {
    async start() {
      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
      const { port } = server.address();
      return `http://127.0.0.1:${port}`;
    },
    enqueue(action, teamId) {
      nextSeq += 1;
      pendingCommands.push({ seq: nextSeq, action, teamId });
      flushPolls();
    },
    getLatestState: () => latestState,
    getDisconnectCount: () => disconnectCount,
    getAckedSeq: () => ackedSeq,
    getSseConnectCount: () => sseConnectCount,
    dropActiveStreams() {
      for (const sse of Array.from(sseClients)) {
        sse.res.end();
        sseClients.delete(sse);
      }
    },
    async stop() {
      for (const sse of Array.from(sseClients)) {
        sse.res.end();
      }
      sseClients.clear();
      for (const entry of Array.from(waitingPolls)) {
        clearTimeout(entry.timer);
        entry.res.end();
      }
      waitingPolls.clear();
      await new Promise((resolve) => server.close(resolve));
    },
  };
}

test.describe('i-Teacher Timer Live Star Bridge (v3.1.0)', () => {
  test('1. Off by default with zero console errors; toggling on syncs two-way stars, red dot, and persists across reload', async ({
    page,
  }) => {
    const consoleErrors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    const mockBridge = createMockTimerBridgeServer();
    const bridgeUrl = await mockBridge.start();

    try {
      await page.addInitScript((url) => {
        window.__VOCAB_TIMER_BRIDGE_URL__ = url;
      }, bridgeUrl);

      await page.goto(TARGET_URL, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('.switcher-btn[data-target="teamsApp"]', { state: 'visible' });
      await page.evaluate(() => {
        localStorage.clear();
        localStorage.setItem(
          'starboard_v1',
          JSON.stringify([
            { id: 't1', name: 'Blue Rockets', color: '#6ec1ff', stars: 10 },
            { id: 't2', name: 'Sunflowers', color: '#ffd166', stars: 12 },
          ]),
        );
      });
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.click('.switcher-btn[data-target="teamsApp"]');

      const linkBtn = page.locator('#teamsTimerLinkBtn');
      await expect(linkBtn).toBeVisible();
      await expect(linkBtn).toHaveAttribute('aria-pressed', 'false');
      await expect(linkBtn).toHaveAttribute('data-link-status', 'off');
      expect(mockBridge.getLatestState()).toBeNull();
      expect(consoleErrors).toEqual([]);

      // Enable Timer Link -> immediately connects and pushes teams to i-Teacher Timer
      await linkBtn.click();
      await expect(linkBtn).toHaveAttribute('aria-pressed', 'true');
      await expect(linkBtn).toHaveAttribute('data-link-status', 'connected', { timeout: 5000 });
      await expect(linkBtn).toContainText('Timer: Linked');

      await expect.poll(() => mockBridge.getLatestState()?.teams?.length).toBe(2);
      expect(mockBridge.getLatestState().teams[0].stars).toBe(10);

      // Remote tap (+1) from i-Teacher Timer updates Vocab Suite & moves red dot
      mockBridge.enqueue('give', 't1');
      await expect(page.locator('#scoreBig-t1')).toHaveText('11', { timeout: 4000 });
      await expect(page.locator('#scoreBoard .score-team-card').nth(0)).toHaveClass(/last-starred/);
      await expect.poll(() => mockBridge.getAckedSeq()).toBe(1);
      await expect.poll(() => mockBridge.getLatestState()?.lastStarredTeamId).toBe('t1');

      // Remote long-press/right-click (-1) from i-Teacher Timer decrements star & keeps red dot
      mockBridge.enqueue('remove', 't1');
      await expect(page.locator('#scoreBig-t1')).toHaveText('10', { timeout: 4000 });
      await expect(page.locator('#scoreBoard .score-team-card').nth(0)).toHaveClass(/last-starred/);

      // Local star give inside Vocab Suite pushes updated state back to i-Teacher Timer
      await page.locator('#scoreBoard [data-score-action="give"][data-id="t2"]').click();
      await expect(page.locator('#scoreBig-t2')).toHaveText('13', { timeout: 2000 });
      await expect.poll(() => mockBridge.getLatestState()?.teams?.[1]?.stars).toBe(13);
      await expect.poll(() => mockBridge.getLatestState()?.lastStarredTeamId).toBe('t2');

      // Reload persists enabled link automatically and connects over SSE (/events)
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.click('.switcher-btn[data-target="teamsApp"]');
      await expect(linkBtn).toHaveAttribute('aria-pressed', 'true');
      await expect(linkBtn).toHaveAttribute('data-link-status', 'connected', { timeout: 5000 });
      await expect.poll(() => mockBridge.getSseConnectCount()).toBeGreaterThanOrEqual(2);

      // Simulate dropped background stream + offline star taps -> focus catch-up reconciles all stars
      mockBridge.dropActiveStreams();
      mockBridge.enqueue('give', 't1');
      mockBridge.enqueue('give', 't1');
      await page.evaluate(() => window.dispatchEvent(new Event('focus')));
      await expect(page.locator('#scoreBig-t1')).toHaveText('12', { timeout: 5000 });

      // Toggling OFF sends /disconnect and returns to off state cleanly
      await linkBtn.click();
      await expect(linkBtn).toHaveAttribute('aria-pressed', 'false');
      await expect(linkBtn).toHaveAttribute('data-link-status', 'off');
      await expect.poll(() => mockBridge.getDisconnectCount()).toBeGreaterThanOrEqual(1);
      expect(consoleErrors).toEqual([]);
    } finally {
      await mockBridge.stop();
    }
  });
});
