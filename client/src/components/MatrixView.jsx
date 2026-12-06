import React, { useState } from 'react';
import { Flame, CalendarCheck, Zap, Coffee, GitBranchPlus, Play, Clock } from 'lucide-react';
import { useLanguage } from '../i18n/translations';

export default function MatrixView({
  tasks = [],
  onUpdateTask,
  onBreakdownTask,
  onStartFocus,
}) {
  const { t } = useLanguage();
  const [draggedId, setDraggedId] = useState(null);

  const quadrants = [
    {
      key: 'urgent_important',
      title: t.matrix.q1,
      subtitle: t.matrix.q1Sub,
      icon: Flame,
      border: 'border-rose-500/40',
      headerBg: 'bg-rose-500/10 text-rose-300',
    },
    {
      key: 'important',
      title: t.matrix.q2,
      subtitle: t.matrix.q2Sub,
      icon: CalendarCheck,
      border: 'border-indigo-500/40',
      headerBg: 'bg-indigo-500/10 text-indigo-300',
    },
    {
      key: 'urgent',
      title: t.matrix.q3,
      subtitle: t.matrix.q3Sub,
      icon: Zap,
      border: 'border-amber-500/40',
      headerBg: 'bg-amber-500/10 text-amber-300',
    },
    {
      key: 'low',
      title: t.matrix.q4,
      subtitle: t.matrix.q4Sub,
      icon: Coffee,
      border: 'border-slate-700',
      headerBg: 'bg-slate-800/80 text-slate-300',
    },
  ];

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-white">{t.matrix.title}</h2>
        <p className="text-xs text-slate-400">{t.matrix.subtitle}</p>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        {quadrants.map((q) => {
          const Icon = q.icon;
          const items = tasks.filter((item) => item.priority === q.key && item.status !== 'rolled_over');

          return (
            <div
              key={q.key}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (draggedId) {
                  onUpdateTask(draggedId, { priority: q.key });
                  setDraggedId(null);
                }
              }}
              className={`rounded-2xl bg-slate-900/90 border ${q.border} p-4 min-h-[290px] flex flex-col`}
            >
              <div className={`p-3 rounded-xl ${q.headerBg} flex items-center justify-between mb-3`}>
                <div className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4 shrink-0" />
                  <div>
                    <div className="text-xs font-bold">{q.title}</div>
                    <div className="text-[11px] opacity-80">{q.subtitle}</div>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-slate-950/60 text-xs font-mono">
                  {items.length}
                </span>
              </div>

              <div className="space-y-2 flex-1">
                {items.map((task) => (
                  <div
                    key={task.id}
                    draggable
                    onDragStart={() => setDraggedId(task.id)}
                    onDragEnd={() => setDraggedId(null)}
                    className="p-3 rounded-xl bg-slate-950 border border-slate-800 hover:border-indigo-500/50 flex items-center justify-between gap-3 cursor-grab active:cursor-grabbing"
                  >
                    <div className="min-w-0">
                      <div
                        className={`text-xs font-semibold truncate ${
                          task.status === 'completed' ? 'line-through text-slate-500' : 'text-white'
                        }`}
                      >
                        {task.title}
                      </div>
                      <div className="flex items-center gap-2 mt-1 text-[11px] text-slate-400 font-mono">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {task.scheduled_start
                            ? `${task.scheduled_start}–${task.scheduled_end}`
                            : `${task.estimated_mins}m`}
                        </span>
                        <span>• {t.energies[task.energy_level]}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => onBreakdownTask(task.id)}
                        title={t.timeline.aiBreakdown}
                        className="p-1.5 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-300 cursor-pointer"
                      >
                        <GitBranchPlus className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => onStartFocus(task)}
                        title={t.timeline.startFocus}
                        className="p-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
