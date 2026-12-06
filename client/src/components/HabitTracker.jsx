import React, { useState } from 'react';
import { Flame, Trophy, Plus, CheckCircle2, Circle, Trash2 } from 'lucide-react';
import { useLanguage } from '../i18n/translations';

const LEVEL_COLORS = [
  'bg-slate-800/80 border-slate-700/40',
  'bg-emerald-950 border-emerald-800/60',
  'bg-emerald-800 border-emerald-600/60',
  'bg-emerald-600 border-emerald-400/60',
  'bg-emerald-400 border-emerald-300',
];

export default function HabitTracker({
  habitData,
  selectedDate,
  onToggleHabit,
  onAddHabit,
  onDeleteHabit,
}) {
  const { lang, t } = useLanguage();
  const [name, setName] = useState('');
  const [preferredTime, setPreferredTime] = useState('08:00');
  const [colorHex, setColorHex] = useState('#10b981');

  const habits = habitData?.habits || [];
  const heatmap = habitData?.heatmap || [];

  // Group 84 days into 12 columns of 7 days (GitHub contribution grid)
  const weeks = [];
  for (let i = 0; i < heatmap.length; i += 7) {
    weeks.push(heatmap.slice(i, i + 7));
  }

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    await onAddHabit({
      habit_name: name.trim(),
      habit_name_bm: name.trim(),
      preferred_time: preferredTime,
      color_hex: colorHex,
      target_days_per_week: 7,
    });
    setName('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-white">{t.habits.title}</h2>
          <p className="text-xs text-slate-400">{t.habits.subtitle}</p>
        </div>

        {/* Add Habit Form */}
        <form onSubmit={handleCreate} className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t.habits.newHabitPlaceholder}
            className="px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-800 focus:border-emerald-500 focus:outline-none text-xs text-white w-56"
          />
          <input
            type="time"
            value={preferredTime}
            onChange={(e) => setPreferredTime(e.target.value)}
            className="px-2.5 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-200"
          />
          <input
            type="color"
            value={colorHex}
            onChange={(e) => setColorHex(e.target.value)}
            className="w-9 h-9 rounded-xl bg-slate-900 border border-slate-800 p-1 cursor-pointer"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t.habits.addHabit}</span>
          </button>
        </form>
      </div>

      {/* Daily Habit Cards */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {habits.map((h) => (
          <div
            key={h.id}
            className={`p-4 rounded-2xl border transition flex flex-col justify-between gap-4 ${
              h.completedOnDate
                ? 'bg-emerald-500/10 border-emerald-500/40'
                : 'bg-slate-900/90 border-slate-800 hover:border-slate-700'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <button
                onClick={() => onToggleHabit(h.id, selectedDate)}
                className="flex items-start gap-2.5 text-left cursor-pointer"
              >
                {h.completedOnDate ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <Circle className="w-5 h-5 text-slate-500 hover:text-emerald-400 shrink-0 mt-0.5" />
                )}
                <div>
                  <div className="text-sm font-bold text-white leading-snug">
                    {lang === 'bm' ? h.habit_name_bm || h.habit_name : h.habit_name}
                  </div>
                  <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                    ⏰ {h.preferred_time || '08:00'} • {selectedDate}
                  </div>
                </div>
              </button>

              <button
                onClick={() => onDeleteHabit(h.id)}
                className="text-slate-600 hover:text-rose-400 p-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-bold text-amber-400">
                <Flame className="w-4 h-4 fill-amber-400" />
                {h.currentStreak} {t.habits.currentStreak}
              </span>
              <span className="inline-flex items-center gap-1 text-slate-400 text-[11px]">
                <Trophy className="w-3.5 h-3.5 text-indigo-400" />
                {t.habits.bestStreak}: {h.bestStreak}d
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* GitHub-Style 84-Day Contribution Heatmap */}
      <div className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h3 className="text-sm font-bold text-white">{t.habits.heatmapTitle}</h3>
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <span>{t.habits.less}</span>
            {LEVEL_COLORS.map((cls, idx) => (
              <span key={idx} className={`w-3.5 h-3.5 rounded-sm border ${cls}`} />
            ))}
            <span>{t.habits.more}</span>
          </div>
        </div>

        <div className="overflow-x-auto pb-1">
          <div className="inline-flex gap-1.5">
            {weeks.map((week, wIdx) => (
              <div key={wIdx} className="flex flex-col gap-1.5">
                {week.map((cell) => (
                  <div
                    key={cell.date}
                    title={`${cell.date}: ${cell.count}/${cell.totalHabits} habits completed`}
                    className={`w-4 h-4 rounded-[4px] border transition-transform hover:scale-125 ${
                      LEVEL_COLORS[cell.level || 0]
                    }`}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
