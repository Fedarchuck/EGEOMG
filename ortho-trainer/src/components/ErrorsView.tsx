import { useMemo } from "react";
import type { CardItem, CardStats } from "../types";
import { createEmptyStats } from "../utils/stats";

interface ErrorsViewProps {
  cards: CardItem[];
  statsById: Record<string, CardStats>;
}

export const ErrorsView = ({ cards, statsById }: ErrorsViewProps) => {
  const rows = useMemo(
    () =>
      cards
        .map((card) => ({
          card,
          stats: statsById[card.id] ?? createEmptyStats(),
        }))
        .filter((item) => item.stats.wrongCount > 0)
        .sort((a, b) => b.stats.wrongCount - a.stats.wrongCount),
    [cards, statsById],
  );

  return (
    <section className="panel">
      <h2>Ошибки</h2>
      <p className="muted">Слова с хотя бы одной ошибкой: {rows.length}</p>

      {rows.length === 0 ? (
        <p className="empty-state">Пока нет ошибок. Отличный старт!</p>
      ) : (
        <ul className="error-list">
          {rows.map(({ card, stats }) => (
            <li key={card.id}>
              <div>
                <strong>{card.masked}</strong>
                <span className="muted-inline"> ({card.original})</span>
              </div>
              <div className="error-meta">
                <span>Задание: {card.taskId}</span>
                <span>Ответ: {card.answer}</span>
                <span>Ошибок: {stats.wrongCount}</span>
                <span>Показано: {stats.shownCount}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
