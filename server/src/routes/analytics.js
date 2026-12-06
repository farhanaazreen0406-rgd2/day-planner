const express = require('express');
const { getDb } = require('../db/database');
const { formatLocalDate } = require('../db/seedDemo');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();

// Public Read-Only Availability Link (Mini-Calendly — hides private task titles!)
router.get('/public/availability/:username', (req, res) => {
  const db = getDb();
  const user = db
    .prepare('SELECT id, name, username, work_start_time, work_end_time FROM users WHERE username = ?')
    .get(req.params.username);

  if (!user) {
    return res.status(404).json({ error: 'Public profile not found' });
  }

  const dateStr = req.query.date || formatLocalDate(new Date());
  const busyBlocks = db
    .prepare(`
      SELECT scheduled_start, scheduled_end
      FROM tasks
      WHERE user_id = ?
        AND task_date = ?
        AND scheduled_start IS NOT NULL
        AND scheduled_end IS NOT NULL
        AND status != 'rolled_over'
      ORDER BY scheduled_start ASC
    `)
    .all(user.id, dateStr)
    .map((b) => ({
      start: b.scheduled_start,
      end: b.scheduled_end,
      label: 'Busy',
    }));

  return res.json({
    owner: {
      name: user.name,
      username: user.username,
      work_start_time: user.work_start_time,
      work_end_time: user.work_end_time,
    },
    date: dateStr,
    busyBlocks,
  });
});

// Protected Analytics Summary
router.get('/summary', authMiddleware, (req, res) => {
  const db = getDb();
  const userId = req.user.id;
  const today = new Date();
  const sevenDaysAgo = new Date(today);
  sevenDaysAgo.setDate(today.getDate() - 6);

  const fromDate = formatLocalDate(sevenDaysAgo);
  const toDate = formatLocalDate(today);

  // 1. Daily Trend (7 days)
  const weekTasks = db
    .prepare(`
      SELECT t.*, c.name as category_name, c.name_bm as category_name_bm, c.color_hex as category_color
      FROM tasks t
      LEFT JOIN categories c ON c.id = t.category_id
      WHERE t.user_id = ? AND t.task_date BETWEEN ? AND ?
    `)
    .all(userId, fromDate, toDate);

  const dailyMap = new Map();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const dStr = formatLocalDate(d);
    dailyMap.set(dStr, {
      date: dStr,
      dayShort: d.toLocaleDateString('en-US', { weekday: 'short' }),
      totalTasks: 0,
      completedTasks: 0,
      estimatedMins: 0,
      actualMins: 0,
    });
  }

  let totalTasks = 0;
  let completedTasks = 0;
  let totalFocusMins = 0;
  const categoryStats = new Map();
  const hourlyProductivity = new Array(24).fill(0);

  for (const t of weekTasks) {
    totalTasks++;
    const dayBucket = dailyMap.get(t.task_date);
    if (dayBucket) {
      dayBucket.totalTasks++;
      dayBucket.estimatedMins += t.estimated_mins || 0;
      dayBucket.actualMins += t.actual_mins || 0;
    }

    if (t.status === 'completed') {
      completedTasks++;
      if (dayBucket) dayBucket.completedTasks++;
    }

    const minsSpent = t.actual_mins > 0 ? t.actual_mins : t.status === 'completed' ? t.estimated_mins : 0;
    totalFocusMins += minsSpent;

    const catKey = t.category_id || 0;
    if (!categoryStats.has(catKey)) {
      categoryStats.set(catKey, {
        categoryId: catKey,
        name: t.category_name || 'Uncategorized',
        name_bm: t.category_name_bm || 'Umum',
        color: t.category_color || '#64748b',
        totalSpentMins: 0,
        completedEstimatedMins: 0,
        completedActualMins: 0,
        completedWithActualCount: 0,
      });
    }
    const cs = categoryStats.get(catKey);
    cs.totalSpentMins += minsSpent;

    if (t.status === 'completed' && t.actual_mins > 0) {
      cs.completedEstimatedMins += t.estimated_mins || 30;
      cs.completedActualMins += t.actual_mins;
      cs.completedWithActualCount += 1;
    }

    if (t.scheduled_start && (t.status === 'completed' || t.actual_mins > 0)) {
      const hour = Number(t.scheduled_start.split(':')[0]);
      if (!Number.isNaN(hour) && hour >= 0 && hour < 24) {
        hourlyProductivity[hour] += minsSpent;
      }
    }
  }

  // 2. Estimation Calibration Insights
  const categoryBreakdown = Array.from(categoryStats.values())
    .map((c) => {
      const driftPct =
        c.completedEstimatedMins > 0
          ? Math.round(((c.completedActualMins - c.completedEstimatedMins) / c.completedEstimatedMins) * 100)
          : 0;
      return {
        ...c,
        driftPct,
        recommendedBufferMins: driftPct > 10 ? Math.min(30, Math.round((driftPct / 100) * 45 / 5) * 5 || 10) : 0,
      };
    })
    .sort((a, b) => b.totalSpentMins - a.totalSpentMins);

  // 3. Peak Productive Hour Window
  let peakHour = 9;
  let maxHourMins = -1;
  hourlyProductivity.forEach((mins, hr) => {
    if (mins > maxHourMins) {
      maxHourMins = mins;
      peakHour = hr;
    }
  });

  const focusSessionsSummary = db
    .prepare(`
      SELECT COUNT(*) as totalSessions, COALESCE(SUM(interruptions_count), 0) as totalInterruptions
      FROM focus_sessions
      WHERE user_id = ?
    `)
    .get(userId);

  const completionRate = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  return res.json({
    range: { fromDate, toDate },
    kpis: {
      totalTasks,
      completedTasks,
      completionRate,
      totalFocusHours: Number((totalFocusMins / 60).toFixed(1)),
      peakWindow: `${String(peakHour).padStart(2, '0')}:00 – ${String((peakHour + 2) % 24).padStart(2, '0')}:00`,
      totalPomodoroSessions: focusSessionsSummary.totalSessions,
      avgInterruptions:
        focusSessionsSummary.totalSessions > 0
          ? Number((focusSessionsSummary.totalInterruptions / focusSessionsSummary.totalSessions).toFixed(1))
          : 0,
    },
    dailySeries: Array.from(dailyMap.values()),
    categoryBreakdown,
    hourlyProductivity: hourlyProductivity.map((mins, hour) => ({
      hour: `${String(hour).padStart(2, '0')}:00`,
      mins,
    })),
  });
});

module.exports = router;
