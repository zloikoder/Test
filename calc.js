// =========================================================================
// 4. УТИЛИТЫ ВРЕМЕНИ, ДАТ, ЦВЕТА И КАЛЕНДАРЯ РФ
// =========================================================================
const pad2 = n => String(n).padStart(2, '0');
const toDateStr = (y, m, d) => `${y}-${pad2(m + 1)}-${pad2(d)}`;
const parseDateStr = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const formatRuDate = s => { const [, m, d] = s.split('-').map(Number); return `${d} ${MONTH_GEN[m - 1]}`; };
const formatRuDateFull = s => { const [y, m, d] = s.split('-').map(Number); return `${d} ${MONTH_GEN[m - 1]} ${y}`; };
const formatMoney = n => Math.round(n || 0).toLocaleString('ru-RU') + ' ₽';
const getDaysInMonth = (y, m) => new Date(y, m + 1, 0).getDate();

function getClampedToday() {
  const now = new Date();
  const y = now.getFullYear(), m = now.getMonth(), d = now.getDate();
  if (y < MIN_YEAR) return { year: MIN_YEAR, month: 0, day: 1 };
  if (y > MAX_YEAR) return { year: MAX_YEAR, month: 11, day: 31 };
  return { year: y, month: m, day: d };
}

function getDefaultCycleStartDate() {
  const t = getClampedToday();
  return toDateStr(t.year, t.month, 1);
}

function parseNumberOrDefault(val, fallback) {
  if (val === null || val === undefined || typeof val === 'boolean') return fallback;
  if (typeof val === 'string' && val.trim() === '') return fallback;
  const num = Number(val);
  return Number.isFinite(num) ? num : fallback;
}

function getNdflPercent(raw = state.settings.ndflRate) {
  return Math.max(0, Math.min(99, parseNumberOrDefault(raw, 13)));
}

function getNdflRate(raw = state.settings.ndflRate) {
  return getNdflPercent(raw) / 100;
}

const PROGRESSIVE_NDFL_BRACKETS = [
  { limit: 2400000, rate: 0.13 },
  { limit: 5000000, rate: 0.15 },
  { limit: 20000000, rate: 0.18 },
  { limit: 50000000, rate: 0.20 },
  { limit: Infinity, rate: 0.22 }
];

function getMarginalNdflRate(ytdIncome) {
  const y = Math.max(0, Number(ytdIncome) || 0);
  for (const b of PROGRESSIVE_NDFL_BRACKETS) {
    if (y < b.limit) return b.rate;
  }
  return 0.22;
}

function calcProgressiveNdfl(baseYtd, amountPreTax) {
  const base = Math.max(0, Number(baseYtd) || 0);
  const inc = Math.max(0, Number(amountPreTax) || 0);
  if (inc <= 0) {
    const mr = getMarginalNdflRate(base);
    return { tax: 0, effectiveRate: mr, marginalRate: mr, breakdown: [] };
  }
  let prevLimit = 0;
  let tax = 0;
  const breakdown = [];
  const end = base + inc;
  for (const b of PROGRESSIVE_NDFL_BRACKETS) {
    const segStart = Math.max(base, prevLimit);
    const segEnd = Math.min(end, b.limit);
    if (segEnd > segStart) {
      const part = segEnd - segStart;
      const partTax = part * b.rate;
      tax += partTax;
      breakdown.push({ rate: b.rate, pct: Math.round(b.rate * 100), amount: part, tax: partTax });
    }
    prevLimit = b.limit;
    if (end <= b.limit) break;
  }
  return {
    tax,
    effectiveRate: tax / inc,
    marginalRate: getMarginalNdflRate(end),
    breakdown
  };
}

function grossUpProgressive(baseYtd, netAmount) {
  let remNet = Math.max(0, Number(netAmount) || 0);
  if (remNet <= 0) return 0;
  const base = Math.max(0, Number(baseYtd) || 0);
  let prevLimit = 0;
  let gross = 0;
  for (const b of PROGRESSIVE_NDFL_BRACKETS) {
    const segStart = Math.max(base, prevLimit);
    if (segStart < b.limit) {
      if (!Number.isFinite(b.limit)) {
        gross += remNet / (1 - b.rate);
        remNet = 0;
        break;
      }
      const maxGross = b.limit - segStart;
      const maxNet = maxGross * (1 - b.rate);
      if (remNet <= maxNet) {
        gross += remNet / (1 - b.rate);
        remNet = 0;
        break;
      }
      gross += maxGross;
      remNet -= maxNet;
    }
    prevLimit = b.limit;
  }
  return gross;
}

function getYtdTaxableBeforeMonth(year, month) {
  const s = state.settings;
  const basePrior = Math.max(0, parseNumberOrDefault(s.progressiveNdflPriorIncome, 0));
  const startMonth = parseNumberOrDefault(s.progressiveNdflStartMonth, 0);
  if (startMonth < 0) return basePrior;
  const fromM = Math.max(0, Math.min(11, Math.trunc(startMonth)));
  let sum = basePrior;
  for (let m = fromM; m < month; m++) {
    const prev = calculateMonth(year, m, { skipProgressiveYtd: true });
    sum += prev.taxablePreTax;
  }
  return Math.round(sum);
}

function getDefaultTripAllowance(raw = state.settings.tripDailyAllowance) {
  return Math.max(0, parseNumberOrDefault(raw, 700));
}

function getAverageWeeklyMins(s = state.settings) {
  const getDowMins = dow => {
    const ov = s.weekdayOverrides && s.weekdayOverrides[dow];
    const st = ov ? ov.start : s.workStart;
    const en = ov ? ov.end : s.workEnd;
    const lu = ov ? Math.max(0, parseNumberOrDefault(ov.lunch, 0)) : Math.max(0, parseNumberOrDefault(s.lunchMinutes, 0));
    return Math.max(60, getShiftSpanMins(st, en) - lu);
  };
  if (s.scheduleType === '5/2') {
    let sum = 0;
    for (let dow = 1; dow <= 5; dow++) sum += getDowMins(dow);
    return sum;
  }
  const map = {
    '2/2': [2, 2],
    '1/3': [1, 3],
    '3/3': [3, 3],
    'custom': [Math.max(1, Number(s.customWorkDays) || 1), Math.max(1, Number(s.customOffDays) || 1)]
  };
  const [w, o] = map[s.scheduleType] || [2, 2];
  const cycleLen = w + o;
  const gcd = (a, b) => (b === 0 ? a : gcd(b, a % b));
  const periodDays = (cycleLen * 7) / gcd(cycleLen, 7);
  const startDow = parseDateStr(s.cycleStartDate || getDefaultCycleStartDate()).getDay();
  let totalMins = 0;
  for (let i = 0; i < periodDays; i++) {
    if ((i % cycleLen) < w) totalMins += getDowMins((startDow + i) % 7);
  }
  return Math.round(totalMins / (periodDays / 7));
}

