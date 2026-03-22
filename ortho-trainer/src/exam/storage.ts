import type {
  ExamGeneratorSettings,
  ExamRowPoolItem,
  ExamStats,
  ExamTask,
  ExamTaskHistoryEntry,
  ExamUIState,
  ExamWordItem,
  GeneratedExamTask,
} from "./types";

const KEY_EXAM_TASKS = "exam.tasks";
const KEY_EXAM_ROW_POOL = "exam.rowPool";
const KEY_EXAM_ITEM_POOL = "exam.itemPool";
const KEY_EXAM_GENERATED = "exam.generatedTasks";
const KEY_EXAM_HISTORY = "exam.history";
const KEY_EXAM_STATS = "exam.stats";
const KEY_EXAM_GENERATOR_SETTINGS = "exam.generatorSettings";
const KEY_EXAM_UI_STATE = "exam.uiState";
const KEY_EXAM_GENERATED_SIGNATURES = "exam.generatedSignatures";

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

export const createEmptyExamStats = (): ExamStats => ({
  solvedReadyCount: 0,
  solvedGeneratedCount: 0,
  fullyCorrectCount: 0,
  totalSolved: 0,
  accuracyPercent: 0,
  errorsByTaskType: {},
  errorsByTheme: {},
  errorsByRuleGroup: {},
  recentHistory: [],
});

const increaseCounter = (target: Record<string, number>, key: string): void => {
  target[key] = (target[key] ?? 0) + 1;
};

export const computeExamStats = (history: ExamTaskHistoryEntry[]): ExamStats => {
  const stats = createEmptyExamStats();
  stats.totalSolved = history.length;
  stats.solvedReadyCount = history.filter((entry) => entry.source === "ready").length;
  stats.solvedGeneratedCount = history.filter((entry) => entry.source === "generated").length;
  stats.fullyCorrectCount = history.filter((entry) => entry.isFullyCorrect).length;
  stats.accuracyPercent = stats.totalSolved === 0 ? 0 : Math.round((stats.fullyCorrectCount / stats.totalSolved) * 100);

  history.forEach((entry) => {
    if (entry.missedRows.length === 0 && entry.mistakenRows.length === 0) {
      return;
    }
    increaseCounter(stats.errorsByTaskType, String(entry.taskType));
    if (entry.theme) {
      increaseCounter(stats.errorsByTheme, entry.theme);
    }
    if (entry.ruleGroup) {
      increaseCounter(stats.errorsByRuleGroup, entry.ruleGroup);
    }
  });

  stats.recentHistory = history.slice(0, 12);
  return stats;
};

export const defaultGeneratorSettings: ExamGeneratorSettings = {
  selectedTaskType: 9,
  selectedRuleGroup: "",
  solveMode: "readyOnly",
};

export const defaultExamUIState: ExamUIState = {
  activeTab: "ready",
  readyIndex: 0,
  generatedIndex: 0,
};

export const examStorage = {
  loadTasks: (): ExamTask[] => safeParse<ExamTask[]>(localStorage.getItem(KEY_EXAM_TASKS), []),
  saveTasks: (tasks: ExamTask[]): void => localStorage.setItem(KEY_EXAM_TASKS, JSON.stringify(tasks)),

  loadRowPool: (): ExamRowPoolItem[] =>
    safeParse<ExamRowPoolItem[]>(localStorage.getItem(KEY_EXAM_ROW_POOL), []),
  saveRowPool: (rowPool: ExamRowPoolItem[]): void =>
    localStorage.setItem(KEY_EXAM_ROW_POOL, JSON.stringify(rowPool)),

  loadItemPool: (): ExamWordItem[] =>
    safeParse<ExamWordItem[]>(localStorage.getItem(KEY_EXAM_ITEM_POOL), []),
  saveItemPool: (itemPool: ExamWordItem[]): void =>
    localStorage.setItem(KEY_EXAM_ITEM_POOL, JSON.stringify(itemPool)),

  loadGeneratedTasks: (): GeneratedExamTask[] =>
    safeParse<GeneratedExamTask[]>(localStorage.getItem(KEY_EXAM_GENERATED), []),
  saveGeneratedTasks: (tasks: GeneratedExamTask[]): void =>
    localStorage.setItem(KEY_EXAM_GENERATED, JSON.stringify(tasks)),

  loadHistory: (): ExamTaskHistoryEntry[] =>
    safeParse<ExamTaskHistoryEntry[]>(localStorage.getItem(KEY_EXAM_HISTORY), []),
  saveHistory: (history: ExamTaskHistoryEntry[]): void =>
    localStorage.setItem(KEY_EXAM_HISTORY, JSON.stringify(history)),

  loadStats: (): ExamStats =>
    safeParse<ExamStats>(localStorage.getItem(KEY_EXAM_STATS), createEmptyExamStats()),
  saveStats: (stats: ExamStats): void => localStorage.setItem(KEY_EXAM_STATS, JSON.stringify(stats)),

  loadGeneratorSettings: (): ExamGeneratorSettings =>
    safeParse<ExamGeneratorSettings>(
      localStorage.getItem(KEY_EXAM_GENERATOR_SETTINGS),
      defaultGeneratorSettings,
    ),
  saveGeneratorSettings: (settings: ExamGeneratorSettings): void =>
    localStorage.setItem(KEY_EXAM_GENERATOR_SETTINGS, JSON.stringify(settings)),

  loadUIState: (): ExamUIState =>
    safeParse<ExamUIState>(localStorage.getItem(KEY_EXAM_UI_STATE), defaultExamUIState),
  saveUIState: (state: ExamUIState): void =>
    localStorage.setItem(KEY_EXAM_UI_STATE, JSON.stringify(state)),

  loadGeneratedSignatures: (): string[] =>
    safeParse<string[]>(localStorage.getItem(KEY_EXAM_GENERATED_SIGNATURES), []),
  saveGeneratedSignatures: (signatures: string[]): void =>
    localStorage.setItem(KEY_EXAM_GENERATED_SIGNATURES, JSON.stringify(signatures.slice(-2000))),
};

