/**
 * BijoyType Pro — Interactive App Controller
 * Typing.com-inspired gamified Bijoy Bayanno typing tutor + Free Bijoy IME Sandbox
 */

(function () {
  'use strict';

  const {
    FINGERS,
    KEYBOARD_ROWS,
    STEP_INFO_BY_CHAR,
    compileTextToTokens,
    eventToEnglishChar,
    BijoySandboxIME,
  } = window.BijoyEngine;
  const { TRACKS, LESSONS } = window.BijoyLessons;
  const { SIGN_LABELS, symbolSVG, formatBnUI } = window.BnSymbols;
  const { DriveSyncManager, mergeProgress } = window.BijoyDriveSync;

function friendlyBn(ch) {
  return SIGN_LABELS[ch] || ch;
}

const LEGACY_STORAGE_KEY = 'bijoytype_pro_v1';
const GUEST_STORAGE_KEY = 'bijoytype_pro_guest_v1';
const driveSync = new DriveSyncManager();

// ==================== SOUND ENGINE (Web Audio API — zero external files) ====================
class SoundFX {
  constructor() {
    this.ctx = null;
    this.enabled = true;
  }
  ensure() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }
  tick() {
    const ctx = this.ensure();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(620, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(320, ctx.currentTime + 0.03);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.035);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.04);
  }
  tokenDone() {
    const ctx = this.ensure();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(760, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(980, ctx.currentTime + 0.055);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.065);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.07);
  }
  error() {
    const ctx = this.ensure();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(175, ctx.currentTime);
    osc.frequency.linearRampToValueAtTime(135, ctx.currentTime + 0.09);
    gain.gain.setValueAtTime(0.07, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.1);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.11);
  }
  celebrate() {
    const ctx = this.ensure();
    if (!ctx) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = ctx.currentTime + idx * 0.085;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.09, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.25);
    });
  }
}

const sfx = new SoundFX();

// ==================== PERSISTENT STATE (Per-Student Local + Google Drive Sync) ====================
function defaultProgress() {
  return {
    xp: 0,
    completed: {}, // lessonId -> { stars, bestWpm, bestAcc }
    mode: 'classic',
    sound: true,
    theme: 'light',
    showHands: true,
  };
}

function getActiveStorageKey() {
  if (driveSync.user && driveSync.user.email) {
    return `bijoytype_pro_user_${driveSync.user.email.toLowerCase()}`;
  }
  return GUEST_STORAGE_KEY;
}

function loadProgress(key = getActiveStorageKey()) {
  try {
    let raw = localStorage.getItem(key);
    // One-time seamless migration from legacy guest key
    if (!raw && key === GUEST_STORAGE_KEY) {
      raw = localStorage.getItem(LEGACY_STORAGE_KEY);
      if (raw) localStorage.setItem(GUEST_STORAGE_KEY, raw);
    }
    if (raw) return { ...defaultProgress(), ...JSON.parse(raw) };
  } catch (_) {}
  return defaultProgress();
}

let driveSaveTimer = null;
function saveProgress(syncNow = false) {
  try {
    localStorage.setItem(getActiveStorageKey(), JSON.stringify(state.progress));
  } catch (_) {}

  if (driveSync.user) {
    clearTimeout(driveSaveTimer);
    const delay = syncNow ? 0 : 900;
    driveSaveTimer = setTimeout(() => {
      driveSync.saveToDrive(state.progress).catch((err) => {
        if (err && err.message === 'TOKEN_EXPIRED') {
          showToast('Google সেশন শেষ হয়েছে — প্রগ্রেস লোকালি সেভ আছে, আবার লগইন করে সিঙ্ক করো।');
        }
      });
    }, delay);
  }
}

const state = {
  view: 'dashboard', // 'dashboard' | 'stage' | 'sandbox'
  trackFilter: 'all',
  progress: loadProgress(),
  // Active Lesson State
  lesson: null,
  tokens: [],
  tokenIdx: 0,
  stepIdx: 0,
  startedAt: null,
  timerId: null,
  correctKeys: 0,
  wrongKeys: 0,
  streak: 0,
  bestStreak: 0,
  weakTokens: new Map(), // display -> error count
  finished: false,
  // Sandbox IME
  ime: new BijoySandboxIME(),
};

// ==================== DOM REFS ====================
const $ = (id) => document.getElementById(id);
const views = {
  dashboard: $('view-dashboard'),
  stage: $('view-stage'),
  sandbox: $('view-sandbox'),
};

// ==================== INIT ====================
function init() {
  applyTheme(state.progress.theme || 'light');
  sfx.enabled = state.progress.sound !== false;
  updateTopControls();

  buildKeyboard($('stage-keyboard'), false);
  buildKeyboard($('sandbox-keyboard'), true);
  buildHandsSVG($('hands-svg-wrap'));
  populateCheatSheet();
  driveSync.onChange(renderAccountUI);
  renderAccountUI({
    status: driveSync.status,
    user: driveSync.user,
    lastSyncedAt: driveSync.lastSyncedAt,
    hasClientId: Boolean(driveSync.getClientId()),
    isSignedIn: false,
  });
  renderDashboard();
  bindEvents();
}

// ==================== GOOGLE DRIVE ACCOUNT UI ====================
const GOOGLE_G_SVG = `
  <svg viewBox="0 0 24 24" width="16" height="16" focusable="false">
    <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/>
    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/>
    <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/>
    <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/>
  </svg>
`;

