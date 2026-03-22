export type ExamTaskType = 9 | 10 | 11 | number;

export type ExamSourceKind = "ready" | "generated";

export type ExamSectionTab = "ready" | "generator" | "import" | "stats";

export type ExamSolveMode = "readyOnly" | "generatedOnly" | "readyThenGenerated";

export interface ExamTaskRow {
  words: string[];
  answers: string[];
  isUniform: boolean;
  rowSignature?: string;
  ruleGroup?: string;
  theme?: string;
}

export interface ExamTask {
  id: string;
  taskType: ExamTaskType;
  prompt: string;
  rows: ExamTaskRow[];
  correctRows: number[];
  ruleGroup?: string;
  theme?: string;
}

export interface GeneratedExamTask extends ExamTask {
  source: "generated";
  taskSignature: string;
  generatedAt: string;
}

export interface ExamRowPoolItem {
  id: string;
  taskType: ExamTaskType;
  sourceTaskId: string;
  sourceRowIndex: number;
  words: string[];
  answers: string[];
  isUniform: boolean;
  ruleGroup?: string;
  theme?: string;
  rowSignature: string;
}

export interface ExamWordItem {
  id: string;
  taskType: ExamTaskType;
  sourceTaskId: string;
  sourceRowIndex: number;
  sourceWordIndex: number;
  masked: string;
  answer: string;
  rowUniform: boolean;
  filledWord?: string;
  rowSignature?: string;
  ruleGroup?: string;
  theme?: string;
}

export interface ExamImportError {
  taskIndex: number;
  rowIndex?: number;
  reason: string;
}

export interface ExamImportResult {
  tasks: ExamTask[];
  rowPool: ExamRowPoolItem[];
  itemPool: ExamWordItem[];
  importedTasks: number;
  extractedRows: number;
  extractedItems: number;
  skippedRecords: number;
  errors: ExamImportError[];
}

export interface ExamRowScore {
  rowIndex: number;
  selected: boolean;
  isCorrect: boolean;
  missed: boolean;
  mistaken: boolean;
  letters: string[];
  uniformByAnswers: boolean;
}

export interface ExamScoreResult {
  selectedRows: number[];
  correctRows: number[];
  missedRows: number[];
  mistakenRows: number[];
  isFullyCorrect: boolean;
  rowScores: ExamRowScore[];
}

export interface ExamTaskHistoryEntry {
  id: string;
  taskId: string;
  source: ExamSourceKind;
  taskType: ExamTaskType;
  prompt: string;
  selectedRows: number[];
  correctRows: number[];
  missedRows: number[];
  mistakenRows: number[];
  isFullyCorrect: boolean;
  answeredAt: string;
  ruleGroup?: string;
  theme?: string;
}

export interface ExamStats {
  solvedReadyCount: number;
  solvedGeneratedCount: number;
  fullyCorrectCount: number;
  totalSolved: number;
  accuracyPercent: number;
  errorsByTaskType: Record<string, number>;
  errorsByTheme: Record<string, number>;
  errorsByRuleGroup: Record<string, number>;
  recentHistory: ExamTaskHistoryEntry[];
}

export interface ExamGeneratorSettings {
  selectedTaskType: ExamTaskType;
  selectedRuleGroup: string;
  solveMode: ExamSolveMode;
}

export interface ExamUIState {
  activeTab: ExamSectionTab;
  readyIndex: number;
  generatedIndex: number;
}
