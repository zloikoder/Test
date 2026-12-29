const APP_VERSION = '7.7.3';

const HTML_ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
function escHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, ch => HTML_ESC_MAP[ch]);
}

// =========================================================================
// 2. СОСТОЯНИЕ И ХРАНИЛИЩЕ (smena_plus_data)
// =========================================================================
// Постоянный ключ хранилища: не менять при выходе новых версий, чтобы не потерять данные пользователей
const STORAGE_KEY = 'smena_plus_data';

const DEFAULT_SHIFT_TEMPLATES = [
  { id: 'tpl_half_am', name: 'Полдня (до обеда)', start: '08:00', end: '12:00', lunch: 0, color: '#7c3aed', emoji: '🌅', payMode: 'prorate' },
  { id: 'tpl_half_pm', name: 'Полдня (после обеда)', start: '12:45', end: '17:00', lunch: 0, color: '#0284c7', emoji: '🌆', payMode: 'prorate' }
];

const INITIAL_TODAY = getClampedToday();

const DEFAULT_STATE = {
  theme: 'dark',
  activeTab: 'calendar',
  viewYear: INITIAL_TODAY.year,
  viewMonth: INITIAL_TODAY.month,
  moneyDisplayMode: 'net',
  tier: { mode: 'free', source: 'Базовый тариф' },
  settings: {
    scheduleType: '5/2',
    customWorkDays: 2,
    customOffDays: 2,
    cycleStartDate: toDateStr(INITIAL_TODAY.year, INITIAL_TODAY.month, 1),
    workStart: '09:00',
    workEnd: '17:00',
    lunchMinutes: 0,
    weekdayOverrides: {},
    weeklyNorm: 40,
    payType: 'salary',
    baseRate: 100000,
    ratesByType: { salary: 100000, hourly: 600, shift: 5000 },
    inputMode: 'pretax',
    ndflRate: 13,
    advanceDay: 26,
    salaryDay: 11,
    advanceMode: 'days', // 'days' | 'percent' | 'fixed'
    advancePercent: 50,
    advanceFixedAmount: 45000,
    autoShiftPayouts: true,
    tripDailyAllowance: 700,
    scholarshipEnabled: false,
    scholarshipAmount: 3000,
    scholarshipDay: 25,
    scholarshipAutoShift: true,
    scholarshipIncludeInMoney: false,
    nightPayMode: 'hourly',
    nightHourlyType: 'percent',
    nightHourlyPercent: 20,
    nightHourlyRate: 150,
    nightFixedAmount: 1000,
    holidayPayMode: '2x',
    progressiveNdflEnabled: false,
    progressiveNdflPriorIncome: 0,
    progressiveNdflStartMonth: 0
  },
  shiftTemplates: structuredClone(DEFAULT_SHIFT_TEMPLATES),
  cellView: {
    showTitle: true,
    workTitle: 'Работа',
    timeMode: 'total',
    showEmojis: true,
    showPayouts: true,
    showNextMonth: true,
    nextMonthPct: 25,
    nextMonthTransparency: 'medium'
  },
  colors: { ...BRIGHT_COLORS },
  emojis: { ...DEFAULT_EMOJIS },
  overrides: {},
  compOffs: [],
  extraPayouts: [],
  payoutDateOverrides: {},
  actualReceived: {},
  scholarshipOverrides: {},
  vacationOverrides: {},
  sideJobs: []
};

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function normalizeState(p) {
  if (!isPlainObject(p)) return structuredClone(DEFAULT_STATE);
  const pTier = isPlainObject(p.tier) ? p.tier : {};
  const pSettings = isPlainObject(p.settings) ? p.settings : {};
  const pCellView = isPlainObject(p.cellView) ? p.cellView : {};
  const pColors = isPlainObject(p.colors) ? p.colors : {};
  const pEmojis = isPlainObject(p.emojis) ? p.emojis : {};
  const merged = {
    ...structuredClone(DEFAULT_STATE),
    ...p,
    tier: { ...DEFAULT_STATE.tier, ...pTier },
    settings: {
      ...DEFAULT_STATE.settings,
      ...pSettings,
      weekdayOverrides: isPlainObject(pSettings.weekdayOverrides)
        ? pSettings.weekdayOverrides
        : structuredClone(DEFAULT_STATE.settings.weekdayOverrides),
      ratesByType: {
        ...DEFAULT_STATE.settings.ratesByType,
        ...(isPlainObject(pSettings.ratesByType) ? pSettings.ratesByType : {})
      }
    },
    shiftTemplates: Array.isArray(p.shiftTemplates) ? p.shiftTemplates : structuredClone(DEFAULT_SHIFT_TEMPLATES),
    cellView: { ...DEFAULT_STATE.cellView, ...pCellView },
    colors: { ...BRIGHT_COLORS, ...pColors },
    emojis: { ...DEFAULT_EMOJIS, ...pEmojis },
    overrides: isPlainObject(p.overrides) ? p.overrides : {},
    compOffs: Array.isArray(p.compOffs) ? p.compOffs : [],
    extraPayouts: Array.isArray(p.extraPayouts) ? p.extraPayouts : [],
    payoutDateOverrides: isPlainObject(p.payoutDateOverrides) ? p.payoutDateOverrides : {},
    actualReceived: isPlainObject(p.actualReceived) ? p.actualReceived : {},
    scholarshipOverrides: isPlainObject(p.scholarshipOverrides) ? p.scholarshipOverrides : {},
    vacationOverrides: isPlainObject(p.vacationOverrides) ? p.vacationOverrides : {},
    sideJobs: Array.isArray(p.sideJobs) ? p.sideJobs : []
  };
  let vy = Number(merged.viewYear);
  let vm = Number(merged.viewMonth);
  if (!Number.isFinite(vy)) vy = INITIAL_TODAY.year;
  if (!Number.isFinite(vm)) vm = INITIAL_TODAY.month;
  if (vy < MIN_YEAR) { vy = MIN_YEAR; vm = 0; }
  else if (vy > MAX_YEAR) { vy = MAX_YEAR; vm = 11; }
  else vm = Math.max(0, Math.min(11, Math.trunc(vm)));
  const pt = ['salary', 'hourly', 'shift'].includes(merged.settings.payType) ? merged.settings.payType : 'salary';
  merged.settings.payType = pt;
  if (!isPlainObject(pSettings.ratesByType)) {
    merged.settings.ratesByType[pt] = parseNumberOrDefault(merged.settings.baseRate, DEFAULT_STATE.settings.ratesByType[pt]);
  } else {
    merged.settings.baseRate = parseNumberOrDefault(merged.settings.ratesByType[pt], merged.settings.baseRate);
  }
  merged.settings.scholarshipEnabled = !!merged.settings.scholarshipEnabled;
  merged.settings.scholarshipAmount = Math.max(0, parseNumberOrDefault(merged.settings.scholarshipAmount, DEFAULT_STATE.settings.scholarshipAmount));
  merged.settings.scholarshipDay = Math.max(1, Math.min(31, Math.trunc(parseNumberOrDefault(merged.settings.scholarshipDay, DEFAULT_STATE.settings.scholarshipDay))));
  merged.settings.scholarshipAutoShift = merged.settings.scholarshipAutoShift !== undefined ? !!merged.settings.scholarshipAutoShift : true;
  merged.settings.scholarshipIncludeInMoney = !!merged.settings.scholarshipIncludeInMoney;
  merged.settings.nightPayMode = ['hourly', 'fixed'].includes(merged.settings.nightPayMode) ? merged.settings.nightPayMode : 'hourly';
  merged.settings.nightHourlyType = ['percent', 'rate'].includes(merged.settings.nightHourlyType) ? merged.settings.nightHourlyType : 'percent';
  merged.settings.nightHourlyPercent = Math.max(0, parseNumberOrDefault(merged.settings.nightHourlyPercent, 20));
  merged.settings.nightHourlyRate = Math.max(0, parseNumberOrDefault(merged.settings.nightHourlyRate, 150));
  merged.settings.nightFixedAmount = Math.max(0, parseNumberOrDefault(merged.settings.nightFixedAmount, 1000));
  merged.settings.holidayPayMode = ['1x', '1.5x', '2x', '1x_comp'].includes(merged.settings.holidayPayMode) ? merged.settings.holidayPayMode : '2x';
  merged.settings.progressiveNdflEnabled = !!merged.settings.progressiveNdflEnabled;
  merged.settings.progressiveNdflPriorIncome = Math.max(0, parseNumberOrDefault(merged.settings.progressiveNdflPriorIncome, 0));
  const rawPsm = parseNumberOrDefault(merged.settings.progressiveNdflStartMonth, 0);
  merged.settings.progressiveNdflStartMonth = rawPsm < 0 ? -1 : Math.max(0, Math.min(11, Math.trunc(rawPsm)));
  merged.viewYear = vy;
  merged.viewMonth = vm;
  return merged;
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_STATE);
    return normalizeState(JSON.parse(raw));
  } catch {
    return structuredClone(DEFAULT_STATE);
  }
}

let state = loadState();
let swipeAnim = '';
function saveState() { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch {} }
const isPro = () => state.tier.mode === 'pro';

function applyTheme() {
  const th = state.theme === 'light' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', th);
  const meta = document.getElementById('meta-theme-color');
  if (meta) meta.setAttribute('content', th === 'dark' ? '#0f1117' : '#f4f6fb');
  const btn = document.getElementById('btn-theme-toggle');
  if (btn) btn.textContent = th === 'dark' ? '☀️' : '🌙';
}
function toggleTheme() {
  state.theme = state.theme === 'dark' ? 'light' : 'dark';
  saveState(); applyTheme(); render();
}

// =========================================================================
// 3. ЖЁСТКАЯ БЛОКИРОВКА СКРОЛЛА ФОНА (СТЕК МОДАЛОК)
// =========================================================================
let openModalCount = 0;
let lockedScrollY = 0;

function lockBodyScroll() {
  initTelegramSwipeGuard();
  if (openModalCount === 0) {
    lockedScrollY = window.scrollY || window.pageYOffset || 0;
    document.body.style.position = 'fixed';
    document.body.style.top = `-${lockedScrollY}px`;
    document.body.style.left = '0';
    document.body.style.right = '0';
    document.body.style.width = '100%';
    document.body.style.overflow = 'hidden';
  }
  openModalCount++;
}

function unlockBodyScroll() {
  openModalCount = Math.max(0, openModalCount - 1);
  if (openModalCount === 0) {
    document.body.style.position = '';
    document.body.style.top = '';
    document.body.style.left = '';
    document.body.style.right = '';
    document.body.style.width = '';
    document.body.style.overflow = '';
    window.scrollTo(0, lockedScrollY);
  }
}

let numPadHoldDelay = null;
let numPadHoldInterval = null;
function stopNumPadHold() {
  if (numPadHoldDelay) { clearTimeout(numPadHoldDelay); numPadHoldDelay = null; }
  if (numPadHoldInterval) { clearInterval(numPadHoldInterval); numPadHoldInterval = null; }
  document.querySelectorAll('.np-key.is-holding').forEach(el => el.classList.remove('is-holding'));
}

function showModal(headHtml, bodyHtml, footHtml, onMount, opts = {}) {
  const ov = document.getElementById('modal-overlay');
  const sheet = document.getElementById('modal-sheet');
  const wasHidden = ov.classList.contains('hidden');
  const prevBody = !wasHidden ? sheet.querySelector('.sheet-body') : null;
  const prevScrollTop = prevBody ? prevBody.scrollTop : 0;

  resetModalSwipeStyles(ov, sheet);
  ov.className = 'modal-overlay' + (opts.overlayClass ? ' ' + opts.overlayClass : '') + (wasHidden ? ' hidden' : '');
  sheet.className = 'modal-sheet' + (opts.sheetClass ? ' ' + opts.sheetClass : '') + (!wasHidden ? ' no-anim' : '');

  sheet.innerHTML = `
    <div class="sheet-head"><div class="modal-handle"></div>${headHtml}</div>
    <div class="sheet-body">${bodyHtml}</div>
    ${footHtml ? `<div class="sheet-foot">${footHtml}</div>` : ''}
  `;
  if (wasHidden) { ov.classList.remove('hidden'); lockBodyScroll(); }
  else {
    const newBody = sheet.querySelector('.sheet-body');
    if (newBody) newBody.scrollTop = prevScrollTop;
  }
  if (onMount) onMount();
}
function closeModal() {
  const ov = document.getElementById('modal-overlay');
  const sheet = document.getElementById('modal-sheet');
  if (!ov.classList.contains('hidden')) {
    resetModalSwipeStyles(ov, sheet);
    ov.className = 'modal-overlay hidden';
    sheet.className = 'modal-sheet';
    sheet.innerHTML = '';
    unlockBodyScroll();
  }
}
document.getElementById('modal-overlay').onclick = e => { if (e.target.id === 'modal-overlay') closeModal(); };

function showSubModal(headHtml, bodyHtml, footHtml, onMount, opts = {}) {
  const ov = document.getElementById('submodal-overlay');
  const card = document.getElementById('submodal-card');
  const wasHidden = ov.classList.contains('hidden');
  const prevBody = !wasHidden ? card.querySelector('.sheet-body') : null;
  const prevScrollTop = prevBody ? prevBody.scrollTop : 0;

  resetModalSwipeStyles(ov, card);
  ov.className = 'submodal-overlay' + (opts.overlayClass ? ' ' + opts.overlayClass : '') + (wasHidden ? ' hidden' : '');
  card.className = 'submodal-card' + (opts.sheetClass ? ' ' + opts.sheetClass : '') + (!wasHidden ? ' no-anim' : '');

  card.innerHTML = `
    <div class="sheet-head" style="padding-top:14px;">${headHtml}</div>
    <div class="sheet-body">${bodyHtml}</div>
    ${footHtml ? `<div class="sheet-foot" style="padding-bottom:14px;">${footHtml}</div>` : ''}
  `;
  if (wasHidden) { ov.classList.remove('hidden'); lockBodyScroll(); }
  else {
    const newBody = card.querySelector('.sheet-body');
    if (newBody) newBody.scrollTop = prevScrollTop;
  }
  if (onMount) onMount();
}
function closeSubModal() {
  const ov = document.getElementById('submodal-overlay');
  const card = document.getElementById('submodal-card');
  if (!ov.classList.contains('hidden')) {
    resetModalSwipeStyles(ov, card);
    ov.className = 'submodal-overlay hidden';
    card.className = 'submodal-card';
    card.innerHTML = '';
    unlockBodyScroll();
  }
}
document.getElementById('submodal-overlay').onclick = e => { if (e.target.id === 'submodal-overlay') closeSubModal(); };

function showTopModal(headHtml, bodyHtml, footHtml, onMount, opts = {}) {
  const ov = document.getElementById('topmodal-overlay');
  const sheet = document.getElementById('topmodal-sheet');
  const wasHidden = ov.classList.contains('hidden');
  const prevBody = !wasHidden ? sheet.querySelector('.sheet-body') : null;
  const prevScrollTop = prevBody ? prevBody.scrollTop : 0;

  resetModalSwipeStyles(ov, sheet);
  ov.className = 'topmodal-overlay' + (opts.overlayClass ? ' ' + opts.overlayClass : '') + (wasHidden ? ' hidden' : '');
  sheet.className = 'modal-sheet' + (opts.sheetClass ? ' ' + opts.sheetClass : '') + (!wasHidden ? ' no-anim' : '');

  sheet.innerHTML = `
    <div class="sheet-head"><div class="modal-handle"></div>${headHtml}</div>
    <div class="sheet-body">${bodyHtml}</div>
    ${footHtml ? `<div class="sheet-foot">${footHtml}</div>` : ''}
  `;
  if (wasHidden) { ov.classList.remove('hidden'); lockBodyScroll(); }
  else {
    const newBody = sheet.querySelector('.sheet-body');
    if (newBody) newBody.scrollTop = prevScrollTop;
  }
  if (onMount) onMount();
}
function closeTopModal() {
  stopNumPadHold();
  const ov = document.getElementById('topmodal-overlay');
  const sheet = document.getElementById('topmodal-sheet');
  if (!ov.classList.contains('hidden')) {
    resetModalSwipeStyles(ov, sheet);
    ov.className = 'topmodal-overlay hidden';
    sheet.className = 'modal-sheet';
    sheet.innerHTML = '';
    unlockBodyScroll();
  }
}
document.getElementById('topmodal-overlay').onclick = e => { if (e.target.id === 'topmodal-overlay') closeTopModal(); };

// =========================================================================
// 3.1 ЗАЩИТА ОТ СВОРАЧИВАНИЯ В TELEGRAM MINI APP И СВАЙП ЗАКРЫТИЯ ШТОРОК
// =========================================================================
function initTelegramSwipeGuard() {
  try {
    const tg = window.Telegram && window.Telegram.WebApp;
    if (tg) {
      if (typeof tg.ready === 'function') tg.ready();
      if (typeof tg.expand === 'function') tg.expand();
      if (typeof tg.disableVerticalSwipes === 'function') tg.disableVerticalSwipes();
    }
    if (window.TelegramWebviewProxy && typeof window.TelegramWebviewProxy.postEvent === 'function') {
      window.TelegramWebviewProxy.postEvent('web_app_setup_swipe_behavior', JSON.stringify({ allow_vertical_swipe: false }));
    }
  } catch {}
}

function resetModalSwipeStyles(ov, container) {
  if (ov) {
    ov.style.transition = '';
    ov.style.opacity = '';
  }
  if (container) {
    container.classList.remove('is-dragging');
    container.style.transition = '';
    container.style.transform = '';
  }
}

function hasScrolledAncestor(target, stopAt) {
  let el = target;
  while (el && el !== stopAt && el !== document.body) {
    if (el.scrollHeight > el.clientHeight + 1 && el.scrollTop > 1) return true;
    el = el.parentElement;
  }
  const body = stopAt.querySelector('.sheet-body');
  if (body && body.scrollTop > 1) return true;
  return false;
}

function attachSwipeToDismiss(overlayId, containerId, onClose) {
  const ov = document.getElementById(overlayId);
  const container = document.getElementById(containerId);
  if (!ov || !container) return;

  const DEAD_ZONE = 10;
  const MIN_DIST = 100;
  const FLICK_MIN_DIST = 55;
  const FLICK_MIN_VEL = 0.55; // px/ms

  let tracking = false;
  let dragging = false;
  let cancelled = false;
  let closing = false;
  let startedInHead = false;
  let startX = 0, startY = 0;
  let prevY = 0, prevTime = 0;
  let lastY = 0, lastTime = 0;
  let currentDy = 0;

  container.addEventListener('touchstart', e => {
    if (closing || ov.classList.contains('hidden')) return;
    if (!e.touches || e.touches.length !== 1) { tracking = false; return; }

    const target = e.target;
    startedInHead = !!target.closest('.sheet-head, .modal-handle');

    // Не перехватываем интерактивные виджеты (барабаны времени, 2D-цвет, клавиши NumPad, поля ввода)
    if (!startedInHead) {
      if (target.closest('.wheel-wrap, .wheel-col, canvas, .cp-canvas-wrap, .cp-hue-canvas, .np-key, input, textarea')) {
        tracking = false;
        return;
      }
      if (hasScrolledAncestor(target, container)) {
        tracking = false;
        return;
      }
    }

    const t = e.touches[0];
    tracking = true;
    dragging = false;
    cancelled = false;
    startX = t.clientX;
    startY = lastY = prevY = t.clientY;
    lastTime = prevTime = Date.now();
    currentDy = 0;
  }, { passive: true });

  container.addEventListener('touchmove', e => {
    if (!tracking || cancelled || closing || !e.touches || e.touches.length !== 1) return;

    const t = e.touches[0];
    const dx = t.clientX - startX;
    const dy = t.clientY - startY;

    if (!dragging) {
      if (Math.hypot(dx, dy) < DEAD_ZONE) return;

      // Если палец пошёл вверх, по диагонали/вбок или контент успел прокрутиться — отдаём нативному скроллу
      if (dy <= 0 || dy <= Math.abs(dx) * 1.35 || (!startedInHead && hasScrolledAncestor(e.target, container))) {
        cancelled = true;
        tracking = false;
        return;
      }

      dragging = true;
      container.classList.add('is-dragging');
      container.style.transition = 'none';
      ov.style.transition = 'none';
    }

    // Блокируем скролл фона и перехват жеста оболочкой Telegram Mini App
    if (e.cancelable) e.preventDefault();
    e.stopPropagation();

    const now = Date.now();
    if (now - lastTime >= 20) {
      prevY = lastY;
      prevTime = lastTime;
      lastY = t.clientY;
      lastTime = now;
    }

    currentDy = Math.max(0, dy);
    container.style.transform = `translateY(${currentDy}px)`;
    const fade = Math.max(0.35, 1 - currentDy / 520);
    ov.style.opacity = String(fade);
  }, { passive: false });

  const finishDrag = (isCancel) => {
    if (!tracking && !dragging) return;
    tracking = false;

    if (!dragging) {
      cancelled = false;
      return;
    }

    dragging = false;
    const now = Date.now();
    const dt = Math.max(1, now - prevTime);
    const vel = (lastY - prevY) / dt;
    const isFreshFlick = (now - lastTime) < 120;
    const distThreshold = Math.min(130, Math.max(MIN_DIST, container.offsetHeight * 0.25));
    const shouldClose = !isCancel && (
      currentDy >= distThreshold ||
      (currentDy >= FLICK_MIN_DIST && vel >= FLICK_MIN_VEL && isFreshFlick)
    );

    if (shouldClose) {
      closing = true;
      container.style.transition = 'transform 0.24s cubic-bezier(0.22, 1, 0.36, 1)';
      ov.style.transition = 'opacity 0.22s ease-out';
      container.style.transform = 'translateY(105%)';
      ov.style.opacity = '0';
      setTimeout(() => {
        closing = false;
        resetModalSwipeStyles(ov, container);
        onClose();
      }, 240);
    } else {
      container.style.transition = 'transform 0.22s cubic-bezier(0.22, 1, 0.36, 1)';
      ov.style.transition = 'opacity 0.22s ease';
      container.style.transform = 'translateY(0)';
      ov.style.opacity = '1';
      setTimeout(() => {
        if (!dragging && !closing) resetModalSwipeStyles(ov, container);
      }, 230);
    }
  };

  container.addEventListener('touchend', () => finishDrag(false), { passive: true });
  container.addEventListener('touchcancel', () => finishDrag(true), { passive: true });
}

attachSwipeToDismiss('modal-overlay', 'modal-sheet', closeModal);
attachSwipeToDismiss('submodal-overlay', 'submodal-card', closeSubModal);
attachSwipeToDismiss('topmodal-overlay', 'topmodal-sheet', closeTopModal);


let toastTimer = null;
function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2300);
}

// =========================================================================
// 5. ВСТРОЕННАЯ ЦИФРОВАЯ КЛАВИАТУРА (INTERNAL NUMPAD)
// =========================================================================
function openNumPad({ title, unit = '', value = '', allowDecimal = false, min = 0, max = 99999999, allowEmpty = false, onConfirm }) {
  let buf = (value === '' || value === null || value === undefined) ? '' : String(value).replace('.', ',');
  let replaceOnNext = buf !== '';

  const renderDisplay = () => {
    const el = document.getElementById('np-disp');
    if (el) {
      el.textContent = buf === '' ? '0' : buf;
      el.classList.toggle('is-selected', replaceOnNext && buf !== '');
    }
  };

  const head = `
    <div class="row-between">
      <h3 style="margin:0;font-size:16px;font-weight:800;">${escHtml(title || 'Ввод числа')}</h3>
      <button class="btn btn-ghost btn-sm" id="np-x">✕</button>
    </div>
  `;
  const body = `
    <div class="numpad-display">
      <span id="np-disp" class="numpad-val ${replaceOnNext ? 'is-selected' : ''}">${buf === '' ? '0' : buf}</span>
      <div class="numpad-right">
        ${unit ? `<span class="numpad-unit">${unit}</span>` : ''}
        ${allowDecimal ? `<button class="numpad-clear-inline" data-np="C">Очистить</button>` : ''}
      </div>
    </div>
    <div class="numpad-grid">
      ${['1','2','3','4','5','6','7','8','9'].map(k => `<button class="np-key" data-np="${k}">${k}</button>`).join('')}
      <button class="np-key alt" data-np="${allowDecimal ? ',' : 'C'}">${allowDecimal ? ',' : 'C'}</button>
      <button class="np-key" data-np="0">0</button>
      <button class="np-key alt" data-np="back">⌫</button>
    </div>
  `;
  const foot = `
    <div class="grid-2">
      <button id="np-cancel" class="btn btn-ghost btn-confirm">Отмена</button>
      <button id="np-ok" class="btn btn-primary btn-confirm">Готово</button>
    </div>
  `;

  showTopModal(head, body, foot, () => {
    document.getElementById('np-x').onclick = closeTopModal;
    document.getElementById('np-cancel').onclick = closeTopModal;

    const doBackspace = () => {
      replaceOnNext = false;
      if (buf.length > 0) {
        buf = buf.slice(0, -1);
        renderDisplay();
      } else {
        stopNumPadHold();
      }
    };

    document.querySelectorAll('[data-np]').forEach(b => {
      const k = b.dataset.np;
      if (k === 'back') {
        const startHold = e => {
          e.preventDefault();
          stopNumPadHold();
          b.classList.add('is-holding');
          doBackspace();
          numPadHoldDelay = setTimeout(() => {
            numPadHoldInterval = setInterval(doBackspace, 65);
          }, 340);
        };
        b.addEventListener('pointerdown', startHold);
        b.addEventListener('pointerup', stopNumPadHold);
        b.addEventListener('pointercancel', stopNumPadHold);
        b.addEventListener('pointerleave', stopNumPadHold);
        b.addEventListener('lostpointercapture', stopNumPadHold);
        b.addEventListener('contextmenu', e => e.preventDefault());
      } else {
        b.onclick = () => {
          if (k === 'C') {
            buf = '';
            replaceOnNext = false;
          } else if (k === ',') {
            if (replaceOnNext) { buf = '0,'; replaceOnNext = false; }
            else if (!buf.includes(',')) buf = (buf === '' ? '0,' : buf + ',');
          } else {
            if (replaceOnNext) { buf = k; replaceOnNext = false; }
            else if (buf === '0') buf = k;
            else if (buf.length < 11) buf += k;
          }
          renderDisplay();
        };
      }
    });
    document.getElementById('np-ok').onclick = () => {
      stopNumPadHold();
      if (buf === '' && allowEmpty) { closeTopModal(); onConfirm(''); return; }
      let num = parseFloat(buf.replace(',', '.'));
      if (isNaN(num)) num = 0;
      num = Math.max(min, Math.min(max, num));
      closeTopModal();
      onConfirm(num);
    };
  }, { sheetClass: 'numpad-sheet' });
}

// =========================================================================
// 6. ПРОСТОРНЫЕ БЕСКОНЕЧНЫЕ КРУГОВЫЕ БАРАБАНЫ ВРЕМЕНИ (TIME WHEEL)
// =========================================================================
function openTimePicker(currentHHMM, title, onSelect) {
  let [hh, mm] = (currentHHMM || '08:00').split(':').map(Number);
  if (isNaN(hh)) hh = 8;
  if (isNaN(mm)) mm = 0;

  const ITEM_H = 50, COPIES = 5, MID = 2;
  let hItems = '', mItems = '';
  for (let c = 0; c < COPIES; c++) {
    for (let i = 0; i < 24; i++) hItems += `<div class="wheel-item" data-wh="${i}">${pad2(i)}</div>`;
    for (let i = 0; i < 60; i++) mItems += `<div class="wheel-item" data-wm="${i}">${pad2(i)}</div>`;
  }

  const head = `
    <div class="row-between">
      <h3 style="margin:0;font-size:16px;font-weight:800;">🕒 ${escHtml(title || 'Выбор времени')}</h3>
      <span id="tw-live" class="font-extrabold text-primary" style="font-size:20px;">${pad2(hh)}:${pad2(mm)}</span>
    </div>
  `;
  const body = `
    <div class="wheel-wrap">
      <div class="wheel-band"></div>
      <div id="tw-h" class="wheel-col">${hItems}</div>
      <div class="wheel-colon">:</div>
      <div id="tw-m" class="wheel-col">${mItems}</div>
    </div>
  `;
  const foot = `
    <div class="grid-2">
      <button id="tw-cancel" class="btn btn-ghost">Отмена</button>
      <button id="tw-ok" class="btn btn-primary">Выбрать ${pad2(hh)}:${pad2(mm)}</button>
    </div>
  `;

  showSubModal(head, body, foot, () => {
    const colH = document.getElementById('tw-h');
    const colM = document.getElementById('tw-m');
    const liveEl = document.getElementById('tw-live');
    const okBtn = document.getElementById('tw-ok');

    const highlight = () => {
      const str = `${pad2(hh)}:${pad2(mm)}`;
      liveEl.textContent = str;
      okBtn.textContent = `Выбрать ${str}`;
      const curIdxH = Math.round(colH.scrollTop / ITEM_H);
      const curIdxM = Math.round(colM.scrollTop / ITEM_H);
      colH.querySelectorAll('.wheel-item').forEach((el, idx) => el.classList.toggle('active', idx === curIdxH));
      colM.querySelectorAll('.wheel-item').forEach((el, idx) => el.classList.toggle('active', idx === curIdxM));
    };

    // Start in middle copy (#2)
    colH.scrollTop = (MID * 24 + hh) * ITEM_H;
    colM.scrollTop = (MID * 60 + mm) * ITEM_H;
    highlight();

    const bindLoop = (col, cycleLen, setter) => {
      col.addEventListener('scroll', () => {
        let idx = Math.round(col.scrollTop / ITEM_H);
        if (idx < cycleLen) {
          col.scrollTop += cycleLen * 2 * ITEM_H;
          idx += cycleLen * 2;
        } else if (idx >= cycleLen * 4) {
          col.scrollTop -= cycleLen * 2 * ITEM_H;
          idx -= cycleLen * 2;
        }
        const val = ((idx % cycleLen) + cycleLen) % cycleLen;
        setter(val);
        highlight();
      }, { passive: true });
    };

    bindLoop(colH, 24, v => { hh = v; });
    bindLoop(colM, 60, v => { mm = v; });

    colH.querySelectorAll('.wheel-item').forEach((el, idx) => {
      el.onclick = () => colH.scrollTo({ top: idx * ITEM_H, behavior: 'smooth' });
    });
    colM.querySelectorAll('.wheel-item').forEach((el, idx) => {
      el.onclick = () => colM.scrollTo({ top: idx * ITEM_H, behavior: 'smooth' });
    });

    document.getElementById('tw-cancel').onclick = closeSubModal;
    okBtn.onclick = () => { closeSubModal(); onSelect(`${pad2(hh)}:${pad2(mm)}`); };
  });
}