function renderAccountUI(snap) {
  const btn = $('btn-account');
  const avatar = $('account-avatar');
  const label = $('account-label');
  const dot = $('sync-dot');

  const signedOutPanel = $('acc-signed-out-panel');
  const signedInPanel = $('acc-signed-in-panel');
  const fileWarn = $('acc-file-warning');
  const setupDetails = $('client-id-setup-details');

  $('current-origin-text').textContent = window.location.origin === 'null' ? 'http://localhost:8765' : window.location.origin;
  fileWarn.hidden = !driveSync.isFileProtocol();
  if (!snap.hasClientId && !driveSync.isFileProtocol()) {
    setupDetails.open = true;
  }
  const existingId = driveSync.getClientId();
  if (existingId && !$('google-client-id-input').value) {
    $('google-client-id-input').value = existingId;
  }

  if (snap.user) {
    btn.classList.add('is-signed-in');
    const firstName = (snap.user.name || 'Student').split(' ')[0];
    label.textContent = firstName;
    if (snap.user.picture) {
      avatar.innerHTML = `<img src="${snap.user.picture}" alt="" referrerpolicy="no-referrer" />`;
    } else {
      avatar.textContent = firstName[0].toUpperCase();
    }
    dot.hidden = false;
    dot.className = 'sync-dot' + (snap.status === 'syncing' ? ' is-syncing' : snap.status === 'error' ? ' is-error' : '');

    signedOutPanel.hidden = true;
    signedInPanel.hidden = false;
    $('acc-user-name').textContent = snap.user.name;
    $('acc-user-email').textContent = snap.user.email;
    const picEl = $('acc-user-pic');
    const initEl = $('acc-user-initials');
    if (snap.user.picture) {
      picEl.src = snap.user.picture;
      picEl.hidden = false;
      initEl.hidden = true;
    } else {
      picEl.hidden = true;
      initEl.hidden = false;
      initEl.textContent = firstName[0].toUpperCase();
    }

    const badge = $('acc-sync-badge');
    badge.classList.toggle('is-error', snap.status === 'error');
    if (snap.status === 'syncing') {
      badge.textContent = '⏳ Google Drive-এ সেভ হচ্ছে...';
    } else if (snap.status === 'error') {
      badge.textContent = '⚠️ সিঙ্ক করতে সমস্যা — আবার লগইন বা Sync বাটনে ক্লিক করো';
    } else {
      const timeStr = snap.lastSyncedAt
        ? snap.lastSyncedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        : '';
      badge.textContent = `☁️ Google Drive-এ সিঙ্ক করা আছে${timeStr ? ` (${timeStr})` : ''}`;
    }
  } else {
    btn.classList.remove('is-signed-in');
    avatar.innerHTML = GOOGLE_G_SVG;
    label.textContent = snap.status === 'signing_in' ? 'লগইন হচ্ছে...' : 'Google লগইন';
    dot.hidden = true;
    signedOutPanel.hidden = false;
    signedInPanel.hidden = true;
  }
}

async function triggerGoogleSignIn() {
  try {
    const { user, remoteProgress } = await driveSync.signIn('select_account');
    // Merge: user's saved local cache + current session progress + Drive cloud progress
    const userLocal = loadProgress(getActiveStorageKey());
    const guestHasWork = Object.keys(state.progress.completed || {}).length > 0;
    const localCombined = guestHasWork ? mergeProgress(userLocal, state.progress) : userLocal;
    state.progress = mergeProgress(localCombined, remoteProgress);

    applyTheme(state.progress.theme || 'light');
    sfx.enabled = state.progress.sound !== false;
    saveProgress(true);
    renderDashboard();
    $('account-dialog').close();
    showToast(`স্বাগতম, ${user.name.split(' ')[0]}! Google Drive সিঙ্ক চালু হয়েছে ☁️`);
  } catch (err) {
    const code = err?.message || '';
    if (code === 'MISSING_CLIENT_ID') {
      $('client-id-setup-details').open = true;
      $('google-client-id-input').focus();
      showToast('প্রথমে নিচে Google Client ID পেস্ট করে সেভ করো!');
    } else if (code === 'FILE_PROTOCOL') {
      showToast('Google লগইনের জন্য http://localhost:8765 বা অনলাইন URL থেকে ওপেন করো।');
    } else if (code === 'GIS_NOT_LOADED') {
      showToast('ইন্টারনেট সংযোগ চেক করো — Google Login স্ক্রিপ্ট লোড হয়নি।');
    } else if (code !== 'popup_closed_by_user') {
      showToast(`Google লগইন সম্পন্ন হয়নি (${code || 'error'})`);
    }
  }
}

function applyTheme(theme) {
  state.progress.theme = theme;
  document.documentElement.dataset.theme = theme;
  $('theme-icon').textContent = theme === 'dark' ? '☀️' : '🌙';
  $('btn-theme-toggle').setAttribute('aria-pressed', String(theme === 'dark'));
}

function updateTopControls() {
  const isClassic = state.progress.mode === 'classic';
  $('mode-label').textContent = isClassic ? 'Classic Order' : 'Logical Order';
  $('btn-mode-toggle').setAttribute('aria-pressed', String(isClassic));
  $('stage-mode-badge').textContent = isClassic
    ? 'Classic Order (কি = D+J)'
    : 'Logical Order (কি = J+D)';

  $('sound-icon').textContent = sfx.enabled ? '🔊' : '🔇';
  $('btn-sound-toggle').setAttribute('aria-pressed', String(sfx.enabled));

  $('btn-toggle-hands').setAttribute('aria-pressed', String(state.progress.showHands));
  $('hands-container').hidden = !state.progress.showHands;

  const totalStars = Object.values(state.progress.completed).reduce((s, r) => s + (r.stars || 0), 0);
  $('nav-stars').textContent = `${totalStars}/${LESSONS.length * 3}`;
  $('nav-xp').textContent = `${state.progress.xp} XP`;
}

// ==================== VIEW NAVIGATION ====================
function switchView(viewName) {
  stopTimer();
  state.view = viewName;
  Object.entries(views).forEach(([name, el]) => {
    el.hidden = name !== viewName;
  });
  document.querySelectorAll('.nav-pill[data-view]').forEach((btn) => {
    const active = btn.dataset.view === viewName;
    btn.classList.toggle('is-active', active);
    if (active) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  });

  if (viewName === 'dashboard') {
    renderDashboard();
  } else if (viewName === 'sandbox') {
    $('sandbox-editor').focus();
  }
}

