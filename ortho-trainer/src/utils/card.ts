import type { CardItem } from "../types";

export const makeCardKey = (original: string, masked: string, answer: string): string =>
  `${original.trim()}|${masked.trim()}|${answer.trim()}`.toLowerCase();

export const makeCardId = (original: string, masked: string, answer: string): string =>
  `card_${hashString(makeCardKey(original, masked, answer)).toString(36)}`;

export const hashString = (input: string): number => {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash +=
      (hash << 1) + (hash << 4) + (hash << 7) + (hash << 8) + (hash << 24);
  }
  return hash >>> 0;
};

export const dedupeCards = (cards: CardItem[]): CardItem[] => {
  const seen = new Set<string>();
  const unique: CardItem[] = [];
  cards.forEach((card) => {
    const key = makeCardKey(card.original, card.masked, card.answer);
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(card);
    }
  });
  return unique;
};
