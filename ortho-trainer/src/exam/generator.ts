import type { ExamGeneratorSettings, ExamRowPoolItem, ExamTaskRow, ExamWordItem, GeneratedExamTask } from "./types";

interface GeneratorContext {
  itemPool: ExamWordItem[];
  rowPool: ExamRowPoolItem[];
  generatedSignatures: string[];
  taskType: number;
  ruleGroup?: string;
}

const randomInt = (max: number): number => Math.floor(Math.random() * max);

const pickOne = <T>(items: T[]): T | null => {
  if (items.length === 0) {
    return null;
  }
  return items[randomInt(items.length)] ?? null;
};

const normalizeAnswer = (value: string): string => value.trim().toLowerCase();

const uniqueBy = <T>(items: T[], keyGetter: (item: T) => string): T[] => {
  const seen = new Set<string>();
  const next: T[] = [];
  items.forEach((item) => {
    const key = keyGetter(item);
    if (seen.has(key)) {
      return;
    }
    seen.add(key);
    next.push(item);
  });
  return next;
};

const shuffle = <T>(items: T[]): T[] => {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swapIndex = randomInt(index + 1);
    [copy[index], copy[swapIndex]] = [copy[swapIndex] as T, copy[index] as T];
  }
  return copy;
};

export const computeRowUniform = (answers: string[]): boolean => {
  const normalized = answers.map(normalizeAnswer).filter(Boolean);
  if (normalized.length === 0) {
    return false;
  }
  return new Set(normalized).size === 1;
};

export const computeCorrectRows = (rows: ExamTaskRow[]): number[] =>
  rows.reduce<number[]>((acc, row, index) => {
    if (computeRowUniform(row.answers)) {
      acc.push(index);
    }
    return acc;
  }, []);

export const buildRowSignature = (wordIds: string[]): string => [...wordIds].sort().join("::");

export const buildTaskSignature = (rowSignatures: string[]): string => [...rowSignatures].sort().join("##");

const rowFromItems = (items: ExamWordItem[]): { row: ExamTaskRow; wordIds: string[]; rowSignature: string } => {
  const words = items.map((item) => item.masked);
  const answers = items.map((item) => item.answer);
  const wordIds = items.map((item) => item.id);
  const rowSignature = buildRowSignature(wordIds);
  return {
    row: {
      words,
      answers,
      isUniform: computeRowUniform(answers),
      rowSignature,
    },
    wordIds,
    rowSignature,
  };
};

const filterByContext = (ctx: GeneratorContext): ExamWordItem[] =>
  uniqueBy(
    ctx.itemPool.filter((item) => {
      if (Number(item.taskType) !== Number(ctx.taskType)) {
        return false;
      }
      if (ctx.ruleGroup && item.ruleGroup && item.ruleGroup !== ctx.ruleGroup) {
        return false;
      }
      return true;
    }),
    (item) => item.id,
  );

export const generateUniformRow = (
  candidates: ExamWordItem[],
  usedWordIds: Set<string>,
): { row: ExamTaskRow; wordIds: string[]; rowSignature: string } | null => {
  const available = candidates.filter((item) => !usedWordIds.has(item.id));
  if (available.length < 3) {
    return null;
  }

  const byAnswer = available.reduce<Record<string, ExamWordItem[]>>((acc, item) => {
    const key = normalizeAnswer(item.answer);
    if (!key) {
      return acc;
    }
    if (!acc[key]) {
      acc[key] = [];
    }
    acc[key].push(item);
    return acc;
  }, {});

  const validAnswers = Object.keys(byAnswer).filter((key) => (byAnswer[key] ?? []).length >= 3);
  const pickedAnswer = pickOne(validAnswers);
  if (!pickedAnswer) {
    return null;
  }

  const group = shuffle(byAnswer[pickedAnswer] ?? []).slice(0, 3);
  if (group.length < 3) {
    return null;
  }
  return rowFromItems(group);
};

export const generateMixedRow = (
  candidates: ExamWordItem[],
  usedWordIds: Set<string>,
): { row: ExamTaskRow; wordIds: string[]; rowSignature: string } | null => {
  const available = candidates.filter((item) => !usedWordIds.has(item.id));
  if (available.length < 3) {
    return null;
  }

  const byAnswer = available.reduce<Record<string, ExamWordItem[]>>((acc, item) => {
    const key = normalizeAnswer(item.answer);
    if (!key) {
      return acc;
    }
    if (!acc[key]) {
      acc[key] = [];
    }
    acc[key].push(item);
    return acc;
  }, {});

  const answers = Object.keys(byAnswer);
  if (answers.length < 2) {
    return null;
  }

  const primary = pickOne(answers.filter((key) => (byAnswer[key] ?? []).length >= 2));
  const secondary = pickOne(answers.filter((key) => key !== primary && (byAnswer[key] ?? []).length >= 1));
  if (!primary || !secondary) {
    return null;
  }

  const two = shuffle(byAnswer[primary] ?? []).slice(0, 2);
  const one = shuffle(byAnswer[secondary] ?? []).slice(0, 1);
  const selected = shuffle([...two, ...one]);
  if (selected.length < 3) {
    return null;
  }
  const built = rowFromItems(selected);
  if (built.row.isUniform) {
    return null;
  }
  return built;
};

const dedupeGenerated = (generatedSignatures: string[]): Set<string> =>
  new Set(generatedSignatures.filter(Boolean).slice(-1000));

export const generateExamTask = (
  context: GeneratorContext,
  settings: ExamGeneratorSettings,
): GeneratedExamTask | null => {
  const filteredWords = filterByContext(context);
  if (filteredWords.length < 15) {
    return null;
  }

  const usedWordIds = new Set<string>();
  const generatedRows: ExamTaskRow[] = [];
  const rowSignatures: string[] = [];
  const usedRowSignatures = new Set<string>();
  const generatedTaskSignatures = dedupeGenerated(context.generatedSignatures);

  const targetUniformRows = 2;
  let attempts = 0;
  while (generatedRows.length < 5 && attempts < 120) {
    attempts += 1;
    const shouldBuildUniform = generatedRows.filter((row) => row.isUniform).length < targetUniformRows;
    const built = shouldBuildUniform
      ? generateUniformRow(filteredWords, usedWordIds)
      : generateMixedRow(filteredWords, usedWordIds);
    if (!built) {
      continue;
    }
    if (usedRowSignatures.has(built.rowSignature)) {
      continue;
    }

    built.wordIds.forEach((id) => usedWordIds.add(id));
    usedRowSignatures.add(built.rowSignature);
    generatedRows.push(built.row);
    rowSignatures.push(built.rowSignature);
  }

  if (generatedRows.length < 5) {
    return null;
  }

  const taskSignature = buildTaskSignature(rowSignatures);
  if (generatedTaskSignatures.has(taskSignature)) {
    return null;
  }

  const taskType = Number(settings.selectedTaskType);
  return {
    id: `gen_${taskType}_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
    source: "generated",
    taskType,
    prompt:
      "Укажите варианты ответов, в которых во всех словах одного ряда пропущена одна и та же буква.",
    rows: generatedRows,
    correctRows: computeCorrectRows(generatedRows),
    taskSignature,
    generatedAt: new Date().toISOString(),
    ruleGroup: settings.selectedRuleGroup || undefined,
  };
};