function timeToMins(hhmm) { const [h, m] = (hhmm || '08:00').split(':').map(Number); return (h || 0) * 60 + (m || 0); }
function minsToShortStr(mins) { const m = Math.max(0, Math.round(mins)); const h = Math.floor(m / 60), r = m % 60; return r > 0 ? `${h}ч${r}м` : `${h}ч`; }
function minsToSpacedStr(mins) { const m = Math.max(0, Math.round(mins)); const h = Math.floor(m / 60), r = m % 60; return r > 0 ? `${h}ч ${pad2(r)}м` : `${h}ч 00м`; }
function minsToCleanStr(mins) { const m = Math.max(0, Math.round(mins)); const h = Math.floor(m / 60), r = m % 60; return r > 0 ? `${h}ч ${r}м` : `${h}ч`; }
function hoursToCleanStr(h) { return minsToCleanStr(h * 60); }
function getShiftSpanMins(startStr, endStr) { let diff = timeToMins(endStr) - timeToMins(startStr); if (diff <= 0) diff += 24 * 60; return diff; }
function getNightHoursInShift(startStr, endStr, lunchMins = 0) {
  const sM = timeToMins(startStr);
  let eM = timeToMins(endStr);
  if (eM <= sM) eM += 1440;
  const span = eM - sM;
  if (span <= 0) return 0;
  const windows = [[0, 360], [1320, 1800], [2760, 2880]];
  let overlap = 0;
  for (const [wS, wE] of windows) {
    const a = Math.max(sM, wS), b = Math.min(eM, wE);
    if (b > a) overlap += (b - a);
  }
  if (overlap <= 0) return 0;
  const lu = Math.max(0, Number(lunchMins) || 0);
  const netNightMins = Math.max(0, overlap - lu * (overlap / span));
  return Math.round((netNightMins / 60) * 100) / 100;
}
function calcShiftNightPay(startStr, endStr, lunchMins, hourlyRatePreTax, shiftPeriod = '', nightFixedOverride = '') {
  const s = state.settings;
  const nightPayMode = s.nightPayMode || 'hourly';
  const nightHourlyType = s.nightHourlyType || 'percent';
  const nightHourlyPercent = Math.max(0, parseNumberOrDefault(s.nightHourlyPercent, 20));
  const nightHourlyRate = Math.max(0, parseNumberOrDefault(s.nightHourlyRate, 150));
  const nightFixedAmount = Math.max(0, parseNumberOrDefault(s.nightFixedAmount, 1000));

  const nH = getNightHoursInShift(startStr, endStr, lunchMins);
  let isNight = false;
  let payPreTax = 0;

  if (nightPayMode === 'fixed') {
    isNight = shiftPeriod === 'night' || (shiftPeriod !== 'day' && nH > 0);
    if (isNight) {
      payPreTax = (nightFixedOverride !== undefined && nightFixedOverride !== '')
        ? Math.max(0, Number(nightFixedOverride) || 0)
        : nightFixedAmount;
    }
  } else {
    isNight = nH > 0;
    if (nH > 0) {
      payPreTax = nightHourlyType === 'rate'
        ? (nH * nightHourlyRate)
        : (nH * hourlyRatePreTax * (nightHourlyPercent / 100));
    }
  }
  return { nightHours: nH, isNight, payPreTax, mode: nightPayMode };
}
function getStdShiftHours() {
  const s = state.settings;
  const hrs = Math.max(1, (getShiftSpanMins(s.workStart, s.workEnd) - (Number(s.lunchMinutes) || 0)) / 60);
  return Math.round(hrs * 100) / 100;
}

function getDayTimeInfo(dateStr, rf) {
  const s = state.settings;
  const dow = parseDateStr(dateStr).getDay();
  const custom = s.weekdayOverrides && s.weekdayOverrides[dow];
  const start = custom ? custom.start : s.workStart;
  let end = custom ? custom.end : s.workEnd;
  const lunch = custom ? (Number(custom.lunch) || 0) : (Number(s.lunchMinutes) || 0);
  let spanMins = getShiftSpanMins(start, end);
  let netMins = Math.max(60, spanMins - lunch);
  if (rf && rf.isShortened && s.scheduleType === '5/2') {
    netMins = Math.max(60, netMins - 60);
    const endM = (timeToMins(end) - 60 + 1440) % 1440;
    end = `${pad2(Math.floor(endM / 60))}:${pad2(endM % 60)}`;
  }
  return { start, end, lunch, spanMins, netMins, netHours: netMins / 60, totalCompact: minsToShortStr(netMins), rangeCompact: `${start.slice(0,2)}–${end.slice(0,2)}` };
}

