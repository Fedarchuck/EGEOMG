import { useEffect, useMemo, useState } from "react";
import type { CardItem, DailySession, DayHistoryItem, ReviewFeedback } from "../types";

interface TodayViewProps {
  cardsCount: number;
  selectedTaskId: string;
  onSelectTask: (taskId: string) => void;
  todaySession: DailySession | null;
  cardsById: Record<string, CardItem>;
  feedback: ReviewFeedback | null;
  reviewQueue: string[];
  reviewMode: boolean;
  reviewIndex: number;
  onCheckAnswer: (input: string) => void;
  onSkip: () => void;
  onDontKnow: () => void;
  onNext: () => void;
  onStartErrorReview: () => void;
  onStartNewRandomDaily: () => void;
  onContinueDaily: () => void;
  onExitErrorReview: () => void;
  onExportJson: () => void;
  onResetProgress: () => void;
  settingsDailyTarget: number;
  onChangeDailyTarget: (value: number) => void;
  history: DayHistoryItem[];
}

export const TodayView = ({
  cardsCount,
  selectedTaskId,
  onSelectTask,
  todaySession,
  cardsById,
  feedback,
  reviewMode,
  reviewQueue,
  reviewIndex,
  onCheckAnswer,
  onSkip,
  onDontKnow,
  onNext,
  onStartErrorReview,
  onStartNewRandomDaily,
  onContinueDaily,
  onExitErrorReview,
  onExportJson,
  onResetProgress,
  settingsDailyTarget,
  onChangeDailyTarget,
  history,
}: TodayViewProps) => {
  const [input, setInput] = useState("");

  useEffect(() => {
    if (feedback) {
      setInput("");
    }
  }, [feedback]);

  const currentCard = useMemo(() => {
    if (reviewMode) {
      const id = reviewQueue[reviewIndex];
      return id ? cardsById[id] : null;
    }

    if (!todaySession || todaySession.finished) {
      return null;
    }

    const cardId = todaySession.cardIds[todaySession.currentIndex];
    return cardId ? cardsById[cardId] : null;
  }, [reviewMode, reviewQueue, reviewIndex, cardsById, todaySession]);

  if (cardsCount === 0) {
    return (
      <section className="panel">
        <h2>Сегодня</h2>
        <p className="empty-state">
          Пока нет карточек. Перейдите во вкладку «Импорт» и загрузите txt-файл.
        </p>
      </section>
    );
  }

  const total = todaySession?.cardIds.length ?? 0;
  const done = todaySession?.completedIds.length ?? 0;
  const accuracy =
    todaySession && done > 0
      ? Math.round((todaySession.correctCount / done) * 100)
      : 0;

  const canSubmit = input.trim().length > 0;

  return (
    <section className="panel">
      <h2>{reviewMode ? "Повтор ошибок" : "Сегодняшняя тренировка"}</h2>
      <div className="task-picker">
        <label htmlFor="task-select">Задание</label>
        <select
          id="task-select"
          className="text-input"
          value={selectedTaskId}
          onChange={(event) => onSelectTask(event.target.value)}
        >
          <option value="all">Все задания</option>
          <option value="task1">Задание 1</option>
          <option value="task2">Задание 2</option>
          <option value="task3">Задание 3</option>
          <option value="task4">Задание 4</option>
          <option value="custom">Другое (ручной импорт)</option>
        </select>
      </div>

      <div className="stats-grid">
        <div className="stat-box">
          <span>Прогресс</span>
          <strong>
            {done} / {total}
          </strong>
        </div>
        <div className="stat-box">
          <span>Правильно</span>
          <strong>{todaySession?.correctCount ?? 0}</strong>
        </div>
        <div className="stat-box">
          <span>Неправильно</span>
          <strong>{todaySession?.wrongCount ?? 0}</strong>
        </div>
        <div className="stat-box">
          <span>Точность</span>
          <strong>{accuracy}%</strong>
        </div>
      </div>

      {!todaySession ? (
        <p className="empty-state">Не удалось создать сессию на сегодня.</p>
      ) : currentCard ? (
        <div className="trainer-card">
          <div className="masked-word">{currentCard.masked}</div>

          {!feedback ? (
            <>
              <input
                autoFocus
                value={input}
                onChange={(event) => setInput(event.target.value)}
                placeholder="Введите пропущенную букву"
                className="answer-input"
              />
              <div className="actions-row">
                <button className="btn primary" disabled={!canSubmit} onClick={() => onCheckAnswer(input)}>
                  Проверить
                </button>
                <button className="btn" onClick={onSkip}>
                  Пропустить
                </button>
                <button className="btn danger" onClick={onDontKnow}>
                  Не знаю
                </button>
              </div>
            </>
          ) : (
            <>
              <div className={`feedback ${feedback.outcome === "correct" ? "ok" : "bad"}`}>
                {feedback.outcome === "correct" ? "Верно!" : "Неверно"}
              </div>
              <p>Полное слово: {feedback.card.original}</p>
              <p>Правильный ответ: {feedback.expected}</p>
              <p>Ваш ответ: {feedback.userInput || "—"}</p>
              <button className="btn primary wide" onClick={onNext}>
                Дальше
              </button>
            </>
          )}
        </div>
      ) : (
        <div className="card">
          {reviewMode ? (
            <>
              <h3>Повтор ошибок завершен</h3>
              <button className="btn" onClick={onExitErrorReview}>
                Вернуться к статистике дня
              </button>
            </>
          ) : (
            <>
              <h3>Дневная сессия завершена</h3>
              <p>
                Итог: {todaySession.correctCount} правильно, {todaySession.wrongCount} неправильно,{" "}
                {todaySession.skippedCount} пропущено.
              </p>
              <div className="actions-row">
                <button className="btn" onClick={onStartNewRandomDaily}>
                  Новая случайная тренировка
                </button>
                <button className="btn" onClick={onContinueDaily}>
                  Продолжить тренировку
                </button>
                <button className="btn primary" onClick={onStartErrorReview}>
                  Повторить ошибки
                </button>
                <button className="btn" onClick={onExportJson}>
                  Экспорт статистики (JSON)
                </button>
              </div>
            </>
          )}
        </div>
      )}

      <div className="card">
        <h3>Настройки</h3>
        <label htmlFor="daily-count">Слов в день</label>
        <input
          id="daily-count"
          type="number"
          min={5}
          max={100}
          className="text-input"
          value={settingsDailyTarget}
          onChange={(event) => onChangeDailyTarget(Number(event.target.value))}
        />
        <button className="btn danger wide" onClick={onResetProgress}>
          Сбросить весь прогресс
        </button>
      </div>

      <div className="card">
        <h3>Последние дни</h3>
        {history.length === 0 ? (
          <p className="muted">История появится после завершения хотя бы одной сессии.</p>
        ) : (
          <ul className="history-list">
            {history.slice(0, 7).map((item) => (
              <li key={item.dateKey}>
                <span>{item.dateKey}</span>
                <span>
                  {item.correct}/{item.total} ({item.accuracy}%)
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
};
