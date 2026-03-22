export type TabKey = "today" | "all" | "errors" | "import" | "exam";

export interface CardItem {
  id: string;
  original: string;
  masked: string;
  answer: string;
  taskId: string;
}

export interface CardStats {
  shownCount: number;
  correctCount: number;
  wrongCount: number;
  skipCount: number;
  streak: number;
  lastShownAt: string | null;
  lastCorrectAt: string | null;
  lastWrongAt: string | null;
}

export type AnswerOutcome = "correct" | "wrong" | "skipped";
export type SessionMode = "daily" | "error-review";

export interface DailyAnswer {
  cardId: string;
  userInput: string;
  expected: string;
  outcome: AnswerOutcome;
  answeredAt: string;
  mode: SessionMode;
}

export interface DailySession {
  dateKey: string;
  cardIds: string[];
  currentIndex: number;
  completedIds: string[];
  answers: DailyAnswer[];
  correctCount: number;
  wrongCount: number;
  skippedCount: number;
  finished: boolean;
  targetCount: number;
  continuationCount: number;
}

export interface DayHistoryItem {
  dateKey: string;
  sessionKey: string;
  taskId: string;
  total: number;
  correct: number;
  wrong: number;
  skipped: number;
  accuracy: number;
}

export interface AppSettings {
  dailyTargetCount: number;
  theme: "light" | "dark";
}

export interface ImportError {
  line: number;
  reason: string;
  raw: string;
}

export interface ImportResult {
  cards: CardItem[];
  importedCount: number;
  skippedCount: number;
  duplicateCount: number;
  errors: ImportError[];
}

export interface ReviewFeedback {
  card: CardItem;
  expected: string;
  userInput: string;
  outcome: AnswerOutcome;
}

export interface BuiltinDeck {
  id: string;
  name: string;
  text: string;
  taskId: string;
}
