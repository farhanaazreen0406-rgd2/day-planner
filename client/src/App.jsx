import React, { useState, useEffect, useCallback } from 'react';
import {
  CalendarClock,
  LayoutGrid,
  Flame,
  BarChart3,
  Settings,
  Search,
  Bell,
  Globe,
  LogOut,
  Plus,
} from 'lucide-react';
import { useLanguage } from './i18n/translations';
import { apiFetch, getStoredToken, setStoredToken, formatTodayLocal } from './utils/api';
import AuthScreen from './components/AuthScreen';
import QuickAddModal from './components/QuickAddModal';
import TimelineView from './components/TimelineView';
import MatrixView from './components/MatrixView';
import HabitTracker from './components/HabitTracker';
import AnalyticsDashboard from './components/AnalyticsDashboard';
import PomodoroWidget from './components/PomodoroWidget';
import SettingsView from './components/SettingsModal';

export default function App() {
  const { lang, toggleLang, t } = useLanguage();

  const [bootstrapping, setBootstrapping] = useState(true);
  const [user, setUser] = useState(null);
  const [categories, setCategories] = useState([]);
  const [energyBlocks, setEnergyBlocks] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [showNotifDropdown, setShowNotifDropdown] = useState(false);

  const [activeTab, setActiveTab] = useState('timeline');
  const [selectedDate, setSelectedDate] = useState(formatTodayLocal);
  const [dayData, setDayData] = useState(null);
  const [habitData, setHabitData] = useState(null);
  const [analytics, setAnalytics] = useState(null);

  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [activeFocusTask, setActiveFocusTask] = useState(null);
  const [busyAction, setBusyAction] = useState(false);
  const [toast, setToast] = useState(null);

  const notifyToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const applyAuthPayload = (payload) => {
    if (payload.user) setUser(payload.user);
    if (payload.categories) setCategories(payload.categories);
    if (payload.energyBlocks) setEnergyBlocks(payload.energyBlocks);
    if (payload.notifications) setNotifications(payload.notifications);
  };

  const loadDayAndHabits = useCallback(async (dateStr) => {
    const [dRes, hRes] = await Promise.all([
      apiFetch(`/tasks?date=${dateStr}`),
      apiFetch(`/habits?date=${dateStr}`),
    ]);
    setDayData(dRes);
    setHabitData(hRes);
  }, []);

  const loadAnalytics = useCallback(async () => {
    const aRes = await apiFetch('/analytics/summary');
    setAnalytics(aRes);
  }, []);

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setBootstrapping(false);
      return;
    }
    apiFetch('/auth/me')
      .then((res) => {
        applyAuthPayload(res);
      })
      .catch(() => {
        setStoredToken(null);
      })
      .finally(() => setBootstrapping(false));
  }, []);

  useEffect(() => {
    if (!user) return;
    loadDayAndHabits(selectedDate);
    loadAnalytics();
  }, [user, selectedDate, loadDayAndHabits, loadAnalytics]);

  // Global Keyboard Shortcuts: Ctrl+K (Quick Add), ESC (Close), Ctrl+Z (Undo Auto-Schedule)
  useEffect(() => {
    if (!user) return undefined;
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setQuickAddOpen((v) => !v);
      } else if (e.key === 'Escape') {
        setQuickAddOpen(false);
        setShowNotifDropdown(false);
      } else if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === 'z' &&
        !['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)
      ) {
        if (dayData?.canUndo) {
          e.preventDefault();
          handleUndo();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleAddTask = async (payload) => {
    const res = await apiFetch('/tasks', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (payload.task_date === selectedDate) {
      setDayData(res);
    } else {
      setSelectedDate(payload.task_date);
    }
    loadAnalytics();
    notifyToast(lang === 'bm' ? 'Tugasan ditambah!' : 'Task added!');
  };

  // Optimistic Task Update (instant drag-and-drop response!)
  const handleUpdateTask = async (taskId, patch) => {
    setDayData((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        tasks: prev.tasks.map((item) => (item.id === taskId ? { ...item, ...patch } : item)),
      };
    });

    try {
      const updated = await apiFetch(`/tasks/${taskId}`, {
        method: 'PUT',
        body: JSON.stringify(patch),
      });
      setDayData(updated);
      loadAnalytics();
    } catch (err) {
      notifyToast(err.message);
      loadDayAndHabits(selectedDate);
    }
  };

  const handleDeleteTask = async (taskId) => {
    const updated = await apiFetch(`/tasks/${taskId}`, { method: 'DELETE' });
    setDayData(updated);
    loadAnalytics();
  };

  const handleAutoSchedule = async () => {
    setBusyAction(true);
    try {
      const res = await apiFetch('/tasks/auto-schedule', {
        method: 'POST',
        body: JSON.stringify({ date: selectedDate }),
      });
      setDayData(res);
      notifyToast(
        lang === 'bm'
          ? `Auto-Plan menyusun ${res.scheduledCount} tugasan (${res.overflowTasks?.length || 0} lebihan)`
          : `Auto-Planned ${res.scheduledCount} tasks (${res.overflowTasks?.length || 0} overflow)`
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleRebalance = async () => {
    setBusyAction(true);
    try {
      const res = await apiFetch('/tasks/rebalance', {
        method: 'POST',
        body: JSON.stringify({ date: selectedDate }),
      });
      setDayData(res);
      notifyToast(
        lang === 'bm'
          ? 'Jadual fleksibel disusun semula tanpa mengubah slot terkunci!'
          : 'Flexible blocks re-balanced around locked meetings!'
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleUndo = async () => {
    setBusyAction(true);
    try {
      const res = await apiFetch('/tasks/undo', {
        method: 'POST',
        body: JSON.stringify({ date: selectedDate }),
      });
      setDayData(res);
      notifyToast(lang === 'bm' ? 'Jadual dikembalikan (Undo)!' : 'Schedule restored (Undo)!');
    } finally {
      setBusyAction(false);
    }
  };

  const handleRollover = async (taskIds) => {
    const res = await apiFetch('/tasks/rollover', {
      method: 'POST',
      body: JSON.stringify({ date: selectedDate, taskIds }),
    });
    setDayData(res);
    notifyToast(
      lang === 'bm'
        ? `${res.rolledOverCount} tugasan dianjak ke ${res.movedToDate}`
        : `Rolled over ${res.rolledOverCount} tasks to ${res.movedToDate}`
    );
  };

  const handleBreakdownTask = async (taskId) => {
    setBusyAction(true);
    try {
      const res = await apiFetch(`/tasks/${taskId}/breakdown`, {
        method: 'POST',
        body: JSON.stringify({ lang }),
      });
      setDayData(res);
      notifyToast(
        lang === 'bm'
          ? `AI memecahkan tugasan kepada ${res.createdSubtaskIds.length} sub-tugasan!`
          : `AI decomposed task into ${res.createdSubtaskIds.length} sub-tasks!`
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleLogFocusSession = async (payload) => {
    await apiFetch('/focus/sessions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    await loadDayAndHabits(selectedDate);
    await loadAnalytics();
    notifyToast(
      lang === 'bm'
        ? `Sesi fokus +${payload.duration_mins}m direkodkan!`
        : `Logged +${payload.duration_mins}m focus session!`
    );
  };

  const handleToggleHabit = async (habitId, dateStr) => {
    const res = await apiFetch(`/habits/${habitId}/toggle`, {
      method: 'POST',
      body: JSON.stringify({ date: dateStr }),
    });
    setHabitData(res);
  };

  const handleAddHabit = async (payload) => {
    const res = await apiFetch('/habits', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setHabitData(res);
  };

  const handleDeleteHabit = async (habitId) => {
    const res = await apiFetch(`/habits/${habitId}`, { method: 'DELETE' });
    setHabitData(res);
  };

  const handleResetDemo = async () => {
    const res = await apiFetch('/auth/demo', {
      method: 'POST',
      body: JSON.stringify({ reset: true }),
    });
    setStoredToken(res.token);
    applyAuthPayload(res);
    await loadDayAndHabits(formatTodayLocal());
    await loadAnalytics();
    notifyToast(lang === 'bm' ? 'Data demo ditetapkan semula!' : 'Demo data freshly reset!');
  };

  const handleLogout = () => {
    setStoredToken(null);
    setUser(null);
    setDayData(null);
  };

  if (bootstrapping) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center text-sm text-slate-400">
        Initializing FlowDay Smart Engine...
      </div>
    );
  }

  if (!user) {
    return <AuthScreen onAuthenticated={applyAuthPayload} />;
  }

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const navItems = [
    { id: 'timeline', label: t.nav.timeline, icon: CalendarClock },
    { id: 'matrix', label: t.nav.matrix, icon: LayoutGrid },
    { id: 'habits', label: t.nav.habits, icon: Flame },
    { id: 'analytics', label: t.nav.analytics, icon: BarChart3 },
    { id: 'settings', label: t.nav.settings, icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 pb-24">
      {/* Top App Bar */}
      <header className="sticky top-0 z-30 bg-slate-950/85 backdrop-blur-md border-b border-slate-800/90">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          {/* Brand */}
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-cyan-400 flex items-center justify-center shadow shadow-indigo-500/30">
              <CalendarClock className="w-5 h-5 text-slate-950 stroke-[2.4]" />
            </div>
            <div className="hidden sm:block">
              <div className="text-sm font-extrabold tracking-tight text-white">{t.appName}</div>
              <div className="text-[10px] text-slate-400">{user.name}</div>
            </div>
          </div>

          {/* Center Ctrl+K Natural Language Command Bar */}
          <button
            onClick={() => setQuickAddOpen(true)}
            className="flex-1 max-w-md px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800/90 border border-slate-800 flex items-center justify-between text-xs text-slate-400 transition cursor-pointer"
          >
            <span className="inline-flex items-center gap-2 truncate">
              <Search className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
              <span className="truncate">{t.quickAdd.trigger}</span>
            </span>
            <kbd className="hidden sm:inline-block px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 text-[10px] font-mono text-slate-400">
              Ctrl K
            </kbd>
          </button>

          {/* Right Utilities */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => setQuickAddOpen(true)}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white text-xs font-bold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden md:inline">{t.quickAdd.addBtn}</span>
            </button>

            {/* EN / BM Language Switcher */}
            <button
              onClick={toggleLang}
              className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-slate-900 border border-slate-800 hover:border-indigo-500/50 text-xs font-bold text-slate-200 cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-cyan-400" />
              <span>{lang.toUpperCase()}</span>
            </button>

            {/* Notifications Bell */}
            <div className="relative">
              <button
                onClick={async () => {
                  const next = !showNotifDropdown;
                  setShowNotifDropdown(next);
                  if (next && unreadCount > 0) {
                    const res = await apiFetch('/auth/notifications/read', { method: 'POST' });
                    setNotifications(res.notifications);
                  }
                }}
                className="relative p-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-300 hover:text-white cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-500 text-[10px] font-bold text-white flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>

              {showNotifDropdown && (
                <div className="absolute right-0 mt-2 w-80 rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl p-3 space-y-2 z-50">
                  <div className="text-xs font-bold text-white px-1">Smart Notifications</div>
                  <div className="max-h-72 overflow-y-auto space-y-2">
                    {notifications.length === 0 ? (
                      <div className="text-xs text-slate-500 p-3 text-center">No notifications</div>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n.id}
                          className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs space-y-1"
                        >
                          <div className="font-semibold text-indigo-300">{n.title}</div>
                          <div className="text-slate-300 whitespace-pre-line text-[11px]">
                            {n.message}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              onClick={handleLogout}
              title={t.auth.logout}
              className="p-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 hover:text-rose-400 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Sub-Navigation Tabs */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center gap-1 overflow-x-auto pb-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                  active
                    ? 'bg-indigo-500/15 text-indigo-300 border border-indigo-500/40'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/60 border border-transparent'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
        {activeTab === 'timeline' && (
          <TimelineView
            selectedDate={selectedDate}
            onChangeDate={setSelectedDate}
            dayData={dayData}
            energyBlocks={energyBlocks}
            onAutoSchedule={handleAutoSchedule}
            onRebalance={handleRebalance}
            onUndo={handleUndo}
            onRollover={handleRollover}
            onUpdateTask={handleUpdateTask}
            onDeleteTask={handleDeleteTask}
            onBreakdownTask={handleBreakdownTask}
            onStartFocus={(task) => setActiveFocusTask(task)}
            busyAction={busyAction}
          />
        )}

        {activeTab === 'matrix' && (
          <MatrixView
            tasks={dayData?.tasks || []}
            onUpdateTask={handleUpdateTask}
            onBreakdownTask={handleBreakdownTask}
            onStartFocus={(task) => setActiveFocusTask(task)}
          />
        )}

        {activeTab === 'habits' && (
          <HabitTracker
            habitData={habitData}
            selectedDate={selectedDate}
            onToggleHabit={handleToggleHabit}
            onAddHabit={handleAddHabit}
            onDeleteHabit={handleDeleteHabit}
          />
        )}

        {activeTab === 'analytics' && <AnalyticsDashboard analytics={analytics} />}

        {activeTab === 'settings' && (
          <SettingsView
            user={user}
            energyBlocks={energyBlocks}
            selectedDate={selectedDate}
            onSettingsUpdated={(payload) => {
              applyAuthPayload(payload);
              loadDayAndHabits(selectedDate);
            }}
            onResetDemo={handleResetDemo}
          />
        )}
      </main>

      {/* Quick Add Natural Language Modal (Ctrl+K) */}
      <QuickAddModal
        isOpen={quickAddOpen}
        onClose={() => setQuickAddOpen(false)}
        onAdd={handleAddTask}
        categories={categories}
        selectedDate={selectedDate}
      />

      {/* Persistent Integrated Pomodoro & Calibration Widget */}
      <PomodoroWidget
        activeTask={activeFocusTask}
        tasks={dayData?.tasks || []}
        onSelectTask={setActiveFocusTask}
        onLogSession={handleLogFocusSession}
      />

      {/* Feedback Toast */}
      {toast && (
        <div className="fixed bottom-5 left-5 z-50 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}