// ==================== DASHBOARD RENDERING ====================
function renderDashboard() {
  updateTopControls();

  const completedEntries = Object.values(state.progress.completed);
  const doneCount = completedEntries.length;
  const totalStars = completedEntries.reduce((s, r) => s + (r.stars || 0), 0);
  const bestWpm = completedEntries.reduce((m, r) => Math.max(m, r.bestWpm || 0), 0);
  const avgAcc = doneCount
    ? Math.round(completedEntries.reduce((s, r) => s + (r.bestAcc || 0), 0) / doneCount)
    : 0;

  $('dash-completed').textContent = `${doneCount} / ${LESSONS.length}`;
  $('dash-progress-fill').style.inlineSize = `${Math.round((doneCount / LESSONS.length) * 100)}%`;
  $('dash-best-wpm').innerHTML = `${bestWpm} <small>WPM</small>`;
  $('dash-avg-acc').textContent = `${avgAcc}%`;
  $('dash-stars-xp').textContent = `★ ${totalStars}`;
  $('dash-xp-sub').textContent = `${state.progress.xp} XP অর্জিত`;

  // Next uncompleted lesson CTA
  const nextLesson = LESSONS.find((l) => !state.progress.completed[l.id]) || LESSONS[0];
  $('continue-label').textContent = doneCount === 0
    ? `লেসন ১ শুরু করো: ${nextLesson.title.split(':')[0]}`
    : doneCount === LESSONS.length
      ? 'আবার স্পিড টেস্ট দাও!'
      : `পরবর্তী লেসন #${nextLesson.number} শুরু করো`;
  $('btn-continue-lesson').dataset.lessonId = nextLesson.id;

  // Render Tracks & Cards
  const container = $('tracks-container');
  container.innerHTML = '';

  const visibleTracks = state.trackFilter === 'all'
    ? TRACKS
    : TRACKS.filter((t) => t.id === state.trackFilter);

  for (const track of visibleTracks) {
    const trackLessons = LESSONS.filter((l) => l.track === track.id);
    const sec = document.createElement('section');

    const header = document.createElement('div');
    header.className = 'track-section-header';
    header.innerHTML = `
      <div>
        <h2><span class="track-pill ${track.accent}">${track.badge}</span> ${track.title}</h2>
        <p class="track-subtitle">${track.subtitle}</p>
      </div>
    `;
    sec.appendChild(header);

    const grid = document.createElement('div');
    grid.className = 'lesson-grid';

    for (const lesson of trackLessons) {
      const rec = state.progress.completed[lesson.id];
      const stars = rec ? rec.stars : 0;
      const card = document.createElement('article');
      card.className = `lesson-card${rec ? ' is-done' : ''}`;

      const starsHtml = [1, 2, 3]
        .map((n) => `<span class="${n <= stars ? 'lit' : ''}">★</span>`)
        .join('');

      const badgesHtml = lesson.newKeys
        .slice(0, 5)
        .map((k) => `<span class="key-chip">${formatBnUI(k)}</span>`)
        .join('');

      card.innerHTML = `
        <div>
          <div class="lesson-card-top">
            <span class="lesson-num">লেসন ${lesson.number}${rec ? ' ✓' : ''}</span>
            <span class="card-stars" aria-label="${stars} of 3 stars">${starsHtml}</span>
          </div>
          <h3>${formatBnUI(lesson.title)}</h3>
          <p>${formatBnUI(lesson.subtitle)}</p>
        </div>
        <div class="key-badges">${badgesHtml}</div>
        <div class="lesson-card-footer">
          <span class="lesson-record">
            ${rec ? `${rec.bestWpm} WPM • ${rec.bestAcc}%` : `টার্গেট ${lesson.targetWpm} WPM • +${lesson.xp} XP`}
          </span>
          <button type="button" class="btn-start-card" data-start-lesson="${lesson.id}">
            ${rec ? 'আবার করো' : 'শুরু করো ▶'}
          </button>
        </div>
      `;
      grid.appendChild(card);
    }

    sec.appendChild(grid);
    container.appendChild(sec);
  }
}

// ==================== START & RUN LESSON ====================
function startLesson(lessonId) {
  const lesson = LESSONS.find((l) => l.id === lessonId) || LESSONS[0];
  state.lesson = lesson;
  state.tokens = compileTextToTokens(lesson.text, state.progress.mode);
  state.tokenIdx = 0;
  state.stepIdx = 0;
  state.startedAt = null;
  state.correctKeys = 0;
  state.wrongKeys = 0;
  state.streak = 0;
  state.bestStreak = 0;
  state.weakTokens = new Map();
  state.finished = false;
  stopTimer();

  $('stage-badge').textContent = `লেসন ${lesson.number}`;
  $('stage-lesson-title').innerHTML = formatBnUI(lesson.title);
  $('stage-tip-text').innerHTML = formatBnUI(lesson.tip);
  $('timer-label').textContent = lesson.timeLimitSec ? 'Remaining' : 'Time';
  $('live-timer').textContent = lesson.timeLimitSec ? formatTime(lesson.timeLimitSec) : '0:00';
  $('live-wpm').textContent = '0';
  $('live-acc').textContent = '100%';
  $('live-streak').textContent = '🔥 0';
  $('streak-pill').classList.remove('is-hot');
  updateProgressBar();

  renderTokenStream();
  switchView('stage');
  updateActiveHighlight();
  $('prompt-card').focus();
}

function renderTokenStream() {
  const stream = $('token-stream');
  stream.innerHTML = '';

  // Group non-space tokens into words so words never break awkwardly mid-syllable
  let wordEl = document.createElement('span');
  wordEl.className = 'word-group';

  state.tokens.forEach((tok, idx) => {
    const span = document.createElement('span');
    span.id = `tok-${idx}`;
    const isSpace = tok.display === ' ';
    span.className = `tok${isSpace ? ' tok-space' : ''}`;
    span.textContent = isSpace ? ' ' : tok.display;

    if (isSpace) {
      if (wordEl.childNodes.length) {
        stream.appendChild(wordEl);
        wordEl = document.createElement('span');
        wordEl.className = 'word-group';
      }
      stream.appendChild(span);
    } else {
      wordEl.appendChild(span);
    }
  });
  if (wordEl.childNodes.length) stream.appendChild(wordEl);
}