// =========================================================================
// 7. DATE PICKER С ПОДТВЕРЖДЕНИЕМ + БЫСТРЫЙ ВЫБОР МЕСЯЦА И ГОДА
// =========================================================================
function openDatePicker(currentISO, title, onSelect) {
  let sel = currentISO || toDateStr(state.viewYear, state.viewMonth, 1);
  let dt = parseDateStr(sel);
  let py = dt.getFullYear(), pm = dt.getMonth();

  const draw = () => {
    const daysInM = getDaysInMonth(py, pm);
    const firstDow = (new Date(py, pm, 1).getDay() + 6) % 7;
    let grid = '';
    for (let i = 0; i < firstDow; i++) grid += `<div></div>`;
    for (let d = 1; d <= daysInM; d++) {
      const ds = toDateStr(py, pm, d);
      const rf = getRFDayInfo(ds);
      const isSel = ds === sel;
      const style = isSel
        ? `background:var(--primary);color:#fff;font-weight:800;`
        : (rf.isOfficialOff ? `background:var(--rose-soft);color:var(--rose);font-weight:700;` : `background:var(--surface-2);color:var(--text);font-weight:600;`);
      grid += `<button data-dp-d="${ds}" style="height:36px;border:none;border-radius:11px;cursor:pointer;font-size:12px;font-family:inherit;${style}">${d}</button>`;
    }

    const head = `
      <div class="row-between">
        <h3 style="margin:0;font-size:16px;font-weight:800;">📅 ${escHtml(title || 'Выбор даты')}</h3>
        <button class="btn btn-ghost btn-sm" id="dp-close">✕</button>
      </div>
    `;
    const body = `
      <div class="row-between" style="margin-bottom:10px;background:var(--surface-2);padding:5px 8px;border-radius:14px;">
        <button id="dp-prev" class="btn btn-ghost btn-sm">‹</button>
        <span class="font-extrabold text-sm">${MONTH_NAMES[pm]} ${py}</span>
        <button id="dp-next" class="btn btn-ghost btn-sm">›</button>
      </div>
      <div class="grid-7" style="margin-bottom:5px;">
        ${WEEKDAYS_MON.map((w, i) => `<div style="text-align:center;font-size:10px;font-weight:700;color:${i >= 5 ? 'var(--rose)' : 'var(--text-soft)'};">${w}</div>`).join('')}
      </div>
      <div class="grid-7">${grid}</div>
    `;
    const foot = `
      <div class="grid-2">
        <button id="dp-cancel" class="btn btn-ghost">Отмена</button>
        <button id="dp-confirm" class="btn btn-primary" style="font-size:12px;">Подтвердить: ${formatRuDateFull(sel)}</button>
      </div>
    `;

    showSubModal(head, body, foot, () => {
      document.getElementById('dp-close').onclick = closeSubModal;
      document.getElementById('dp-cancel').onclick = closeSubModal;
      document.getElementById('dp-prev').onclick = () => { if (pm === 0) { py--; pm = 11; } else pm--; draw(); };
      document.getElementById('dp-next').onclick = () => { if (pm === 11) { py++; pm = 0; } else pm++; draw(); };
      document.querySelectorAll('[data-dp-d]').forEach(b => {
        b.onclick = () => { sel = b.dataset.dpD; draw(); };
      });
      document.getElementById('dp-confirm').onclick = () => { closeSubModal(); onSelect(sel); };
    });
  };
  draw();
}

function openDateRangePicker(startISO, endISO, title, onSelect) {
  let rStart = startISO || toDateStr(state.viewYear, state.viewMonth, 1);
  let rEnd = endISO || rStart;
  if (rEnd < rStart) { const tmp = rStart; rStart = rEnd; rEnd = tmp; }
  let pickingEnd = false;
  let initDt = parseDateStr(rStart);
  let py = Math.max(MIN_YEAR, Math.min(MAX_YEAR, initDt.getFullYear()));
  let pm = initDt.getMonth();

  const draw = () => {
    const canPrev = !(py <= MIN_YEAR && pm === 0);
    const canNext = !(py >= MAX_YEAR && pm === 11);
    const daysInM = getDaysInMonth(py, pm);
    const firstDow = (new Date(py, pm, 1).getDay() + 6) % 7;
    const daysCount = Math.max(1, Math.round(Math.abs(parseDateStr(rEnd) - parseDateStr(rStart)) / 86400000) + 1);

    let grid = '';
    for (let i = 0; i < firstDow; i++) grid += `<div></div>`;
    for (let d = 1; d <= daysInM; d++) {
      const ds = toDateStr(py, pm, d);
      const rf = getRFDayInfo(ds);
      const isEdge = (ds === rStart || ds === rEnd);
      const isInRange = (ds > rStart && ds < rEnd);
      let style = '';
      if (isEdge) {
        style = `background:var(--primary);color:#fff;font-weight:800;`;
      } else if (isInRange) {
        style = `background:var(--primary-soft);color:var(--primary);font-weight:800;`;
      } else if (rf.isOfficialOff) {
        style = `background:var(--rose-soft);color:var(--rose);font-weight:700;`;
      } else {
        style = `background:var(--surface-2);color:var(--text);font-weight:600;`;
      }
      grid += `<button type="button" data-dpr-d="${ds}" style="height:36px;border:none;border-radius:11px;cursor:pointer;font-size:12px;font-family:inherit;${style}">${d}</button>`;
    }

    const head = `
      <div class="row-between">
        <div>
          <h3 style="margin:0;font-size:16px;font-weight:800;">📅 ${escHtml(title || 'Выбор периода')}</h3>
          <div class="text-xs text-muted">${pickingEnd ? 'Теперь выбери дату окончания' : 'Выбери начало, затем конец периода'}</div>
        </div>
        <button class="btn btn-ghost btn-sm" id="dpr-close">✕</button>
      </div>
    `;
    const body = `
      <div class="dp-range-summary">
        <div class="dp-range-pill ${!pickingEnd ? 'active' : ''}">${formatRuDate(rStart)}</div>
        <span class="text-xs text-muted font-bold">→</span>
        <div class="dp-range-pill ${pickingEnd ? 'active' : ''}">${formatRuDate(rEnd)}</div>
      </div>
      <div class="row-between" style="margin-bottom:10px;background:var(--surface-2);padding:5px 8px;border-radius:14px;">
        <button id="dpr-prev" class="btn btn-ghost btn-sm" ${!canPrev ? 'disabled' : ''}>‹</button>
        <span class="font-extrabold text-sm">${MONTH_NAMES[pm]} ${py}</span>
        <button id="dpr-next" class="btn btn-ghost btn-sm" ${!canNext ? 'disabled' : ''}>›</button>
      </div>
      <div class="grid-7" style="margin-bottom:5px;">
        ${WEEKDAYS_MON.map((w, i) => `<div style="text-align:center;font-size:10px;font-weight:700;color:${i >= 5 ? 'var(--rose)' : 'var(--text-soft)'};">${w}</div>`).join('')}
      </div>
      <div class="grid-7">${grid}</div>
    `;
    const rangeLbl = rStart === rEnd ? `${formatRuDate(rStart)} (1 дн.)` : `${formatRuDate(rStart)} — ${formatRuDate(rEnd)} (${daysCount} дн.)`;
    const foot = `
      <div class="grid-2">
        <button id="dpr-cancel" class="btn btn-ghost">Отмена</button>
        <button id="dpr-confirm" class="btn btn-primary" style="font-size:11.5px;">Подтвердить: ${rangeLbl}</button>
      </div>
    `;

    showSubModal(head, body, foot, () => {
      document.getElementById('dpr-close').onclick = closeSubModal;
      document.getElementById('dpr-cancel').onclick = closeSubModal;
      document.getElementById('dpr-prev').onclick = () => {
        if (!canPrev) return;
        if (pm === 0) { py--; pm = 11; } else pm--;
        draw();
      };
      document.getElementById('dpr-next').onclick = () => {
        if (!canNext) return;
        if (pm === 11) { py++; pm = 0; } else pm++;
        draw();
      };
      document.querySelectorAll('[data-dpr-d]').forEach(b => {
        b.onclick = () => {
          const clicked = b.dataset.dprD;
          if (!pickingEnd) {
            rStart = clicked;
            rEnd = clicked;
            pickingEnd = true;
          } else {
            if (clicked < rStart) {
              rEnd = rStart;
              rStart = clicked;
            } else {
              rEnd = clicked;
            }
            pickingEnd = false;
          }
          draw();
        };
      });
      document.getElementById('dpr-confirm').onclick = () => {
        closeSubModal();
        onSelect(rStart, rEnd);
      };
    });
  };
  draw();
}

function openMonthYearPicker() {
  const years = [];
  for (let yr = MIN_YEAR; yr <= MAX_YEAR; yr++) years.push(yr);
  let y = Math.max(MIN_YEAR, Math.min(MAX_YEAR, state.viewYear));
  const draw = () => {
    const head = `
      <div class="row-between">
        <h3 style="margin:0;font-size:16px;font-weight:800;">📅 Выбор месяца</h3>
        <button class="btn btn-ghost btn-sm" id="myp-close">✕</button>
      </div>
    `;
    const segClass = years.length === 3 ? 'segmented segmented-3' : 'segmented';
    const body = `
      <div class="${segClass}" style="margin-bottom:12px;">
        ${years.map(yr => `<button class="seg-btn ${y === yr ? 'active' : ''}" data-my-y="${yr}">${yr}</button>`).join('')}
      </div>
      <div class="grid-3">
        ${MONTH_NAMES.map((mn, idx) => {
          const active = (y === state.viewYear && idx === state.viewMonth);
          return `<button data-my-m="${idx}" class="btn btn-sm ${active ? 'btn-primary' : 'btn-ghost'}" style="padding:10px 4px;">${mn}</button>`;
        }).join('')}
      </div>
    `;
    showSubModal(head, body, '', () => {
      document.getElementById('myp-close').onclick = closeSubModal;
      document.querySelectorAll('[data-my-y]').forEach(b => { b.onclick = () => { y = Number(b.dataset.myY); draw(); }; });
      document.querySelectorAll('[data-my-m]').forEach(b => {
        b.onclick = () => { state.viewYear = y; state.viewMonth = Number(b.dataset.myM); saveState(); closeSubModal(); render(); };
      });
    });
  };
  draw();
}

// =========================================================================
// 9. СПРАВКИ «?» И PRO-ПРОВЕРКА
// =========================================================================
function openHelp(topicKey) {
  const calc = calculateMonth(state.viewYear, state.viewMonth);
  const mPrep = MONTH_PREP[calc.month], y = calc.year;
  let title = '', body = '';

  if (topicKey === 'hours_norm') {
    const parts = Object.entries(calc.shiftBreakdownMap).sort((a, b) => Number(b[0]) - Number(a[0])).map(([mins, cnt]) => `${cnt} дн. × ${minsToCleanStr(Number(mins))}`);
    const diffMins = Math.round((calc.scheduledTotalHours - calc.rfNormHours) * 60);
    title = `Часы и норма — ${MONTH_NAMES[calc.month]} ${y}`;
    body = `<p><strong>Норма РФ по ТК РФ:</strong> в ${mPrep} ${y} <strong>${calc.rfWorkdays} раб. дн.</strong> × (${state.settings.weeklyNorm} ÷ 5)${calc.rfShortenedCount > 0 ? ` − ${calc.rfShortenedCount}ч (предпраздничные)` : ''} = <strong>${calc.rfNormHours}ч</strong>.</p>
      <p><strong>По твоему графику:</strong> ${parts.length ? parts.join(' + ') : '0 дн.'} = <strong>${hoursToCleanStr(calc.scheduledTotalHours)}</strong>${calc.overtimeHours > 0 ? ` (+ ${calc.overtimeHours}ч переработок = ${hoursToCleanStr(calc.workedHours)})` : ''}.</p>
      <p>${diffMins === 0 ? 'График точно совпадает с нормой месяца.' : `Разница с нормой: <strong>${diffMins > 0 ? '+' : '−'}${minsToCleanStr(Math.abs(diffMins))}</strong>. При фиксированном окладе это не уменьшает зарплату.`}</p>`;
  } else if (topicKey === 'day_cost') {
    title = `Цена 1 рабочего дня (${MONTH_NAMES[calc.month]} ${y})`;
    body = `<p>По ТК РФ при окладе: <strong>Оклад ÷ рабочие дни месяца</strong>.<br/>В ${mPrep} ${y}: ${formatMoney(calc.basePayPreTax)} ÷ ${calc.rfWorkdays} = <strong>${formatMoney(calc.dailyRatePreTax)}</strong> до НДФЛ (${formatMoney(calc.dailyRateNet)} на руки).</p>`;
  } else if (topicKey === 'hour_cost') {
    title = `Цена 1 рабочего часа (${MONTH_NAMES[calc.month]} ${y})`;
    body = `<p>Для переработок и неполных смен: <strong>Оклад ÷ норма часов месяца</strong>.<br/>В ${mPrep} ${y}: ${formatMoney(calc.basePayPreTax)} ÷ ${calc.rfNormHours}ч = <strong>${formatMoney(calc.hourlyRatePreTax)}</strong> до НДФЛ (${formatMoney(calc.hourlyRateNet)} на руки).</p>`;
  } else if (topicKey === 'custom_shift') {
    title = 'Неполная / своя смена';
    body = `<p><strong>Пересчитать ЗП по часам:</strong> разница между фактически отработанными часами и плановой сменой умножается на часовую ставку месяца (например, выход на 4ч вместо 8ч 15м вычтет 4ч 15м из оклада).</p><p><strong>Без вычета:</strong> в календаре и часах отразится реальное время, но оклад останется полным.</p>`;
  } else if (topicKey === 'partial_tax') {
    title = 'Частичный НДФЛ для компенсаций';
    body = `<p>Если часть компенсации (например, питание, связь или суточные сверх лимита) не облагается налогом, а остаток облагается НДФЛ — укажи <strong>Необлагаемую часть</strong>. Налог ${getNdflPercent()}% автоматически посчитается только с остатка.</p>`;
  } else if (topicKey === 'bonus_prorate') {
    title = 'Влияние отгулов и БС на премии';
    body = `<p>• <strong>Отгул</strong> за работу в выходной норму не уменьшает и <strong>не влияет</strong> на премию.<br/>• <strong>За свой счёт (БС), отпуск и больничный</strong> уменьшают долю отработанных дней месяца. Если тумблер включён, премия автоматически пересчитается пропорционально отработанным дням.</p>`;
  } else if (topicKey === 'overtime') {
    title = 'Переработки (ст. 152 ТК РФ)';
    body = `<p>По ТК РФ первые 2 часа в день оплачиваются минимум в <strong>1.5×</strong>, последующие — в <strong>2.0×</strong>. Также можно выбрать фиксированный множитель или «В отгул».</p>`;
  } else if (topicKey === 'comp_off') {
    title = 'Копилка отгулов';
    body = `<p>По ТК РФ отгул можно использовать в течение <strong>1 года</strong>, и оклад при этом <strong>не уменьшается</strong>. Все отгулы и их заметки синхронизированы между Календарём и Учётом.</p>`;
  } else if (topicKey === 'business_trip') {
    title = 'Командировки и суточные';
    body = `<p>За рабочие дни сохраняется заработок, плюс суточные за каждый календарный день поездки. В РФ суточные до <strong>700 ₽/день</strong> не облагаются НДФЛ, сумма свыше 700 ₽ облагается НДФЛ ${getNdflPercent()}%.</p><p><strong>Выходные и праздники в поездке:</strong> можно выбрать «Отдых (только суточные)», «Работа/дорога (2× оплата)» или «Работа/дорога (1× + отгул)» с вводом фактических часов и автодобавлением отгула в копилку. Каждый выходной день можно настроить отдельно прямо в Календаре.</p>`;
  } else if (topicKey === 'reconciliation') {
    title = 'Сверка «План / Факт»';
    body = `<p>Введи отдельно суммы, пришедшие на карту в Аванс и в Зарплату — приложение сразу покажет расхождение с расчётом.</p>`;
  } else if (topicKey === 'payout_scheme') {
    title = 'Схема выплат аванса';
    body = `<p>• <strong>По дням (1–15 / 16–31)</strong> — строго по отработанным дням первой половины месяца.<br/>• <strong>Процент (%)</strong> — любой свой процент от 1 до 99% (например, 40% или 50%).<br/>• <strong>Фиксированная сумма (₽)</strong> — фиксированный аванс, а всё остальное приходит в ЗП.</p>`;
  } else if (topicKey === 'progressive_ndfl') {
    title = 'Прогрессивная шкала НДФЛ РФ';
    body = `<p>Налог считается <strong>нарастающим итогом</strong> с начала года по ступеням (ст. 224 НК РФ):<br/>
      • до 2,4 млн ₽ — <strong>13%</strong><br/>
      • от 2,4 до 5 млн ₽ — <strong>15%</strong><br/>
      • от 5 до 20 млн ₽ — <strong>18%</strong><br/>
      • от 20 до 50 млн ₽ — <strong>20%</strong><br/>
      • свыше 50 млн ₽ — <strong>22%</strong></p>
      <p>Повышенная ставка применяется <strong>только к сумме превышения</strong> порога. Если ты начал вести учёт не с января, укажи накопленный доход до старта учёта и месяц старта (или режим «Только ручная сумма»).</p>`;
  } else if (topicKey === 'prod_calendar') {
    title = 'Производственный календарь РФ';
    body = `<p>Вшиты официальные календари РФ на <strong>2026 год</strong> (Пост. № 1466) и <strong>2027 год</strong> (Пост. № 1187), включая рабочую субботу 20 февраля 2027, переносы 31 декабря и все сокращённые предпраздничные дни (−1ч).</p>`;
  } else {
    title = 'Справка';
    body = `<p>Расчёты выполняются по нормам ТК РФ и вашим настройкам графика.</p>`;
  }

  showSubModal(
    `<div class="row-between"><h3 style="margin:0;font-size:16px;font-weight:800;">💡 ${title}</h3><button class="btn btn-ghost btn-sm" id="sm-x">✕</button></div>`,
    `<div class="text-sm text-muted" style="line-height:1.55;">${body}</div>`,
    `<button id="sm-ok" class="btn btn-primary btn-full">Понятно</button>`,
    () => { document.getElementById('sm-x').onclick = closeSubModal; document.getElementById('sm-ok').onclick = closeSubModal; }
  );
}

async function sha256Hex(text) {
  const data = new TextEncoder().encode(text);
  const hashBuf = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuf)).map(b => b.toString(16).padStart(2, '0')).join('');
}

async function verifyProKey(rawKey) {
  const clean = String(rawKey || '').trim().toUpperCase();
  if (!clean) return { ok: false, reason: 'empty' };
  if (!window.crypto || !window.crypto.subtle) return { ok: false, reason: 'no_crypto' };
  const hash = await sha256Hex(clean);
  return { ok: Array.isArray(PRO_KEY_HASHES) && PRO_KEY_HASHES.includes(hash), reason: 'checked' };
}

function openProKeyModal(featureName = '', onActivated = null) {
  const desc = featureName
    ? `<strong>«${escHtml(featureName)}»</strong> доступна в PRO-версии. Введите ключ активации.`
    : `Введите ключ активации, чтобы открыть все функции PRO.`;
  showSubModal(
    `<div class="row-between"><h3 style="margin:0;font-size:16px;font-weight:800;">Активация PRO <span class="pro-badge">PRO</span></h3><button class="btn btn-ghost btn-sm" id="sm-x">✕</button></div>`,
    `<p class="text-sm text-muted" style="margin:0 0 12px;">${desc}</p>
     <div class="stack">
       <input id="pro-key-inp" type="text" enterkeyhint="done" class="input" placeholder="Введите ключ активации" autocomplete="off" />
       <button id="pro-key-ok" class="btn btn-primary btn-full">Активировать</button>
     </div>`,
    '',
    () => {
      document.getElementById('sm-x').onclick = closeSubModal;
      const inp = document.getElementById('pro-key-inp');
      const submit = async () => {
        const res = await verifyProKey(inp.value);
        if (res.ok) {
          state.tier = { mode: 'pro', source: 'Ключ доступа' };
          saveState();
          closeSubModal();
          render();
          showToast('PRO активирован!');
          if (typeof onActivated === 'function') onActivated();
        } else if (res.reason === 'no_crypto') {
          showToast('Проверка ключа доступна только по HTTPS');
        } else {
          showToast('Неверный ключ активации');
        }
      };
      document.getElementById('pro-key-ok').onclick = submit;
      inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); submit(); } };
    }
  );
}

function requirePro(featureName, onAllowed) {
  if (isPro()) { onAllowed(); return; }
  openProKeyModal(featureName, onAllowed);
}

// =========================================================================
// 10. ВКЛАДКА 1: КАЛЕНДАРЬ (БЕЗ ИТОГОВ — ОНИ ПЕРЕНЕСЕНЫ В УЧЁТ)
// =========================================================================
function renderMonthBar(animClass = '') {
  const { viewYear: y, viewMonth: m } = state;
  const canPrev = !(y < MIN_YEAR || (y === MIN_YEAR && m === 0));
  const canNext = !(y > MAX_YEAR || (y === MAX_YEAR && m === 11));
  const today = getClampedToday();
  const isDefault = (y === today.year && m === today.month);
  return `
    <div id="month-bar-swipe" class="month-bar">
      <button id="cal-prev" class="month-arrow" ${!canPrev ? 'disabled' : ''}>‹</button>
      <div class="month-bar-center ${animClass}">
        <button id="month-title-pick" class="month-title-btn">${MONTH_NAMES[m]} ${y} <span style="font-size:11px;opacity:0.6;">▾</span></button>
        ${!isDefault ? `<button type="button" id="jump-today" class="btn btn-soft btn-sm month-today-btn">Текущий месяц</button>` : ''}
      </div>
      <button id="cal-next" class="month-arrow" ${!canNext ? 'disabled' : ''}>›</button>
    </div>
  `;
}

function buildDayCellHtml(ds, isNextMonth, payoutMap, forceStatus = null) {
  const { colors: c, emojis: em, cellView: cv } = state;
  const rf = getRFDayInfo(ds);
  const scheduled = isScheduledWorkDay(ds);
  const ov = state.overrides[ds] || {};
  const status = forceStatus || ov.status || (scheduled ? 'work' : 'off');
  const tInfo = getDayTimeInfo(ds, rf);
  const pBadges = payoutMap ? (payoutMap[ds] || []) : [];
  const dayNum = Number(ds.split('-')[2]);

  let accent = c.work, bg = hexToRgba(c.work, 0.1), border = hexToRgba(c.work, 0.28);
  let emoji = em.work, lbl = cv.workTitle || 'Работа', timeHtml = '';

  if (status === 'custom_shift') {
    accent = ov.customColor || c.custom_shift;
    bg = hexToRgba(accent, 0.16); border = hexToRgba(accent, 0.45);
    emoji = ov.customEmoji || em.custom_shift;
    lbl = ov.customName || 'Полдня';
    const csStart = ov.customStart || '08:00', csEnd = ov.customEnd || '12:00', csLunch = Number(ov.customLunch) || 0;
    const csNet = Math.max(15, getShiftSpanMins(csStart, csEnd) - csLunch);
    if (cv.timeMode === 'total') timeHtml = `<span class="day-time" style="color:${accent};">${minsToShortStr(csNet)}</span>`;
    else if (cv.timeMode === 'range') timeHtml = `<span class="day-time" style="color:${accent};">${csStart.slice(0,2)}–${csEnd.slice(0,2)}</span>`;
  } else if (status === 'trip') {
    accent = c.trip; bg = hexToRgba(c.trip, 0.16); border = hexToRgba(c.trip, 0.45); emoji = em.trip; lbl = 'Командировка';
    if (!scheduled && (ov.tripWeekendPay === '2x' || ov.tripWeekendPay === '1x_comp')) {
      timeHtml = `<span class="day-time" style="color:${accent};">${ov.tripWeekendPay === '1x_comp' ? '1×+Отгул' : '2×'}</span>`;
    }
  } else if (status === 'vacation') {
    accent = c.vacation; bg = hexToRgba(c.vacation, 0.16); border = hexToRgba(c.vacation, 0.45); emoji = em.vacation; lbl = 'Отпуск';
  } else if (status === 'sick') {
    accent = c.sick; bg = hexToRgba(c.sick, 0.16); border = hexToRgba(c.sick, 0.45); emoji = em.sick; lbl = 'Больничный';
  } else if (status === 'comp') {
    accent = c.comp; bg = hexToRgba(c.comp, 0.16); border = hexToRgba(c.comp, 0.45); emoji = em.comp; lbl = 'Отгул';
  } else if (status === 'unpaid') {
    accent = c.unpaid; bg = hexToRgba(c.unpaid, 0.16); border = hexToRgba(c.unpaid, 0.45); emoji = em.unpaid; lbl = 'За свой счёт';
  } else if (status === 'weekend_work') {
    accent = c.weekend_work; bg = hexToRgba(c.weekend_work, 0.16); border = hexToRgba(c.weekend_work, 0.45); emoji = em.weekend_work; lbl = ov.weekendPayMode === '1x_comp' ? '1×+Отгул' : 'Выход×2';
  } else if (status === 'holiday' || (status === 'off' && rf.isHoliday)) {
    accent = c.holiday; bg = hexToRgba(c.holiday, 0.14); border = hexToRgba(c.holiday, 0.38); emoji = em.holiday; lbl = ds.endsWith('-12-31') ? 'Перенос' : 'Праздник';
  } else if (status === 'off' || rf.isOfficialOff) {
    accent = c.off; bg = 'var(--surface-2)'; border = 'transparent'; emoji = ''; lbl = '';
  } else {
    if (cv.timeMode === 'total') timeHtml = `<span class="day-time" style="color:${accent};">${tInfo.totalCompact}</span>`;
    else if (cv.timeMode === 'range') timeHtml = `<span class="day-time" style="color:${accent};">${tInfo.rangeCompact}</span>`;
  }

  const payPillLongClass = (pBadges.length && pBadges[0].length >= 9) ? ' is-long' : '';
  const payPill = (cv.showPayouts && pBadges.length) ? `<div class="day-pay-pill${payPillLongClass}" style="background:${hexToRgba(c.payout, 0.2)};color:${c.payout};">${pBadges[0]}</div>` : '';
  const shortBadge = (rf.isShortened && status === 'work') ? `<span class="day-short-badge" style="background:${hexToRgba(c.work, 0.18)};color:${accent};">−1ч</span>` : '';
  const hasNote = !!(ov.note || '').trim();
  const noteDot = hasNote ? `<span class="day-note-dot" style="background:${accent};" title="${escHtml(ov.note.trim())}"></span>` : '';
  const lblLongClass = lbl && lbl.length >= 10 ? ' is-long' : '';
  let otBadgeText = '';
  if (ov.overtimeHours > 0) {
    const otRule = ov.overtimeRule || 'tk';
    const otH = ov.overtimeHours;
    if (otRule === '1.5') otBadgeText = `+${otH}ч×1.5`;
    else if (otRule === '2.0') otBadgeText = `+${otH}ч×2`;
    else if (otRule === '1.0') otBadgeText = `+${otH}ч×1`;
    else if (otRule === 'comp') otBadgeText = `+${otH}ч отг`;
    else otBadgeText = otH <= 2 ? `+${otH}ч×1.5` : `+${otH}ч ТК`;
  }
  const opVal = isNextMonth ? (NEXT_MONTH_OPACITY[cv.nextMonthTransparency] || 0.42) : 1;

  return `
    <button class="day-cell" data-date="${ds}" data-next="${isNextMonth ? '1' : '0'}" style="background:${bg};border-color:${border};opacity:${opVal};">
      <div class="day-top">
        <span class="day-num" style="color:${status === 'off' && !rf.isHoliday ? 'var(--text-muted)' : accent};">${dayNum}</span>
        ${(shortBadge || noteDot) ? `<span class="day-top-right">${noteDot}${shortBadge}</span>` : ''}
      </div>
      ${payPill}
      <div class="day-mid">
        ${cv.showEmojis && emoji ? `<span class="day-emo">${escHtml(emoji)}</span>` : ''}
        ${cv.showTitle && lbl ? `<span class="day-lbl${lblLongClass}" style="color:${accent};">${escHtml(lbl)}</span>` : ''}
      </div>
      <div class="day-bot">
        ${timeHtml}
        ${otBadgeText ? `<span class="day-ot" style="background:${hexToRgba(c.work, 0.22)};color:${c.work};">${otBadgeText}</span>` : ''}
      </div>
    </button>
  `;
}

function renderCalendarTab() {
  const { viewYear: y, viewMonth: m, colors: c, emojis: em, cellView: cv } = state;
  const calc = calculateMonth(y, m);
  const daysInMonth = getDaysInMonth(y, m);
  const firstDow = (new Date(y, m, 1).getDay() + 6) % 7;

  const payoutMap = {};
  const seenPayoutSources = new Set();
  const addP = (ds, lbl, sourceKey = null) => {
    if (sourceKey) {
      if (seenPayoutSources.has(sourceKey)) return;
      seenPayoutSources.add(sourceKey);
    }
    if (!payoutMap[ds]) payoutMap[ds] = [];
    if (!payoutMap[ds].includes(lbl)) payoutMap[ds].push(lbl);
  };
  const curPrefix = `${y}-${pad2(m + 1)}`;
  for (const offset of [-1, 0, 1]) {
    const ref = new Date(y, m + offset, 1);
    const ry = ref.getFullYear(), rm = ref.getMonth();
    const rKey = `${ry}-${pad2(rm + 1)}`;
    const adv = getResolvedPayoutDate(ry, rm, 'advance');
    if (adv.actualStr.startsWith(curPrefix)) addP(adv.actualStr, 'Аванс', `${rKey}:advance`);
    const sal = getResolvedPayoutDate(ry, rm, 'salary');
    if (sal.actualStr.startsWith(curPrefix)) addP(sal.actualStr, 'ЗП', `${rKey}:salary`);
    const vacP = getVacationPayoutDateForMonth(ry, rm);
    if (vacP && vacP.actualStr.startsWith(curPrefix)) addP(vacP.actualStr, 'Отпускные', `${rKey}:vacation`);
  }
  for (const [mKey, ovObj] of Object.entries(state.payoutDateOverrides || {})) {
    if (ovObj?.advance?.date && ovObj.advance.date.startsWith(curPrefix)) {
      addP(ovObj.advance.date, 'Аванс', `${mKey}:advance`);
    }
    if (ovObj?.salary?.date && ovObj.salary.date.startsWith(curPrefix)) {
      addP(ovObj.salary.date, 'ЗП', `${mKey}:salary`);
    }
  }
  calc.extras.forEach(ex => addP(ex.resolvedDate, ex.category === 'compensation' ? 'Компенсация' : 'Премия'));

  let cells = '';
  for (let i = 0; i < firstDow; i++) cells += `<div></div>`;
  for (let d = 1; d <= daysInMonth; d++) cells += buildDayCellHtml(toDateStr(y, m, d), false, payoutMap);

  if (cv.showNextMonth) {
    const nextM = m === 11 ? 0 : m + 1, nextY = m === 11 ? y + 1 : y;
    if (nextY <= MAX_YEAR) {
      const count = Math.max(1, Math.round(getDaysInMonth(nextY, nextM) * (cv.nextMonthPct || 25) / 100));
      for (let d = 1; d <= count; d++) cells += buildDayCellHtml(toDateStr(nextY, nextM, d), true, null);
    }
  }

  const animClass = swipeAnim; swipeAnim = '';

  return `
    ${renderMonthBar()}
    <div id="cal-swipe-area" class="cal-wrap ${animClass}">
      <div class="weekdays">
        ${WEEKDAYS_MON.map((w, i) => `<div class="weekday ${i >= 5 ? 'wknd' : ''}">${w}</div>`).join('')}
      </div>
      <div class="cal-grid">${cells}</div>
    </div>
    <div class="legend-card">
      <div class="legend-items">
        <span class="legend-item"><span class="legend-dot" style="background:${c.work}"></span>${escHtml(em.work)} ${escHtml(cv.workTitle || 'Работа')}</span>
        <span class="legend-item"><span class="legend-dot" style="background:${c.custom_shift}"></span>${escHtml(em.custom_shift)} Полдня</span>
        <span class="legend-item"><span class="legend-dot" style="background:${c.holiday}"></span>${escHtml(em.holiday)} Праздник</span>
        <span class="legend-item"><span class="legend-dot" style="background:${c.trip}"></span>${escHtml(em.trip)} Командировка</span>
        <span class="legend-item"><span class="legend-dot" style="background:${c.comp}"></span>${escHtml(em.comp)} Отгул</span>
        <span class="legend-item"><span class="legend-dot" style="background:${c.unpaid}"></span>${escHtml(em.unpaid)} За свой счёт</span>
        <span class="legend-item"><span class="legend-dot" style="background:${c.payout}"></span>${escHtml(em.payout)} Выплата</span>
      </div>
      <button id="btn-appearance" class="btn btn-soft btn-full btn-pill">🎨 Оформление</button>
    </div>
  `;
}

