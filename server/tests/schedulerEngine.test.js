const test = require('node:test');
const assert = require('node:assert/strict');
const {
  detectConflicts,
  checkCandidateSlot,
  autoScheduleTasks,
} = require('../src/services/schedulerEngine');

test('detectConflicts allows exact back-to-back tasks without false positives', () => {
  const tasks = [
    { id: 1, title: 'Block A', scheduled_start: '09:00', scheduled_end: '10:00', status: 'todo' },
    { id: 2, title: 'Block B', scheduled_start: '10:00', scheduled_end: '11:00', status: 'todo' },
  ];
  const res = detectConflicts(tasks);
  assert.equal(res.hasConflicts, false);
  assert.equal(res.conflictTaskIds.length, 0);
});

test('detectConflicts catches partial overlap and computes exact overlap minutes', () => {
  const tasks = [
    { id: 10, title: 'Deep Coding', scheduled_start: '09:00', scheduled_end: '10:30', status: 'todo' },
    { id: 20, title: 'Client Call', scheduled_start: '10:00', scheduled_end: '11:00', status: 'todo' },
  ];
  const res = detectConflicts(tasks);
  assert.equal(res.hasConflicts, true);
  assert.deepEqual(res.conflictTaskIds.sort(), [10, 20]);
  assert.equal(res.pairs[0].overlapMins, 30);
});

test('autoScheduleTasks respects hard-locked meetings and aligns high-energy tasks to peak windows', () => {
  const fixedTasks = [
    {
      id: 1,
      title: 'Locked Team Standup',
      scheduled_start: '10:00',
      scheduled_end: '10:30',
      is_locked: 1,
      status: 'todo',
    },
  ];

  const candidateTasks = [
    { id: 2, title: 'Reply Admin Emails', priority: 'urgent', energy_level: 'low', estimated_mins: 30 },
    { id: 3, title: 'Build Auth Microservice', priority: 'urgent_important', energy_level: 'high', estimated_mins: 60 },
  ];

  const energyBlocks = [
    { label: 'Morning Peak', start_time: '08:30', end_time: '12:00', energy_level: 'high' },
    { label: 'Afternoon Dip', start_time: '13:30', end_time: '15:30', energy_level: 'low' },
  ];

  const result = autoScheduleTasks({
    fixedTasks,
    candidateTasks,
    workStart: '08:30',
    workEnd: '17:00',
    energyBlocks,
    autoBufferMins: 10,
    dailyFocusCapMins: 360,
  });

  assert.equal(result.placements.length, 2);
  assert.equal(result.overflowTasks.length, 0);

  const highTask = result.placements.find((p) => p.id === 3);
  const lowTask = result.placements.find((p) => p.id === 2);

  // High-priority deep work lands in morning peak before the 10:00 locked meeting
  assert.equal(highTask.scheduled_start, '08:30');
  assert.equal(highTask.scheduled_end, '09:30');

  // Low-energy admin task gets matched to Afternoon Dip window!
  assert.equal(lowTask.scheduled_start, '13:30');
  assert.equal(lowTask.scheduled_end, '14:00');
});

test('autoScheduleTasks flags overflow tasks for Smart Rollover when day is full', () => {
  const fixedTasks = [
    { id: 1, title: 'All-Day Workshop', scheduled_start: '09:00', scheduled_end: '16:30', is_locked: 1, status: 'todo' },
  ];
  const candidateTasks = [
    { id: 2, title: '2-Hour Architecture Review', priority: 'important', energy_level: 'high', estimated_mins: 120 },
  ];

  const result = autoScheduleTasks({
    fixedTasks,
    candidateTasks,
    workStart: '09:00',
    workEnd: '17:00',
  });

  assert.equal(result.placements.length, 0);
  assert.equal(result.overflowTasks.length, 1);
  assert.equal(result.overflowTasks[0].task.id, 2);
});

test('checkCandidateSlot excludes the task being dragged so resizing itself never self-conflicts', () => {
  const existing = [
    { id: 5, title: 'Refactor UI', scheduled_start: '14:00', scheduled_end: '15:00', status: 'todo' },
  ];
  const check = checkCandidateSlot(existing, '14:15', '15:15', 5);
  assert.equal(check.valid, true);
});
