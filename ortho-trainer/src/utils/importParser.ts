import type { CardItem, ImportError, ImportResult } from "../types";
import { makeCardId, makeCardKey } from "./card";

const parseLine = (
  rawLine: string,
  lineNumber: number,
  taskId: string,
): { card?: CardItem; error?: ImportError } => {
  const parts = rawLine.split(",");
  if (parts.length !== 3) {
    return {
      error: {
        line: lineNumber,
        reason: "Ожидаются ровно 3 поля через запятую",
        raw: rawLine,
      },
    };
  }

  const [original, masked, answer] = parts.map((part) => part.trim());

  if (!original || !masked || !answer) {
    return {
      error: {
        line: lineNumber,
        reason: "Пустое поле (original/masked/answer)",
        raw: rawLine,
      },
    };
  }

  const underscores = masked.match(/_/g)?.length ?? 0;
  if (underscores !== 1) {
    return {
      error: {
        line: lineNumber,
        reason: "В masked должно быть ровно одно '_'",
        raw: rawLine,
      },
    };
  }

  return {
    card: {
      id: makeCardId(original, masked, answer),
      original,
      masked,
      answer,
      taskId,
    },
  };
};

export const parseCardsText = (text: string, taskId = "custom"): ImportResult => {
  const lines = text.replace(/\r/g, "").split("\n");
  const errors: ImportError[] = [];
  const cards: CardItem[] = [];
  const seenKeys = new Set<string>();
  let duplicateCount = 0;

  lines.forEach((line, index) => {
    const raw = line.trim();
    if (!raw) {
      return;
    }

    const parsed = parseLine(raw, index + 1, taskId);
    if (parsed.error) {
      errors.push(parsed.error);
      return;
    }

    if (!parsed.card) {
      return;
    }

    const key = makeCardKey(parsed.card.original, parsed.card.masked, parsed.card.answer);
    if (seenKeys.has(key)) {
      duplicateCount += 1;
      return;
    }

    seenKeys.add(key);
    cards.push(parsed.card);
  });

  return {
    cards,
    importedCount: cards.length,
    skippedCount: errors.length + duplicateCount,
    duplicateCount,
    errors,
  };
};
