import type { AppSettings, CardItem, CardStats, DailySession, DayHistoryItem } from "../types";

const KEY_CARDS = "ortho.cards";
const KEY_STATS = "ortho.stats";
const KEY_SESSIONS = "ortho.dailySessions";
const KEY_SETTINGS = "ortho.settings";
const KEY_HISTORY = "ortho.history";

const safeParse = <T>(raw: string | null, fallback: T): T => {
  if (!raw) {
    return fallback;
  }
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
};

export const storage = {
  loadCards: (): CardItem[] => safeParse<CardItem[]>(localStorage.getItem(KEY_CARDS), []),
  saveCards: (cards: CardItem[]): void => localStorage.setItem(KEY_CARDS, JSON.stringify(cards)),

  loadStats: (): Record<string, CardStats> =>
    safeParse<Record<string, CardStats>>(localStorage.getItem(KEY_STATS), {}),
  saveStats: (stats: Record<string, CardStats>): void =>
    localStorage.setItem(KEY_STATS, JSON.stringify(stats)),

  loadSessions: (): Record<string, DailySession> =>
    safeParse<Record<string, DailySession>>(localStorage.getItem(KEY_SESSIONS), {}),
  saveSessions: (sessions: Record<string, DailySession>): void =>
    localStorage.setItem(KEY_SESSIONS, JSON.stringify(sessions)),

  loadSettings: (): AppSettings | null =>
    safeParse<AppSettings | null>(localStorage.getItem(KEY_SETTINGS), null),
  saveSettings: (settings: AppSettings): void =>
    localStorage.setItem(KEY_SETTINGS, JSON.stringify(settings)),

  loadHistory: (): DayHistoryItem[] =>
    safeParse<DayHistoryItem[]>(localStorage.getItem(KEY_HISTORY), []),
  saveHistory: (history: DayHistoryItem[]): void =>
    localStorage.setItem(KEY_HISTORY, JSON.stringify(history)),

  clearAll: (): void => {
    localStorage.removeItem(KEY_CARDS);
    localStorage.removeItem(KEY_STATS);
    localStorage.removeItem(KEY_SESSIONS);
    localStorage.removeItem(KEY_SETTINGS);
    localStorage.removeItem(KEY_HISTORY);
  },
};