function updateActiveHighlight() {
  if (state.finished || state.tokenIdx >= state.tokens.length) return;

  const activeTokEl = $(`tok-${state.tokenIdx}`);
  if (activeTokEl) {
    document.querySelectorAll('.tok.is-active').forEach((el) => el.classList.remove('is-active'));
    activeTokEl.classList.add('is-active');
    activeTokEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  const tok = state.tokens[state.tokenIdx];
  const currentStep = tok.steps[state.stepIdx];

  // Update Live Stepper Pill Bar
  $('stepper-target-bn').textContent = tok.display === ' ' ? 'স্পেস' : tok.display;
  const pillsWrap = $('stepper-pills');
  pillsWrap.innerHTML = '';

  tok.steps.forEach((step, idx) => {
    if (idx > 0) {
      const arrow = document.createElement('span');
      arrow.className = 'step-arrow';
      arrow.textContent = '→';
      arrow.setAttribute('aria-hidden', 'true');
      pillsWrap.appendChild(arrow);
    }
    const pill = document.createElement('span');
    pill.className = 'step-pill' + (idx < state.stepIdx ? ' is-done' : idx === state.stepIdx ? ' is-current' : '');
    const mark = idx < state.stepIdx ? '✓' : idx === state.stepIdx ? '👈' : '';
    const iconHtml = symbolSVG(step.bnLabel);
    const extraLabel = SIGN_LABELS[step.bnLabel] ? ` ${SIGN_LABELS[step.bnLabel]}` : '';
    pill.innerHTML = `<kbd>${step.enLabel}</kbd> <span>(${iconHtml}${extraLabel})</span> ${mark}`;
    pillsWrap.appendChild(pill);
  });

  // Update finger hint & visual keyboard + hands highlight
  if (currentStep) {
    const f = FINGERS[currentStep.finger];
    const iconHtml = symbolSVG(currentStep.bnLabel);
    if (currentStep.shift && currentStep.shiftFinger) {
      const sf = FINGERS[currentStep.shiftFinger];
      $('stepper-finger-hint').innerHTML =
        `${sf.bn} (${currentStep.shiftCode === 'ShiftLeft' ? 'L Shift' : 'R Shift'}) + ${f.bn} → ${currentStep.enLabel} (${iconHtml})`;
    } else {
      $('stepper-finger-hint').innerHTML = `${f.bn} (${f.name}) → ${currentStep.enLabel} (${iconHtml})`;
    }
    highlightKeyboardAndHands(currentStep);
  }
}

function highlightKeyboardAndHands(step) {
  const kb = $('stage-keyboard');
  kb.querySelectorAll('.is-target, .is-shift-target').forEach((el) => {
    el.classList.remove('is-target', 'is-shift-target');
  });

  if (step) {
    const mainKey = kb.querySelector(`[data-code="${step.code}"]`);
    if (mainKey) mainKey.classList.add('is-target');
    if (step.shift && step.shiftCode) {
      const shiftKey = kb.querySelector(`[data-code="${step.shiftCode}"]`);
      if (shiftKey) shiftKey.classList.add('is-shift-target');
    }
  }

  // Highlight fingers on SVG Hands
  document.querySelectorAll('.finger-shape').forEach((el) => {
    el.classList.remove('is-active-main', 'is-active-shift');
  });
  if (step) {
    const mainFinger = document.querySelector(`.finger-shape[data-finger="${step.finger}"]`);
    if (mainFinger) mainFinger.classList.add('is-active-main');
    if (step.shift && step.shiftFinger) {
      const shiftFinger = document.querySelector(`.finger-shape[data-finger="${step.shiftFinger}"]`);
      if (shiftFinger) shiftFinger.classList.add('is-active-shift');
    }
  }
}

function handleStageInput(enChar, physicalCode) {
  if (state.finished || !state.lesson) return;
  const tok = state.tokens[state.tokenIdx];
  if (!tok) return;
  const expectedStep = tok.steps[state.stepIdx];
  if (!expectedStep) return;

  if (!state.startedAt) {
    state.startedAt = Date.now();
    startTimer();
  }

  flashVisualKey($('stage-keyboard'), physicalCode || expectedStep.code, enChar === expectedStep.keyChar);

  if (enChar === expectedStep.keyChar) {
    state.correctKeys += 1;
    state.streak += 1;
    if (state.streak > state.bestStreak) state.bestStreak = state.streak;

    state.stepIdx += 1;
    if (state.stepIdx >= tok.steps.length) {
      // Completed entire Bangla grapheme cluster!
      const el = $(`tok-${state.tokenIdx}`);
      if (el) {
        el.classList.remove('is-active', 'is-error');
        el.classList.add('is-done');
      }
      state.tokenIdx += 1;
      state.stepIdx = 0;
      sfx.tokenDone();
      updateProgressBar();

      if (state.tokenIdx >= state.tokens.length) {
        finishLesson();
        return;
      }
    } else {
      sfx.tick();
    }
    updateLiveMetrics();
    updateActiveHighlight();
  } else {
    state.wrongKeys += 1;
    state.streak = 0;
    sfx.error();

    const label = tok.display === ' ' ? 'Space' : `${tok.display} (${tok.steps.map((s) => s.enLabel).join('+')})`;
    state.weakTokens.set(label, (state.weakTokens.get(label) || 0) + 1);

    const el = $(`tok-${state.tokenIdx}`);
    if (el) {
      el.classList.remove('is-error');
      void el.offsetWidth; // restart shake
      el.classList.add('is-error');
      setTimeout(() => el.classList.remove('is-error'), 280);
    }
    updateLiveMetrics();
  }
}

function updateProgressBar() {
  const pct = state.tokens.length ? Math.round((state.tokenIdx / state.tokens.length) * 100) : 0;
  $('stage-progress-fill').style.inlineSize = `${pct}%`;
  $('stage-progressbar').setAttribute('aria-valuenow', String(pct));
}

function computeStats() {
  const elapsedSec = state.startedAt ? Math.max(1, (Date.now() - state.startedAt) / 1000) : 0;
  const elapsedMin = elapsedSec / 60;
  const totalTyped = state.correctKeys + state.wrongKeys;
  const accuracy = totalTyped ? Math.round((state.correctKeys / totalTyped) * 100) : 100;
  // Standard 5 keystrokes = 1 word; penalize net WPM lightly for errors
  const grossWpm = elapsedMin > 0 ? (state.correctKeys / 5) / elapsedMin : 0;
  const netWpm = Math.max(0, Math.round(grossWpm));
  return { elapsedSec: Math.round(elapsedSec), wpm: netWpm, accuracy };
}

function updateLiveMetrics() {
  const { wpm, accuracy } = computeStats();
  $('live-wpm').textContent = String(wpm);
  $('live-acc').textContent = `${accuracy}%`;
  $('live-streak').textContent = `🔥 ${state.streak}`;
  $('streak-pill').classList.toggle('is-hot', state.streak >= 10);
}

function startTimer() {
  stopTimer();
  state.timerId = setInterval(() => {
    if (!state.startedAt || state.finished) return;
    const elapsed = Math.floor((Date.now() - state.startedAt) / 1000);
    if (state.lesson.timeLimitSec) {
      const rem = Math.max(0, state.lesson.timeLimitSec - elapsed);
      $('live-timer').textContent = formatTime(rem);
      updateLiveMetrics();
      if (rem === 0) finishLesson();
    } else {
      $('live-timer').textContent = formatTime(elapsed);
      updateLiveMetrics();
    }
  }, 300);
}

function stopTimer() {
  if (state.timerId) {
    clearInterval(state.timerId);
    state.timerId = null;
  }
}

function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function finishLesson() {
  state.finished = true;
  stopTimer();
  updateProgressBar();

  const { wpm, accuracy } = computeStats();
  const target = state.lesson.targetWpm || 18;

  let stars = 1;
  if (accuracy >= 95 && wpm >= target) stars = 3;
  else if (accuracy >= 88 && wpm >= Math.round(target * 0.7)) stars = 2;

  const prev = state.progress.completed[state.lesson.id];
  const earnedXp = prev ? Math.round(state.lesson.xp * 0.35) : state.lesson.xp;
  state.progress.xp += earnedXp;
  state.progress.completed[state.lesson.id] = {
    stars: Math.max(stars, prev?.stars || 0),
    bestWpm: Math.max(wpm, prev?.bestWpm || 0),
    bestAcc: Math.max(accuracy, prev?.bestAcc || 0),
  };
  saveProgress(true);
  updateTopControls();

  // Populate Celebration Modal
  $('res-stars').textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
  $('res-title').textContent =
    stars === 3 ? 'অসাধারণ মাস্টারি! 🏆' : stars === 2 ? 'দারুণ উন্নতি করেছো! 🚀' : 'লেসন সম্পন্ন! চালিয়ে যাও 💪';
  $('res-subtitle').innerHTML = `${formatBnUI(state.lesson.title)} — টার্গেট ছিল ${target} WPM`;
  $('res-wpm').textContent = `${wpm} WPM`;
  $('res-acc').textContent = `${accuracy}%`;
  $('res-streak').textContent = `🔥 ${state.bestStreak}`;
  $('res-xp').textContent = `+${earnedXp} XP`;

  // Weak keys feedback
  const weakSorted = [...state.weakTokens.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
  const weakBox = $('res-weak-box');
  if (weakSorted.length) {
    weakBox.hidden = false;
    $('res-weak-list').innerHTML = weakSorted
      .map(([k, cnt]) => `<span class="weak-chip">${k} <small>(×${cnt})</small></span>`)
      .join('');
  } else {
    weakBox.hidden = true;
  }

  // Next lesson button
  const idx = LESSONS.findIndex((l) => l.id === state.lesson.id);
  const next = LESSONS[idx + 1];
  const nextBtn = $('btn-res-next');
  if (next) {
    nextBtn.hidden = false;
    nextBtn.dataset.lessonId = next.id;
    nextBtn.textContent = `লেসন ${next.number}: পরবর্তী লেসন →`;
  } else {
    nextBtn.hidden = true;
  }

  sfx.celebrate();
  launchConfetti();
  $('result-dialog').showModal();
}

// ==================== VISUAL KEYBOARD BUILDER ====================
function buildKeyboard(container, isSandbox) {
  container.innerHTML = '';
  for (const row of KEYBOARD_ROWS) {
    const rowEl = document.createElement('div');
    rowEl.className = 'kb-row';

    for (const key of row) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.code = key.code;
      btn.style.flex = String(key.width);

      const classes = ['kb-key', `f-${key.finger}`];
      if (key.isSpecial) classes.push('is-special');
      if (key.isModifier) classes.push('is-modifier');
      if (key.isSpace) classes.push('is-space');
      btn.className = classes.join(' ');

      if (key.isSpace) {
        btn.innerHTML = `<span class="k-normal">${key.normal}</span>`;
        btn.setAttribute('aria-label', 'Spacebar');
      } else if (key.isSpecial || key.isModifier) {
        btn.innerHTML = `<span class="k-normal">${key.normal || key.en}</span>`;
        btn.setAttribute('aria-label', key.en);
      } else {
        btn.innerHTML = `
          <span class="kb-key-top">
            <span class="k-en">${key.en}</span>
            <span class="k-shift" lang="bn">${symbolSVG(key.shift)}</span>
          </span>
          <span class="k-normal" lang="bn">${symbolSVG(key.normal)}</span>
          ${key.bump ? '<span class="k-bump" aria-hidden="true"></span>' : ''}
        `;
        btn.setAttribute('aria-label', `Key ${key.en}, Bijoy ${friendlyBn(key.normal)}, Shift ${friendlyBn(key.shift)}`);
      }

      // Click support for teacher projector demos / touch practice
      btn.addEventListener('click', (ev) => {
        if (key.isModifier) return;
        if (key.code === 'Backspace') {
          if (isSandbox) updateSandboxUI(state.ime.backspace());
          return;
        }
        if (key.code === 'Enter') {
          if (isSandbox) {
            state.ime.output += '\n';
            state.ime.pendingPreKar = null;
            state.ime.pendingLink = false;
            state.ime.pendingConjunct = false;
            updateSandboxUI(state.ime.getDisplayText());
          }
          return;
        }
        if (key.isSpecial) return;
        const char = key.isSpace ? ' ' : (ev.shiftKey ? (key.shiftEn || key.en) : key.en);
        if (isSandbox) {
          feedSandbox(char, key.code);
        } else if (state.view === 'stage') {
          // If clicking in stage, auto-match Shift if it's the target key to help projector demo!
          const tok = state.tokens[state.tokenIdx];
          const step = tok?.steps[state.stepIdx];
          const clickChar = step && step.code === key.code ? step.keyChar : char;
          handleStageInput(clickChar, key.code);
        }
      });

      rowEl.appendChild(btn);
    }
    container.appendChild(rowEl);
  }
}

function flashVisualKey(kbEl, code, isOk) {
  const btn = kbEl.querySelector(`[data-code="${code}"]`);
  if (!btn) return;
  btn.classList.add('is-pressed');
  if (isOk === false) btn.classList.add('is-wrong');
  setTimeout(() => {
    btn.classList.remove('is-pressed', 'is-wrong');
  }, 150);
}

// ==================== 10-FINGER HANDS SVG ====================
function buildHandsSVG(container) {
  container.innerHTML = `
    <svg class="hands-svg" viewBox="0 0 460 120" xmlns="http://www.w3.org/2000/svg">
      <!-- Left Hand -->
      <g transform="translate(22, 6)">
        <rect class="hand-palm" x="34" y="54" width="112" height="52" rx="22" />
        <rect class="finger-shape" data-finger="lp" x="28" y="24" width="20" height="44" rx="10" />
        <rect class="finger-shape" data-finger="lr" x="55" y="10" width="21" height="54" rx="10.5" />
        <rect class="finger-shape" data-finger="lm" x="83" y="4" width="22" height="60" rx="11" />
        <rect class="finger-shape" data-finger="li" x="112" y="12" width="22" height="52" rx="11" />
        <rect class="finger-shape" data-finger="lt" x="142" y="52" width="38" height="20" rx="10" transform="rotate(24 142 52)" />
        <text x="90" y="90" text-anchor="middle" font-size="12" font-weight="700" fill="currentColor" opacity="0.65">বাম হাত</text>
      </g>
      <!-- Right Hand -->
      <g transform="translate(248, 6)">
        <rect class="hand-palm" x="44" y="54" width="112" height="52" rx="22" />
        <rect class="finger-shape" data-finger="rt" x="10" y="68" width="38" height="20" rx="10" transform="rotate(-24 10 68)" />
        <rect class="finger-shape" data-finger="ri" x="56" y="12" width="22" height="52" rx="11" />
        <rect class="finger-shape" data-finger="rm" x="85" y="4" width="22" height="60" rx="11" />
        <rect class="finger-shape" data-finger="rr" x="114" y="10" width="21" height="54" rx="10.5" />
        <rect class="finger-shape" data-finger="rp" x="142" y="24" width="20" height="44" rx="10" />
        <text x="100" y="90" text-anchor="middle" font-size="12" font-weight="700" fill="currentColor" opacity="0.65">ডান হাত</text>
      </g>
    </svg>
  `;
}

// ==================== FREE BIJOY SANDBOX ====================
function feedSandbox(enChar, code) {
  sfx.tick();
  flashVisualKey($('sandbox-keyboard'), code, true);
  const text = state.ime.feed(enChar);
  updateSandboxUI(text);
}

function updateSandboxUI(text) {
  $('sandbox-output').textContent = text;
  const chars = Array.from(text.replace(/\s+/g, '')).length;
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  $('sandbox-chars').textContent = String(chars);
  $('sandbox-words').textContent = String(words);

  const hist = $('sandbox-history');
  if (!state.ime.history.length) {
    hist.innerHTML = '<span class="trail-empty">ইংরেজি কীবোর্ডে যেকোনো কী চাপো...</span>';
  } else {
    hist.innerHTML = state.ime.history
      .map((h) => `<span class="trail-chip">${h.en} → ${symbolSVG(h.bn)}</span>`)
      .join('');
  }
}

// ==================== PRINTABLE CHEAT SHEET ====================
function populateCheatSheet() {
  const vowels = [
    ['অ', 'Shift+F'], ['আ', 'g + f'], ['ই', 'g + d'], ['ঈ', 'g + Shift+D'],
    ['উ', 'g + s'], ['ঊ', 'g + Shift+S'], ['ঋ', 'g + a'], ['এ', 'g + c'],
    ['ঐ', 'g + Shift+C'], ['ও', 'x'], ['ঔ', 'g + Shift+X'],
  ];
  const kars = [
    ['{া} (কা)', 'j + f'], ['{ি} (কি)', 'd + j'], ['{ী} (কী)', 'j + Shift+D'],
    ['{ু} (কু)', 'j + s'], ['{ূ} (কূ)', 'j + Shift+S'], ['{ৃ} (কৃ)', 'j + a'],
    ['{ে} (কে)', 'c + j'], ['{ৈ} (কৈ)', 'Shift+C + j'], ['{ো} (কো)', 'c + j + f'],
    ['{ৌ} (কৌ)', 'c + j + Shift+X'],
  ];
  const special = [
    ['{্} (হসন্ত)', 'g'], ['। (দাঁড়ি)', 'Shift+G'], ['{্র} (র-ফলা)', 'z'],
    ['{্য} (য-ফলা)', 'Shift+Z'], ['{র্} (রেফ)', 'বর্ণ + Shift+A'], ['ৎ (খণ্ড ত)', '\\'],
    ['{ঃ} (বিসর্গ)', 'Shift+\\'], ['{ঁ} (চন্দ্রবিন্দু)', 'Shift+7'], ['{ং} (অনুস্বার)', 'Shift+Q'],
    ['৳ (টাকা)', 'Shift+4'],
  ];
  const juktakkhor = [
    ['ক্ষ', 'j + g + N'], ['জ্ঞ', 'u + g + I'], ['হ্ম', 'i + g + m'], ['ক্ত', 'j + g + k'],
    ['ন্ত', 'b + g + k'], ['ন্দ', 'b + g + l'], ['ন্ধ', 'b + g + L'], ['স্ত', 'n + g + k'],
    ['ম্প', 'm + g + r'], ['ঙ্গ', 'q + g + o'], ['ত্ত', 'k + g + k'], ['ত্ম', 'k + g + m'],
    ['দ্ম', 'l + g + m'], ['দ্ধ', 'l + g + L'], ['স্ব', 'n + g + h'], ['ষ্ট', 'N + g + t'],
    ['ঞ্চ', 'I + g + y'], ['ঞ্জ', 'I + g + u'], ['ত্র', 'k + z'], ['প্র', 'r + z'],
  ];

  const renderList = (elId, items) => {
    $(elId).innerHTML = items
      .map(([bn, keys]) => `<div class="cs-item"><span class="cs-bn" lang="bn">${formatBnUI(bn)}</span><span class="cs-keys">${keys}</span></div>`)
      .join('');
  };
  renderList('cs-vowels', vowels);
  renderList('cs-kars', kars);
  renderList('cs-special', special);
  renderList('cs-juktakkhor', juktakkhor);
}

// ==================== CONFETTI CELEBRATION ====================
function launchConfetti() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const canvas = $('confetti-canvas');
  const ctx = canvas.getContext('2d');
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;

  const colors = ['#1a73e8', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6'];
  const pieces = Array.from({ length: 85 }, () => ({
    x: canvas.width * (0.2 + Math.random() * 0.6),
    y: canvas.height * 0.3,
    vx: (Math.random() - 0.5) * 11,
    vy: -Math.random() * 10 - 3,
    size: 5 + Math.random() * 6,
    rot: Math.random() * Math.PI * 2,
    vrot: (Math.random() - 0.5) * 0.25,
    color: colors[Math.floor(Math.random() * colors.length)],
    life: 1,
  }));

  function frame() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    let alive = false;
    for (const p of pieces) {
      if (p.life <= 0) continue;
      alive = true;
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.32;
      p.rot += p.vrot;
      p.life -= 0.015;
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
      ctx.restore();
    }
    if (alive) requestAnimationFrame(frame);
    else ctx.clearRect(0, 0, canvas.width, canvas.height);
  }
  requestAnimationFrame(frame);
}

