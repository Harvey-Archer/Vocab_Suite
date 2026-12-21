/**
 * Teams & Starboard Activity Module
 *
 * Owns all team state, persistence, full-scoreboard rendering,
 * mini-scoreboard rendering, reward-bank presentation, particle
 * effects, and score-effect canvas behavior.
 *
 * Factory: createTeamsActivity(options)
 * Instances: 1 (singleton lifecycle)
 */

import { STORAGE_KEYS } from '../config/storage-keys.js';
import { DEFAULTS } from '../config/defaults.js';
import { dollarsForStars, visualProgressStarsFor } from '../utilities/rewards.js';
import { clamp } from '../utilities/numeric.js';
import { escapeHtml } from '../utilities/escaping.js';
import { prefixedUid } from '../utilities/ids.js';
import { StorageService } from '../services/storage.js';
import { LessonFileService } from '../services/lesson-file.js';
import { createTimerBridge } from '../services/timer-bridge.js';

/**
 * @param {object} options
 * @param {function} options.setActiveApp - Shell activity switcher callback
 * @param {string}   options.appVersion - Application version string for export
 * @param {string}   options.appVersionDate - Application version date for export
 */
/* global window, document, setTimeout, clearTimeout, confirm, addEventListener, removeEventListener, innerWidth, innerHeight, performance, requestAnimationFrame, cancelAnimationFrame */
export function createTeamsActivity(options) {
  const { setActiveApp, appVersion, appVersionDate } = options;

  const STORAGE_KEY = STORAGE_KEYS.TEAMS;
  const FOCUS_MODE_KEY = STORAGE_KEYS.TEAMS_FOCUS_MODE;
  const LAST_STARRED_KEY = STORAGE_KEYS.TEAMS_LAST_STARRED;
  const TIMER_LINK_KEY = STORAGE_KEYS.TIMER_LINK_ENABLED;
  const DOLLAR_RATE = DEFAULTS.DOLLAR_RATE;
  let teams = [];
  let isFocusMode = false;
  let lastStarredTeamId = StorageService.readString(LAST_STARRED_KEY, null);
  let timerBridge = null;
  const teamsAppEl = document.getElementById('teamsApp'),
    focusModeBtn = document.getElementById('teamsFocusModeBtn'),
    timerLinkBtn = document.getElementById('teamsTimerLinkBtn'),
    teamsListEl = document.getElementById('scoreTeamsList'),
    scoreBoardEl = document.getElementById('scoreBoard'),
    rewardBankEl = document.getElementById('rewardBank'),
    teamNameInput = document.getElementById('scoreTeamName'),
    teamColorInput = document.getElementById('scoreTeamColor'),
    addTeamBtn = document.getElementById('scoreAddTeam'),
    resetBtn = document.getElementById('teamsResetBtn'),
    exportBtn = document.getElementById('teamsExportBtn'),
    miniScoreboard = document.getElementById('miniScoreboard'),
    miniScoreToggle = document.getElementById('miniScoreToggle'),
    miniScoreSummary = document.getElementById('miniScoreSummary'),
    miniScoreBody = document.getElementById('miniScoreBody');

  function getRewardState() {
    const maxStars = teams.reduce((m, t) => Math.max(m, Number(t.stars) || 0), 0);
    const winners = maxStars > 0 ? teams.filter((t) => (Number(t.stars) || 0) === maxStars) : [];
    const dollars = dollarsForStars(maxStars);
    return { maxStars, winners, dollars };
  }
  function dollarBills(count, oldEarnedDollars = 0) {
    if (count <= 0) return '<span class="score-small">No classroom dollars yet.</span>';
    const visible = Math.min(count, 12);
    let html = '';
    for (let i = 0; i < visible; i++) {
      const isNew = i >= oldEarnedDollars;
      html += `<span class="dollar-bill ${isNew ? 'new-bill' : ''}" style="--i: ${i}">$1</span>`;
    }
    if (count > visible)
      html += `<span class="dollar-bill" style="--i: ${visible}">+${count - visible}</span>`;
    return html;
  }
  function loadTeams() {
    teams = StorageService.readJson(STORAGE_KEY, []);
    if (!Array.isArray(teams)) teams = [];
    teams = teams.map((t) => ({
      id: t.id || prefixedUid(),
      name: String(t.name || 'New Team'),
      color: /^#[0-9a-fA-F]{6}$/.test(t.color || '') ? t.color : '#ffd166',
      stars: Math.max(0, Number(t.stars || 0)),
    }));
  }
  function saveTeams({ syncBridge = true } = {}) {
    StorageService.writeJson(STORAGE_KEY, teams);
    if (syncBridge && timerBridge) {
      void timerBridge.pushState();
    }
  }
  function render() {
    renderRewardBank();
    renderTeamsTab();
    renderMini();
  }
  function renderRewardBank() {
    const state = getRewardState();
    if (!teams.length) {
      rewardBankEl.innerHTML =
        '<div class="reward-title">🏆 Reward Bank</div><div class="reward-leaders">No teams yet</div><div class="reward-conversion">Create a team to start tracking classroom dollars.</div>';
      return;
    }

    const earnedDollars = state.dollars;
    const visualProgressStars = visualProgressStarsFor(state.maxStars);
    const progressPercent = (visualProgressStars / DOLLAR_RATE) * 100;
    const leaderNames = state.winners.length
      ? state.winners.map((t) => String(t.name || 'New Team')).join(' & ')
      : 'No reward leader yet';
    const conversionText = `${state.maxStars} ★ → $${earnedDollars} classroom dollars. Conversion: $1 for every complete 3 stars.`;

    function buildRewardBank() {
      rewardBankEl.innerHTML = `
            <div class="reward-title">🏆 Current Reward Leader${state.winners.length > 1 ? 's' : ''}</div>
            <div class="reward-leaders" id="rewardLeadersText"></div>
            <div class="reward-conversion" id="rewardConversionText"></div>
            <div class="reward-visual-container">
               <div class="reward-progress-wrapper">
                 <div class="reward-progress-track">
                   <div class="reward-progress-fill" id="rewardProgressFill" style="width: ${progressPercent}%">
                     <div class="progress-flash"></div>
                   </div>
                   <div class="reward-progress-markers">
                     <div class="marker"></div>
                     <div class="marker"></div>
                   </div>
                 </div>
                 <div class="reward-progress-text" id="rewardProgressText"></div>
               </div>
               <div class="reward-bill-row" id="rewardBillRow" data-dollars="${earnedDollars}">${dollarBills(earnedDollars, earnedDollars)}</div>
            </div>
          `;
      const built = getRewardBankEls();
      if (built.leaders) built.leaders.textContent = leaderNames;
      if (built.conversion) built.conversion.textContent = conversionText;
      if (built.progressText)
        built.progressText.textContent = `${visualProgressStars}/${DOLLAR_RATE} Stars`;
      return built;
    }

    function getRewardBankEls() {
      const container = rewardBankEl.querySelector('.reward-visual-container');
      const leaders = document.getElementById('rewardLeadersText');
      const conversion = document.getElementById('rewardConversionText');
      const fill = document.getElementById('rewardProgressFill');
      const billRow = document.getElementById('rewardBillRow');
      const progressText = document.getElementById('rewardProgressText');
      const flash = fill ? fill.querySelector('.progress-flash') : null;
      const complete = !!(
        container &&
        leaders &&
        conversion &&
        fill &&
        billRow &&
        progressText &&
        flash
      );
      return { container, leaders, conversion, fill, billRow, progressText, flash, complete };
    }

    let els = getRewardBankEls();
    if (!els.complete) {
      els = buildRewardBank();
      if (!els.complete) return;
    }

    const oldWidth = parseFloat(els.fill.style.width || '0') || 0;
    const oldDollars = parseInt(els.billRow.dataset.dollars || '0', 10) || 0;

    els.leaders.textContent = leaderNames;
    els.conversion.textContent = conversionText;
    if (oldWidth < progressPercent || oldDollars < earnedDollars) {
      els.flash.classList.remove('animate-flash');
      void els.flash.offsetWidth;
      els.flash.classList.add('animate-flash');
    }
    els.fill.style.transition = 'width 0.6s cubic-bezier(0.34, 1.56, 0.64, 1)';
    els.fill.style.width = `${progressPercent}%`;
    if (oldDollars !== earnedDollars) {
      els.billRow.innerHTML = dollarBills(earnedDollars, oldDollars);
      els.billRow.dataset.dollars = earnedDollars;
    }
    els.progressText.textContent = `${visualProgressStars}/${DOLLAR_RATE} Stars`;
  }
  function renderTeamsTab() {
    const state = getRewardState();
    const winnerIds = new Set(state.winners.map((t) => t.id));
    teamsListEl.innerHTML = '';
    scoreBoardEl.innerHTML = '';
    if (scoreBoardEl && scoreBoardEl.dataset) {
      scoreBoardEl.dataset.teamCount = teams.length <= 4 ? String(teams.length) : 'many';
    }
    if (!teams.length) {
      teamsListEl.innerHTML =
        '<div class="score-empty">No teams yet. Add your first team above.</div>';
      scoreBoardEl.innerHTML =
        '<div class="score-empty">Create teams to start awarding classroom stars.</div>';
      return;
    }
    teams.forEach((team) => {
      const isLeader = winnerIds.has(team.id) && state.maxStars > 0;
      const hasBankedDollars = isLeader && state.dollars > 0;
      const chargingStars = visualProgressStarsFor(state.maxStars);
      let row = document.createElement('div');
      row.className = 'score-team-row';
      row.innerHTML = `<div class="score-color-bar" style="background:${team.color}"></div><div><div class="score-team-topline"><div class="score-team-name">${escapeHtml(team.name)}</div><div class="score-counter" id="scoreCounter-${team.id}">${team.stars} ★</div></div><div class="score-row-actions"><button class="score-btn primary" data-score-action="give" data-id="${team.id}">+ Star</button><button class="score-btn" data-score-action="remove" data-id="${team.id}">− Star</button><button class="score-btn danger" data-score-action="delete" data-id="${team.id}">Delete</button></div></div>`;
      teamsListEl.appendChild(row);
      let card = document.createElement('div');
      const isLastStarred = team.id === lastStarredTeamId;
      card.className =
        'score-team-card' + (isLeader ? ' winner' : '') + (isLastStarred ? ' last-starred' : '');
      if (isLastStarred) card.dataset.lastStarred = 'true';
      card.style.background = `linear-gradient(180deg,rgba(255,255,255,.12),rgba(0,0,0,.08)), ${team.color}44`;
      const rewardText = isLeader
        ? hasBankedDollars
          ? `🏆 Reward: $${state.dollars} classroom dollars`
          : `Charging next dollar: ${chargingStars}/${DOLLAR_RATE} stars`
        : 'Reward: leaders only';
      card.innerHTML = `<div class="score-card-top"><div><div class="score-team-name">${escapeHtml(team.name)}</div><div class="score-small">Team</div></div><div style="text-align:right"><div class="score-big-count" id="scoreBig-${team.id}">${team.stars}</div><div class="score-small">stars</div></div></div><div class="reward-indicator">${rewardText}</div><div class="score-card-actions"><button class="score-btn primary" data-score-action="give" data-id="${team.id}">Give Star</button><button class="score-btn" data-score-action="remove" data-id="${team.id}">Remove</button></div>`;
      scoreBoardEl.appendChild(card);
    });
  }
  function renderMini() {
    miniScoreSummary.textContent = teams.length
      ? `${teams.reduce((s, t) => s + (t.stars || 0), 0)} ★`
      : '0 teams';
    miniScoreBody.innerHTML = '';
    if (!teams.length) {
      miniScoreBody.innerHTML =
        '<div class="mini-empty">No teams yet.<br><button class="score-btn primary" data-score-action="openTeams">Open Teams</button></div>';
      return;
    }
    teams.forEach((team) => {
      let row = document.createElement('div');
      row.className = 'mini-team-row';
      row.innerHTML = `<div class="mini-color" style="background:${team.color}"></div><div class="mini-team-name">${escapeHtml(team.name)}</div><div class="mini-count" id="miniCounter-${team.id}">${team.stars}★</div><button class="mini-star-btn add" data-score-action="give" data-id="${team.id}">+</button><button class="mini-star-btn" data-score-action="remove" data-id="${team.id}">−</button>`;
      miniScoreBody.appendChild(row);
    });
  }
  function updateCounters(id) {
    const t = teams.find((x) => x.id === id);
    if (!t) return;
    [
      ['scoreCounter-' + id, t.stars + ' ★'],
      ['scoreBig-' + id, '' + t.stars],
      ['miniCounter-' + id, t.stars + '★'],
    ].forEach(([eid, val]) => {
      const el = document.getElementById(eid);
      if (el) el.textContent = val;
    });
    renderRewardBank();
    renderTeamsTab();
    renderMini();
  }
  function addTeam() {
    const newTeam = {
      id: prefixedUid(),
      name: teamNameInput.value.trim() || 'New Team',
      color: teamColorInput.value || '#ffd166',
      stars: 0,
    };
    teams.push(newTeam);
    teamNameInput.value = '';
    saveTeams();
    render();
  }
  function giveStar(id, src) {
    const t = teams.find((x) => x.id === id);
    if (!t) return;
    lastStarredTeamId = id;
    StorageService.writeString(LAST_STARRED_KEY, id);
    animateStar(t, src);
    setTimeout(() => {
      t.stars = (t.stars || 0) + 1;
      saveTeams();
      updateCounters(id);
    }, 260);
  }
  function removeStar(id, src) {
    const t = teams.find((x) => x.id === id);
    if (!t || t.stars <= 0) return;
    const r = src.getBoundingClientRect();
    spawnParticles(r.left + r.width / 2, r.top + r.height / 2, '#fff', 10);
    t.stars = Math.max(0, t.stars - 1);
    saveTeams();
    updateCounters(id);
  }
  function applyRemoteStarDelta(id, delta) {
    const t = teams.find((x) => x.id === id);
    if (!t) return;
    if (delta > 0) {
      lastStarredTeamId = id;
      StorageService.writeString(LAST_STARRED_KEY, id);
      t.stars = (t.stars || 0) + 1;
      saveTeams({ syncBridge: false });
      updateCounters(id);
      if (!document.hidden && teamsAppEl && teamsAppEl.style.display !== 'none') {
        const counterEl = document.getElementById('scoreBig-' + id);
        if (counterEl && typeof counterEl.getBoundingClientRect === 'function') {
          const r = counterEl.getBoundingClientRect();
          if (r.width > 0 && r.height > 0) {
            spawnParticles(r.left + r.width / 2, r.top + r.height / 2, t.color || '#ffd166', 14);
          }
        }
      }
    } else if (delta < 0) {
      if (t.stars <= 0) return;
      t.stars = Math.max(0, t.stars - 1);
      saveTeams({ syncBridge: false });
      updateCounters(id);
    }
  }
  function handle(e) {
    const b = e.target.closest('[data-score-action]');
    if (!b) return;
    const a = b.dataset.scoreAction,
      id = b.dataset.id;
    if (a === 'give') giveStar(id, b);
    else if (a === 'remove') removeStar(id, b);
    else if (a === 'delete') {
      if (confirm('Delete this team?')) {
        teams = teams.filter((t) => t.id !== id);
        if (lastStarredTeamId === id) {
          lastStarredTeamId = null;
          StorageService.remove(LAST_STARRED_KEY);
        }
        saveTeams();
        render();
      }
    } else if (a === 'openTeams') setActiveApp('teamsApp');
  }
  addTeamBtn.addEventListener('click', addTeam);
  teamNameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addTeam();
    }
  });
  teamsListEl.addEventListener('click', handle);
  scoreBoardEl.addEventListener('click', handle);
  miniScoreBody.addEventListener('click', handle);
  miniScoreToggle.addEventListener('click', () => {
    const ex = miniScoreboard.classList.toggle('expanded');
    miniScoreToggle.setAttribute('aria-expanded', String(ex));
  });
  resetBtn.addEventListener('click', () => {
    if (confirm('Reset all teams and stars?')) {
      teams = [];
      lastStarredTeamId = null;
      StorageService.remove(LAST_STARRED_KEY);
      saveTeams();
      render();
    }
  });
  exportBtn.addEventListener('click', () => {
    const blob = LessonFileService.createJsonBlob({
      version: appVersion,
      date: appVersionDate,
      teams,
    });
    const url = LessonFileService.createObjectUrl(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `classroom-teams-starboard-${appVersion}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    LessonFileService.revokeObjectUrl(url);
  });

  // --- Score Effects Canvas ---
  const canvas = document.getElementById('scoreFxCanvas'),
    ctx = canvas.getContext('2d');
  let W = 0,
    H = 0,
    DPR = window.devicePixelRatio || 1;
  function resize() {
    DPR = window.devicePixelRatio || 1;
    W = innerWidth;
    H = innerHeight;
    canvas.width = W * DPR;
    canvas.height = H * DPR;
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  addEventListener('resize', resize);
  resize();
  const particles = [],
    flying = [];
  const reducedMotionQuery = window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;
  let reducedMotion = !!(reducedMotionQuery && reducedMotionQuery.matches);
  if (reducedMotionQuery) {
    const updateReducedMotion = (e) => {
      reducedMotion = !!e.matches;
    };
    if (typeof reducedMotionQuery.addEventListener === 'function')
      reducedMotionQuery.addEventListener('change', updateReducedMotion);
    else if (typeof reducedMotionQuery.addListener === 'function')
      reducedMotionQuery.addListener(updateReducedMotion);
  }
  const FX_LIMITS = {
    maxParticles: () => (reducedMotion ? 80 : 260),
    maxFlying: () => (reducedMotion ? 3 : 18),
    secondaryBusyThreshold: () => (reducedMotion ? 40 : 180),
  };
  function pushParticleSafely(p) {
    if (particles.length < FX_LIMITS.maxParticles()) particles.push(p);
  }
  function trimParticles() {
    const extra = particles.length - FX_LIMITS.maxParticles();
    if (extra > 0) particles.splice(0, extra);
  }
  function drawStar(ctx, size) {
    ctx.beginPath();
    ctx.moveTo(0, -size * 0.65);
    for (let i = 0; i < 5; i++) {
      ctx.rotate(Math.PI / 5);
      ctx.lineTo(0, -size);
      ctx.rotate(Math.PI / 5);
      ctx.lineTo(0, -size * 0.42);
    }
    ctx.fill();
  }
  class P {
    constructor(x, y, vx, vy, s, c, l, sp, type = 'star') {
      Object.assign(this, {
        x,
        y,
        vx,
        vy,
        size: s,
        color: c,
        life: l,
        age: 0,
        spin: sp,
        type,
        rotation: Math.random() * Math.PI * 2,
      });
    }
    update(dt) {
      this.age += dt;
      this.vy += (this.type === 'spark' ? 400 : 800) * dt;
      this.vx *= 0.98;
      this.vy *= 0.98;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.rotation += this.spin * dt;
    }
    draw() {
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate(this.rotation);
      const alpha = clamp(1 - this.age / this.life, 0, 1);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = this.color;
      if (this.type === 'flash') {
        ctx.shadowColor = this.color;
        ctx.shadowBlur = 20;
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(0, this.size * (1 - this.age / this.life)), 0, Math.PI * 2);
        ctx.fill();
      } else if (this.type === 'ring') {
        ctx.strokeStyle = this.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(0, this.size * this.age * 10), 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.shadowColor = this.color;
        ctx.shadowBlur = this.type === 'star' ? 12 : 4;
        drawStar(ctx, this.size);
      }
      ctx.restore();
    }
    get dead() {
      return this.age >= this.life;
    }
  }
  class F {
    constructor(x, y, tx, ty, c) {
      Object.assign(this, {
        x,
        y,
        tx,
        ty,
        color: c,
        age: 0,
        duration: 0.75 + Math.random() * 0.25,
        size: 18 + Math.random() * 8,
        rotation: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 9,
        startX: x,
        startY: y,
        wobble: Math.random() * Math.PI * 2,
      });
    }
    update(dt) {
      this.age += dt;
      const t = clamp(this.age / this.duration, 0, 1),
        e = 1 - Math.pow(1 - t, 3);
      this.x =
        this.startX +
        (this.tx - this.startX) * e +
        Math.sin(this.age * 12 + this.wobble) * 10 * (1 - e);
      this.y = this.startY + (this.ty - this.startY) * e - Math.sin(Math.PI * t) * 80;
      this.rotation += this.spin * dt;
    }
    draw() {
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate(this.rotation);
      ctx.fillStyle = this.color;
      ctx.shadowColor = this.color;
      ctx.shadowBlur = 25;
      drawStar(ctx, this.size);
      ctx.restore();
    }
    get arrived() {
      return this.age >= this.duration;
    }
  }

  const FIREWORK_STANDARD = {
    flashInner: 40,
    flashOuter: 60,
    ringSize: 15,
    mainBurstDensity: 40,
    mainBurstDensityHigh: 60,
    secondaryBursts: 3,
    secondaryDensity: 12,
  };

  function spawnParticles(x, y, c, n = 18) {
    if (reducedMotion && particles.length >= FX_LIMITS.maxParticles()) return;

    const flashInner = reducedMotion
      ? Math.max(10, FIREWORK_STANDARD.flashInner * 0.45)
      : FIREWORK_STANDARD.flashInner;
    const flashOuter = reducedMotion
      ? Math.max(16, FIREWORK_STANDARD.flashOuter * 0.45)
      : FIREWORK_STANDARD.flashOuter;
    pushParticleSafely(
      new P(x, y, 0, 0, flashInner, '#ffffff', reducedMotion ? 0.18 : 0.3, 0, 'flash'),
    );
    pushParticleSafely(new P(x, y, 0, 0, flashOuter, c, reducedMotion ? 0.22 : 0.4, 0, 'flash'));
    if (!reducedMotion)
      pushParticleSafely(new P(x, y, 0, 0, FIREWORK_STANDARD.ringSize, '#ffffff', 0.4, 0, 'ring'));

    const burstCount = reducedMotion
      ? Math.min(10, n)
      : n > 20
        ? FIREWORK_STANDARD.mainBurstDensityHigh
        : FIREWORK_STANDARD.mainBurstDensity;
    for (let i = 0; i < burstCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = (reducedMotion ? 120 : 200) + Math.random() * (reducedMotion ? 260 : 800);
      const size = (reducedMotion ? 5 : 8) + Math.random() * (reducedMotion ? 5 : 12);
      pushParticleSafely(
        new P(
          x,
          y,
          Math.cos(a) * s,
          Math.sin(a) * s * 0.7 - (reducedMotion ? 90 : 200),
          size,
          c,
          (reducedMotion ? 0.45 : 0.8) + Math.random() * (reducedMotion ? 0.35 : 0.8),
          (Math.random() - 0.5) * (reducedMotion ? 6 : 15),
          'star',
        ),
      );
      if (!reducedMotion && i % 2 === 0) {
        pushParticleSafely(
          new P(
            x,
            y,
            Math.cos(a) * s * 1.2,
            Math.sin(a) * s * 0.8 - 250,
            4 + Math.random() * 4,
            '#ffffff',
            0.5 + Math.random() * 0.5,
            (Math.random() - 0.5) * 20,
            'spark',
          ),
        );
      }
    }

    if (!reducedMotion && particles.length < FX_LIMITS.secondaryBusyThreshold()) {
      for (let j = 0; j < FIREWORK_STANDARD.secondaryBursts; j++) {
        const delay = 100 + j * 100;
        const burstTimer = setTimeout(() => {
          pendingFxTimeouts.delete(burstTimer);
          if (isDestroyed) return;
          if (particles.length >= FX_LIMITS.secondaryBusyThreshold()) return;
          const bx = x + (Math.random() - 0.5) * 100;
          const by = y + (Math.random() - 0.5) * 100;
          for (let k = 0; k < FIREWORK_STANDARD.secondaryDensity; k++) {
            const a = Math.random() * Math.PI * 2;
            const s = 100 + Math.random() * 300;
            pushParticleSafely(
              new P(
                bx,
                by,
                Math.cos(a) * s,
                Math.sin(a) * s * 0.7,
                5,
                '#ffd166',
                0.5,
                (Math.random() - 0.5) * 10,
                'star',
              ),
            );
          }
          trimParticles();
          ensureLoopRunning();
        }, delay);
        pendingFxTimeouts.add(burstTimer);
      }
    }
    trimParticles();
    ensureLoopRunning();
  }
  function animateStar(team, src) {
    const s = src.getBoundingClientRect(),
      tEl =
        document.getElementById('miniCounter-' + team.id) ||
        document.getElementById('scoreBig-' + team.id) ||
        document.getElementById('scoreCounter-' + team.id),
      t = tEl ? tEl.getBoundingClientRect() : s;
    const desired = reducedMotion ? 1 : 3;
    const available = Math.max(0, FX_LIMITS.maxFlying() - flying.length);
    const count = Math.min(desired, available);
    for (let i = 0; i < count; i++)
      flying.push(
        new F(
          s.left + s.width / 2 + (Math.random() - 0.5) * 18,
          s.top + s.height / 2 + (Math.random() - 0.5) * 12,
          t.left + t.width / 2 + (Math.random() - 0.5) * 12,
          t.top + t.height / 2 + (Math.random() - 0.5) * 8,
          team.color || '#ffd166',
        ),
      );
    ensureLoopRunning();
  }
  let last = performance.now();
  let rafHandle = null;
  let isDestroyed = false;
  const pendingFxTimeouts = new Set();

  function ensureLoopRunning() {
    if (isDestroyed || rafHandle !== null) return;
    if (flying.length === 0 && particles.length === 0) return;
    last = performance.now();
    rafHandle = requestAnimationFrame(loop);
  }

  function stopAndClearFx() {
    pendingFxTimeouts.forEach((id) => clearTimeout(id));
    pendingFxTimeouts.clear();
    if (rafHandle !== null) {
      cancelAnimationFrame(rafHandle);
      rafHandle = null;
    }
    particles.length = 0;
    flying.length = 0;
    if (ctx) ctx.clearRect(0, 0, W, H);
  }

  function loop(now) {
    const dt = Math.min(0.032, (now - last) / 1000);
    last = now;
    ctx.clearRect(0, 0, W, H);
    for (let i = flying.length - 1; i >= 0; i--) {
      let f = flying[i];
      f.update(dt);
      f.draw();
      if (f.arrived) {
        spawnParticles(f.tx, f.ty, f.color, 20);
        flying.splice(i, 1);
      }
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      let p = particles[i];
      p.update(dt);
      p.draw();
      if (p.dead) particles.splice(i, 1);
    }
    if (flying.length === 0 && particles.length === 0) {
      ctx.clearRect(0, 0, W, H);
      rafHandle = null;
      return;
    }
    rafHandle = requestAnimationFrame(loop);
  }

  function setFocusMode(enabled, { persist = true } = {}) {
    isFocusMode = Boolean(enabled);
    if (teamsAppEl && teamsAppEl.classList) {
      teamsAppEl.classList.toggle('teams-focus-mode', isFocusMode);
    }
    if (focusModeBtn) {
      focusModeBtn.setAttribute('aria-pressed', String(isFocusMode));
      focusModeBtn.textContent = isFocusMode ? 'Show Full UI' : '⛶ Focus Board';
      focusModeBtn.title = isFocusMode
        ? 'Return to full Teams Starboard view'
        : 'Expand team cards to fill the screen';
    }
    if (persist) {
      StorageService.writeString(FOCUS_MODE_KEY, isFocusMode ? 'true' : 'false');
    }
  }

  function onTeamsKeyDown(e) {
    if (e.key !== 'Escape' || e.defaultPrevented || !isFocusMode) return;
    if (!teamsAppEl || teamsAppEl.style.display === 'none') return;
    const aboutModal = document.getElementById('aboutModal');
    if (aboutModal && !aboutModal.classList.contains('hidden')) return;
    setFocusMode(false);
    if (focusModeBtn && typeof focusModeBtn.focus === 'function') {
      focusModeBtn.focus();
    }
  }

  if (focusModeBtn) {
    focusModeBtn.addEventListener('click', () => setFocusMode(!isFocusMode));
  }
  if (document && typeof document.addEventListener === 'function') {
    document.addEventListener('keydown', onTeamsKeyDown);
  }

  function onAppSwitch(e) {
    if (e && e.detail && e.detail.targetId !== 'teamsApp') {
      stopAndClearFx();
    }
  }
  if (document && typeof document.addEventListener === 'function') {
    document.addEventListener('app-switch', onAppSwitch);
  }

  const savedFocusMode = StorageService.readString(FOCUS_MODE_KEY, 'false') === 'true';
  setFocusMode(savedFocusMode, { persist: false });

  function renderTimerLinkStatus(status) {
    if (!timerLinkBtn) return;
    const isOn = status !== 'off';
    timerLinkBtn.setAttribute('aria-pressed', String(isOn));
    timerLinkBtn.dataset.linkStatus = status;
    const labelEl = timerLinkBtn.querySelector('.timer-link-label');
    if (status === 'connected') {
      if (labelEl) labelEl.textContent = 'Timer: Linked';
      timerLinkBtn.title = 'Connected to i-Teacher Timer (click to disconnect)';
    } else if (status === 'waiting') {
      if (labelEl) labelEl.textContent = 'Timer: Waiting…';
      timerLinkBtn.title = 'Waiting for i-Teacher Timer V4.9.0+ (click to turn off)';
    } else {
      if (labelEl) labelEl.textContent = 'Timer Link';
      timerLinkBtn.title = 'Link live team stars with i-Teacher Timer';
    }
  }

  function onStorageSync(e) {
    if (!e || (e.key !== STORAGE_KEY && e.key !== LAST_STARRED_KEY)) return;
    loadTeams();
    lastStarredTeamId = StorageService.readString(LAST_STARRED_KEY, null);
    render();
    if (timerBridge) {
      void timerBridge.pushState();
    }
  }
  if (typeof addEventListener === 'function') {
    addEventListener('storage', onStorageSync);
  }

  loadTeams();
  if (!teams.length) {
    teams = [
      { id: prefixedUid(), name: 'Blue Rockets', color: '#6ec1ff', stars: 0 },
      { id: prefixedUid(), name: 'Sunflowers', color: '#ffd166', stars: 0 },
      { id: prefixedUid(), name: 'Green Giants', color: '#7ee787', stars: 0 },
    ];
    saveTeams({ syncBridge: false });
  }
  render();

  timerBridge = createTimerBridge({
    storageKey: TIMER_LINK_KEY,
    getState: () => ({ teams, lastStarredTeamId }),
    onRemoteCommand: (cmd) => {
      if (!cmd || !cmd.teamId) return;
      if (cmd.action === 'give') applyRemoteStarDelta(cmd.teamId, 1);
      else if (cmd.action === 'remove') applyRemoteStarDelta(cmd.teamId, -1);
    },
    onStatusChange: renderTimerLinkStatus,
  });

  if (timerLinkBtn) {
    timerLinkBtn.addEventListener('click', () => {
      timerBridge.setEnabled(!timerBridge.isEnabled());
    });
  }

  return {
    setFocusMode,
    timerBridge,
    destroy() {
      isDestroyed = true;
      stopAndClearFx();
      if (timerBridge) {
        timerBridge.destroy();
      }
      if (typeof removeEventListener === 'function') {
        removeEventListener('resize', resize);
        removeEventListener('storage', onStorageSync);
      }
      if (document && typeof document.removeEventListener === 'function') {
        document.removeEventListener('app-switch', onAppSwitch);
        document.removeEventListener('keydown', onTeamsKeyDown);
      }
    },
  };
}