function openAppearanceModal() {
  const draw = () => {
    const cv = state.cellView;
    const nextM = state.viewMonth === 11 ? 0 : state.viewMonth + 1;
    const nextY = state.viewMonth === 11 ? state.viewYear + 1 : state.viewYear;
    const nextDaysShown = Math.max(1, Math.round(getDaysInMonth(nextY, nextM) * (cv.nextMonthPct || 25) / 100));

    const previewHtml = [
      buildDayCellHtml('2026-12-14', false, { '2026-12-14': ['Аванс'] }, 'work'),
      buildDayCellHtml('2026-12-11', false, { '2026-12-11': ['ЗП'] }, 'work'),
      buildDayCellHtml('2026-12-31', false, null, 'holiday'),
      cv.showNextMonth
        ? buildDayCellHtml('2027-01-01', true, null, 'holiday')
        : `<div class="day-cell" style="opacity:0.25;border-style:dashed;justify-content:center;font-size:8.5px;color:var(--text-muted);text-align:center;">Следующий<br/>скрыт</div>`
    ].join('');

    const typeRows = DAY_TYPE_META.map(item => `
      <button data-edit-type="${item.key}" class="list-item" style="border:none;width:100%;cursor:pointer;font-family:inherit;padding:9px 12px;">
        <div style="display:flex;align-items:center;gap:10px;">
          <span style="width:22px;height:22px;border-radius:50%;background:${state.colors[item.key]};display:inline-block;flex-shrink:0;"></span>
          <span style="font-size:16px;">${escHtml(state.emojis[item.key] || '')}</span>
          <span class="font-bold text-sm" style="color:var(--text);">${item.label}</span>
        </div>
        <span style="color:var(--text-soft);font-size:18px;font-weight:700;">›</span>
      </button>
    `).join('');

    showModal(
      `<div class="row-between"><h3 style="margin:0;font-size:17px;font-weight:800;">🎨 Оформление</h3><button class="btn btn-ghost btn-sm" id="m-close">✕</button></div>`,
      `<div id="ap-preview" style="display:grid;grid-template-columns:repeat(4,1fr);gap:5px;padding:10px;background:var(--surface-2);border-radius:18px;margin-bottom:12px;pointer-events:none;">${previewHtml}</div>
       <div class="stack">
         <div>
           <div class="text-xs font-bold text-muted" style="margin-bottom:6px;">Тема интерфейса</div>
           <div class="segmented">
             <button class="seg-btn ${state.theme === 'light' ? 'active' : ''}" data-ap-theme="light">☀️ Светлая</button>
             <button class="seg-btn ${state.theme === 'dark' ? 'active' : ''}" data-ap-theme="dark">🌙 Тёмная</button>
           </div>
         </div>
         <div class="field"><label>Название основной смены</label><input id="cv-title" type="text" enterkeyhint="done" class="input" value="${escHtml(cv.workTitle)}" placeholder="Работа, Офис" /></div>
         <div>
           <div class="text-xs font-bold text-muted" style="margin-bottom:6px;">Время в ячейке</div>
           <div class="segmented segmented-3">
             <button class="seg-btn ${cv.timeMode === 'none' ? 'active' : ''}" data-tmode="none">Скрыть</button>
             <button class="seg-btn ${cv.timeMode === 'total' ? 'active' : ''}" data-tmode="total">Общее</button>
             <button class="seg-btn ${cv.timeMode === 'range' ? 'active' : ''}" data-tmode="range">С...до</button>
           </div>
         </div>
         <div class="switch-row" id="sw-title"><span class="text-sm font-bold">Показывать название смены</span><div class="switch ${cv.showTitle ? 'on' : ''}"></div></div>
         <div class="switch-row" id="sw-emo"><span class="text-sm font-bold">Показывать смайлики</span><div class="switch ${cv.showEmojis ? 'on' : ''}"></div></div>
         <div class="switch-row" id="sw-pay"><span class="text-sm font-bold">Показывать метки выплат</span><div class="switch ${cv.showPayouts ? 'on' : ''}"></div></div>
         <div class="switch-row" id="sw-nextm"><span class="text-sm font-bold">Отображать следующий месяц</span><div class="switch ${cv.showNextMonth ? 'on' : ''}"></div></div>
         ${cv.showNextMonth ? `
           <div class="stack" style="padding:11px;border-radius:16px;background:var(--surface-2);gap:10px;">
             <div>
               <div class="row-between" style="margin-bottom:6px;"><span class="text-xs font-bold text-muted">Охват следующего месяца</span><span class="text-xs font-bold text-primary">~${nextDaysShown} дн.</span></div>
               <div class="grid-5">${[10,25,50,75,100].map(p => `<button data-nmpct="${p}" class="btn btn-sm ${cv.nextMonthPct === p ? 'btn-primary' : 'btn-ghost'}" style="background:${cv.nextMonthPct === p ? 'var(--primary)' : 'var(--surface)'};padding:7px 0;">${p}%</button>`).join('')}</div>
             </div>
             <div>
               <div class="text-xs font-bold text-muted" style="margin-bottom:6px;">Прозрачность следующего месяца</div>
               <div class="segmented segmented-3" style="background:var(--surface);">
                 <button class="seg-btn ${cv.nextMonthTransparency === 'weak' ? 'active' : ''}" data-nmtr="weak">Слабая</button>
                 <button class="seg-btn ${cv.nextMonthTransparency === 'medium' ? 'active' : ''}" data-nmtr="medium">Средняя</button>
                 <button class="seg-btn ${cv.nextMonthTransparency === 'strong' ? 'active' : ''}" data-nmtr="strong">Сильная</button>
               </div>
             </div>
           </div>
         ` : ''}
         <div style="margin-top:4px;">
           <div class="text-xs font-bold text-muted" style="margin-bottom:8px;text-transform:uppercase;">Цвета и смайлики типов дней</div>
           <div class="grid-3" style="margin-bottom:10px;">
             <button id="preset-pastel" class="btn btn-soft btn-sm">🌸 Пастельные</button>
             <button id="preset-bright" class="btn btn-soft btn-sm">⚡ Яркие</button>
             <button id="preset-reset" class="btn btn-danger btn-sm">↺ Сбросить</button>
           </div>
           <div class="stack" style="gap:6px;">${typeRows}</div>
         </div>
       </div>`,
      `<button id="m-done" class="btn btn-primary btn-full btn-confirm">Готово</button>`,
      () => {
        document.getElementById('m-close').onclick = closeModal;
        document.getElementById('m-done').onclick = closeModal;
        document.querySelectorAll('[data-ap-theme]').forEach(b => { b.onclick = () => { state.theme = b.dataset.apTheme; saveState(); applyTheme(); render(); draw(); }; });
        document.getElementById('cv-title').oninput = e => {
          state.cellView.workTitle = e.target.value; saveState(); render();
          const pr = document.getElementById('ap-preview');
          if (pr) pr.innerHTML = [
            buildDayCellHtml('2026-12-14', false, { '2026-12-14': ['Аванс'] }, 'work'),
            buildDayCellHtml('2026-12-11', false, { '2026-12-11': ['ЗП'] }, 'work'),
            buildDayCellHtml('2026-12-31', false, null, 'holiday'),
            state.cellView.showNextMonth
              ? buildDayCellHtml('2027-01-01', true, null, 'holiday')
              : `<div class="day-cell" style="opacity:0.25;border-style:dashed;justify-content:center;font-size:8.5px;color:var(--text-muted);text-align:center;">Следующий<br/>скрыт</div>`
          ].join('');
        };
        document.querySelectorAll('[data-tmode]').forEach(b => { b.onclick = () => { state.cellView.timeMode = b.dataset.tmode; saveState(); render(); draw(); }; });
        document.getElementById('sw-title').onclick = () => { state.cellView.showTitle = !state.cellView.showTitle; saveState(); render(); draw(); };
        document.getElementById('sw-emo').onclick = () => { state.cellView.showEmojis = !state.cellView.showEmojis; saveState(); render(); draw(); };
        document.getElementById('sw-pay').onclick = () => { state.cellView.showPayouts = !state.cellView.showPayouts; saveState(); render(); draw(); };
        document.getElementById('sw-nextm').onclick = () => { state.cellView.showNextMonth = !state.cellView.showNextMonth; saveState(); render(); draw(); };
        document.querySelectorAll('[data-nmpct]').forEach(b => { b.onclick = () => { state.cellView.nextMonthPct = Number(b.dataset.nmpct); saveState(); render(); draw(); }; });
        document.querySelectorAll('[data-nmtr]').forEach(b => { b.onclick = () => { state.cellView.nextMonthTransparency = b.dataset.nmtr; saveState(); render(); draw(); }; });
        document.getElementById('preset-pastel').onclick = () => { state.colors = { ...PASTEL_COLORS }; saveState(); render(); draw(); showToast('Пастельная палитра'); };
        document.getElementById('preset-bright').onclick = () => { state.colors = { ...BRIGHT_COLORS }; saveState(); render(); draw(); showToast('Яркая палитра'); };
        document.getElementById('preset-reset').onclick = () => { state.colors = { ...BRIGHT_COLORS }; state.emojis = { ...DEFAULT_EMOJIS }; saveState(); render(); draw(); showToast('Сброшено'); };
        document.querySelectorAll('[data-edit-type]').forEach(b => { b.onclick = () => openDayTypeStyleSubModal(b.dataset.editType, draw); });
      },
      { sheetClass: 'appearance-sheet' }
    );
  };
  draw();
}

function openDayTypeStyleSubModal(typeKey, onParentRefresh) {
  const meta = DAY_TYPE_META.find(x => x.key === typeKey);
  let { h, s, v } = hexToHsv(state.colors[typeKey] || '#4f46e5');
  let curEmoji = state.emojis[typeKey] || '';

  showSubModal(
    `<div class="row-between"><h3 style="margin:0;font-size:16px;font-weight:800;">${meta.label}</h3><button class="btn btn-ghost btn-sm" id="st-close">✕</button></div>`,
    `<div style="display:flex;justify-content:center;margin-bottom:10px;">
       <div id="st-pill" style="display:inline-flex;align-items:center;gap:8px;padding:8px 16px;border-radius:14px;font-size:14px;font-weight:800;"><span id="st-pill-emo">${escHtml(curEmoji)}</span><span>${escHtml(meta.label)}</span></div>
     </div>
     <div class="swatch-row" style="justify-content:space-between;margin-bottom:10px;">${SWATCH_PALETTE.map(sw => `<button class="swatch" data-stsw="${sw}" style="background:${sw};"></button>`).join('')}</div>
     <div class="cp-canvas-wrap" style="margin-bottom:8px;"><canvas id="cp-sv" class="cp-sv-canvas" width="320" height="145"></canvas><div id="cp-sv-thumb" class="cp-thumb"></div></div>
     <div style="position:relative;margin-bottom:12px;"><canvas id="cp-hue" class="cp-hue-canvas" width="320" height="24"></canvas><div id="cp-hue-thumb" class="cp-thumb" style="top:50%;"></div></div>
     <div class="text-xs font-bold text-muted" style="margin-bottom:5px;">Выбери смайлик или введи свой</div>
     <div class="emoji-grid" style="margin-bottom:8px;">${CURATED_EMOJIS.map(e => `<button class="emoji-chip ${curEmoji === e ? 'active' : ''}" data-stemo="${e}">${e}</button>`).join('')}</div>
     <input id="st-custom-emo" type="text" enterkeyhint="done" class="input" value="${escHtml(curEmoji)}" placeholder="Свой смайлик..." style="padding:8px 12px;" />`,
    `<button id="st-done" class="btn btn-primary btn-full">Готово</button>`,
    () => {
      const svCanvas = document.getElementById('cp-sv'), svCtx = svCanvas.getContext('2d');
      const hueCanvas = document.getElementById('cp-hue'), hueCtx = hueCanvas.getContext('2d');
      const svThumb = document.getElementById('cp-sv-thumb'), hueThumb = document.getElementById('cp-hue-thumb');
      const pill = document.getElementById('st-pill'), pillEmo = document.getElementById('st-pill-emo');
      const customEmoInp = document.getElementById('st-custom-emo');

      const hGrad = hueCtx.createLinearGradient(0, 0, hueCanvas.width, 0);
      ['#ff0000','#ffff00','#00ff00','#00ffff','#0000ff','#ff00ff','#ff0000'].forEach((c, i, a) => hGrad.addColorStop(i / (a.length - 1), c));
      hueCtx.fillStyle = hGrad; hueCtx.fillRect(0, 0, hueCanvas.width, hueCanvas.height);

      const redrawSV = () => {
        const w = svCanvas.width, ht = svCanvas.height;
        svCtx.fillStyle = hsvToHex(h, 1, 1); svCtx.fillRect(0, 0, w, ht);
        const gW = svCtx.createLinearGradient(0, 0, w, 0); gW.addColorStop(0, '#fff'); gW.addColorStop(1, 'rgba(255,255,255,0)');
        svCtx.fillStyle = gW; svCtx.fillRect(0, 0, w, ht);
        const gB = svCtx.createLinearGradient(0, 0, 0, ht); gB.addColorStop(0, 'rgba(0,0,0,0)'); gB.addColorStop(1, '#000');
        svCtx.fillStyle = gB; svCtx.fillRect(0, 0, w, ht);
        const curHex = hsvToHex(h, s, v);
        svThumb.style.left = `${s * 100}%`; svThumb.style.top = `${(1 - v) * 100}%`; svThumb.style.background = curHex;
        hueThumb.style.left = `${h * 100}%`; hueThumb.style.background = hsvToHex(h, 1, 1);
        pill.style.background = hexToRgba(curHex, 0.16); pill.style.color = curHex; pill.style.border = `1.5px solid ${hexToRgba(curHex, 0.45)}`;
      };

      const bindDrag = (el, cb) => {
        const move = e => {
          const rect = el.getBoundingClientRect(); const pt = e.touches ? e.touches[0] : e;
          cb(Math.max(0, Math.min(1, (pt.clientX - rect.left) / rect.width)), Math.max(0, Math.min(1, (pt.clientY - rect.top) / rect.height)));
        };
        el.onmousedown = e => { move(e); window.onmousemove = move; window.onmouseup = () => { window.onmousemove = null; }; };
        el.ontouchstart = e => { e.preventDefault(); move(e); }; el.ontouchmove = e => { e.preventDefault(); move(e); };
      };
      bindDrag(svCanvas, (x, y) => { s = x; v = 1 - y; redrawSV(); });
      bindDrag(hueCanvas, x => { h = x; redrawSV(); });

      document.querySelectorAll('[data-stsw]').forEach(b => { b.onclick = () => { const c = hexToHsv(b.dataset.stsw); h = c.h; s = c.s; v = c.v; redrawSV(); }; });
      document.querySelectorAll('[data-stemo]').forEach(b => { b.onclick = () => { curEmoji = b.dataset.stemo; pillEmo.textContent = curEmoji; customEmoInp.value = curEmoji; document.querySelectorAll('[data-stemo]').forEach(x => x.classList.toggle('active', x === b)); }; });
      customEmoInp.oninput = e => { curEmoji = e.target.value.trim(); pillEmo.textContent = curEmoji; };
      document.getElementById('st-close').onclick = closeSubModal;
      document.getElementById('st-done').onclick = () => { state.colors[typeKey] = hsvToHex(h, s, v); state.emojis[typeKey] = curEmoji; saveState(); closeSubModal(); render(); if (onParentRefresh) onParentRefresh(); };
      redrawSV();
    }
  );
}

// =========================================================================
// 11. ВКЛАДКА 2: ДЕНЬГИ (С ЧАСТИЧНЫМ НДФЛ И ВЛИЯНИЕМ БС НА ПРЕМИИ)
// =========================================================================
function renderMoneyTab() {
  const { viewYear: y, viewMonth: m, moneyDisplayMode: mode } = state;
  const animClass = swipeAnim; swipeAnim = '';
  const calc = calculateMonth(y, m);
  const monthKey = `${y}-${pad2(m + 1)}`;
  const rec = state.actualReceived[monthKey] || { advance: '', salary: '' };
  const isNet = mode === 'net';
  const ndflMult = isNet ? (1 - calc.effectiveNdflRate) : 1;
  const includeSchol = calc.scholarship.enabled && !!state.settings.scholarshipIncludeInMoney;
  const displayTotalNet = calc.totalNet + (includeSchol ? calc.scholarship.amount : 0);
  const displayTotalPreTax = calc.totalPreTax + (includeSchol ? calc.scholarship.amount : 0);

  const advFact = rec.advance !== '' && rec.advance !== undefined ? Number(rec.advance) : null;
  const salFact = rec.salary !== '' && rec.salary !== undefined ? Number(rec.salary) : null;
  const advDiff = advFact !== null ? advFact - calc.advanceNet : null;
  const salDiff = salFact !== null ? salFact - calc.salaryNet : null;
  const totalDiff = (advFact !== null || salFact !== null) ? ((advFact || 0) + (salFact || 0) - (calc.advanceNet + calc.salaryNet)) : null;

  const diffBadge = d => {
    if (d === null) return '';
    if (Math.abs(d) < 1) return `<span class="text-xs font-extrabold text-emerald">Совпало ✓</span>`;
    return `<span class="text-xs font-extrabold ${d > 0 ? 'text-emerald' : 'text-rose'}">${d > 0 ? '+' : ''}${formatMoney(d)}</span>`;
  };

  return `
    ${renderMonthBar(animClass)}

    <!-- Итоги месяца (перенесены из «Учёта» вместо верхнего сводного блока) -->
    <div class="card stack" style="gap:10px;">
      <div class="row-between">
        <span class="card-title" style="margin:0;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">Итоги • ${MONTH_NAMES[m]} ${y}</span>
        <div class="mode-slider ${isNet ? 'is-net' : ''}" role="group" aria-label="Режим отображения сумм">
          <span class="mode-slider-thumb"></span>
          <button type="button" class="mode-slider-btn ${!isNet ? 'active' : ''}" data-money-mode="pretax">До НДФЛ</button>
          <button type="button" class="mode-slider-btn ${isNet ? 'active' : ''}" data-money-mode="net">На руки</button>
        </div>
      </div>

      <div class="grid-2">
        <div class="list-item" style="flex-direction:column;align-items:flex-start;gap:2px;">
          <span class="text-xs text-muted">Итого (${isNet ? 'на руки' : 'до НДФЛ'})</span>
          <span class="font-extrabold text-emerald" style="font-size:19px;">${formatMoney(isNet ? displayTotalNet : displayTotalPreTax)}</span>
          <span class="text-xs text-muted">${includeSchol ? `вкл. стипендию ${formatMoney(calc.scholarship.amount)}` : (isNet ? `${formatMoney(calc.totalPreTax)} до НДФЛ` : `${formatMoney(calc.totalNet)} на руки`)}</span>
        </div>
        <div class="list-item" style="flex-direction:column;align-items:flex-start;gap:2px;">
          <div class="row-between" style="width:100%;">
            <span class="text-xs text-muted">Часы / Норма</span>
            <button class="help-btn" data-help="hours_norm">?</button>
          </div>
          <span class="font-extrabold" style="font-size:17px;">${hoursToCleanStr(calc.workedHours)} / ${calc.rfNormHours}ч</span>
          <span class="text-xs text-muted">${calc.progressiveInfo.enabled
            ? `НДФЛ ${calc.progressiveInfo.effectivePct}%${calc.progressiveInfo.breakdown.length > 1 ? ` (${calc.progressiveInfo.breakdown.map(b => b.pct + '%').join('→')})` : ' (прогр.)'}`
            : `НДФЛ ${getNdflPercent()}%`}</span>
        </div>
      </div>

      <div class="grid-2">
        <div class="list-item" style="flex-direction:column;align-items:flex-start;gap:2px;padding:9px 11px;">
          <span class="text-xs text-muted">Аванс (${formatRuDate(calc.advanceDate.actualStr)})</span>
          <span class="font-extrabold text-primary">${formatMoney(isNet ? calc.advanceNet : calc.advancePreTax)}</span>
        </div>
        <div class="list-item" style="flex-direction:column;align-items:flex-start;gap:2px;padding:9px 11px;">
          <span class="text-xs text-muted">ЗП (${formatRuDate(calc.salaryDate.actualStr)})</span>
          <span class="font-extrabold text-emerald">${formatMoney(isNet ? calc.salaryNet : calc.salaryPreTax)}</span>
        </div>
      </div>

      ${calc.extras.length ? `
        <div class="list-item" style="flex-direction:column;align-items:stretch;gap:5px;padding:9px 11px;">
          <div class="row-between">
            <span class="text-xs font-bold">Компенсации и премии</span>
            <span class="text-xs font-extrabold text-emerald">+${formatMoney(isNet ? calc.extrasNet : calc.extrasPreTax)}</span>
          </div>
          ${calc.extras.map(ex => `
            <div class="row-between text-xs text-muted" style="gap:8px;">
              <span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escHtml(ex.label)}${ex.comment ? ` — ${escHtml(ex.comment)}` : ''} (${formatRuDate(ex.resolvedDate)})</span>
              <span class="font-bold" style="color:var(--text);flex-shrink:0;">+${formatMoney(isNet ? ex.net : ex.preTax)}</span>
            </div>
          `).join('')}
        </div>
      ` : ''}

      ${(calc.scholarship.enabled && !includeSchol) ? `
        <div class="list-item" style="padding:9px 11px;">
          <div style="min-width:0;">
            <div class="text-xs font-bold">🎓 Стипендия (${formatRuDate(calc.scholarship.date.actualStr)})</div>
            <div class="text-xs text-muted">Всего со стипендией: <strong>${formatMoney((isNet ? calc.totalNet : calc.totalPreTax) + calc.scholarship.amount)}</strong></div>
          </div>
          <span class="font-extrabold text-emerald" style="flex-shrink:0;">+${formatMoney(calc.scholarship.amount)}</span>
        </div>
      ` : ''}
    </div>

    <!-- Выплаты (Аванс, Зарплата, Премии и компенсации, Стипендия) -->
    <div class="card stack">
      <div class="card-title" style="margin-bottom:0;">
        <span class="title-left">Выплаты <button class="help-btn" data-help="payout_scheme">?</button>${!isPro() ? '<button type="button" class="pro-badge pro-badge-btn" data-open-pro="Премии и компенсации">PRO</button>' : ''}</span>
        <div style="display:flex;align-items:center;gap:6px;">
          <button id="btn-add-sidejob" class="btn btn-soft btn-sm">+ Подработка</button>
          <button id="btn-add-extra" class="btn btn-soft btn-sm">+ Выплата</button>
        </div>
      </div>
      <div class="list-item">
        <div>
          <div class="font-bold">1. Аванс • ${formatRuDate(calc.advanceDate.actualStr)}</div>
          <div class="text-xs text-muted">${calc.advanceDate.manual ? `Вручную (${escHtml(calc.advanceDate.reason)})` : (calc.advanceDate.shifted ? `Перенос с ${formatRuDate(calc.advanceDate.originalStr)}` : (state.settings.advanceMode === 'days' ? 'За 1–15 число' : (state.settings.advanceMode === 'percent' ? `${state.settings.advancePercent}% оклада` : 'Фиксированная сумма')))}</div>
        </div>
        <div style="text-align:right;">
          <div class="font-extrabold text-primary">${formatMoney(isNet ? calc.advanceNet : calc.advancePreTax)}</div>
          <button data-edit-payout="advance" class="btn btn-soft btn-sm" style="margin-top:4px;">Изменить дату</button>
        </div>
      </div>
      <div class="list-item">
        <div>
          <div class="font-bold">2. Зарплата • ${formatRuDate(calc.salaryDate.actualStr)}</div>
          <div class="text-xs text-muted">${calc.salaryDate.manual ? `Вручную (${escHtml(calc.salaryDate.reason)})` : (calc.salaryDate.shifted ? `Перенос с ${formatRuDate(calc.salaryDate.originalStr)}` : 'Остаток за месяц')}</div>
        </div>
        <div style="text-align:right;">
          <div class="font-extrabold text-emerald">${formatMoney(isNet ? calc.salaryNet : calc.salaryPreTax)}</div>
          <button data-edit-payout="salary" class="btn btn-soft btn-sm" style="margin-top:4px;">Изменить дату</button>
        </div>
      </div>
      ${calc.vacation.hasVacation ? `
        <div class="list-item" style="padding:9px 10px;">
          <button type="button" data-edit-vacation="1" style="flex:1;min-width:0;border:none;background:transparent;padding:0;cursor:pointer;font-family:inherit;text-align:left;">
            <div class="font-bold text-sm" style="color:var(--text);">🏖 Отпускные • ${formatRuDate(calc.vacation.payoutDate.actualStr)}</div>
            <div class="text-xs text-muted" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${calc.vacation.calDays} дн.${calc.vacation.payoutDate.manual ? ' • дата вручную' : (calc.vacation.payoutDate.shifted ? ` • перенос с ${formatRuDate(calc.vacation.payoutDate.originalStr)}` : ' • за 3 дня до отпуска')}${calc.vacation.isAmountOverride ? ' • сумма вручную' : ''}${calc.vacation.note ? ` • ${escHtml(calc.vacation.note)}` : ''}</div>
          </button>
          <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
            <span class="font-extrabold text-emerald">+${formatMoney(isNet ? calc.vacation.net : calc.vacation.preTax)}</span>
            <button type="button" data-edit-vacation="1" class="btn btn-soft btn-sm" title="Изменить дату или сумму отпускных">✎</button>
          </div>
        </div>
      ` : ''}
      ${calc.extras.map((ex, idx) => {
        const taxShort = ex.taxMode === 'none' ? 'без НДФЛ' : (ex.taxMode === 'partial' ? `частичный НДФЛ (без налога ${formatMoney(ex.taxFree)})` : 'с НДФЛ');
        const prShort = ex.ratio < 0.999 ? ` • ${Math.round(ex.ratio * 100)}%` : '';
        return `
          <div class="list-item" style="padding:9px 10px;">
            <button type="button" data-edit-extra="${escHtml(ex.id)}" style="flex:1;min-width:0;border:none;background:transparent;padding:0;cursor:pointer;font-family:inherit;text-align:left;">
              <div class="font-bold text-sm" style="color:var(--text);">${idx + 3}. ${escHtml(ex.label)}${ex.comment ? ` — ${escHtml(ex.comment)}` : ''}</div>
              <div class="text-xs text-muted" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${formatRuDate(ex.resolvedDate)} • ${taxShort}${prShort}</div>
            </button>
            <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
              <span class="font-extrabold text-emerald">+${formatMoney(isNet ? ex.net : ex.preTax)}</span>
              <button type="button" data-edit-extra="${escHtml(ex.id)}" class="btn btn-soft btn-sm" title="Редактировать">✎</button>
              <button type="button" data-del-extra="${escHtml(ex.id)}" class="btn btn-danger btn-sm" title="Удалить">✕</button>
            </div>
          </div>
        `;
      }).join('')}
      ${calc.sideJobs.map(sj => `
        <div class="list-item" style="padding:9px 10px;">
          <button type="button" data-edit-sidejob="${escHtml(sj.id)}" style="flex:1;min-width:0;border:none;background:transparent;padding:0;cursor:pointer;font-family:inherit;text-align:left;">
            <div class="font-bold text-sm" style="color:var(--text);">🛠️ Подработка${sj.note ? ` — ${escHtml(sj.note)}` : ''}</div>
            <div class="text-xs text-muted" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${formatRuDate(sj.date)}${sj.hours > 0 ? ` • ${sj.hours} ч` : ''} • ${sj.inputMode === 'pretax' ? 'до НДФЛ' : 'на руки'}</div>
          </button>
          <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
            <span class="font-extrabold text-emerald">+${formatMoney(isNet ? sj.net : sj.preTax)}</span>
            <button type="button" data-edit-sidejob="${escHtml(sj.id)}" class="btn btn-soft btn-sm" title="Редактировать">✎</button>
            <button type="button" data-del-sidejob="${escHtml(sj.id)}" class="btn btn-danger btn-sm" title="Удалить">✕</button>
          </div>
        </div>
      `).join('')}
      ${calc.scholarship.enabled ? `
        <div class="list-item" style="padding:9px 10px;">
          <button type="button" data-edit-scholarship="1" style="flex:1;min-width:0;border:none;background:transparent;padding:0;cursor:pointer;font-family:inherit;text-align:left;">
            <div class="font-bold text-sm" style="color:var(--text);">🎓 Стипендия • ${formatRuDate(calc.scholarship.date.actualStr)}</div>
            <div class="text-xs text-muted" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">Без НДФЛ${calc.scholarship.isOverride ? ' • изменена на этот месяц' : ''}${calc.scholarship.note ? ` (${escHtml(calc.scholarship.note)})` : (calc.scholarship.date.shifted ? ` • перенос с ${formatRuDate(calc.scholarship.date.originalStr)}` : '')}</div>
          </button>
          <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
            <span class="font-extrabold text-emerald">+${formatMoney(calc.scholarship.amount)}</span>
            <button type="button" data-edit-scholarship="1" class="btn btn-soft btn-sm" title="Изменить сумму за месяц">✎</button>
          </div>
        </div>
      ` : ''}
    </div>

    <!-- Переработки -->
    <div class="card stack">
      <div class="card-title" style="margin-bottom:0;">
        <span class="title-left">Переработки <button class="help-btn" data-help="overtime">?</button></span>
        <div style="display:flex;align-items:center;gap:8px;">
          ${calc.overtimeHours > 0 ? `<span class="text-xs font-extrabold text-primary">${calc.overtimeHours} ч</span>` : ''}
          <button id="btn-add-overtime" class="btn btn-soft btn-sm">+ Добавить</button>
        </div>
      </div>
      ${calc.overtimeList.length ? `
        <div class="list-item" style="flex-direction:column;align-items:stretch;gap:4px;">
          <div class="row-between text-xs text-muted">
            <span>Ставка часа: ${formatMoney(calc.hourlyRatePreTax)}</span>
            <span>${[calc.overtimeH15 > 0 ? `×1.5: ${calc.overtimeH15}ч` : '', calc.overtimeH20 > 0 ? `×2.0: ${calc.overtimeH20}ч` : '', calc.overtimeH10 > 0 ? `×1.0: ${calc.overtimeH10}ч` : ''].filter(Boolean).join(' ')}</span>
          </div>
          <div class="row-between"><span class="text-sm font-bold">Итого доплата</span><span class="font-extrabold text-emerald">+${formatMoney(isNet ? calc.overtimeNet : calc.overtimePreTax)}</span></div>
        </div>
        ${calc.overtimeList.map(o => {
          const ovNote = (state.overrides[o.date]?.note || '').trim();
          const payText = o.rule === 'comp' ? 'В отгул' : `+${formatMoney(isNet ? o.net : o.preTax)}`;
          return `
            <div class="list-item" style="padding:9px 10px;">
              <button type="button" data-edit-overtime="${o.date}" style="flex:1;min-width:0;border:none;background:transparent;padding:0;cursor:pointer;font-family:inherit;text-align:left;">
                <div class="text-sm font-bold" style="color:var(--text);">${formatRuDate(o.date)} • +${o.hours} ч</div>
                <div class="text-xs text-muted" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${o.formula}${ovNote ? ` • ${escHtml(ovNote)}` : ''}</div>
              </button>
              <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
                <span class="font-bold ${o.rule === 'comp' ? 'text-muted text-xs' : 'text-primary'}">${payText}</span>
                <button type="button" data-edit-overtime="${o.date}" class="btn btn-soft btn-sm" title="Редактировать переработку">✎</button>
                <button type="button" data-del-overtime="${o.date}" class="btn btn-danger btn-sm" title="Удалить переработку">✕</button>
              </div>
            </div>
          `;
        }).join('')}
      ` : `<div class="text-xs text-muted" style="text-align:center;">Переработок нет. Нажми «+ Добавить» или отметь часы в календаре.</div>`}
    </div>

    <!-- Ставка дня и часа -->
    <div class="card stack">
      <div class="grid-2">
        <div class="list-item" style="flex-direction:column;align-items:flex-start;gap:2px;">
          <div class="row-between" style="width:100%;"><span class="text-xs text-muted">1 рабочий день</span><button class="help-btn" data-help="day_cost">?</button></div>
          <span class="font-extrabold text-emerald">${formatMoney(calc.dailyRateNet)} <span class="text-xs" style="font-weight:600;">на руки</span></span>
          <span class="text-xs text-muted">${formatMoney(calc.dailyRatePreTax)} до НДФЛ</span>
        </div>
        <div class="list-item" style="flex-direction:column;align-items:flex-start;gap:2px;">
          <div class="row-between" style="width:100%;"><span class="text-xs text-muted">1 рабочий час</span><button class="help-btn" data-help="hour_cost">?</button></div>
          <span class="font-extrabold text-emerald">${formatMoney(calc.hourlyRateNet)} <span class="text-xs" style="font-weight:600;">на руки</span></span>
          <span class="text-xs text-muted">${formatMoney(calc.hourlyRatePreTax)} до НДФЛ</span>
        </div>
      </div>
    </div>

    <!-- Детализация -->
    <div class="card stack" style="gap:8px;">
      <div class="card-title" style="margin-bottom:2px;">Детализация расчёта</div>
      <div class="row-between text-sm"><span class="text-muted">Базовый оклад / ставка</span><span class="font-bold">${formatMoney(calc.basePayPreTax * ndflMult)}</span></div>
      ${calc.customShiftAdjPreTax !== 0 ? `<div class="row-between text-sm"><span class="text-primary">Неполные / свои смены (${calc.customShiftCount} дн.)</span><span class="font-bold ${calc.customShiftAdjPreTax > 0 ? 'text-emerald' : 'text-amber'}">${calc.customShiftAdjPreTax > 0 ? '+' : ''}${formatMoney(calc.customShiftAdjPreTax * ndflMult)}</span></div>` : ''}
      ${calc.unpaidDays > 0 ? `<div class="row-between text-sm"><span class="text-amber">За свой счёт (${calc.unpaidDays} дн.)</span><span class="font-bold text-amber">−${formatMoney(calc.unpaidDedPreTax * ndflMult)}</span></div>` : ''}
      ${calc.vacationCalDays > 0 ? `<div class="row-between text-sm"><span class="text-muted">Отпуск: вычет (${calc.vacationMissedWorkDays} раб. дн.)</span><span class="font-bold text-rose">−${formatMoney(calc.vacationDedPreTax * ndflMult)}</span></div><div class="row-between text-sm"><span class="text-emerald">Отпускные (${calc.vacation.isAmountOverride ? 'вручную' : 'оценка'}, ${calc.vacationCalDays} дн. • ${formatRuDate(calc.vacation.payoutDate.actualStr)})</span><span class="font-bold text-emerald">+${formatMoney(isNet ? calc.vacation.net : calc.vacation.preTax)}</span></div>` : ''}
      ${calc.sickCalDays > 0 ? `<div class="row-between text-sm"><span class="text-muted">Больничный: вычет (${calc.sickMissedWorkDays} раб. дн.)</span><span class="font-bold text-rose">−${formatMoney(calc.sickDedPreTax * ndflMult)}</span></div><div class="row-between text-sm"><span class="text-emerald">Больничный (оценка 80%, ${calc.sickCalDays} дн.)</span><span class="font-bold text-emerald">+${formatMoney(calc.sickPayPreTax * ndflMult)}</span></div>` : ''}
      ${calc.compUsed > 0 ? `<div class="row-between text-xs text-muted" style="background:var(--surface-2);padding:7px 10px;border-radius:10px;"><span>Отгулы (${calc.compUsed} дн.)</span><span class="font-bold text-emerald">${state.settings.payType === 'salary' ? 'Оклад не уменьшается (ТК РФ)' : 'Оплата не уменьшается'}</span></div>` : ''}
      ${calc.weekendWorkPreTax > 0 ? `<div class="row-between text-sm"><span class="text-muted">Выходы в выходные</span><span class="font-bold text-emerald">+${formatMoney(calc.weekendWorkPreTax * ndflMult)}</span></div>` : ''}
      ${(calc.nightPayPreTax > 0 || calc.nightHours > 0) ? `<div class="row-between text-sm"><span class="text-muted">🌙 Ночные (${hoursToCleanStr(calc.nightHours)} • дневные ${hoursToCleanStr(calc.dayHours)})</span><span class="font-bold text-emerald">+${formatMoney(calc.nightPayPreTax * ndflMult)}</span></div>` : ''}
      ${calc.holidayWorkDays > 0 ? `<div class="row-between text-sm"><span class="text-muted">🎉 Праздники РФ (${calc.holidayWorkDays} дн.)</span><span class="font-bold text-emerald">${calc.holidayWorkPreTax > 0 ? `+${formatMoney(calc.holidayWorkPreTax * ndflMult)}` : (state.settings.holidayPayMode === '1x_comp' ? '1× + отгул' : '1×')}</span></div>` : ''}
      ${calc.sideJobs.length > 0 ? `<div class="row-between text-sm"><span class="text-muted">🛠️ Подработки (${calc.sideJobs.length}${calc.sideJobsHours > 0 ? ` • ${calc.sideJobsHours} ч` : ''})</span><span class="font-bold text-emerald">+${formatMoney(isNet ? calc.sideJobsNet : calc.sideJobsPreTax)}</span></div>` : ''}
      ${calc.tripDays > 0 ? `<div class="row-between text-sm"><span class="text-muted">Командировочные суточные (${calc.tripDays} дн.)</span><span class="font-bold text-emerald">+${formatMoney(calc.tripAllowanceFree + calc.tripAllowanceTaxable * ndflMult)}</span></div>` : ''}
      ${calc.progressiveInfo.enabled ? `<div class="row-between text-xs text-muted" style="background:var(--surface-2);padding:7px 10px;border-radius:10px;gap:8px;"><span>📊 Прогрессивный НДФЛ (с начала года: ${formatMoney(calc.progressiveInfo.ytdAfter)}${calc.progressiveInfo.breakdown.length ? ` • ${calc.progressiveInfo.breakdown.map(b => b.pct + '%').join(' + ')}` : ''})</span><span class="font-bold text-rose" style="flex-shrink:0;">−${formatMoney(calc.ndflAmount)}</span></div>` : ''}
      ${includeSchol ? `<div class="row-between text-xs text-muted" style="background:var(--surface-2);padding:7px 10px;border-radius:10px;"><span>🎓 Стипендия (без НДФЛ, учтена в итоге)</span><span class="font-bold text-emerald">+${formatMoney(calc.scholarship.amount)}</span></div>` : ''}
    </div>

    <!-- Двойная сверка План / Факт (через NumPad!) -->
    <div class="card stack">
      <div class="card-title" style="margin-bottom:0;">
        <span class="title-left">Сверка План / Факт <button class="help-btn" data-help="reconciliation">?</button>${!isPro() ? '<button type="button" class="pro-badge pro-badge-btn" data-open-pro="Сверка План / Факт">PRO</button>' : ''}</span>
        ${diffBadge(totalDiff)}
      </div>
      <div class="list-item" style="flex-direction:column;align-items:stretch;gap:6px;">
        <div class="row-between"><span class="text-xs font-bold">1. Аванс (план на руки: ${formatMoney(calc.advanceNet)})</span>${diffBadge(advDiff)}</div>
        <button id="rec-adv-btn" class="num-field" style="background:var(--surface);">
          <span>${advFact !== null ? advFact.toLocaleString('ru-RU') : 'Пришло на карту (аванс)'}</span><span class="nf-unit">₽</span>
        </button>
      </div>
      <div class="list-item" style="flex-direction:column;align-items:stretch;gap:6px;">
        <div class="row-between"><span class="text-xs font-bold">2. Остаток / ЗП (план на руки: ${formatMoney(calc.salaryNet)})</span>${diffBadge(salDiff)}</div>
        <button id="rec-sal-btn" class="num-field" style="background:var(--surface);">
          <span>${salFact !== null ? salFact.toLocaleString('ru-RU') : 'Пришло на карту (остаток / ЗП)'}</span><span class="nf-unit">₽</span>
        </button>
      </div>
    </div>
  `;
}

