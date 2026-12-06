import React, { useState, useEffect } from 'react';
import { Play, Pause, RotateCcw, CheckCircle, AlertOctagon, Maximize2, Minimize2, Timer } from 'lucide-react';
import { useLanguage } from '../i18n/translations';

function playCompletionChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    [523.25, 659.25, 783.99].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.12, ctx.currentTime + idx * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.16 + 0.4);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.16);
      osc.stop(ctx.currentTime + idx * 0.16 + 0.42);
    });
  } catch {
    // Ignore audio context autoplay restrictions
  }
}

export default function PomodoroWidget({
  activeTask,
  tasks = [],
  onSelectTask,
  onLogSession,
}) {
  const { t } = useLanguage();
  const [mode, setMode] = useState('pomodoro'); // pomodoro (25) | deep_work (50) | break (5)
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [totalSeconds, setTotalSeconds] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [interruptions, setInterruptions] = useState(0);
  const [expanded, setExpanded] = useState(false);

  const switchPreset = (presetMode, mins) => {
    setRunning(false);
    setMode(presetMode);
    setTotalSeconds(mins * 60);
    setSecondsLeft(mins * 60);
    setInterruptions(0);
  };

  useEffect(() => {
    if (activeTask) {
      setExpanded(true);
    }
  }, [activeTask]);

  useEffect(() => {
    if (!running) return undefined;
    const id = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          playCompletionChime();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [running]);

  const elapsedMins = Math.max(1, Math.round((totalSeconds - secondsLeft) / 60) || Math.round(totalSeconds / 60));
  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  const handleCompleteAndLog = async () => {
    setRunning(false);
    if (mode !== 'break') {
      await onLogSession({
        task_id: activeTask?.id || null,
        duration_mins: elapsedMins,
        interruptions_count: interruptions,
        mode,
        mark_completed: false,
      });
    }
    setSecondsLeft(totalSeconds);
    setInterruptions(0);
  };

  if (!expanded) {
    return (
      <div className="fixed bottom-5 right-5 z-40">
        <button
          onClick={() => setExpanded(true)}
          className="inline-flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-slate-900/95 border border-indigo-500/50 shadow-2xl shadow-indigo-500/20 text-white text-xs font-bold hover:border-indigo-400 transition cursor-pointer"
        >
          <Timer className={`w-4 h-4 ${running ? 'text-emerald-400 animate-spin' : 'text-indigo-400'}`} />
          <span className="font-mono text-sm">
            {mm}:{ss}
          </span>
          {activeTask && (
            <span className="max-w-[150px] truncate text-slate-300 font-medium">
              • {activeTask.title}
            </span>
          )}
          <Maximize2 className="w-3.5 h-3.5 text-slate-400" />
        </button>
      </div>
    );
  }

  return (
    <div className="fixed bottom-5 right-5 z-40 w-80 sm:w-96 rounded-2xl bg-slate-900/95 border border-indigo-500/50 shadow-2xl backdrop-blur-md p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-xs font-bold text-indigo-300">
          <Timer className="w-4 h-4" />
          <span>{t.pomodoro.focusTimer}</span>
        </div>
        <button
          onClick={() => setExpanded(false)}
          className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
        >
          <Minimize2 className="w-4 h-4" />
        </button>
      </div>

      {/* Presets */}
      <div className="grid grid-cols-3 gap-1.5 bg-slate-950 p-1 rounded-xl border border-slate-800">
        <button
          onClick={() => switchPreset('pomodoro', 25)}
          className={`py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
            mode === 'pomodoro' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
          }`}
        >
          {t.pomodoro.pomodoro25}
        </button>
        <button
          onClick={() => switchPreset('deep_work', 50)}
          className={`py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
            mode === 'deep_work' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
          }`}
        >
          {t.pomodoro.deep50}
        </button>
        <button
          onClick={() => switchPreset('break', 5)}
          className={`py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
            mode === 'break' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
          }`}
        >
          {t.pomodoro.break5}
        </button>
      </div>

      {/* Linked Task Selector */}
      <select
        value={activeTask?.id || ''}
        onChange={(e) => {
          const found = tasks.find((x) => x.id === Number(e.target.value)) || null;
          onSelectTask(found);
        }}
        className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-200"
      >
        <option value="">{t.pomodoro.selectTask}</option>
        {tasks
          .filter((x) => x.status !== 'completed')
          .map((x) => (
            <option key={x.id} value={x.id}>
              {x.title} ({x.estimated_mins}m est)
            </option>
          ))}
      </select>

      {/* Big Digital Countdown */}
      <div className="py-3 text-center">
        <div className="text-4xl font-extrabold font-mono tracking-wider text-white">
          {mm}:{ss}
        </div>
        {activeTask && (
          <div className="text-[11px] text-slate-400 mt-1">
            Est: {activeTask.estimated_mins}m • Actual so far: {activeTask.actual_mins || 0}m
          </div>
        )}
      </div>

      {/* Controls */}
      <div className="flex items-center justify-between gap-2">
        <button
          onClick={() => setRunning((r) => !r)}
          className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white text-xs font-bold cursor-pointer"
        >
          {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          <span>{running ? t.pomodoro.pause : t.pomodoro.start}</span>
        </button>

        <button
          onClick={() => {
            setRunning(false);
            setSecondsLeft(totalSeconds);
          }}
          title={t.pomodoro.reset}
          className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
        </button>

        <button
          onClick={() => setInterruptions((c) => c + 1)}
          title={t.pomodoro.interruption}
          className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-mono cursor-pointer"
        >
          <AlertOctagon className="w-3.5 h-3.5" />
          <span>{interruptions}</span>
        </button>
      </div>

      {mode !== 'break' && (
        <button
          onClick={handleCompleteAndLog}
          className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 text-xs font-semibold cursor-pointer"
        >
          <CheckCircle className="w-3.5 h-3.5" />
          <span>
            {t.pomodoro.logComplete} (+{elapsedMins}m)
          </span>
        </button>
      )}
    </div>
  );
}
