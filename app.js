(function () {
  'use strict';

  var Schedule = window.AvailabilitySchedule;
  var Renderer = window.AvailabilityRenderer;

  var STORAGE_STATE_KEY = 'availability_generator_state_v1';
  var STORAGE_TEMPLATE_KEY = 'availability_generator_template_v1';

  var HOUR_PRESETS = {
    excel: { start: 540, end: 1170 },     // 9:00 AM - 7:30 PM
    business: { start: 540, end: 990 },   // 9:00 AM - 5:00 PM (last slot 4:30 PM)
    extended: { start: 480, end: 1200 }   // 8:00 AM - 8:00 PM
  };

  var state = {
    startDate: Schedule.getDefaultMonday(new Date()),
    weekCount: 1,
    includeWeekends: false,
    timezoneSelect: 'ET',
    timezoneCustom: '',
    hoursPreset: 'excel',
    startMinutes: 540,
    endSlotMinutes: 1170,
    themeId: 'excel',
    selected: {}
  };

  var dragState = {
    active: false,
    mode: 'add', // 'add' or 'remove'
    weekIndex: 0,
    startDayIdx: 0,
    startSlotIdx: 0,
    curDayIdx: 0,
    curSlotIdx: 0
  };

  var els = {
    startDate: document.getElementById('start-date'),
    btnPrevWeek: document.getElementById('btn-prev-week'),
    btnNextWeek: document.getElementById('btn-next-week'),
    btnThisWeek: document.getElementById('btn-this-week'),
    weekCount: document.getElementById('week-count'),
    dayScope: document.getElementById('day-scope'),
    timezoneSelect: document.getElementById('timezone-select'),
    timezoneCustom: document.getElementById('timezone-custom'),
    hoursPreset: document.getElementById('hours-preset'),
    customHoursGroup: document.getElementById('custom-hours-group'),
    customStart: document.getElementById('custom-start'),
    customEnd: document.getElementById('custom-end'),
    themeSelect: document.getElementById('theme-select'),
    gridContainer: document.getElementById('grid-container'),
    previewCanvas: document.getElementById('preview-canvas'),
    previewDimensions: document.getElementById('preview-dimensions'),
    textSummary: document.getElementById('text-summary'),
    slotSummaryBadge: document.getElementById('slot-summary-badge'),
    statusBanner: document.getElementById('status-banner'),
    btnCopyImage: document.getElementById('btn-copy-image'),
    btnDownloadPng: document.getElementById('btn-download-png'),
    btnCopyText: document.getElementById('btn-copy-text'),
    btnCopyTextInline: document.getElementById('btn-copy-text-inline'),
    btnFill9to5: document.getElementById('btn-fill-9to5'),
    btnSaveTemplate: document.getElementById('btn-save-template'),
    btnApplyTemplate: document.getElementById('btn-apply-template'),
    btnClearAll: document.getElementById('btn-clear-all')
  };

  var statusTimer = null;

  function showStatus(message, isWarning) {
    els.statusBanner.textContent = message;
    els.statusBanner.classList.toggle('is-warning', Boolean(isWarning));
    els.statusBanner.hidden = false;
    if (statusTimer) {
      clearTimeout(statusTimer);
    }
    statusTimer = setTimeout(function () {
      els.statusBanner.hidden = true;
    }, 4500);
  }

  function getActiveTimezoneLabel() {
    if (state.timezoneSelect === 'custom') {
      return state.timezoneCustom.trim() || 'ET';
    }
    return state.timezoneSelect;
  }

  function populateCustomHourSelects() {
    var startHtml = '';
    var endHtml = '';
    for (var m = 360; m <= 1320; m += 30) {
      var label = Schedule.formatMinutes(m);
      startHtml += '<option value="' + m + '">' + label + '</option>';
      endHtml += '<option value="' + m + '">' + label + '</option>';
    }
    els.customStart.innerHTML = startHtml;
    els.customEnd.innerHTML = endHtml;
  }

  function loadPersistedState() {
    try {
      var raw = localStorage.getItem(STORAGE_STATE_KEY);
      if (!raw) return;
      var parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        if (typeof parsed.startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.startDate)) {
          state.startDate = parsed.startDate;
        }
        if (parsed.weekCount === 1 || parsed.weekCount === 2) {
          state.weekCount = parsed.weekCount;
        }
        if (typeof parsed.includeWeekends === 'boolean') {
          state.includeWeekends = parsed.includeWeekends;
        }
        if (typeof parsed.timezoneSelect === 'string') {
          state.timezoneSelect = parsed.timezoneSelect;
        }
        if (typeof parsed.timezoneCustom === 'string') {
          state.timezoneCustom = parsed.timezoneCustom;
        }
        if (typeof parsed.hoursPreset === 'string') {
          state.hoursPreset = parsed.hoursPreset;
        }
        if (typeof parsed.startMinutes === 'number' && typeof parsed.endSlotMinutes === 'number' && parsed.endSlotMinutes >= parsed.startMinutes) {
          state.startMinutes = parsed.startMinutes;
          state.endSlotMinutes = parsed.endSlotMinutes;
        }
        if (parsed.themeId === 'excel' || parsed.themeId === 'modern' || parsed.themeId === 'velar') {
          state.themeId = parsed.themeId;
        }
        if (parsed.selected && typeof parsed.selected === 'object') {
          state.selected = parsed.selected;
        }
      }
    } catch (_) {
      // Ignore storage errors in restricted contexts
    }
  }

  function persistState() {
    try {
      localStorage.setItem(STORAGE_STATE_KEY, JSON.stringify(state));
    } catch (_) {
      // Ignore storage errors
    }
  }

  function syncControlsFromState() {
    els.startDate.value = state.startDate;
    els.weekCount.value = String(state.weekCount);
    els.dayScope.value = state.includeWeekends ? 'full' : 'weekdays';
    els.timezoneSelect.value = state.timezoneSelect;
    els.timezoneCustom.value = state.timezoneCustom;
    els.timezoneCustom.hidden = state.timezoneSelect !== 'custom';
    els.hoursPreset.value = state.hoursPreset;
    els.customHoursGroup.hidden = state.hoursPreset !== 'custom';
    els.customStart.value = String(state.startMinutes);
    els.customEnd.value = String(state.endSlotMinutes);
    els.themeSelect.value = state.themeId;
  }

  function isCellInDragRect(weekIndex, dayIdx, slotIdx) {
    if (!dragState.active || dragState.weekIndex !== weekIndex) return false;
    var minD = Math.min(dragState.startDayIdx, dragState.curDayIdx);
    var maxD = Math.max(dragState.startDayIdx, dragState.curDayIdx);
    var minS = Math.min(dragState.startSlotIdx, dragState.curSlotIdx);
    var maxS = Math.max(dragState.startSlotIdx, dragState.curSlotIdx);
    return dayIdx >= minD && dayIdx <= maxD && slotIdx >= minS && slotIdx <= maxS;
  }

  function updateDragPreviewClasses() {
    var cells = els.gridContainer.querySelectorAll('.slot-cell');
    for (var i = 0; i < cells.length; i++) {
      var cell = cells[i];
      var w = Number(cell.dataset.week);
      var d = Number(cell.dataset.day);
      var s = Number(cell.dataset.slot);
      var inRect = isCellInDragRect(w, d, s);
      cell.classList.toggle('is-preview-add', inRect && dragState.mode === 'add');
      cell.classList.toggle('is-preview-remove', inRect && dragState.mode === 'remove');
    }
  }

  function commitDragSelection() {
    if (!dragState.active) return;
    var weeks = Schedule.buildWeeks(state.startDate, state.weekCount, state.includeWeekends);
    var slots = Schedule.buildTimeSlots(state.startMinutes, state.endSlotMinutes, 30);
    var week = weeks[dragState.weekIndex];
    if (week) {
      var minD = Math.min(dragState.startDayIdx, dragState.curDayIdx);
      var maxD = Math.max(dragState.startDayIdx, dragState.curDayIdx);
      var minS = Math.min(dragState.startSlotIdx, dragState.curSlotIdx);
      var maxS = Math.max(dragState.startSlotIdx, dragState.curSlotIdx);

      for (var d = minD; d <= maxD; d++) {
        for (var s = minS; s <= maxS; s++) {
          var key = Schedule.slotKey(week.days[d].iso, slots[s].minutes);
          if (dragState.mode === 'add') {
            state.selected[key] = true;
          } else {
            delete state.selected[key];
          }
        }
      }
    }
    dragState.active = false;
    persistState();
    renderAll();
  }

  function renderGrid() {
    var weeks = Schedule.buildWeeks(state.startDate, state.weekCount, state.includeWeekends);
    var slots = Schedule.buildTimeSlots(state.startMinutes, state.endSlotMinutes, 30);
    var tzLabel = getActiveTimezoneLabel();
    var themeClass = state.themeId === 'modern'
      ? ' theme-modern'
      : state.themeId === 'velar'
        ? ' theme-velar'
        : '';

    var html = '';
    for (var w = 0; w < weeks.length; w++) {
      var week = weeks[w];
      var colSpan = week.days.length + 1;
      html += '<div class="week-table-wrap">';
      html += '<table class="schedule-table' + themeClass + '" role="grid" aria-label="Availability week ' + (w + 1) + '">';
      html += '<thead>';
      html += '<tr><th class="schedule-banner" colspan="' + colSpan + '">Times are in ' + escapeHtml(tzLabel) + '</th></tr>';
      html += '<tr><th class="schedule-day-header time-col-header" scope="col"></th>';
      for (var d = 0; d < week.days.length; d++) {
        html += '<th class="schedule-day-header" scope="col">' + escapeHtml(week.days[d].dayName) + '</th>';
      }
      html += '</tr>';
      html += '<tr class="schedule-date-row"><th class="time-col-header"></th>';
      for (var d2 = 0; d2 < week.days.length; d2++) {
        html += '<th>' + escapeHtml(week.days[d2].dateLabel) + '</th>';
      }
      html += '</tr>';
      html += '</thead>';
      html += '<tbody>';

      for (var s = 0; s < slots.length; s++) {
        var slot = slots[s];
        var isShaded = slot.hourBandIndex % 2 === 1;
        var bandTop = isShaded && (s === 0 || slots[s - 1].hourBandIndex !== slot.hourBandIndex);
        var bandBottom = isShaded && (s === slots.length - 1 || slots[s + 1].hourBandIndex !== slot.hourBandIndex);
        var rowClasses = ['schedule-row', isShaded ? 'is-odd' : 'is-even'];
        if (bandTop) rowClasses.push('band-top');
        if (bandBottom) rowClasses.push('band-bottom');

        html += '<tr class="' + rowClasses.join(' ') + '">';
        html += '<th scope="row" class="time-label-cell">' + escapeHtml(slot.label) + '</th>';

        for (var d3 = 0; d3 < week.days.length; d3++) {
          var day = week.days[d3];
          var key = Schedule.slotKey(day.iso, slot.minutes);
          var isAvailable = Boolean(state.selected[key]);
          var cellClass = 'slot-cell' + (isAvailable ? ' is-available' : '');
          html += '<td class="' + cellClass + '"' +
            ' tabindex="0"' +
            ' role="gridcell"' +
            ' aria-selected="' + (isAvailable ? 'true' : 'false') + '"' +
            ' aria-label="' + escapeHtml(day.dayName + ' ' + day.dateLabel + ' at ' + slot.label + (isAvailable ? ' available' : ' unavailable')) + '"' +
            ' data-week="' + w + '"' +
            ' data-day="' + d3 + '"' +
            ' data-slot="' + s + '"' +
            ' data-key="' + escapeHtml(key) + '"></td>';
        }
        html += '</tr>';
      }

      html += '</tbody></table></div>';
    }

    els.gridContainer.innerHTML = html;
  }

  function renderOutputs() {
    var tzLabel = getActiveTimezoneLabel();
    var layout = Renderer.renderToCanvas(els.previewCanvas, {
      startDate: state.startDate,
      weekCount: state.weekCount,
      includeWeekends: state.includeWeekends,
      timezoneLabel: tzLabel,
      startMinutes: state.startMinutes,
      endSlotMinutes: state.endSlotMinutes,
      themeId: state.themeId,
      selected: state.selected,
      scale: 2
    });

    els.previewDimensions.textContent = (layout.totalWidth * 2) + ' × ' + (layout.totalHeight * 2) + ' px';

    var weeks = Schedule.buildWeeks(state.startDate, state.weekCount, state.includeWeekends);
    var slots = Schedule.buildTimeSlots(state.startMinutes, state.endSlotMinutes, 30);
    var lines = Schedule.summarizeAvailability(weeks, slots, state.selected, tzLabel, 30);

    var visibleSlotCount = 0;
    for (var w = 0; w < weeks.length; w++) {
      for (var d = 0; d < weeks[w].days.length; d++) {
        for (var s = 0; s < slots.length; s++) {
          if (state.selected[Schedule.slotKey(weeks[w].days[d].iso, slots[s].minutes)]) {
            visibleSlotCount++;
          }
        }
      }
    }

    var hours = visibleSlotCount * 0.5;
    els.slotSummaryBadge.textContent = (hours % 1 === 0 ? String(hours) : hours.toFixed(1)) + ' hrs selected';
    els.textSummary.textContent = lines.length > 0
      ? lines.join('\n')
      : 'No available slots selected for the visible range.';
  }

  function renderAll() {
    renderGrid();
    renderOutputs();
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function handlePointerDown(e) {
    var cell = e.target.closest('.slot-cell');
    if (!cell) return;
    e.preventDefault();
    var key = cell.dataset.key;
    dragState.active = true;
    dragState.mode = state.selected[key] ? 'remove' : 'add';
    dragState.weekIndex = Number(cell.dataset.week);
    dragState.startDayIdx = Number(cell.dataset.day);
    dragState.startSlotIdx = Number(cell.dataset.slot);
    dragState.curDayIdx = dragState.startDayIdx;
    dragState.curSlotIdx = dragState.startSlotIdx;
    updateDragPreviewClasses();
  }

  function handlePointerMove(e) {
    if (!dragState.active) return;
    var el = document.elementFromPoint(e.clientX, e.clientY);
    if (!el) return;
    var cell = el.closest('.slot-cell');
    if (!cell) return;
    if (Number(cell.dataset.week) !== dragState.weekIndex) return;
    var nextDay = Number(cell.dataset.day);
    var nextSlot = Number(cell.dataset.slot);
    if (nextDay !== dragState.curDayIdx || nextSlot !== dragState.curSlotIdx) {
      dragState.curDayIdx = nextDay;
      dragState.curSlotIdx = nextSlot;
      updateDragPreviewClasses();
    }
  }

  function handleKeyDown(e) {
    var cell = e.target.closest('.slot-cell');
    if (!cell) return;
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      var key = cell.dataset.key;
      if (state.selected[key]) {
        delete state.selected[key];
      } else {
        state.selected[key] = true;
      }
      var w = cell.dataset.week;
      var d = cell.dataset.day;
      var s = cell.dataset.slot;
      persistState();
      renderAll();
      var refocused = els.gridContainer.querySelector('.slot-cell[data-week="' + w + '"][data-day="' + d + '"][data-slot="' + s + '"]');
      if (refocused) refocused.focus();
    }
  }

  function canvasToPngBlob(canvas) {
    return new Promise(function (resolve, reject) {
      canvas.toBlob(function (blob) {
        if (blob) resolve(blob);
        else reject(new Error('Failed to encode PNG'));
      }, 'image/png');
    });
  }

  async function copyImageToClipboard() {
    try {
      if (!navigator.clipboard || typeof window.ClipboardItem === 'undefined') {
        throw new Error('Clipboard image API is unavailable in this context');
      }
      var blob = await canvasToPngBlob(els.previewCanvas);
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      showStatus('Schedule image copied to clipboard — paste directly into your email or message!');
    } catch (err) {
      showStatus('Clipboard image copy is blocked here (often on file:// or older browsers). Use Download PNG instead.', true);
    }
  }

  async function downloadPng() {
    try {
      var blob = await canvasToPngBlob(els.previewCanvas);
      var url = URL.createObjectURL(blob);
      var link = document.createElement('a');
      link.href = url;
      link.download = 'availability-' + state.startDate + '.png';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(function () {
        URL.revokeObjectURL(url);
      }, 1000);
      showStatus('Downloaded availability-' + state.startDate + '.png');
    } catch (err) {
      showStatus('Could not export PNG: ' + err.message, true);
    }
  }

  async function copyTextSummary() {
    var text = els.textSummary.textContent;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        showStatus('Text availability summary copied to clipboard.');
        return;
      }
      throw new Error('Clipboard unavailable');
    } catch (_) {
      showStatus('Could not access clipboard automatically. You can copy from the Text Summary box.', true);
    }
  }

  function fillBusinessHours() {
    var weeks = Schedule.buildWeeks(state.startDate, state.weekCount, state.includeWeekends);
    var slots = Schedule.buildTimeSlots(state.startMinutes, state.endSlotMinutes, 30);
    for (var w = 0; w < weeks.length; w++) {
      for (var d = 0; d < weeks[w].days.length; d++) {
        var day = weeks[w].days[d];
        var dow = Schedule.parseIsoDate(day.iso).getDay();
        if (dow === 0 || dow === 6) continue;
        for (var s = 0; s < slots.length; s++) {
          var mins = slots[s].minutes;
          if (mins >= 540 && mins <= 990) { // 9:00 AM - 4:30 PM (ends at 5:00 PM)
            state.selected[Schedule.slotKey(day.iso, mins)] = true;
          }
        }
      }
    }
    persistState();
    renderAll();
    showStatus('Filled weekday 9:00 AM – 5:00 PM slots.');
  }

  function clearVisibleWeeks() {
    var weeks = Schedule.buildWeeks(state.startDate, state.weekCount, state.includeWeekends);
    var slots = Schedule.buildTimeSlots(state.startMinutes, state.endSlotMinutes, 30);
    for (var w = 0; w < weeks.length; w++) {
      for (var d = 0; d < weeks[w].days.length; d++) {
        for (var s = 0; s < slots.length; s++) {
          delete state.selected[Schedule.slotKey(weeks[w].days[d].iso, slots[s].minutes)];
        }
      }
    }
    persistState();
    renderAll();
    showStatus('Cleared visible availability slots.');
  }

  function saveWeeklyTemplate() {
    var weeks = Schedule.buildWeeks(state.startDate, state.weekCount, state.includeWeekends);
    var slots = Schedule.buildTimeSlots(state.startMinutes, state.endSlotMinutes, 30);
    var template = Schedule.extractWeeklyTemplate(weeks, slots, state.selected);
    var count = Object.keys(template).length;
    if (count === 0) {
      showStatus('Select at least one slot before saving a template.', true);
      return;
    }
    try {
      localStorage.setItem(STORAGE_TEMPLATE_KEY, JSON.stringify(template));
      showStatus('Saved ' + (count * 0.5) + ' hrs/week to your recurring template.');
    } catch (_) {
      showStatus('Unable to save template to browser storage.', true);
    }
  }

  function applyWeeklyTemplate() {
    try {
      var raw = localStorage.getItem(STORAGE_TEMPLATE_KEY);
      if (!raw) {
        showStatus('No saved template yet. Mark your usual hours and click Save Template first.', true);
        return;
      }
      var template = JSON.parse(raw);
      var weeks = Schedule.buildWeeks(state.startDate, state.weekCount, state.includeWeekends);
      var slots = Schedule.buildTimeSlots(state.startMinutes, state.endSlotMinutes, 30);
      var applied = Schedule.applyWeeklyTemplate(weeks, slots, template);
      var keys = Object.keys(applied);
      for (var i = 0; i < keys.length; i++) {
        state.selected[keys[i]] = true;
      }
      persistState();
      renderAll();
      showStatus('Applied your saved template to the visible week(s).');
    } catch (_) {
      showStatus('Could not load saved template.', true);
    }
  }

  function bindEvents() {
    els.startDate.addEventListener('change', function () {
      if (/^\d{4}-\d{2}-\d{2}$/.test(els.startDate.value)) {
        state.startDate = els.startDate.value;
        persistState();
        renderAll();
      }
    });

    els.btnPrevWeek.addEventListener('click', function () {
      state.startDate = Schedule.toIsoDate(Schedule.addDays(state.startDate, -7));
      els.startDate.value = state.startDate;
      persistState();
      renderAll();
    });

    els.btnNextWeek.addEventListener('click', function () {
      state.startDate = Schedule.toIsoDate(Schedule.addDays(state.startDate, 7));
      els.startDate.value = state.startDate;
      persistState();
      renderAll();
    });

    els.btnThisWeek.addEventListener('click', function () {
      state.startDate = Schedule.getDefaultMonday(new Date());
      els.startDate.value = state.startDate;
      persistState();
      renderAll();
    });

    els.weekCount.addEventListener('change', function () {
      state.weekCount = Number(els.weekCount.value) === 2 ? 2 : 1;
      persistState();
      renderAll();
    });

    els.dayScope.addEventListener('change', function () {
      state.includeWeekends = els.dayScope.value === 'full';
      persistState();
      renderAll();
    });

    els.timezoneSelect.addEventListener('change', function () {
      state.timezoneSelect = els.timezoneSelect.value;
      els.timezoneCustom.hidden = state.timezoneSelect !== 'custom';
      persistState();
      renderAll();
    });

    els.timezoneCustom.addEventListener('input', function () {
      state.timezoneCustom = els.timezoneCustom.value;
      persistState();
      renderAll();
    });

    els.hoursPreset.addEventListener('change', function () {
      var presetKey = els.hoursPreset.value;
      state.hoursPreset = presetKey;
      els.customHoursGroup.hidden = presetKey !== 'custom';
      if (HOUR_PRESETS[presetKey]) {
        state.startMinutes = HOUR_PRESETS[presetKey].start;
        state.endSlotMinutes = HOUR_PRESETS[presetKey].end;
        els.customStart.value = String(state.startMinutes);
        els.customEnd.value = String(state.endSlotMinutes);
      }
      persistState();
      renderAll();
    });

    function onCustomHoursChange() {
      var s = Number(els.customStart.value);
      var e = Number(els.customEnd.value);
      if (e < s) {
        e = s;
        els.customEnd.value = String(e);
      }
      state.startMinutes = s;
      state.endSlotMinutes = e;
      persistState();
      renderAll();
    }

    els.customStart.addEventListener('change', onCustomHoursChange);
    els.customEnd.addEventListener('change', onCustomHoursChange);

    els.themeSelect.addEventListener('change', function () {
      var nextTheme = els.themeSelect.value;
      state.themeId = (nextTheme === 'modern' || nextTheme === 'velar') ? nextTheme : 'excel';
      persistState();
      renderAll();
    });

    els.gridContainer.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', commitDragSelection);
    window.addEventListener('pointercancel', commitDragSelection);
    els.gridContainer.addEventListener('keydown', handleKeyDown);

    els.btnCopyImage.addEventListener('click', copyImageToClipboard);
    els.btnDownloadPng.addEventListener('click', downloadPng);
    els.btnCopyText.addEventListener('click', copyTextSummary);
    els.btnCopyTextInline.addEventListener('click', copyTextSummary);
    els.btnFill9to5.addEventListener('click', fillBusinessHours);
    els.btnSaveTemplate.addEventListener('click', saveWeeklyTemplate);
    els.btnApplyTemplate.addEventListener('click', applyWeeklyTemplate);
    els.btnClearAll.addEventListener('click', clearVisibleWeeks);
  }

  function init() {
    populateCustomHourSelects();
    loadPersistedState();
    syncControlsFromState();
    bindEvents();
    renderAll();
  }

  init();
})();
