import type { CardItem, CardStats, DailySession } from "../types";
import { hashString } from "./card";
import { daysBetweenIso } from "./date";
import { createEmptyStats, successRate } from "./stats";

const deterministicJitter = (seed: string): number => {
  const hash = hashString(seed);
  return (hash % 1000) / 1000;
};

const cardPriorityScore = (
  card: CardItem,
  statsMap: Record<string, CardStats>,
  dateKey: string,
): number => {
  const stats = statsMap[card.id] ?? createEmptyStats();
  const rate = successRate(stats);

  const neverShownBoost = stats.shownCount === 0 ? 20 : 0;
  const wrongBoost = stats.wrongCount * 8;
  const daysFromLastShown = daysBetweenIso(stats.lastShownAt);
  const staleBoost = Number.isFinite(daysFromLastShown)
    ? Math.min(daysFromLastShown, 18)
    : 14;

  const daysFromLastWrong = daysBetweenIso(stats.lastWrongAt);
  const recentWrongBoost = Number.isFinite(daysFromLastWrong)
    ? Math.max(0, 36 - daysFromLastWrong * 4)
    : 0;

  const lowSuccessBoost = (1 - rate) * 28;
  const streakPenalty = Math.min(stats.streak, 16) * 2.2;
  const recentShownPenalty = Number.isFinite(daysFromLastShown)
    ? Math.max(0, 12 - daysFromLastShown * 2)
    : 0;
  const masteryPenalty =
    stats.shownCount >= 4 && rate >= 0.9
      ? 18 + Math.min(14, stats.streak * 2.4) + (daysFromLastShown <= 7 ? 8 : 0)
      : 0;
  const dailyJitter = deterministicJitter(`${dateKey}_${card.id}`);

  return (
    neverShownBoost +
    wrongBoost +
    staleBoost +
    recentWrongBoost +
    lowSuccessBoost +
    dailyJitter -
    streakPenalty -
    recentShownPenalty -
    masteryPenalty
  );
};

export const buildDailySet = (
  cards: CardItem[],
  statsMap: Record<string, CardStats>,
  dateKey: string,
  targetCount: number,
  seed?: string,
): string[] => {
  if (cards.length === 0) {
    return [];
  }

  const ids = cards.map((card) => card.id);
  const cardsById = cards.reduce<Record<string, CardItem>>((acc, card) => {
    acc[card.id] = card;
    return acc;
  }, {});
  const desired = Math.min(targetCount, cards.length);
  const randomSeed = seed ?? `${dateKey}_${Date.now()}_${Math.random()}`;

  return weightedSample(
    ids,
    desired,
    (id) => {
      const card = cardsById[id];
      if (!card) {
        return 1;
      }
      return cardPriorityScore(card, statsMap, `${dateKey}_${randomSeed}`) + 1;
    },
    randomSeed,
  );
};

export const createDailySession = (
  dateKey: string,
  cardIds: string[],
  targetCount: number,
): DailySession => ({
  dateKey,
  cardIds,
  currentIndex: 0,
  completedIds: [],
  answers: [],
  correctCount: 0,
  wrongCount: 0,
  skippedCount: 0,
  finished: cardIds.length === 0,
  targetCount,
  continuationCount: 0,
});

export const isSessionUsable = (
  session: DailySession | undefined,
  cards: CardItem[],
  dateKey: string,
): session is DailySession => {
  if (!session || session.dateKey !== dateKey) {
    return false;
  }

  const cardIds = new Set(cards.map((card) => card.id));
  return session.cardIds.every((id) => cardIds.has(id));
};

const weightedSample = (
  ids: string[],
  count: number,
  getWeight: (id: string) => number,
  seed: string,
): string[] => {
  const pool = [...ids];
  const result: string[] = [];
  let step = 0;

  while (pool.length > 0 && result.length < count) {
    const weights = pool.map((id) => Math.max(0.01, getWeight(id)));
    const sum = weights.reduce((acc, value) => acc + value, 0);
    const draw = deterministicJitter(`${seed}_${step}`) * sum;
    let cursor = 0;
    let selectedIndex = 0;
    for (let i = 0; i < pool.length; i += 1) {
      cursor += weights[i];
      if (draw <= cursor) {
        selectedIndex = i;
        break;
      }
    }
    const [selected] = pool.splice(selectedIndex, 1);
    result.push(selected);
    step += 1;
  }

  return result;
};

export const buildContinuationSet = (
  cards: CardItem[],
  statsMap: Record<string, CardStats>,
  dateKey: string,
  sessionSeed: string,
  batchSize: number,
  completedIds: string[],
  continuationCount: number,
  randomSeed?: string,
): string[] => {
  if (cards.length === 0) {
    return [];
  }

  const completedSet = new Set(completedIds);
  const cardsById = cards.reduce<Record<string, CardItem>>((acc, card) => {
    acc[card.id] = card;
    return acc;
  }, {});
  const unseen = cards.filter((card) => !completedSet.has(card.id));
  const seen = cards.filter((card) => completedSet.has(card.id));
  const desired = Math.min(batchSize, cards.length);

  const recentTail = completedIds.slice(-Math.max(12, Math.floor(batchSize / 2)));
  const recentPenaltyMap = new Map<string, number>();
  recentTail.forEach((id, index) => {
    recentPenaltyMap.set(id, recentTail.length - index);
  });

  const seed =
    randomSeed ?? `${dateKey}_${sessionSeed}_${continuationCount}_${Date.now()}_${Math.random()}`;

  const unseenIds = weightedSample(
    unseen.map((card) => card.id),
    desired,
    (id) => {
      const card = cardsById[id];
      if (!card) {
        return 1;
      }
      return cardPriorityScore(card, statsMap, `${dateKey}_new`) + 35;
    },
    `${seed}_unseen`,
  );

  if (unseenIds.length >= desired) {
    return unseenIds;
  }

  const needMore = desired - unseenIds.length;
  const seenIds = weightedSample(
    seen.map((card) => card.id),
    needMore,
    (id) => {
      const card = cardsById[id];
      if (!card) {
        return 0.5;
      }
      const base = Math.max(0.15, cardPriorityScore(card, statsMap, `${dateKey}_old`) * 0.35);
      const penalty = recentPenaltyMap.get(id) ?? 0;
      return Math.max(0.05, base - penalty * 1.4);
    },
    `${seed}_seen`,
  );

  return [...unseenIds, ...seenIds];
};
