import { Task, DailyLog, UserSettings } from '../types';

const TASKS_KEY = 'focusflow_tasks';
const DAILY_LOGS_KEY = 'focusflow_daily_logs';
const SETTINGS_KEY = 'focusflow_settings';
const ACTIVE_TASK_KEY = 'focusflow_active_task_id';

export const DEFAULT_SETTINGS: UserSettings = {
  focusDuration: 25,
  shortBreakDuration: 5,
  longBreakDuration: 15,
  longBreakInterval: 4,
  dailyGoalPomodoros: 8,
  soundEnabled: true,
  autoStartBreaks: false,
  autoStartFocus: false,
};

export function getTodayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatFriendlyDate(dateStr: string): string {
  const [year, month, day] = dateStr.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  const today = new Date();
  
  if (
    date.getDate() === today.getDate() &&
    date.getMonth() === today.getMonth() &&
    date.getFullYear() === today.getFullYear()
  ) {
    return 'Today, ' + date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }

  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (
    date.getDate() === yesterday.getDate() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getFullYear() === yesterday.getFullYear()
  ) {
    return 'Yesterday, ' + date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }

  return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

export function formatMinutes(totalMinutes: number): string {
  if (totalMinutes < 60) {
    return `${totalMinutes}m`;
  }
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
}

const INITIAL_TASKS: Task[] = [];

export function loadTasks(): Task[] {
  try {
    const raw = localStorage.getItem(TASKS_KEY);
    if (!raw) {
      saveTasks(INITIAL_TASKS);
      return INITIAL_TASKS;
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return INITIAL_TASKS;

    return parsed.filter((task): task is Task =>
      Boolean(task) &&
      typeof task === 'object' &&
      typeof task.id === 'string' &&
      typeof task.title === 'string' &&
      typeof task.completed === 'boolean' &&
      ['low', 'medium', 'high'].includes((task as Task).priority) &&
      Number.isFinite((task as Task).estimatedPomodoros) &&
      Number.isFinite((task as Task).completedPomodoros)
    );
  } catch (err) {
    console.error('Failed to load tasks from localStorage', err);
    return INITIAL_TASKS;
  }
}

export function saveTasks(tasks: Task[]): void {
  try {
    localStorage.setItem(TASKS_KEY, JSON.stringify(tasks));
  } catch (err) {
    console.error('Failed to save tasks to localStorage', err);
  }
}

export function loadDailyLogs(): Record<string, DailyLog> {
  try {
    const raw = localStorage.getItem(DAILY_LOGS_KEY);
    const today = getTodayDateString();
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    let logs: Record<string, DailyLog> =
      parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? parsed as Record<string, DailyLog>
        : {};

    const todayLog = logs[today];
    const validTodayLog =
      todayLog &&
      typeof todayLog === 'object' &&
      Number.isFinite(todayLog.completedPomodoros) &&
      Number.isFinite(todayLog.focusMinutes) &&
      Array.isArray(todayLog.completedTaskIds);

    // Ensure today's log exists and contains valid values
    if (!validTodayLog) {
      logs[today] = {
        date: today,
        completedPomodoros: 0,
        focusMinutes: 0,
        completedTaskIds: [],
      };
      saveDailyLogs(logs);
    }
    return logs;
  } catch (err) {
    console.error('Failed to load daily logs from localStorage', err);
    return {};
  }
}

export function saveDailyLogs(logs: Record<string, DailyLog>): void {
  try {
    localStorage.setItem(DAILY_LOGS_KEY, JSON.stringify(logs));
  } catch (err) {
    console.error('Failed to save daily logs to localStorage', err);
  }
}

export function recordCompletedPomodoro(durationMinutes: number, activeTaskId?: string | null): {
  logs: Record<string, DailyLog>;
  todayLog: DailyLog;
} {
  const logs = loadDailyLogs();
  const today = getTodayDateString();

  if (!logs[today]) {
    logs[today] = {
      date: today,
      completedPomodoros: 0,
      focusMinutes: 0,
      completedTaskIds: [],
    };
  }

  logs[today].completedPomodoros += 1;
  logs[today].focusMinutes += durationMinutes;

  saveDailyLogs(logs);
  return { logs, todayLog: logs[today] };
}

export function recordCompletedTaskInDailyLog(taskId: string): void {
  const logs = loadDailyLogs();
  const today = getTodayDateString();

  if (!logs[today]) {
    logs[today] = {
      date: today,
      completedPomodoros: 0,
      focusMinutes: 0,
      completedTaskIds: [],
    };
  }

  if (!logs[today].completedTaskIds.includes(taskId)) {
    logs[today].completedTaskIds.push(taskId);
    saveDailyLogs(logs);
  }
}

export function recordUncompletedTaskInDailyLog(taskId: string): void {
  const logs = loadDailyLogs();
  const today = getTodayDateString();

  if (logs[today]) {
    logs[today].completedTaskIds = logs[today].completedTaskIds.filter((id) => id !== taskId);
    saveDailyLogs(logs);
  }
}

export function loadSettings(): UserSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;

    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return DEFAULT_SETTINGS;
    }

    const saved = parsed as Partial<UserSettings>;
    const boundedInteger = (value: unknown, fallback: number, min: number, max: number) => {
      if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
      return Math.min(max, Math.max(min, Math.floor(value)));
    };
    const booleanOrDefault = (value: unknown, fallback: boolean) =>
      typeof value === 'boolean' ? value : fallback;

    return {
      focusDuration: boundedInteger(saved.focusDuration, DEFAULT_SETTINGS.focusDuration, 1, 90),
      shortBreakDuration: boundedInteger(saved.shortBreakDuration, DEFAULT_SETTINGS.shortBreakDuration, 1, 30),
      longBreakDuration: boundedInteger(saved.longBreakDuration, DEFAULT_SETTINGS.longBreakDuration, 1, 60),
      longBreakInterval: boundedInteger(saved.longBreakInterval, DEFAULT_SETTINGS.longBreakInterval, 1, 12),
      dailyGoalPomodoros: boundedInteger(saved.dailyGoalPomodoros, DEFAULT_SETTINGS.dailyGoalPomodoros, 1, 24),
      soundEnabled: booleanOrDefault(saved.soundEnabled, DEFAULT_SETTINGS.soundEnabled),
      autoStartBreaks: booleanOrDefault(saved.autoStartBreaks, DEFAULT_SETTINGS.autoStartBreaks),
      autoStartFocus: booleanOrDefault(saved.autoStartFocus, DEFAULT_SETTINGS.autoStartFocus),
    };
  } catch (err) {
    console.error('Failed to load settings from localStorage', err);
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: UserSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch (err) {
    console.error('Failed to save settings to localStorage', err);
  }
}

export function loadActiveTaskId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_TASK_KEY);
  } catch {
    return null;
  }
}

export function saveActiveTaskId(id: string | null): void {
  try {
    if (id) {
      localStorage.setItem(ACTIVE_TASK_KEY, id);
    } else {
      localStorage.removeItem(ACTIVE_TASK_KEY);
    }
  } catch {
    // ignore
  }
}
