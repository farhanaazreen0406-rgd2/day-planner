import React, { useState } from 'react';
import {
  Sparkles,
  RefreshCw,
  Undo2,
  ChevronLeft,
  ChevronRight,
  Lock,
  Unlock,
  Play,
  CheckCircle2,
  Circle,
  AlertTriangle,
  Flame,
  Trash2,
  ArrowRightCircle,
  GitBranchPlus,
  XCircle,
  GripVertical,
} from 'lucide-react';
import { useLanguage } from '../i18n/translations';
import { formatTodayLocal, shiftDateStr } from '../utils/api';

const START_HOUR = 7;
const END_HOUR = 22;
const HOUR_HEIGHT_PX = 68; // 68px per 60 mins

function timeToMins(hhmm) {
  if (!hhmm) return 0;
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function minsToTime(total) {
  const clamped = Math.max(START_HOUR * 60, Math.min(END_HOUR * 60 - 15, total));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export default function TimelineView({
  selectedDate,
  onChangeDate,
  dayData,
  energyBlocks,
  onAutoSchedule,
  onRebalance,
  onUndo,
  onRollover,
  onUpdateTask,
  onDeleteTask,
  onBreakdownTask,
  onStartFocus,
  busyAction,
}) {
  const { lang, t } = useLanguage();
  const [draggedTask, setDraggedTask] = useState(null);
  const [hoverSlot, setHoverSlot] = useState(null);

  const tasks = dayData?.tasks || [];
  const conflicts = dayData?.conflicts || { hasConflicts: false, conflictTaskIds: [], pairs: [] };
  const burnout = dayData?.burnout || { scheduledMins: 0, capMins: 360, isOverbooked: false, utilizationPct: 0 };

  const backlogTasks = tasks.filter((item) => !item.scheduled_start && item.status !== 'rolled_over');
  const scheduledTasks = tasks.filter((item) => item.scheduled_start && item.scheduled_end && item.status !== 'rolled_over');
  const conflictSet = new Set(conflicts.conflictTaskIds || []);

  // Generate 30-min interactive drop slots from 07:00 to 21:30
  const halfHourSlots = [];
  for (let hr = START_HOUR; hr < END_HOUR; hr++) {
    halfHourSlots.push(`${String(hr).padStart(2, '0')}:00`);
    halfHourSlots.push(`${String(hr).padStart(2, '0')}:30`);
  }

  const handleDropOnSlot = (slotTime) => {
    if (!draggedTask) return;
    const startMins = timeToMins(slotTime);
    const dur = Math.max(15, Number(draggedTask.estimated_mins) || 30);
    const endTime = minsToTime(startMins + dur);
    onUpdateTask(draggedTask.id, {
      scheduled_start: slotTime,
      scheduled_end: endTime,
    });
    setDraggedTask(null);
    setHoverSlot(null);
  };

  const handleDropToBacklog = () => {
    if (!draggedTask || !draggedTask.scheduled_start) return;
    if (draggedTask.is_locked) return;
    onUpdateTask(draggedTask.id, {
      scheduled_start: null,
      scheduled_end: null,
    });
    setDraggedTask(null);
  };

  const now = new Date();
  const isToday = selectedDate === formatTodayLocal();
  const nowMins = now.getHours() * 60 + now.getMinutes();
  const showNowLine = isToday && nowMins >= START_HOUR * 60 && nowMins <= END_HOUR * 60;
  const nowTopPx = ((nowMins - START_HOUR * 60) / 60) * HOUR_HEIGHT_PX;

  const priorityBadgeColor = {
    urgent_important: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
    important: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40',
    urgent: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    low: 'bg-slate-700/40 text-slate-300 border-slate-600/40',
  };

  return (
    <div className="space-y-4">
      {/* Top Action & Date Control Bar */}
      <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 flex flex-wrap items-center justify-between gap-3">
        {/* Date Switcher */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => onChangeDate(shiftDateStr(selectedDate, -1))}
            className="p-2 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 text-slate-300 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => e.target.value && onChangeDate(e.target.value)}
            className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs font-semibold text-white"
          />
          <button
            onClick={() => onChangeDate(shiftDateStr(selectedDate, 1))}
            className="p-2 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 text-slate-300 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          {!isToday && (
            <button
              onClick={() => onChangeDate(formatTodayLocal())}
              className="px-3 py-1.5 rounded-xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 text-xs font-medium cursor-pointer"
            >
              {t.timeline.today}
            </button>
          )}
        </div>

        {/* Burnout Guard Meter */}
        <div className="flex items-center gap-3 px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800">
          <Flame
            className={`w-4 h-4 ${
              burnout.isOverbooked ? 'text-rose-400 animate-pulse' : 'text-emerald-400'
            }`}
          />
          <div>
            <div className="flex items-center gap-2 text-[11px] font-semibold">
              <span className={burnout.isOverbooked ? 'text-rose-300' : 'text-slate-300'}>
                {burnout.isOverbooked ? t.timeline.burnoutWarn : t.timeline.burnoutSafe}
              </span>
              <span className="font-mono text-slate-400">
                {(burnout.scheduledMins / 60).toFixed(1)}h / {(burnout.capMins / 60).toFixed(1)}h
              </span>
            </div>
            <div className="w-36 h-1.5 bg-slate-800 rounded-full overflow-hidden mt-1">
              <div
                className={`h-full rounded-full transition-all ${
                  burnout.isOverbooked
                    ? 'bg-rose-500'
                    : burnout.utilizationPct > 80
                    ? 'bg-amber-400'
                    : 'bg-emerald-400'
                }`}
                style={{ width: `${Math.min(100, burnout.utilizationPct)}%` }}
              />
            </div>
          </div>
        </div>

        {/* Smart Auto-Scheduling Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={onAutoSchedule}
            disabled={busyAction}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-400 hover:to-cyan-400 text-white text-xs font-bold shadow-lg shadow-indigo-500/25 transition cursor-pointer disabled:opacity-50"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{t.timeline.autoPlan}</span>
          </button>

          <button
            onClick={onRebalance}
            disabled={busyAction}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className="w-3.5 h-3.5 text-cyan-400" />
            <span>{t.timeline.rebalance}</span>
          </button>

          {dayData?.canUndo && (
            <button
              onClick={onUndo}
              disabled={busyAction}
              title="Ctrl+Z"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 text-xs font-semibold transition cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>{t.timeline.undo}</span>
            </button>
          )}
        </div>
      </div>

      {/* Conflict Alert Banner (Sweep-Line Detector) */}
      {conflicts.hasConflicts && (
        <div className="p-3.5 rounded-2xl bg-rose-500/15 border border-rose-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <div className="text-xs">
              <span className="font-bold text-rose-200">{t.timeline.conflictBanner} </span>
              <span className="text-rose-300">
                {conflicts.pairs
                  .map((p) => `"${p.taskATitle}" ↔ "${p.taskBTitle}" (${p.overlapMins}m)`)
                  .join(' • ')}
              </span>
            </div>
          </div>
          <button
            onClick={onRebalance}
            className="shrink-0 px-3 py-1.5 rounded-lg bg-rose-500 hover:bg-rose-400 text-white text-xs font-semibold cursor-pointer"
          >
            {t.timeline.rebalance}
          </button>
        </div>
      )}

      {/* Main 2-Column Split: Backlog (Left) + Hourly Time-Blocking Grid (Right) */}
      <div className="grid lg:grid-cols-12 gap-5">
        {/* Left: Unscheduled Backlog */}
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleDropToBacklog}
          className="lg:col-span-4 rounded-2xl bg-slate-900/90 border border-slate-800 p-4 flex flex-col max-h-[820px]"
        >
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <span>{t.timeline.backlogTitle}</span>
                <span className="px-2 py-0.5 text-[11px] rounded-full bg-indigo-500/20 text-indigo-300">
                  {backlogTasks.length}
                </span>
              </h2>
              <p className="text-[11px] text-slate-400">{t.timeline.backlogSub}</p>
            </div>

            {backlogTasks.length > 0 && (
              <button
                onClick={() => onRollover(backlogTasks.map((b) => b.id))}
                title={t.timeline.rollover}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-300 cursor-pointer"
              >
                <ArrowRightCircle className="w-3.5 h-3.5 text-cyan-400" />
                <span>+1d</span>
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
            {backlogTasks.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-500 border border-dashed border-slate-800 rounded-xl">
                {t.timeline.emptyBacklog}
              </div>
            ) : (
              backlogTasks.map((task) => (
                <div
                  key={task.id}
                  draggable
                  onDragStart={() => setDraggedTask(task)}
                  onDragEnd={() => {
                    setDraggedTask(null);
                    setHoverSlot(null);
                  }}
                  className="group p-3 rounded-xl bg-slate-950/90 border border-slate-800 hover:border-indigo-500/60 transition cursor-grab active:cursor-grabbing"
                >
                  <div className="flex items-start gap-2">
                    <GripVertical className="w-4 h-4 text-slate-600 shrink-0 mt-0.5" />
                    <button
                      onClick={() =>
                        onUpdateTask(task.id, {
                          status: task.status === 'completed' ? 'todo' : 'completed',
                        })
                      }
                      className="mt-0.5 text-slate-400 hover:text-emerald-400 cursor-pointer"
                    >
                      {task.status === 'completed' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      ) : (
                        <Circle className="w-4 h-4" />
                      )}
                    </button>

                    <div className="flex-1 min-w-0">
                      <div
                        className={`text-xs font-semibold leading-snug ${
                          task.status === 'completed' ? 'line-through text-slate-500' : 'text-slate-100'
                        }`}
                      >
                        {task.title}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 mt-2">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-medium border ${
                            priorityBadgeColor[task.priority] || priorityBadgeColor.important
                          }`}
                        >
                          {t.priorities[task.priority]}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-800 text-[10px] font-mono text-slate-300">
                          {task.estimated_mins}m
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-800/80 text-[10px] text-cyan-300">
                          {t.energies[task.energy_level]}
                        </span>
                      </div>

                      {/* Quick Backlog Actions */}
                      <div className="flex items-center justify-between gap-2 mt-2.5 pt-2 border-t border-slate-800/70">
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => onBreakdownTask(task.id)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-indigo-500/10 hover:bg-indigo-500/20 text-[10px] font-medium text-indigo-300 cursor-pointer"
                          >
                            <GitBranchPlus className="w-3 h-3" />
                            <span>{t.timeline.aiBreakdown}</span>
                          </button>

                          <button
                            onClick={() => onStartFocus(task)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-emerald-500/10 hover:bg-emerald-500/20 text-[10px] font-medium text-emerald-300 cursor-pointer"
                          >
                            <Play className="w-3 h-3" />
                            <span>{t.timeline.startFocus}</span>
                          </button>
                        </div>

                        <div className="flex items-center gap-1">
                          <select
                            aria-label="Quick schedule time"
                            value=""
                            onChange={(e) => {
                              if (!e.target.value) return;
                              const sMins = timeToMins(e.target.value);
                              onUpdateTask(task.id, {
                                scheduled_start: e.target.value,
                                scheduled_end: minsToTime(sMins + (task.estimated_mins || 30)),
                              });
                            }}
                            className="bg-slate-900 border border-slate-800 rounded px-1.5 py-0.5 text-[10px] text-slate-300"
                          >
                            <option value="">+ Slot</option>
                            {halfHourSlots.map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>

                          <button
                            onClick={() => onDeleteTask(task.id)}
                            className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Right: Interactive Time-Blocking Grid */}
        <div className="lg:col-span-8 rounded-2xl bg-slate-900/90 border border-slate-800 p-4 overflow-hidden">
          <div className="max-h-[780px] overflow-y-auto pr-2">
            <div
              className="relative select-none"
              style={{ height: `${(END_HOUR - START_HOUR) * HOUR_HEIGHT_PX}px` }}
            >
              {/* Chronotype Energy Background Bands */}
              {(energyBlocks || []).map((eb, i) => {
                const s = Math.max(START_HOUR * 60, timeToMins(eb.start_time));
                const e = Math.min(END_HOUR * 60, timeToMins(eb.end_time));
                if (e <= s) return null;
                const top = ((s - START_HOUR * 60) / 60) * HOUR_HEIGHT_PX;
                const height = ((e - s) / 60) * HOUR_HEIGHT_PX;
                const bgClass =
                  eb.energy_level === 'high'
                    ? 'bg-indigo-500/[0.05] border-l-2 border-indigo-500/40'
                    : eb.energy_level === 'low'
                    ? 'bg-amber-500/[0.04] border-l-2 border-amber-500/30'
                    : 'bg-cyan-500/[0.04] border-l-2 border-cyan-500/30';

                return (
                  <div
                    key={i}
                    style={{ top: `${top}px`, height: `${height}px` }}
                    className={`pointer-events-none absolute left-16 right-0 rounded-r-lg ${bgClass}`}
                  >
                    <span className="absolute right-3 top-1.5 text-[10px] font-medium text-slate-500">
                      {eb.label}
                    </span>
                  </div>
                );
              })}

              {/* 30-Minute Interactive Drop Grid */}
              {halfHourSlots.map((slot) => {
                const mins = timeToMins(slot);
                const isFullHour = slot.endsWith(':00');
                const top = ((mins - START_HOUR * 60) / 60) * HOUR_HEIGHT_PX;
                const isHovered = hoverSlot === slot;

                return (
                  <div
                    key={slot}
                    style={{ top: `${top}px`, height: `${HOUR_HEIGHT_PX / 2}px` }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      if (hoverSlot !== slot) setHoverSlot(slot);
                    }}
                    onDrop={() => handleDropOnSlot(slot)}
                    className={`absolute inset-x-0 flex items-start transition-colors ${
                      isHovered ? 'bg-indigo-500/20 ring-1 ring-indigo-400/50 rounded-lg z-10' : ''
                    }`}
                  >
                    <div className="w-16 pr-3 text-right">
                      {isFullHour && (
                        <span className="text-[11px] font-mono text-slate-500 -mt-2 block">
                          {slot}
                        </span>
                      )}
                    </div>
                    <div
                      className={`flex-1 h-full ${
                        isFullHour
                          ? 'border-t border-slate-800/90'
                          : 'border-t border-dashed border-slate-800/40'
                      }`}
                    >
                      {isHovered && draggedTask && (
                        <span className="inline-block ml-3 mt-1 text-[11px] font-semibold text-indigo-200">
                          {slot} • {draggedTask.title} ({draggedTask.estimated_mins}m)
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}

              {/* Current Time Red Line Indicator */}
              {showNowLine && (
                <div
                  style={{ top: `${nowTopPx}px` }}
                  className="pointer-events-none absolute left-14 right-0 z-30 flex items-center"
                >
                  <div className="w-2.5 h-2.5 rounded-full bg-rose-500 shadow shadow-rose-500" />
                  <div className="flex-1 h-[2px] bg-rose-500/80" />
                </div>
              )}

              {/* Scheduled Time Blocks */}
              {scheduledTasks.map((task) => {
                const sMins = Math.max(START_HOUR * 60, timeToMins(task.scheduled_start));
                const eMins = Math.min(END_HOUR * 60, timeToMins(task.scheduled_end));
                const durMins = Math.max(20, eMins - sMins);
                const top = ((sMins - START_HOUR * 60) / 60) * HOUR_HEIGHT_PX;
                const height = Math.max(36, (durMins / 60) * HOUR_HEIGHT_PX - 3);
                const isConflict = conflictSet.has(task.id);
                const accent = task.category_color || '#6366f1';

                return (
                  <div
                    key={task.id}
                    draggable={!task.is_locked}
                    onDragStart={() => !task.is_locked && setDraggedTask(task)}
                    onDragEnd={() => {
                      setDraggedTask(null);
                      setHoverSlot(null);
                    }}
                    style={{
                      top: `${top}px`,
                      height: `${height}px`,
                      left: isConflict ? '76px' : '68px',
                      right: isConflict ? '12px' : '8px',
                      backgroundColor:
                        task.status === 'completed' ? 'rgba(15, 23, 42, 0.85)' : `${accent}24`,
                      borderLeft: `4px solid ${isConflict ? '#f43f5e' : accent}`,
                    }}
                    className={`absolute z-20 rounded-xl px-3 py-1.5 border backdrop-blur-sm flex items-center justify-between gap-2 transition shadow-md ${
                      isConflict
                        ? 'border-rose-500/80 ring-2 ring-rose-500/40'
                        : 'border-slate-700/70 hover:border-slate-500'
                    } ${task.is_locked ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'}`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <button
                        onClick={() =>
                          onUpdateTask(task.id, {
                            status: task.status === 'completed' ? 'todo' : 'completed',
                          })
                        }
                        className="shrink-0 text-slate-300 hover:text-emerald-400 cursor-pointer"
                      >
                        {task.status === 'completed' ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                        ) : (
                          <Circle className="w-4 h-4" />
                        )}
                      </button>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] font-semibold text-indigo-200">
                            {task.scheduled_start}–{task.scheduled_end}
                          </span>
                          <span
                            className={`text-xs font-bold truncate ${
                              task.status === 'completed'
                                ? 'line-through text-slate-500'
                                : 'text-white'
                            }`}
                          >
                            {task.title}
                          </span>
                          {isConflict && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-500 text-[9px] font-bold text-white uppercase">
                              Overlap
                            </span>
                          )}
                        </div>
                        {height >= 54 && (
                          <div className="text-[11px] text-slate-300/80 truncate mt-0.5">
                            {lang === 'bm' ? task.category_name_bm || task.category_name : task.category_name}
                            {' • '}
                            {t.energies[task.energy_level]}
                            {task.actual_mins > 0 && ` • Focused: ${task.actual_mins}m`}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Block Controls */}
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => onStartFocus(task)}
                        title={t.timeline.startFocus}
                        className="p-1.5 rounded-lg bg-slate-900/80 hover:bg-emerald-500/25 text-emerald-300 cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5" />
                      </button>

                      <button
                        onClick={() => onUpdateTask(task.id, { is_locked: !task.is_locked })}
                        title={task.is_locked ? t.timeline.locked : t.timeline.unlocked}
                        className={`p-1.5 rounded-lg bg-slate-900/80 cursor-pointer ${
                          task.is_locked ? 'text-amber-400' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {task.is_locked ? (
                          <Lock className="w-3.5 h-3.5" />
                        ) : (
                          <Unlock className="w-3.5 h-3.5" />
                        )}
                      </button>

                      {!task.is_locked && (
                        <button
                          onClick={() =>
                            onUpdateTask(task.id, { scheduled_start: null, scheduled_end: null })
                          }
                          title={t.timeline.unschedule}
                          className="p-1.5 rounded-lg bg-slate-900/80 text-slate-400 hover:text-rose-400 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
