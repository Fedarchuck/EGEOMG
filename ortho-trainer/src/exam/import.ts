import { buildRowSignature, computeCorrectRows, computeRowUniform } from "./generator";
import type { ExamImportError, ExamImportResult, ExamRowPoolItem, ExamTask, ExamTaskRow, ExamWordItem } from "./types";

interface RawExamRow {
  words?: unknown;
  answers?: unknown;
  isUniform?: unknown;
  ruleGroup?: unknown;
  theme?: unknown;
}

interface RawExamTask {
  id?: unknown;
  taskType?: unknown;
  prompt?: unknown;
  rows?: unknown;
  correctRows?: unknown;
  ruleGroup?: unknown;
  theme?: unknown;
}

interface RawExamPayload {
  tasks?: unknown;
}

const DEFAULT_PROMPT =
  "Укажите варианты ответов, в которых во всех словах одного ряда пропущена одна и та же буква.";

const normalizeString = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

const normalizeStringArray = (value: unknown): string[] => {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .map((item) => normalizeString(item))
    .filter((item) => item.length > 0)
    .slice(0, 3);
};

const normalizeCorrectRows = (value: unknown, rowCount: number): number[] => {
  if (!Array.isArray(value)) {
    return [];
  }
  const numeric = value
    .map((item) => (typeof item === "number" ? item : Number(item)))
    .filter((item) => Number.isInteger(item));

  if (numeric.length === 0) {
    return [];
  }

  const maybeOneBased = numeric.every((item) => item >= 1 && item <= rowCount);
  const normalized = maybeOneBased ? numeric.map((item) => item - 1) : numeric;
  return Array.from(new Set(normalized.filter((item) => item >= 0 && item < rowCount))).sort((a, b) => a - b);
};

const parseRow = (rawRow: RawExamRow): ExamTaskRow | null => {
  const words = normalizeStringArray(rawRow.words);
  const answers = normalizeStringArray(rawRow.answers);
  if (words.length !== 3 || answers.length !== 3) {
    return null;
  }
  const uniformByAnswers = computeRowUniform(answers);
  const explicitUniform = typeof rawRow.isUniform === "boolean" ? rawRow.isUniform : uniformByAnswers;
  return {
    words,
    answers,
    isUniform: explicitUniform && uniformByAnswers,
    ruleGroup: normalizeString(rawRow.ruleGroup) || undefined,
    theme: normalizeString(rawRow.theme) || undefined,
  };
};

export const validateExamTasksJson = (value: unknown): { isValid: boolean; errors: ExamImportError[] } => {
  const errors: ExamImportError[] = [];
  if (!value || typeof value !== "object") {
    return {
      isValid: false,
      errors: [{ taskIndex: -1, reason: "Корневой JSON должен быть объектом." }],
    };
  }

  const payload = value as RawExamPayload;
  if (!Array.isArray(payload.tasks)) {
    return {
      isValid: false,
      errors: [{ taskIndex: -1, reason: "Ожидается поле tasks: массив заданий." }],
    };
  }

  payload.tasks.forEach((task, taskIndex) => {
    if (!task || typeof task !== "object") {
      errors.push({ taskIndex, reason: "Задание должно быть объектом." });
      return;
    }
    const rawTask = task as RawExamTask;
    if (typeof rawTask.taskType !== "number") {
      errors.push({ taskIndex, reason: "taskType должен быть числом." });
    }
    if (!Array.isArray(rawTask.rows)) {
      errors.push({ taskIndex, reason: "rows должен быть массивом." });
      return;
    }
    rawTask.rows.forEach((row, rowIndex) => {
      const parsed = parseRow((row ?? {}) as RawExamRow);
      if (!parsed) {
        errors.push({
          taskIndex,
          rowIndex,
          reason: "Каждая строка должна содержать 3 words и 3 answers.",
        });
      }
    });
  });

  return {
    isValid: errors.length === 0,
    errors,
  };
};

