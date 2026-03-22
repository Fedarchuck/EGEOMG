import { useEffect, useMemo, useState } from "react";
import "./App.css";
import { AllWordsView } from "./components/AllWordsView";
import { ErrorsView } from "./components/ErrorsView";
import { ExamSection } from "./components/ExamSection";
import { ImportView, mergeImportedCards } from "./components/ImportView";
import { Tabs } from "./components/Tabs";
import { TodayView } from "./components/TodayView";
import type {
  AppSettings,
  BuiltinDeck,
  CardItem,
  CardStats,
  DailySession,
  DayHistoryItem,
  ImportResult,
  ReviewFeedback,
  TabKey,
} from "./types";
import { parseCardsText } from "./utils/importParser";
import {
  buildContinuationSet,
  buildDailySet,
  createDailySession,
  isSessionUsable,
} from "./utils/session";
import { hashString } from "./utils/card";
import { createEmptyStats, normalizeStats } from "./utils/stats";
import { getDateKey } from "./utils/date";
import { storage } from "./utils/storage";
import { BUILTIN_DECKS } from "./utils/builtinDecks";

const defaultSettings: AppSettings = {
  dailyTargetCount: 20,
  theme: "light",
};

const ensureStatsForCards = (
  cards: CardItem[],
  rawStats: Record<string, CardStats>,
): Record<string, CardStats> => {
  const next: Record<string, CardStats> = {};
  cards.forEach((card) => {
    next[card.id] = normalizeStats(rawStats[card.id]);
  });
  return next;
};

const normalizeCards = (rawCards: CardItem[]): CardItem[] =>
  rawCards.map((card) => ({
    ...card,
    taskId: card.taskId ?? "custom",
  }));

const normalizeSessions = (
  rawSessions: Record<string, DailySession>,
): Record<string, DailySession> =>
  Object.entries(rawSessions).reduce<Record<string, DailySession>>((acc, [key, value]) => {
    acc[key] = {
      ...value,
      continuationCount: value.continuationCount ?? 0,
    };
    return acc;
  }, {});

const createRandomSeed = (): string => `${Date.now()}_${Math.random()}`;
const BUILTIN_SYNC_KEY = "ortho.builtinDeckSignatures";

const readBuiltinSyncMap = (): Record<string, string> => {
  try {
    return JSON.parse(localStorage.getItem(BUILTIN_SYNC_KEY) ?? "{}") as Record<string, string>;
  } catch {
    return {};
  }
};

const sanitizeSessions = (
  sessions: Record<string, DailySession>,
  nextCards: CardItem[],
): Record<string, DailySession> => {
  const validIds = new Set(nextCards.map((card) => card.id));
  const sanitized: Record<string, DailySession> = {};
  Object.entries(sessions).forEach(([key, session]) => {
    if (session.cardIds.every((id) => validIds.has(id))) {
      sanitized[key] = {
        ...session,
        continuationCount: session.continuationCount ?? 0,
      };
    }
  });
  return sanitized;
};

