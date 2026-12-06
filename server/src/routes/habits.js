const express = require('express');
const { getDb } = require('../db/database');
const { formatLocalDate } = require('../db/seedDemo');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();
router.use(authMiddleware);

function computeHabitStreaks(completedDatesSet, referenceDateStr) {
  const ref = new Date(`${referenceDateStr}T12:00:00`);
  let currentStreak = 0;

  // Count consecutive days backward from today (or yesterday if today not yet ticked)
  let cursor = new Date(ref);
  if (!completedDatesSet.has(formatLocalDate(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (completedDatesSet.has(formatLocalDate(cursor))) {
    currentStreak++;
    cursor.setDate(cursor.getDate() - 1);
  }

  // Best streak across sorted dates
  const sorted = Array.from(completedDatesSet).sort();
  let bestStreak = 0;
  let run = 0;
  let prevDate = null;
  for (const dStr of sorted) {
    const curr = new Date(`${dStr}T12:00:00`);
    if (prevDate) {
      const diffDays = Math.round((curr - prevDate) / (1000 * 60 * 60 * 24));
      run = diffDays === 1 ? run + 1 : 1;
    } else {
      run = 1;
    }
    if (run > bestStreak) bestStreak = run;
    prevDate = curr;
  }

  return { currentStreak, bestStreak: Math.max(bestStreak, currentStreak) };
}

function buildHabitsPayload(db, userId, dateStr) {
  const habits = db
    .prepare('SELECT * FROM habits WHERE user_id = ? ORDER BY id ASC')
    .all(userId);
  const allLogs = db
    .prepare('SELECT habit_id, completed_date FROM habit_logs WHERE user_id = ?')
    .all(userId);

  const logsByHabit = new Map();
  const countByDate = new Map();

  for (const row of allLogs) {
    if (!logsByHabit.has(row.habit_id)) logsByHabit.set(row.habit_id, new Set());
    logsByHabit.get(row.habit_id).add(row.completed_date);
    countByDate.set(row.completed_date, (countByDate.get(row.completed_date) || 0) + 1);
  }

  const todayStr = formatLocalDate(new Date());
  const enrichedHabits = habits.map((h) => {
    const set = logsByHabit.get(h.id) || new Set();
    const { currentStreak, bestStreak } = computeHabitStreaks(set, todayStr);
    return {
      ...h,
      completedOnDate: set.has(dateStr),
      currentStreak,
      bestStreak,
      totalCompletions: set.size,
    };
  });

  // 84-day (12 weeks) GitHub-style Contribution Heatmap
  const heatmap = [];
  const totalHabits = Math.max(1, habits.length);
  const anchor = new Date();
  for (let i = 83; i >= 0; i--) {
    const d = new Date(anchor);
    d.setDate(d.getDate() - i);
    const dStr = formatLocalDate(d);
    const count = countByDate.get(dStr) || 0;
    const ratio = count / totalHabits;
    let level = 0;
    if (count > 0 && ratio <= 0.25) level = 1;
    else if (ratio > 0.25 && ratio <= 0.5) level = 2;
    else if (ratio > 0.5 && ratio < 1) level = 3;
    else if (ratio >= 1) level = 4;

    heatmap.push({
      date: dStr,
      dayOfWeek: d.getDay(),
      count,
      totalHabits: habits.length,
      level,
    });
  }

  return {
    date: dateStr,
    habits: enrichedHabits,
    heatmap,
  };
}

router.get('/', (req, res) => {
  const db = getDb();
  const dateStr = req.query.date || formatLocalDate(new Date());
  return res.json(buildHabitsPayload(db, req.user.id, dateStr));
});

router.post('/', (req, res) => {
  const db = getDb();
  const {
    habit_name,
    habit_name_bm,
    icon = 'sparkles',
    color_hex = '#10b981',
    target_days_per_week = 7,
    preferred_time = '08:00',
  } = req.body || {};

  if (!habit_name || !String(habit_name).trim()) {
    return res.status(400).json({ error: 'Habit name is required' });
  }

  db.prepare(`
    INSERT INTO habits (user_id, habit_name, habit_name_bm, icon, color_hex, target_days_per_week, preferred_time)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    req.user.id,
    String(habit_name).trim(),
    String(habit_name_bm || habit_name).trim(),
    icon,
    color_hex,
    Number(target_days_per_week) || 7,
    preferred_time
  );

  const dateStr = formatLocalDate(new Date());
  return res.status(201).json(buildHabitsPayload(db, req.user.id, dateStr));
});

router.post('/:id/toggle', (req, res) => {
  const db = getDb();
  const habitId = Number(req.params.id);
  const dateStr = req.body?.date || formatLocalDate(new Date());

  const habit = db
    .prepare('SELECT id FROM habits WHERE id = ? AND user_id = ?')
    .get(habitId, req.user.id);
  if (!habit) {
    return res.status(404).json({ error: 'Habit not found' });
  }

  const existing = db
    .prepare('SELECT id FROM habit_logs WHERE habit_id = ? AND completed_date = ?')
    .get(habitId, dateStr);

  if (existing) {
    db.prepare('DELETE FROM habit_logs WHERE id = ?').run(existing.id);
  } else {
    db.prepare('INSERT INTO habit_logs (habit_id, user_id, completed_date) VALUES (?, ?, ?)').run(
      habitId,
      req.user.id,
      dateStr
    );
  }

  return res.json(buildHabitsPayload(db, req.user.id, dateStr));
});

router.delete('/:id', (req, res) => {
  const db = getDb();
  const habitId = Number(req.params.id);
  db.prepare('DELETE FROM habits WHERE id = ? AND user_id = ?').run(habitId, req.user.id);
  return res.json(buildHabitsPayload(db, req.user.id, formatLocalDate(new Date())));
});

module.exports = router;
