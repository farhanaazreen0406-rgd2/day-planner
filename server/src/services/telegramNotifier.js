const cron = require('node-cron');
const { getDb } = require('../db/database');
const { formatLocalDate } = require('../db/seedDemo');
const { timeToMinutes } = require('./schedulerEngine');

async function sendTelegramMessage(botToken, chatId, text) {
  if (!botToken || !chatId) {
    return { sent: false, reason: 'Telegram credentials not configured' };
  }
  try {
    const resp = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: 'Markdown',
      }),
    });
    const data = await resp.json();
    if (!resp.ok || !data.ok) {
      return { sent: false, reason: data?.description || 'Telegram API rejected request' };
    }
    return { sent: true };
  } catch (err) {
    return { sent: false, reason: err.message };
  }
}

function buildMorningBriefingText(user, tasks, habits) {
  const scheduled = tasks.filter((t) => t.scheduled_start);
  const backlog = tasks.filter((t) => !t.scheduled_start && t.status !== 'completed');
  const totalMins = scheduled.reduce((acc, t) => acc + (t.estimated_mins || 30), 0);
  const hrs = (totalMins / 60).toFixed(1);

  const lines = [
    `☀️ *FlowDay Morning Briefing — ${user.name}*`,
    `📅 Scheduled Blocks: *${scheduled.length}* (${hrs}h planned)`,
    `📥 Unscheduled Backlog: *${backlog.length}*`,
    `🔥 Daily Habits Active: *${habits.length}*`,
    '',
  ];

  if (scheduled.length > 0) {
    lines.push('*Today Timeline:*');
    scheduled
      .sort((a, b) => (a.scheduled_start || '').localeCompare(b.scheduled_start || ''))
      .slice(0, 6)
      .forEach((t) => {
        lines.push(`• \`${t.scheduled_start}–${t.scheduled_end}\` ${t.title}`);
      });
  }

  return lines.join('\n');
}

async function runMinuteReminderCheck() {
  const db = getDb();
  const now = new Date();
  const todayStr = formatLocalDate(now);
  const nowMins = now.getHours() * 60 + now.getMinutes();

  const upcomingTasks = db
    .prepare(`
      SELECT t.*, u.telegram_bot_token, u.telegram_chat_id, u.name as user_name
      FROM tasks t
      JOIN users u ON u.id = t.user_id
      WHERE t.task_date = ?
        AND t.scheduled_start IS NOT NULL
        AND t.status = 'todo'
        AND t.reminder_sent = 0
    `)
    .all(todayStr);

  for (const task of upcomingTasks) {
    const startMins = timeToMinutes(task.scheduled_start);
    if (startMins === null) continue;
    const diff = startMins - nowMins;

    // Trigger reminder 10 minutes before scheduled start
    if (diff >= 0 && diff <= 10) {
      const msg = `⏰ Starts in ${diff} min (${task.scheduled_start}): ${task.title} (${task.estimated_mins}m)`;

      let channel = 'in_app';
      if (task.telegram_bot_token && task.telegram_chat_id) {
        const tg = await sendTelegramMessage(
          task.telegram_bot_token,
          task.telegram_chat_id,
          `⏰ *Upcoming Task Reminder*\n*${task.title}*\nStarts at \`${task.scheduled_start}\` (${task.estimated_mins} mins)`
        );
        if (tg.sent) channel = 'telegram';
      }

      db.prepare(`
        INSERT INTO notifications (user_id, type, title, message, channel)
        VALUES (?, 'reminder', 'Upcoming Task in 10 Mins', ?, ?)
      `).run(task.user_id, msg, channel);

      db.prepare('UPDATE tasks SET reminder_sent = 1 WHERE id = ?').run(task.id);
    }
  }
}

function startBackgroundCron() {
  // Runs every minute to scan upcoming 10-min task reminders
  const job = cron.schedule('* * * * *', () => {
    runMinuteReminderCheck().catch((err) => {
      console.error('[Cron Reminder Error]:', err.message);
    });
  });
  return job;
}

module.exports = {
  sendTelegramMessage,
  buildMorningBriefingText,
  runMinuteReminderCheck,
  startBackgroundCron,
};
