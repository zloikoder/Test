// =========================================================================
// 2. СОСТОЯНИЕ И ХРАНИЛИЩЕ (smena_plus_v6)
// =========================================================================
const STORAGE_KEY = 'smena_plus_v6';

const DEFAULT_SHIFT_TEMPLATES = [
  { id: 'tpl_half_am', name: 'Полдня (до обеда)', start: '08:00', end: '12:00', lunch: 0, color: '#7c3aed', emoji: '🌅', payMode: 'prorate' },
  { id: 'tpl_half_pm', name: 'Полдня (после обеда)', start: '12:45', end: '17:00', lunch: 0, color: '#0284c7', emoji: '🌆', payMode: 'prorate' }
];

const DEFAULT_STATE = {
  theme: 'dark',
  activeTab: 'calendar',
  viewYear: 2026,
  viewMonth: 11, // Декабрь 2026
  moneyDisplayMode: 'net',
  tier: { mode: 'pro', source: 'Тест PRO' },
  settings: {
    scheduleType: '5/2',
    customWorkDays: 2,
    customOffDays: 2,
    cycleStartDate: '2026-12-01',
    workStart: '08:00',
    workEnd: '17:00',
    lunchMinutes: 45,
    weekdayOverrides: {
      5: { start: '08:00', end: '15:45', lunch: 45 }
    },
    weeklyNorm: 40,
    payType: 'salary',
    baseRate: 112500,
    inputMode: 'pretax',
    ndflRate: 13,
    advanceDay: 26,
    salaryDay: 11,
    advanceMode: 'days', // 'days' | 'percent' | 'fixed'
    advancePercent: 50,
    advanceFixedAmount: 45000,
    autoShiftPayouts: true,
    tripDailyAllowance: 700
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
  actualReceived: {}
};

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_STATE);
    const p = JSON.parse(raw);
    return {
      ...structuredClone(DEFAULT_STATE),
      ...p,
      tier: { ...DEFAULT_STATE.tier, ...(p.tier || {}) },
      settings: {
        ...DEFAULT_STATE.settings,
        ...(p.settings || {}),
        weekdayOverrides: p.settings?.weekdayOverrides ?? structuredClone(DEFAULT_STATE.settings.weekdayOverrides)
      },
      shiftTemplates: Array.isArray(p.shiftTemplates) ? p.shiftTemplates : structuredClone(DEFAULT_SHIFT_TEMPLATES),
      cellView: { ...DEFAULT_STATE.cellView, ...(p.cellView || {}) },
      colors: { ...BRIGHT_COLORS, ...(p.colors || {}) },
      emojis: { ...DEFAULT_EMOJIS, ...(p.emojis || {}) },
      overrides: p.overrides || {},
      compOffs: p.compOffs || [],
      extraPayouts: p.extraPayouts || [],
      payoutDateOverrides: p.payoutDateOverrides || {},
      actualReceived: p.actualReceived || {}
    };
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

function showModal(headHtml, bodyHtml, footHtml, onMount) {
  const ov = document.getElementById('modal-overlay');
  const wasHidden = ov.classList.contains('hidden');
  document.getElementById('modal-sheet').innerHTML = `
    <div class="sheet-head"><div class="modal-handle"></div>${headHtml}</div>
    <div class="sheet-body">${bodyHtml}</div>
    ${footHtml ? `<div class="sheet-foot">${footHtml}</div>` : ''}
  `;
  if (wasHidden) { ov.classList.remove('hidden'); lockBodyScroll(); }
  if (onMount) onMount();
}
function closeModal() {
  const ov = document.getElementById('modal-overlay');
  if (!ov.classList.contains('hidden')) {
    ov.classList.add('hidden');
    document.getElementById('modal-sheet').innerHTML = '';
    unlockBodyScroll();
  }
}
document.getElementById('modal-overlay').onclick = e => { if (e.target.id === 'modal-overlay') closeModal(); };

function showSubModal(headHtml, bodyHtml, footHtml, onMount) {
  const ov = document.getElementById('submodal-overlay');
  const wasHidden = ov.classList.contains('hidden');
  document.getElementById('submodal-card').innerHTML = `
    <div class="sheet-head" style="padding-top:14px;">${headHtml}</div>
    <div class="sheet-body">${bodyHtml}</div>
    ${footHtml ? `<div class="sheet-foot" style="padding-bottom:14px;">${footHtml}</div>` : ''}
  `;
  if (wasHidden) { ov.classList.remove('hidden'); lockBodyScroll(); }
  if (onMount) onMount();
}
function closeSubModal() {
  const ov = document.getElementById('submodal-overlay');
  if (!ov.classList.contains('hidden')) {
    ov.classList.add('hidden');
    document.getElementById('submodal-card').innerHTML = '';
    unlockBodyScroll();
  }
}
document.getElementById('submodal-overlay').onclick = e => { if (e.target.id === 'submodal-overlay') closeSubModal(); };

function showTopModal(headHtml, bodyHtml, footHtml, onMount) {
  const ov = document.getElementById('topmodal-overlay');
  const wasHidden = ov.classList.contains('hidden');
  document.getElementById('topmodal-sheet').innerHTML = `
    <div class="sheet-head"><div class="modal-handle"></div>${headHtml}</div>
    <div class="sheet-body">${bodyHtml}</div>
    ${footHtml ? `<div class="sheet-foot">${footHtml}</div>` : ''}
  `;
  if (wasHidden) { ov.classList.remove('hidden'); lockBodyScroll(); }
  if (onMount) onMount();
}
function closeTopModal() {
  const ov = document.getElementById('topmodal-overlay');
  if (!ov.classList.contains('hidden')) {
    ov.classList.add('hidden');
    document.getElementById('topmodal-sheet').innerHTML = '';
    unlockBodyScroll();
  }
}
document.getElementById('topmodal-overlay').onclick = e => { if (e.target.id === 'topmodal-overlay') closeTopModal(); };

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

  const renderDisplay = () => {
    const el = document.getElementById('np-disp');
    if (el) el.textContent = buf === '' ? '0' : buf;
  };

  const head = `
    <div class="row-between">
      <h3 style="margin:0;font-size:16px;font-weight:800;">${title || 'Ввод числа'}</h3>
      <button class="btn btn-ghost btn-sm" id="np-x">✕</button>
    </div>
  `;
  const body = `
    <div class="numpad-display">
      <span id="np-disp" class="numpad-val">${buf === '' ? '0' : buf}</span>
      ${unit ? `<span class="numpad-unit">${unit}</span>` : ''}
    </div>
    <div class="numpad-grid">
      ${['1','2','3','4','5','6','7','8','9'].map(k => `<button class="np-key" data-np="${k}">${k}</button>`).join('')}
      <button class="np-key alt" data-np="${allowDecimal ? ',' : 'C'}">${allowDecimal ? ',' : 'C'}</button>
      <button class="np-key" data-np="0">0</button>
      <button class="np-key alt" data-np="back">⌫</button>
    </div>
    ${allowDecimal ? `<button class="btn btn-ghost btn-full btn-sm" data-np="C" style="margin-bottom:4px;">Очистить (C)</button>` : ''}
  `;
  const foot = `
    <div class="grid-2">
      <button id="np-cancel" class="btn btn-ghost">Отмена</button>
      <button id="np-ok" class="btn btn-primary">Готово</button>
    </div>
  `;

  showTopModal(head, body, foot, () => {
    document.getElementById('np-x').onclick = closeTopModal;
    document.getElementById('np-cancel').onclick = closeTopModal;
    document.querySelectorAll('[data-np]').forEach(b => {
      b.onclick = () => {
        const k = b.dataset.np;
        if (k === 'C') buf = '';
        else if (k === 'back') buf = buf.slice(0, -1);
        else if (k === ',') { if (!buf.includes(',')) buf = (buf === '' ? '0,' : buf + ','); }
        else {
          if (buf === '0') buf = k;
          else if (buf.length < 11) buf += k;
        }
        renderDisplay();
      };
    });
    document.getElementById('np-ok').onclick = () => {
      if (buf === '' && allowEmpty) { closeTopModal(); onConfirm(''); return; }
      let num = parseFloat(buf.replace(',', '.'));
      if (isNaN(num)) num = 0;
      num = Math.max(min, Math.min(max, num));
      closeTopModal();
      onConfirm(num);
    };
  });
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
      <h3 style="margin:0;font-size:16px;font-weight:800;">🕒 ${title || 'Выбор времени'}</h3>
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
        <h3 style="margin:0;font-size:16px;font-weight:800;">📅 ${title || 'Выбор даты'}</h3>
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

