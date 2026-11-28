(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./schedule.js'));
  } else {
    root.AvailabilityRenderer = factory(root.AvailabilitySchedule);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Schedule) {
  'use strict';

  /**
   * Compute layout dimensions for a single week block or two side-by-side week blocks.
   */
  function computeLayout(weeks, slots, options) {
    var opts = options || {};
    var daysCount = weeks[0].days.length;
    var timeColWidth = opts.timeColWidth || 96;
    var dayColWidth = opts.dayColWidth || (daysCount > 5 ? 104 : 116);
    var bannerHeight = 28;
    var headerHeight = 28;
    var dateHeight = 26;
    var rowHeight = 24;
    var weekGap = weeks.length > 1 ? 36 : 0;
    var padding = opts.padding != null ? opts.padding : 16;

    var blockWidth = timeColWidth + daysCount * dayColWidth;
    var totalWidth = padding * 2 + blockWidth * weeks.length + weekGap * (weeks.length - 1);
    var totalHeight = padding * 2 + bannerHeight + headerHeight + dateHeight + slots.length * rowHeight;

    return {
      timeColWidth: timeColWidth,
      dayColWidth: dayColWidth,
      bannerHeight: bannerHeight,
      headerHeight: headerHeight,
      dateHeight: dateHeight,
      rowHeight: rowHeight,
      weekGap: weekGap,
      padding: padding,
      blockWidth: blockWidth,
      totalWidth: totalWidth,
      totalHeight: totalHeight
    };
  }

  /**
   * Render the availability schedule onto an HTML5 Canvas at high DPI (scale = 2 by default).
   */
  function renderToCanvas(canvas, state) {
    var scale = state.scale || 2;
    var theme = Schedule.THEMES[state.themeId] || Schedule.THEMES.excel;
    var weeks = Schedule.buildWeeks(state.startDate, state.weekCount, state.includeWeekends);
    var slots = Schedule.buildTimeSlots(state.startMinutes, state.endSlotMinutes, 30);
    var layout = computeLayout(weeks, slots);
    var drawsCellRules = theme.id === 'modern' || theme.id === 'velar';

    canvas.width = Math.round(layout.totalWidth * scale);
    canvas.height = Math.round(layout.totalHeight * scale);
    canvas.style.width = layout.totalWidth + 'px';
    canvas.style.height = layout.totalHeight + 'px';

    var ctx = canvas.getContext('2d');
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.textBaseline = 'middle';

    // Outer white background
    ctx.fillStyle = theme.outerBg;
    ctx.fillRect(0, 0, layout.totalWidth, layout.totalHeight);

    var tzText = (state.timezoneLabel || 'ET').trim();
    var bannerText = state.bannerText && state.bannerText.trim()
      ? state.bannerText.trim()
      : 'Times are in ' + (tzText || 'ET');

    for (var w = 0; w < weeks.length; w++) {
      var week = weeks[w];
      var bx = layout.padding + w * (layout.blockWidth + layout.weekGap);
      var by = layout.padding;

      // 1. Banner row ("Times are in ET")
      ctx.fillStyle = theme.bannerBg;
      ctx.fillRect(bx, by, layout.blockWidth, layout.bannerHeight);
      ctx.fillStyle = theme.bannerText;
      ctx.font = 'bold 13px ' + theme.fontFamily;
      ctx.textAlign = 'center';
      ctx.fillText(bannerText, bx + layout.blockWidth / 2, by + layout.bannerHeight / 2 + 0.5);

      // 2. Weekday header row
      var hy = by + layout.bannerHeight;
      ctx.fillStyle = theme.headerBg;
      ctx.fillRect(bx, hy, layout.blockWidth, layout.headerHeight);
      ctx.fillStyle = theme.headerText;
      ctx.font = 'bold 13px ' + theme.fontFamily;
      ctx.textAlign = 'center';
      for (var d = 0; d < week.days.length; d++) {
        var dx = bx + layout.timeColWidth + d * layout.dayColWidth;
        ctx.fillText(week.days[d].dayName, dx + layout.dayColWidth / 2, hy + layout.headerHeight / 2 + 0.5);
      }

      // 3. Date subheader row (d-mmm)
      var dy = hy + layout.headerHeight;
      ctx.fillStyle = theme.dateBg;
      ctx.fillRect(bx, dy, layout.blockWidth, layout.dateHeight);
      ctx.fillStyle = theme.dateText;
      ctx.font = 'bold 12.5px ' + theme.fontFamily;
      ctx.textAlign = 'center';
      for (var d2 = 0; d2 < week.days.length; d2++) {
        var dx2 = bx + layout.timeColWidth + d2 * layout.dayColWidth;
        ctx.fillText(week.days[d2].dateLabel, dx2 + layout.dayColWidth / 2, dy + layout.dateHeight / 2 + 0.5);
      }
      // Thin bottom border below date row
      ctx.strokeStyle = theme.dateBorder;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(bx, dy + layout.dateHeight - 0.5);
      ctx.lineTo(bx + layout.blockWidth, dy + layout.dateHeight - 0.5);
      ctx.stroke();

      // 4. Time slot rows
      var gridTop = dy + layout.dateHeight;
      for (var s = 0; s < slots.length; s++) {
        var slot = slots[s];
        var ry = gridTop + s * layout.rowHeight;
        var isShadedBand = slot.hourBandIndex % 2 === 1;
        var rowBg = isShadedBand ? theme.rowOddBg : theme.rowEvenBg;

        // Time column background
        ctx.fillStyle = rowBg;
        ctx.fillRect(bx, ry, layout.timeColWidth, layout.rowHeight);

        // Day cells background + available highlight
        for (var d3 = 0; d3 < week.days.length; d3++) {
          var cx = bx + layout.timeColWidth + d3 * layout.dayColWidth;
          var key = Schedule.slotKey(week.days[d3].iso, slot.minutes);
          var isSelected = Boolean(state.selected[key]);

          ctx.fillStyle = isSelected ? theme.availableBg : rowBg;
          ctx.fillRect(cx, ry, layout.dayColWidth, layout.rowHeight);

          if (drawsCellRules && !isSelected) {
            ctx.strokeStyle = theme.cellRule || 'rgba(148, 163, 184, 0.22)';
            ctx.lineWidth = 0.75;
            ctx.beginPath();
            ctx.moveTo(cx + 0.5, ry);
            ctx.lineTo(cx + 0.5, ry + layout.rowHeight);
            ctx.stroke();
          }
        }

        // Hairline borders on shaded 1-hour bands (matching Excel sheet)
        if (isShadedBand) {
          var isTopOfHour = s === 0 || slots[s - 1].hourBandIndex !== slot.hourBandIndex;
          var isBottomOfHour = s === slots.length - 1 || slots[s + 1].hourBandIndex !== slot.hourBandIndex;
          ctx.strokeStyle = theme.rowHairBorder;
          ctx.lineWidth = 0.75;
          if (isTopOfHour) {
            ctx.beginPath();
            ctx.moveTo(bx, ry + 0.5);
            ctx.lineTo(bx + layout.blockWidth, ry + 0.5);
            ctx.stroke();
          }
          if (isBottomOfHour) {
            ctx.beginPath();
            ctx.moveTo(bx, ry + layout.rowHeight - 0.5);
            ctx.lineTo(bx + layout.blockWidth, ry + layout.rowHeight - 0.5);
            ctx.stroke();
          }
        }

        // Time label text (right-aligned slightly inside time column, or left-aligned like Excel)
        ctx.fillStyle = theme.timeText;
        ctx.font = '12px ' + theme.fontFamily;
        ctx.textAlign = 'right';
        ctx.fillText(slot.label, bx + layout.timeColWidth - 10, ry + layout.rowHeight / 2 + 0.5);
      }

      // Subtle outer frame in modern and velar themes
      if (drawsCellRules) {
        ctx.strokeStyle = theme.frameBorder || '#CBD5E1';
        ctx.lineWidth = 1;
        ctx.strokeRect(bx + 0.5, by + 0.5, layout.blockWidth - 1, layout.totalHeight - layout.padding * 2 - 1);
      }
    }

    return layout;
  }

  return {
    computeLayout: computeLayout,
    renderToCanvas: renderToCanvas
  };
});
