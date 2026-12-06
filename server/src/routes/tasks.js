const express = require('express');
const { getDb, runTransaction } = require('../db/database');
const { formatLocalDate } = require('../db/seedDemo');
const { authMiddleware } = require('../middleware/auth');
const {
  timeToMinutes,
  minutesToTime,
  detectConflicts,
  checkCandidateSlot,
  autoScheduleTasks,
} = require('../services/schedulerEngine');
const { breakdownTask } = require('../services/aiBreakdown');

const router = express.Router();
router.use(authMiddleware);

function fetchDayPayload(db, userId, dateStr) {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  const tasks = db
    .prepare(`
      SELECT t.*, c.name as category_name, c.name_bm as category_name_bm, c.color_hex as category_color
      FROM tasks t
      LEFT JOIN categories c ON c.id = t.category_id
      WHERE t.user_id = ? AND t.task_date = ?
      ORDER BY
        CASE WHEN t.scheduled_start IS NULL THEN 1 ELSE 0 END,
        t.scheduled_start ASC,
        t.id ASC
    `)
    .all(userId, dateStr);

  const conflicts = detectConflicts(tasks);

  const scheduledFocusMins = tasks
    .filter((t) => t.scheduled_start && t.scheduled_end && t.status !== 'rolled_over')
    .reduce((sum, t) => {
      const s = timeToMinutes(t.scheduled_start) || 0;
      const e = timeToMinutes(t.scheduled_end) || 0;
      return sum + Math.max(0, e - s);
    }, 0);

  const latestSnapshot = db
    .prepare(
      'SELECT id, action_type, created_at FROM schedule_snapshots WHERE user_id = ? AND task_date = ? ORDER BY id DESC LIMIT 1'
    )
    .get(userId, dateStr);

  return {
    date: dateStr,
    tasks,
    conflicts,
    burnout: {
      scheduledMins: scheduledFocusMins,
      capMins: user?.daily_focus_cap_mins || 360,
      isOverbooked: scheduledFocusMins > (user?.daily_focus_cap_mins || 360),
      utilizationPct: Math.round((scheduledFocusMins / Math.max(60, user?.daily_focus_cap_mins || 360)) * 100),
    },
    canUndo: Boolean(latestSnapshot),
    latestSnapshot: latestSnapshot || null,
  };
}

function saveScheduleSnapshot(db, userId, dateStr, actionType) {
  const currentTasks = db
    .prepare('SELECT id, scheduled_start, scheduled_end, status, task_date FROM tasks WHERE user_id = ? AND task_date = ?')
    .all(userId, dateStr);

  db.prepare(`
    INSERT INTO schedule_snapshots (user_id, task_date, action_type, snapshot_json)
    VALUES (?, ?, ?, ?)
  `).run(userId, dateStr, actionType, JSON.stringify(currentTasks));
}

router.get('/', (req, res) => {
  const db = getDb();
  const dateStr = req.query.date || formatLocalDate(new Date());
  return res.json(fetchDayPayload(db, req.user.id, dateStr));
});

router.post('/check-conflict', (req, res) => {
  const db = getDb();
  const { date, scheduled_start, scheduled_end, excludeTaskId } = req.body || {};
  const dateStr = date || formatLocalDate(new Date());
  const existing = db
    .prepare('SELECT * FROM tasks WHERE user_id = ? AND task_date = ?')
    .all(req.user.id, dateStr);

  const result = checkCandidateSlot(existing, scheduled_start, scheduled_end, excludeTaskId);
  return res.json(result);
});