function openMonthYearPicker() {
  let y = state.viewYear;
  const draw = () => {
    const head = `
      <div class="row-between">
        <h3 style="margin:0;font-size:16px;font-weight:800;">📅 Выбор месяца</h3>
        <button class="btn btn-ghost btn-sm" id="myp-close">✕</button>
      </div>
    `;
    const body = `
      <div class="segmented segmented-3" style="margin-bottom:12px;">
        ${[2026, 2027, 2028].map(yr => `<button class="seg-btn ${y === yr ? 'active' : ''}" data-my-y="${yr}">${yr}</button>`).join('')}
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
    body = `<p>Если часть компенсации (например, питание, связь или суточные сверх лимита) не облагается налогом, а остаток облагается НДФЛ — укажи <strong>Необлагаемую часть</strong>. Налог ${state.settings.ndflRate}% автоматически посчитается только с остатка.</p>`;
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
    body = `<p>За рабочие дни сохраняется заработок, плюс суточные за каждый день поездки. В РФ суточные до <strong>700 ₽/день</strong> не облагаются НДФЛ, сумма свыше 700 ₽ облагается НДФЛ ${state.settings.ndflRate}%.</p>`;
  } else if (topicKey === 'reconciliation') {
    title = 'Сверка «План / Факт»';
    body = `<p>Введи отдельно суммы, пришедшие на карту в Аванс и в Зарплату — приложение сразу покажет расхождение с расчётом.</p>`;
  } else if (topicKey === 'payout_scheme') {
    title = 'Схема выплат аванса';
    body = `<p>• <strong>По дням (1–15 / 16–31)</strong> — строго по отработанным дням первой половины месяца.<br/>• <strong>Процент (%)</strong> — любой свой процент от 1 до 99% (например, 40% или 50%).<br/>• <strong>Фикс. сумма (₽)</strong> — фиксированный аванс, а всё остальное приходит в ЗП.</p>`;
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

function requirePro(featureName, onAllowed) {
  if (isPro()) { onAllowed(); return; }
  showSubModal(
    `<div class="row-between"><h3 style="margin:0;font-size:16px;font-weight:800;">Функция PRO <span class="pro-badge">PRO</span></h3><button class="btn btn-ghost btn-sm" id="sm-x">✕</button></div>`,
    `<p class="text-sm text-muted" style="margin:0 0 12px;"><strong>«${featureName}»</strong> доступна в PRO-версии. Введите ключ доступа или включите тест-режим.</p>
     <div class="stack">
       <input id="pro-key-inp" type="text" enterkeyhint="done" class="input" placeholder="Введите ключ доступа" autocomplete="off" />
       <button id="pro-key-ok" class="btn btn-primary btn-full">Активировать</button>
       <button id="pro-test-on" class="btn btn-soft btn-full">🧪 Тест: включить PRO</button>
     </div>`,
    '',
    () => {
      document.getElementById('sm-x').onclick = closeSubModal;
      document.getElementById('pro-key-ok').onclick = () => {
        const v = (document.getElementById('pro-key-inp').value || '').trim().toUpperCase();
        if (v === SECRET_PRO_KEY) { state.tier = { mode: 'pro', source: 'Ключ доступа' }; saveState(); closeSubModal(); render(); showToast('PRO активирован!'); }
        else showToast('Неверный ключ доступа');
      };
      document.getElementById('pro-test-on').onclick = () => { state.tier = { mode: 'pro', source: 'Тест PRO' }; saveState(); closeSubModal(); render(); showToast('Включён тест-режим PRO'); };
    }
  );
}

// =========================================================================
// 10. ВКЛАДКА 1: КАЛЕНДАРЬ (БЕЗ ИТОГОВ — ОНИ ПЕРЕНЕСЕНЫ В УЧЁТ)
// =========================================================================
function renderMonthBar() {
  const { viewYear: y, viewMonth: m } = state;
  const canPrev = !(y === MIN_YEAR && m === 0);
  const canNext = !(y === MAX_YEAR && m === 11);
  const isDefault = (y === 2026 && m === 11);
  return `
    <div class="month-bar">
      <button id="cal-prev" class="month-arrow" ${!canPrev ? 'disabled' : ''}>‹</button>
      <div class="month-bar-center">
        <button id="month-title-pick" class="month-title-btn">${MONTH_NAMES[m]} ${y} <span style="font-size:11px;opacity:0.6;">▾</span></button>
        ${!isDefault ? `<button id="jump-today" class="btn btn-soft btn-sm">Сегодня</button>` : ''}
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
    accent = c.trip; bg = hexToRgba(c.trip, 0.16); border = hexToRgba(c.trip, 0.45); emoji = em.trip; lbl = 'Команд.';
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

  const payPill = (cv.showPayouts && pBadges.length) ? `<div class="day-pay-pill" style="background:${hexToRgba(c.payout, 0.2)};color:${c.payout};">${pBadges[0]}</div>` : '';
  const shortBadge = (rf.isShortened && status === 'work') ? `<span class="day-short-badge" style="background:${hexToRgba(c.work, 0.18)};color:${accent};">−1ч</span>` : '';
  const opVal = isNextMonth ? (NEXT_MONTH_OPACITY[cv.nextMonthTransparency] || 0.42) : 1;

  return `
    <button class="day-cell" data-date="${ds}" data-next="${isNextMonth ? '1' : '0'}" style="background:${bg};border-color:${border};opacity:${opVal};">
      <div class="day-top">
        <span class="day-num" style="color:${status === 'off' && !rf.isHoliday ? 'var(--text-muted)' : accent};">${dayNum}</span>
        ${shortBadge}
      </div>
      ${payPill}
      <div class="day-mid">
        ${cv.showEmojis && emoji ? `<span class="day-emo">${emoji}</span>` : ''}
        ${cv.showTitle && lbl ? `<span class="day-lbl" style="color:${accent};">${lbl}</span>` : ''}
      </div>
      <div class="day-bot">
        ${timeHtml}
        ${ov.overtimeHours > 0 ? `<span class="day-ot" style="background:${hexToRgba(c.work, 0.22)};color:${c.work};">+${ov.overtimeHours}ч</span>` : ''}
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
  const addP = (ds, lbl) => { if (!payoutMap[ds]) payoutMap[ds] = []; payoutMap[ds].push(lbl); };
  const curPrefix = `${y}-${pad2(m + 1)}`;
  if (calc.advanceDate.actualStr.startsWith(curPrefix)) addP(calc.advanceDate.actualStr, 'Аванс');
  const prevM = m === 0 ? 11 : m - 1, prevY = m === 0 ? y - 1 : y;
  const prevSalDate = getResolvedPayoutDate(prevY, prevM, 'salary');
  if (prevSalDate.actualStr.startsWith(curPrefix)) addP(prevSalDate.actualStr, 'ЗП');
  calc.extras.forEach(ex => addP(ex.resolvedDate, ex.category === 'compensation' ? 'Комп.' : 'Премия'));

  let cells = '';
  for (let i = 0; i < firstDow; i++) cells += `<div></div>`;
  for (let d = 1; d <= daysInMonth; d++) cells += buildDayCellHtml(toDateStr(y, m, d), false, payoutMap);

  if (cv.showNextMonth) {
    const nextM = m === 11 ? 0 : m + 1, nextY = m === 11 ? y + 1 : y;
    const count = Math.max(1, Math.round(getDaysInMonth(nextY, nextM) * (cv.nextMonthPct || 25) / 100));
    for (let d = 1; d <= count; d++) cells += buildDayCellHtml(toDateStr(nextY, nextM, d), true, null);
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
        <span class="legend-item"><span class="legend-dot" style="background:${c.work}"></span>${em.work} ${cv.workTitle || 'Работа'}</span>
        <span class="legend-item"><span class="legend-dot" style="background:${c.custom_shift}"></span>${em.custom_shift} Полдня</span>
        <span class="legend-item"><span class="legend-dot" style="background:${c.holiday}"></span>${em.holiday} Праздник</span>
        <span class="legend-item"><span class="legend-dot" style="background:${c.trip}"></span>${em.trip} Командировка</span>
        <span class="legend-item"><span class="legend-dot" style="background:${c.comp}"></span>${em.comp} Отгул</span>
        <span class="legend-item"><span class="legend-dot" style="background:${c.unpaid}"></span>${em.unpaid} За свой счёт</span>
        <span class="legend-item"><span class="legend-dot" style="background:${c.payout}"></span>${em.payout} Выплата</span>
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
        : `<div class="day-cell" style="opacity:0.25;border-style:dashed;justify-content:center;font-size:9px;color:var(--text-muted);text-align:center;">След.<br/>скрыт</div>`
    ].join('');

    const typeRows = DAY_TYPE_META.map(item => `
      <button data-edit-type="${item.key}" class="list-item" style="border:none;width:100%;cursor:pointer;font-family:inherit;padding:9px 12px;">
        <div style="display:flex;align-items:center;gap:10px;">
          <span style="width:22px;height:22px;border-radius:50%;background:${state.colors[item.key]};display:inline-block;flex-shrink:0;"></span>
          <span style="font-size:16px;">${state.emojis[item.key] || ''}</span>
          <span class="font-bold text-sm" style="color:var(--text);">${item.label}</span>
        </div>
        <span style="color:var(--text-soft);font-size:18px;font-weight:700;">›</span>
      </button>
    `).join('');

    showModal(
      `<div class="row-between"><h3 style="margin:0;font-size:17px;font-weight:800;">🎨 Оформление</h3><button class="btn btn-ghost btn-sm" id="m-close">✕</button></div>`,
      `<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:5px;padding:10px;background:var(--surface-2);border-radius:18px;margin-bottom:12px;pointer-events:none;">${previewHtml}</div>
       <div class="stack">
         <div>
           <div class="text-xs font-bold text-muted" style="margin-bottom:6px;">Тема интерфейса</div>
           <div class="segmented">
             <button class="seg-btn ${state.theme === 'light' ? 'active' : ''}" data-ap-theme="light">☀️ Светлая</button>
             <button class="seg-btn ${state.theme === 'dark' ? 'active' : ''}" data-ap-theme="dark">🌙 Тёмная</button>
           </div>
         </div>
         <div class="field"><label>Название основной смены</label><input id="cv-title" type="text" enterkeyhint="done" class="input" value="${cv.workTitle}" placeholder="Работа, Офис" /></div>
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
      `<button id="m-done" class="btn btn-primary btn-full">Готово</button>`,
      () => {
        document.getElementById('m-close').onclick = closeModal;
        document.getElementById('m-done').onclick = closeModal;
        document.querySelectorAll('[data-ap-theme]').forEach(b => { b.onclick = () => { state.theme = b.dataset.apTheme; saveState(); applyTheme(); render(); draw(); }; });
        document.getElementById('cv-title').oninput = e => { state.cellView.workTitle = e.target.value; saveState(); render(); };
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
      }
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
       <div id="st-pill" style="display:inline-flex;align-items:center;gap:8px;padding:8px 16px;border-radius:14px;font-size:14px;font-weight:800;"><span id="st-pill-emo">${curEmoji}</span><span>${meta.label}</span></div>
     </div>
     <div class="swatch-row" style="justify-content:space-between;margin-bottom:10px;">${SWATCH_PALETTE.map(sw => `<button class="swatch" data-stsw="${sw}" style="background:${sw};"></button>`).join('')}</div>
     <div class="cp-canvas-wrap" style="margin-bottom:8px;"><canvas id="cp-sv" class="cp-sv-canvas" width="320" height="145"></canvas><div id="cp-sv-thumb" class="cp-thumb"></div></div>
     <div style="position:relative;margin-bottom:12px;"><canvas id="cp-hue" class="cp-hue-canvas" width="320" height="24"></canvas><div id="cp-hue-thumb" class="cp-thumb" style="top:50%;"></div></div>
     <div class="text-xs font-bold text-muted" style="margin-bottom:5px;">Выбери смайлик или введи свой</div>
     <div class="emoji-grid" style="margin-bottom:8px;">${CURATED_EMOJIS.map(e => `<button class="emoji-chip ${curEmoji === e ? 'active' : ''}" data-stemo="${e}">${e}</button>`).join('')}</div>
     <input id="st-custom-emo" type="text" enterkeyhint="done" class="input" value="${curEmoji}" placeholder="Свой смайлик..." style="padding:8px 12px;" />`,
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
  const calc = calculateMonth(y, m);
  const monthKey = `${y}-${pad2(m + 1)}`;
  const rec = state.actualReceived[monthKey] || { advance: '', salary: '' };
  const isNet = mode === 'net';
  const ndflMult = isNet ? (1 - (Number(state.settings.ndflRate) || 13) / 100) : 1;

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
    ${renderMonthBar()}

    <div class="segmented">
      <button class="seg-btn ${isNet ? 'active' : ''}" data-money-mode="net">На руки</button>
      <button class="seg-btn ${!isNet ? 'active' : ''}" data-money-mode="pretax">До НДФЛ</button>
    </div>

    <div class="hero-card">
      <div class="row-between">
        <span class="text-xs" style="opacity:0.88;">Итого за ${MONTH_NAMES[m].toLowerCase()} (${isNet ? 'на руки' : 'до НДФЛ'})</span>
        <span style="font-size:10px;font-weight:700;background:rgba(255,255,255,0.18);padding:2px 8px;border-radius:999px;">НДФЛ ${state.settings.ndflRate}%</span>
      </div>
      <div class="hero-amount">${formatMoney(isNet ? calc.totalNet : calc.totalPreTax)}</div>
      <div class="hero-sub">${isNet ? `${formatMoney(calc.totalPreTax)} до вычета НДФЛ` : `${formatMoney(calc.totalNet)} на руки`}</div>
      <div class="hero-grid">
        <div><div class="text-xs" style="opacity:0.78;">Аванс (${formatRuDate(calc.advanceDate.actualStr)})</div><div class="font-bold" style="margin-top:2px;">${formatMoney(isNet ? calc.advanceNet : calc.advancePreTax)}</div></div>
        <div><div class="text-xs" style="opacity:0.78;">ЗП (${formatRuDate(calc.salaryDate.actualStr)})</div><div class="font-bold" style="margin-top:2px;">${formatMoney(isNet ? calc.salaryNet : calc.salaryPreTax)}</div></div>
      </div>
    </div>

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

    <!-- Выплаты -->
    <div class="card stack">
      <div class="card-title" style="margin-bottom:0;"><span class="title-left">Выплаты <button class="help-btn" data-help="payout_scheme">?</button></span></div>
      <div class="list-item">
        <div>
          <div class="font-bold">1. Аванс • ${formatRuDate(calc.advanceDate.actualStr)}</div>
          <div class="text-xs text-muted">${calc.advanceDate.manual ? `Вручную (${calc.advanceDate.reason})` : (calc.advanceDate.shifted ? `Перенос с ${formatRuDate(calc.advanceDate.originalStr)}` : (state.settings.advanceMode === 'days' ? 'За 1–15 число' : (state.settings.advanceMode === 'percent' ? `${state.settings.advancePercent}% оклада` : 'Фикс. сумма')))}</div>
        </div>
        <div style="text-align:right;">
          <div class="font-extrabold text-primary">${formatMoney(isNet ? calc.advanceNet : calc.advancePreTax)}</div>
          <button data-edit-payout="advance" class="btn btn-soft btn-sm" style="margin-top:4px;">Изменить дату</button>
        </div>
      </div>
      <div class="list-item">
        <div>
          <div class="font-bold">2. Зарплата • ${formatRuDate(calc.salaryDate.actualStr)}</div>
          <div class="text-xs text-muted">${calc.salaryDate.manual ? `Вручную (${calc.salaryDate.reason})` : (calc.salaryDate.shifted ? `Перенос с ${formatRuDate(calc.salaryDate.originalStr)}` : 'Остаток + доплаты')}</div>
        </div>
        <div style="text-align:right;">
          <div class="font-extrabold text-emerald">${formatMoney(isNet ? calc.salaryNet : calc.salaryPreTax)}</div>
          <button data-edit-payout="salary" class="btn btn-soft btn-sm" style="margin-top:4px;">Изменить дату</button>
        </div>
      </div>
    </div>

    <!-- Детализация -->
    <div class="card stack" style="gap:8px;">
      <div class="card-title" style="margin-bottom:2px;">Детализация расчёта</div>
      <div class="row-between text-sm"><span class="text-muted">Базовый оклад / ставка</span><span class="font-bold">${formatMoney(calc.basePayPreTax * ndflMult)}</span></div>
      ${calc.customShiftAdjPreTax !== 0 ? `<div class="row-between text-sm"><span class="text-primary">Неполные / свои смены (${calc.customShiftCount} дн.)</span><span class="font-bold ${calc.customShiftAdjPreTax > 0 ? 'text-emerald' : 'text-amber'}">${calc.customShiftAdjPreTax > 0 ? '+' : ''}${formatMoney(calc.customShiftAdjPreTax * ndflMult)}</span></div>` : ''}
      ${calc.unpaidDays > 0 ? `<div class="row-between text-sm"><span class="text-amber">За свой счёт (${calc.unpaidDays} дн.)</span><span class="font-bold text-amber">−${formatMoney(calc.unpaidDedPreTax * ndflMult)}</span></div>` : ''}
      ${calc.vacationCalDays > 0 ? `<div class="row-between text-sm"><span class="text-muted">Отпуск: вычет (${calc.vacationMissedWorkDays} раб. дн.)</span><span class="font-bold text-rose">−${formatMoney(calc.vacationDedPreTax * ndflMult)}</span></div><div class="row-between text-sm"><span class="text-emerald">Отпускные (оценка, ${calc.vacationCalDays} дн.)</span><span class="font-bold text-emerald">+${formatMoney(calc.vacationPayPreTax * ndflMult)}</span></div>` : ''}
      ${calc.sickCalDays > 0 ? `<div class="row-between text-sm"><span class="text-muted">Больничный: вычет (${calc.sickMissedWorkDays} раб. дн.)</span><span class="font-bold text-rose">−${formatMoney(calc.sickDedPreTax * ndflMult)}</span></div><div class="row-between text-sm"><span class="text-emerald">Больничный (оценка 80%, ${calc.sickCalDays} дн.)</span><span class="font-bold text-emerald">+${formatMoney(calc.sickPayPreTax * ndflMult)}</span></div>` : ''}
      ${calc.compUsed > 0 ? `<div class="row-between text-xs text-muted" style="background:var(--surface-2);padding:7px 10px;border-radius:10px;"><span>Отгулы (${calc.compUsed} дн.)</span><span class="font-bold text-emerald">Оклад не уменьшается (ТК РФ)</span></div>` : ''}
      ${calc.weekendWorkPreTax > 0 ? `<div class="row-between text-sm"><span class="text-muted">Выходы в выходные</span><span class="font-bold text-emerald">+${formatMoney(calc.weekendWorkPreTax * ndflMult)}</span></div>` : ''}
      ${calc.tripDays > 0 ? `<div class="row-between text-sm"><span class="text-muted">Командировочные суточные (${calc.tripDays} дн.)</span><span class="font-bold text-emerald">+${formatMoney(calc.tripAllowanceFree + calc.tripAllowanceTaxable * ndflMult)}</span></div>` : ''}
    </div>

    <!-- Переработки -->
    <div class="card stack">
      <div class="card-title" style="margin-bottom:0;"><span class="title-left">Переработки <button class="help-btn" data-help="overtime">?</button></span><span class="text-xs font-extrabold text-primary">${calc.overtimeHours} ч</span></div>
      ${calc.overtimeList.length ? `
        <div class="list-item" style="flex-direction:column;align-items:stretch;gap:4px;">
          <div class="row-between text-xs text-muted"><span>Ставка часа: ${formatMoney(calc.hourlyRatePreTax)}</span><span>${calc.overtimeH15 > 0 ? `×1.5: ${calc.overtimeH15}ч ` : ''}${calc.overtimeH20 > 0 ? `×2.0: ${calc.overtimeH20}ч` : ''}</span></div>
          <div class="row-between"><span class="text-sm font-bold">Итого доплата</span><span class="font-extrabold text-emerald">+${formatMoney(isNet ? calc.overtimeNet : calc.overtimePreTax)}</span></div>
        </div>
        ${calc.overtimeList.map(o => `<button data-open-day="${o.date}" class="list-item" style="border:none;width:100%;cursor:pointer;font-family:inherit;text-align:left;"><div><div class="text-sm font-bold" style="color:var(--text);">${formatRuDate(o.date)} • +${o.hours} ч</div><div class="text-xs text-muted">${o.formula}</div></div><span class="font-bold text-primary">+${formatMoney(isNet ? o.net : o.preTax)}</span></button>`).join('')}
      ` : `<div class="text-xs text-muted" style="text-align:center;">Переработок нет. Нажми на день в календаре, чтобы внести часы.</div>`}
    </div>

    <!-- Премии и компенсации (PRO) -->
    <div class="card stack">
      <div class="card-title" style="margin-bottom:0;">
        <span>Премии и компенсации${!isPro() ? '<span class="pro-badge">PRO</span>' : ''}</span>
        <button id="btn-add-extra" class="btn btn-soft btn-sm">+ Добавить</button>
      </div>
      ${calc.extras.length ? calc.extras.map(ex => {
        const taxLbl = ex.taxMode === 'none' ? 'без НДФЛ' : (ex.taxMode === 'partial' ? `част. НДФЛ (без налога ${formatMoney(ex.taxFree)})` : 'с НДФЛ');
        const prLbl = ex.ratio < 0.999 ? ` • пересчёт ${Math.round(ex.ratio * 100)}%` : '';
        return `
          <div class="list-item">
            <div>
              <div class="font-bold text-sm">${ex.label}${ex.comment ? ` — ${ex.comment}` : ''}</div>
              <div class="text-xs text-muted">${formatRuDate(ex.resolvedDate)} • ${taxLbl}${prLbl}</div>
            </div>
            <div style="display:flex;align-items:center;gap:8px;">
              <span class="font-bold text-emerald">+${formatMoney(isNet ? ex.net : ex.preTax)}</span>
              <button data-del-extra="${ex.id}" class="btn btn-danger btn-sm">✕</button>
            </div>
          </div>
        `;
      }).join('') : `<div class="text-xs text-muted" style="text-align:center;">В этом месяце нет премий или компенсаций.</div>`}
    </div>

    <!-- Двойная сверка План / Факт (через NumPad!) -->
    <div class="card stack">
      <div class="card-title" style="margin-bottom:0;">
        <span class="title-left">Сверка План / Факт <button class="help-btn" data-help="reconciliation">?</button>${!isPro() ? '<span class="pro-badge">PRO</span>' : ''}</span>
        ${diffBadge(totalDiff)}
      </div>
      <div class="list-item" style="flex-direction:column;align-items:stretch;gap:6px;">
        <div class="row-between"><span class="text-xs font-bold">1. Аванс (план: ${formatMoney(calc.advanceNet)})</span>${diffBadge(advDiff)}</div>
        <button id="rec-adv-btn" class="num-field" style="background:var(--surface);">
          <span>${advFact !== null ? advFact.toLocaleString('ru-RU') : 'Ввести факт аванса'}</span><span class="nf-unit">₽</span>
        </button>
      </div>
      <div class="list-item" style="flex-direction:column;align-items:stretch;gap:6px;">
        <div class="row-between"><span class="text-xs font-bold">2. Зарплата (план: ${formatMoney(calc.salaryNet)})</span>${diffBadge(salDiff)}</div>
        <button id="rec-sal-btn" class="num-field" style="background:var(--surface);">
          <span>${salFact !== null ? salFact.toLocaleString('ru-RU') : 'Ввести факт ЗП'}</span><span class="nf-unit">₽</span>
        </button>
      </div>
    </div>
  `;
}

function openExtraPayoutModal() {
  let category = 'bonus'; // 'bonus' | 'compensation' | 'other'
  let recurrence = 'once'; // 'once' | 'monthly' | 'quarterly' | 'annual'
  let amountVal = 15000, inputMode = 'pretax';
  let taxMode = 'full'; // 'full' | 'none' | 'partial'
  let nonTaxablePart = 5000;
  let prorateByAbsence = false;
  let comment = '';
  let dateVal = toDateStr(state.viewYear, state.viewMonth, 15);

  const draw = () => {
    const ndflRate = (Number(state.settings.ndflRate) || 13) / 100;
    const taxablePart = Math.max(0, amountVal - nonTaxablePart);
    const partialNdfl = inputMode === 'net' ? (taxablePart / (1 - ndflRate) - taxablePart) : (taxablePart * ndflRate);
    const partialNet = inputMode === 'net' ? amountVal : (nonTaxablePart + taxablePart - partialNdfl);

    const head = `<div class="row-between"><h3 style="margin:0;font-size:17px;font-weight:800;">💰 Выплата / Премия</h3><button class="btn btn-ghost btn-sm" id="m-close">✕</button></div>`;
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
          <div class="grid-4">
            ${[['once','Разовая'],['monthly','Ежемес.'],['quarterly','Кварт.'],['annual','Годовая']].map(([v,l]) => `<button data-epr="${v}" class="btn btn-sm ${recurrence === v ? 'btn-primary' : 'btn-ghost'}" style="padding:8px 2px;">${l}</button>`).join('')}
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
            <span class="text-xs font-bold text-muted">Налогообложение (НДФЛ ${state.settings.ndflRate}%)</span>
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
            <div class="text-xs text-muted">НДФЛ: <strong>${formatMoney(partialNdfl)}</strong> • На руки: <strong class="text-emerald">${formatMoney(partialNet)}</strong></div>
          </div>
        ` : ''}

        ${category === 'bonus' ? `
          <div class="switch-row" id="ep-prorate">
            <span class="title-left text-xs font-bold">Уменьшать при БС, отпуске и больничном <button class="help-btn" data-help="bonus_prorate">?</button></span>
            <div class="switch ${prorateByAbsence ? 'on' : ''}"></div>
          </div>
        ` : ''}

        <div class="field"><label>Комментарий</label><input id="ep-com" type="text" enterkeyhint="done" class="input" value="${comment}" placeholder="Например, за 4 квартал" /></div>

        <!-- Дата внизу формы -->
        <div class="field"><label>Дата выплаты</label><button id="ep-date-btn" class="picker-btn"><span>${formatRuDateFull(dateVal)}</span><span>📅</span></button></div>
      </div>
    `;
    const foot = `<button id="ep-save" class="btn btn-primary btn-full">Добавить выплату</button>`;

    showModal(head, body, foot, () => {
      const sync = () => { comment = document.getElementById('ep-com').value; };
      document.getElementById('m-close').onclick = closeModal;
      document.querySelectorAll('#modal-sheet [data-help]').forEach(b => { b.onclick = e => { e.stopPropagation(); openHelp(b.dataset.help); }; });
      document.querySelectorAll('[data-epc]').forEach(b => {
        b.onclick = () => { sync(); category = b.dataset.epc; if (category === 'compensation' && taxMode === 'full') taxMode = 'none'; draw(); };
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
      document.getElementById('ep-save').onclick = () => {
        sync();
        if (!amountVal || amountVal <= 0) { showToast('Укажи сумму больше 0'); return; }
        const catLbl = category === 'bonus' ? 'Премия' : (category === 'compensation' ? 'Компенсация' : 'Выплата');
        state.extraPayouts.push({
          id: 'ep_' + Date.now(), category, label: catLbl, date: dateVal, amount: amountVal,
          inputMode, taxMode, nonTaxablePart: taxMode === 'partial' ? nonTaxablePart : 0,
          recurrence, prorateByAbsence: category === 'bonus' ? prorateByAbsence : false, comment: comment.trim()
        });
        saveState(); closeModal(); render(); showToast('Выплата добавлена');
      };
    });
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
         <div class="field"><label>Причина (необязательно)</label><input id="po-reason" type="text" enterkeyhint="done" class="input" value="${reason}" placeholder="Перенос бухгалтерией" /></div>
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
  const { viewYear: y, viewMonth: m, moneyDisplayMode: mode } = state;
  const calc = calculateMonth(y, m);
  const isNet = mode === 'net';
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
    ${renderMonthBar()}

    <!-- Перенесённый из Календаря блок «Итоги месяца» -->
    <div class="card stack" style="gap:10px;">
      <div class="row-between">
        <span class="card-title" style="margin:0;">Итоги • ${MONTH_NAMES[m]} ${y}</span>
        <div class="segmented" style="width:166px;padding:3px;">
          <button class="seg-btn ${isNet ? 'active' : ''}" data-money-mode="net" style="padding:4px 6px;font-size:11px;">На руки</button>
          <button class="seg-btn ${!isNet ? 'active' : ''}" data-money-mode="pretax" style="padding:4px 6px;font-size:11px;">До НДФЛ</button>
        </div>
      </div>

      <div class="grid-2">
        <div class="list-item" style="flex-direction:column;align-items:flex-start;gap:2px;">
          <span class="text-xs text-muted">Итого (${isNet ? 'на руки' : 'до НДФЛ'})</span>
          <span class="font-extrabold text-emerald" style="font-size:19px;">${formatMoney(isNet ? calc.totalNet : calc.totalPreTax)}</span>
        </div>
        <div class="list-item" style="flex-direction:column;align-items:flex-start;gap:2px;">
          <div class="row-between" style="width:100%;">
            <span class="text-xs text-muted">Часы / Норма</span>
            <button class="help-btn" data-help="hours_norm">?</button>
          </div>
          <span class="font-extrabold" style="font-size:17px;">${hoursToCleanStr(calc.workedHours)} / ${calc.rfNormHours}ч</span>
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
    </div>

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
                    <div class="text-sm font-bold">${formatRuDate(item.earnedDate)} — ${item.reason}</div>
                    <div class="text-xs text-muted">${isUsed ? `Использован: ${formatRuDateFull(item.usedDate)}` : `Использовать до: ${expDate}`}</div>
                  </div>
                  <span style="font-size:10px;font-weight:800;padding:3px 8px;border-radius:999px;background:${isUsed ? 'var(--border)' : 'var(--emerald-soft)'};color:${isUsed ? 'var(--text-muted)' : 'var(--emerald)'};">${isUsed ? 'Использован' : 'Доступен'}</span>
                </div>
                <div style="display:flex;gap:6px;">
                  ${isUsed ? `<button data-return-comp="${item.id}" class="btn btn-ghost btn-sm" style="flex:1;">↩ Вернуть в копилку</button>` : `<button data-place-comp="${item.id}" class="btn btn-emerald btn-sm" style="flex:1;">📅 Поставить в календарь</button>`}
                  <button data-edit-comp="${item.id}" class="btn btn-soft btn-sm">✎</button>
                  <button data-del-comp="${item.id}" class="btn btn-danger btn-sm">✕</button>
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
          <div class="card-title" style="margin-bottom:2px;"><span class="title-left">Командировки <button class="help-btn" data-help="business_trip">?</button>${!isPro() ? '<span class="pro-badge">PRO</span>' : ''}</span></div>
          <div class="text-xs text-muted">Поездок: ${trips.length} • Суточные: ${formatMoney(totalAllowance)}</div>
        </div>
        <button id="btn-quick-trip" class="btn btn-soft btn-sm">+ Добавить поездку</button>
      </div>
      ${trips.length ? trips.map(t => `
        <div class="list-item" style="flex-direction:column;align-items:stretch;gap:4px;">
          <div class="row-between"><span class="font-bold">${state.emojis.trip} ${t.city}</span><span class="text-xs font-bold text-primary">${t.days.length} дн.</span></div>
          <div class="row-between text-xs text-muted"><span>${formatRuDate(t.startDate)} — ${formatRuDate(t.endDate)}</span><span class="font-bold text-emerald">Суточные: ${formatMoney(t.allowance)}</span></div>
        </div>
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
      ${absList.map(a => `<div class="row-between text-xs" style="padding:5px 2px;border-top:1px solid var(--border);"><span><strong>${formatRuDate(a.date)}</strong> • ${a.status === 'vacation' ? 'Отпуск' : (a.status === 'sick' ? 'Больничный' : 'За свой счёт')}${a.note ? ` (${a.note})` : ''}</span><span class="font-bold text-amber">−${formatMoney(a.costNet)}</span></div>`).join('')}
    </div>
  `;
}

// Выделенное окно «✈️ Новая командировка» (только поля командировки, даты внизу!)
function openTripOnlyModal() {
  let city = '', allowance = state.settings.tripDailyAllowance || 700;
  let weekendPay = 'standard'; // 'standard' | '2x'
  let d1Val = toDateStr(state.viewYear, state.viewMonth, 10);
  let d2Val = toDateStr(state.viewYear, state.viewMonth, 12);

  const draw = () => {
    const d1 = parseDateStr(d1Val), d2 = parseDateStr(d2Val);
    const days = Math.max(1, Math.round(Math.abs(d2 - d1) / 86400000) + 1);
    const totalAllow = days * allowance;
    const taxableAbove700 = Math.max(0, allowance - 700) * days;

    showModal(
      `<div class="row-between"><h3 style="margin:0;font-size:17px;font-weight:800;">✈️ Новая командировка</h3><button class="btn btn-ghost btn-sm" id="m-close">✕</button></div>`,
      `<div class="stack">
         <div class="field"><label>Город / цель поездки</label><input id="tr-city" type="text" enterkeyhint="done" class="input" value="${city}" placeholder="Например, Санкт-Петербург" /></div>
         <div class="field"><label>Суточные в день</label><button id="tr-allow-btn" class="num-field"><span>${allowance.toLocaleString('ru-RU')}</span><span class="nf-unit">₽/день</span></button></div>
         <div class="text-xs text-muted" style="padding:8px 10px;border-radius:12px;background:var(--surface-2);">
           Итого суточные за ${days} дн.: <strong class="text-emerald">${formatMoney(totalAllow)}</strong>
           ${taxableAbove700 > 0 ? `<br/>Сверх 700 ₽/день (${formatMoney(taxableAbove700)}) облагается НДФЛ ${state.settings.ndflRate}%.` : '<br/>До 700 ₽/день НДФЛ не облагается.'}
         </div>
         <div>
           <div class="text-xs font-bold text-muted" style="margin-bottom:6px;">Выходные дни в командировке</div>
           <div class="segmented">
             <button class="seg-btn ${weekendPay === 'standard' ? 'active' : ''}" data-trwp="standard">Только суточные</button>
             <button class="seg-btn ${weekendPay === '2x' ? 'active' : ''}" data-trwp="2x">Работа (2× оплата)</button>
           </div>
         </div>
         <div class="grid-2">
           <div class="field"><label>С даты</label><button id="tr-d1" class="picker-btn"><span>${formatRuDate(d1Val)}</span><span>📅</span></button></div>
           <div class="field"><label>По дату</label><button id="tr-d2" class="picker-btn"><span>${formatRuDate(d2Val)}</span><span>📅</span></button></div>
         </div>
       </div>`,
      `<button id="tr-save" class="btn btn-primary btn-full">Сохранить командировку</button>`,
      () => {
        const sync = () => { city = document.getElementById('tr-city').value; };
        document.getElementById('m-close').onclick = closeModal;
        document.getElementById('tr-allow-btn').onclick = () => { sync(); openNumPad({ title: 'Суточные', unit: '₽/день', value: allowance, onConfirm: v => { allowance = v; draw(); } }); };
        document.querySelectorAll('[data-trwp]').forEach(b => { b.onclick = () => { sync(); weekendPay = b.dataset.trwp; draw(); }; });
        document.getElementById('tr-d1').onclick = () => { sync(); openDatePicker(d1Val, 'Начало командировки', v => { d1Val = v; if (d2Val < v) d2Val = v; draw(); }); };
        document.getElementById('tr-d2').onclick = () => { sync(); openDatePicker(d2Val, 'Конец командировки', v => { d2Val = v; draw(); }); };
        document.getElementById('tr-save').onclick = () => {
          sync();
          const sD = parseDateStr(d1Val), eD = parseDateStr(d2Val);
          const from = sD <= eD ? sD : eD, to = sD <= eD ? eD : sD;
          let cur = new Date(from), cnt = 0;
          while (cur <= to && cnt < 62) {
            const ds = toDateStr(cur.getFullYear(), cur.getMonth(), cur.getDate());
            state.overrides[ds] = { status: 'trip', tripCity: city.trim() || 'Командировка', tripAllowance: allowance, tripWeekendPay: weekendPay };
            cur.setDate(cur.getDate() + 1); cnt++;
          }
          saveState(); closeModal(); render(); showToast(`Командировка сохранена (${cnt} дн.)`);
        };
      }
    );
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
  const ndflRate = (Number(state.settings.ndflRate) || 13) / 100;
  const planInfo = getDayTimeInfo(dateStr, rf);

  let selStatus = isPeriod ? 'vacation' : (ov.status || 'default');
  let d1Val = dateStr, d2Val = dateStr;
  let tripCity = ov.tripCity || '', tripAllowance = ov.tripAllowance ?? state.settings.tripDailyAllowance;
  let weekendHours = ov.weekendHours || Math.round(planInfo.netHours * 100) / 100;
  let weekendPayMode = ov.weekendPayMode || '2x';
  let overtimeHours = Number(ov.overtimeHours) || 0, overtimeRule = ov.overtimeRule || 'tk';
  let note = ov.note || '';
  // Custom / partial shift state
  let csName = ov.customName || 'Полдня';
  let csStart = ov.customStart || '08:00', csEnd = ov.customEnd || '12:00', csLunch = Number(ov.customLunch) || 0;
  let csPayMode = ov.customPayMode || 'prorate'; // 'prorate' | 'full'
  let csColor = ov.customColor || state.colors.custom_shift, csEmoji = ov.customEmoji || state.emojis.custom_shift;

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
    const csDiffPreTax = csPayMode === 'full' ? 0 : (csNetH - (isScheduledWorkDay(dateStr) ? planInfo.netHours : 0)) * mCalc.hourlyRatePreTax;

    const btnDefs = [
      { v: 'default', l: 'По графику', col: c.work, emo: em.work },
      { v: 'custom_shift', l: 'Неполная / своя', col: c.custom_shift, emo: em.custom_shift },
      { v: 'off', l: 'Выходной', col: c.holiday, emo: em.off },
      { v: 'trip', l: 'Командировка', col: c.trip, emo: em.trip },
      { v: 'comp', l: 'Отгул', col: c.comp, emo: em.comp },
      { v: 'unpaid', l: 'За свой счёт', col: c.unpaid, emo: em.unpaid },
      { v: 'vacation', l: 'Отпуск', col: c.vacation, emo: em.vacation },
      { v: 'sick', l: 'Больничный', col: c.sick, emo: em.sick },
      { v: 'weekend_work', l: 'Выход в вых.', col: c.weekend_work, emo: em.weekend_work }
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
            return `<button data-ms="${b.v}" class="btn btn-sm" style="justify-content:flex-start;padding:9px 10px;font-size:12px;${style}">${b.emo} ${b.l}</button>`;
          }).join('')}
        </div>

        ${selStatus === 'custom_shift' ? `
          <div class="stack" style="padding:11px;border-radius:16px;background:var(--surface-2);">
            <div class="text-xs font-bold text-muted">Готовые варианты смен</div>
            <div style="display:flex;flex-wrap:wrap;gap:6px;">
              ${state.shiftTemplates.map(t => `<button data-tpl="${t.id}" class="btn btn-soft btn-sm">${t.emoji} ${t.name}</button>`).join('')}
            </div>
            <div class="field"><label>Название в календаре</label><input id="cs-name" type="text" enterkeyhint="done" class="input" value="${csName}" style="background:var(--surface);" /></div>
            <div class="grid-3">
              <div class="field"><label>С</label><button id="cs-st" class="picker-btn" style="background:var(--surface);"><span>${csStart}</span><span>🕒</span></button></div>
              <div class="field"><label>До</label><button id="cs-en" class="picker-btn" style="background:var(--surface);"><span>${csEnd}</span><span>🕒</span></button></div>
              <div class="field"><label>Обед</label><button id="cs-lu" class="num-field" style="background:var(--surface);"><span>${csLunch}</span><span class="nf-unit">м</span></button></div>
            </div>
            <div>
              <div class="row-between" style="margin-bottom:6px;"><span class="text-xs font-bold text-muted">Влияние на ЗП</span><button class="help-btn" data-help="custom_shift">?</button></div>
              <div class="segmented" style="background:var(--surface);">
                <button class="seg-btn ${csPayMode === 'prorate' ? 'active' : ''}" data-cspm="prorate">Пересчитать по часам</button>
                <button class="seg-btn ${csPayMode === 'full' ? 'active' : ''}" data-cspm="full">Без вычета</button>
              </div>
            </div>
            <div class="text-xs" style="padding:8px 10px;border-radius:12px;background:var(--surface);border:1px solid var(--border);">
              <strong>${minsToSpacedStr(csNetMins)}</strong> из ${minsToSpacedStr(planInfo.netMins)} • Пересчёт: <strong class="${csDiffPreTax < 0 ? 'text-amber' : 'text-emerald'}">${csDiffPreTax > 0 ? '+' : ''}${formatMoney(csDiffPreTax)}</strong> до НДФЛ
            </div>
            <button id="cs-save-tpl" class="btn btn-ghost btn-sm" style="background:var(--surface);">+ Сохранить как свой шаблон</button>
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
              ${compMode === 'bank' ? `<div class="stack" style="gap:5px;">${availBank.map(co => `<button data-coid="${co.id}" class="btn btn-sm ${selectedCompId === co.id ? 'btn-primary' : 'btn-ghost'}" style="justify-content:flex-start;background:${selectedCompId === co.id ? 'var(--primary)' : 'var(--surface)'};">${formatRuDate(co.earnedDate)} — ${co.reason}</button>`).join('')}</div>` : ''}
            ` : ''}
            <div class="field"><label>Заметка / причина отгула</label><input id="m-note" type="text" enterkeyhint="done" class="input" value="${note}" placeholder="Например: за дежурство" style="background:var(--surface);" /></div>
          </div>
        ` : ''}

        ${selStatus === 'trip' ? `
          <div class="stack" style="padding:11px;border-radius:16px;background:var(--surface-2);">
            <div class="field"><label>Город / цель поездки</label><input id="m-tcity" type="text" enterkeyhint="done" class="input" value="${tripCity}" placeholder="Например, Казань" style="background:var(--surface);" /></div>
            <div class="field"><label>Суточные</label><button id="m-tallow-btn" class="num-field" style="background:var(--surface);"><span>${tripAllowance}</span><span class="nf-unit">₽/день</span></button></div>
          </div>
        ` : ''}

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
              <div class="field"><label>Заметка</label><input id="m-note" type="text" enterkeyhint="done" class="input" value="${note}" placeholder="Комментарий" style="background:var(--surface);" /></div>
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
        <button id="m-save" class="btn btn-primary" style="flex:1;">Сохранить</button>
        ${(!isPeriod && state.overrides[dateStr]) ? `<button id="m-clear" class="btn btn-danger">Сброс</button>` : ''}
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
          if (t) { csName = t.name; csStart = t.start; csEnd = t.end; csLunch = t.lunch; csPayMode = t.payMode || 'prorate'; csColor = t.color; csEmoji = t.emoji; draw(); }
        };
      });

      const csSt = document.getElementById('cs-st'), csEn = document.getElementById('cs-en'), csLu = document.getElementById('cs-lu'), csSaveTpl = document.getElementById('cs-save-tpl');
      if (csSt) csSt.onclick = () => { syncInputs(); openTimePicker(csStart, 'Начало смены', v => { csStart = v; draw(); }); };
      if (csEn) csEn.onclick = () => { syncInputs(); openTimePicker(csEnd, 'Конец смены', v => { csEnd = v; draw(); }); };
      if (csLu) csLu.onclick = () => { syncInputs(); openNumPad({ title: 'Обед', unit: 'мин', value: csLunch, max: 240, onConfirm: v => { csLunch = v; draw(); } }); };
      if (csSaveTpl) csSaveTpl.onclick = () => {
        syncInputs();
        state.shiftTemplates.push({ id: 'tpl_' + Date.now(), name: csName.trim() || 'Своя смена', start: csStart, end: csEnd, lunch: csLunch, color: csColor, emoji: csEmoji, payMode: csPayMode });
        saveState(); draw(); showToast('Шаблон смены сохранён');
      };
      document.querySelectorAll('[data-cspm]').forEach(b => { b.onclick = () => { syncInputs(); csPayMode = b.dataset.cspm; draw(); }; });

      const tAllowBtn = document.getElementById('m-tallow-btn');
      if (tAllowBtn) tAllowBtn.onclick = () => { syncInputs(); openNumPad({ title: 'Суточные', unit: '₽/день', value: tripAllowance, onConfirm: v => { tripAllowance = v; draw(); } }); };
      const wHrsBtn = document.getElementById('m-whrs-btn');
      if (wHrsBtn) wHrsBtn.onclick = () => { syncInputs(); openNumPad({ title: 'Часов отработано', unit: 'ч', value: weekendHours, allowDecimal: true, max: 24, onConfirm: v => { weekendHours = v; draw(); } }); };
      const otBtn = document.getElementById('m-ot-btn');
      if (otBtn) otBtn.onclick = () => { syncInputs(); openNumPad({ title: 'Часы переработки', unit: 'ч', value: overtimeHours, allowDecimal: true, max: 16, onConfirm: v => { overtimeHours = v; draw(); } }); };

      document.querySelectorAll('[data-cmode]').forEach(b => { b.onclick = () => { syncInputs(); compMode = b.dataset.cmode; draw(); }; });
      document.querySelectorAll('[data-coid]').forEach(b => { b.onclick = () => { syncInputs(); selectedCompId = b.dataset.coid; draw(); }; });
      document.querySelectorAll('[data-wmode]').forEach(b => { b.onclick = () => { syncInputs(); weekendPayMode = b.dataset.wmode; draw(); }; });
      document.querySelectorAll('[data-otr]').forEach(b => { b.onclick = () => { syncInputs(); overtimeRule = b.dataset.otr; draw(); }; });

      const bD1 = document.getElementById('m-d1-btn'), bD2 = document.getElementById('m-d2-btn');
      if (bD1) bD1.onclick = () => { syncInputs(); openDatePicker(d1Val, 'Начало периода', v => { d1Val = v; if (d2Val < v) d2Val = v; draw(); }); };
      if (bD2) bD2.onclick = () => { syncInputs(); openDatePicker(d2Val, 'Конец периода', v => { d2Val = v; draw(); }); };

      const clr = document.getElementById('m-clear');
      if (clr) clr.onclick = () => {
        releaseCompOffFromDate(dateStr); syncCompOffForWeekendWork(dateStr, false);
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
          if (prevOv.status === 'comp' && selStatus !== 'comp') releaseCompOffFromDate(ds);
          if (prevOv.status === 'weekend_work' && prevOv.weekendPayMode === '1x_comp' && !(selStatus === 'weekend_work' && weekendPayMode === '1x_comp')) syncCompOffForWeekendWork(ds, false);

          if (selStatus === 'default' && ot === 0 && !nText) {
            delete state.overrides[ds];
          } else {
            const entry = { status: selStatus === 'default' ? undefined : selStatus, overtimeHours: ot, overtimeRule, note: nText };
            if (selStatus === 'custom_shift') {
              entry.customName = csName.trim() || 'Полдня'; entry.customStart = csStart; entry.customEnd = csEnd;
              entry.customLunch = csLunch; entry.customPayMode = csPayMode; entry.customColor = csColor; entry.customEmoji = csEmoji;
            }
            if (selStatus === 'trip') { entry.tripCity = tripCity.trim() || 'Командировка'; entry.tripAllowance = Number(tripAllowance) || 0; }
            if (selStatus === 'weekend_work') {
              entry.weekendHours = Number(weekendHours) || 8; entry.weekendPayMode = weekendPayMode;
              if (weekendPayMode === '1x_comp') syncCompOffForWeekendWork(ds, true, nText);
            }
            if (selStatus === 'comp') assignCompOffToDate(ds, compMode === 'bank' ? selectedCompId : null, nText, compMode === 'manual');
            state.overrides[ds] = entry;
          }
          cur.setDate(cur.getDate() + 1); cnt++;
        }
        saveState(); closeModal(); render(); showToast(cnt > 1 ? `Сохранено дней: ${cnt}` : 'Сохранено');
      };
    });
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
         <div class="field"><label>Заметка / повод</label><input id="co-reason" type="text" enterkeyhint="done" class="input" value="${reason}" placeholder="Например: дежурство в субботу" /></div>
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
  let weekTotalMins = 0;
  for (let dow = 1; dow <= 5; dow++) {
    const ov = s.weekdayOverrides?.[dow];
    const st = ov ? ov.start : s.workStart, en = ov ? ov.end : s.workEnd;
    const lu = ov ? (Number(ov.lunch) || 0) : (Number(s.lunchMinutes) || 0);
    weekTotalMins += Math.max(60, getShiftSpanMins(st, en) - lu);
  }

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
        <div class="field"><label>Обед</label><button id="s-lunch-btn" class="num-field"><span>${s.lunchMinutes}</span><span class="nf-unit">м</span></button></div>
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
      <div class="card-title" style="margin-bottom:0;">Варианты неполных смен</div>
      ${state.shiftTemplates.map(t => `
        <div class="list-item" style="padding:9px 12px;">
          <div>
            <div class="text-sm font-bold">${t.emoji} ${t.name}</div>
            <div class="text-xs text-muted">${t.start}–${t.end} • обед ${t.lunch}м • ${t.payMode === 'full' ? 'без вычета' : 'пересчёт по часам'}</div>
          </div>
          <button data-del-tpl="${t.id}" class="btn btn-danger btn-sm">✕</button>
        </div>
      `).join('')}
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
        ${s.inputMode === 'pretax' ? `<div class="field"><label>НДФЛ</label><button id="s-ndfl-btn" class="num-field"><span>${s.ndflRate}</span><span class="nf-unit">%</span></button></div>` : ''}
      </div>

      <div>
        <div class="text-xs font-bold text-muted" style="margin-bottom:6px;">Схема выплат аванса</div>
        <div class="segmented segmented-3">
          <button class="seg-btn ${s.advanceMode === 'days' ? 'active' : ''}" data-advmode="days">По дням</button>
          <button class="seg-btn ${s.advanceMode === 'percent' ? 'active' : ''}" data-advmode="percent">Процент</button>
          <button class="seg-btn ${s.advanceMode === 'fixed' ? 'active' : ''}" data-advmode="fixed">Фикс. ₽</button>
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
    </div>

    <!-- Тариф Free / PRO -->
    <div class="card stack">
      <div class="row-between">
        <div><div class="card-title" style="margin-bottom:2px;">Тариф и доступ</div><div class="text-xs text-muted">Статус: <strong>${isPro() ? 'PRO' : 'Free'}</strong></div></div>
        <span class="tier-pill ${isPro() ? 'pro' : 'free'}">${isPro() ? 'PRO' : 'FREE'}</span>
      </div>
      <div style="display:flex;gap:6px;">
        <input id="set-pro-key" type="text" enterkeyhint="done" class="input" placeholder="Введите ключ доступа" autocomplete="off" />
        <button id="btn-activate-key" class="btn btn-primary" style="flex-shrink:0;">Активировать</button>
      </div>
      <button id="btn-toggle-tier" class="btn btn-soft btn-full">🧪 Тест: Free ↔ PRO</button>
    </div>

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
             <div class="field"><label>Обед</label><button id="wd-lu" class="num-field"><span>${lunch}</span><span class="nf-unit">м</span></button></div>
           </div>
           <div class="text-xs text-muted">Чистая смена: <strong class="text-primary">${minsToCleanStr(net)}</strong></div>
         ` : `<div class="text-xs text-muted">Используется базовое время смены (${state.settings.workStart}–${state.settings.workEnd}, обед ${state.settings.lunchMinutes}м).</div>`}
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

// =========================================================================
// 15. ГЛАВНЫЙ РЕНДЕР И НАВИГАЦИЯ
// =========================================================================
function goPrevMonth() {
  if (state.viewYear === MIN_YEAR && state.viewMonth === 0) return;
  swipeAnim = 'cal-slide-right';
  if (state.viewMonth === 0) { state.viewYear--; state.viewMonth = 11; } else state.viewMonth--;
  saveState(); render();
}
function goNextMonth() {
  if (state.viewYear === MAX_YEAR && state.viewMonth === 11) return;
  swipeAnim = 'cal-slide-left';
  if (state.viewMonth === 11) { state.viewYear++; state.viewMonth = 0; } else state.viewMonth++;
  saveState(); render();
}

function render() {
  applyTheme();
  const pill = document.getElementById('btn-tier-pill');
  pill.textContent = isPro() ? 'PRO' : 'FREE';
  pill.className = `tier-pill ${isPro() ? 'pro' : 'free'}`;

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

  const prev = document.getElementById('cal-prev'), next = document.getElementById('cal-next');
  if (prev) prev.onclick = goPrevMonth;
  if (next) next.onclick = goNextMonth;
  const mPick = document.getElementById('month-title-pick');
  if (mPick) mPick.onclick = openMonthYearPicker;
  const jToday = document.getElementById('jump-today');
  if (jToday) jToday.onclick = () => { state.viewYear = 2026; state.viewMonth = 11; saveState(); render(); };

  const swipeArea = document.getElementById('cal-swipe-area');
  if (swipeArea) {
    let sx = 0, sy = 0;
    swipeArea.addEventListener('touchstart', e => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
    swipeArea.addEventListener('touchend', e => {
      const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.4) { if (dx < 0) goNextMonth(); else goPrevMonth(); }
    }, { passive: true });
  }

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

  document.querySelectorAll('[data-money-mode]').forEach(b => { b.onclick = () => { state.moneyDisplayMode = b.dataset.moneyMode; saveState(); render(); }; });
  document.querySelectorAll('[data-edit-payout]').forEach(b => { b.onclick = () => openPayoutDateOverrideModal(b.dataset.editPayout); });
  document.querySelectorAll('[data-open-day]').forEach(b => { b.onclick = () => openDayModal(b.dataset.openDay, false); });

  const btnAddExtra = document.getElementById('btn-add-extra');
  if (btnAddExtra) btnAddExtra.onclick = () => requirePro('Премии и компенсации', openExtraPayoutModal);
  document.querySelectorAll('[data-del-extra]').forEach(b => { b.onclick = () => { state.extraPayouts = state.extraPayouts.filter(x => x.id !== b.dataset.delExtra); saveState(); render(); showToast('Удалено'); }; });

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
  bindRec(recAdvBtn, 'advance', 'Факт: Аванс');
  bindRec(recSalBtn, 'salary', 'Факт: Зарплата');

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
  if (btnQTrip) btnQTrip.onclick = () => requirePro('Командировки и суточные', openTripOnlyModal);

  // Settings
  document.querySelectorAll('[data-set-theme]').forEach(b => { b.onclick = () => { state.theme = b.dataset.setTheme; saveState(); applyTheme(); render(); }; });
  document.querySelectorAll('[data-sch]').forEach(b => { b.onclick = () => { state.settings.scheduleType = b.dataset.sch; saveState(); render(); }; });
  document.querySelectorAll('[data-wd-ov]').forEach(b => { b.onclick = () => openWeekdayOverrideModal(Number(b.dataset.wdOv)); });
  document.querySelectorAll('[data-wnorm]').forEach(b => { b.onclick = () => { state.settings.weeklyNorm = Number(b.dataset.wnorm); saveState(); render(); }; });
  document.querySelectorAll('[data-del-tpl]').forEach(b => { b.onclick = () => { state.shiftTemplates = state.shiftTemplates.filter(x => x.id !== b.dataset.delTpl); saveState(); render(); showToast('Шаблон удалён'); }; });
  document.querySelectorAll('[data-pay]').forEach(b => { b.onclick = () => { state.settings.payType = b.dataset.pay; saveState(); render(); }; });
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
  bindNumBtn('s-rate-btn', 'Оклад / ставка', '₽', 'baseRate', { min: 0 });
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

  const swAuto = document.getElementById('sw-autoshift');
  if (swAuto) swAuto.onclick = () => { state.settings.autoShiftPayouts = !state.settings.autoShiftPayouts; saveState(); render(); };

  const btnActKey = document.getElementById('btn-activate-key');
  if (btnActKey) btnActKey.onclick = () => {
    const val = (document.getElementById('set-pro-key').value || '').trim().toUpperCase();
    if (val === SECRET_PRO_KEY) { state.tier = { mode: 'pro', source: 'Ключ доступа' }; saveState(); render(); showToast('PRO активирован!'); }
    else showToast('Неверный ключ доступа');
  };
  const btnTogTier = document.getElementById('btn-toggle-tier');
  if (btnTogTier) btnTogTier.onclick = () => {
    state.tier.mode = isPro() ? 'free' : 'pro';
    state.tier.source = isPro() ? 'Тест PRO' : 'Базовый тариф';
    saveState(); render(); showToast(`Режим: ${isPro() ? 'PRO' : 'Free'}`);
  };

  const btnExp = document.getElementById('btn-export');
  if (btnExp) btnExp.onclick = () => requirePro('Экспорт бэкапа JSON', () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));
    a.download = 'smena-plus-v6-backup.json'; a.click(); showToast('Бэкап скачан');
  });
  const btnImpTr = document.getElementById('btn-import-trigger'), inpImp = document.getElementById('input-import');
  if (btnImpTr && inpImp) {
    btnImpTr.onclick = () => requirePro('Импорт бэкапа JSON', () => inpImp.click());
    inpImp.onchange = e => {
      const f = e.target.files?.[0]; if (!f) return;
      const r = new FileReader();
      r.onload = () => { try { state = { ...structuredClone(DEFAULT_STATE), ...JSON.parse(r.result) }; saveState(); render(); showToast('Бэкап загружен'); } catch { showToast('Ошибка файла'); } };
      r.readAsText(f);
    };
  }
  const btnRes = document.getElementById('btn-reset');
  if (btnRes) btnRes.onclick = () => { state = structuredClone(DEFAULT_STATE); saveState(); render(); showToast('Все данные сброшены'); };
}

document.getElementById('btn-theme-toggle').onclick = toggleTheme;
document.querySelectorAll('.nav-btn').forEach(b => { b.onclick = () => { state.activeTab = b.dataset.tab; saveState(); render(); }; });
document.getElementById('btn-add-period').onclick = () => openDayModal(toDateStr(state.viewYear, state.viewMonth, 1), true);
document.getElementById('btn-tier-pill').onclick = () => { state.activeTab = 'settings'; saveState(); render(); };

applyTheme();
render();
