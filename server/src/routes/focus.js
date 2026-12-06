const express = require('express');
const { getDb, runTransaction } = require('../db/database');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();
router.use(authMiddleware);

router.get('/sessions', (req, res) => {
  const db = getDb();
  const sessions = db
    .prepare(`
      SELECT fs.*, t.title as task_title
      FROM focus_sessions fs
      LEFT JOIN tasks t ON t.id = fs.task_id
      WHERE fs.user_id = ?
      ORDER BY fs.id DESC
      LIMIT 25
    `)
    .all(req.user.id);

  return res.json({ sessions });
});

router.post('/sessions', (req, res) => {
  const db = getDb();
  const {
    task_id = null,
    duration_mins = 25,
    interruptions_count = 0,
    mode = 'pomodoro',
    mark_completed = false,
  } = req.body || {};

  const mins = Math.max(1, Math.round(Number(duration_mins) || 25));
  const nowIso = new Date().toISOString();
  const startedIso = new Date(Date.now() - mins * 60 * 1000).toISOString();

  const session = runTransaction(db, () => {
    const info = db
      .prepare(`
        INSERT INTO focus_sessions (user_id, task_id, duration_mins, interruptions_count, mode, started_at, ended_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `)
      .run(req.user.id, task_id || null, mins, Number(interruptions_count) || 0, mode, startedIso, nowIso);

    if (task_id) {
      if (mark_completed) {
        db.prepare(`
          UPDATE tasks
          SET actual_mins = actual_mins + ?, status = 'completed', completed_at = ?
          WHERE id = ? AND user_id = ?
        `).run(mins, nowIso, Number(task_id), req.user.id);
      } else {
        db.prepare(`
          UPDATE tasks
          SET actual_mins = actual_mins + ?,
              status = CASE WHEN status = 'todo' THEN 'in_progress' ELSE status END
          WHERE id = ? AND user_id = ?
        `).run(mins, Number(task_id), req.user.id);
      }
    }

    return db.prepare('SELECT * FROM focus_sessions WHERE id = ?').get(Number(info.lastInsertRowid));
  });

  return res.status(201).json({ session });
});

module.exports = router;