function hexToRgba(hex, alpha) {
  const clean = (hex || '#4f46e5').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean;
  const num = parseInt(full, 16);
  return `rgba(${(num >> 16) & 255}, ${(num >> 8) & 255}, ${num & 255}, ${alpha})`;
}
function hsvToHex(h, s, v) {
  let r, g, b;
  const i = Math.floor(h * 6), f = h * 6 - i, p = v * (1 - s), q = v * (1 - f * s), t = v * (1 - (1 - f) * s);
  switch (i % 6) { case 0: r=v;g=t;b=p;break; case 1: r=q;g=v;b=p;break; case 2: r=p;g=v;b=t;break; case 3: r=p;g=q;b=v;break; case 4: r=t;g=p;b=v;break; case 5: r=v;g=p;b=q;break; }
  const toH = x => pad2(Math.round(x * 255).toString(16));
  return `#${toH(r)}${toH(g)}${toH(b)}`;
}
function hexToHsv(hex) {
  const clean = (hex || '#4f46e5').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean;
  const num = parseInt(full, 16);
  const r = ((num >> 16) & 255) / 255, g = ((num >> 8) & 255) / 255, b = (num & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0; const s = max === 0 ? 0 : d / max, v = max;
  if (d !== 0) { switch (max) { case r: h=(g-b)/d+(g<b?6:0);break; case g: h=(b-r)/d+2;break; case b: h=(r-g)/d+4;break; } h /= 6; }
  return { h, s, v };
}

function getRFDayInfo(dateStr) {
  const dt = parseDateStr(dateStr);
  const dow = dt.getDay();
  const isWeekend = (dow === 0 || dow === 6);
  const holidayLabel = RF_HOLIDAYS[dateStr] || null;
  const isWorkingWeekend = RF_WORKING_WEEKENDS.has(dateStr);
  const isShortened = RF_SHORTENED_DAYS.has(dateStr);

  let isOfficialOff = false, label = 'Рабочий день';
  if (isWorkingWeekend) { isOfficialOff = false; label = 'Рабочая суббота (−1 ч)'; }
  else if (holidayLabel) { isOfficialOff = true; label = holidayLabel; }
  else if (isWeekend) { isOfficialOff = true; label = dow === 6 ? 'Суббота (выходной)' : 'Воскресенье (выходной)'; }
  else if (isShortened) { isOfficialOff = false; label = 'Предпраздничный день (−1 ч)'; }
  return { isOfficialOff, isHoliday: !!holidayLabel, isShortened, isWorkingWeekend, label };
}

function isScheduledWorkDay(dateStr) {
  const s = state.settings;
  if (s.scheduleType === '5/2') return !getRFDayInfo(dateStr).isOfficialOff;
  const map = { '2/2': [2, 2], '1/3': [1, 3], '3/3': [3, 3], 'custom': [Math.max(1, Number(s.customWorkDays) || 1), Math.max(1, Number(s.customOffDays) || 1)] };
  const [w, o] = map[s.scheduleType] || [2, 2];
  const total = w + o;
  const diff = Math.round((parseDateStr(dateStr) - parseDateStr(s.cycleStartDate || getDefaultCycleStartDate())) / 86400000);
  return (((diff % total) + total) % total) < w;
}

function getAutoPayoutDate(year, month, dayOfMonth) {
  const maxD = getDaysInMonth(year, month);
  let dt = new Date(year, month, Math.min(dayOfMonth, maxD));
  const originalStr = toDateStr(dt.getFullYear(), dt.getMonth(), dt.getDate());
  let shifted = false;
  if (state.settings.autoShiftPayouts) {
    let guard = 0;
    while (getRFDayInfo(toDateStr(dt.getFullYear(), dt.getMonth(), dt.getDate())).isOfficialOff && guard < 15) {
      dt.setDate(dt.getDate() - 1); shifted = true; guard++;
    }
  }
  return { originalStr, actualStr: toDateStr(dt.getFullYear(), dt.getMonth(), dt.getDate()), shifted, manual: false, reason: '' };
}

function getResolvedPayoutDate(year, month, kind) {
  const monthKey = `${year}-${pad2(month + 1)}`;
  const manualOv = state.payoutDateOverrides[monthKey]?.[kind];
  if (kind === 'advance') {
    const auto = getAutoPayoutDate(year, month, Number(state.settings.advanceDay) || 26);
    if (manualOv && manualOv.date) return { originalStr: auto.originalStr, actualStr: manualOv.date, shifted: false, manual: true, reason: manualOv.reason || 'Перенесено вручную' };
    return auto;
  } else {
    const nextM = month === 11 ? 0 : month + 1;
    const nextY = month === 11 ? year + 1 : year;
    const auto = getAutoPayoutDate(nextY, nextM, Number(state.settings.salaryDay) || 11);
    if (manualOv && manualOv.date) return { originalStr: auto.originalStr, actualStr: manualOv.date, shifted: false, manual: true, reason: manualOv.reason || 'Перенесено вручную' };
    return auto;
  }
}

function getAutoVacationPayoutDate(startDateStr) {
  const dt = parseDateStr(startDateStr);
  dt.setDate(dt.getDate() - 3);
  const originalStr = toDateStr(dt.getFullYear(), dt.getMonth(), dt.getDate());
  let shifted = false;
  let guard = 0;
  while (getRFDayInfo(toDateStr(dt.getFullYear(), dt.getMonth(), dt.getDate())).isOfficialOff && guard < 15) {
    dt.setDate(dt.getDate() - 1);
    shifted = true;
    guard++;
  }
  return {
    originalStr,
    actualStr: toDateStr(dt.getFullYear(), dt.getMonth(), dt.getDate()),
    shifted,
    manual: false,
    reason: ''
  };
}

function getVacationPeriodStart(firstVacDateStr) {
  let cur = parseDateStr(firstVacDateStr);
  let guard = 0;
  while (guard < 62) {
    const prev = new Date(cur);
    prev.setDate(prev.getDate() - 1);
    const prevStr = toDateStr(prev.getFullYear(), prev.getMonth(), prev.getDate());
    if (state.overrides[prevStr]?.status === 'vacation') {
      cur = prev;
      guard++;
    } else {
      break;
    }
  }
  return toDateStr(cur.getFullYear(), cur.getMonth(), cur.getDate());
}

function getVacationPayoutDateForMonth(year, month) {
  const daysCount = getDaysInMonth(year, month);
  let firstVacDate = null;
  for (let d = 1; d <= daysCount; d++) {
    const ds = toDateStr(year, month, d);
    if (state.overrides[ds]?.status === 'vacation') {
      firstVacDate = ds;
      break;
    }
  }
  if (!firstVacDate) return null;
  const periodStartDate = getVacationPeriodStart(firstVacDate);
  const auto = getAutoVacationPayoutDate(periodStartDate);
  const monthKey = `${year}-${pad2(month + 1)}`;
  const manualOv = state.vacationOverrides && state.vacationOverrides[monthKey];
  if (manualOv && manualOv.date) {
    return {
      firstVacDate,
      periodStartDate,
      originalStr: auto.originalStr,
      actualStr: manualOv.date,
      shifted: false,
      manual: true,
      reason: (manualOv.note || '').trim() || 'Указана вручную'
    };
  }
  return { firstVacDate, periodStartDate, ...auto };
}

// =========================================================================
// 8. ОТГУЛЫ, ПЕРЕРАБОТКИ И ПОЛНЫЙ РАСЧЁТ МЕСЯЦА
// =========================================================================
function syncCompOffForWeekendWork(dateStr, isAdding, noteText = '') {
  const idx = state.compOffs.findIndex(c => c.source === 'weekend_work' && c.earnedDate === dateStr);
  if (isAdding) {
    const reason = noteText.trim() || 'Выход в выходной (1× + отгул)';
    if (idx === -1) state.compOffs.push({ id: 'co_ww_' + dateStr, earnedDate: dateStr, reason, source: 'weekend_work', usedDate: null });
    else state.compOffs[idx].reason = reason;
  } else if (idx !== -1 && !state.compOffs[idx].usedDate) {
    state.compOffs.splice(idx, 1);
  }
}

function syncCompOffForTripWeekend(dateStr, isAdding, city = '', noteText = '') {
  const idx = state.compOffs.findIndex(c => c.source === 'trip_weekend' && c.earnedDate === dateStr);
  if (isAdding) {
    const fallback = city ? `Командировка (${city}): выходной` : 'Командировка: работа/дорога в выходной';
    const reason = (noteText || '').trim() || fallback;
    if (idx === -1) state.compOffs.push({ id: 'co_tw_' + dateStr, earnedDate: dateStr, reason, source: 'trip_weekend', usedDate: null });
    else state.compOffs[idx].reason = reason;
  } else if (idx !== -1 && !state.compOffs[idx].usedDate) {
    state.compOffs.splice(idx, 1);
  }
}

function syncCompOffForOvertime(dateStr, isAdding, hours = 0, noteText = '') {
  const idx = state.compOffs.findIndex(c => c.source === 'overtime' && c.earnedDate === dateStr);
  if (isAdding) {
    const hVal = Number(hours) || 0;
    const hPart = hVal > 0 ? `+${hVal} ч` : '';
    const cleanNote = (noteText || '').trim();
    const reason = cleanNote
      ? (hPart ? `${cleanNote} (${hPart})` : cleanNote)
      : (hPart ? `Переработка ${hPart} (в отгул)` : 'Переработка (в отгул)');
    if (idx === -1) state.compOffs.push({ id: 'co_ot_' + dateStr, earnedDate: dateStr, reason, source: 'overtime', usedDate: null });
    else state.compOffs[idx].reason = reason;
  } else if (idx !== -1 && !state.compOffs[idx].usedDate) {
    state.compOffs.splice(idx, 1);
  }
}

function assignCompOffToDate(dateStr, specificId = null, noteText = '', forceStandalone = false) {
  const existing = state.compOffs.find(c => c.usedDate === dateStr);
  if (existing) { if (noteText.trim()) existing.reason = noteText.trim(); return existing; }
  if (!forceStandalone) {
    const target = specificId
      ? state.compOffs.find(c => c.id === specificId && !c.usedDate)
      : state.compOffs.filter(c => !c.usedDate).sort((a, b) => a.earnedDate.localeCompare(b.earnedDate))[0];
    if (target) { target.usedDate = dateStr; if (noteText.trim()) target.reason = noteText.trim(); return target; }
  }
  const standalone = { id: 'co_cal_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5), earnedDate: dateStr, reason: noteText.trim() || 'Отгул (из календаря)', source: 'calendar', usedDate: dateStr };
  state.compOffs.push(standalone);
  return standalone;
}

function releaseCompOffFromDate(dateStr) {
  state.compOffs = state.compOffs.filter(c => !(c.usedDate === dateStr && c.source === 'calendar'));
  state.compOffs.forEach(c => { if (c.usedDate === dateStr) c.usedDate = null; });
}

function getCompStats() {
  const all = [...state.compOffs].sort((a, b) => (a.usedDate || a.earnedDate).localeCompare(b.usedDate || b.earnedDate));
  return { all, available: all.filter(c => !c.usedDate), used: all.filter(c => !!c.usedDate) };
}

function calcOvertimeForDay(hours, rule, hourlyRatePreTax, ndflRate) {
  const h = Math.max(0, Number(hours) || 0);
  if (h === 0 || rule === 'comp') return { h, h15: 0, h20: 0, h10: 0, preTax: 0, net: 0, formula: rule === 'comp' ? 'Учёт в отгул (0 ₽)' : '—' };
  let h15 = 0, h20 = 0, h10 = 0;
  if (rule === '1.5') h15 = h; else if (rule === '2.0') h20 = h; else if (rule === '1.0') h10 = h;
  else { h15 = Math.min(h, 2); h20 = Math.max(0, h - 2); }
  const preTax = (h15 * 1.5 + h20 * 2.0 + h10 * 1.0) * hourlyRatePreTax;
  const parts = [];
  if (h15 > 0) parts.push(`${h15}ч × 1.5`); if (h20 > 0) parts.push(`${h20}ч × 2.0`); if (h10 > 0) parts.push(`${h10}ч × 1.0`);
  return { h, h15, h20, h10, preTax, net: preTax * (1 - ndflRate), formula: parts.join(' + ') };
}

function getExtraPayoutsForMonth(year, month, workedRatio = 1) {
  const ndflRate = getNdflRate();
  const results = [];
  for (const p of state.extraPayouts) {
    const dt = parseDateStr(p.date);
    const py = dt.getFullYear(), pm = dt.getMonth(), pd = dt.getDate();
    const monthsDiff = (year - py) * 12 + (month - pm);
    let matches = false;
    if (p.recurrence === 'once') matches = (py === year && pm === month);
    else if (p.recurrence === 'monthly') matches = (monthsDiff >= 0);
    else if (p.recurrence === 'quarterly') matches = (monthsDiff >= 0 && monthsDiff % 3 === 0);
    else if (p.recurrence === 'annual') matches = (monthsDiff >= 0 && monthsDiff % 12 === 0);

    if (matches) {
      const resolvedDate = toDateStr(year, month, Math.min(pd, getDaysInMonth(year, month)));
      const ratio = (p.category === 'bonus' && p.prorateByAbsence) ? workedRatio : 1;
      const rawTotal = (Number(p.amount) || 0) * ratio;

      let taxablePreTax = 0, taxFree = 0, ndfl = 0, preTax = 0, net = 0;
      const taxMode = p.taxMode || (p.taxable ? 'full' : 'none');

      if (taxMode === 'none') {
        taxFree = rawTotal; preTax = rawTotal; net = rawTotal;
      } else if (taxMode === 'partial') {
        const nonTaxPart = Math.min(rawTotal, (Number(p.nonTaxablePart) || 0) * ratio);
        const taxPartRaw = Math.max(0, rawTotal - nonTaxPart);
        taxFree = nonTaxPart;
        if (p.inputMode === 'net') {
          taxablePreTax = taxPartRaw / (1 - ndflRate);
          ndfl = taxablePreTax - taxPartRaw;
        } else {
          taxablePreTax = taxPartRaw;
          ndfl = taxablePreTax * ndflRate;
        }
        preTax = taxFree + taxablePreTax;
        net = taxFree + (taxablePreTax - ndfl);
      } else {
        if (p.inputMode === 'net') {
          taxablePreTax = rawTotal / (1 - ndflRate);
          ndfl = taxablePreTax - rawTotal;
        } else {
          taxablePreTax = rawTotal;
          ndfl = taxablePreTax * ndflRate;
        }
        preTax = taxablePreTax;
        net = taxablePreTax - ndfl;
      }

      results.push({ ...p, resolvedDate, ratio, taxablePreTax, taxFree, ndfl, preTax, net });
    }
  }
  return results.sort((a, b) => a.resolvedDate.localeCompare(b.resolvedDate));
}

function getSideJobsForMonth(year, month) {
  const ndflRate = getNdflRate();
  const list = Array.isArray(state.sideJobs) ? state.sideJobs : [];
  const results = [];
  for (const item of list) {
    if (!item || !item.date) continue;
    const dt = parseDateStr(item.date);
    if (dt.getFullYear() !== year || dt.getMonth() !== month) continue;
    const raw = Math.max(0, Number(item.amount) || 0);
    const hours = Math.max(0, Number(item.hours) || 0);
    const inputMode = item.inputMode === 'pretax' ? 'pretax' : 'net';
    let preTax = raw, net = raw, ndfl = 0;
    if (inputMode === 'pretax') {
      ndfl = raw * ndflRate;
      net = raw - ndfl;
    } else {
      preTax = ndflRate < 1 ? raw / (1 - ndflRate) : raw;
      ndfl = preTax - raw;
    }
    results.push({ ...item, hours, amount: raw, inputMode, preTax, net, ndfl });
  }
  return results.sort((a, b) => a.date.localeCompare(b.date));
}

function getScholarshipForMonth(year, month) {
  const s = state.settings;
  if (!s || !s.scholarshipEnabled) {
    return { enabled: false, amount: 0, baseAmount: 0, isOverride: false, note: '', date: null };
  }
  const monthKey = `${year}-${pad2(month + 1)}`;
  const baseAmount = Math.max(0, parseNumberOrDefault(s.scholarshipAmount, 0));
  const ov = state.scholarshipOverrides ? state.scholarshipOverrides[monthKey] : undefined;
  const isOverride = ov !== undefined && ov !== null && (typeof ov === 'number' || (isPlainObject(ov) && ov.amount !== undefined && ov.amount !== ''));
  const amount = isOverride
    ? Math.max(0, parseNumberOrDefault(typeof ov === 'number' ? ov : ov.amount, baseAmount))
    : baseAmount;
  const note = (isPlainObject(ov) && ov.note) ? String(ov.note).trim() : '';

  const dayOfMonth = Math.max(1, Math.min(31, Math.trunc(parseNumberOrDefault(s.scholarshipDay, 25))));
  const maxD = getDaysInMonth(year, month);
  let dt = new Date(year, month, Math.min(dayOfMonth, maxD));
  const originalStr = toDateStr(dt.getFullYear(), dt.getMonth(), dt.getDate());
  let shifted = false;
  if (s.scholarshipAutoShift) {
    let guard = 0;
    while (getRFDayInfo(toDateStr(dt.getFullYear(), dt.getMonth(), dt.getDate())).isOfficialOff && guard < 15) {
      dt.setDate(dt.getDate() - 1);
      shifted = true;
      guard++;
    }
  }
  return {
    enabled: true,
    amount: Math.round(amount),
    baseAmount: Math.round(baseAmount),
    isOverride,
    note,
    date: { originalStr, actualStr: toDateStr(dt.getFullYear(), dt.getMonth(), dt.getDate()), shifted }
  };
}

function calculateMonth(year, month, opts = {}) {
  const s = state.settings;
  const daysCount = getDaysInMonth(year, month);
  const ndflRate = getNdflRate(s.ndflRate);
  const weeklyNorm = Number(s.weeklyNorm) || 40;
  const dailyNorm = weeklyNorm / 5;

  let rfWorkdays = 0, rfShortenedCount = 0, scheduledDaysCount = 0;
  const shiftBreakdownMap = {};
  let scheduledTotalHours = 0;

  for (let d = 1; d <= daysCount; d++) {
    const ds = toDateStr(year, month, d);
    const rf = getRFDayInfo(ds);
    if (!rf.isOfficialOff) { rfWorkdays++; if (rf.isShortened) rfShortenedCount++; }
    if (isScheduledWorkDay(ds)) {
      scheduledDaysCount++;
      const tInfo = getDayTimeInfo(ds, rf);
      scheduledTotalHours += tInfo.netHours;
      shiftBreakdownMap[tInfo.netMins] = (shiftBreakdownMap[tInfo.netMins] || 0) + 1;
    }
  }
  const rfNormHours = Math.max(0, rfWorkdays * dailyNorm - rfShortenedCount);

  const rawRate = Number(s.baseRate) || 0;
  const preTaxBase = s.inputMode === 'net' ? (rawRate / (1 - ndflRate)) : rawRate;
  const stdShiftHours = Math.max(1, (getShiftSpanMins(s.workStart, s.workEnd) - (Number(s.lunchMinutes) || 0)) / 60);

  let dailyRatePreTax = 0, hourlyRatePreTax = 0;
  if (s.payType === 'salary') {
    dailyRatePreTax = rfWorkdays > 0 ? preTaxBase / rfWorkdays : 0;
    hourlyRatePreTax = rfNormHours > 0 ? preTaxBase / rfNormHours : 0;
  } else if (s.payType === 'hourly') {
    hourlyRatePreTax = preTaxBase;
    dailyRatePreTax = preTaxBase * stdShiftHours;
  } else {
    dailyRatePreTax = preTaxBase;
    hourlyRatePreTax = stdShiftHours > 0 ? preTaxBase / stdShiftHours : 0;
  }

  const dailyRateNet = dailyRatePreTax * (1 - ndflRate);
  const hourlyRateNet = hourlyRatePreTax * (1 - ndflRate);

  let workedDays = 0, workedHours = 0, workedFirstHalf = 0, advanceFirstHalfPreTax = 0;
  let absenceWorkDays = 0; // БС + отпуск + больничный (для пересчёта премии)
  let basePayPreTax = s.payType === 'salary' ? preTaxBase : 0;
  let unpaidDays = 0, unpaidDedPreTax = 0;
  let vacationCalDays = 0, vacationMissedWorkDays = 0, vacationDedPreTax = 0;
  let sickCalDays = 0, sickMissedWorkDays = 0, sickDedPreTax = 0;
  let customShiftAdjPreTax = 0, customShiftCount = 0;
  let compUsed = 0;
  let tripDays = 0, tripAllowanceFree = 0, tripAllowanceTaxable = 0;
  let overtimeHours = 0, overtimePreTax = 0, overtimeH15 = 0, overtimeH20 = 0, overtimeH10 = 0;
  const overtimeList = [];
  let weekendWorkPreTax = 0;
  let nightHours = 0, nightShiftsCount = 0, nightPayPreTax = 0;
  let holidayWorkDays = 0, holidayWorkPreTax = 0;
  const holidayPayMode = s.holidayPayMode || '2x';
  const holidayExtraMult = holidayPayMode === '2x' ? 1 : (holidayPayMode === '1.5x' ? 0.5 : 0);
  const addNightAndHoliday = (startStr, endStr, lunchMins, dayPayPreTax, rfInfo, ovObj) => {
    const nRes = calcShiftNightPay(startStr, endStr, lunchMins, hourlyRatePreTax, ovObj.shiftPeriod || '', ovObj.nightFixedOverride);
    if (nRes.isNight) {
      nightHours += nRes.nightHours;
      nightShiftsCount++;
      nightPayPreTax += nRes.payPreTax;
    }
    if (rfInfo.isHoliday) {
      holidayWorkDays++;
      if (holidayExtraMult > 0) {
        holidayWorkPreTax += dayPayPreTax * holidayExtraMult;
      }
    }
  };

  for (let d = 1; d <= daysCount; d++) {
    const ds = toDateStr(year, month, d);
    const rf = getRFDayInfo(ds);
    const scheduled = isScheduledWorkDay(ds);
    const ov = state.overrides[ds] || {};
    const status = ov.status || (scheduled ? 'work' : 'off');
    const tInfo = getDayTimeInfo(ds, rf);

    if (status === 'work') {
      workedDays++; workedHours += tInfo.netHours;
      const dayPay = s.payType === 'hourly' ? (tInfo.netHours * hourlyRatePreTax) : dailyRatePreTax;
      if (d <= 15) {
        workedFirstHalf++;
        advanceFirstHalfPreTax += dayPay;
      }
      if (s.payType === 'hourly') basePayPreTax += dayPay;
      if (s.payType === 'shift') basePayPreTax += dayPay;
      addNightAndHoliday(tInfo.start, tInfo.end, tInfo.lunch, dayPay, rf, ov);
    } else if (status === 'custom_shift') {
      customShiftCount++;
      const csStart = ov.customStart || '08:00', csEnd = ov.customEnd || '12:00', csLunch = Number(ov.customLunch) || 0;
      const csNetHours = Math.max(0.25, (getShiftSpanMins(csStart, csEnd) - csLunch) / 60);
      workedDays++; workedHours += csNetHours;
      if (d <= 15) workedFirstHalf += (scheduled && tInfo.netHours > 0) ? Math.min(1, csNetHours / tInfo.netHours) : 1;
      let csDayPay = 0;
      if (s.payType === 'salary') {
        const planH = scheduled ? tInfo.netHours : 0;
        const adj = ov.customPayMode !== 'full' ? (csNetHours - planH) * hourlyRatePreTax : 0;
        customShiftAdjPreTax += adj;
        csDayPay = Math.max(0, (scheduled ? dailyRatePreTax : 0) + adj);
        if (d <= 15) advanceFirstHalfPreTax += (scheduled ? dailyRatePreTax : 0) + adj;
      } else if (s.payType === 'hourly') {
        csDayPay = csNetHours * hourlyRatePreTax;
        basePayPreTax += csDayPay;
        if (d <= 15) advanceFirstHalfPreTax += csDayPay;
      } else {
        const frac = tInfo.netHours > 0 ? (csNetHours / tInfo.netHours) : 1;
        csDayPay = dailyRatePreTax * (ov.customPayMode === 'full' ? 1 : frac);
        basePayPreTax += csDayPay;
        if (d <= 15) advanceFirstHalfPreTax += csDayPay;
      }
      addNightAndHoliday(csStart, csEnd, csLunch, csDayPay, rf, ov);
    } else if (status === 'comp') {
      compUsed++;
      if (d <= 15 && scheduled) {
        workedFirstHalf++;
        advanceFirstHalfPreTax += s.payType === 'hourly' ? (tInfo.netHours * hourlyRatePreTax) : dailyRatePreTax;
      }
      if (s.payType === 'hourly' && scheduled) basePayPreTax += tInfo.netHours * hourlyRatePreTax;
      if (s.payType === 'shift' && scheduled) basePayPreTax += dailyRatePreTax;
    } else if (status === 'unpaid') {
      unpaidDays++;
      if (scheduled) {
        absenceWorkDays++;
        const dayPlanPay = s.payType === 'hourly' ? (tInfo.netHours * hourlyRatePreTax) : dailyRatePreTax;
        if (s.payType !== 'salary') basePayPreTax += dayPlanPay;
        unpaidDedPreTax += dayPlanPay;
      }
    } else if (status === 'vacation') {
      vacationCalDays++;
      if (scheduled) {
        absenceWorkDays++; vacationMissedWorkDays++;
        const dayPlanPay = s.payType === 'hourly' ? (tInfo.netHours * hourlyRatePreTax) : dailyRatePreTax;
        if (s.payType !== 'salary') basePayPreTax += dayPlanPay;
        vacationDedPreTax += dayPlanPay;
      }
    } else if (status === 'sick') {
      sickCalDays++;
      if (scheduled) {
        absenceWorkDays++; sickMissedWorkDays++;
        const dayPlanPay = s.payType === 'hourly' ? (tInfo.netHours * hourlyRatePreTax) : dailyRatePreTax;
        if (s.payType !== 'salary') basePayPreTax += dayPlanPay;
        sickDedPreTax += dayPlanPay;
      }
    } else if (status === 'trip') {
      tripDays++;
      const allow = Math.max(0, parseNumberOrDefault(ov.tripAllowance, getDefaultTripAllowance(s.tripDailyAllowance)));
      tripAllowanceFree += Math.min(allow, 700);
      tripAllowanceTaxable += Math.max(0, allow - 700);
      if (scheduled) {
        workedDays++; workedHours += tInfo.netHours;
        if (d <= 15) {
          workedFirstHalf++;
          advanceFirstHalfPreTax += s.payType === 'hourly' ? (tInfo.netHours * hourlyRatePreTax) : dailyRatePreTax;
        }
        if (s.payType === 'hourly') basePayPreTax += tInfo.netHours * hourlyRatePreTax;
        if (s.payType === 'shift') basePayPreTax += dailyRatePreTax;
      } else if (ov.tripWeekendPay === '2x' || ov.tripWeekendPay === '1x_comp') {
        const hrs = Number(ov.tripWeekendHours) > 0 ? Number(ov.tripWeekendHours) : stdShiftHours;
        const mult = ov.tripWeekendPay === '1x_comp' ? 1 : 2;
        weekendWorkPreTax += hrs * hourlyRatePreTax * mult;
        workedHours += hrs;
      }
    } else if (status === 'weekend_work') {
      const hrs = Number(ov.weekendHours) || stdShiftHours;
      const mult = ov.weekendPayMode === '1x_comp' ? 1 : 2;
      weekendWorkPreTax += hrs * hourlyRatePreTax * mult;
      workedHours += hrs;
    }

    const ot = Number(ov.overtimeHours) || 0;
    if (ot > 0) {
      const rule = ov.overtimeRule || 'tk';
      const otCalc = calcOvertimeForDay(ot, rule, hourlyRatePreTax, ndflRate);
      overtimeHours += ot; overtimeH15 += otCalc.h15; overtimeH20 += otCalc.h20; overtimeH10 += otCalc.h10;
      overtimePreTax += otCalc.preTax; workedHours += ot;
      overtimeList.push({ date: ds, hours: ot, rule, ...otCalc });
    }
  }

  const denomDays = s.payType === 'salary' ? (rfWorkdays || 1) : (scheduledDaysCount || 1);
  const workedRatio = Math.max(0, Math.min(1, (denomDays - absenceWorkDays) / denomDays));

  let monthlyEquivPreTax = preTaxBase;
  if (s.payType === 'hourly') {
    const monthHoursBasis = scheduledTotalHours > 0 ? scheduledTotalHours : rfNormHours;
    monthlyEquivPreTax = hourlyRatePreTax * monthHoursBasis;
  } else if (s.payType === 'shift') {
    const monthShiftsBasis = scheduledDaysCount > 0 ? scheduledDaysCount : rfWorkdays;
    monthlyEquivPreTax = dailyRatePreTax * monthShiftsBasis;
  }

  const progressiveOn = !!s.progressiveNdflEnabled;
  const ytdBeforeMonth = (progressiveOn && !opts.skipProgressiveYtd) ? getYtdTaxableBeforeMonth(year, month) : 0;

  const monthKey = `${year}-${pad2(month + 1)}`;
  const vacOv = (state.vacationOverrides && isPlainObject(state.vacationOverrides[monthKey])) ? state.vacationOverrides[monthKey] : null;
  const vacationAutoPreTax = vacationCalDays > 0 ? vacationCalDays * (monthlyEquivPreTax / 29.3) : 0;
  const isVacAmountOverride = vacationCalDays > 0 && vacOv !== null && vacOv.amount !== undefined && vacOv.amount !== '' && vacOv.amount !== null && Number.isFinite(Number(vacOv.amount));
  const vacOverrideInputMode = (vacOv && vacOv.inputMode === 'pretax') ? 'pretax' : 'net';

  let vacationPayPreTax = vacationAutoPreTax;
  if (isVacAmountOverride) {
    const rawVac = Math.max(0, Number(vacOv.amount) || 0);
    if (vacOverrideInputMode === 'pretax') {
      vacationPayPreTax = rawVac;
    } else {
      vacationPayPreTax = progressiveOn
        ? grossUpProgressive(ytdBeforeMonth, rawVac)
        : (ndflRate < 1 ? rawVac / (1 - ndflRate) : rawVac);
    }
  }
  const sickPayPreTax = sickCalDays > 0 ? sickCalDays * ((monthlyEquivPreTax * 12) / 365 * 0.8) : 0;

  const extrasRaw = getExtraPayoutsForMonth(year, month, workedRatio);
  const extrasTaxablePreTax = extrasRaw.reduce((acc, e) => acc + e.taxablePreTax, 0);
  const extrasTaxFree = extrasRaw.reduce((acc, e) => acc + e.taxFree, 0);

  const sideJobs = getSideJobsForMonth(year, month);
  const sideJobsPreTax = sideJobs.reduce((acc, j) => acc + j.preTax, 0);
  const sideJobsNet = sideJobs.reduce((acc, j) => acc + j.net, 0);
  const sideJobsHours = sideJobs.reduce((acc, j) => acc + j.hours, 0);

  const baseAfterDedPreTax = Math.max(0, basePayPreTax + customShiftAdjPreTax - unpaidDedPreTax - vacationDedPreTax - sickDedPreTax);
  const nonVacWorkTaxablePreTax = Math.max(0, baseAfterDedPreTax + sickPayPreTax + tripAllowanceTaxable + overtimePreTax + weekendWorkPreTax + nightPayPreTax + holidayWorkPreTax);
  const workTaxablePreTax = Math.max(0, nonVacWorkTaxablePreTax + vacationPayPreTax);
  const taxablePreTax = Math.max(0, workTaxablePreTax + extrasTaxablePreTax);

  let vacationNdfl = 0, vacationPayNet = 0;
  let nonVacWorkNdfl = 0, nonVacWorkTaxableNet = 0;
  let extras = extrasRaw;
  let extrasNdfl = 0, extrasPreTax = 0, extrasNet = 0;
  let ndflAmount = 0;
  let progressiveInfo = null;

  if (progressiveOn) {
    const vacProg = calcProgressiveNdfl(ytdBeforeMonth, vacationPayPreTax);
    vacationNdfl = Math.round(vacProg.tax);
    vacationPayNet = isVacAmountOverride && vacOverrideInputMode === 'net'
      ? Math.round(Math.max(0, Number(vacOv.amount) || 0))
      : Math.max(0, Math.round(vacationPayPreTax - vacationNdfl));

    const ytdAfterVac = ytdBeforeMonth + vacationPayPreTax;
    const nonVacProg = calcProgressiveNdfl(ytdAfterVac, nonVacWorkTaxablePreTax);
    nonVacWorkNdfl = Math.round(nonVacProg.tax);
    nonVacWorkTaxableNet = Math.max(0, Math.round(nonVacWorkTaxablePreTax - nonVacWorkNdfl));

    let runningYtd = ytdBeforeMonth + workTaxablePreTax;
    extras = extrasRaw.map(ex => {
      if (ex.taxablePreTax <= 0) return ex;
      const exProg = calcProgressiveNdfl(runningYtd, ex.taxablePreTax);
      runningYtd += ex.taxablePreTax;
      const exTax = exProg.tax;
      return { ...ex, ndfl: exTax, net: ex.taxFree + (ex.taxablePreTax - exTax) };
    });
    extrasPreTax = extras.reduce((acc, e) => acc + e.preTax, 0);
    extrasNet = extras.reduce((acc, e) => acc + e.net, 0);
    const totalProg = calcProgressiveNdfl(ytdBeforeMonth, taxablePreTax);
    ndflAmount = Math.round(totalProg.tax);
    extrasNdfl = Math.max(0, ndflAmount - vacationNdfl - nonVacWorkNdfl);
    progressiveInfo = {
      enabled: true,
      ytdBefore: ytdBeforeMonth,
      ytdAfter: Math.round(ytdBeforeMonth + taxablePreTax),
      effectivePct: taxablePreTax > 0 ? Math.round((totalProg.tax / taxablePreTax) * 1000) / 10 : Math.round(totalProg.marginalRate * 100),
      marginalPct: Math.round(totalProg.marginalRate * 100),
      breakdown: totalProg.breakdown
    };
  } else {
    vacationNdfl = Math.round(vacationPayPreTax * ndflRate);
    vacationPayNet = isVacAmountOverride && vacOverrideInputMode === 'net'
      ? Math.round(Math.max(0, Number(vacOv.amount) || 0))
      : Math.max(0, Math.round(vacationPayPreTax - vacationNdfl));
    nonVacWorkNdfl = Math.round(nonVacWorkTaxablePreTax * ndflRate);
    nonVacWorkTaxableNet = Math.max(0, Math.round(nonVacWorkTaxablePreTax - nonVacWorkNdfl));
    extrasPreTax = extras.reduce((acc, e) => acc + e.preTax, 0);
    extrasNet = extras.reduce((acc, e) => acc + e.net, 0);
    ndflAmount = Math.round(taxablePreTax * ndflRate);
    progressiveInfo = {
      enabled: false,
      ytdBefore: 0,
      ytdAfter: 0,
      effectivePct: getNdflPercent(s.ndflRate),
      marginalPct: getNdflPercent(s.ndflRate),
      breakdown: []
    };
  }

  const workNdflAmount = vacationNdfl + nonVacWorkNdfl;
  const workTaxableNet = vacationPayNet + nonVacWorkTaxableNet;
  const effectiveNdflRate = taxablePreTax > 0 ? (ndflAmount / taxablePreTax) : (progressiveOn ? getMarginalNdflRate(ytdBeforeMonth) : ndflRate);

  const totalPreTax = Math.round(taxablePreTax + tripAllowanceFree + extrasTaxFree + sideJobsPreTax);
  const totalNet = Math.round(taxablePreTax - ndflAmount + tripAllowanceFree + extrasTaxFree + sideJobsNet);

  const advanceDate = getResolvedPayoutDate(year, month, 'advance');
  const salaryDate = getResolvedPayoutDate(year, month, 'salary');

  const ytdForAdv = ytdBeforeMonth + vacationPayPreTax;
  const baseNet = progressiveOn
    ? Math.max(0, Math.round(baseAfterDedPreTax - calcProgressiveNdfl(ytdForAdv, baseAfterDedPreTax).tax))
    : Math.round(baseAfterDedPreTax * (1 - ndflRate));

  let advanceNet = 0;
  if (s.advanceMode === 'days') {
    const advPre = Math.max(0, advanceFirstHalfPreTax);
    const advTax = progressiveOn ? calcProgressiveNdfl(ytdForAdv, advPre).tax : (advPre * ndflRate);
    advanceNet = Math.min(baseNet, Math.round(advPre - advTax));
  } else if (s.advanceMode === 'percent') {
    const pct = Math.max(1, Math.min(99, Number(s.advancePercent) || 50)) / 100;
    advanceNet = Math.round(baseNet * pct);
  } else {
    advanceNet = Math.min(baseNet, Math.round(Number(s.advanceFixedAmount) || 0));
  }

  const untaxedTotal = Math.round(tripAllowanceFree + extrasTaxFree);
  const salaryNet = Math.max(0, nonVacWorkTaxableNet - advanceNet);
  const advancePreTax = progressiveOn
    ? Math.round(grossUpProgressive(ytdForAdv, advanceNet))
    : (ndflRate < 1 ? Math.round(advanceNet / (1 - ndflRate)) : advanceNet);
  const salaryPreTax = Math.max(0, Math.round(nonVacWorkTaxablePreTax) - advancePreTax);
  const scholarship = getScholarshipForMonth(year, month);

  const vacPayoutDate = vacationCalDays > 0 ? getVacationPayoutDateForMonth(year, month) : null;
  const vacation = vacationCalDays > 0 ? {
    hasVacation: true,
    calDays: vacationCalDays,
    missedWorkDays: vacationMissedWorkDays,
    payoutDate: vacPayoutDate,
    autoPreTax: Math.round(vacationAutoPreTax),
    autoNet: Math.round(vacationAutoPreTax - (progressiveOn ? calcProgressiveNdfl(ytdBeforeMonth, vacationAutoPreTax).tax : vacationAutoPreTax * ndflRate)),
    preTax: Math.round(vacationPayPreTax),
    net: vacationPayNet,
    ndfl: vacationNdfl,
    isAmountOverride,
    overrideInputMode: vacOverrideInputMode,
    note: (vacOv && vacOv.note) ? String(vacOv.note).trim() : ''
  } : { hasVacation: false, calDays: 0, missedWorkDays: 0, payoutDate: null, autoPreTax: 0, autoNet: 0, preTax: 0, net: 0, ndfl: 0, isAmountOverride: false, overrideInputMode: 'net', note: '' };

  return {
    year, month, rfWorkdays, rfShortenedCount, dailyNorm, rfNormHours,
    scheduledTotalHours, shiftBreakdownMap, workedRatio,
    dailyRatePreTax, dailyRateNet, hourlyRatePreTax, hourlyRateNet,
    workedDays, workedHours, workedFirstHalf, unpaidDays, unpaidDedPreTax,
    vacationCalDays, vacationMissedWorkDays, vacationDedPreTax, vacationPayPreTax, vacationPayNet, vacation,
    sickCalDays, sickMissedWorkDays, sickDedPreTax, sickPayPreTax,
    customShiftAdjPreTax, customShiftCount,
    compUsed, tripDays, tripAllowanceFree, tripAllowanceTaxable,
    overtimeHours, overtimePreTax, overtimeNet: overtimePreTax * (1 - effectiveNdflRate),
    overtimeH15, overtimeH20, overtimeH10, overtimeList,
    weekendWorkPreTax, extras, extrasTaxablePreTax, extrasTaxFree, extrasPreTax, extrasNet, untaxedTotal,
    basePayPreTax, baseAfterDedPreTax, taxablePreTax, ndflAmount, effectiveNdflRate, progressiveInfo, totalPreTax, totalNet,
    advanceDate, salaryDate, advanceNet, salaryNet, advancePreTax, salaryPreTax,
    scholarship,
    nightHours, dayHours: Math.max(0, workedHours - nightHours), nightShiftsCount, nightPayPreTax,
    holidayWorkDays, holidayWorkPreTax,
    sideJobs, sideJobsPreTax, sideJobsNet, sideJobsHours
  };
}

function formatTripWeekendBadge(weekendDays) {
  const total = weekendDays.length;
  if (!total) return '';
  let cRest = 0, c2x = 0, c1x = 0;
  weekendDays.forEach(w => {
    if (w.pay === '2x') c2x++;
    else if (w.pay === '1x_comp') c1x++;
    else cRest++;
  });
  if (c2x === total) return `${total} вых.: 2×`;
  if (c1x === total) return `${total} вых.: 1×+отг.`;
  if (cRest === total) return `${total} вых.: отдых`;

  const parts = [];
  if (c2x > 0) parts.push(c2x === 1 && total === 2 ? '2×' : `2× (${c2x})`);
  if (c1x > 0) parts.push(c1x === 1 && total === 2 ? '1×+отг.' : `1×+отг. (${c1x})`);
  if (cRest > 0) parts.push(cRest === 1 && total === 2 ? 'отдых' : `отдых (${cRest})`);
  return `${total} вых.: ${total === 2 ? parts.join(' + ') : parts.join(', ')}`;
}

function getTripsLog() {
  const days = Object.keys(state.overrides).filter(ds => state.overrides[ds]?.status === 'trip').sort();
  const stdH = getStdShiftHours();
  const groups = [];
  for (const ds of days) {
    const ov = state.overrides[ds];
    const last = groups[groups.length - 1];
    const city = ov.tripCity || 'Командировка';
    const dayAllow = Math.max(0, parseNumberOrDefault(ov.tripAllowance, getDefaultTripAllowance()));
    const isNext = last && Math.round((parseDateStr(ds) - parseDateStr(last.endDate)) / 86400000) === 1;
    let group;
    if (last && isNext && last.city === city) {
      last.endDate = ds;
      last.days.push(ds);
      last.allowance += dayAllow;
      group = last;
    } else {
      group = {
        startDate: ds, endDate: ds, city, days: [ds],
        allowance: dayAllow, dailyAllowance: dayAllow,
        weekendDays: [], hasPaidWeekend: false, weekendBadge: '',
        notes: [], note: ''
      };
      groups.push(group);
    }
    const dayNote = (ov.note || '').trim();
    if (dayNote && !group.notes.includes(dayNote)) group.notes.push(dayNote);
    if (!isScheduledWorkDay(ds)) {
      const pay = ov.tripWeekendPay || 'standard';
      const hours = Number(ov.tripWeekendHours) > 0 ? Number(ov.tripWeekendHours) : stdH;
      group.weekendDays.push({ date: ds, pay, hours });
    }
  }
  groups.forEach(g => {
    g.hasPaidWeekend = g.weekendDays.some(w => w.pay === '2x' || w.pay === '1x_comp');
    g.weekendBadge = formatTripWeekendBadge(g.weekendDays);
    g.note = g.notes.join(' • ');
  });
  return groups;
}
