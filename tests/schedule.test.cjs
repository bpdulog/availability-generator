'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Schedule = require('../schedule.js');
const Renderer = require('../renderer.js');

test('parseIsoDate and toIsoDate round-trip valid dates and reject invalid dates', () => {
  const d = Schedule.parseIsoDate('2024-03-11');
  assert.equal(Schedule.toIsoDate(d), '2024-03-11');
  assert.throws(() => Schedule.parseIsoDate('2024-02-30'));
  assert.throws(() => Schedule.parseIsoDate('not-a-date'));
});

test('formatDayMonth matches Excel d-mmm format', () => {
  assert.equal(Schedule.formatDayMonth('2024-03-11'), '11-Mar');
  assert.equal(Schedule.formatDayMonth('2024-04-01'), '1-Apr');
  assert.equal(Schedule.formatDayMonth('2026-11-30'), '30-Nov');
});

test('getDefaultMonday selects current week Monday on weekdays and next Monday on weekends', () => {
  // Wednesday Nov 25, 2026 -> Monday Nov 23, 2026
  assert.equal(Schedule.getDefaultMonday(new Date(2026, 10, 25, 10, 0)), '2026-11-23');
  // Saturday Nov 28, 2026 -> Monday Nov 30, 2026
  assert.equal(Schedule.getDefaultMonday(new Date(2026, 10, 28, 10, 0)), '2026-11-30');
  // Sunday Nov 29, 2026 -> Monday Nov 30, 2026
  assert.equal(Schedule.getDefaultMonday(new Date(2026, 10, 29, 10, 0)), '2026-11-30');
});

test('buildTimeSlots produces Excel default 22 half-hour slots from 9:00 AM to 7:30 PM', () => {
  const slots = Schedule.buildTimeSlots(540, 1170, 30);
  assert.equal(slots.length, 22);
  assert.equal(slots[0].label, '9:00 AM');
  assert.equal(slots[0].hourBandIndex, 0);
  assert.equal(slots[2].label, '10:00 AM');
  assert.equal(slots[2].hourBandIndex, 1);
  assert.equal(slots[21].label, '7:30 PM');
  assert.equal(slots[21].hourBandIndex, 10);
});

test('buildWeeks builds 1 or 2 weeks with Mon-Fri or Mon-Sun', () => {
  const oneWeek = Schedule.buildWeeks('2024-03-11', 1, false);
  assert.equal(oneWeek.length, 1);
  assert.equal(oneWeek[0].days.length, 5);
  assert.equal(oneWeek[0].days[0].dayName, 'Monday');
  assert.equal(oneWeek[0].days[4].dateLabel, '15-Mar');

  const twoWeeksFull = Schedule.buildWeeks('2024-03-11', 2, true);
  assert.equal(twoWeeksFull.length, 2);
  assert.equal(twoWeeksFull[0].days.length, 7);
  assert.equal(twoWeeksFull[1].days[0].iso, '2024-03-18');
  assert.equal(twoWeeksFull[1].days[6].dayName, 'Sunday');
});

test('summarizeAvailability merges contiguous slots and formats ranges cleanly', () => {
  const weeks = Schedule.buildWeeks('2024-03-11', 1, false);
  const slots = Schedule.buildTimeSlots(540, 1170, 30);
  const selected = {
    [Schedule.slotKey('2024-03-11', 750)]: true, // 12:30 PM
    [Schedule.slotKey('2024-03-11', 780)]: true, // 1:00 PM
    [Schedule.slotKey('2024-03-11', 810)]: true, // 1:30 PM
    [Schedule.slotKey('2024-03-11', 960)]: true, // 4:00 PM
    [Schedule.slotKey('2024-03-12', 630)]: true, // 10:30 AM
    [Schedule.slotKey('2024-03-12', 660)]: true  // 11:00 AM
  };

  const lines = Schedule.summarizeAvailability(weeks, slots, selected, 'ET', 30);
  assert.deepEqual(lines, [
    'Monday (11-Mar): 12:30 PM - 2:00 PM, 4:00 PM - 4:30 PM ET',
    'Tuesday (12-Mar): 10:30 AM - 11:30 AM ET'
  ]);
});

test('extractWeeklyTemplate and applyWeeklyTemplate transfer patterns across weeks', () => {
  const week1 = Schedule.buildWeeks('2026-11-30', 1, false);
  const week2 = Schedule.buildWeeks('2026-12-07', 1, false);
  const slots = Schedule.buildTimeSlots(540, 1170, 30);

  const selected = {
    [Schedule.slotKey('2026-11-30', 600)]: true, // Monday 10:00 AM
    [Schedule.slotKey('2026-12-02', 840)]: true  // Wednesday 2:00 PM
  };

  const template = Schedule.extractWeeklyTemplate(week1, slots, selected);
  const applied = Schedule.applyWeeklyTemplate(week2, slots, template);

  assert.equal(applied[Schedule.slotKey('2026-12-07', 600)], true);
  assert.equal(applied[Schedule.slotKey('2026-12-09', 840)], true);
  assert.equal(Object.keys(applied).length, 2);
});

test('computeLayout calculates positive dimensions for 1-week and 2-week cards', () => {
  const slots = Schedule.buildTimeSlots(540, 1170, 30);
  const oneWeekLayout = Renderer.computeLayout(Schedule.buildWeeks('2026-11-30', 1, false), slots);
  const twoWeekLayout = Renderer.computeLayout(Schedule.buildWeeks('2026-11-30', 2, false), slots);
  assert.ok(oneWeekLayout.totalWidth > 600);
  assert.ok(oneWeekLayout.totalHeight > 500);
  assert.ok(twoWeekLayout.totalWidth > oneWeekLayout.totalWidth * 2);
});