function clearOvertimeForDate(dateStr, clearMatchingNote = null) {
  syncCompOffForOvertime(dateStr, false);
  const ov = state.overrides[dateStr];
  if (!ov) return;
  delete ov.overtimeHours;
  delete ov.overtimeRule;
  if (clearMatchingNote !== null && !ov.status && (ov.note || '').trim() === clearMatchingNote) {
    ov.note = '';
  }
  const hasNote = !!(ov.note || '').trim();
  if (!ov.status && !hasNote) {
    delete state.overrides[dateStr];
  }
}

function getDefaultOvertimeDate() {
  const y = state.viewYear, m = state.viewMonth;
  const now = new Date();
  if (now.getFullYear() === y && now.getMonth() === m) {
    return toDateStr(y, m, now.getDate());
  }
  const daysCount = getDaysInMonth(y, m);
  for (let d = 1; d <= daysCount; d++) {
    const ds = toDateStr(y, m, d);
    if (isScheduledWorkDay(ds)) return ds;
  }
  return toDateStr(y, m, 1);
}

function openOvertimeModal(editDateStr = null) {
  const isEdit = !!editDateStr;
  const origOv = isEdit ? (state.overrides[editDateStr] || {}) : {};
  let dateVal = editDateStr || getDefaultOvertimeDate();
  let hours = isEdit ? (Number(origOv.overtimeHours) || 0) : 2;
  let rule = isEdit ? (origOv.overtimeRule || 'tk') : 'tk';
  const origNote = isEdit ? (origOv.note || '') : '';
  let note = origNote;

  const draw = () => {
    const dt = parseDateStr(dateVal);
    const mCalc = calculateMonth(dt.getFullYear(), dt.getMonth());
    const ndflRate = getNdflRate();
    const otCalc = calcOvertimeForDay(hours, rule, mCalc.hourlyRatePreTax, ndflRate);
    const rf = getRFDayInfo(dateVal);
    const existingTargetOt = (dateVal !== editDateStr) ? (Number(state.overrides[dateVal]?.overtimeHours) || 0) : 0;

    const head = `
      <div class="row-between">
        <div>
          <h3 style="margin:0;font-size:17px;font-weight:800;">⏱️ ${isEdit ? 'Редактировать переработку' : 'Добавить переработку'}</h3>
          <div class="text-xs text-muted">Синхронизируется с календарём</div>
        </div>
        <button class="btn btn-ghost btn-sm" id="m-close">✕</button>
      </div>
    `;

    const body = `
      <div class="stack">
        <div class="field">
          <div class="row-between" style="margin-bottom:5px;">
            <label style="margin:0;">Часы переработки</label>
            <button class="help-btn" data-help="overtime">?</button>
          </div>
          <button id="otm-hrs-btn" class="num-field"><span>${hours}</span><span class="nf-unit">ч</span></button>
        </div>

        <div class="grid-4">
          ${[1, 2, 3, 4].map(h => `<button type="button" data-otm-preset="${h}" class="btn btn-sm ${Number(hours) === h ? 'btn-primary' : 'btn-ghost'}" style="padding:8px 0;">+${h} ч</button>`).join('')}
        </div>

        <div>
          <div class="text-xs font-bold text-muted" style="margin-bottom:6px;">Правило оплаты</div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;">
            ${OVERTIME_RULES.map(r => `<button type="button" data-otm-rule="${r.id}" class="btn btn-sm ${rule === r.id ? 'btn-primary' : 'btn-ghost'}" style="padding:8px 10px;">${r.label}</button>`).join('')}
          </div>
        </div>

        <div style="padding:10px 12px;border-radius:14px;background:var(--surface-2);font-size:12px;">
          <div class="text-muted">Ставка часа (${MONTH_NAMES[dt.getMonth()].toLowerCase()}): <strong>${formatMoney(mCalc.hourlyRatePreTax)}/ч</strong></div>
          <div class="text-xs text-muted" style="margin-top:2px;">Расчёт: ${otCalc.formula}</div>
          <div class="font-extrabold ${rule === 'comp' ? 'text-primary' : 'text-emerald'}" style="margin-top:4px;">
            ${rule === 'comp' ? 'Учёт в отгул (доплата 0 ₽)' : `Доплата: +${formatMoney(otCalc.net)} на руки (${formatMoney(otCalc.preTax)} до НДФЛ)`}
          </div>
        </div>

        <div class="field">
          <label>Заметка к дню (необязательно)</label>
          <input id="otm-note" type="text" enterkeyhint="done" class="input" value="${escHtml(note)}" placeholder="Например, срочный релиз" />
        </div>

        <!-- Дата внизу формы -->
        <div class="field">
          <label>Дата переработки</label>
          <button id="otm-date-btn" class="picker-btn"><span>${formatRuDateFull(dateVal)}</span><span>📅</span></button>
          <div class="text-xs text-muted" style="margin-top:4px;">${rf.label}</div>
          ${existingTargetOt > 0 ? `<div class="text-xs text-amber font-bold" style="margin-top:4px;">На ${formatRuDate(dateVal)} уже записано +${existingTargetOt} ч — при сохранении значение обновится.</div>` : ''}
        </div>
      </div>
    `;

    const foot = `
      <div style="display:flex;gap:8px;">
        <button id="otm-save" class="btn btn-primary btn-confirm" style="flex:1;">${isEdit ? 'Сохранить' : 'Добавить переработку'}</button>
        ${isEdit ? `<button id="otm-del" class="btn btn-danger btn-confirm">Удалить</button>` : ''}
      </div>
    `;

    showModal(head, body, foot, () => {
      const sync = () => { const el = document.getElementById('otm-note'); if (el) note = el.value; };
      document.getElementById('m-close').onclick = closeModal;
      document.querySelectorAll('#modal-sheet [data-help]').forEach(b => { b.onclick = () => openHelp(b.dataset.help); });

      document.getElementById('otm-hrs-btn').onclick = () => {
        sync();
        openNumPad({ title: 'Часы переработки', unit: 'ч', value: hours, allowDecimal: true, min: 0, max: 16, onConfirm: v => { hours = v; draw(); } });
      };
      document.querySelectorAll('[data-otm-preset]').forEach(b => {
        b.onclick = () => { sync(); hours = Number(b.dataset.otmPreset); draw(); };
      });
      document.querySelectorAll('[data-otm-rule]').forEach(b => {
        b.onclick = () => { sync(); rule = b.dataset.otmRule; draw(); };
      });
      document.getElementById('otm-date-btn').onclick = () => {
        sync();
        openDatePicker(dateVal, 'Дата переработки', v => {
          dateVal = v;
          if (!isEdit && !note.trim() && state.overrides[v]?.note) note = state.overrides[v].note;
          draw();
        });
      };

      const delBtn = document.getElementById('otm-del');
      if (delBtn && isEdit) {
        delBtn.onclick = () => {
          clearOvertimeForDate(editDateStr);
          saveState(); closeModal(); render(); showToast('Переработка удалена');
        };
      }

      document.getElementById('otm-save').onclick = () => {
        sync();
        const h = Number(hours) || 0;
        const cleanNote = (note || '').trim();

        if (!isEdit && h <= 0) { showToast('Укажи больше 0 часов'); return; }

        if (isEdit && dateVal !== editDateStr) {
          clearOvertimeForDate(editDateStr, origNote.trim());
        }

        if (h <= 0) {
          clearOvertimeForDate(dateVal);
          saveState(); closeModal(); render(); showToast('Переработка удалена');
          return;
        }

        const targetPrev = state.overrides[dateVal] || {};
        const finalNote = cleanNote || ((isEdit && dateVal === editDateStr) ? '' : (targetPrev.note || ''));
        state.overrides[dateVal] = {
          ...targetPrev,
          overtimeHours: h,
          overtimeRule: rule,
          note: finalNote
        };
        syncCompOffForOvertime(dateVal, rule === 'comp', h, finalNote);

        saveState(); closeModal(); render();
        const savedDt = parseDateStr(dateVal);
        const sameMonth = (savedDt.getFullYear() === state.viewYear && savedDt.getMonth() === state.viewMonth);
        showToast(sameMonth ? 'Переработка сохранена' : `Сохранено на ${formatRuDateFull(dateVal)}`);
      };
    });
  };
  draw();
}

function openExtraPayoutModal(editItem = null) {
  const isEdit = !!editItem;
  let category = isEdit ? (editItem.category || 'bonus') : 'bonus'; // 'bonus' | 'compensation' | 'other'
  let recurrence = isEdit ? (editItem.recurrence || 'once') : 'once'; // 'once' | 'monthly' | 'quarterly' | 'annual'
  let amountVal = isEdit ? (Number(editItem.amount) || 0) : 15000;
  let inputMode = isEdit ? (editItem.inputMode || 'pretax') : 'pretax';
  let taxMode = isEdit ? (editItem.taxMode || (editItem.taxable === false ? 'none' : 'full')) : 'full'; // 'full' | 'none' | 'partial'
  let nonTaxablePart = isEdit ? (Number(editItem.nonTaxablePart) || 0) : 5000;
  if (nonTaxablePart > amountVal) nonTaxablePart = amountVal;
  let prorateByAbsence = isEdit ? !!editItem.prorateByAbsence : false;
  let comment = isEdit ? (editItem.comment || '') : '';
  let dateVal = isEdit ? (editItem.date || toDateStr(state.viewYear, state.viewMonth, 15)) : toDateStr(state.viewYear, state.viewMonth, 15);

  const draw = () => {
    const ndflRate = getNdflRate();
    const curCalc = calculateMonth(state.viewYear, state.viewMonth);
    const ratio = (category === 'bonus' && prorateByAbsence) ? curCalc.workedRatio : 1;
    const rawTotal = (Number(amountVal) || 0) * ratio;
    const taxablePart = Math.max(0, amountVal - nonTaxablePart);

    let prevPreTax = rawTotal, prevNet = rawTotal, prevNdfl = 0;
    if (taxMode === 'none') {
      prevPreTax = rawTotal; prevNet = rawTotal; prevNdfl = 0;
    } else if (taxMode === 'partial') {
      const nonTaxScaled = Math.min(rawTotal, (Number(nonTaxablePart) || 0) * ratio);
      const taxPartRaw = Math.max(0, rawTotal - nonTaxScaled);
      if (inputMode === 'net') {
        const taxablePre = taxPartRaw / (1 - ndflRate);
        prevNdfl = taxablePre - taxPartRaw;
        prevPreTax = nonTaxScaled + taxablePre;
        prevNet = rawTotal;
      } else {
        prevNdfl = taxPartRaw * ndflRate;
        prevPreTax = rawTotal;
        prevNet = nonTaxScaled + (taxPartRaw - prevNdfl);
      }
    } else {
      if (inputMode === 'net') {
        prevPreTax = rawTotal / (1 - ndflRate);
        prevNdfl = prevPreTax - rawTotal;
        prevNet = rawTotal;
      } else {
        prevPreTax = rawTotal;
        prevNdfl = rawTotal * ndflRate;
        prevNet = rawTotal - prevNdfl;
      }
    }

    const head = `<div class="row-between"><h3 style="margin:0;font-size:17px;font-weight:800;">💰 ${isEdit ? 'Редактировать выплату' : 'Выплата / Премия'}</h3><button class="btn btn-ghost btn-sm" id="m-close">✕</button></div>`;
    const body = `
      <div class="stack">
        <div>
          <div class="text-xs font-bold text-muted" style="margin-bottom:6px;">Тип выплаты</div>
          <div class="segmented segmented-3">
            <button class="seg-btn ${category === 'bonus' ? 'active' : ''}" data-epc="bonus">Премия</button>
            <button class="seg-btn ${category === 'compensation' ? 'active' : ''}" data-epc="compensation">Компенсация</button>
            <button class="seg-btn ${category === 'other' ? 'active' : ''}" data-epc="other">Другое</button>
          </div>
        </div>

        <div>
          <div class="text-xs font-bold text-muted" style="margin-bottom:6px;">Периодичность</div>
          <div class="grid-2">
            ${[['once','Разовая'],['monthly','Ежемесячная'],['quarterly','Квартальная'],['annual','Годовая']].map(([v,l]) => `<button data-epr="${v}" class="btn btn-sm ${recurrence === v ? 'btn-primary' : 'btn-ghost'}" style="padding:10px 8px;font-size:12.5px;">${l}</button>`).join('')}
          </div>
        </div>

        <div class="field">
          <label>Общая сумма</label>
          <button id="ep-amt-btn" class="num-field"><span>${amountVal.toLocaleString('ru-RU')}</span><span class="nf-unit">₽</span></button>
        </div>

        <div class="segmented">
          <button class="seg-btn ${inputMode === 'pretax' ? 'active' : ''}" data-epm="pretax">До НДФЛ</button>
          <button class="seg-btn ${inputMode === 'net' ? 'active' : ''}" data-epm="net">На руки</button>
        </div>

        <div>
          <div class="row-between" style="margin-bottom:6px;">
            <span class="text-xs font-bold text-muted">Налогообложение (НДФЛ ${getNdflPercent()}%)</span>
            <button class="help-btn" data-help="partial_tax">?</button>
          </div>
          <div class="segmented segmented-3">
            <button class="seg-btn ${taxMode === 'full' ? 'active' : ''}" data-eptx="full">Полностью</button>
            <button class="seg-btn ${taxMode === 'none' ? 'active' : ''}" data-eptx="none">Без НДФЛ</button>
            <button class="seg-btn ${taxMode === 'partial' ? 'active' : ''}" data-eptx="partial">Частично</button>
          </div>
        </div>

        ${taxMode === 'partial' ? `
          <div class="stack" style="padding:11px;border-radius:16px;background:var(--surface-2);gap:8px;">
            <div class="grid-2">
              <div class="field"><label>Необлагаемая часть</label><button id="ep-nt-btn" class="num-field" style="background:var(--surface);"><span>${nonTaxablePart.toLocaleString('ru-RU')}</span><span class="nf-unit">₽</span></button></div>
              <div class="field"><label>Облагаемая часть</label><button id="ep-tx-btn" class="num-field" style="background:var(--surface);"><span>${taxablePart.toLocaleString('ru-RU')}</span><span class="nf-unit">₽</span></button></div>
            </div>
          </div>
        ` : ''}

        ${category === 'bonus' ? `
          <div class="switch-row" id="ep-prorate">
            <span class="switch-label-wrap text-xs font-bold"><span>Уменьшать при отпуске, больничном и днях за свой счёт</span><button class="help-btn" data-help="bonus_prorate">?</button></span>
            <div class="switch ${prorateByAbsence ? 'on' : ''}"></div>
          </div>
        ` : ''}

        <!-- Живой предпросмотр начисления -->
        <div style="padding:10px 12px;border-radius:14px;background:var(--surface-2);font-size:12px;">
          <div class="row-between">
            <span class="text-muted">К выплате (на руки)</span>
            <strong class="text-emerald" style="font-size:14px;">+${formatMoney(prevNet)}</strong>
          </div>
          <div class="row-between text-xs text-muted" style="margin-top:3px;">
            <span>До НДФЛ: <strong>${formatMoney(prevPreTax)}</strong></span>
            <span>${taxMode === 'none' ? 'Без НДФЛ' : `НДФЛ (${getNdflPercent()}%): ${formatMoney(prevNdfl)}`}</span>
          </div>
          ${ratio < 0.999 ? `<div class="text-xs text-amber" style="margin-top:3px;">С учётом пересчёта за месяц: ${Math.round(ratio * 100)}%</div>` : ''}
        </div>

        <div class="field"><label>Комментарий</label><input id="ep-com" type="text" enterkeyhint="done" class="input" value="${escHtml(comment)}" placeholder="Например, за 4 квартал" /></div>

        <!-- Дата внизу формы -->
        <div class="field"><label>Дата выплаты</label><button id="ep-date-btn" class="picker-btn"><span>${formatRuDateFull(dateVal)}</span><span>📅</span></button></div>
      </div>
    `;
    const foot = `
      <div style="display:flex;gap:8px;">
        <button id="ep-save" class="btn btn-primary btn-confirm" style="flex:1;">${isEdit ? 'Сохранить' : 'Добавить выплату'}</button>
        ${isEdit ? `<button id="ep-del" class="btn btn-danger btn-confirm">Удалить</button>` : ''}
      </div>
    `;

    showModal(head, body, foot, () => {
      const sync = () => { comment = document.getElementById('ep-com').value; };
      document.getElementById('m-close').onclick = closeModal;
      document.querySelectorAll('#modal-sheet [data-help]').forEach(b => { b.onclick = e => { e.stopPropagation(); openHelp(b.dataset.help); }; });
      document.querySelectorAll('[data-epc]').forEach(b => {
        b.onclick = () => { sync(); category = b.dataset.epc; if (!isEdit && category === 'compensation' && taxMode === 'full') taxMode = 'none'; draw(); };
      });
      document.querySelectorAll('[data-epr]').forEach(b => { b.onclick = () => { sync(); recurrence = b.dataset.epr; draw(); }; });
      document.querySelectorAll('[data-epm]').forEach(b => { b.onclick = () => { sync(); inputMode = b.dataset.epm; draw(); }; });
      document.querySelectorAll('[data-eptx]').forEach(b => { b.onclick = () => { sync(); taxMode = b.dataset.eptx; draw(); }; });

      document.getElementById('ep-amt-btn').onclick = () => {
        sync();
        openNumPad({ title: 'Общая сумма', unit: '₽', value: amountVal, onConfirm: v => { amountVal = v; if (nonTaxablePart > v) nonTaxablePart = v; draw(); } });
      };
      const ntBtn = document.getElementById('ep-nt-btn'), txBtn = document.getElementById('ep-tx-btn');
      if (ntBtn) ntBtn.onclick = () => { sync(); openNumPad({ title: 'Необлагаемая часть', unit: '₽', value: nonTaxablePart, max: amountVal, onConfirm: v => { nonTaxablePart = v; draw(); } }); };
      if (txBtn) txBtn.onclick = () => { sync(); openNumPad({ title: 'Облагаемая часть', unit: '₽', value: taxablePart, max: amountVal, onConfirm: v => { nonTaxablePart = Math.max(0, amountVal - v); draw(); } }); };

      const prSw = document.getElementById('ep-prorate');
      if (prSw) prSw.onclick = () => { sync(); prorateByAbsence = !prorateByAbsence; draw(); };

      document.getElementById('ep-date-btn').onclick = () => { sync(); openDatePicker(dateVal, 'Дата выплаты', v => { dateVal = v; draw(); }); };

      const delBtn = document.getElementById('ep-del');
      if (delBtn && isEdit) {
        delBtn.onclick = () => {
          state.extraPayouts = state.extraPayouts.filter(x => x.id !== editItem.id);
          saveState(); closeModal(); render(); showToast('Выплата удалена');
        };
      }

      document.getElementById('ep-save').onclick = () => {
        sync();
        if (!amountVal || amountVal <= 0) { showToast('Укажи сумму больше 0'); return; }
        const catLbl = category === 'bonus' ? 'Премия' : (category === 'compensation' ? 'Компенсация' : 'Выплата');
        const payload = {
          category, label: catLbl, date: dateVal, amount: amountVal,
          inputMode, taxMode, nonTaxablePart: taxMode === 'partial' ? nonTaxablePart : 0,
          recurrence, prorateByAbsence: category === 'bonus' ? prorateByAbsence : false, comment: comment.trim()
        };
        if (isEdit) {
          Object.assign(editItem, payload);
        } else {
          state.extraPayouts.push({ id: 'ep_' + Date.now(), ...payload });
        }
        saveState(); closeModal(); render(); showToast(isEdit ? 'Выплата обновлена' : 'Выплата добавлена');
      };
    });
  };
  draw();
}

