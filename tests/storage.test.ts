import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SETTINGS, loadSettings } from '../src/utils/storage';

const values = new Map<string, string>();

Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  },
});

beforeEach(() => values.clear());

test('uses defaults when saved settings contain invalid JSON', () => {
  values.set('focusflow_settings', '{invalid');
  assert.deepEqual(loadSettings(), DEFAULT_SETTINGS);
});

test('clamps numeric settings to the ranges exposed by the settings UI', () => {
  values.set('focusflow_settings', JSON.stringify({
    focusDuration: 999,
    shortBreakDuration: 0,
    longBreakDuration: -20,
    dailyGoalPomodoros: 100,
    longBreakInterval: 0,
  }));

  assert.deepEqual(loadSettings(), {
    ...DEFAULT_SETTINGS,
    focusDuration: 90,
    shortBreakDuration: 1,
    longBreakDuration: 1,
    dailyGoalPomodoros: 24,
    longBreakInterval: 1,
  });
});

test('ignores invalid types and preserves valid boolean preferences', () => {
  values.set('focusflow_settings', JSON.stringify({
    focusDuration: '25',
    shortBreakDuration: NaN,
    soundEnabled: false,
    autoStartBreaks: 'yes',
    autoStartFocus: true,
  }));

  assert.deepEqual(loadSettings(), {
    ...DEFAULT_SETTINGS,
    soundEnabled: false,
    autoStartFocus: true,
  });
});
