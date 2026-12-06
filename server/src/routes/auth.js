const express = require('express');
const bcrypt = require('bcryptjs');
const { getDb, runTransaction } = require('../db/database');
const { seedDefaultUserSetup, ensureDemoAccount, formatLocalDate } = require('../db/seedDemo');
const { signToken, authMiddleware } = require('../middleware/auth');
const { sendTelegramMessage, buildMorningBriefingText } = require('../services/telegramNotifier');

const router = express.Router();

function sanitizeUser(u) {
  if (!u) return null;
  const { password_hash, ...safe } = u;
  return {
    ...safe,
    has_telegram: Boolean(u.telegram_bot_token && u.telegram_chat_id),
  };
}

function getUserBootstrapPayload(db, userId) {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  const categories = db
    .prepare('SELECT * FROM categories WHERE user_id = ? ORDER BY id ASC')
    .all(userId);
  const energyBlocks = db
    .prepare('SELECT * FROM user_energy_blocks WHERE user_id = ? ORDER BY start_time ASC')
    .all(userId);
  const notifications = db
    .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 20')
    .all(userId);

  return {
    user: sanitizeUser(user),
    categories,
    energyBlocks,
    notifications,
  };
}

router.post('/register', (req, res) => {
  const { name, email, password } = req.body || {};
  if (!name || !email || !password || password.length < 6) {
    return res.status(400).json({ error: 'Name, valid email, and password (min 6 chars) are required' });
  }

  const db = getDb();
  const normalizedEmail = String(email).trim().toLowerCase();
  const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
  if (exists) {
    return res.status(409).json({ error: 'Email already registered' });
  }

  const baseUsername = normalizedEmail
    .split('@')[0]
    .replace(/[^a-z0-9-]/g, '-')
    .slice(0, 24);
  const username = `${baseUsername}-${Math.floor(100 + Math.random() * 900)}`;
  const passwordHash = bcrypt.hashSync(password, 10);

  const userId = runTransaction(db, () => {
    const info = db
      .prepare('INSERT INTO users (name, username, email, password_hash) VALUES (?, ?, ?, ?)')
      .run(name.trim(), username, normalizedEmail, passwordHash);
    const uid = Number(info.lastInsertRowid);
    seedDefaultUserSetup(db, uid);
    return uid;
  });

  const payload = getUserBootstrapPayload(db, userId);
  const token = signToken(payload.user);
  return res.status(201).json({ token, ...payload });
});

router.post('/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }

  const db = getDb();
  const user = db
    .prepare('SELECT * FROM users WHERE email = ?')
    .get(String(email).trim().toLowerCase());

  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }

  const payload = getUserBootstrapPayload(db, user.id);
  const token = signToken(payload.user);
  return res.json({ token, ...payload });
});

// 1-Click Recruiter Demo Account
router.post('/demo', (req, res) => {
  const reset = Boolean(req.body?.reset);
  const demoUser = ensureDemoAccount(reset);
  const db = getDb();
  const payload = getUserBootstrapPayload(db, demoUser.id);
  const token = signToken(payload.user);
  return res.json({ token, ...payload });
});

router.get('/me', authMiddleware, (req, res) => {
  const db = getDb();
  const payload = getUserBootstrapPayload(db, req.user.id);
  if (!payload.user) {
    return res.status(404).json({ error: 'User not found' });
  }
  return res.json(payload);
});

router.put('/settings', authMiddleware, (req, res) => {
  const db = getDb();
  const {
    name,
    work_start_time,
    work_end_time,
    daily_focus_cap_mins,
    auto_buffer_mins,
    telegram_bot_token,
    telegram_chat_id,
    energyBlocks,
  } = req.body || {};

  runTransaction(db, () => {
    const current = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    db.prepare(`
      UPDATE users
      SET name = ?,
          work_start_time = ?,
          work_end_time = ?,
          daily_focus_cap_mins = ?,
          auto_buffer_mins = ?,
          telegram_bot_token = ?,
          telegram_chat_id = ?
      WHERE id = ?
    `).run(
      name ?? current.name,
      work_start_time ?? current.work_start_time,
      work_end_time ?? current.work_end_time,
      Number(daily_focus_cap_mins ?? current.daily_focus_cap_mins),
      Number(auto_buffer_mins ?? current.auto_buffer_mins),
      telegram_bot_token !== undefined ? telegram_bot_token : current.telegram_bot_token,
      telegram_chat_id !== undefined ? telegram_chat_id : current.telegram_chat_id,
      req.user.id
    );

    if (Array.isArray(energyBlocks)) {
      db.prepare('DELETE FROM user_energy_blocks WHERE user_id = ?').run(req.user.id);
      const ins = db.prepare(`
        INSERT INTO user_energy_blocks (user_id, label, start_time, end_time, energy_level)
        VALUES (?, ?, ?, ?, ?)
      `);
      for (const b of energyBlocks) {
        if (b.start_time && b.end_time) {
          ins.run(
            req.user.id,
            b.label || 'Energy Window',
            b.start_time,
            b.end_time,
            b.energy_level || 'medium'
          );
        }
      }
    }
  });

  return res.json(getUserBootstrapPayload(db, req.user.id));
});

router.post('/categories', authMiddleware, (req, res) => {
  const { name, name_bm, color_hex, icon } = req.body || {};
  if (!name) return res.status(400).json({ error: 'Category name is required' });

  const db = getDb();
  const info = db
    .prepare('INSERT INTO categories (user_id, name, name_bm, color_hex, icon) VALUES (?, ?, ?, ?, ?)')
    .run(req.user.id, name.trim(), (name_bm || name).trim(), color_hex || '#6366f1', icon || 'tag');

  const category = db.prepare('SELECT * FROM categories WHERE id = ?').get(Number(info.lastInsertRowid));
  return res.status(201).json({ category });
});

router.post('/telegram-briefing', authMiddleware, async (req, res) => {
  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  const dateStr = req.body?.date || formatLocalDate(new Date());
  const tasks = db
    .prepare('SELECT * FROM tasks WHERE user_id = ? AND task_date = ?')
    .all(req.user.id, dateStr);
  const habits = db.prepare('SELECT * FROM habits WHERE user_id = ?').all(req.user.id);

  const briefingText = buildMorningBriefingText(user, tasks, habits);
  let tgResult = { sent: false, reason: 'In-app briefing generated (add Telegram Bot Token & Chat ID in Settings for live Telegram push)' };

  if (user.telegram_bot_token && user.telegram_chat_id) {
    tgResult = await sendTelegramMessage(user.telegram_bot_token, user.telegram_chat_id, briefingText);
  }

  db.prepare(`
    INSERT INTO notifications (user_id, type, title, message, channel)
    VALUES (?, 'briefing', 'Morning Briefing Dispatched', ?, ?)
  `).run(
    req.user.id,
    briefingText.replace(/[*`]/g, ''),
    tgResult.sent ? 'telegram' : 'in_app'
  );

  const notifications = db
    .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 20')
    .all(req.user.id);

  return res.json({
    telegramSent: tgResult.sent,
    detail: tgResult.reason || 'Delivered via Telegram Bot API',
    briefingText,
    notifications,
  });
});

router.post('/notifications/read', authMiddleware, (req, res) => {
  const db = getDb();
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.user.id);
  const notifications = db
    .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 20')
    .all(req.user.id);
  return res.json({ notifications });
});

module.exports = router;
