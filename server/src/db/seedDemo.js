const bcrypt = require('bcryptjs');
const { getDb, runTransaction } = require('./database');

function formatLocalDate(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDays(baseDate, offsetDays) {
  const copy = new Date(baseDate);
  copy.setDate(copy.getDate() + offsetDays);
  return copy;
}

function seedDefaultUserSetup(db, userId) {
  const catStmt = db.prepare(`
    INSERT INTO categories (user_id, name, name_bm, color_hex, icon)
    VALUES (?, ?, ?, ?, ?)
  `);
  const categories = [
    ['Engineering & Code', 'Kejuruteraan & Koding', '#6366f1', 'code'],
    ['Meetings & Sync', 'Mesyuarat & Bincang', '#f59e0b', 'users'],
    ['Learning & Research', 'Belajar & Kajian', '#06b6d4', 'book'],
    ['Health & Personal', 'Kesihatan & Peribadi', '#10b981', 'heart'],
    ['Admin & Ops', 'Pentadbiran & Emel', '#ec4899', 'inbox'],
  ];
  const catIds = {};
  for (const [name, nameBm, color, icon] of categories) {
    const info = catStmt.run(userId, name, nameBm, color, icon);
    catIds[icon] = Number(info.lastInsertRowid);
  }

  const energyStmt = db.prepare(`
    INSERT INTO user_energy_blocks (user_id, label, start_time, end_time, energy_level)
    VALUES (?, ?, ?, ?, ?)
  `);
  energyStmt.run(userId, 'Morning Peak Deep Work', '08:30', '12:00', 'high');
  energyStmt.run(userId, 'Post-Lunch Admin Dip', '13:30', '15:30', 'low');
  energyStmt.run(userId, 'Late Afternoon Flow', '15:30', '18:00', 'medium');

  return catIds;
}

function ensureDemoAccount(resetDemo = false) {
  const db = getDb();
  const demoEmail = 'demo@flowday.dev';
  let existing = db.prepare('SELECT * FROM users WHERE email = ?').get(demoEmail);

  const today = new Date();
  const todayStr = formatLocalDate(today);

  if (existing && !resetDemo) {
    // Ensure demo user always has tasks on TODAY's date even if opened days later
    const todayCount = db
      .prepare('SELECT COUNT(*) as cnt FROM tasks WHERE user_id = ? AND task_date = ?')
      .get(existing.id, todayStr).cnt;

    if (todayCount > 0) {
      return existing;
    }
    resetDemo = true;
  }

  return runTransaction(db, () => {
    if (existing && resetDemo) {
      db.prepare('DELETE FROM users WHERE id = ?').run(existing.id);
    }

    const passwordHash = bcrypt.hashSync('demo1234', 10);
    const insertUser = db.prepare(`
      INSERT INTO users (name, username, email, password_hash, work_start_time, work_end_time, daily_focus_cap_mins, auto_buffer_mins)
      VALUES (?, ?, ?, ?, '08:30', '18:00', 360, 10)
    `);
    const userRes = insertUser.run(
      'Farha (Demo Portfolio)',
      'farha-dev',
      demoEmail,
      passwordHash
    );
    const userId = Number(userRes.lastInsertRowid);

    const catIds = seedDefaultUserSetup(db, userId);

    // 1. Seed Today's Scheduled Timeline + Unscheduled Backlog (for instant Auto-Plan demo!)
    const taskStmt = db.prepare(`
      INSERT INTO tasks (
        user_id, category_id, title, notes, priority, energy_level,
        estimated_mins, actual_mins, task_date, scheduled_start, scheduled_end,
        is_locked, recurrence_rule, status, completed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    // Scheduled today
    const t1 = taskStmt.run(
      userId,
      catIds.code,
      'Design RESTful Scheduling & Conflict Engine',
      'Implement O(n log n) sweep-line interval detector & unit tests',
      'urgent_important',
      'high',
      90,
      105, // Shows estimation calibration (+15m over estimate)
      todayStr,
      '09:00',
      '10:30',
      0,
      '',
      'completed',
      `${todayStr}T10:35:00`
    );

    taskStmt.run(
      userId,
      catIds.users,
      'Daily Engineering Standup & Sprint Triage',
      'Hard-locked team call — Auto-Scheduler will never move this block',
      'urgent',
      'medium',
      30,
      30,
      todayStr,
      '11:00',
      '11:30',
      1, // Hard-locked!
      'FREQ=DAILY;BYDAY=MO,TU,WE,TH,FR',
      'completed',
      `${todayStr}T11:30:00`
    );

    const t3 = taskStmt.run(
      userId,
      catIds.code,
      'Build Interactive Drag-and-Drop Timeline UI',
      'Connect optimistic updates + live conflict badge warnings',
      'urgent_important',
      'high',
      75,
      50,
      todayStr,
      '13:30',
      '14:45',
      0,
      '',
      'in_progress',
      null
    );

    taskStmt.run(
      userId,
      catIds.users,
      '1:1 Portfolio Review with Tech Lead',
      'Walk through system architecture, Redis/cron strategy & schema',
      'important',
      'medium',
      45,
      0,
      todayStr,
      '16:00',
      '16:45',
      1, // Hard-locked!
      '',
      'todo',
      null
    );

    // Unscheduled backlog items ready for 1-Click "Auto-Plan My Day"!
    taskStmt.run(
      userId,
      catIds.code,
      'Optimize SQLite WAL Queries & Add API Rate Limiting',
      'High-focus backend hardening before deployment',
      'urgent_important',
      'high',
      60,
      0,
      todayStr,
      null,
      null,
      0,
      '',
      'todo',
      null
    );

    taskStmt.run(
      userId,
      catIds.book,
      'System Design Study: Message Queues & Delayed Jobs',
      'Compare BullMQ delayed jobs vs cron polling for interviews',
      'important',
      'high',
      45,
      0,
      todayStr,
      null,
      null,
      0,
      '',
      'todo',
      null
    );

    taskStmt.run(
      userId,
      catIds.inbox,
      'Reply to Recruiter Emails & Update GitHub README',
      'Low-cognitive-load admin batch — ideal for afternoon dip',
      'urgent',
      'low',
      30,
      0,
      todayStr,
      null,
      null,
      0,
      '',
      'todo',
      null
    );

    taskStmt.run(
      userId,
      catIds.heart,
      'Evening Mobility & 5km Jog',
      'Zone 2 cardio recovery session',
      'low',
      'medium',
      40,
      0,
      todayStr,
      null,
      null,
      0,
      '',
      'todo',
      null
    );

    // 2. Seed Past 6 Days of Completed Tasks + Pomodoro Sessions for Rich Analytics Charts
    const focusStmt = db.prepare(`
      INSERT INTO focus_sessions (user_id, task_id, duration_mins, interruptions_count, mode, started_at, ended_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    focusStmt.run(userId, Number(t1.lastInsertRowid), 50, 0, 'deep_work', `${todayStr}T09:00:00`, `${todayStr}T09:50:00`);
    focusStmt.run(userId, Number(t1.lastInsertRowid), 55, 1, 'deep_work', `${todayStr}T09:55:00`, `${todayStr}T10:50:00`);
    focusStmt.run(userId, Number(t3.lastInsertRowid), 50, 0, 'pomodoro', `${todayStr}T13:30:00`, `${todayStr}T14:20:00`);

    const pastTemplates = [
      { cat: catIds.code, title: 'Implement JWT Auth & Role Middleware', est: 60, act: 78, prio: 'urgent_important', energy: 'high', start: '09:00', end: '10:15' },
      { cat: catIds.book, title: 'LeetCode Interval Tree & Sweep-Line Practice', est: 45, act: 45, prio: 'important', energy: 'high', start: '10:30', end: '11:15' },
      { cat: catIds.inbox, title: 'Clear Jira Backlog & PR Code Reviews', est: 30, act: 25, prio: 'urgent', energy: 'low', start: '14:00', end: '14:30' },
      { cat: catIds.code, title: 'Write Automated Node Integration Tests', est: 60, act: 72, prio: 'important', energy: 'high', start: '15:00', end: '16:15' },
      { cat: catIds.heart, title: 'Strength Training & Stretching', est: 45, act: 45, prio: 'low', energy: 'medium', start: '17:15', end: '18:00' },
    ];

    for (let d = 1; d <= 6; d++) {
      const dateStr = formatLocalDate(addDays(today, -d));
      pastTemplates.forEach((tpl, idx) => {
        // Vary completion slightly for realistic completion rate (~86%)
        const isDone = (d + idx) % 6 !== 0;
        const actual = isDone ? tpl.act + ((d % 3) - 1) * 5 : 0;
        const res = taskStmt.run(
          userId,
          tpl.cat,
          tpl.title,
          '',
          tpl.prio,
          tpl.energy,
          tpl.est,
          actual,
          dateStr,
          tpl.start,
          tpl.end,
          0,
          '',
          isDone ? 'completed' : 'rolled_over',
          isDone ? `${dateStr}T${tpl.end}:00` : null
        );
        if (isDone) {
          focusStmt.run(
            userId,
            Number(res.lastInsertRowid),
            actual,
            d % 2,
            tpl.energy === 'high' ? 'deep_work' : 'pomodoro',
            `${dateStr}T${tpl.start}:00`,
            `${dateStr}T${tpl.end}:00`
          );
        }
      });
    }

    // 3. Seed Habits & 84 Days (12 Weeks) of GitHub-Style Consistency Heatmap Logs!
    const habitStmt = db.prepare(`
      INSERT INTO habits (user_id, habit_name, habit_name_bm, icon, color_hex, target_days_per_week, preferred_time)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const h1 = Number(habitStmt.run(userId, 'Deep Coding (90m No Phone)', 'Koding Fokus (90m Tanpa Telefon)', 'code', '#6366f1', 6, '09:00').lastInsertRowid);
    const h2 = Number(habitStmt.run(userId, 'Drink 2.5L Water', 'Minum Air 2.5L', 'droplets', '#06b6d4', 7, '08:00').lastInsertRowid);
    const h3 = Number(habitStmt.run(userId, 'Read Technical Book (20m)', 'Baca Buku Teknikal (20m)', 'book-open', '#10b981', 5, '21:00').lastInsertRowid);
    const h4 = Number(habitStmt.run(userId, 'Workout / 8,000 Steps', 'Senaman / 8,000 Langkah', 'dumbbell', '#f59e0b', 5, '17:30').lastInsertRowid);

    const habitIds = [h1, h2, h3, h4];
    const logStmt = db.prepare(`
      INSERT OR IGNORE INTO habit_logs (habit_id, user_id, completed_date)
      VALUES (?, ?, ?)
    `);

    // Deterministic high-consistency pattern with active current streaks
    for (let dayOffset = 83; dayOffset >= 0; dayOffset--) {
      const dStr = formatLocalDate(addDays(today, -dayOffset));
      habitIds.forEach((hId, idx) => {
        if (dayOffset === 0) {
          // Today: complete 2 of 4 so user can interactively tick the remaining 2!
          if (idx < 2) logStmt.run(hId, userId, dStr);
        } else if (dayOffset <= 9) {
          // Strong recent streak on habits 1, 2, 3
          if (idx < 3 || dayOffset % 2 === 0) logStmt.run(hId, userId, dStr);
        } else {
          const hash = (dayOffset * 7 + idx * 13) % 10;
          if (hash < 7) logStmt.run(hId, userId, dStr);
        }
      });
    }

    // 4. Seed Welcome Notifications
    const notifStmt = db.prepare(`
      INSERT INTO notifications (user_id, type, title, message, channel)
      VALUES (?, ?, ?, ?, ?)
    `);
    notifStmt.run(
      userId,
      'briefing',
      'Morning Briefing Ready',
      'You have 4 scheduled blocks (3h 0m) and 4 backlog tasks ready for Auto-Plan today.',
      'in_app'
    );
    notifStmt.run(
      userId,
      'calibration',
      'Estimation Calibration Insight',
      'Engineering & Code tasks average +21% over initial estimate. Auto-Buffer (+10m) is active.',
      'in_app'
    );

    return db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  });
}

module.exports = {
  seedDefaultUserSetup,
  ensureDemoAccount,
  formatLocalDate,
};
