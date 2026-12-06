import React from 'react';
import {
  CheckCircle2,
  Clock,
  Zap,
  Timer,
  AlertCircle,
  Sparkles,
} from 'lucide-react';
import { useLanguage } from '../i18n/translations';

export default function AnalyticsDashboard({ analytics }) {
  const { lang, t } = useLanguage();

  if (!analytics) {
    return (
      <div className="p-10 text-center text-sm text-slate-400">
        Loading productivity analytics...
      </div>
    );
  }

  const { kpis, dailySeries = [], categoryBreakdown = [], hourlyProductivity = [] } = analytics;

  const maxDailyMins = Math.max(
    60,
    ...dailySeries.map((d) => Math.max(d.estimatedMins || 0, d.actualMins || 0))
  );

  const totalCatMins = Math.max(
    1,
    categoryBreakdown.reduce((acc, c) => acc + c.totalSpentMins, 0)
  );

  const activeHours = hourlyProductivity.filter((h, idx) => idx >= 7 && idx <= 21);
  const maxHourMins = Math.max(30, ...activeHours.map((h) => h.mins));

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-white">{t.analytics.title}</h2>
        <p className="text-xs text-slate-400">{t.analytics.subtitle}</p>
      </div>

      {/* Top KPI Cards */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
            <span>{t.analytics.completionRate}</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-extrabold text-white">{kpis.completionRate}%</div>
          <div className="text-[11px] text-slate-400 mt-1">
            {kpis.completedTasks} / {kpis.totalTasks} tasks completed
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
            <span>{t.analytics.focusHours}</span>
            <Clock className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="text-2xl font-extrabold text-white">{kpis.totalFocusHours}h</div>
          <div className="text-[11px] text-slate-400 mt-1">Deep + scheduled execution</div>
        </div>

        <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
            <span>{t.analytics.peakWindow}</span>
            <Zap className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-xl font-extrabold font-mono text-white">{kpis.peakWindow}</div>
          <div className="text-[11px] text-slate-400 mt-1">Highest focus output window</div>
        </div>

        <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
            <span>{t.analytics.pomodoroCount}</span>
            <Timer className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="text-2xl font-extrabold text-white">{kpis.totalPomodoroSessions}</div>
          <div className="text-[11px] text-slate-400 mt-1">
            Avg interruptions: {kpis.avgInterruptions}/session
          </div>
        </div>
      </div>

      {/* Middle Charts Row: Weekly Planned vs Actual + Category Distribution */}
      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 p-5 rounded-2xl bg-slate-900/90 border border-slate-800">
          <div className="flex items-center justify-between mb-5">
            <h3 className="text-sm font-bold text-white">{t.analytics.weeklyChart}</h3>
            <div className="flex items-center gap-3 text-[11px] text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-slate-600" /> Estimated
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-indigo-500" /> Actual Focus
              </span>
            </div>
          </div>

          <div className="h-52 flex items-end justify-between gap-3 pt-4 border-b border-slate-800 pb-2">
            {dailySeries.map((day) => {
              const estH = Math.round((day.estimatedMins / maxDailyMins) * 160);
              const actH = Math.round((day.actualMins / maxDailyMins) * 160);

              return (
                <div key={day.date} className="flex-1 flex flex-col items-center gap-2">
                  <div className="w-full flex items-end justify-center gap-1.5 h-44">
                    <div
                      title={`Estimated: ${day.estimatedMins}m`}
                      style={{ height: `${Math.max(4, estH)}px` }}
                      className="w-3.5 sm:w-4 rounded-t-md bg-slate-700 transition-all"
                    />
                    <div
                      title={`Actual: ${day.actualMins}m`}
                      style={{ height: `${Math.max(4, actH)}px` }}
                      className="w-3.5 sm:w-4 rounded-t-md bg-gradient-to-t from-indigo-600 to-cyan-400 transition-all"
                    />
                  </div>
                  <div className="text-[11px] font-medium text-slate-400">{day.dayShort}</div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Category Breakdown */}
        <div className="lg:col-span-5 p-5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-4">
          <h3 className="text-sm font-bold text-white">{t.analytics.categoryChart}</h3>

          <div className="space-y-3">
            {categoryBreakdown.map((cat) => {
              const pct = Math.round((cat.totalSpentMins / totalCatMins) * 100);
              return (
                <div key={cat.categoryId} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-200">
                      {lang === 'bm' ? cat.name_bm : cat.name}
                    </span>
                    <span className="font-mono text-slate-400">
                      {(cat.totalSpentMins / 60).toFixed(1)}h ({pct}%)
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${pct}%`, backgroundColor: cat.color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Row: AI Estimation Calibration Engine + Productive Hours Histogram */}
      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 p-5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-indigo-400" />
            <div>
              <h3 className="text-sm font-bold text-white">{t.analytics.calibrationTitle}</h3>
              <p className="text-[11px] text-slate-400">{t.analytics.calibrationSub}</p>
            </div>
          </div>

          <div className="space-y-2.5 pt-2">
            {categoryBreakdown.map((cat) => {
              const drift = cat.driftPct || 0;
              return (
                <div
                  key={cat.categoryId}
                  className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <div className="text-xs font-bold text-white">
                      {lang === 'bm' ? cat.name_bm : cat.name}
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono">
                      Est: {cat.completedEstimatedMins}m • Actual: {cat.completedActualMins}m
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {drift > 10 ? (
                      <>
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-semibold">
                          <AlertCircle className="w-3.5 h-3.5" />
                          {t.analytics.underestimated} +{drift}%
                        </span>
                        <span className="px-2 py-1 rounded-lg bg-indigo-500/20 text-indigo-200 text-[11px] font-mono">
                          +{cat.recommendedBufferMins}m buffer
                        </span>
                      </>
                    ) : drift < -10 ? (
                      <span className="px-2.5 py-1 rounded-lg bg-cyan-500/15 text-cyan-300 text-xs font-semibold">
                        {t.analytics.overestimated} {Math.abs(drift)}%
                      </span>
                    ) : (
                      <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 text-xs font-semibold">
                        {t.analytics.accurate} ({drift >= 0 ? `+${drift}%` : `${drift}%`})
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Hourly Productivity Histogram */}
        <div className="lg:col-span-5 p-5 rounded-2xl bg-slate-900/90 border border-slate-800">
          <h3 className="text-sm font-bold text-white mb-4">{t.analytics.hourlyChart}</h3>
          <div className="h-44 flex items-end gap-1.5 pt-4 border-b border-slate-800 pb-2">
            {activeHours.map((slot) => {
              const barH = Math.round((slot.mins / maxHourMins) * 140);
              return (
                <div key={slot.hour} className="flex-1 flex flex-col items-center gap-1.5">
                  <div className="w-full h-36 flex items-end justify-center">
                    <div
                      title={`${slot.hour}: ${slot.mins}m focused`}
                      style={{ height: `${Math.max(4, barH)}px` }}
                      className={`w-full rounded-t ${
                        slot.mins > 0 ? 'bg-emerald-500/80' : 'bg-slate-800'
                      }`}
                    />
                  </div>
                  <span className="text-[9px] font-mono text-slate-500">
                    {slot.hour.slice(0, 2)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