function openSideJobModal(editItem = null) {
  const isEdit = !!editItem;
  let amountVal = isEdit ? (Number(editItem.amount) || 0) : 3000;
  let hoursVal = isEdit ? (Number(editItem.hours) || 0) : 4;
  let inputMode = isEdit ? (editItem.inputMode === 'pretax' ? 'pretax' : 'net') : 'net';
  let note = isEdit ? (editItem.note || '') : '';
  let dateVal = isEdit ? (editItem.date || toDateStr(state.viewYear, state.viewMonth, 15)) : toDateStr(state.viewYear, state.viewMonth, 15);

  const draw = () => {
    const ndflRate = getNdflRate();
    const raw = Math.max(0, Number(amountVal) || 0);
    const prevPreTax = inputMode === 'pretax' ? raw : (ndflRate < 1 ? raw / (1 - ndflRate) : raw);
    const prevNet = inputMode === 'pretax' ? raw * (1 - ndflRate) : raw;
    const prevNdfl = Math.max(0, prevPreTax - prevNet);

    const head = `<div class="row-between"><h3 style="margin:0;font-size:17px;font-weight:800;">🛠️ ${isEdit ? 'Редактировать подработку' : 'Добавить подработку'}</h3><button class="btn btn-ghost btn-sm" id="m-close">✕</button></div>`;
    const body = `
      <div class="stack">
        <div class="grid-2">
          <div class="field"><label>Сумма</label><button id="sj-amt-btn" class="num-field"><span>${amountVal.toLocaleString('ru-RU')}</span><span class="nf-unit">₽</span></button></div>
          <div class="field"><label>Время / часы</label><button id="sj-hrs-btn" class="num-field"><span>${hoursVal}</span><span class="nf-unit">ч</span></button></div>
        </div>
        <div>
          <div class="text-xs font-bold text-muted" style="margin-bottom:6px;">Режим суммы (НДФЛ ${getNdflPercent()}%)</div>
          <div class="segmented">
            <button class="seg-btn ${inputMode === 'pretax' ? 'active' : ''}" data-sjm="pretax">До вычета (до НДФЛ)</button>
            <button class="seg-btn ${inputMode === 'net' ? 'active' : ''}" data-sjm="net">После вычета (на руки)</button>
          </div>
        </div>
        <div style="padding:10px 12px;border-radius:14px;background:var(--surface-2);font-size:12px;">
          <div class="row-between"><span class="text-muted">На руки</span><strong class="text-emerald" style="font-size:14px;">+${formatMoney(prevNet)}</strong></div>
          <div class="row-between text-xs text-muted" style="margin-top:3px;">
            <span>До НДФЛ: <strong>${formatMoney(prevPreTax)}</strong></span>
            <span>НДФЛ: ${formatMoney(prevNdfl)}</span>
          </div>
        </div>
        <div class="field"><label>Заметка (необязательно)</label><input id="sj-note" type="text" enterkeyhint="done" class="input" value="${escHtml(note)}" placeholder="Например, шабашка / проект" /></div>
        <div class="field"><label>Дата</label><button id="sj-date-btn" class="picker-btn"><span>${formatRuDateFull(dateVal)}</span><span>📅</span></button></div>
      </div>
    `;
    const foot = `
      <div style="display:flex;gap:8px;">
        <button id="sj-save" class="btn btn-primary btn-confirm" style="flex:1;">${isEdit ? 'Сохранить' : 'Добавить'}</button>
        ${isEdit ? `<button id="sj-del" class="btn btn-danger btn-confirm">Удалить</button>` : ''}
      </div>
    `;

    showModal(head, body, foot, () => {
      const sync = () => { const el = document.getElementById('sj-note'); if (el) note = el.value; };
      document.getElementById('m-close').onclick = closeModal;
      document.getElementById('sj-amt-btn').onclick = () => { sync(); openNumPad({ title: 'Сумма подработки', unit: '₽', value: amountVal, min: 0, onConfirm: v => { amountVal = v; draw(); } }); };
      document.getElementById('sj-hrs-btn').onclick = () => { sync(); openNumPad({ title: 'Часы подработки', unit: 'ч', value: hoursVal, allowDecimal: true, min: 0, max: 24, onConfirm: v => { hoursVal = v; draw(); } }); };
      document.querySelectorAll('[data-sjm]').forEach(b => { b.onclick = () => { sync(); inputMode = b.dataset.sjm; draw(); }; });
      document.getElementById('sj-date-btn').onclick = () => { sync(); openDatePicker(dateVal, 'Дата подработки', v => { dateVal = v; draw(); }); };
      const delBtn = document.getElementById('sj-del');
      if (delBtn && isEdit) {
        delBtn.onclick = () => {
          state.sideJobs = state.sideJobs.filter(x => x.id !== editItem.id);
          saveState(); closeModal(); render(); showToast('Подработка удалена');
        };
      }
      document.getElementById('sj-save').onclick = () => {
        sync();
        if (!amountVal || amountVal <= 0) { showToast('Укажи сумму больше 0'); return; }
        const payload = { date: dateVal, hours: Number(hoursVal) || 0, amount: Number(amountVal) || 0, inputMode, note: (note || '').trim() };
        if (isEdit) Object.assign(editItem, payload);
        else {
          if (!Array.isArray(state.sideJobs)) state.sideJobs = [];
          state.sideJobs.push({ id: 'sj_' + Date.now(), ...payload });
        }
        saveState(); closeModal(); render(); showToast(isEdit ? 'Подработка обновлена' : 'Подработка добавлена');
      };
    });
  };
  draw();
}

function openVacationPayoutModal(year, month) {
  const monthKey = `${year}-${pad2(month + 1)}`;
  const calc = calculateMonth(year, month);
  if (!calc.vacation || !calc.vacation.hasVacation) return;
  const vac = calc.vacation;
  const existing = (state.vacationOverrides && isPlainObject(state.vacationOverrides[monthKey])) ? state.vacationOverrides[monthKey] : {};

  let dateVal = vac.payoutDate.actualStr;
  let customDate = !!existing.date;
  let useManualAmount = vac.isAmountOverride;
  let inputMode = vac.overrideInputMode || 'net';
  let amountVal = vac.isAmountOverride ? Number(existing.amount) : (inputMode === 'pretax' ? vac.autoPreTax : vac.autoNet);
  let noteVal = vac.note || '';

  const draw = () => {
    const autoDate = getAutoVacationPayoutDate(vac.payoutDate.periodStartDate);
    const hasAnyOverride = customDate || useManualAmount || !!(noteVal || '').trim();
    const head = `<div class="row-between"><h3 style="margin:0;font-size:17px;font-weight:800;">🏖 Отпускные • ${MONTH_NAMES[month]} ${year}</h3><button class="btn btn-ghost btn-sm" id="m-close">✕</button></div>`;
    const body = `
      <div class="stack">
        <div class="field">
          <label>Дата выплаты отпускных</label>
          <button id="vac-date-btn" class="picker-btn"><span>${formatRuDateFull(dateVal)}</span><span>📅</span></button>
          <div class="text-xs text-muted" style="margin-top:4px;">По ТК РФ (за 3 дн. до начала отпуска): <strong>${formatRuDateFull(autoDate.actualStr)}</strong>${autoDate.shifted ? ` (перенос с ${formatRuDate(autoDate.originalStr)})` : ''}.</div>
        </div>

        <div class="switch-row" id="vac-manual-sw">
          <span class="text-sm font-bold">Указать сумму вручную (по бухгалтерии)</span>
          <div class="switch ${useManualAmount ? 'on' : ''}"></div>
        </div>

        ${useManualAmount ? `
          <div class="stack" style="padding:11px;border-radius:16px;background:var(--surface-2);gap:8px;">
            <div class="segmented" style="background:var(--surface);">
              <button class="seg-btn ${inputMode === 'net' ? 'active' : ''}" data-vac-im="net">На руки</button>
              <button class="seg-btn ${inputMode === 'pretax' ? 'active' : ''}" data-vac-im="pretax">До НДФЛ</button>
            </div>
            <div class="field">
              <label>Сумма отпускных (${inputMode === 'net' ? 'на руки' : 'до НДФЛ'})</label>
              <button id="vac-amt-btn" class="num-field" style="background:var(--surface);"><span>${Number(amountVal).toLocaleString('ru-RU')}</span><span class="nf-unit">₽</span></button>
            </div>
          </div>
        ` : `
          <div class="text-xs text-muted" style="padding:9px 11px;border-radius:12px;background:var(--surface-2);">
            Авторасчёт за ${vac.calDays} дн.: <strong class="text-emerald">${formatMoney(vac.autoNet)} на руки</strong> (${formatMoney(vac.autoPreTax)} до НДФЛ).
          </div>
        `}

        <div class="field">
          <label>Комментарий (необязательно)</label>
          <input id="vac-note" type="text" enterkeyhint="done" class="input" value="${escHtml(noteVal)}" placeholder="Например, расчёт по среднему за 12 мес." />
        </div>
      </div>
    `;
    const foot = `
      <div style="display:flex;gap:8px;">
        <button id="vac-save" class="btn btn-primary btn-confirm" style="flex:1;">Сохранить</button>
        ${hasAnyOverride ? `<button id="vac-reset" class="btn btn-danger btn-confirm">Сброс авто</button>` : ''}
      </div>
    `;

    showModal(head, body, foot, () => {
      const sync = () => { const el = document.getElementById('vac-note'); if (el) noteVal = el.value; };
      document.getElementById('m-close').onclick = closeModal;
      document.getElementById('vac-date-btn').onclick = () => {
        sync();
        openDatePicker(dateVal, 'Дата выплаты отпускных', v => { dateVal = v; customDate = (v !== autoDate.actualStr); draw(); });
      };
      document.getElementById('vac-manual-sw').onclick = () => {
        sync();
        useManualAmount = !useManualAmount;
        if (useManualAmount && (!amountVal || amountVal <= 0)) {
          amountVal = inputMode === 'pretax' ? vac.autoPreTax : vac.autoNet;
        }
        draw();
      };
      document.querySelectorAll('[data-vac-im]').forEach(b => {
        b.onclick = () => { sync(); inputMode = b.dataset.vacIm; draw(); };
      });
      const amtBtn = document.getElementById('vac-amt-btn');
      if (amtBtn) amtBtn.onclick = () => {
        sync();
        openNumPad({ title: 'Сумма отпускных', unit: '₽', value: amountVal, min: 0, onConfirm: v => { amountVal = v; draw(); } });
      };
      const rst = document.getElementById('vac-reset');
      if (rst) {
        rst.onclick = () => {
          if (state.vacationOverrides) delete state.vacationOverrides[monthKey];
          saveState(); closeModal(); render(); showToast('Возвращён авторасчёт отпускных');
        };
      }
      document.getElementById('vac-save').onclick = () => {
        sync();
        if (!isPlainObject(state.vacationOverrides)) state.vacationOverrides = {};
        const cleanNote = (noteVal || '').trim();
        const payload = {};
        if (customDate && dateVal !== autoDate.actualStr) payload.date = dateVal;
        if (useManualAmount) {
          payload.amount = Math.max(0, Number(amountVal) || 0);
          payload.inputMode = inputMode;
        }
        if (cleanNote) payload.note = cleanNote;
        if (Object.keys(payload).length === 0) delete state.vacationOverrides[monthKey];
        else state.vacationOverrides[monthKey] = payload;
        saveState(); closeModal(); render(); showToast('Параметры отпускных сохранены');
      };
    });
  };
  draw();
}

function openScholarshipOverrideModal(year, month) {
  const monthKey = `${year}-${pad2(month + 1)}`;
  const cur = getScholarshipForMonth(year, month);
  let amountVal = cur.amount;
  let noteVal = cur.note || '';

  const draw = () => {
    showModal(
      `<div class="row-between"><h3 style="margin:0;font-size:17px;font-weight:800;">🎓 Стипендия • ${MONTH_NAMES[month]} ${year}</h3><button class="btn btn-ghost btn-sm" id="m-close">✕</button></div>`,
      `<div class="stack">
         <div class="field">
           <label>Сумма стипендии за этот месяц</label>
           <button id="sc-amt-btn" class="num-field"><span>${amountVal.toLocaleString('ru-RU')}</span><span class="nf-unit">₽</span></button>
         </div>
         <div class="field">
           <label>Комментарий (необязательно)</label>
           <input id="sc-note" type="text" enterkeyhint="done" class="input" value="${escHtml(noteVal)}" placeholder="Например, повышенная / конец семестра" />
         </div>
         <div class="text-xs text-muted" style="padding:8px 10px;border-radius:12px;background:var(--surface-2);">
           Базовая стипендия: <strong>${formatMoney(cur.baseAmount)}</strong> • Без НДФЛ, не влияет на расчёт зарплаты.
         </div>
       </div>`,
      `<div style="display:flex;gap:8px;">
         <button id="sc-save" class="btn btn-primary btn-confirm" style="flex:1;">Сохранить</button>
         ${cur.isOverride ? `<button id="sc-reset" class="btn btn-danger btn-confirm">Базовая</button>` : ''}
       </div>`,
      () => {
        const sync = () => { const el = document.getElementById('sc-note'); if (el) noteVal = el.value; };
        document.getElementById('m-close').onclick = closeModal;
        document.getElementById('sc-amt-btn').onclick = () => {
          sync();
          openNumPad({ title: 'Стипендия за месяц', unit: '₽', value: amountVal, min: 0, onConfirm: v => { amountVal = v; draw(); } });
        };
        const rst = document.getElementById('sc-reset');
        if (rst) {
          rst.onclick = () => {
            if (state.scholarshipOverrides) delete state.scholarshipOverrides[monthKey];
            saveState(); closeModal(); render(); showToast('Возвращена базовая стипендия');
          };
        }
        document.getElementById('sc-save').onclick = () => {
          sync();
          if (!isPlainObject(state.scholarshipOverrides)) state.scholarshipOverrides = {};
          const cleanNote = (noteVal || '').trim();
          if (amountVal === cur.baseAmount && !cleanNote) {
            delete state.scholarshipOverrides[monthKey];
          } else {
            state.scholarshipOverrides[monthKey] = { amount: amountVal, note: cleanNote };
          }
          saveState(); closeModal(); render(); showToast('Стипендия за месяц обновлена');
        };
      }
    );
  };
  draw();
}

function openPayoutDateOverrideModal(kind) {
  const monthKey = `${state.viewYear}-${pad2(state.viewMonth + 1)}`;
  const cur = getResolvedPayoutDate(state.viewYear, state.viewMonth, kind);
  let dateVal = cur.actualStr, reason = cur.manual ? cur.reason : '';

  const draw = () => {
    showModal(
      `<div class="row-between"><h3 style="margin:0;font-size:17px;font-weight:800;">${kind === 'advance' ? 'Дата аванса' : 'Дата зарплаты'}</h3><button class="btn btn-ghost btn-sm" id="m-close">✕</button></div>`,
      `<div class="stack">
         <div class="field"><label>Причина (необязательно)</label><input id="po-reason" type="text" enterkeyhint="done" class="input" value="${escHtml(reason)}" placeholder="Перенос бухгалтерией" /></div>
         <div class="field"><label>Новая дата выплаты</label><button id="po-date-btn" class="picker-btn"><span>${formatRuDateFull(dateVal)}</span><span>📅</span></button></div>
       </div>`,
      `<div class="grid-2"><button id="po-reset" class="btn btn-danger">Сбросить</button><button id="po-save" class="btn btn-primary">Сохранить</button></div>`,
      () => {
        document.getElementById('m-close').onclick = closeModal;
        document.getElementById('po-date-btn').onclick = () => { reason = document.getElementById('po-reason').value; openDatePicker(dateVal, 'Новая дата выплаты', v => { dateVal = v; draw(); }); };
        document.getElementById('po-reset').onclick = () => { if (state.payoutDateOverrides[monthKey]) delete state.payoutDateOverrides[monthKey][kind]; saveState(); closeModal(); render(); showToast('Возвращена авто-дата'); };
        document.getElementById('po-save').onclick = () => {
          if (!state.payoutDateOverrides[monthKey]) state.payoutDateOverrides[monthKey] = {};
          state.payoutDateOverrides[monthKey][kind] = { date: dateVal, reason: (document.getElementById('po-reason').value || '').trim() };
          saveState(); closeModal(); render(); showToast('Дата обновлена');
        };
      }
    );
  };
  draw();
}

