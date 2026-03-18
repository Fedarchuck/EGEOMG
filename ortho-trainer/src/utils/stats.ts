import type { CardStats } from "../types";

export const createEmptyStats = (): CardStats => ({
  shownCount: 0,
  correctCount: 0,
  wrongCount: 0,
  skipCount: 0,
  streak: 0,
  lastShownAt: null,
  lastCorrectAt: null,
  lastWrongAt: null,
});

export const normalizeStats = (value: unknown): CardStats => {
  if (!value || typeof value !== "object") {
    return createEmptyStats();
  }

  const source = value as Partial<CardStats>;

  return {
    shownCount: Number(source.shownCount ?? 0),
    correctCount: Number(source.correctCount ?? 0),
    wrongCount: Number(source.wrongCount ?? 0),
    skipCount: Number(source.skipCount ?? 0),
    streak: Number(source.streak ?? 0),
    lastShownAt: source.lastShownAt ?? null,
    lastCorrectAt: source.lastCorrectAt ?? null,
    lastWrongAt: source.lastWrongAt ?? null,
  };
};

export const successRate = (stats: CardStats): number => {
  if (stats.shownCount === 0) {
    return 0;
  }

  return stats.correctCount / stats.shownCount;
};
