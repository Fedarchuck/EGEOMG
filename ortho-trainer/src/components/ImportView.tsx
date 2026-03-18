import { useRef, type ChangeEvent } from "react";
import type { BuiltinDeck, CardItem, ImportResult } from "../types";

interface ImportViewProps {
  cardsCount: number;
  pendingImport: ImportResult | null;
  builtinDecks: BuiltinDeck[];
  onPickFile: (file: File) => Promise<void>;
  onPickBuiltinDeck: (deck: BuiltinDeck) => void;
  onApplyImport: (mode: "replace" | "merge") => void;
  onCancelPending: () => void;
}

export const ImportView = ({
  cardsCount,
  pendingImport,
  builtinDecks,
  onPickFile,
  onPickBuiltinDeck,
  onApplyImport,
  onCancelPending,
}: ImportViewProps) => {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    await onPickFile(file);

    if (inputRef.current) {
      inputRef.current.value = "";
    }
  };

  return (
    <section className="panel">
      <h2>Импорт</h2>
      <p className="muted">Текущих карточек в базе: {cardsCount}</p>

      <div className="card">
        <h3>Встроенные наборы</h3>
        <p className="instruction">
          Используются файлы <code>src/default-decks/task-1.txt</code>,{" "}
          <code>task-2.txt</code>, <code>task-3.txt</code>, <code>task-4.txt</code>.
          Заполните их вашими словами, затем перезапустите <code>npm run dev</code>.
        </p>
        {builtinDecks.length === 0 ? (
          <p className="muted">Пока нет встроенных наборов.</p>
        ) : (
          <div className="actions-row">
            {builtinDecks.map((deck) => (
              <button
                key={deck.id}
                className="btn"
                onClick={() => onPickBuiltinDeck(deck)}
              >
                Загрузить: {deck.name}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="card">
        <p className="instruction">
          Формат файла: одна строка = <code>original,masked,answer</code>.
        </p>
        <p className="instruction">
          Пример: <code>Палисадник,п_лисадник,а</code>
        </p>
        <input
          ref={inputRef}
          type="file"
          accept=".txt,text/plain"
          onChange={handleFileChange}
          className="file-input"
        />
      </div>

      {pendingImport && (
        <div className="card">
          <h3>Результат разбора</h3>
          <p>Успешно распознано: {pendingImport.importedCount}</p>
          <p>Пропущено: {pendingImport.skippedCount}</p>
          <p>Дубликатов внутри файла: {pendingImport.duplicateCount}</p>

          {pendingImport.errors.length > 0 && (
            <details>
              <summary>Показать ошибки ({pendingImport.errors.length})</summary>
              <ul className="import-errors">
                {pendingImport.errors.slice(0, 20).map((error) => (
                  <li key={`${error.line}-${error.raw}`}>
                    Строка {error.line}: {error.reason}
                  </li>
                ))}
              </ul>
            </details>
          )}

          <div className="actions-row">
            <button className="btn primary" onClick={() => onApplyImport("replace")}>
              Заменить текущую базу
            </button>
            <button className="btn" onClick={() => onApplyImport("merge")}>
              Объединить с текущей
            </button>
            <button className="btn ghost" onClick={onCancelPending}>
              Отмена
            </button>
          </div>
        </div>
      )}
    </section>
  );
};

export const mergeImportedCards = (current: CardItem[], incoming: CardItem[]): CardItem[] => {
  const keys = new Set(current.map((card) => `${card.original}|${card.masked}|${card.answer}`.toLowerCase()));
  const next = [...current];
  incoming.forEach((card) => {
    const key = `${card.original}|${card.masked}|${card.answer}`.toLowerCase();
    if (!keys.has(key)) {
      keys.add(key);
      next.push(card);
    }
  });
  return next;
};
