import React, { useState } from 'react';
import { Send, RefreshCcw, ExternalLink, Save, Check, Shield } from 'lucide-react';
import { useLanguage } from '../i18n/translations';
import { apiFetch } from '../utils/api';

export default function SettingsView({
  user,
  energyBlocks = [],
  selectedDate,
  onSettingsUpdated,
  onResetDemo,
}) {
  const { t } = useLanguage();
  const [workStart, setWorkStart] = useState(user?.work_start_time || '08:30');
  const [workEnd, setWorkEnd] = useState(user?.work_end_time || '18:00');
  const [focusCap, setFocusCap] = useState(user?.daily_focus_cap_mins || 360);
  const [autoBuffer, setAutoBuffer] = useState(user?.auto_buffer_mins || 10);
  const [botToken, setBotToken] = useState(user?.telegram_bot_token || '');
  const [chatId, setChatId] = useState(user?.telegram_chat_id || '');
  const [blocks, setBlocks] = useState(energyBlocks);
  const [savedMsg, setSavedMsg] = useState('');
  const [briefingFeedback, setBriefingFeedback] = useState('');
  const [publicPreview, setPublicPreview] = useState(null);

  const handleSave = async (e) => {
    e.preventDefault();
    const updated = await apiFetch('/auth/settings', {
      method: 'PUT',
      body: JSON.stringify({
        work_start_time: workStart,
        work_end_time: workEnd,
        daily_focus_cap_mins: Number(focusCap),
        auto_buffer_mins: Number(autoBuffer),
        telegram_bot_token: botToken,
        telegram_chat_id: chatId,
        energyBlocks: blocks,
      }),
    });
    onSettingsUpdated(updated);
    setSavedMsg(t.settings.saved);
    setTimeout(() => setSavedMsg(''), 3000);
  };

  const handleSendBriefing = async () => {
    setBriefingFeedback('Sending...');
    try {
      const res = await apiFetch('/auth/telegram-briefing', {
        method: 'POST',
        body: JSON.stringify({ date: selectedDate }),
      });
      setBriefingFeedback(`${res.detail}`);
      onSettingsUpdated({ notifications: res.notifications });
    } catch (err) {
      setBriefingFeedback(err.message);
    }
  };

  const handleLoadPublicPreview = async () => {
    const res = await apiFetch(
      `/analytics/public/availability/${user.username}?date=${selectedDate}`
    );
    setPublicPreview(res);
  };

  return (
    <div className="max-w-4xl space-y-6">
      <h2 className="text-lg font-bold text-white">{t.settings.title}</h2>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Work Hours & Burnout Guard */}
        <div className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-4">
          <h3 className="text-sm font-bold text-white">{t.settings.workHours}</h3>
          <div className="grid sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs text-slate-400 mb-1">{t.settings.workStart}</label>
              <input
                type="time"
                value={workStart}
                onChange={(e) => setWorkStart(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">{t.settings.workEnd}</label>
              <input
                type="time"
                value={workEnd}
                onChange={(e) => setWorkEnd(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">{t.settings.focusCap}</label>
              <input
                type="number"
                min={60}
                max={720}
                value={focusCap}
                onChange={(e) => setFocusCap(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">{t.settings.autoBuffer}</label>
              <input
                type="number"
                min={0}
                max={45}
                value={autoBuffer}
                onChange={(e) => setAutoBuffer(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
              />
            </div>
          </div>
        </div>

        {/* Chronotype Energy Windows */}
        <div className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-3">
          <h3 className="text-sm font-bold text-white">{t.settings.energyTitle}</h3>
          {blocks.map((b, idx) => (
            <div key={idx} className="grid sm:grid-cols-4 gap-2.5 items-center">
              <input
                type="text"
                value={b.label}
                onChange={(e) => {
                  const next = [...blocks];
                  next[idx] = { ...next[idx], label: e.target.value };
                  setBlocks(next);
                }}
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
              />
              <input
                type="time"
                value={b.start_time}
                onChange={(e) => {
                  const next = [...blocks];
                  next[idx] = { ...next[idx], start_time: e.target.value };
                  setBlocks(next);
                }}
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
              />
              <input
                type="time"
                value={b.end_time}
                onChange={(e) => {
                  const next = [...blocks];
                  next[idx] = { ...next[idx], end_time: e.target.value };
                  setBlocks(next);
                }}
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
              />
              <select
                value={b.energy_level}
                onChange={(e) => {
                  const next = [...blocks];
                  next[idx] = { ...next[idx], energy_level: e.target.value };
                  setBlocks(next);
                }}
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
              >
                <option value="high">{t.energies.high}</option>
                <option value="medium">{t.energies.medium}</option>
                <option value="low">{t.energies.low}</option>
              </select>
            </div>
          ))}
        </div>

        {/* Telegram Bot API */}
        <div className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-white">{t.settings.telegramTitle}</h3>
            <button
              type="button"
              onClick={handleSendBriefing}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-cyan-300 text-xs font-semibold cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{t.settings.sendBriefing}</span>
            </button>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-slate-400 mb-1">{t.settings.botToken}</label>
              <input
                type="password"
                value={botToken}
                onChange={(e) => setBotToken(e.target.value)}
                placeholder="123456789:ABCdefGHIjklMNO..."
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">{t.settings.chatId}</label>
              <input
                type="text"
                value={chatId}
                onChange={(e) => setChatId(e.target.value)}
                placeholder="e.g. 987654321"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-white"
              />
            </div>
          </div>

          {briefingFeedback && (
            <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-cyan-300">
              {briefingFeedback}
            </div>
          )}
        </div>

        <div className="flex items-center gap-3">
          <button
            type="submit"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white text-xs font-bold cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{t.settings.save}</span>
          </button>
          {savedMsg && (
            <span className="inline-flex items-center gap-1 text-xs text-emerald-400 font-semibold">
              <Check className="w-4 h-4" /> {savedMsg}
            </span>
          )}
        </div>
      </form>

      {/* Public Read-Only Availability Preview (Mini-Calendly) & Demo Reset */}
      <div className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Shield className="w-4 h-4 text-emerald-400" />
              <span>{t.settings.publicLinkTitle}</span>
            </h3>
            <p className="text-xs text-slate-400 font-mono mt-0.5">
              GET /api/analytics/public/availability/{user?.username}?date={selectedDate}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleLoadPublicPreview}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>{t.settings.previewPublic}</span>
            </button>

            <button
              type="button"
              onClick={onResetDemo}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-xs font-semibold text-amber-300 cursor-pointer"
            >
              <RefreshCcw className="w-3.5 h-3.5" />
              <span>{t.settings.resetDemo}</span>
            </button>
          </div>
        </div>

        {publicPreview && (
          <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
            <div className="text-xs font-semibold text-slate-300">
              {publicPreview.owner.name} • Working Hours: {publicPreview.owner.work_start_time}–
              {publicPreview.owner.work_end_time} ({publicPreview.date})
            </div>
            <div className="flex flex-wrap gap-2">
              {publicPreview.busyBlocks.map((b, i) => (
                <span
                  key={i}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 text-xs font-mono text-slate-300"
                >
                  🔒 {b.start}–{b.end} ({b.label} — Private Title Hidden)
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