// =========================================================================
// 12. ВКЛАДКА 3: УЧЁТ (ИТОГИ МЕСЯЦА СЮДА + ВЫДЕЛЕННОЕ ОКНО КОМАНДИРОВКИ)
// =========================================================================
function renderTrackingTab() {
  const animClass = swipeAnim; swipeAnim = '';
  const comp = getCompStats();
  const trips = getTripsLog();

  const absList = [];
  let vacCount = 0, sickCount = 0, unpaidCount = 0;
  Object.keys(state.overrides).sort().forEach(ds => {
    const ov = state.overrides[ds];
    if (['unpaid', 'vacation', 'sick'].includes(ov?.status)) {
      const dt = parseDateStr(ds);
      const c = calculateMonth(dt.getFullYear(), dt.getMonth());
      if (ov.status === 'unpaid') unpaidCount++;
      if (ov.status === 'vacation') vacCount++;
      if (ov.status === 'sick') sickCount++;
      absList.push({ date: ds, status: ov.status, costNet: c.dailyRateNet, note: ov.note || '' });
    }
  });
  const totalAllowance = trips.reduce((s, t) => s + t.allowance, 0);

  return `
    ${renderMonthBar(animClass)}

    <!-- Копилка отгулов -->
    <div class="card stack">
      <div class="row-between">
        <div>
          <div class="card-title" style="margin-bottom:2px;"><span class="title-left">Копилка отгулов <button class="help-btn" data-help="comp_off">?</button></span></div>
          <div class="text-xs text-muted">Доступно: <strong>${comp.available.length}</strong> • Использовано: <strong>${comp.used.length}</strong></div>
        </div>
        <div style="font-size:19px;font-weight:800;color:var(--emerald);background:var(--emerald-soft);padding:6px 13px;border-radius:16px;">${comp.available.length} дн.</div>
      </div>
      <button id="btn-add-comp" class="btn btn-soft btn-full">+ Добавить отгул</button>
      ${comp.all.length ? `
        <div class="stack" style="gap:8px;">
          ${comp.all.map(item => {
            const dt = parseDateStr(item.earnedDate);
            const expDate = `${dt.getDate()} ${MONTH_GEN[dt.getMonth()]} ${dt.getFullYear() + 1}`;
            const isUsed = !!item.usedDate;
            return `
              <div class="list-item" style="flex-direction:column;align-items:stretch;gap:8px;">
                <div class="row-between">
                  <div>
                    <div class="text-sm font-bold">${formatRuDate(item.earnedDate)} — ${escHtml(item.reason)}</div>
                    <div class="text-xs text-muted">${isUsed ? `Использован: ${formatRuDateFull(item.usedDate)}` : `Использовать до: ${expDate}`}</div>
                  </div>
                  <span style="font-size:10px;font-weight:800;padding:3px 8px;border-radius:999px;background:${isUsed ? 'var(--border)' : 'var(--emerald-soft)'};color:${isUsed ? 'var(--text-muted)' : 'var(--emerald)'};">${isUsed ? 'Использован' : 'Доступен'}</span>
                </div>
                <div style="display:flex;gap:6px;">
                  ${isUsed ? `<button data-return-comp="${escHtml(item.id)}" class="btn btn-ghost btn-sm" style="flex:1;">↩ Вернуть в копилку</button>` : `<button data-place-comp="${escHtml(item.id)}" class="btn btn-emerald btn-sm" style="flex:1;">📅 Поставить в календарь</button>`}
                  <button data-edit-comp="${escHtml(item.id)}" class="btn btn-soft btn-sm">✎</button>
                  <button data-del-comp="${escHtml(item.id)}" class="btn btn-danger btn-sm">✕</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      ` : `<div class="text-xs text-muted" style="text-align:center;">Отгулов пока нет.</div>`}
    </div>

    <!-- Командировки -->
    <div class="card stack">
      <div class="row-between">
        <div>
          <div class="card-title" style="margin-bottom:2px;"><span class="title-left">Командировки <button class="help-btn" data-help="business_trip">?</button>${!isPro() ? '<button type="button" class="pro-badge pro-badge-btn" data-open-pro="Командировки и суточные">PRO</button>' : ''}</span></div>
          <div class="text-xs text-muted">Поездок: ${trips.length} • Суточные: ${formatMoney(totalAllowance)}</div>
        </div>
        <button id="btn-quick-trip" class="btn btn-soft btn-sm">+ Добавить поездку</button>
      </div>
      ${trips.length ? trips.map((t, idx) => `
        <button type="button" data-edit-trip="${idx}" class="list-item trip-card-btn" style="flex-direction:column;align-items:stretch;gap:5px;">
          <div class="row-between">
            <span class="font-bold" style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escHtml(state.emojis.trip)} ${escHtml(t.city)}</span>
            <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
              <span class="text-xs font-bold text-primary">${t.days.length} дн.</span>
              <span style="color:var(--text-soft);font-size:15px;font-weight:700;">›</span>
            </div>
          </div>
          <div class="row-between text-xs text-muted" style="flex-wrap:wrap;gap:4px;">
            <span>${formatRuDate(t.startDate)} — ${formatRuDate(t.endDate)}</span>
            <span class="font-bold text-emerald">Суточные: ${formatMoney(t.allowance)}</span>
          </div>
          ${t.weekendBadge ? `
            <div class="row-between" style="margin-top:1px;">
              <span class="trip-wknd-badge ${t.hasPaidWeekend ? 'paid' : 'rest'}">${t.weekendBadge}</span>
              <span class="text-xs text-muted">Нажми, чтобы изменить</span>
            </div>
          ` : ''}
          ${t.note ? `<div class="text-xs text-muted trip-note-line">📝 ${escHtml(t.note)}</div>` : ''}
        </button>
      `).join('') : `<div class="text-xs text-muted" style="text-align:center;">Командировок пока нет.</div>`}
    </div>

    <!-- Отсутствия -->
    <div class="card stack">
      <div class="card-title" style="margin-bottom:2px;">Отпуска, больничные и за свой счёт</div>
      <div class="grid-3" style="text-align:center;">
        <div class="list-item" style="flex-direction:column;gap:2px;"><span class="text-xs text-muted">Отпуск</span><span class="font-extrabold text-primary">${vacCount} дн.</span></div>
        <div class="list-item" style="flex-direction:column;gap:2px;"><span class="text-xs text-muted">Больничный</span><span class="font-extrabold text-rose">${sickCount} дн.</span></div>
        <div class="list-item" style="flex-direction:column;gap:2px;"><span class="text-xs text-muted">За свой счёт</span><span class="font-extrabold text-amber">${unpaidCount} дн.</span></div>
      </div>
      ${absList.map(a => `<div class="row-between text-xs" style="padding:5px 2px;border-top:1px solid var(--border);"><span><strong>${formatRuDate(a.date)}</strong> • ${a.status === 'vacation' ? 'Отпуск' : (a.status === 'sick' ? 'Больничный' : 'За свой счёт')}${a.note ? ` (${escHtml(a.note)})` : ''}</span><span class="font-bold text-amber">−${formatMoney(a.costNet)}</span></div>`).join('')}
    </div>
  `;
}

const TRIP_WEEKEND_MODES = [
  { id: 'standard', label: 'Отдых (только суточные)' },
  { id: '2x', label: 'Работа/дорога (2× оплата)' },
  { id: '1x_comp', label: 'Работа/дорога (1× + отгул)' }
];

function getTripRangeOffDays(d1Str, d2Str) {
  const sD = parseDateStr(d1Str), eD = parseDateStr(d2Str);
  const from = sD <= eD ? sD : eD, to = sD <= eD ? eD : sD;
  const res = [];
  let cur = new Date(from), guard = 0;
  while (cur <= to && guard < 62) {
    const ds = toDateStr(cur.getFullYear(), cur.getMonth(), cur.getDate());
    if (!isScheduledWorkDay(ds)) res.push(ds);
    cur.setDate(cur.getDate() + 1);
    guard++;
  }
  return res;
}

function clearTripFromDate(dateStr) {
  syncCompOffForTripWeekend(dateStr, false);
  const ov = state.overrides[dateStr];
  if (!ov || ov.status !== 'trip') return;
  delete ov.status;
  delete ov.tripCity;
  delete ov.tripAllowance;
  delete ov.tripWeekendPay;
  delete ov.tripWeekendHours;
  const hasOt = (Number(ov.overtimeHours) || 0) > 0;
  const hasNote = !!(ov.note || '').trim();
  if (!hasOt && !hasNote) delete state.overrides[dateStr];
}

// Выделенное окно «✈️ Новая / Редактировать командировку» (даты всегда внизу!)
function openTripOnlyModal(editTrip = null) {
  const isEdit = !!editTrip;
  const stdH = getStdShiftHours();
  let city = isEdit ? editTrip.city : '';
  let note = isEdit ? (editTrip.note || '') : '';
  let allowance = isEdit ? Math.max(0, parseNumberOrDefault(editTrip.dailyAllowance, getDefaultTripAllowance())) : getDefaultTripAllowance();
  let d1Val = isEdit ? editTrip.startDate : toDateStr(state.viewYear, state.viewMonth, 10);
  let d2Val = isEdit ? editTrip.endDate : toDateStr(state.viewYear, state.viewMonth, 12);

  // Определяем, были ли выходные настроены по-разному в Календаре
  const origWknds = isEdit ? (editTrip.weekendDays || []) : [];
  const origPaySet = new Set(origWknds.map(w => w.pay));
  const origHrsSet = new Set(origWknds.filter(w => w.pay !== 'standard').map(w => w.hours));
  const hasMixedOrig = isEdit && origWknds.length > 1 && (origPaySet.size > 1 || origHrsSet.size > 1);

  let weekendPay = hasMixedOrig ? 'keep' : (origWknds.length ? origWknds[0].pay : 'standard'); // 'keep' | 'standard' | '2x' | '1x_comp'
  let weekendHours = origWknds.find(w => w.pay !== 'standard')?.hours || stdH;

  const draw = () => {
    const d1 = parseDateStr(d1Val), d2 = parseDateStr(d2Val);
    const days = Math.max(1, Math.round(Math.abs(d2 - d1) / 86400000) + 1);
    const totalAllow = days * allowance;
    const taxableAbove700 = Math.max(0, allowance - 700) * days;
    const offDays = getTripRangeOffDays(d1Val, d2Val);
    const refDt = d1 <= d2 ? d1 : d2;
    const mCalc = calculateMonth(refDt.getFullYear(), refDt.getMonth());
    const ndflRate = getNdflRate();
    const wkMult = weekendPay === '1x_comp' ? 1 : (weekendPay === '2x' ? 2 : 0);
    const oneDayPayPre = wkMult > 0 ? (Number(weekendHours) || stdH) * mCalc.hourlyRatePreTax * wkMult : 0;
    const oneDayPayNet = oneDayPayPre * (1 - ndflRate);

    const mixedSummaryHtml = hasMixedOrig ? offDays.map(ds => {
      const ov = state.overrides[ds] || {};
      const p = ov.status === 'trip' ? (ov.tripWeekendPay || 'standard') : 'standard';
      const h = Number(ov.tripWeekendHours) > 0 ? Number(ov.tripWeekendHours) : stdH;
      const lbl = p === '2x' ? `2× (${h} ч)` : (p === '1x_comp' ? `1× + отгул (${h} ч)` : 'Отдых');
      return `${formatRuDate(ds)}: <strong>${lbl}</strong>`;
    }).join(' • ') : '';

    showModal(
      `<div class="row-between"><h3 style="margin:0;font-size:17px;font-weight:800;">✈️ ${isEdit ? 'Редактировать командировку' : 'Новая командировка'}</h3><button class="btn btn-ghost btn-sm" id="m-close">✕</button></div>`,
      `<div class="stack">
         <div class="field"><label>Город / цель поездки</label><input id="tr-city" type="text" enterkeyhint="done" class="input" value="${escHtml(city)}" placeholder="Например, Санкт-Петербург" /></div>
         <div class="field"><label>Суточные в день</label><button id="tr-allow-btn" class="num-field"><span>${allowance.toLocaleString('ru-RU')}</span><span class="nf-unit">₽/день</span></button></div>
         <div class="text-xs text-muted" style="padding:8px 10px;border-radius:12px;background:var(--surface-2);">
           Итого суточные за ${days} дн.: <strong class="text-emerald">${formatMoney(totalAllow)}</strong>
           ${taxableAbove700 > 0 ? `<br/>Сверх 700 ₽/день (${formatMoney(taxableAbove700)}) облагается НДФЛ ${getNdflPercent()}%.` : '<br/>До 700 ₽/день НДФЛ не облагается.'}
         </div>
         ${offDays.length > 0 ? `
           <div class="stack" style="padding:11px;border-radius:16px;background:var(--surface-2);gap:8px;">
             <div class="row-between">
               <span class="text-xs font-bold text-muted">Выходные/праздники в поездке (${offDays.length} дн.)</span>
               <button class="help-btn" data-help="business_trip">?</button>
             </div>
             <div class="text-xs text-muted">${offDays.map(formatRuDate).join(', ')}</div>
             <div class="trip-opt-list">
               ${hasMixedOrig ? `
                 <button type="button" class="btn trip-opt-btn ${weekendPay === 'keep' ? 'active' : ''}" data-trwp="keep">
                   <span>Разные настройки по дням (сохранить)</span>
                   <span>${weekendPay === 'keep' ? '✓' : ''}</span>
                 </button>
               ` : ''}
               ${TRIP_WEEKEND_MODES.map(m => `
                 <button type="button" class="btn trip-opt-btn ${weekendPay === m.id ? 'active' : ''}" data-trwp="${m.id}">
                   <span>${m.label}</span>
                   <span>${weekendPay === m.id ? '✓' : ''}</span>
                 </button>
               `).join('')}
             </div>
             ${weekendPay === 'keep' && mixedSummaryHtml ? `
               <div class="text-xs text-muted" style="padding:7px 9px;border-radius:10px;background:var(--surface);border:1px solid var(--border);">${mixedSummaryHtml}</div>
             ` : ''}
             ${(weekendPay === '2x' || weekendPay === '1x_comp') ? `
               <div class="field">
                 <label>Часов работы / дороги в выходной</label>
                 <button id="tr-whrs-btn" class="num-field" style="background:var(--surface);"><span>${weekendHours}</span><span class="nf-unit">ч</span></button>
               </div>
               <div class="text-xs" style="padding:8px 10px;border-radius:12px;background:var(--surface);border:1px solid var(--border);">
                 За 1 выходной: <strong class="text-emerald">+${formatMoney(oneDayPayNet)} на руки</strong> (${formatMoney(oneDayPayPre)} до НДФЛ)${weekendPay === '1x_comp' ? ` • <strong class="text-primary">+${offDays.length} отгул${offDays.length === 1 ? '' : (offDays.length < 5 ? 'а' : 'ов')} в копилку</strong>` : ''}
               </div>
             ` : ''}
             <div class="text-xs text-muted">Каждый выходной день можно также настроить отдельно в Календаре.</div>
           </div>
         ` : ''}
         <div class="field"><label>Заметка (необязательно)</label><input id="tr-note" type="text" enterkeyhint="done" class="input" value="${escHtml(note)}" placeholder="Например, объект / задача" /></div>
         <div class="grid-2">
           <div class="field"><label>С даты</label><button id="tr-d1" class="picker-btn"><span>${formatRuDate(d1Val)}</span><span>📅</span></button></div>
           <div class="field"><label>По дату</label><button id="tr-d2" class="picker-btn"><span>${formatRuDate(d2Val)}</span><span>📅</span></button></div>
         </div>
       </div>`,
      `<div style="display:flex;gap:8px;">
         <button id="tr-save" class="btn btn-primary btn-confirm" style="flex:1;">${isEdit ? 'Сохранить изменения' : 'Сохранить командировку'}</button>
         ${isEdit ? `<button id="tr-del" class="btn btn-danger btn-confirm">Удалить</button>` : ''}
       </div>`,
      () => {
        const sync = () => {
          city = document.getElementById('tr-city').value;
          const nEl = document.getElementById('tr-note');
          if (nEl) note = nEl.value;
        };
        document.getElementById('m-close').onclick = closeModal;
        document.querySelectorAll('#modal-sheet [data-help]').forEach(b => { b.onclick = () => openHelp(b.dataset.help); });
        document.getElementById('tr-allow-btn').onclick = () => { sync(); openNumPad({ title: 'Суточные', unit: '₽/день', value: allowance, onConfirm: v => { allowance = v; draw(); } }); };
        const wHrsBtn = document.getElementById('tr-whrs-btn');
        if (wHrsBtn) wHrsBtn.onclick = () => { sync(); openNumPad({ title: 'Часов работы / дороги', unit: 'ч', value: weekendHours, allowDecimal: true, min: 0.5, max: 24, onConfirm: v => { weekendHours = v > 0 ? v : stdH; draw(); } }); };
        document.querySelectorAll('[data-trwp]').forEach(b => { b.onclick = () => { sync(); weekendPay = b.dataset.trwp; draw(); }; });
        const openTripRange = () => {
          sync();
          openDateRangePicker(d1Val, d2Val, 'Даты командировки', (s, e) => { d1Val = s; d2Val = e; draw(); });
        };
        document.getElementById('tr-d1').onclick = openTripRange;
        document.getElementById('tr-d2').onclick = openTripRange;

        const delBtn = document.getElementById('tr-del');
        if (delBtn && isEdit) {
          delBtn.onclick = () => {
            editTrip.days.forEach(ds => clearTripFromDate(ds));
            saveState(); closeModal(); render(); showToast('Командировка удалена');
          };
        }

        document.getElementById('tr-save').onclick = () => {
          sync();
          const cleanCity = city.trim() || 'Командировка';
          const sD = parseDateStr(d1Val), eD = parseDateStr(d2Val);
          const from = sD <= eD ? sD : eD, to = sD <= eD ? eD : sD;
          const newDates = new Set();
          let cur = new Date(from), cnt = 0;

          while (cur <= to && cnt < 62) {
            const ds = toDateStr(cur.getFullYear(), cur.getMonth(), cur.getDate());
            newDates.add(ds);
            const prevOv = state.overrides[ds] || {};
            if (prevOv.status === 'comp') releaseCompOffFromDate(ds);
            if (prevOv.status === 'weekend_work' && prevOv.weekendPayMode === '1x_comp') syncCompOffForWeekendWork(ds, false);

            const entry = {
              status: 'trip',
              tripCity: cleanCity,
              tripAllowance: allowance
            };
            if (Number(prevOv.overtimeHours) > 0) {
              entry.overtimeHours = prevOv.overtimeHours;
              entry.overtimeRule = prevOv.overtimeRule || 'tk';
            }
            const cleanTripNote = (note || '').trim();
            if (cleanTripNote) entry.note = cleanTripNote;
            else if (!isEdit && (prevOv.note || '').trim()) entry.note = prevOv.note;

            if (!isScheduledWorkDay(ds)) {
              const dayPay = weekendPay === 'keep'
                ? (prevOv.status === 'trip' ? (prevOv.tripWeekendPay || 'standard') : 'standard')
                : weekendPay;
              const dayHrs = weekendPay === 'keep'
                ? (Number(prevOv.tripWeekendHours) > 0 ? Number(prevOv.tripWeekendHours) : stdH)
                : (Number(weekendHours) > 0 ? Number(weekendHours) : stdH);
              entry.tripWeekendPay = dayPay;
              if (dayPay === '2x' || dayPay === '1x_comp') entry.tripWeekendHours = dayHrs;
              syncCompOffForTripWeekend(ds, dayPay === '1x_comp', cleanCity, entry.note || '');
            } else {
              syncCompOffForTripWeekend(ds, false);
            }

            state.overrides[ds] = entry;
            cur.setDate(cur.getDate() + 1); cnt++;
          }

          if (isEdit) {
            editTrip.days.forEach(oldDs => {
              if (!newDates.has(oldDs)) clearTripFromDate(oldDs);
            });
          }

          saveState(); closeModal(); render();
          showToast(isEdit ? `Командировка обновлена (${cnt} дн.)` : `Командировка сохранена (${cnt} дн.)`);
        };
      }
    );
  };
  draw();
}


const SHIFT_TPL_EMOJIS = ['🌅', '🌆', '⏱️', '💼', '🕒', '⚡', '🌙', '☀️', '🛠️', '📋'];

function getTemplateMetaText(t) {
  const lunch = Number(t.lunch) || 0;
  const netMins = Math.max(15, getShiftSpanMins(t.start, t.end) - lunch);
  const parts = [
    `${t.start}–${t.end} (${minsToCleanStr(netMins)})`,
    lunch > 0 ? `обед ${lunch} мин` : 'без обеда',
    t.payMode === 'full' ? 'без вычета' : 'пересчёт по часам',
    t.shiftPeriod === 'night' ? '🌙 ночная' : null
  ].filter(Boolean);
  return parts.join(' • ');
}

function openShiftTemplateModal(editTpl = null) {
  let name = editTpl ? editTpl.name : '';
  let start = editTpl ? editTpl.start : '08:00';
  let end = editTpl ? editTpl.end : '12:00';
  let lunch = editTpl ? (Number(editTpl.lunch) || 0) : 0;
  let payMode = editTpl ? (editTpl.payMode || 'prorate') : 'prorate';
  let shiftPeriod = editTpl ? (editTpl.shiftPeriod || 'day') : 'day';
  let emoji = editTpl ? (editTpl.emoji || '⏱️') : '⏱️';
  let color = editTpl ? (editTpl.color || state.colors.custom_shift) : state.colors.custom_shift;

  const draw = () => {
    const netMins = Math.max(15, getShiftSpanMins(start, end) - lunch);
    const head = `<div class="row-between"><h3 style="margin:0;font-size:17px;font-weight:800;">${escHtml(emoji)} ${editTpl ? 'Редактировать шаблон' : 'Новый шаблон смены'}</h3><button class="btn btn-ghost btn-sm" id="m-close">✕</button></div>`;
    const body = `
      <div class="stack">
        <div class="field"><label>Название шаблона</label><input id="tpl-name" type="text" enterkeyhint="done" class="input" value="${escHtml(name)}" placeholder="Например, Полдня (утро)" /></div>
        <div>
          <div class="text-xs font-bold text-muted" style="margin-bottom:5px;">Смайлик</div>
          <div class="tpl-emo-row">
            ${SHIFT_TPL_EMOJIS.map(e => `<button type="button" class="emoji-chip ${emoji === e ? 'active' : ''}" data-tpl-emo="${e}">${e}</button>`).join('')}
          </div>
        </div>
        <div class="grid-3">
          <div class="field"><label>С</label><button id="tpl-st" class="picker-btn"><span>${start}</span><span>🕒</span></button></div>
          <div class="field"><label>До</label><button id="tpl-en" class="picker-btn"><span>${end}</span><span>🕒</span></button></div>
          <div class="field"><label>Обед</label><button id="tpl-lu" class="num-field"><span>${lunch}</span><span class="nf-unit">мин</span></button></div>
        </div>
        <div class="list-item" style="padding:9px 12px;">
          <span class="text-xs text-muted">Чистая длительность</span>
          <span class="text-sm font-extrabold text-primary">${minsToSpacedStr(netMins)}</span>
        </div>
        <div>
          <div class="row-between" style="margin-bottom:6px;"><span class="text-xs font-bold text-muted">Влияние на ЗП</span><button class="help-btn" data-help="custom_shift">?</button></div>
          <div class="segmented">
            <button class="seg-btn ${payMode === 'prorate' ? 'active' : ''}" data-tpl-pm="prorate">Пересчитать по часам</button>
            <button class="seg-btn ${payMode === 'full' ? 'active' : ''}" data-tpl-pm="full">Без вычета</button>
          </div>
        </div>
        <div>
          <div class="text-xs font-bold text-muted" style="margin-bottom:6px;">Тип смены</div>
          <div class="segmented">
            <button class="seg-btn ${shiftPeriod === 'day' ? 'active' : ''}" data-tpl-sp="day">☀️ Дневная</button>
            <button class="seg-btn ${shiftPeriod === 'night' ? 'active' : ''}" data-tpl-sp="night">🌙 Ночная</button>
          </div>
        </div>
      </div>
    `;
    const foot = `
      <div style="display:flex;gap:8px;">
        <button id="tpl-save" class="btn btn-primary btn-confirm" style="flex:1;">Сохранить</button>
        ${editTpl ? `<button id="tpl-del" class="btn btn-danger btn-confirm">Удалить</button>` : ''}
      </div>
    `;

    showModal(head, body, foot, () => {
      const sync = () => { const el = document.getElementById('tpl-name'); if (el) name = el.value; };
      document.getElementById('m-close').onclick = closeModal;
      document.querySelectorAll('#modal-sheet [data-help]').forEach(b => { b.onclick = () => openHelp(b.dataset.help); });
      document.querySelectorAll('[data-tpl-emo]').forEach(b => { b.onclick = () => { sync(); emoji = b.dataset.tplEmo; draw(); }; });
      document.querySelectorAll('[data-tpl-pm]').forEach(b => { b.onclick = () => { sync(); payMode = b.dataset.tplPm; draw(); }; });
      document.querySelectorAll('[data-tpl-sp]').forEach(b => { b.onclick = () => { sync(); shiftPeriod = b.dataset.tplSp; draw(); }; });
      document.getElementById('tpl-st').onclick = () => { sync(); openTimePicker(start, 'Начало смены', v => { start = v; const nH = getNightHoursInShift(start, end, lunch); if (nH >= 2) shiftPeriod = 'night'; else if (nH === 0) shiftPeriod = 'day'; draw(); }); };
      document.getElementById('tpl-en').onclick = () => { sync(); openTimePicker(end, 'Конец смены', v => { end = v; const nH = getNightHoursInShift(start, end, lunch); if (nH >= 2) shiftPeriod = 'night'; else if (nH === 0) shiftPeriod = 'day'; draw(); }); };
      document.getElementById('tpl-lu').onclick = () => { sync(); openNumPad({ title: 'Обед', unit: 'мин', value: lunch, max: 240, onConfirm: v => { lunch = v; draw(); } }); };

      const delBtn = document.getElementById('tpl-del');
      if (delBtn && editTpl) {
        delBtn.onclick = () => {
          state.shiftTemplates = state.shiftTemplates.filter(x => x.id !== editTpl.id);
          saveState(); closeModal(); render(); showToast('Шаблон удалён');
        };
      }

      document.getElementById('tpl-save').onclick = () => {
        sync();
        const cleanName = name.trim() || 'Своя смена';
        if (editTpl) {
          editTpl.name = cleanName;
          editTpl.start = start;
          editTpl.end = end;
          editTpl.lunch = lunch;
          editTpl.payMode = payMode;
          editTpl.shiftPeriod = shiftPeriod;
          editTpl.emoji = emoji;
          editTpl.color = color;
        } else {
          state.shiftTemplates.push({
            id: 'tpl_' + Date.now(), name: cleanName, start, end, lunch, color, emoji, payMode, shiftPeriod
          });
        }
        saveState(); closeModal(); render(); showToast(editTpl ? 'Шаблон обновлён' : 'Шаблон добавлен');
      };
    });
  };
  draw();
}

// =========================================================================
// 13. МОДАЛКА ДНЯ (С ВАРИАНТАМИ СМЕН / ПОЛДНЯ + ДАТЫ ВНИЗУ)
// =========================================================================
function openDayModal(dateStr, isPeriod = false) {
  const rf = getRFDayInfo(dateStr);
  const ov = state.overrides[dateStr] || {};
  const dt = parseDateStr(dateStr);
  const mCalc = calculateMonth(dt.getFullYear(), dt.getMonth());
  const ndflRate = getNdflRate();
  const planInfo = getDayTimeInfo(dateStr, rf);

  let selStatus = isPeriod ? 'vacation' : (ov.status || 'default');
  let d1Val = dateStr, d2Val = dateStr;
  const stdH = getStdShiftHours();
  let tripCity = ov.tripCity || '', tripAllowance = Math.max(0, parseNumberOrDefault(ov.tripAllowance, getDefaultTripAllowance()));
  let tripWeekendPay = ov.tripWeekendPay || 'standard';
  let tripWeekendHours = Number(ov.tripWeekendHours) > 0 ? Number(ov.tripWeekendHours) : stdH;
  let weekendHours = ov.weekendHours || stdH;
  let weekendPayMode = ov.weekendPayMode || '2x';
  let overtimeHours = Number(ov.overtimeHours) || 0, overtimeRule = ov.overtimeRule || 'tk';
  let note = ov.note || '';
  // Custom / partial shift state
  let csName = ov.customName || 'Полдня';
  let csStart = ov.customStart || '08:00', csEnd = ov.customEnd || '12:00', csLunch = Number(ov.customLunch) || 0;
  let csPayMode = ov.customPayMode || 'prorate'; // 'prorate' | 'full'
  let csShiftPeriod = ov.shiftPeriod || (getNightHoursInShift(csStart, csEnd, csLunch) >= 2 ? 'night' : 'day');
  let csColor = ov.customColor || state.colors.custom_shift, csEmoji = ov.customEmoji || state.emojis.custom_shift;
  let editingTplId = null;
  const initVacMonthKey = `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}`;
  let vacPayoutDateVal = (state.vacationOverrides && state.vacationOverrides[initVacMonthKey]?.date) || '';

  const existingComp = state.compOffs.find(c => c.usedDate === dateStr);
  if (existingComp && !note) note = existingComp.reason;
  const availBank = getCompStats().available;
  let compMode = availBank.length > 0 ? 'bank' : 'manual';
  let selectedCompId = availBank[0]?.id || null;

  const draw = () => {
    const c = state.colors, em = state.emojis;
    const otCalc = calcOvertimeForDay(overtimeHours, overtimeRule, mCalc.hourlyRatePreTax, ndflRate);
    const csNetMins = Math.max(15, getShiftSpanMins(csStart, csEnd) - csLunch);
    const csNetH = csNetMins / 60;
    const csScheduled = isScheduledWorkDay(dateStr);
    const csDiffPreTax = csPayMode === 'full' ? 0 : (csNetH - (csScheduled ? planInfo.netHours : 0)) * mCalc.hourlyRatePreTax;
    const csNightRes = calcShiftNightPay(csStart, csEnd, csLunch, mCalc.hourlyRatePreTax, csShiftPeriod);
    const csDayPayForHol = state.settings.payType === 'salary'
      ? Math.max(0, (csScheduled ? mCalc.dailyRatePreTax : 0) + csDiffPreTax)
      : (state.settings.payType === 'hourly' ? csNetH * mCalc.hourlyRatePreTax : mCalc.dailyRatePreTax * (csPayMode === 'full' ? 1 : (planInfo.netHours > 0 ? csNetH / planInfo.netHours : 1)));
    const holMode = state.settings.holidayPayMode || '2x';
    const holExtraMult = holMode === '2x' ? 1 : (holMode === '1.5x' ? 0.5 : 0);
    const csHolPay = (rf.isHoliday && holExtraMult > 0) ? csDayPayForHol * holExtraMult : 0;

    const btnDefs = [
      { v: 'default', l: 'По графику', col: c.work, emo: em.work },
      { v: 'custom_shift', l: 'Неполная / своя', col: c.custom_shift, emo: em.custom_shift },
      { v: 'off', l: 'Выходной', col: c.holiday, emo: em.off },
      { v: 'trip', l: 'Командировка', col: c.trip, emo: em.trip },
      { v: 'comp', l: 'Отгул', col: c.comp, emo: em.comp },
      { v: 'unpaid', l: 'За свой счёт', col: c.unpaid, emo: em.unpaid },
      { v: 'vacation', l: 'Отпуск', col: c.vacation, emo: em.vacation },
      { v: 'sick', l: 'Больничный', col: c.sick, emo: em.sick },
      { v: 'weekend_work', l: 'Выход в выходной', col: c.weekend_work, emo: em.weekend_work }
    ];

    const head = `
      <div class="row-between">
        <div>
          <h3 style="margin:0;font-size:17px;font-weight:800;">${isPeriod ? 'Добавить период' : formatRuDate(dateStr)}</h3>
          <div class="text-xs text-muted">${isPeriod ? 'Применится ко всем дням диапазона' : rf.label}</div>
        </div>
        <button class="btn btn-ghost btn-sm" id="m-close">✕</button>
      </div>
    `;

    const body = `
      <div class="stack">
        <div class="grid-2">
          ${btnDefs.map(b => {
            const active = selStatus === b.v;
            const style = active
              ? `background:${b.col};color:#fff;border:1.5px solid ${b.col};`
              : `background:${hexToRgba(b.col, 0.14)};color:${b.col};border:1.5px solid ${hexToRgba(b.col, 0.36)};`;
            return `<button data-ms="${b.v}" class="btn btn-sm day-type-btn" style="${style}">${escHtml(b.emo)} ${b.l}</button>`;
          }).join('')}
        </div>

        ${selStatus === 'custom_shift' ? `
          <div class="stack" style="padding:11px;border-radius:16px;background:var(--surface-2);">
            <div class="text-xs font-bold text-muted">Шаблоны смен</div>
            ${state.shiftTemplates.length ? `
              <div class="stack" style="gap:6px;">
                ${state.shiftTemplates.map(t => {
                  const isEditing = editingTplId === t.id;
                  const isSelected = !editingTplId && csName === t.name && csStart === t.start && csEnd === t.end && csLunch === (Number(t.lunch) || 0) && csPayMode === (t.payMode || 'prorate');
                  return `
                    <div class="tpl-item ${isEditing ? 'is-editing' : (isSelected ? 'is-selected' : '')}">
                      <button type="button" class="tpl-main" data-tpl="${escHtml(t.id)}">
                        <div class="tpl-title"><span>${escHtml(t.emoji)}</span><span>${escHtml(t.name)}</span></div>
                        <div class="tpl-meta">${getTemplateMetaText(t)}</div>
                      </button>
                      <div class="tpl-actions">
                        <button type="button" class="btn btn-soft btn-sm" data-edit-tpl-inline="${escHtml(t.id)}" title="Редактировать шаблон">✎</button>
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            ` : `<div class="text-xs text-muted">Шаблонов пока нет — настрой смену ниже и сохрани как шаблон.</div>`}
            ${editingTplId ? `
              <div class="tpl-edit-banner">
                <span>✎ Редактирование шаблона</span>
                <button type="button" id="cs-cancel-edit-tpl" class="btn btn-ghost btn-sm" style="padding:4px 8px;background:var(--surface);">Отмена</button>
              </div>
              <div class="tpl-emo-row">
                ${SHIFT_TPL_EMOJIS.map(e => `<button type="button" class="emoji-chip ${csEmoji === e ? 'active' : ''}" data-cs-emo="${e}">${e}</button>`).join('')}
              </div>
            ` : ''}
            <div class="field"><label>Название в календаре</label><input id="cs-name" type="text" enterkeyhint="done" class="input" value="${escHtml(csName)}" style="background:var(--surface);" /></div>
            <div class="grid-3">
              <div class="field"><label>С</label><button id="cs-st" class="picker-btn" style="background:var(--surface);"><span>${csStart}</span><span>🕒</span></button></div>
              <div class="field"><label>До</label><button id="cs-en" class="picker-btn" style="background:var(--surface);"><span>${csEnd}</span><span>🕒</span></button></div>
              <div class="field"><label>Обед</label><button id="cs-lu" class="num-field" style="background:var(--surface);"><span>${csLunch}</span><span class="nf-unit">мин</span></button></div>
            </div>
            <div>
              <div class="row-between" style="margin-bottom:6px;"><span class="text-xs font-bold text-muted">Влияние на ЗП</span><button class="help-btn" data-help="custom_shift">?</button></div>
              <div class="segmented" style="background:var(--surface);">
                <button class="seg-btn ${csPayMode === 'prorate' ? 'active' : ''}" data-cspm="prorate">Пересчитать по часам</button>
                <button class="seg-btn ${csPayMode === 'full' ? 'active' : ''}" data-cspm="full">Без вычета</button>
              </div>
            </div>
            <div>
              <div class="text-xs font-bold text-muted" style="margin-bottom:6px;">Тип смены</div>
              <div class="segmented" style="background:var(--surface);">
                <button class="seg-btn ${csShiftPeriod === 'day' ? 'active' : ''}" data-cssp="day">☀️ Дневная</button>
                <button class="seg-btn ${csShiftPeriod === 'night' ? 'active' : ''}" data-cssp="night">🌙 Ночная</button>
              </div>
            </div>
            <div class="text-xs" style="padding:8px 10px;border-radius:12px;background:var(--surface);border:1px solid var(--border);line-height:1.45;">
              <div><strong>${minsToSpacedStr(csNetMins)}</strong> из ${minsToSpacedStr(planInfo.netMins)} • Пересчёт часов: <strong class="${csDiffPreTax < 0 ? 'text-amber' : 'text-emerald'}">${csDiffPreTax > 0 ? '+' : ''}${formatMoney(csDiffPreTax)}</strong> до НДФЛ</div>
              ${csNightRes.isNight ? `<div style="margin-top:3px;">🌙 Ночные${csNightRes.nightHours > 0 ? ` (${hoursToCleanStr(csNightRes.nightHours)})` : ''}: <strong class="text-emerald">+${formatMoney(csNightRes.payPreTax)}</strong> до НДФЛ${csNightRes.mode === 'fixed' ? ' (фикс)' : ''}</div>` : ''}
              ${csHolPay > 0 ? `<div style="margin-top:3px;">🎉 Праздник РФ (${holMode}): <strong class="text-emerald">+${formatMoney(csHolPay)}</strong> до НДФЛ</div>` : ''}
            </div>
            ${editingTplId ? `
              <div style="display:flex;gap:6px;">
                <button type="button" id="cs-update-tpl" class="btn btn-primary btn-sm" style="flex:1;padding:9px 10px;">Сохранить изменения шаблона</button>
                <button type="button" id="cs-del-tpl-inline" class="btn btn-danger btn-sm" style="padding:9px 12px;">✕</button>
              </div>
            ` : `
              <button type="button" id="cs-save-tpl" class="btn btn-ghost btn-sm" style="background:var(--surface);padding:9px 10px;">+ Сохранить как свой шаблон</button>
            `}
          </div>
        ` : ''}

        ${selStatus === 'comp' ? `
          <div class="stack" style="padding:11px;border-radius:16px;background:var(--surface-2);">
            <div class="text-xs font-bold text-emerald">По ТК РФ отгул не уменьшает оклад и синхронизируется с вкладкой «Учёт».</div>
            ${availBank.length > 0 ? `
              <div class="segmented" style="background:var(--surface);">
                <button class="seg-btn ${compMode === 'bank' ? 'active' : ''}" data-cmode="bank">Из копилки (${availBank.length})</button>
                <button class="seg-btn ${compMode === 'manual' ? 'active' : ''}" data-cmode="manual">Новый отгул</button>
              </div>
              ${compMode === 'bank' ? `<div class="stack" style="gap:5px;">${availBank.map(co => `<button data-coid="${escHtml(co.id)}" class="btn btn-sm ${selectedCompId === co.id ? 'btn-primary' : 'btn-ghost'}" style="justify-content:flex-start;background:${selectedCompId === co.id ? 'var(--primary)' : 'var(--surface)'};">${formatRuDate(co.earnedDate)} — ${escHtml(co.reason)}</button>`).join('')}</div>` : ''}
            ` : ''}
            <div class="field"><label>Заметка / причина отгула</label><input id="m-note" type="text" enterkeyhint="done" class="input" value="${escHtml(note)}" placeholder="Например: за дежурство" style="background:var(--surface);" /></div>
          </div>
        ` : ''}

        ${selStatus === 'trip' ? (() => {
          const tripOffDays = getTripRangeOffDays(d1Val || dateStr, d2Val || dateStr);
          const tWkMult = tripWeekendPay === '1x_comp' ? 1 : (tripWeekendPay === '2x' ? 2 : 0);
          const tWkPayPre = tWkMult > 0 ? (Number(tripWeekendHours) || stdH) * mCalc.hourlyRatePreTax * tWkMult : 0;
          const tWkPayNet = tWkPayPre * (1 - ndflRate);
          return `
            <div class="stack" style="padding:11px;border-radius:16px;background:var(--surface-2);">
              <div class="field"><label>Город / цель поездки</label><input id="m-tcity" type="text" enterkeyhint="done" class="input" value="${escHtml(tripCity)}" placeholder="Например, Казань" style="background:var(--surface);" /></div>
              <div class="field"><label>Суточные</label><button id="m-tallow-btn" class="num-field" style="background:var(--surface);"><span>${tripAllowance}</span><span class="nf-unit">₽/день</span></button></div>
              ${(isPeriod || d1Val !== d2Val || tripOffDays.length > 0) ? `
                <div class="stack" style="gap:7px;padding-top:4px;border-top:1px solid var(--border);">
                  <div class="row-between">
                    <span class="text-xs font-bold text-muted">${tripOffDays.length === 0 ? 'Выходные/праздники в поездке' : (tripOffDays.length === 1 && d1Val === d2Val ? 'Оплата выходного в командировке' : `Выходные в периоде (${tripOffDays.length} дн.)`)}</span>
                    <button class="help-btn" data-help="business_trip">?</button>
                  </div>
                  ${tripOffDays.length > 0
                    ? `<div class="text-xs text-muted">${tripOffDays.map(formatRuDate).join(', ')}</div>`
                    : `<div class="text-xs text-muted">Применится к выходным/праздникам, если они попадут в выбранный ниже период.</div>`}
                  <div class="trip-opt-list">
                    ${TRIP_WEEKEND_MODES.map(m => `
                      <button type="button" class="btn trip-opt-btn ${tripWeekendPay === m.id ? 'active' : ''}" data-mtwp="${m.id}">
                        <span>${m.label}</span>
                        <span>${tripWeekendPay === m.id ? '✓' : ''}</span>
                      </button>
                    `).join('')}
                  </div>
                  ${(tripWeekendPay === '2x' || tripWeekendPay === '1x_comp') ? `
                    <div class="field">
                      <label>Часов работы / дороги</label>
                      <button id="m-twhrs-btn" class="num-field" style="background:var(--surface);"><span>${tripWeekendHours}</span><span class="nf-unit">ч</span></button>
                    </div>
                    <div class="text-xs" style="padding:7px 9px;border-radius:11px;background:var(--surface);border:1px solid var(--border);">
                      За 1 выходной: <strong class="text-emerald">+${formatMoney(tWkPayNet)} на руки</strong>${tripWeekendPay === '1x_comp' ? ' • <strong class="text-primary">+ отгул в копилку</strong>' : ''}
                    </div>
                  ` : ''}
                </div>
              ` : ''}
            </div>
          `;
        })() : ''}

        ${selStatus === 'vacation' ? (() => {
          const vacStartRef = (d1Val && d2Val && d2Val < d1Val) ? d2Val : (d1Val || dateStr);
          const autoVacP = getAutoVacationPayoutDate(vacStartRef);
          const shownVacDate = vacPayoutDateVal || autoVacP.actualStr;
          return `
            <div class="stack" style="padding:11px;border-radius:16px;background:var(--surface-2);gap:6px;">
              <div class="field">
                <label>Дата выплаты отпускных</label>
                <button type="button" id="m-vacpay-btn" class="picker-btn" style="background:var(--surface);"><span>${formatRuDateFull(shownVacDate)}</span><span>📅</span></button>
              </div>
              <div class="text-xs text-muted">${vacPayoutDateVal ? 'Указана вручную' : (autoVacP.shifted ? `Авто за 3 дня до начала (перенос с ${formatRuDate(autoVacP.originalStr)})` : 'Авто за 3 календарных дня до начала отпуска')} • сумму можно скорректировать во вкладке «Деньги».</div>
            </div>
          `;
        })() : ''}

        ${selStatus === 'weekend_work' ? `
          <div class="stack" style="padding:11px;border-radius:16px;background:var(--surface-2);">
            <div class="field"><label>Часов отработано</label><button id="m-whrs-btn" class="num-field" style="background:var(--surface);"><span>${weekendHours}</span><span class="nf-unit">ч</span></button></div>
            <div class="segmented" style="background:var(--surface);">
              <button class="seg-btn ${weekendPayMode === '2x' ? 'active' : ''}" data-wmode="2x">2× оплата</button>
              <button class="seg-btn ${weekendPayMode === '1x_comp' ? 'active' : ''}" data-wmode="1x_comp">1× + отгул</button>
            </div>
          </div>
        ` : ''}

        ${selStatus !== 'comp' ? `
          <div class="stack" style="padding:11px;border-radius:16px;background:var(--surface-2);gap:8px;">
            <div class="row-between"><span class="text-xs font-bold text-muted">Переработка и заметка</span><button class="help-btn" data-help="overtime">?</button></div>
            <div class="grid-2">
              <div class="field"><label>Переработка</label><button id="m-ot-btn" class="num-field" style="background:var(--surface);"><span>${overtimeHours}</span><span class="nf-unit">ч</span></button></div>
              <div class="field"><label>Заметка</label><input id="m-note" type="text" enterkeyhint="done" class="input" value="${escHtml(note)}" placeholder="Комментарий" style="background:var(--surface);" /></div>
            </div>
            ${overtimeHours > 0 ? `
              <div style="display:flex;flex-wrap:wrap;gap:5px;">${OVERTIME_RULES.map(r => `<button data-otr="${r.id}" class="btn btn-sm ${overtimeRule === r.id ? 'btn-primary' : 'btn-ghost'}" style="background:${overtimeRule === r.id ? 'var(--primary)' : 'var(--surface)'};">${r.label}</button>`).join('')}</div>
              <div style="padding:8px 10px;border-radius:12px;background:var(--surface);border:1px solid var(--border);font-size:11px;">
                <div class="text-muted">Ставка: <strong>${formatMoney(mCalc.hourlyRatePreTax)}/ч</strong> • ${otCalc.formula}</div>
                <div class="font-extrabold text-emerald" style="margin-top:2px;">Доплата: +${formatMoney(otCalc.net)} на руки</div>
              </div>
            ` : ''}
          </div>
        ` : ''}

        <!-- Даты всегда ВНИЗУ формы -->
        ${(isPeriod || ['trip','vacation','sick','unpaid'].includes(selStatus)) ? `
          <div class="grid-2">
            <div class="field"><label>С даты</label><button id="m-d1-btn" class="picker-btn"><span>${formatRuDate(d1Val)}</span><span>📅</span></button></div>
            <div class="field"><label>По дату</label><button id="m-d2-btn" class="picker-btn"><span>${formatRuDate(d2Val)}</span><span>📅</span></button></div>
          </div>
        ` : ''}
      </div>
    `;

    const foot = `
      <div style="display:flex;gap:8px;">
        <button id="m-save" class="btn btn-primary btn-confirm" style="flex:1;">Сохранить</button>
        ${(!isPeriod && state.overrides[dateStr]) ? `<button id="m-clear" class="btn btn-danger btn-confirm">Сброс</button>` : ''}
      </div>
    `;

    showModal(head, body, foot, () => {
      document.getElementById('m-close').onclick = closeModal;
      document.querySelectorAll('#modal-sheet [data-help]').forEach(b => { b.onclick = () => openHelp(b.dataset.help); });

      const syncInputs = () => {
        if (document.getElementById('m-tcity')) tripCity = document.getElementById('m-tcity').value;
        if (document.getElementById('m-note')) note = document.getElementById('m-note').value;
        if (document.getElementById('cs-name')) csName = document.getElementById('cs-name').value;
      };

      document.querySelectorAll('[data-ms]').forEach(b => {
        b.onclick = () => {
          syncInputs();
          const target = b.dataset.ms;
          if (target === 'trip' && !isPro()) { requirePro('Командировки и суточные', () => { selStatus = target; draw(); }); return; }
          selStatus = target; draw();
        };
      });

      document.querySelectorAll('[data-tpl]').forEach(b => {
        b.onclick = () => {
          const t = state.shiftTemplates.find(x => x.id === b.dataset.tpl);
          if (t) { editingTplId = null; csName = t.name; csStart = t.start; csEnd = t.end; csLunch = Number(t.lunch) || 0; csPayMode = t.payMode || 'prorate'; csShiftPeriod = t.shiftPeriod || 'day'; csColor = t.color; csEmoji = t.emoji; draw(); }
        };
      });
      document.querySelectorAll('[data-edit-tpl-inline]').forEach(b => {
        b.onclick = () => {
          const t = state.shiftTemplates.find(x => x.id === b.dataset.editTplInline);
          if (t) { editingTplId = t.id; csName = t.name; csStart = t.start; csEnd = t.end; csLunch = Number(t.lunch) || 0; csPayMode = t.payMode || 'prorate'; csShiftPeriod = t.shiftPeriod || 'day'; csColor = t.color; csEmoji = t.emoji; draw(); }
        };
      });
      document.querySelectorAll('[data-cs-emo]').forEach(b => {
        b.onclick = () => { syncInputs(); csEmoji = b.dataset.csEmo; draw(); };
      });
      const csCancelEdit = document.getElementById('cs-cancel-edit-tpl');
      if (csCancelEdit) csCancelEdit.onclick = () => { editingTplId = null; draw(); };
      const csUpdateTpl = document.getElementById('cs-update-tpl');
      if (csUpdateTpl) csUpdateTpl.onclick = () => {
        syncInputs();
        const t = state.shiftTemplates.find(x => x.id === editingTplId);
        if (t) {
          t.name = csName.trim() || 'Своя смена';
          t.start = csStart; t.end = csEnd; t.lunch = csLunch;
          t.payMode = csPayMode; t.shiftPeriod = csShiftPeriod; t.color = csColor; t.emoji = csEmoji;
          editingTplId = null;
          saveState(); draw(); showToast('Шаблон обновлён');
        }
      };
      const csDelTplInline = document.getElementById('cs-del-tpl-inline');
      if (csDelTplInline) csDelTplInline.onclick = () => {
        state.shiftTemplates = state.shiftTemplates.filter(x => x.id !== editingTplId);
        editingTplId = null;
        saveState(); draw(); showToast('Шаблон удалён');
      };

      const csSt = document.getElementById('cs-st'), csEn = document.getElementById('cs-en'), csLu = document.getElementById('cs-lu'), csSaveTpl = document.getElementById('cs-save-tpl');
      if (csSt) csSt.onclick = () => { syncInputs(); openTimePicker(csStart, 'Начало смены', v => { csStart = v; const nH = getNightHoursInShift(csStart, csEnd, csLunch); if (nH >= 2) csShiftPeriod = 'night'; else if (nH === 0) csShiftPeriod = 'day'; draw(); }); };
      if (csEn) csEn.onclick = () => { syncInputs(); openTimePicker(csEnd, 'Конец смены', v => { csEnd = v; const nH = getNightHoursInShift(csStart, csEnd, csLunch); if (nH >= 2) csShiftPeriod = 'night'; else if (nH === 0) csShiftPeriod = 'day'; draw(); }); };
      if (csLu) csLu.onclick = () => { syncInputs(); openNumPad({ title: 'Обед', unit: 'мин', value: csLunch, max: 240, onConfirm: v => { csLunch = v; draw(); } }); };
      if (csSaveTpl) csSaveTpl.onclick = () => {
        syncInputs();
        state.shiftTemplates.push({ id: 'tpl_' + Date.now(), name: csName.trim() || 'Своя смена', start: csStart, end: csEnd, lunch: csLunch, color: csColor, emoji: csEmoji, payMode: csPayMode, shiftPeriod: csShiftPeriod });
        saveState(); draw(); showToast('Шаблон смены сохранён');
      };
      document.querySelectorAll('[data-cspm]').forEach(b => { b.onclick = () => { syncInputs(); csPayMode = b.dataset.cspm; draw(); }; });
      document.querySelectorAll('[data-cssp]').forEach(b => { b.onclick = () => { syncInputs(); csShiftPeriod = b.dataset.cssp; draw(); }; });

      const tAllowBtn = document.getElementById('m-tallow-btn');
      if (tAllowBtn) tAllowBtn.onclick = () => { syncInputs(); openNumPad({ title: 'Суточные', unit: '₽/день', value: tripAllowance, onConfirm: v => { tripAllowance = v; draw(); } }); };
      const tWhBtn = document.getElementById('m-twhrs-btn');
      if (tWhBtn) tWhBtn.onclick = () => { syncInputs(); openNumPad({ title: 'Часов работы / дороги', unit: 'ч', value: tripWeekendHours, allowDecimal: true, min: 0.5, max: 24, onConfirm: v => { tripWeekendHours = v > 0 ? v : stdH; draw(); } }); };
      document.querySelectorAll('[data-mtwp]').forEach(b => { b.onclick = () => { syncInputs(); tripWeekendPay = b.dataset.mtwp; draw(); }; });
      const wHrsBtn = document.getElementById('m-whrs-btn');
      if (wHrsBtn) wHrsBtn.onclick = () => { syncInputs(); openNumPad({ title: 'Часов отработано', unit: 'ч', value: weekendHours, allowDecimal: true, max: 24, onConfirm: v => { weekendHours = v; draw(); } }); };
      const otBtn = document.getElementById('m-ot-btn');
      if (otBtn) otBtn.onclick = () => { syncInputs(); openNumPad({ title: 'Часы переработки', unit: 'ч', value: overtimeHours, allowDecimal: true, max: 16, onConfirm: v => { overtimeHours = v; draw(); } }); };

      document.querySelectorAll('[data-cmode]').forEach(b => { b.onclick = () => { syncInputs(); compMode = b.dataset.cmode; draw(); }; });
      document.querySelectorAll('[data-coid]').forEach(b => { b.onclick = () => { syncInputs(); selectedCompId = b.dataset.coid; draw(); }; });
      document.querySelectorAll('[data-wmode]').forEach(b => { b.onclick = () => { syncInputs(); weekendPayMode = b.dataset.wmode; draw(); }; });
      document.querySelectorAll('[data-otr]').forEach(b => { b.onclick = () => { syncInputs(); overtimeRule = b.dataset.otr; draw(); }; });

      const vacPayBtn = document.getElementById('m-vacpay-btn');
      if (vacPayBtn) vacPayBtn.onclick = () => {
        syncInputs();
        const vacStartRef = (d1Val && d2Val && d2Val < d1Val) ? d2Val : (d1Val || dateStr);
        const autoVacP = getAutoVacationPayoutDate(vacStartRef);
        openDatePicker(vacPayoutDateVal || autoVacP.actualStr, 'Дата выплаты отпускных', v => {
          vacPayoutDateVal = (v === autoVacP.actualStr) ? '' : v;
          draw();
        });
      };

      const bD1 = document.getElementById('m-d1-btn'), bD2 = document.getElementById('m-d2-btn');
      const openPeriodRange = () => {
        syncInputs();
        openDateRangePicker(d1Val, d2Val, 'Период', (s, e) => { d1Val = s; d2Val = e; draw(); });
      };
      if (bD1) bD1.onclick = openPeriodRange;
      if (bD2) bD2.onclick = openPeriodRange;

      const clr = document.getElementById('m-clear');
      if (clr) clr.onclick = () => {
        releaseCompOffFromDate(dateStr); syncCompOffForWeekendWork(dateStr, false); syncCompOffForTripWeekend(dateStr, false); syncCompOffForOvertime(dateStr, false);
        delete state.overrides[dateStr]; saveState(); closeModal(); render(); showToast('День сброшен к графику');
      };

      document.getElementById('m-save').onclick = () => {
        syncInputs();
        const d1 = parseDateStr(d1Val || dateStr), d2 = parseDateStr(d2Val || dateStr);
        const from = d1 <= d2 ? d1 : d2, to = d1 <= d2 ? d2 : d1;
        const ot = Number(overtimeHours) || 0, nText = (note || '').trim();

        let cur = new Date(from), cnt = 0;
        while (cur <= to && cnt < 62) {
          const ds = toDateStr(cur.getFullYear(), cur.getMonth(), cur.getDate());
          const prevOv = state.overrides[ds] || {};
          const isOffDay = !isScheduledWorkDay(ds);
          if (prevOv.status === 'comp' && selStatus !== 'comp') releaseCompOffFromDate(ds);
          if (prevOv.status === 'weekend_work' && prevOv.weekendPayMode === '1x_comp' && !(selStatus === 'weekend_work' && weekendPayMode === '1x_comp')) syncCompOffForWeekendWork(ds, false);
          if (prevOv.status === 'trip' && prevOv.tripWeekendPay === '1x_comp' && !(selStatus === 'trip' && isOffDay && tripWeekendPay === '1x_comp')) syncCompOffForTripWeekend(ds, false);

          syncCompOffForOvertime(ds, selStatus !== 'comp' && ot > 0 && overtimeRule === 'comp', ot, nText);
          if (selStatus === 'default' && ot === 0 && !nText) {
            delete state.overrides[ds];
          } else {
            const entry = { status: selStatus === 'default' ? undefined : selStatus, overtimeHours: ot, overtimeRule, note: nText };
            if (selStatus === 'custom_shift') {
              entry.customName = csName.trim() || 'Полдня'; entry.customStart = csStart; entry.customEnd = csEnd;
              entry.customLunch = csLunch; entry.customPayMode = csPayMode; entry.shiftPeriod = csShiftPeriod; entry.customColor = csColor; entry.customEmoji = csEmoji;
            }
            if (selStatus === 'trip') {
              entry.tripCity = tripCity.trim() || 'Командировка';
              entry.tripAllowance = Number(tripAllowance) || 0;
              if (isOffDay) {
                entry.tripWeekendPay = tripWeekendPay;
                if (tripWeekendPay === '2x' || tripWeekendPay === '1x_comp') {
                  entry.tripWeekendHours = Number(tripWeekendHours) > 0 ? Number(tripWeekendHours) : stdH;
                }
                syncCompOffForTripWeekend(ds, tripWeekendPay === '1x_comp', entry.tripCity, nText);
              }
            }
            if (selStatus === 'weekend_work') {
              entry.weekendHours = Number(weekendHours) || 8; entry.weekendPayMode = weekendPayMode;
              if (weekendPayMode === '1x_comp') syncCompOffForWeekendWork(ds, true, nText);
            }
            if (selStatus === 'comp') assignCompOffToDate(ds, compMode === 'bank' ? selectedCompId : null, nText, compMode === 'manual');
            state.overrides[ds] = entry;
          }
          cur.setDate(cur.getDate() + 1); cnt++;
        }
        if (selStatus === 'vacation' && vacPayoutDateVal) {
          const vacKey = `${from.getFullYear()}-${pad2(from.getMonth() + 1)}`;
          if (!isPlainObject(state.vacationOverrides)) state.vacationOverrides = {};
          state.vacationOverrides[vacKey] = { ...(state.vacationOverrides[vacKey] || {}), date: vacPayoutDateVal };
        }
        saveState(); closeModal(); render(); showToast(cnt > 1 ? `Сохранено дней: ${cnt}` : 'Сохранено');
      };
    }, { sheetClass: 'day-sheet' });
  };
  draw();
}

function openAddCompOffModal(editItem = null) {
  let earnedDate = editItem ? editItem.earnedDate : toDateStr(state.viewYear, state.viewMonth, 1);
  let reason = editItem ? editItem.reason : '';
  const getExp = ds => { const dt = parseDateStr(ds); return `${dt.getDate()} ${MONTH_GEN[dt.getMonth()]} ${dt.getFullYear() + 1}`; };

  const draw = () => {
    showModal(
      `<div class="row-between"><h3 style="margin:0;font-size:17px;font-weight:800;">💤 ${editItem ? 'Изменить отгул' : 'Добавить отгул'}</h3><button class="btn btn-ghost btn-sm" id="m-close">✕</button></div>`,
      `<div class="stack">
         <div class="field"><label>Заметка / повод</label><input id="co-reason" type="text" enterkeyhint="done" class="input" value="${escHtml(reason)}" placeholder="Например: дежурство в субботу" /></div>
         <div class="list-item" style="padding:9px 12px;"><span class="text-xs text-muted">Использовать до (+1 год по ТК РФ)</span><span class="text-xs font-extrabold text-primary">${getExp(earnedDate)}</span></div>
         <div class="field"><label>Дата, когда заработан отгул</label><button id="co-date-btn" class="picker-btn"><span>${formatRuDateFull(earnedDate)}</span><span>📅</span></button></div>
       </div>`,
      `<button id="co-save" class="btn btn-primary btn-full">${editItem ? 'Сохранить' : 'Добавить в копилку'}</button>`,
      () => {
        document.getElementById('m-close').onclick = closeModal;
        document.getElementById('co-date-btn').onclick = () => { reason = document.getElementById('co-reason').value; openDatePicker(earnedDate, 'Дата заработанного отгула', v => { earnedDate = v; draw(); }); };
        document.getElementById('co-save').onclick = () => {
          const r = (document.getElementById('co-reason').value || '').trim() || 'Заработанный отгул';
          if (editItem) { editItem.earnedDate = earnedDate; editItem.reason = r; }
          else state.compOffs.push({ id: 'co_' + Date.now(), earnedDate, reason: r, source: 'manual', usedDate: null });
          saveState(); closeModal(); render(); showToast(editItem ? 'Отгул обновлён' : 'Отгул добавлен');
        };
      }
    );
  };
  draw();
}

// =========================================================================
// 14. ВКЛАДКА 4: НАСТРОЙКИ (ТЕМА, ГИБКИЙ АВАНС, ШАБЛОНЫ СМЕН, NUMPAD)
// =========================================================================
function renderSettingsTab() {
  const s = state.settings;
  const weekTotalMins = getAverageWeeklyMins(s);

  return `
    <!-- Тема -->
    <div class="card stack">
      <div class="card-title" style="margin-bottom:0;">Тема оформления</div>
      <div class="segmented">
        <button class="seg-btn ${state.theme === 'light' ? 'active' : ''}" data-set-theme="light">☀️ Светлая</button>
        <button class="seg-btn ${state.theme === 'dark' ? 'active' : ''}" data-set-theme="dark">🌙 Тёмная</button>
      </div>
    </div>

    <!-- График и время смены -->
    <div class="card stack">
      <div class="card-title" style="margin-bottom:0;">График и время смены</div>
      <div class="grid-5">${['5/2','2/2','1/3','3/3','custom'].map(t => `<button data-sch="${t}" class="btn btn-sm ${s.scheduleType === t ? 'btn-primary' : 'btn-ghost'}">${t === 'custom' ? 'Свой' : t}</button>`).join('')}</div>

      ${s.scheduleType !== '5/2' ? `
        <div class="grid-2">
          ${s.scheduleType === 'custom' ? `
            <div class="field"><label>Рабочих дней</label><button id="s-cw-btn" class="num-field"><span>${s.customWorkDays}</span><span class="nf-unit">дн.</span></button></div>
            <div class="field"><label>Выходных дней</label><button id="s-co-btn" class="num-field"><span>${s.customOffDays}</span><span class="nf-unit">дн.</span></button></div>
          ` : ''}
          <div class="field" style="grid-column:span 2;"><label>Дата 1-й смены цикла</label><button id="btn-cstart" class="picker-btn"><span>${formatRuDateFull(s.cycleStartDate)}</span><span>📅</span></button></div>
        </div>
      ` : ''}

      <div class="grid-3">
        <div class="field"><label>Начало</label><button id="btn-wstart" class="picker-btn"><span>${s.workStart}</span><span>🕒</span></button></div>
        <div class="field"><label>Конец</label><button id="btn-wend" class="picker-btn"><span>${s.workEnd}</span><span>🕒</span></button></div>
        <div class="field"><label>Обед</label><button id="s-lunch-btn" class="num-field"><span>${s.lunchMinutes}</span><span class="nf-unit">мин</span></button></div>
      </div>

      <div>
        <div class="text-xs font-bold text-muted" style="margin-bottom:6px;">Особые дни недели (нажми на день)</div>
        <div class="grid-7">
          ${WEEKDAYS_MON.map((w, idx) => {
            const dow = JS_DOW_FROM_MON_IDX[idx];
            const hasOv = !!(s.weekdayOverrides && s.weekdayOverrides[dow]);
            return `<button data-wd-ov="${dow}" class="btn btn-sm ${hasOv ? 'btn-primary' : 'btn-ghost'}" style="padding:8px 0;">${w}</button>`;
          }).join('')}
        </div>
      </div>

      <div class="list-item" style="background:var(--emerald-soft);color:var(--emerald);padding:9px 12px;">
        <span class="text-xs font-bold">По твоему графику выходит:</span>
        <span class="text-sm font-extrabold">${minsToSpacedStr(weekTotalMins)} / нед</span>
      </div>

      <div>
        <div class="text-xs font-bold text-muted" style="margin-bottom:6px;">Норма недели по ТК РФ</div>
        <div class="grid-3">${[40, 36, 24].map(n => `<button data-wnorm="${n}" class="btn btn-sm ${Number(s.weeklyNorm) === n ? 'btn-primary' : 'btn-ghost'}">${n} ч</button>`).join('')}</div>
      </div>
    </div>

    <!-- Варианты смен (Полдня и свои) -->
    <div class="card stack">
      <div class="card-title" style="margin-bottom:0;">
        <span>Варианты неполных смен</span>
        <button id="btn-add-tpl" class="btn btn-soft btn-sm">+ Добавить</button>
      </div>
      ${state.shiftTemplates.length ? state.shiftTemplates.map(t => `
        <div class="list-item" style="padding:9px 12px;">
          <div style="min-width:0;flex:1;">
            <div class="text-sm font-bold">${escHtml(t.emoji)} ${escHtml(t.name)}</div>
            <div class="text-xs text-muted">${getTemplateMetaText(t)}</div>
          </div>
          <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
            <button data-edit-tpl="${escHtml(t.id)}" class="btn btn-soft btn-sm" title="Редактировать">✎</button>
            <button data-del-tpl="${escHtml(t.id)}" class="btn btn-danger btn-sm" title="Удалить">✕</button>
          </div>
        </div>
      `).join('') : `<div class="text-xs text-muted" style="text-align:center;">Шаблонов пока нет. Нажми «+ Добавить».</div>`}
    </div>

    <!-- Оплата и гибкая схема выплат -->
    <div class="card stack">
      <div class="card-title" style="margin-bottom:0;"><span class="title-left">Оплата и выплаты <button class="help-btn" data-help="payout_scheme">?</button></span></div>
      <div class="grid-3">${[['salary','Оклад'],['hourly','Почасовая'],['shift','За смену']].map(([v,l]) => `<button data-pay="${v}" class="btn btn-sm ${s.payType === v ? 'btn-primary' : 'btn-ghost'}">${l}</button>`).join('')}</div>

      <div class="segmented">
        <button class="seg-btn ${s.inputMode === 'pretax' ? 'active' : ''}" data-inmode="pretax">До НДФЛ</button>
        <button class="seg-btn ${s.inputMode === 'net' ? 'active' : ''}" data-inmode="net">На руки</button>
      </div>

      <div class="${s.inputMode === 'pretax' ? 'grid-2' : ''}">
        <div class="field"><label>Сумма</label><button id="s-rate-btn" class="num-field"><span>${Number(s.baseRate).toLocaleString('ru-RU')}</span><span class="nf-unit">₽</span></button></div>
        ${s.inputMode === 'pretax' ? `<div class="field"><label>НДФЛ</label><button id="s-ndfl-btn" class="num-field"><span>${getNdflPercent(s.ndflRate)}</span><span class="nf-unit">%</span></button></div>` : ''}
      </div>

      <div class="switch-row" id="sw-prog-ndfl">
        <span class="switch-label-wrap text-sm font-bold"><span>Прогрессивный НДФЛ РФ (от 2,4 млн ₽)</span><button class="help-btn" data-help="progressive_ndfl">?</button></span>
        <div class="switch ${s.progressiveNdflEnabled ? 'on' : ''}"></div>
      </div>
      ${s.progressiveNdflEnabled ? (() => {
        const ytdPrev = getYtdTaxableBeforeMonth(state.viewYear, state.viewMonth);
        const curTierPct = Math.round(getMarginalNdflRate(ytdPrev) * 100);
        const smVal = s.progressiveNdflStartMonth;
        const smLabel = smVal < 0 ? 'Только ручная сумма' : MONTH_NAMES[smVal];
        return `
          <div class="stack" style="padding:10px;border-radius:14px;background:var(--surface-2);gap:8px;">
            <div class="field">
              <label>Накопленный доход до старта учёта / выбранного месяца</label>
              <button id="s-prog-prior-btn" class="num-field" style="background:var(--surface);"><span>${Number(s.progressiveNdflPriorIncome).toLocaleString('ru-RU')}</span><span class="nf-unit">₽</span></button>
            </div>
            <div class="field">
              <label>Считать месяцы приложения с</label>
              <button id="s-prog-start-btn" class="picker-btn" style="background:var(--surface);"><span>${smLabel}</span><span>📅</span></button>
            </div>
            <div class="text-xs text-muted" style="line-height:1.45;">
              Шкала: 13% до 2,4 млн • 15% (2,4–5) • 18% (5–20) • 20% (20–50) • 22% свыше 50 млн.<br/>
              До ${MONTH_GEN[state.viewMonth]} ${state.viewYear}: <strong>${formatMoney(ytdPrev)}</strong> • ступень: <strong>${curTierPct}%</strong>.
            </div>
          </div>
        `;
      })() : ''}

      <div>
        <div class="text-xs font-bold text-muted" style="margin-bottom:6px;">Схема выплат аванса</div>
        <div class="segmented segmented-3">
          <button class="seg-btn ${s.advanceMode === 'days' ? 'active' : ''}" data-advmode="days">По дням</button>
          <button class="seg-btn ${s.advanceMode === 'percent' ? 'active' : ''}" data-advmode="percent">Процент</button>
          <button class="seg-btn ${s.advanceMode === 'fixed' ? 'active' : ''}" data-advmode="fixed">Фиксированная</button>
        </div>
      </div>

      ${s.advanceMode === 'percent' ? `
        <div class="stack" style="padding:10px;border-radius:14px;background:var(--surface-2);gap:8px;">
          <div class="grid-3">
            <button data-advpct="40" class="btn btn-sm ${s.advancePercent === 40 ? 'btn-primary' : 'btn-ghost'}" style="background:${s.advancePercent === 40 ? 'var(--primary)' : 'var(--surface)'};">40%</button>
            <button data-advpct="50" class="btn btn-sm ${s.advancePercent === 50 ? 'btn-primary' : 'btn-ghost'}" style="background:${s.advancePercent === 50 ? 'var(--primary)' : 'var(--surface)'};">50%</button>
            <button id="s-advpct-btn" class="num-field" style="background:var(--surface);padding:6px 10px;"><span>${s.advancePercent}</span><span class="nf-unit">%</span></button>
          </div>
          <div class="text-xs text-muted">Аванс <strong>${s.advancePercent}%</strong> / Зарплата <strong>${100 - s.advancePercent}%</strong></div>
        </div>
      ` : ''}

      ${s.advanceMode === 'fixed' ? `
        <div class="field"><label>Фиксированный аванс (остаток в ЗП)</label><button id="s-advfix-btn" class="num-field"><span>${Number(s.advanceFixedAmount).toLocaleString('ru-RU')}</span><span class="nf-unit">₽</span></button></div>
      ` : ''}

      <div class="grid-2">
        <div class="field"><label>Число аванса</label><button id="s-aday-btn" class="num-field"><span>${s.advanceDay}</span><span class="nf-unit">число</span></button></div>
        <div class="field"><label>Число ЗП</label><button id="s-sday-btn" class="num-field"><span>${s.salaryDay}</span><span class="nf-unit">число</span></button></div>
      </div>

      <div class="switch-row" id="sw-autoshift"><span class="text-sm font-bold">Автоперенос выплат с выходных</span><div class="switch ${s.autoShiftPayouts ? 'on' : ''}"></div></div>
      <div class="field"><label>Суточные в командировке</label><button id="s-tripallow-btn" class="num-field"><span>${s.tripDailyAllowance}</span><span class="nf-unit">₽/день</span></button></div>

      <div style="padding-top:6px;border-top:1px solid var(--border);" class="stack">
        <div class="text-xs font-bold text-muted">🌙 Ночные смены и часы (22:00–06:00)</div>
        <div class="segmented">
          <button class="seg-btn ${s.nightPayMode === 'hourly' ? 'active' : ''}" data-npm="hourly">Почасовой</button>
          <button class="seg-btn ${s.nightPayMode === 'fixed' ? 'active' : ''}" data-npm="fixed">Фикс за смену</button>
        </div>
        ${s.nightPayMode === 'hourly' ? `
          <div class="segmented">
            <button class="seg-btn ${s.nightHourlyType === 'percent' ? 'active' : ''}" data-nht="percent">Надбавка %</button>
            <button class="seg-btn ${s.nightHourlyType === 'rate' ? 'active' : ''}" data-nht="rate">Ставка ₽/ч</button>
          </div>
          ${s.nightHourlyType === 'percent'
            ? `<div class="field"><label>Надбавка за ночной час (ТК РФ от 20%)</label><button id="s-nightpct-btn" class="num-field"><span>${s.nightHourlyPercent}</span><span class="nf-unit">%</span></button></div>`
            : `<div class="field"><label>Доплата за 1 ночной час</label><button id="s-nightrate-btn" class="num-field"><span>${Number(s.nightHourlyRate).toLocaleString('ru-RU')}</span><span class="nf-unit">₽/ч</span></button></div>`}
        ` : `
          <div class="field"><label>Фиксированная доплата за ночную смену</label><button id="s-nightfix-btn" class="num-field"><span>${Number(s.nightFixedAmount).toLocaleString('ru-RU')}</span><span class="nf-unit">₽</span></button></div>
        `}
      </div>

      <div style="padding-top:6px;border-top:1px solid var(--border);" class="stack">
        <div class="text-xs font-bold text-muted">🎉 Работа в праздники РФ (по календарю)</div>
        <div class="grid-4">
          ${[['1x','1×'],['1.5x','1.5×'],['2x','2× ТК'],['1x_comp','1×+отг']].map(([v,l]) => `<button data-holpay="${v}" class="btn btn-sm ${s.holidayPayMode === v ? 'btn-primary' : 'btn-ghost'}">${l}</button>`).join('')}
        </div>
      </div>
    </div>

    <!-- Профиль студента (стипендия) -->
    <div class="card stack">
      <div class="card-title" style="margin-bottom:0;">Профиль студента</div>
      <div class="switch-row" id="sw-scholarship">
        <span class="text-sm font-bold">🎓 Я получаю стипендию</span>
        <div class="switch ${s.scholarshipEnabled ? 'on' : ''}"></div>
      </div>
      ${s.scholarshipEnabled ? `
        <div class="grid-2">
          <div class="field"><label>Базовая стипендия</label><button id="s-schol-amt-btn" class="num-field"><span>${Number(s.scholarshipAmount).toLocaleString('ru-RU')}</span><span class="nf-unit">₽</span></button></div>
          <div class="field"><label>День выплаты</label><button id="s-schol-day-btn" class="num-field"><span>${s.scholarshipDay}</span><span class="nf-unit">число</span></button></div>
        </div>
        <div class="switch-row" id="sw-schol-shift">
          <span class="text-sm font-bold">Переносить с выходных на рабочий день</span>
          <div class="switch ${s.scholarshipAutoShift ? 'on' : ''}"></div>
        </div>
        <div class="switch-row" id="sw-schol-sum">
          <span class="text-sm font-bold">Суммировать стипендию с зарплатой во вкладке «Деньги»</span>
          <div class="switch ${s.scholarshipIncludeInMoney ? 'on' : ''}"></div>
        </div>
        <div class="text-xs text-muted">Не облагается НДФЛ и не влияет на расчёт зарплаты. Сумму за конкретный месяц можно изменить на вкладке «Деньги».</div>
      ` : ''}
    </div>

    <!-- Тариф Free / PRO -->
    <div class="card stack">
      <div class="row-between">
        <div><div class="card-title" style="margin-bottom:2px;">Тариф и доступ</div><div class="text-xs text-muted">Статус: <strong>${isPro() ? 'PRO' : 'Free'}</strong></div></div>
        <button type="button" class="tier-pill ${isPro() ? 'pro' : 'free'}" ${!isPro() ? 'data-open-pro=""' : ''}>${isPro() ? 'PRO' : 'FREE'}</button>
      </div>
      <div style="display:flex;gap:6px;">
        <input id="set-pro-key" type="text" enterkeyhint="done" class="input" placeholder="Введите ключ активации" autocomplete="off" />
        <button id="btn-activate-key" class="btn btn-primary" style="flex-shrink:0;">Активировать</button>
      </div>
    </div>

    ${(!isTelegramMiniApp() && !isStandalonePwa()) ? `
    <!-- Установка PWA -->
    <div class="card stack">
      <div class="card-title" style="margin-bottom:0;">Приложение на телефон</div>
      ${deferredInstallPrompt ? `
        <button id="btn-pwa-install" class="btn btn-soft btn-full">📲 Установить на экран телефона</button>
      ` : (isIosDevice() ? `
        <div class="text-xs text-muted" style="line-height:1.5;">Чтобы установить «Батрачьку😇» как приложение: нажми <strong>«Поделиться»</strong> внизу Safari → <strong>«На экран „Домой“»</strong>.</div>
      ` : `
        <div class="text-xs text-muted" style="line-height:1.5;">Чтобы установить «Батрачьку😇» на экран телефона, открой меню браузера и выбери <strong>«Установить приложение»</strong> или <strong>«Добавить на главный экран»</strong>.</div>
      `)}
    </div>
    ` : ''}

    <!-- Календарь РФ и Бэкап -->
    <div class="card stack">
      <div class="card-title" style="margin-bottom:0;"><span class="title-left">Календарь РФ и бэкап <button class="help-btn" data-help="prod_calendar">?</button></span></div>
      <div class="grid-2">
        <button id="btn-export" class="btn btn-ghost">Скачать JSON</button>
        <button id="btn-import-trigger" class="btn btn-ghost">Загрузить JSON</button>
        <input id="input-import" type="file" accept=".json" class="hidden" />
      </div>
      <button id="btn-reset" class="btn btn-danger btn-full">Сбросить все данные</button>
    </div>

    <div class="text-xs" style="text-align:center;padding:4px 0 8px;color:var(--text-soft);font-weight:600;letter-spacing:0.02em;user-select:none;">Батрачька😇 • v${APP_VERSION}</div>
  `;
}

function openWeekdayOverrideModal(dow) {
  const dayName = ['Воскресенье','Понедельник','Вторник','Среда','Четверг','Пятница','Суббота'][dow];
  const existing = state.settings.weekdayOverrides?.[dow];
  let enabled = !!existing;
  let start = existing ? existing.start : state.settings.workStart;
  let end = existing ? existing.end : state.settings.workEnd;
  let lunch = existing ? existing.lunch : state.settings.lunchMinutes;

  const draw = () => {
    const net = Math.max(60, getShiftSpanMins(start, end) - (Number(lunch) || 0));
    showModal(
      `<div class="row-between"><h3 style="margin:0;font-size:17px;font-weight:800;">🕒 ${dayName}</h3><button class="btn btn-ghost btn-sm" id="m-close">✕</button></div>`,
      `<div class="stack">
         <div class="switch-row" id="wd-en"><span class="text-sm font-bold">Особое время для этого дня</span><div class="switch ${enabled ? 'on' : ''}"></div></div>
         ${enabled ? `
           <div class="grid-3">
             <div class="field"><label>Начало</label><button id="wd-st" class="picker-btn"><span>${start}</span><span>🕒</span></button></div>
             <div class="field"><label>Конец</label><button id="wd-en-t" class="picker-btn"><span>${end}</span><span>🕒</span></button></div>
             <div class="field"><label>Обед</label><button id="wd-lu" class="num-field"><span>${lunch}</span><span class="nf-unit">мин</span></button></div>
           </div>
           <div class="text-xs text-muted">Чистая смена: <strong class="text-primary">${minsToCleanStr(net)}</strong></div>
         ` : `<div class="text-xs text-muted">Используется базовое время смены (${state.settings.workStart}–${state.settings.workEnd}, обед ${state.settings.lunchMinutes} мин).</div>`}
       </div>`,
      `<button id="wd-save" class="btn btn-primary btn-full">Сохранить</button>`,
      () => {
        document.getElementById('m-close').onclick = closeModal;
        document.getElementById('wd-en').onclick = () => { enabled = !enabled; draw(); };
        if (enabled) {
          document.getElementById('wd-st').onclick = () => openTimePicker(start, `${dayName}: начало`, v => { start = v; draw(); });
          document.getElementById('wd-en-t').onclick = () => openTimePicker(end, `${dayName}: конец`, v => { end = v; draw(); });
          document.getElementById('wd-lu').onclick = () => openNumPad({ title: 'Обед', unit: 'мин', value: lunch, max: 240, onConfirm: v => { lunch = v; draw(); } });
        }
        document.getElementById('wd-save').onclick = () => {
          if (!state.settings.weekdayOverrides) state.settings.weekdayOverrides = {};
          if (enabled) state.settings.weekdayOverrides[dow] = { start, end, lunch: Number(lunch) || 0 };
          else delete state.settings.weekdayOverrides[dow];
          saveState(); closeModal(); render(); showToast('Расписание дня обновлено');
        };
      }
    );
  };
  draw();
}

function openConfirmResetModal() {
  const proNote = isPro()
    ? '<br/><span class="text-emerald font-bold">Активированный PRO-статус сохранится.</span>'
    : '';
  showSubModal(
    `<div class="row-between"><h3 style="margin:0;font-size:16px;font-weight:800;">Сбросить все данные?</h3><button class="btn btn-ghost btn-sm" id="rst-close">✕</button></div>`,
    `<p class="text-sm text-muted" style="margin:0;line-height:1.5;">Будут удалены все смены, переработки, премии, командировки, отгулы и настройки. Это действие нельзя отменить.${proNote}</p>`,
    `<div class="grid-2"><button id="rst-cancel" class="btn btn-ghost btn-confirm">Отмена</button><button id="rst-ok" class="btn btn-danger btn-confirm">Сбросить</button></div>`,
    () => {
      document.getElementById('rst-close').onclick = closeSubModal;
      document.getElementById('rst-cancel').onclick = closeSubModal;
      document.getElementById('rst-ok').onclick = () => {
        const preservedTier = isPro() ? structuredClone(state.tier) : structuredClone(DEFAULT_STATE.tier);
        state = structuredClone(DEFAULT_STATE);
        state.tier = preservedTier;
        saveState();
        closeSubModal();
        render();
        showToast('Все данные сброшены');
      };
    }
  );
}

// =========================================================================
// 15. ГЛАВНЫЙ РЕНДЕР И НАВИГАЦИЯ
// =========================================================================
function canGoPrevMonth() {
  return !(state.viewYear < MIN_YEAR || (state.viewYear === MIN_YEAR && state.viewMonth === 0));
}
function canGoNextMonth() {
  return !(state.viewYear > MAX_YEAR || (state.viewYear === MAX_YEAR && state.viewMonth === 11));
}
function goPrevMonth(source = 'swipe') {
  if (!canGoPrevMonth()) return;
  swipeAnim = source === 'arrow' ? 'cal-snap-right' : 'cal-slide-right';
  if (state.viewMonth === 0) { state.viewYear--; state.viewMonth = 11; } else state.viewMonth--;
  saveState(); render();
}
function goNextMonth(source = 'swipe') {
  if (!canGoNextMonth()) return;
  swipeAnim = source === 'arrow' ? 'cal-snap-left' : 'cal-slide-left';
  if (state.viewMonth === 11) { state.viewYear++; state.viewMonth = 0; } else state.viewMonth++;
  saveState(); render();
}

function render() {
  applyTheme();
  const pill = document.getElementById('btn-tier-pill');
  pill.textContent = isPro() ? 'PRO' : 'FREE';
  pill.className = `tier-pill ${isPro() ? 'pro' : 'free'}`;
  const hdrBrand = document.getElementById('btn-brand-settings');
  if (hdrBrand) hdrBrand.title = isPro() ? 'Открыть настройки' : 'Активировать PRO';

  document.getElementById('btn-add-period').classList.toggle('hidden', state.activeTab !== 'calendar');
  const schLabel = state.settings.scheduleType === 'custom' ? 'Свой' : state.settings.scheduleType;
  document.getElementById('header-sub').textContent = `${schLabel} • РФ 2026–2027`;

  const availComp = getCompStats().available.length;
  const badge = document.getElementById('nav-comp-badge');
  badge.textContent = availComp;
  badge.classList.toggle('hidden', availComp <= 0);

  document.querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === state.activeTab));

  const main = document.getElementById('main');
  if (state.activeTab === 'calendar') main.innerHTML = renderCalendarTab();
  else if (state.activeTab === 'money') main.innerHTML = renderMoneyTab();
  else if (state.activeTab === 'tracking') main.innerHTML = renderTrackingTab();
  else main.innerHTML = renderSettingsTab();

  bindEvents();
}

function bindEvents() {
  document.querySelectorAll('#main [data-help]').forEach(b => { b.onclick = () => openHelp(b.dataset.help); });
  document.querySelectorAll('#main [data-open-pro]').forEach(b => {
    b.onclick = e => { e.stopPropagation(); openProKeyModal(b.dataset.openPro || ''); };
  });

  const prev = document.getElementById('cal-prev'), next = document.getElementById('cal-next');
  if (prev) prev.onclick = () => goPrevMonth('arrow');
  if (next) next.onclick = () => goNextMonth('arrow');
  let lastMonthBarSwipeAt = 0;
  const mPick = document.getElementById('month-title-pick');
  if (mPick) mPick.onclick = () => { if (Date.now() - lastMonthBarSwipeAt < 350) return; openMonthYearPicker(); };

  const jToday = document.getElementById('jump-today');
  if (jToday) {
    let jumped = false;
    const doJumpToday = e => {
      if (e) e.stopPropagation();
      if (jumped) return;
      jumped = true;
      const today = getClampedToday();
      state.viewYear = today.year;
      state.viewMonth = today.month;
      swipeAnim = '';
      saveState();
      render();
    };
    jToday.addEventListener('pointerup', e => {
      if (e.pointerType === 'touch') { e.preventDefault(); doJumpToday(e); }
    });
    jToday.onclick = doJumpToday;
  }

  const bindSmoothMonthSwipe = (el, targetEl, ignoreSelector = '') => {
    if (!el || !targetEl) return;
    let tracking = false, dragging = false, lockedVertical = false, transitioning = false;
    let sx = 0, sy = 0, lastDx = 0, startTime = 0;

    el.addEventListener('touchstart', e => {
      if (transitioning || !e.touches || e.touches.length !== 1) { tracking = false; return; }
      if (ignoreSelector && e.target.closest(ignoreSelector)) { tracking = false; return; }
      tracking = true; dragging = false; lockedVertical = false;
      sx = e.touches[0].clientX; sy = e.touches[0].clientY;
      lastDx = 0; startTime = Date.now();
    }, { passive: true });

    el.addEventListener('touchmove', e => {
      if (!tracking || lockedVertical || transitioning || !e.touches || e.touches.length !== 1) return;
      const dx = e.touches[0].clientX - sx;
      const dy = e.touches[0].clientY - sy;
      if (!dragging) {
        if (Math.hypot(dx, dy) < 10) return;
        if (Math.abs(dx) <= Math.abs(dy) * 1.2) { lockedVertical = true; tracking = false; return; }
        dragging = true;
        targetEl.style.transition = 'none';
      }
      if (e.cancelable) e.preventDefault();
      lastDx = dx;
      const allowed = dx < 0 ? canGoNextMonth() : canGoPrevMonth();
      const damped = allowed
        ? Math.max(-110, Math.min(110, dx * 0.42))
        : Math.max(-24, Math.min(24, dx * 0.14));
      targetEl.style.transform = `translateX(${damped}px)`;
      targetEl.style.opacity = String(allowed ? Math.max(0.62, 1 - Math.abs(dx) / 360) : 1);
    }, { passive: false });

    const finish = (cancelled) => {
      if (!tracking && !dragging) return;
      tracking = false;
      if (!dragging) return;
      dragging = false;
      const dt = Math.max(1, Date.now() - startTime);
      const vel = Math.abs(lastDx) / dt;
      const dirNext = lastDx < 0;
      const allowed = dirNext ? canGoNextMonth() : canGoPrevMonth();
      const shouldSwitch = !cancelled && allowed && (Math.abs(lastDx) > 46 || (Math.abs(lastDx) > 26 && vel > 0.35));

      if (shouldSwitch) {
        transitioning = true;
        lastMonthBarSwipeAt = Date.now();
        targetEl.style.transition = 'transform 0.14s ease-out, opacity 0.14s ease-out';
        targetEl.style.transform = `translateX(${dirNext ? -46 : 46}px)`;
        targetEl.style.opacity = '0';
        setTimeout(() => {
          transitioning = false;
          if (dirNext) goNextMonth('swipe'); else goPrevMonth('swipe');
        }, 140);
      } else {
        targetEl.style.transition = 'transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.2s ease';
        targetEl.style.transform = 'translateX(0)';
        targetEl.style.opacity = '1';
        setTimeout(() => { targetEl.style.transition = ''; targetEl.style.transform = ''; targetEl.style.opacity = ''; }, 230);
      }
    };

    el.addEventListener('touchend', () => finish(false), { passive: true });
    el.addEventListener('touchcancel', () => finish(true), { passive: true });
  };

  const swipeArea = document.getElementById('cal-swipe-area');
  const monthBarSwipe = document.getElementById('month-bar-swipe');
  const monthBarCenter = monthBarSwipe ? monthBarSwipe.querySelector('.month-bar-center') : null;
  if (monthBarSwipe) bindSmoothMonthSwipe(monthBarSwipe, swipeArea || monthBarCenter, '#jump-today, #cal-prev, #cal-next');
  if (swipeArea) bindSmoothMonthSwipe(swipeArea, swipeArea);

  const btnApp = document.getElementById('btn-appearance');
  if (btnApp) btnApp.onclick = openAppearanceModal;

  document.querySelectorAll('.day-cell').forEach(el => {
    el.onclick = () => {
      const ds = el.dataset.date;
      if (el.dataset.next === '1') {
        const dt = parseDateStr(ds);
        if (dt.getFullYear() >= MIN_YEAR && dt.getFullYear() <= MAX_YEAR) { state.viewYear = dt.getFullYear(); state.viewMonth = dt.getMonth(); saveState(); render(); }
        return;
      }
      openDayModal(ds, false);
    };
  });

  document.querySelectorAll('[data-money-mode]').forEach(b => {
    b.onclick = () => {
      const nextMode = b.dataset.moneyMode;
      if (state.moneyDisplayMode === nextMode) return;
      state.moneyDisplayMode = nextMode;
      saveState();
      const slider = b.closest('.mode-slider');
      if (slider) {
        slider.classList.toggle('is-net', nextMode === 'net');
        slider.querySelectorAll('[data-money-mode]').forEach(x => x.classList.toggle('active', x.dataset.moneyMode === nextMode));
        setTimeout(() => render(), 150);
      } else {
        render();
      }
    };
  });
  document.querySelectorAll('[data-edit-payout]').forEach(b => { b.onclick = () => openPayoutDateOverrideModal(b.dataset.editPayout); });

  const btnAddOt = document.getElementById('btn-add-overtime');
  if (btnAddOt) btnAddOt.onclick = () => openOvertimeModal(null);
  document.querySelectorAll('[data-edit-overtime]').forEach(b => { b.onclick = () => openOvertimeModal(b.dataset.editOvertime); });
  document.querySelectorAll('[data-del-overtime]').forEach(b => {
    b.onclick = () => {
      clearOvertimeForDate(b.dataset.delOvertime);
      saveState(); render(); showToast('Переработка удалена');
    };
  });

  const btnAddSj = document.getElementById('btn-add-sidejob');
  if (btnAddSj) btnAddSj.onclick = () => openSideJobModal(null);
  document.querySelectorAll('[data-edit-sidejob]').forEach(b => {
    b.onclick = () => {
      const item = (state.sideJobs || []).find(x => x.id === b.dataset.editSidejob);
      if (item) openSideJobModal(item);
    };
  });
  document.querySelectorAll('[data-del-sidejob]').forEach(b => {
    b.onclick = () => {
      state.sideJobs = (state.sideJobs || []).filter(x => x.id !== b.dataset.delSidejob);
      saveState(); render(); showToast('Подработка удалена');
    };
  });

  const btnAddExtra = document.getElementById('btn-add-extra');
  if (btnAddExtra) btnAddExtra.onclick = () => requirePro('Премии и компенсации', () => openExtraPayoutModal(null));
  document.querySelectorAll('[data-edit-extra]').forEach(b => {
    b.onclick = () => requirePro('Премии и компенсации', () => {
      const item = state.extraPayouts.find(x => x.id === b.dataset.editExtra);
      if (item) openExtraPayoutModal(item);
    });
  });
  document.querySelectorAll('[data-del-extra]').forEach(b => { b.onclick = () => { state.extraPayouts = state.extraPayouts.filter(x => x.id !== b.dataset.delExtra); saveState(); render(); showToast('Удалено'); }; });
  document.querySelectorAll('[data-edit-vacation]').forEach(b => {
    b.onclick = () => openVacationPayoutModal(state.viewYear, state.viewMonth);
  });
  document.querySelectorAll('[data-edit-scholarship]').forEach(b => {
    b.onclick = () => openScholarshipOverrideModal(state.viewYear, state.viewMonth);
  });

  const recAdvBtn = document.getElementById('rec-adv-btn'), recSalBtn = document.getElementById('rec-sal-btn');
  const bindRec = (btn, field, title) => {
    if (!btn) return;
    btn.onclick = () => requirePro('Сверка План / Факт', () => {
      const k = `${state.viewYear}-${pad2(state.viewMonth + 1)}`;
      const cur = state.actualReceived[k]?.[field] ?? '';
      openNumPad({
        title, unit: '₽', value: cur, allowEmpty: true,
        onConfirm: v => {
          if (!state.actualReceived[k]) state.actualReceived[k] = { advance: '', salary: '' };
          state.actualReceived[k][field] = v;
          saveState(); render();
        }
      });
    });
  };
  bindRec(recAdvBtn, 'advance', 'Пришло на карту (аванс)');
  bindRec(recSalBtn, 'salary', 'Пришло на карту (остаток / ЗП)');

  // Tracking
  const btnAddComp = document.getElementById('btn-add-comp');
  if (btnAddComp) btnAddComp.onclick = () => openAddCompOffModal(null);
  document.querySelectorAll('[data-edit-comp]').forEach(b => { b.onclick = () => { const it = state.compOffs.find(c => c.id === b.dataset.editComp); if (it) openAddCompOffModal(it); }; });
  document.querySelectorAll('[data-place-comp]').forEach(b => {
    b.onclick = () => {
      const compId = b.dataset.placeComp;
      openDatePicker(toDateStr(state.viewYear, state.viewMonth, 15), 'Выберите дату отгула', ds => {
        state.overrides[ds] = { ...(state.overrides[ds] || {}), status: 'comp' };
        assignCompOffToDate(ds, compId); saveState(); render(); showToast(`Отгул поставлен на ${formatRuDate(ds)}`);
      });
    };
  });
  document.querySelectorAll('[data-return-comp]').forEach(b => {
    b.onclick = () => {
      const item = state.compOffs.find(c => c.id === b.dataset.returnComp);
      if (item && item.usedDate) { if (state.overrides[item.usedDate]?.status === 'comp') delete state.overrides[item.usedDate]; item.usedDate = null; saveState(); render(); showToast('Отгул возвращён'); }
    };
  });
  document.querySelectorAll('[data-del-comp]').forEach(b => {
    b.onclick = () => {
      const item = state.compOffs.find(c => c.id === b.dataset.delComp);
      if (item && item.usedDate && state.overrides[item.usedDate]?.status === 'comp') delete state.overrides[item.usedDate];
      state.compOffs = state.compOffs.filter(c => c.id !== b.dataset.delComp); saveState(); render(); showToast('Удалено');
    };
  });
  const btnQTrip = document.getElementById('btn-quick-trip');
  if (btnQTrip) btnQTrip.onclick = () => requirePro('Командировки и суточные', () => openTripOnlyModal(null));
  document.querySelectorAll('[data-edit-trip]').forEach(b => {
    b.onclick = () => requirePro('Командировки и суточные', () => {
      const trips = getTripsLog();
      const target = trips[Number(b.dataset.editTrip)];
      if (target) openTripOnlyModal(target);
    });
  });

  // Settings
  document.querySelectorAll('[data-set-theme]').forEach(b => { b.onclick = () => { state.theme = b.dataset.setTheme; saveState(); applyTheme(); render(); }; });
  document.querySelectorAll('[data-sch]').forEach(b => { b.onclick = () => { state.settings.scheduleType = b.dataset.sch; saveState(); render(); }; });
  document.querySelectorAll('[data-wd-ov]').forEach(b => { b.onclick = () => openWeekdayOverrideModal(Number(b.dataset.wdOv)); });
  document.querySelectorAll('[data-wnorm]').forEach(b => { b.onclick = () => { state.settings.weeklyNorm = Number(b.dataset.wnorm); saveState(); render(); }; });
  const btnAddTpl = document.getElementById('btn-add-tpl');
  if (btnAddTpl) btnAddTpl.onclick = () => openShiftTemplateModal(null);
  document.querySelectorAll('[data-edit-tpl]').forEach(b => {
    b.onclick = () => {
      const tpl = state.shiftTemplates.find(x => x.id === b.dataset.editTpl);
      if (tpl) openShiftTemplateModal(tpl);
    };
  });
  document.querySelectorAll('[data-del-tpl]').forEach(b => { b.onclick = () => { state.shiftTemplates = state.shiftTemplates.filter(x => x.id !== b.dataset.delTpl); saveState(); render(); showToast('Шаблон удалён'); }; });
  document.querySelectorAll('[data-pay]').forEach(b => {
    b.onclick = () => {
      const prevType = state.settings.payType || 'salary';
      const nextType = b.dataset.pay;
      if (prevType === nextType) return;
      if (!isPlainObject(state.settings.ratesByType)) state.settings.ratesByType = { ...DEFAULT_STATE.settings.ratesByType };
      state.settings.ratesByType[prevType] = parseNumberOrDefault(state.settings.baseRate, 0);
      state.settings.payType = nextType;
      state.settings.baseRate = parseNumberOrDefault(state.settings.ratesByType[nextType], DEFAULT_STATE.settings.ratesByType[nextType] ?? 0);
      saveState(); render();
    };
  });
  document.querySelectorAll('[data-inmode]').forEach(b => { b.onclick = () => { state.settings.inputMode = b.dataset.inmode; saveState(); render(); }; });
  document.querySelectorAll('[data-advmode]').forEach(b => { b.onclick = () => { state.settings.advanceMode = b.dataset.advmode; saveState(); render(); }; });
  document.querySelectorAll('[data-advpct]').forEach(b => { b.onclick = () => { state.settings.advancePercent = Number(b.dataset.advpct); saveState(); render(); }; });

  const bindNumBtn = (id, title, unit, key, opts = {}) => {
    const el = document.getElementById(id);
    if (el) el.onclick = () => openNumPad({ title, unit, value: state.settings[key], ...opts, onConfirm: v => { state.settings[key] = v; saveState(); render(); } });
  };
  bindNumBtn('s-cw-btn', 'Рабочих дней в цикле', 'дн.', 'customWorkDays', { min: 1, max: 30 });
  bindNumBtn('s-co-btn', 'Выходных дней в цикле', 'дн.', 'customOffDays', { min: 1, max: 30 });
  bindNumBtn('s-lunch-btn', 'Длительность обеда', 'мин', 'lunchMinutes', { min: 0, max: 240 });
  const rateBtn = document.getElementById('s-rate-btn');
  if (rateBtn) rateBtn.onclick = () => openNumPad({
    title: 'Оклад / ставка', unit: '₽', value: state.settings.baseRate, min: 0,
    onConfirm: v => {
      state.settings.baseRate = v;
      if (!isPlainObject(state.settings.ratesByType)) state.settings.ratesByType = { ...DEFAULT_STATE.settings.ratesByType };
      state.settings.ratesByType[state.settings.payType || 'salary'] = v;
      saveState(); render();
    }
  });
  bindNumBtn('s-ndfl-btn', 'Ставка НДФЛ', '%', 'ndflRate', { min: 0, max: 50 });
  bindNumBtn('s-advpct-btn', 'Свой процент аванса', '%', 'advancePercent', { min: 1, max: 99 });
  bindNumBtn('s-advfix-btn', 'Фиксированный аванс', '₽', 'advanceFixedAmount', { min: 0 });
  bindNumBtn('s-aday-btn', 'Число выплаты аванса', 'число', 'advanceDay', { min: 1, max: 31 });
  bindNumBtn('s-sday-btn', 'Число выплаты ЗП', 'число', 'salaryDay', { min: 1, max: 31 });
  bindNumBtn('s-tripallow-btn', 'Суточные в командировке', '₽/день', 'tripDailyAllowance', { min: 0 });

  const btnWst = document.getElementById('btn-wstart'), btnWen = document.getElementById('btn-wend'), btnCst = document.getElementById('btn-cstart');
  if (btnWst) btnWst.onclick = () => openTimePicker(state.settings.workStart, 'Начало смены', v => { state.settings.workStart = v; saveState(); render(); });
  if (btnWen) btnWen.onclick = () => openTimePicker(state.settings.workEnd, 'Конец смены', v => { state.settings.workEnd = v; saveState(); render(); });
  if (btnCst) btnCst.onclick = () => openDatePicker(state.settings.cycleStartDate, 'Дата 1-й смены цикла', v => { state.settings.cycleStartDate = v; saveState(); render(); });

  const swProgNdfl = document.getElementById('sw-prog-ndfl');
  if (swProgNdfl) swProgNdfl.onclick = e => {
    if (e.target.closest('[data-help]')) return;
    state.settings.progressiveNdflEnabled = !state.settings.progressiveNdflEnabled;
    saveState(); render();
  };
  bindNumBtn('s-prog-prior-btn', 'Накопленный доход (до НДФЛ)', '₽', 'progressiveNdflPriorIncome', { min: 0, max: 999999999 });
  const btnProgStart = document.getElementById('s-prog-start-btn');
  if (btnProgStart) btnProgStart.onclick = () => {
    const curSm = state.settings.progressiveNdflStartMonth;
    showSubModal(
      `<div class="row-between"><h3 style="margin:0;font-size:16px;font-weight:800;">С какого месяца суммировать?</h3><button class="btn btn-ghost btn-sm" id="psm-x">✕</button></div>`,
      `<div class="stack" style="gap:8px;">
         <button type="button" data-psm="-1" class="btn btn-sm ${curSm < 0 ? 'btn-primary' : 'btn-ghost'}" style="padding:10px;">Только введённая вручную сумма (до любого выбранного месяца)</button>
         <div class="grid-3">
           ${MONTH_NAMES.map((mn, idx) => `<button type="button" data-psm="${idx}" class="btn btn-sm ${curSm === idx ? 'btn-primary' : 'btn-ghost'}" style="padding:10px 4px;">${mn}</button>`).join('')}
         </div>
       </div>`,
      '',
      () => {
        document.getElementById('psm-x').onclick = closeSubModal;
        document.querySelectorAll('[data-psm]').forEach(b => {
          b.onclick = () => {
            state.settings.progressiveNdflStartMonth = Number(b.dataset.psm);
            saveState(); closeSubModal(); render();
          };
        });
      }
    );
  };

  const swAuto = document.getElementById('sw-autoshift');
  if (swAuto) swAuto.onclick = () => { state.settings.autoShiftPayouts = !state.settings.autoShiftPayouts; saveState(); render(); };

  const swSchol = document.getElementById('sw-scholarship');
  if (swSchol) swSchol.onclick = () => { state.settings.scholarshipEnabled = !state.settings.scholarshipEnabled; saveState(); render(); };
  const swScholShift = document.getElementById('sw-schol-shift');
  if (swScholShift) swScholShift.onclick = () => { state.settings.scholarshipAutoShift = !state.settings.scholarshipAutoShift; saveState(); render(); };
  const swScholSum = document.getElementById('sw-schol-sum');
  if (swScholSum) swScholSum.onclick = () => { state.settings.scholarshipIncludeInMoney = !state.settings.scholarshipIncludeInMoney; saveState(); render(); };
  bindNumBtn('s-schol-amt-btn', 'Базовая стипендия', '₽', 'scholarshipAmount', { min: 0 });
  bindNumBtn('s-schol-day-btn', 'День выплаты стипендии', 'число', 'scholarshipDay', { min: 1, max: 31 });

  document.querySelectorAll('[data-npm]').forEach(b => { b.onclick = () => { state.settings.nightPayMode = b.dataset.npm; saveState(); render(); }; });
  document.querySelectorAll('[data-nht]').forEach(b => { b.onclick = () => { state.settings.nightHourlyType = b.dataset.nht; saveState(); render(); }; });
  document.querySelectorAll('[data-holpay]').forEach(b => { b.onclick = () => { state.settings.holidayPayMode = b.dataset.holpay; saveState(); render(); }; });
  bindNumBtn('s-nightpct-btn', 'Надбавка за ночной час', '%', 'nightHourlyPercent', { min: 0, max: 200 });
  bindNumBtn('s-nightrate-btn', 'Доплата за ночной час', '₽/ч', 'nightHourlyRate', { min: 0 });
  bindNumBtn('s-nightfix-btn', 'Фикс. доплата за ночную смену', '₽', 'nightFixedAmount', { min: 0 });

  const btnActKey = document.getElementById('btn-activate-key');
  const setProKeyInp = document.getElementById('set-pro-key');
  if (btnActKey && setProKeyInp) {
    const activateFromSettings = async () => {
      const res = await verifyProKey(setProKeyInp.value);
      if (res.ok) { state.tier = { mode: 'pro', source: 'Ключ доступа' }; saveState(); render(); showToast('PRO активирован!'); }
      else if (res.reason === 'no_crypto') showToast('Проверка ключа доступна только по HTTPS');
      else showToast('Неверный ключ активации');
    };
    btnActKey.onclick = activateFromSettings;
    setProKeyInp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); activateFromSettings(); } };
  }

  const btnPwaInst = document.getElementById('btn-pwa-install');
  if (btnPwaInst) {
    btnPwaInst.onclick = async () => {
      if (!deferredInstallPrompt) return;
      try {
        deferredInstallPrompt.prompt();
        const choice = await deferredInstallPrompt.userChoice;
        deferredInstallPrompt = null;
        if (choice && choice.outcome === 'accepted') showToast('Приложение устанавливается');
        render();
      } catch {
        deferredInstallPrompt = null;
        render();
      }
    };
  }

  const btnExp = document.getElementById('btn-export');
  if (btnExp) btnExp.onclick = () => requirePro('Экспорт бэкапа JSON', () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `smena-plus-v${APP_VERSION}-backup.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    showToast('Бэкап скачан');
  });
  const btnImpTr = document.getElementById('btn-import-trigger'), inpImp = document.getElementById('input-import');
  if (btnImpTr && inpImp) {
    btnImpTr.onclick = () => requirePro('Импорт бэкапа JSON', () => inpImp.click());
    inpImp.onchange = e => {
      const f = e.target.files?.[0];
      if (!f) { inpImp.value = ''; return; }
      const r = new FileReader();
      r.onload = () => {
        try {
          const parsed = JSON.parse(r.result);
          if (!isPlainObject(parsed)) {
            showToast('Некорректный формат файла бэкапа');
            return;
          }
          state = normalizeState(parsed);
          saveState();
          render();
          showToast('Бэкап загружен');
        } catch {
          showToast('Не удалось прочитать JSON-файл');
        } finally {
          inpImp.value = '';
        }
      };
      r.onerror = () => {
        inpImp.value = '';
        showToast('Ошибка чтения файла');
      };
      r.readAsText(f);
    };
  }
  const btnRes = document.getElementById('btn-reset');
  if (btnRes) btnRes.onclick = openConfirmResetModal;
}

document.getElementById('btn-theme-toggle').onclick = toggleTheme;
document.querySelectorAll('.nav-btn').forEach(b => { b.onclick = () => { state.activeTab = b.dataset.tab; saveState(); render(); }; });
document.getElementById('btn-add-period').onclick = () => openDayModal(toDateStr(state.viewYear, state.viewMonth, 1), true);
const handleHeaderBrandTap = () => {
  if (!isPro()) { openProKeyModal(); return; }
  state.activeTab = 'settings'; saveState(); render();
};
const brandBtn = document.getElementById('btn-brand-settings');
if (brandBtn) {
  brandBtn.onclick = handleHeaderBrandTap;
  brandBtn.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleHeaderBrandTap(); } };
}
const tierPillBtn = document.getElementById('btn-tier-pill');
if (tierPillBtn) {
  tierPillBtn.onclick = e => { e.stopPropagation(); handleHeaderBrandTap(); };
}

// =========================================================================
// 16. PWA: ОПРЕДЕЛЕНИЕ СРЕДЫ, УСТАНОВКА И SERVICE WORKER
// =========================================================================
let deferredInstallPrompt = null;
let pwaSwRegistration = null;
let pwaReloading = false;

function isTelegramMiniApp() {
  try {
    const tg = window.Telegram && window.Telegram.WebApp;
    return !!(tg && (tg.initData || (tg.platform && tg.platform !== 'unknown')));
  } catch {
    return false;
  }
}

function isStandalonePwa() {
  try {
    return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  } catch {
    return false;
  }
}

function isIosDevice() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent || '');
}

window.addEventListener('beforeinstallprompt', e => {
  if (isTelegramMiniApp()) return;
  e.preventDefault();
  deferredInstallPrompt = e;
  if (state.activeTab === 'settings') render();
});

window.addEventListener('appinstalled', () => {
  deferredInstallPrompt = null;
  if (state.activeTab === 'settings') render();
  showToast('«Батрачька😇» установлена!');
});

function showPwaUpdateBanner(reg) {
  pwaSwRegistration = reg;
  const bar = document.getElementById('pwa-update-bar');
  const btn = document.getElementById('pwa-update-btn');
  if (!bar || !btn) return;
  bar.classList.remove('hidden');
  btn.onclick = () => {
    bar.classList.add('hidden');
    if (pwaSwRegistration && pwaSwRegistration.waiting) {
      pwaSwRegistration.waiting.postMessage({ type: 'SKIP_WAITING' });
    } else {
      window.location.reload();
    }
  };
}

function initServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  if (window.location.protocol !== 'https:' && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') return;
  try {
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (pwaReloading) return;
      pwaReloading = true;
      window.location.reload();
    });
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js', { scope: './' })
        .then(reg => {
          if (reg.waiting && navigator.serviceWorker.controller) {
            showPwaUpdateBanner(reg);
          }
          reg.addEventListener('updatefound', () => {
            const installing = reg.installing;
            if (!installing) return;
            installing.addEventListener('statechange', () => {
              if (installing.state === 'installed' && navigator.serviceWorker.controller) {
                showPwaUpdateBanner(reg);
              }
            });
          });
        })
        .catch(() => {});
    });
  } catch {}
}

document.title = `Батрачька😇 v${APP_VERSION} — График, ЗП, переработки и отгулы`;
initTelegramSwipeGuard();
initServiceWorker();
applyTheme();
render();
