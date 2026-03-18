import { useMemo, useState } from "react";
import type { CardItem, CardStats } from "../types";
import { createEmptyStats } from "../utils/stats";

interface AllWordsViewProps {
  cards: CardItem[];
  statsById: Record<string, CardStats>;
}

export const AllWordsView = ({ cards, statsById }: AllWordsViewProps) => {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) {
      return cards;
    }

    return cards.filter((card) => {
      const haystack = `${card.original} ${card.masked} ${card.answer}`.toLowerCase();
      return haystack.includes(normalized);
    });
  }, [cards, query]);

  return (
    <section className="panel">
      <h2>Все слова</h2>
      <p className="muted">Всего карточек: {cards.length}</p>

      <input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        className="text-input"
        placeholder="Поиск по слову или маске"
      />

      <div className="table-wrap">
        <table className="stats-table">
          <thead>
            <tr>
              <th>Задание</th>
              <th>Слово</th>
              <th>Маска</th>
              <th>Ответ</th>
              <th>Показано</th>
              <th>Ошибки</th>
              <th>Успех</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((card) => {
              const stats = statsById[card.id] ?? createEmptyStats();
              const accuracy =
                stats.shownCount === 0
                  ? "-"
                  : `${Math.round((stats.correctCount / stats.shownCount) * 100)}%`;
              return (
                <tr key={card.id}>
                  <td>{card.taskId}</td>
                  <td>{card.original}</td>
                  <td>{card.masked}</td>
                  <td>{card.answer}</td>
                  <td>{stats.shownCount}</td>
                  <td>{stats.wrongCount}</td>
                  <td>{accuracy}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
};