export const normalizeExamTasks = (value: unknown): { tasks: ExamTask[]; errors: ExamImportError[]; skippedRecords: number } => {
  const errors: ExamImportError[] = [];
  let skippedRecords = 0;

  if (!value || typeof value !== "object" || !Array.isArray((value as RawExamPayload).tasks)) {
    return {
      tasks: [],
      errors: [{ taskIndex: -1, reason: "Неверный JSON: ожидается объект с массивом tasks." }],
      skippedRecords: 1,
    };
  }

  const rawTasks = ((value as RawExamPayload).tasks ?? []) as unknown[];
  const tasks = rawTasks.reduce<ExamTask[]>((acc, task, taskIndex) => {
    if (!task || typeof task !== "object") {
      skippedRecords += 1;
      errors.push({ taskIndex, reason: "Некорректный формат задания." });
      return acc;
    }

    const rawTask = task as RawExamTask;
    const taskType = typeof rawTask.taskType === "number" ? rawTask.taskType : Number(rawTask.taskType);
    if (!Number.isFinite(taskType)) {
      skippedRecords += 1;
      errors.push({ taskIndex, reason: "Некорректный taskType." });
      return acc;
    }

    if (!Array.isArray(rawTask.rows)) {
      skippedRecords += 1;
      errors.push({ taskIndex, reason: "rows должен быть массивом." });
      return acc;
    }

    const rows = rawTask.rows.reduce<ExamTaskRow[]>((rowAcc, rawRow, rowIndex) => {
      const parsed = parseRow((rawRow ?? {}) as RawExamRow);
      if (!parsed) {
        skippedRecords += 1;
        errors.push({ taskIndex, rowIndex, reason: "Строка пропущена: нужно 3 words и 3 answers." });
        return rowAcc;
      }
      rowAcc.push(parsed);
      return rowAcc;
    }, []);

    if (rows.length < 5) {
      skippedRecords += 1;
      errors.push({ taskIndex, reason: "Задание пропущено: требуется минимум 5 корректных строк." });
      return acc;
    }

    const taskId = normalizeString(rawTask.id) || `exam_task_${taskType}_${taskIndex + 1}`;
    const prompt = normalizeString(rawTask.prompt) || DEFAULT_PROMPT;
    const correctRowsFromPayload = normalizeCorrectRows(rawTask.correctRows, rows.length);
    const computedCorrectRows = computeCorrectRows(rows);
    const correctRows = correctRowsFromPayload.length > 0 ? correctRowsFromPayload : computedCorrectRows;

    const normalizedRows = rows.map((row) => {
      const rowSignature = buildRowSignature(
        row.words.map((word, wordIndex) => `${taskId}::${wordIndex}::${word}::${row.answers[wordIndex] ?? ""}`),
      );
      return {
        ...row,
        isUniform: computeRowUniform(row.answers),
        rowSignature,
      };
    });

    acc.push({
      id: taskId,
      taskType,
      prompt,
      rows: normalizedRows.slice(0, 5),
      correctRows: correctRows.filter((index) => index < 5),
      ruleGroup: normalizeString(rawTask.ruleGroup) || undefined,
      theme: normalizeString(rawTask.theme) || undefined,
    });
    return acc;
  }, []);

  return {
    tasks,
    errors,
    skippedRecords,
  };
};

export const extractItemsFromTasks = (tasks: ExamTask[]): { rowPool: ExamRowPoolItem[]; itemPool: ExamWordItem[] } => {
  const rowPool: ExamRowPoolItem[] = [];
  const itemPool: ExamWordItem[] = [];

  tasks.forEach((task) => {
    task.rows.forEach((row, rowIndex) => {
      const sourceRowIndex = rowIndex + 1;
      const rowWordIds = row.words.map(
        (_, wordIndex) => `${task.id}_row_${sourceRowIndex}_word_${wordIndex + 1}`,
      );
      const rowSignature = row.rowSignature ?? buildRowSignature(rowWordIds);

      rowPool.push({
        id: `${task.id}_row_${sourceRowIndex}`,
        taskType: task.taskType,
        sourceTaskId: task.id,
        sourceRowIndex,
        words: row.words,
        answers: row.answers,
        isUniform: computeRowUniform(row.answers),
        ruleGroup: row.ruleGroup ?? task.ruleGroup,
        theme: row.theme ?? task.theme,
        rowSignature,
      });

      row.words.forEach((word, wordIndex) => {
        const answer = row.answers[wordIndex] ?? "";
        itemPool.push({
          id: `${task.id}_row_${sourceRowIndex}_word_${wordIndex + 1}`,
          taskType: task.taskType,
          sourceTaskId: task.id,
          sourceRowIndex,
          sourceWordIndex: wordIndex + 1,
          masked: word,
          answer,
          rowUniform: computeRowUniform(row.answers),
          filledWord: word.includes("..") ? word.replace("..", answer) : undefined,
          rowSignature,
          ruleGroup: row.ruleGroup ?? task.ruleGroup,
          theme: row.theme ?? task.theme,
        });
      });
    });
  });

  return { rowPool, itemPool };
};

export const importExamTasksFromJson = (rawText: string): ExamImportResult => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      tasks: [],
      rowPool: [],
      itemPool: [],
      importedTasks: 0,
      extractedRows: 0,
      extractedItems: 0,
      skippedRecords: 1,
      errors: [{ taskIndex: -1, reason: "JSON не удалось разобрать." }],
    };
  }

  const normalized = normalizeExamTasks(parsed);
  const pools = extractItemsFromTasks(normalized.tasks);
  return {
    tasks: normalized.tasks,
    rowPool: pools.rowPool,
    itemPool: pools.itemPool,
    importedTasks: normalized.tasks.length,
    extractedRows: pools.rowPool.length,
    extractedItems: pools.itemPool.length,
    skippedRecords: normalized.skippedRecords,
    errors: normalized.errors,
  };
};

