(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.AvailabilitySchedule = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var MONTHS_SHORT = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
  ];

  var DAY_NAMES = [
    'Sunday', 'Monday', 'Tuesday', 'Wednesday',
    'Thursday', 'Friday', 'Saturday'
  ];

  var THEMES = {
    excel: {
      id: 'excel',
      label: 'Classic Excel',
      outerBg: '#FFFFFF',
      bannerBg: '#D9D9D9',
      bannerText: '#000000',
      headerBg: '#1F4E78',
      headerText: '#FFFFFF',
      dateBg: '#FFFFFF',
      dateText: '#000000',
      dateBorder: '#000000',
      rowEvenBg: '#FFFFFF',
      rowOddBg: '#D9D9D9',
      rowHairBorder: '#BFBFBF',
      timeText: '#000000',
      availableBg: '#00B050',
      availableBorder: '#009E47',
      gridGapBg: '#FFFFFF',
      fontFamily: 'Arial, Helvetica, sans-serif'
    },
    modern: {
      id: 'modern',
      label: 'Modern Clean',
      outerBg: '#FFFFFF',
      bannerBg: '#F1F5F9',
      bannerText: '#0F172A',
      headerBg: '#1E293B',
      headerText: '#FFFFFF',
      dateBg: '#FFFFFF',
      dateText: '#334155',
      dateBorder: '#CBD5E1',
      rowEvenBg: '#FFFFFF',
      rowOddBg: '#F8FAFC',
      rowHairBorder: '#E2E8F0',
      timeText: '#475569',
      availableBg: '#16A34A',
      availableBorder: '#15803D',
      gridGapBg: '#FFFFFF',
      cellRule: 'rgba(148, 163, 184, 0.22)',
      frameBorder: '#CBD5E1',
      fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
    },
    velar: {
      id: 'velar',
      label: 'Velar',
      outerBg: '#F5F0EA',
      bannerBg: '#1A1A1A',
      bannerText: '#E8E4DF',
      headerBg: '#213138',
      headerText: '#F5F0EA',
      dateBg: '#F5F0EA',
      dateText: '#213138',
      dateBorder: 'rgba(33, 49, 56, 0.45)',
      rowEvenBg: '#F5F0EA',
      rowOddBg: '#EDE5D9',
      rowHairBorder: '#D5C9B9',
      timeText: '#4C5A5F',
      availableBg: '#213138',
      availableBorder: '#182A30',
      gridGapBg: '#F5F0EA',
      cellRule: 'rgba(33, 49, 56, 0.10)',
      frameBorder: '#213138',
      fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
    }
  };

  /**
   * Parse an ISO date string (YYYY-MM-DD) into a local Date at noon to avoid DST edge issues.
   */
  function parseIsoDate(iso) {
    if (typeof iso !== 'string') {
      throw new Error('Expected YYYY-MM-DD string');
    }
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
    if (!m) {
      throw new Error('Invalid ISO date: ' + iso);
    }
    var year = Number(m[1]);
    var month = Number(m[2]) - 1;
    var day = Number(m[3]);
    var d = new Date(year, month, day, 12, 0, 0, 0);
    if (d.getFullYear() !== year || d.getMonth() !== month || d.getDate() !== day) {
      throw new Error('Non-existent calendar date: ' + iso);
    }
    return d;
  }

  /**
   * Format a Date as YYYY-MM-DD in local calendar time.
   */
  function toIsoDate(date) {
    var y = date.getFullYear();
    var m = String(date.getMonth() + 1).padStart(2, '0');
    var d = String(date.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + d;
  }

  /**
   * Add whole calendar days to a Date or YYYY-MM-DD string and return a new Date at noon.
   */
  function addDays(dateOrIso, days) {
    var base = typeof dateOrIso === 'string'
      ? parseIsoDate(dateOrIso)
      : new Date(dateOrIso.getFullYear(), dateOrIso.getMonth(), dateOrIso.getDate(), 12, 0, 0, 0);
    base.setDate(base.getDate() + days);
    return base;
  }

  /**
   * Return the default Monday for scheduling:
   * - Mon..Fri: Monday of the current week
   * - Sat..Sun: Monday of the upcoming week
   */
  function getDefaultMonday(referenceDate) {
    var ref = referenceDate instanceof Date ? referenceDate : new Date();
    var d = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate(), 12, 0, 0, 0);
    var dow = d.getDay(); // 0=Sun, 1=Mon, ..., 6=Sat
    if (dow === 0) {
      d.setDate(d.getDate() + 1);
    } else if (dow === 6) {
      d.setDate(d.getDate() + 2);
    } else {
      d.setDate(d.getDate() - (dow - 1));
    }
    return toIsoDate(d);
  }

  /**
   * Format a Date or YYYY-MM-DD string in Excel's `d-mmm` style (e.g., `11-Mar`, `1-Dec`).
   */
  function formatDayMonth(dateOrIso) {
    var d = typeof dateOrIso === 'string' ? parseIsoDate(dateOrIso) : dateOrIso;
    return d.getDate() + '-' + MONTHS_SHORT[d.getMonth()];
  }

  /**
   * Get weekday display name for a Date or YYYY-MM-DD string.
   */
  function getDayName(dateOrIso) {
    var d = typeof dateOrIso === 'string' ? parseIsoDate(dateOrIso) : dateOrIso;
    return DAY_NAMES[d.getDay()];
  }

  /**
   * Format minutes from midnight (e.g. 540 -> "9:00 AM", 780 -> "1:00 PM").
   */
  function formatMinutes(totalMinutes) {
    var mins = ((totalMinutes % 1440) + 1440) % 1440;
    var h24 = Math.floor(mins / 60);
    var m = mins % 60;
    var period = h24 >= 12 ? 'PM' : 'AM';
    var h12 = h24 % 12;
    if (h12 === 0) h12 = 12;
    return h12 + ':' + String(m).padStart(2, '0') + ' ' + period;
  }

  /**
   * Build 30-minute slot start times from startMinutes to endSlotMinutes inclusive.
   * Excel default: 9:00 AM (540) through 7:30 PM (1170), 22 rows.
   */
  function buildTimeSlots(startMinutes, endSlotMinutes, stepMinutes) {
    var start = typeof startMinutes === 'number' ? startMinutes : 540;
    var end = typeof endSlotMinutes === 'number' ? endSlotMinutes : 1170;
    var step = typeof stepMinutes === 'number' && stepMinutes > 0 ? stepMinutes : 30;
    if (end < start) {
      throw new Error('End time must be on or after start time');
    }
    var slots = [];
    for (var m = start; m <= end; m += step) {
      slots.push({
        minutes: m,
        label: formatMinutes(m),
        hourBandIndex: Math.floor((m - start) / (step * 2))
      });
    }
    return slots;
  }

  /**
   * Build week blocks (each with 5 weekdays or 7 days) from startIso.
   */
  function buildWeeks(startIso, weekCount, includeWeekends) {
    var weeks = [];
    var count = weekCount === 2 ? 2 : 1;
    var daysPerWeek = includeWeekends ? 7 : 5;
    var start = parseIsoDate(startIso);
    for (var w = 0; w < count; w++) {
      var days = [];
      for (var d = 0; d < daysPerWeek; d++) {
        var date = addDays(start, w * 7 + d);
        var iso = toIsoDate(date);
        days.push({
          iso: iso,
          dayName: getDayName(date),
          dateLabel: formatDayMonth(date),
          dayIndex: d
        });
      }
      weeks.push({
        weekIndex: w,
        days: days
      });
    }
    return weeks;
  }

  /**
   * Key for a specific cell in the availability map: `${isoDate}|${minutes}`.
   */
  function slotKey(isoDate, minutes) {
    return isoDate + '|' + minutes;
  }

  /**
   * Summarize selected availability cells into clean contiguous time ranges per day.
   */
  function summarizeAvailability(weeks, slots, selectedMap, timezoneLabel, stepMinutes) {
    var step = typeof stepMinutes === 'number' && stepMinutes > 0 ? stepMinutes : 30;
    var tz = (timezoneLabel || 'ET').trim();
    var lines = [];

    for (var w = 0; w < weeks.length; w++) {
      var days = weeks[w].days;
      for (var d = 0; d < days.length; d++) {
        var day = days[d];
        var ranges = [];
        var rangeStart = null;
        var rangeEnd = null;

        for (var s = 0; s < slots.length; s++) {
          var mins = slots[s].minutes;
          var active = Boolean(selectedMap[slotKey(day.iso, mins)]);
          if (active) {
            if (rangeStart === null) {
              rangeStart = mins;
              rangeEnd = mins + step;
            } else if (mins === rangeEnd) {
              rangeEnd = mins + step;
            } else {
              ranges.push(formatMinutes(rangeStart) + ' - ' + formatMinutes(rangeEnd));
              rangeStart = mins;
              rangeEnd = mins + step;
            }
          }
        }
        if (rangeStart !== null) {
          ranges.push(formatMinutes(rangeStart) + ' - ' + formatMinutes(rangeEnd));
        }
        if (ranges.length > 0) {
          lines.push(day.dayName + ' (' + day.dateLabel + '): ' + ranges.join(', ') + (tz ? ' ' + tz : ''));
        }
      }
    }

    return lines;
  }

  /**
   * Convert a date-keyed selection map into a weekday-relative template (dow 0..6 + minutes)
   * so the user can save recurring availability and stamp it onto any week.
   */
  function extractWeeklyTemplate(weeks, slots, selectedMap) {
    var template = {};
    for (var w = 0; w < weeks.length; w++) {
      var days = weeks[w].days;
      for (var d = 0; d < days.length; d++) {
        var day = days[d];
        var dow = parseIsoDate(day.iso).getDay();
        for (var s = 0; s < slots.length; s++) {
          var mins = slots[s].minutes;
          if (selectedMap[slotKey(day.iso, mins)]) {
            template[dow + '|' + mins] = true;
          }
        }
      }
    }
    return template;
  }

  /**
   * Apply a weekday-relative template onto the currently displayed weeks.
   */
  function applyWeeklyTemplate(weeks, slots, template) {
    var nextMap = {};
    for (var w = 0; w < weeks.length; w++) {
      var days = weeks[w].days;
      for (var d = 0; d < days.length; d++) {
        var day = days[d];
        var dow = parseIsoDate(day.iso).getDay();
        for (var s = 0; s < slots.length; s++) {
          var mins = slots[s].minutes;
          if (template[dow + '|' + mins]) {
            nextMap[slotKey(day.iso, mins)] = true;
          }
        }
      }
    }
    return nextMap;
  }

  return {
    THEMES: THEMES,
    parseIsoDate: parseIsoDate,
    toIsoDate: toIsoDate,
    addDays: addDays,
    getDefaultMonday: getDefaultMonday,
    formatDayMonth: formatDayMonth,
    getDayName: getDayName,
    formatMinutes: formatMinutes,
    buildTimeSlots: buildTimeSlots,
    buildWeeks: buildWeeks,
    slotKey: slotKey,
    summarizeAvailability: summarizeAvailability,
    extractWeeklyTemplate: extractWeeklyTemplate,
    applyWeeklyTemplate: applyWeeklyTemplate
  };
});
