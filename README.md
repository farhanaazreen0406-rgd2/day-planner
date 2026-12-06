# FlowDay — AI Smart Day Planner & Productivity Analytics OS

A modern **3-Tier Client-Server Smart Day Planner** combining **O(n log n) Sweep-Line Conflict Detection**, **Chronotype Energy-Aware Auto-Scheduling**, **Pomodoro Estimation Calibration**, **84-Day GitHub-Style Habit Heatmap**, and **Bilingual (EN / BM)** support.

---

## Key Highlights

- **1-Click Recruiter Demo Mode:** Instant login pre-populated with realistic tasks, locked meetings, Pomodoro history, and an 84-day streak heatmap.
- **Smart Time-Blocking & Drag-and-Drop Timeline:** Drag unscheduled backlog items onto 30-min slots with optimistic UI updates, hard-locked meeting protection (`is_locked`), and real-time overlap warnings.
- **Energy-Aware Auto-Scheduler & Dynamic Re-Balancer:** Ranks tasks via the **Eisenhower Matrix** and matches `Deep Focus` tasks to peak chronotype windows while inserting automatic recovery buffers. Includes **Transactional Undo (`Ctrl+Z`)** via `schedule_snapshots`.
- **Natural Language Quick-Add (`Ctrl+K`):** Parses bilingual phrases like `"Finish REST API tomorrow 2pm 90m #code !urgent @deep"` or `"Siapkan laporan esok 10pg 60m #belajar !penting"`.
- **Integrated Pomodoro & Estimation Calibration:** Tracks actual focus minutes and interruptions against initial estimates to recommend category-specific time buffers.
- **Telegram Bot & Background Scheduler (`node-cron`):** Minute-level pre-task reminders (10 mins prior) + on-demand Morning Briefing dispatch.
- **Privacy-Safe Public Availability Endpoint:** Mini-Calendly read-only `/api/analytics/public/availability/:username` exposing only `Busy/Free` blocks.

---

## System Architecture

```mermaid
flowchart LR
  UI["React 18 + Tailwind v4\n(Bilingual EN/BM SPA)"] <-->|REST + JWT| API["Node.js + Express API"]
  API --> Engine["Scheduling & Conflict Engine\nO(n log n) Sweep-Line + Chronotype"]
  API --> AI["Task Breakdown Service\nGemini API + Smart Heuristic"]
  Cron["node-cron Worker\n(1-min Reminder Scan)"] --> API
  API --> DB[("SQLite WAL (Zero-Config)\n+ MySQL 8.0 Schema")]
  Cron --> TG["Telegram Bot API"]
```

---

## Quick Start

```bash
# 1. Start both Backend API (http://localhost:4000) & React Client (http://localhost:5173)
npm run dev

# 2. Run automated unit tests for the Scheduling & Conflict Engine
npm test

# 3. Build production frontend bundle
npm run build
```

- **Production MySQL Schema:** Available in [`sql/mysql_schema.sql`](sql/mysql_schema.sql) for Laragon / MySQL 8 deployments.