// ==================== TOAST ====================
let toastTimer = null;
function showToast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    t.hidden = true;
  }, 2400);
}

// ==================== EVENT BINDINGS ====================
function bindEvents() {
  // Nav switching
  $('brand-home').addEventListener('click', () => switchView('dashboard'));
  document.querySelectorAll('.nav-pill[data-view]').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });
  $('btn-hero-sandbox').addEventListener('click', () => switchView('sandbox'));
  $('btn-back-dashboard').addEventListener('click', () => switchView('dashboard'));

  // Continue CTA & Card start delegation
  $('btn-continue-lesson').addEventListener('click', (e) => {
    startLesson(e.currentTarget.dataset.lessonId || LESSONS[0].id);
  });
  $('tracks-container').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-start-lesson]');
    if (btn) startLesson(btn.dataset.startLesson);
  });

  // Track filters
  document.querySelectorAll('.filter-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      state.trackFilter = tab.dataset.track;
      document.querySelectorAll('.filter-tab').forEach((t) => {
        const active = t === tab;
        t.classList.toggle('is-active', active);
        t.setAttribute('aria-selected', String(active));
      });
      renderDashboard();
    });
  });

  // Top Controls
  $('btn-mode-toggle').addEventListener('click', () => {
    state.progress.mode = state.progress.mode === 'classic' ? 'logical' : 'classic';
    saveProgress();
    updateTopControls();
    showToast(
      state.progress.mode === 'classic'
        ? 'Bijoy Classic Order চালু (কি = d + j)'
        : 'Unicode Logical Order চালু (কি = j + d)'
    );
    if (state.view === 'stage' && state.lesson) {
      startLesson(state.lesson.id);
    }
  });

  $('btn-sound-toggle').addEventListener('click', () => {
    sfx.enabled = !sfx.enabled;
    state.progress.sound = sfx.enabled;
    saveProgress();
    updateTopControls();
    if (sfx.enabled) sfx.tick();
  });

  $('btn-theme-toggle').addEventListener('click', () => {
    applyTheme(state.progress.theme === 'dark' ? 'light' : 'dark');
    saveProgress();
  });

  $('btn-toggle-hands').addEventListener('click', () => {
    state.progress.showHands = !state.progress.showHands;
    saveProgress();
    updateTopControls();
  });

  $('btn-restart-lesson').addEventListener('click', () => {
    if (state.lesson) startLesson(state.lesson.id);
  });

  $('btn-reset-progress').addEventListener('click', () => {
    if (window.confirm('তোমার সব লেসন প্রগ্রেস ও স্টার রিসেট করতে চাও?')) {
      state.progress.xp = 0;
      state.progress.completed = {};
      saveProgress();
      renderDashboard();
      showToast('প্রগ্রেস রিসেট করা হয়েছে!');
    }
  });

  // Cheat sheet modal
  const csDialog = $('cheatsheet-dialog');
  $('btn-open-cheatsheet').addEventListener('click', () => csDialog.showModal());
  $('btn-close-sheet').addEventListener('click', () => csDialog.close());
  $('btn-print-sheet').addEventListener('click', () => window.print());
  csDialog.addEventListener('click', (e) => {
    if (e.target === csDialog) csDialog.close();
  });

  // Google Drive Account & Sync modal
  const accDialog = $('account-dialog');
  $('btn-account').addEventListener('click', () => accDialog.showModal());
  $('btn-close-account').addEventListener('click', () => accDialog.close());
  accDialog.addEventListener('click', (e) => {
    if (e.target === accDialog) accDialog.close();
  });

  $('btn-google-signin').addEventListener('click', () => triggerGoogleSignIn());

  $('client-id-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const val = $('google-client-id-input').value.trim();
    if (!val || !val.includes('.apps.googleusercontent.com')) {
      showToast('সঠিক Google Client ID দাও (শেষে .apps.googleusercontent.com থাকবে)');
      return;
    }
    driveSync.setClientId(val);
    $('client-id-setup-details').open = false;
    showToast('Client ID সেভ হয়েছে! এখন Sign in with Google ক্লিক করো।');
  });

  $('btn-copy-origin').addEventListener('click', async () => {
    const origin = $('current-origin-text').textContent;
    try {
      await navigator.clipboard.writeText(origin);
      showToast(`কপি হয়েছে: ${origin}`);
    } catch (_) {
      showToast(origin);
    }
  });

  $('btn-sync-now').addEventListener('click', async () => {
    try {
      await driveSync.saveToDrive(state.progress);
      showToast('Google Drive-এ প্রগ্রেস সিঙ্ক সম্পন্ন ☁️');
    } catch (err) {
      if (err?.message === 'TOKEN_EXPIRED') {
        await triggerGoogleSignIn();
      } else {
        showToast('Drive সিঙ্ক ব্যর্থ হয়েছে — ইন্টারনেট চেক করো।');
      }
    }
  });

  $('btn-google-signout').addEventListener('click', () => {
    driveSync.signOut();
    // Switch cleanly back to Guest storage so the next student at this lab PC never mixes progress!
    state.progress = loadProgress(GUEST_STORAGE_KEY);
    applyTheme(state.progress.theme || 'light');
    sfx.enabled = state.progress.sound !== false;
    renderDashboard();
    accDialog.close();
    showToast('সাইন আউট সম্পন্ন! পরের স্টুডেন্ট এখন লগইন করতে পারবে।');
  });

  // Offline JSON Backup Export / Import
  $('btn-export-json').addEventListener('click', () => {
    const payload = {
      app: 'BijoyType Pro',
      exportedAt: new Date().toISOString(),
      student: driveSync.user ? { name: driveSync.user.name, email: driveSync.user.email } : { name: 'Guest' },
      progress: state.progress,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const tag = driveSync.user ? driveSync.user.name.replace(/\s+/g, '_') : 'guest';
    a.download = `bijoytype-progress-${tag}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('প্রগ্রেস ব্যাকআপ ফাইল ডাউনলোড হয়েছে!');
  });

  $('input-import-json').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      state.progress = mergeProgress(state.progress, parsed);
      saveProgress(true);
      renderDashboard();
      showToast('ব্যাকআপ থেকে প্রগ্রেস লোড হয়েছে!');
    } catch (_) {
      showToast('সঠিক BijoyType Pro .json ফাইল সিলেক্ট করো।');
    } finally {
      e.target.value = '';
    }
  });

  // Result modal actions
  const resDialog = $('result-dialog');
  $('btn-res-next').addEventListener('click', (e) => {
    resDialog.close();
    startLesson(e.currentTarget.dataset.lessonId);
  });
  $('btn-res-retry').addEventListener('click', () => {
    resDialog.close();
    if (state.lesson) startLesson(state.lesson.id);
  });
  $('btn-res-dash').addEventListener('click', () => {
    resDialog.close();
    switchView('dashboard');
  });

  // Sandbox buttons
  $('btn-sandbox-clear').addEventListener('click', () => {
    state.ime.reset();
    updateSandboxUI('');
    $('sandbox-editor').focus();
    showToast('প্যাড পরিষ্কার করা হয়েছে');
  });

  $('btn-sandbox-copy').addEventListener('click', async () => {
    const text = state.ime.getDisplayText();
    if (!text.trim()) {
      showToast('আগে কিছু বাংলা টাইপ করো!');
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      showToast('বাংলা টেক্সট কপি হয়েছে! এখন Word/Docs-এ পেস্ট করো।');
    } catch (_) {
      showToast('কপি করতে টেক্সট সিলেক্ট করে Ctrl+C / Cmd+C চাপো।');
    }
  });

  // Global physical keyboard listener
  window.addEventListener('keydown', (e) => {
    // Ignore when any modal is open
    if ($('result-dialog').open || $('cheatsheet-dialog').open || $('account-dialog').open) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;

    if (state.view === 'stage') {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (state.lesson) startLesson(state.lesson.id);
        return;
      }
      if (e.key === 'Shift' || e.key === 'CapsLock' || e.key === 'Tab') return;
      const enChar = eventToEnglishChar(e);
      if (enChar !== null) {
        e.preventDefault();
        handleStageInput(enChar, e.code);
      }
    } else if (state.view === 'sandbox') {
      if (e.key === 'Shift' || e.key === 'CapsLock' || e.key === 'Tab') return;
      if (e.key === 'Backspace') {
        e.preventDefault();
        flashVisualKey($('sandbox-keyboard'), 'Backspace', true);
        updateSandboxUI(state.ime.backspace());
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        flashVisualKey($('sandbox-keyboard'), 'Enter', true);
        state.ime.output += '\n';
        state.ime.pendingPreKar = null;
        state.ime.pendingLink = false;
        state.ime.pendingConjunct = false;
        updateSandboxUI(state.ime.getDisplayText());
        return;
      }
      const enChar = eventToEnglishChar(e);
      if (enChar !== null) {
        e.preventDefault();
        feedSandbox(enChar, e.code);
      }
    }
  });
}

init();
})();