function App() {
  const dateKey = getDateKey();
  const [activeTab, setActiveTab] = useState<TabKey>("today");
  const [selectedTaskId, setSelectedTaskId] = useState<string>("all");
  const [cards, setCards] = useState<CardItem[]>(() => normalizeCards(storage.loadCards()));
  const [statsById, setStatsById] = useState<Record<string, CardStats>>(() => {
    const loadedCards = normalizeCards(storage.loadCards());
    return ensureStatsForCards(loadedCards, storage.loadStats());
  });
  const [sessionsByDate, setSessionsByDate] = useState<Record<string, DailySession>>(() =>
    normalizeSessions(storage.loadSessions()),
  );
  const [history, setHistory] = useState<DayHistoryItem[]>(() => storage.loadHistory());
  const [settings, setSettings] = useState<AppSettings>(() => storage.loadSettings() ?? defaultSettings);
  const [builtinSyncMap, setBuiltinSyncMap] = useState<Record<string, string>>(() =>
    readBuiltinSyncMap(),
  );
  const [pendingImport, setPendingImport] = useState<ImportResult | null>(null);
  const [importMessage, setImportMessage] = useState<string>("");
  const [feedback, setFeedback] = useState<ReviewFeedback | null>(null);
  const [reviewMode, setReviewMode] = useState(false);
  const [reviewQueue, setReviewQueue] = useState<string[]>([]);
  const [reviewIndex, setReviewIndex] = useState(0);

  const cardsById = useMemo(
    () =>
      cards.reduce<Record<string, CardItem>>((acc, card) => {
        acc[card.id] = card;
        return acc;
      }, {}),
    [cards],
  );

  const activeCards = useMemo(
    () => (selectedTaskId === "all" ? cards : cards.filter((card) => card.taskId === selectedTaskId)),
    [cards, selectedTaskId],
  );
  const todaySessionKey = `${dateKey}::${selectedTaskId}`;
  const todaySession = sessionsByDate[todaySessionKey] ?? null;

  useEffect(() => {
    storage.saveCards(cards);
  }, [cards]);

  useEffect(() => {
    storage.saveStats(statsById);
  }, [statsById]);

  useEffect(() => {
    storage.saveSessions(sessionsByDate);
  }, [sessionsByDate]);

  useEffect(() => {
    storage.saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    storage.saveHistory(history);
  }, [history]);

  useEffect(() => {
    localStorage.setItem(BUILTIN_SYNC_KEY, JSON.stringify(builtinSyncMap));
  }, [builtinSyncMap]);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", settings.theme);
  }, [settings.theme]);

  useEffect(() => {
    if (BUILTIN_DECKS.length === 0) {
      return;
    }

    const changedDecks = BUILTIN_DECKS.filter((deck) => {
      const signature = String(hashString(deck.text));
      return builtinSyncMap[deck.taskId] !== signature;
    });

    if (changedDecks.length === 0) {
      return;
    }

    const changedTaskIds = new Set(changedDecks.map((deck) => deck.taskId));
    const parsedCards = changedDecks.flatMap((deck) => parseCardsText(deck.text, deck.taskId).cards);
    const nextCards = [...cards.filter((card) => !changedTaskIds.has(card.taskId)), ...parsedCards];
    const nextStats = ensureStatsForCards(nextCards, statsById);
    const nextSessions = sanitizeSessions(sessionsByDate, nextCards);
    const nextSyncMap = { ...builtinSyncMap };
    changedDecks.forEach((deck) => {
      nextSyncMap[deck.taskId] = String(hashString(deck.text));
    });

    setCards(nextCards);
    setStatsById(nextStats);
    setSessionsByDate(nextSessions);
    setBuiltinSyncMap(nextSyncMap);
    setImportMessage(
      `Обновлены встроенные наборы: ${changedDecks.map((deck) => deck.name).join(", ")}.`,
    );
  }, [builtinSyncMap, cards, sessionsByDate, statsById]);

  useEffect(() => {
    setFeedback(null);
    setReviewMode(false);
    setReviewQueue([]);
    setReviewIndex(0);
  }, [selectedTaskId]);

  useEffect(() => {
    if (!todaySession || !todaySession.finished || todaySession.cardIds.length === 0) {
      return;
    }

    const total = todaySession.cardIds.length;
    const entry: DayHistoryItem = {
      dateKey,
      sessionKey: todaySessionKey,
      taskId: selectedTaskId,
      total,
      correct: todaySession.correctCount,
      wrong: todaySession.wrongCount,
      skipped: todaySession.skippedCount,
      accuracy: Math.round((todaySession.correctCount / total) * 100),
    };

    setHistory((previous) => {
      const existing = previous.find((item) => item.sessionKey === todaySessionKey);
      if (
        existing &&
        existing.total === entry.total &&
        existing.correct === entry.correct &&
        existing.wrong === entry.wrong &&
        existing.skipped === entry.skipped &&
        existing.accuracy === entry.accuracy
      ) {
        return previous;
      }

      const withoutCurrent = previous.filter((item) => item.sessionKey !== todaySessionKey);
      return [entry, ...withoutCurrent].slice(0, 60);
    });
  }, [todaySession, dateKey, todaySessionKey, selectedTaskId]);

  useEffect(() => {
    if (activeCards.length === 0) {
      return;
    }

    setSessionsByDate((previous) => {
      const existing = previous[todaySessionKey];
      if (isSessionUsable(existing, activeCards, dateKey)) {
        return previous;
      }

      const target = Math.min(settings.dailyTargetCount, activeCards.length);
      const cardIds = buildDailySet(activeCards, statsById, dateKey, target, createRandomSeed());
      return {
        ...previous,
        [todaySessionKey]: createDailySession(dateKey, cardIds, target),
      };
    });
  }, [activeCards, dateKey, settings.dailyTargetCount, statsById, todaySessionKey]);

  const resolveCardStats = (cardId: string, outcome: "correct" | "wrong" | "skipped") => {
    const now = new Date().toISOString();
    setStatsById((previous) => {
      const current = previous[cardId] ?? createEmptyStats();
      const next = {
        ...current,
        shownCount: current.shownCount + 1,
        lastShownAt: now,
      };

      if (outcome === "correct") {
        next.correctCount += 1;
        next.streak += 1;
        next.lastCorrectAt = now;
      } else if (outcome === "wrong") {
        next.wrongCount += 1;
        next.streak = 0;
        next.lastWrongAt = now;
      } else {
        next.skipCount += 1;
        next.streak = 0;
      }

      return {
        ...previous,
        [cardId]: next,
      };
    });
  };

  const resolveDailySession = (
    cardId: string,
    input: string,
    expected: string,
    outcome: "correct" | "wrong" | "skipped",
  ) => {
    const now = new Date().toISOString();

    setSessionsByDate((previous) => {
      const current = previous[todaySessionKey];
      if (!current || current.finished) {
        return previous;
      }

      const nextCompleted = [...current.completedIds, cardId];
      const nextIndex = Math.min(current.currentIndex + 1, current.cardIds.length);
      const nextFinished = nextCompleted.length >= current.cardIds.length;
      const nextCorrect = outcome === "correct" ? current.correctCount + 1 : current.correctCount;
      const nextWrong = outcome === "wrong" ? current.wrongCount + 1 : current.wrongCount;
      const nextSkipped = outcome === "skipped" ? current.skippedCount + 1 : current.skippedCount;
      const nextAnswers = [
        ...current.answers,
        {
          cardId,
          userInput: input,
          expected,
          outcome,
          answeredAt: now,
          mode: "daily" as const,
        },
      ];

      const next: DailySession = {
        ...current,
        completedIds: nextCompleted,
        currentIndex: nextIndex,
        finished: nextFinished,
        correctCount: nextCorrect,
        wrongCount: nextWrong,
        skippedCount: nextSkipped,
        answers: nextAnswers,
      };

      return {
        ...previous,
        [todaySessionKey]: next,
      };
    });
  };

  const resolveCurrentCard = (
    input: string,
    outcome: "correct" | "wrong" | "skipped",
    options?: { doNotAdvance?: boolean },
  ) => {
    const cardId = reviewMode
      ? reviewQueue[reviewIndex]
      : todaySession?.cardIds[todaySession.currentIndex];

    if (!cardId) {
      return;
    }

    const card = cardsById[cardId];
    if (!card) {
      return;
    }

    resolveCardStats(card.id, outcome);
    if (!reviewMode || !options?.doNotAdvance) {
      resolveDailySession(card.id, input, card.answer, outcome);
    }

    setFeedback({
      card,
      expected: card.answer,
      userInput: input,
      outcome,
    });
  };

  const checkAnswer = (inputValue: string) => {
    const cardId = reviewMode
      ? reviewQueue[reviewIndex]
      : todaySession?.cardIds[todaySession.currentIndex];
    if (!cardId) {
      return;
    }

    const card = cardsById[cardId];
    if (!card) {
      return;
    }

    const expected = card.answer.trim().toLowerCase();
    const actual = inputValue.trim().toLowerCase();
    const outcome = actual === expected ? "correct" : "wrong";
    resolveCurrentCard(inputValue.trim(), outcome, { doNotAdvance: reviewMode });
  };

  const handleSkip = () => {
    resolveCurrentCard("", "skipped", { doNotAdvance: reviewMode });
  };

  const handleDontKnow = () => {
    resolveCurrentCard("не знаю", "wrong", { doNotAdvance: reviewMode });
  };

  const handleNext = () => {
    setFeedback(null);
    if (reviewMode) {
      setReviewIndex((previous) => previous + 1);
    }
  };

  const handlePickFile = async (file: File) => {
    const text = await file.text();
    const parsed = parseCardsText(text, "custom");
    setPendingImport(parsed);
    setImportMessage(`Файл «${file.name}» разобран. Выберите: заменить или объединить.`);
  };

  const handlePickBuiltinDeck = (deck: BuiltinDeck) => {
    const parsed = parseCardsText(deck.text, deck.taskId);
    setPendingImport(parsed);
    setImportMessage(`Встроенный набор «${deck.name}» разобран. Выберите: заменить или объединить.`);
  };

  const applyImport = (mode: "replace" | "merge") => {
    if (!pendingImport) {
      return;
    }

    const nextCards =
      mode === "replace" ? pendingImport.cards : mergeImportedCards(cards, pendingImport.cards);
    const nextStats = ensureStatsForCards(nextCards, statsById);

    setCards(nextCards);
    setStatsById(nextStats);
    setSessionsByDate((previous) => sanitizeSessions(previous, nextCards));
    setPendingImport(null);
    setImportMessage(
      `Импорт завершен: ${nextCards.length} карточек в базе. Разобрано: ${pendingImport.importedCount}, пропущено: ${pendingImport.skippedCount}.`,
    );
    setFeedback(null);
    setReviewMode(false);
    setReviewQueue([]);
    setReviewIndex(0);
  };

  const startErrorReview = () => {
    if (!todaySession) {
      return;
    }
    const ids = Array.from(
      new Set(
        todaySession.answers
          .filter((answer) => answer.outcome === "wrong")
          .map((answer) => answer.cardId),
      ),
    );

    if (ids.length === 0) {
      setImportMessage("Сегодня ошибок нет, режим повторения не нужен.");
      return;
    }

    setReviewQueue(ids);
    setReviewIndex(0);
    setFeedback(null);
    setReviewMode(true);
  };

  const continueDailyTraining = () => {
    if (!todaySession || !todaySession.finished) {
      return;
    }

    const currentContinuation = todaySession.continuationCount ?? 0;
    const nextBatch = buildContinuationSet(
      activeCards,
      statsById,
      dateKey,
      todaySessionKey,
      settings.dailyTargetCount,
      todaySession.completedIds,
      currentContinuation,
      createRandomSeed(),
    );

    if (nextBatch.length === 0) {
      setImportMessage("Нет доступных слов для продолжения.");
      return;
    }

    setSessionsByDate((previous) => {
      const current = previous[todaySessionKey];
      if (!current) {
        return previous;
      }
      return {
        ...previous,
        [todaySessionKey]: {
          ...current,
          cardIds: [...current.cardIds, ...nextBatch],
          finished: false,
          continuationCount: (current.continuationCount ?? 0) + 1,
        },
      };
    });
    setFeedback(null);
    setImportMessage(`Добавлено ${nextBatch.length} слов. Тренировка продолжена.`);
  };

  const startNewRandomDailyTraining = () => {
    if (activeCards.length === 0) {
      return;
    }

    const target = Math.min(settings.dailyTargetCount, activeCards.length);
    const cardIds = buildDailySet(activeCards, statsById, dateKey, target, createRandomSeed());

    setSessionsByDate((previous) => ({
      ...previous,
      [todaySessionKey]: createDailySession(dateKey, cardIds, target),
    }));

    setFeedback(null);
    setReviewMode(false);
    setReviewQueue([]);
    setReviewIndex(0);
    setImportMessage(`Сформирована новая случайная тренировка (${cardIds.length} слов).`);
  };

  const exitErrorReview = () => {
    setReviewMode(false);
    setReviewQueue([]);
    setReviewIndex(0);
    setFeedback(null);
  };

  const exportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      cards,
      statsById,
      sessionsByDate,
      history,
      settings,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `ortho-stats-${dateKey}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const resetProgress = () => {
    const confirmed = window.confirm(
      "Сбросить статистику, историю и прогресс по дням? Слова останутся.",
    );
    if (!confirmed) {
      return;
    }

    setStatsById(() => ensureStatsForCards(cards, {}));
    setSessionsByDate({});
    setHistory([]);
    setFeedback(null);
    setReviewMode(false);
    setReviewQueue([]);
    setReviewIndex(0);
  };

  const clearAllData = () => {
    const confirmed = window.confirm(
      "Удалить все данные приложения, включая импортированные слова?",
    );
    if (!confirmed) {
      return;
    }
    storage.clearAll();
    setCards([]);
    setStatsById({});
    setSessionsByDate({});
    setHistory([]);
    setPendingImport(null);
    setFeedback(null);
    setImportMessage("Все данные очищены.");
    setReviewMode(false);
    setReviewQueue([]);
    setReviewIndex(0);
  };

  const changeDailyTarget = (value: number) => {
    const safe = Number.isFinite(value) ? Math.max(5, Math.min(100, Math.round(value))) : 20;
    setSettings((previous) => ({ ...previous, dailyTargetCount: safe }));
  };

  return (
    <div className="app-shell">
      <header className="app-header">
        <div>
          <h1>Тренажер орфографии ЕГЭ</h1>
          <p className="muted">Локально, без сервера. Данные хранятся в вашем браузере.</p>
        </div>
        <div className="header-actions">
          <button
            className="btn"
            onClick={() =>
              setSettings((previous) => ({
                ...previous,
                theme: previous.theme === "light" ? "dark" : "light",
              }))
            }
          >
            {settings.theme === "light" ? "Тёмная тема" : "Светлая тема"}
          </button>
          <button className="btn ghost" onClick={clearAllData}>
            Очистить всё
          </button>
        </div>
      </header>

      <Tabs activeTab={activeTab} onChange={setActiveTab} />

      {importMessage && <div className="banner">{importMessage}</div>}

      {activeTab === "today" && (
        <TodayView
          cardsCount={activeCards.length}
          selectedTaskId={selectedTaskId}
          onSelectTask={setSelectedTaskId}
          todaySession={todaySession}
          cardsById={cardsById}
          feedback={feedback}
          reviewMode={reviewMode}
          reviewQueue={reviewQueue}
          reviewIndex={reviewIndex}
          onCheckAnswer={checkAnswer}
          onSkip={handleSkip}
          onDontKnow={handleDontKnow}
          onNext={handleNext}
          onStartErrorReview={startErrorReview}
          onStartNewRandomDaily={startNewRandomDailyTraining}
          onContinueDaily={continueDailyTraining}
          onExitErrorReview={exitErrorReview}
          onExportJson={exportJson}
          onResetProgress={resetProgress}
          settingsDailyTarget={settings.dailyTargetCount}
          onChangeDailyTarget={changeDailyTarget}
          history={history.filter((item) =>
            selectedTaskId === "all" ? true : item.taskId === selectedTaskId,
          )}
        />
      )}

      {activeTab === "all" && <AllWordsView cards={cards} statsById={statsById} />}
      {activeTab === "errors" && <ErrorsView cards={cards} statsById={statsById} />}
      {activeTab === "import" && (
        <ImportView
          cardsCount={cards.length}
          pendingImport={pendingImport}
          builtinDecks={BUILTIN_DECKS}
          onPickFile={handlePickFile}
          onPickBuiltinDeck={handlePickBuiltinDeck}
          onApplyImport={applyImport}
          onCancelPending={() => setPendingImport(null)}
        />
      )}
      {activeTab === "exam" && <ExamSection />}
    </div>
  );
}

export default App;