router.post('/', (req, res) => {
  const db = getDb();
  const {
    title,
    notes = '',
    category_id = null,
    parent_task_id = null,
    priority = 'important',
    energy_level = 'medium',
    estimated_mins = 30,
    task_date,
    scheduled_start = null,
    scheduled_end = null,
    is_locked = 0,
    recurrence_rule = '',
  } = req.body || {};

  if (!title || !String(title).trim()) {
    return res.status(400).json({ error: 'Task title is required' });
  }

  const dateStr = task_date || formatLocalDate(new Date());
  const est = Math.max(5, Number(estimated_mins) || 30);

  let start = scheduled_start || null;
  let end = scheduled_end || null;
  if (start && !end) {
    const startMins = timeToMinutes(start);
    if (startMins !== null) {
      end = minutesToTime(startMins + est);
    }
  }

  const info = db
    .prepare(`
      INSERT INTO tasks (
        user_id, category_id, parent_task_id, title, notes, priority, energy_level,
        estimated_mins, task_date, scheduled_start, scheduled_end, is_locked, recurrence_rule
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      req.user.id,
      category_id || null,
      parent_task_id || null,
      String(title).trim(),
      notes,
      priority,
      energy_level,
      est,
      dateStr,
      start,
      end,
      is_locked ? 1 : 0,
      recurrence_rule || ''
    );

  const payload = fetchDayPayload(db, req.user.id, dateStr);
  return res.status(201).json({
    createdTaskId: Number(info.lastInsertRowid),
    ...payload,
  });
});

router.put('/:id', (req, res) => {
  const db = getDb();
  const taskId = Number(req.params.id);
  const existing = db
    .prepare('SELECT * FROM tasks WHERE id = ? AND user_id = ?')
    .get(taskId, req.user.id);

  if (!existing) {
    return res.status(404).json({ error: 'Task not found' });
  }

  const b = req.body || {};
  const nextStatus = b.status !== undefined ? b.status : existing.status;
  const completedAt =
    nextStatus === 'completed'
      ? existing.completed_at || new Date().toISOString()
      : null;

  const nextStart = b.scheduled_start !== undefined ? b.scheduled_start : existing.scheduled_start;
  let nextEnd = b.scheduled_end !== undefined ? b.scheduled_end : existing.scheduled_end;
  const nextEst = b.estimated_mins !== undefined ? Math.max(5, Number(b.estimated_mins)) : existing.estimated_mins;

  // If start time changed or duration changed without explicit end time, derive end time cleanly
  if (nextStart && b.scheduled_start !== undefined && b.scheduled_end === undefined) {
    const sMins = timeToMinutes(nextStart);
    if (sMins !== null) nextEnd = minutesToTime(sMins + nextEst);
  }
  if (!nextStart) {
    nextEnd = null;
  }

  const nextDate = b.task_date || existing.task_date;

  db.prepare(`
    UPDATE tasks
    SET title = ?,
        notes = ?,
        category_id = ?,
        priority = ?,
        energy_level = ?,
        estimated_mins = ?,
        actual_mins = ?,
        task_date = ?,
        scheduled_start = ?,
        scheduled_end = ?,
        is_locked = ?,
        recurrence_rule = ?,
        status = ?,
        completed_at = ?,
        reminder_sent = CASE WHEN ? != COALESCE(scheduled_start, '') THEN 0 ELSE reminder_sent END
    WHERE id = ? AND user_id = ?
  `).run(
    b.title !== undefined ? String(b.title).trim() : existing.title,
    b.notes !== undefined ? b.notes : existing.notes,
    b.category_id !== undefined ? b.category_id : existing.category_id,
    b.priority !== undefined ? b.priority : existing.priority,
    b.energy_level !== undefined ? b.energy_level : existing.energy_level,
    nextEst,
    b.actual_mins !== undefined ? Number(b.actual_mins) : existing.actual_mins,
    nextDate,
    nextStart,
    nextEnd,
    b.is_locked !== undefined ? (b.is_locked ? 1 : 0) : existing.is_locked,
    b.recurrence_rule !== undefined ? b.recurrence_rule : existing.recurrence_rule,
    nextStatus,
    completedAt,
    nextStart || '',
    taskId,
    req.user.id
  );

  return res.json(fetchDayPayload(db, req.user.id, nextDate));
});

router.delete('/:id', (req, res) => {
  const db = getDb();
  const taskId = Number(req.params.id);
  const existing = db
    .prepare('SELECT task_date FROM tasks WHERE id = ? AND user_id = ?')
    .get(taskId, req.user.id);

  if (!existing) {
    return res.status(404).json({ error: 'Task not found' });
  }

  db.prepare('DELETE FROM tasks WHERE id = ? AND user_id = ?').run(taskId, req.user.id);
  return res.json(fetchDayPayload(db, req.user.id, existing.task_date));
});

// AI / Smart Rule Auto-Plan My Day
router.post('/auto-schedule', (req, res) => {
  const db = getDb();
  const dateStr = req.body?.date || formatLocalDate(new Date());
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  const energyBlocks = db
    .prepare('SELECT * FROM user_energy_blocks WHERE user_id = ?')
    .all(req.user.id);
  const allTasks = db
    .prepare('SELECT * FROM tasks WHERE user_id = ? AND task_date = ?')
    .all(req.user.id, dateStr);

  const fixedTasks = allTasks.filter((t) => t.scheduled_start && t.scheduled_end);
  const candidateTasks = allTasks.filter(
    (t) => !t.scheduled_start && t.status !== 'completed' && t.status !== 'rolled_over'
  );

  if (candidateTasks.length === 0) {
    return res.json({
      scheduledCount: 0,
      overflowTasks: [],
      ...fetchDayPayload(db, req.user.id, dateStr),
    });
  }

  const plan = runTransaction(db, () => {
    saveScheduleSnapshot(db, req.user.id, dateStr, 'auto_schedule');

    const result = autoScheduleTasks({
      fixedTasks,
      candidateTasks,
      workStart: user.work_start_time,
      workEnd: user.work_end_time,
      energyBlocks,
      autoBufferMins: user.auto_buffer_mins,
      dailyFocusCapMins: user.daily_focus_cap_mins,
    });

    const upd = db.prepare(
      'UPDATE tasks SET scheduled_start = ?, scheduled_end = ?, reminder_sent = 0 WHERE id = ? AND user_id = ?'
    );
    for (const p of result.placements) {
      upd.run(p.scheduled_start, p.scheduled_end, p.id, req.user.id);
    }
    return result;
  });

  return res.json({
    scheduledCount: plan.placements.length,
    placements: plan.placements,
    overflowTasks: plan.overflowTasks,
    ...fetchDayPayload(db, req.user.id, dateStr),
  });
});

// Dynamic Day Re-Balancer ("Re-balance My Day" when running behind schedule)
router.post('/rebalance', (req, res) => {
  const db = getDb();
  const dateStr = req.body?.date || formatLocalDate(new Date());
  const fromTime = req.body?.fromTime || null; // e.g. "14:15"
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  const energyBlocks = db
    .prepare('SELECT * FROM user_energy_blocks WHERE user_id = ?')
    .all(req.user.id);
  const allTasks = db
    .prepare('SELECT * FROM tasks WHERE user_id = ? AND task_date = ?')
    .all(req.user.id, dateStr);

  const now = new Date();
  const todayStr = formatLocalDate(now);
  const defaultFloor =
    dateStr === todayStr ? now.getHours() * 60 + now.getMinutes() : timeToMinutes(user.work_start_time);
  const minStartMins = fromTime ? timeToMinutes(fromTime) : defaultFloor;

  // Keep hard-locked events and completed tasks untouched!
  const fixedTasks = allTasks.filter(
    (t) =>
      t.scheduled_start &&
      t.scheduled_end &&
      (Boolean(t.is_locked) || t.status === 'completed')
  );

  // Re-pack incomplete flexible tasks (both previously scheduled & unscheduled backlog)
  const flexibleTasks = allTasks.filter(
    (t) => !t.is_locked && t.status !== 'completed' && t.status !== 'rolled_over'
  );

  const rebalanced = runTransaction(db, () => {
    saveScheduleSnapshot(db, req.user.id, dateStr, 'rebalance');

    const clearStmt = db.prepare(
      'UPDATE tasks SET scheduled_start = NULL, scheduled_end = NULL WHERE id = ? AND user_id = ?'
    );
    for (const ft of flexibleTasks) {
      clearStmt.run(ft.id, req.user.id);
    }

    const result = autoScheduleTasks({
      fixedTasks,
      candidateTasks: flexibleTasks,
      workStart: user.work_start_time,
      workEnd: user.work_end_time,
      energyBlocks,
      autoBufferMins: user.auto_buffer_mins,
      dailyFocusCapMins: user.daily_focus_cap_mins,
      minStartMins,
    });

    const upd = db.prepare(
      'UPDATE tasks SET scheduled_start = ?, scheduled_end = ?, reminder_sent = 0 WHERE id = ? AND user_id = ?'
    );
    for (const p of result.placements) {
      upd.run(p.scheduled_start, p.scheduled_end, p.id, req.user.id);
    }
    return result;
  });

  return res.json({
    scheduledCount: rebalanced.placements.length,
    placements: rebalanced.placements,
    overflowTasks: rebalanced.overflowTasks,
    ...fetchDayPayload(db, req.user.id, dateStr),
  });
});

// Smart Rollover of Overflow / Unfinished Tasks to Tomorrow
router.post('/rollover', (req, res) => {
  const db = getDb();
  const { date, taskIds } = req.body || {};
  const dateStr = date || formatLocalDate(new Date());
  const base = new Date(`${dateStr}T12:00:00`);
  base.setDate(base.getDate() + 1);
  const tomorrowStr = formatLocalDate(base);

  const targets = Array.isArray(taskIds) && taskIds.length > 0
    ? taskIds.map(Number)
    : db
        .prepare(
          "SELECT id FROM tasks WHERE user_id = ? AND task_date = ? AND status != 'completed' AND is_locked = 0 AND scheduled_start IS NULL"
        )
        .all(req.user.id, dateStr)
        .map((r) => r.id);

  runTransaction(db, () => {
    const moveStmt = db.prepare(`
      UPDATE tasks
      SET task_date = ?, scheduled_start = NULL, scheduled_end = NULL, reminder_sent = 0
      WHERE id = ? AND user_id = ?
    `);
    for (const id of targets) {
      moveStmt.run(tomorrowStr, id, req.user.id);
    }
  });

  return res.json({
    rolledOverCount: targets.length,
    movedToDate: tomorrowStr,
    ...fetchDayPayload(db, req.user.id, dateStr),
  });
});

// Transactional Snapshot Undo (Ctrl+Z)
router.post('/undo', (req, res) => {
  const db = getDb();
  const dateStr = req.body?.date || formatLocalDate(new Date());
  const snapshot = db
    .prepare(
      'SELECT * FROM schedule_snapshots WHERE user_id = ? AND task_date = ? ORDER BY id DESC LIMIT 1'
    )
    .get(req.user.id, dateStr);

  if (!snapshot) {
    return res.status(404).json({ error: 'No recent schedule action to undo' });
  }

  runTransaction(db, () => {
    const items = JSON.parse(snapshot.snapshot_json);
    const restoreStmt = db.prepare(`
      UPDATE tasks
      SET scheduled_start = ?, scheduled_end = ?, status = ?, task_date = ?
      WHERE id = ? AND user_id = ?
    `);
    for (const item of items) {
      restoreStmt.run(
        item.scheduled_start,
        item.scheduled_end,
        item.status,
        item.task_date,
        item.id,
        req.user.id
      );
    }
    db.prepare('DELETE FROM schedule_snapshots WHERE id = ?').run(snapshot.id);
  });

  return res.json({
    undoneAction: snapshot.action_type,
    ...fetchDayPayload(db, req.user.id, dateStr),
  });
});

// AI / Smart Rule Sub-task Decomposition
router.post('/:id/breakdown', async (req, res) => {
  const db = getDb();
  const taskId = Number(req.params.id);
  const lang = req.body?.lang || 'en';

  const parent = db
    .prepare('SELECT * FROM tasks WHERE id = ? AND user_id = ?')
    .get(taskId, req.user.id);

  if (!parent) {
    return res.status(404).json({ error: 'Task not found' });
  }

  const decomposition = await breakdownTask(parent.title, parent.estimated_mins, lang);

  const createdIds = runTransaction(db, () => {
    const ins = db.prepare(`
      INSERT INTO tasks (
        user_id, category_id, parent_task_id, title, notes, priority, energy_level,
        estimated_mins, task_date
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const ids = [];
    for (const sub of decomposition.subtasks) {
      const r = ins.run(
        req.user.id,
        parent.category_id,
        parent.id,
        sub.title,
        `Sub-task of: ${parent.title}`,
        parent.priority,
        sub.energy_level || parent.energy_level,
        Math.max(10, Number(sub.estimated_mins) || 20),
        parent.task_date
      );
      ids.push(Number(r.lastInsertRowid));
    }
    return ids;
  });

  return res.json({
    source: decomposition.source,
    createdSubtaskIds: createdIds,
    ...fetchDayPayload(db, req.user.id, parent.task_date),
  });
});

module.exports = router;
