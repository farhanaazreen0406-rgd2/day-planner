-- ============================================================================
-- FlowDay Smart Day Planner — Production MySQL 8.0 Schema
-- Compatible with Laragon MySQL / MariaDB & Cloud Relational Databases
-- ============================================================================

CREATE DATABASE IF NOT EXISTS flowday_planner
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE flowday_planner;

-- 1. Users & Preferences
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  username VARCHAR(60) NOT NULL UNIQUE,
  email VARCHAR(160) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  telegram_bot_token VARCHAR(255) DEFAULT '',
  telegram_chat_id VARCHAR(100) DEFAULT '',
  work_start_time CHAR(5) NOT NULL DEFAULT '08:30',
  work_end_time CHAR(5) NOT NULL DEFAULT '18:00',
  daily_focus_cap_mins INT NOT NULL DEFAULT 360,
  auto_buffer_mins INT NOT NULL DEFAULT 10,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 2. Task Categories
CREATE TABLE IF NOT EXISTS categories (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  name VARCHAR(80) NOT NULL,
  name_bm VARCHAR(80) NOT NULL,
  color_hex CHAR(7) NOT NULL DEFAULT '#6366f1',
  icon VARCHAR(40) NOT NULL DEFAULT 'briefcase',
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 3. Tasks (Time-Blocking, Eisenhower Matrix, Energy Level & RRULE)
CREATE TABLE IF NOT EXISTS tasks (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  category_id INT NULL,
  parent_task_id INT NULL,
  title VARCHAR(255) NOT NULL,
  notes TEXT,
  priority ENUM('urgent_important', 'important', 'urgent', 'low') NOT NULL DEFAULT 'important',
  energy_level ENUM('high', 'medium', 'low') NOT NULL DEFAULT 'medium',
  estimated_mins INT NOT NULL DEFAULT 30,
  actual_mins INT NOT NULL DEFAULT 0,
  task_date DATE NOT NULL,
  scheduled_start CHAR(5) NULL,
  scheduled_end CHAR(5) NULL,
  is_locked TINYINT(1) NOT NULL DEFAULT 0,
  recurrence_rule VARCHAR(160) DEFAULT '',
  status ENUM('todo', 'in_progress', 'completed', 'rolled_over') NOT NULL DEFAULT 'todo',
  completed_at DATETIME NULL,
  reminder_sent TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_tasks_user_date (user_id, task_date),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL,
  FOREIGN KEY (parent_task_id) REFERENCES tasks(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 4. Pomodoro & Deep Work Focus Sessions (Estimation Calibration)
CREATE TABLE IF NOT EXISTS focus_sessions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  task_id INT NULL,
  duration_mins INT NOT NULL,
  interruptions_count INT NOT NULL DEFAULT 0,
  mode VARCHAR(30) NOT NULL DEFAULT 'pomodoro',
  started_at DATETIME NOT NULL,
  ended_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_focus_user_ended (user_id, ended_at),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- 5. Habits & Streak Definitions
CREATE TABLE IF NOT EXISTS habits (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  habit_name VARCHAR(120) NOT NULL,
  habit_name_bm VARCHAR(120) NOT NULL,
  icon VARCHAR(40) NOT NULL DEFAULT 'sparkles',
  color_hex CHAR(7) NOT NULL DEFAULT '#10b981',
  target_days_per_week INT NOT NULL DEFAULT 7,
  preferred_time CHAR(5) DEFAULT '07:30',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 6. Daily Habit Completion Logs (GitHub-Style Heatmap)
CREATE TABLE IF NOT EXISTS habit_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  habit_id INT NOT NULL,
  user_id INT NOT NULL,
  completed_date DATE NOT NULL,
  UNIQUE KEY uq_habit_date (habit_id, completed_date),
  INDEX idx_habit_logs_user_date (user_id, completed_date),
  FOREIGN KEY (habit_id) REFERENCES habits(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 7. User Chronotype / Energy Profile Blocks
CREATE TABLE IF NOT EXISTS user_energy_blocks (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  label VARCHAR(80) NOT NULL,
  start_time CHAR(5) NOT NULL,
  end_time CHAR(5) NOT NULL,
  energy_level ENUM('high', 'medium', 'low') NOT NULL DEFAULT 'high',
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 8. Transactional Schedule Snapshots (Ctrl+Z Undo for Auto-Scheduler)
CREATE TABLE IF NOT EXISTS schedule_snapshots (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  task_date DATE NOT NULL,
  action_type VARCHAR(40) NOT NULL,
  snapshot_json LONGTEXT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 9. Smart Notification & Reminder Audit Log
CREATE TABLE IF NOT EXISTS notifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  type VARCHAR(40) NOT NULL DEFAULT 'reminder',
  title VARCHAR(180) NOT NULL,
  message TEXT NOT NULL,
  channel VARCHAR(30) NOT NULL DEFAULT 'in_app',
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;
