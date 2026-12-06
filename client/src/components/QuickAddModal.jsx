import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Sparkles, Clock, Calendar, Flag, Zap, Tag, Lock, Repeat, X } from 'lucide-react';
import { useLanguage } from '../i18n/translations';
import { parseNaturalTaskInput } from '../utils/nlpParser';

export default function QuickAddModal({
  isOpen,
  onClose,
  onAdd,
  categories,
  selectedDate,
}) {
  const { lang, t } = useLanguage();
  const [rawText, setRawText] = useState('');
  const [isLocked, setIsLocked] = useState(false);
  const [recurrenceRule, setRecurrenceRule] = useState('');
  const [manualCategory, setManualCategory] = useState('');
  const [manualPriority, setManualPriority] = useState('');
  const [manualEnergy, setManualEnergy] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [isOpen]);

  const parsed = useMemo(
    () => parseNaturalTaskInput(rawText, categories, selectedDate),
    [rawText, categories, selectedDate]
  );

  if (!isOpen) return null;

  const finalPayload = {
    title: parsed.title || rawText.trim(),
    task_date: parsed.task_date,
    scheduled_start: parsed.scheduled_start,
    estimated_mins: parsed.estimated_mins,
    priority: manualPriority || parsed.priority,
    energy_level: manualEnergy || parsed.energy_level,
    category_id: manualCategory ? Number(manualCategory) : parsed.category_id,
    is_locked: isLocked ? 1 : 0,
    recurrence_rule: recurrenceRule.trim(),
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!finalPayload.title) return;
    setSubmitting(true);
    try {
      await onAdd(finalPayload);
      setRawText('');
      setIsLocked(false);
      setRecurrenceRule('');
      setManualCategory('');
      setManualPriority('');
      setManualEnergy('');
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const activeCat = categories.find((c) => c.id === finalPayload.category_id);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-start justify-center pt-20 px-4">
      <div className="w-full max-w-2xl rounded-2xl bg-slate-900 border border-slate-700/80 shadow-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold text-indigo-300">
            <Sparkles className="w-4 h-4 text-indigo-400" />
            <span>{t.quickAdd.modalTitle}</span>
            <kbd className="ml-2 px-1.5 py-0.5 text-[10px] font-mono bg-slate-800 text-slate-400 rounded">
              ESC
            </kbd>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div>
            <input
              ref={inputRef}
              type="text"
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={t.quickAdd.placeholder}
              className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 focus:border-indigo-500 focus:outline-none text-base text-white placeholder:text-slate-500"
            />
            <p className="text-[11px] text-slate-400 mt-2">{t.quickAdd.hint}</p>
          </div>

          {/* Live Parsed Chips */}
          <div className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800 space-y-2.5">
            <div className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold">
              {t.quickAdd.parsedPreview}
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800 text-slate-200">
                <Calendar className="w-3.5 h-3.5 text-indigo-400" />
                {finalPayload.task_date}
              </span>

              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800 text-slate-200">
                <Clock className="w-3.5 h-3.5 text-cyan-400" />
                {finalPayload.scheduled_start
                  ? `${finalPayload.scheduled_start} (${finalPayload.estimated_mins}m)`
                  : `${t.quickAdd.unscheduled} • ${finalPayload.estimated_mins}m`}
              </span>

              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-500/15 border border-indigo-500/30 text-indigo-200">
                <Flag className="w-3.5 h-3.5 text-amber-400" />
                {t.priorities[finalPayload.priority]}
              </span>

              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-200">
                <Zap className="w-3.5 h-3.5 text-emerald-400" />
                {t.energies[finalPayload.energy_level]}
              </span>

              {activeCat && (
                <span
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-white"
                  style={{ backgroundColor: `${activeCat.color_hex}33`, border: `1px solid ${activeCat.color_hex}66` }}
                >
                  <Tag className="w-3.5 h-3.5" style={{ color: activeCat.color_hex }} />
                  {lang === 'bm' ? activeCat.name_bm : activeCat.name}
                </span>
              )}
            </div>
          </div>

          {/* Optional Quick Select Overrides */}
          <div className="grid sm:grid-cols-3 gap-2.5">
            <select
              value={manualCategory}
              onChange={(e) => setManualCategory(e.target.value)}
              className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-200"
            >
              <option value="">{lang === 'bm' ? 'Auto Kategori (#tag)' : 'Auto Category (#tag)'}</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {lang === 'bm' ? c.name_bm : c.name}
                </option>
              ))}
            </select>

            <select
              value={manualPriority}
              onChange={(e) => setManualPriority(e.target.value)}
              className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-200"
            >
              <option value="">{lang === 'bm' ? 'Auto Keutamaan (!tag)' : 'Auto Priority (!tag)'}</option>
              <option value="urgent_important">{t.priorities.urgent_important}</option>
              <option value="important">{t.priorities.important}</option>
              <option value="urgent">{t.priorities.urgent}</option>
              <option value="low">{t.priorities.low}</option>
            </select>

            <select
              value={manualEnergy}
              onChange={(e) => setManualEnergy(e.target.value)}
              className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-200"
            >
              <option value="">{lang === 'bm' ? 'Auto Tenaga (@tag)' : 'Auto Energy (@tag)'}</option>
              <option value="high">{t.energies.high}</option>
              <option value="medium">{t.energies.medium}</option>
              <option value="low">{t.energies.low}</option>
            </select>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={isLocked}
                onChange={(e) => setIsLocked(e.target.checked)}
                className="rounded border-slate-700 bg-slate-950 text-indigo-500"
              />
              <Lock className="w-3.5 h-3.5 text-amber-400" />
              <span>{t.quickAdd.lockSlot}</span>
            </label>

            <div className="flex items-center gap-2 flex-1 sm:max-w-xs">
              <Repeat className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <input
                type="text"
                value={recurrenceRule}
                onChange={(e) => setRecurrenceRule(e.target.value)}
                placeholder={t.quickAdd.rrulePlaceholder}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs font-mono text-slate-200"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-300 cursor-pointer"
            >
              {t.quickAdd.cancel}
            </button>
            <button
              type="submit"
              disabled={!finalPayload.title || submitting}
              className="px-5 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-xs font-semibold text-white shadow-lg shadow-indigo-500/25 cursor-pointer disabled:opacity-50"
            >
              {t.quickAdd.addBtn}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
