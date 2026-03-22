import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import {
  buildTaskSignature,
  generateExamTask,
} from "../exam/generator";
import { BUILTIN_EXAM_TASKS } from "../exam/builtinExamTasks";
import { extractItemsFromTasks, importExamTasksFromJson } from "../exam/import";
import { scoreExamAnswer } from "../exam/scoring";
import {
  computeExamStats,
  examStorage,
} from "../exam/storage";
import type {
  ExamImportResult,
  ExamScoreResult,
  ExamSectionTab,
  ExamSolveMode,
  ExamTask,
  ExamTaskHistoryEntry,
  GeneratedExamTask,
} from "../exam/types";

type SolveSource = "ready" | "generated";

interface CurrentSolveTask {
  task: ExamTask;
  source: SolveSource;
}

const sectionTabs: Array<{ key: ExamSectionTab; title: string }> = [
  { key: "ready", title: "Готовые задания" },
  { key: "generator", title: "Генератор" },
  { key: "import", title: "Импорт" },
  { key: "stats", title: "Статистика" },
];

const solveModeTitle: Record<ExamSolveMode, string> = {
  readyOnly: "Только готовые",
  generatedOnly: "Только сгенерированные",
  readyThenGenerated: "Сначала готовые, потом сгенерированные",
};

const clampIndex = (index: number, max: number): number => {
  if (max <= 0) {
    return 0;
  }
  if (index < 0) {
    return 0;
  }
  if (index >= max) {
    return max - 1;
  }
  return index;
};

const mergeTasksWithUniqueIds = (current: ExamTask[], incoming: ExamTask[]): ExamTask[] => {
  const ids = new Set(current.map((task) => task.id));
  const merged = [...current];
  incoming.forEach((task) => {
    let nextId = task.id;
    let suffix = 1;
    while (ids.has(nextId)) {
      suffix += 1;
      nextId = `${task.id}_copy_${suffix}`;
    }
    ids.add(nextId);
    merged.push(nextId === task.id ? task : { ...task, id: nextId });
  });
  return merged;
};

const rowStatusClass = (score: ExamScoreResult | null, rowIndex: number): string => {
  if (!score) {
    return "";
  }
  const row = score.rowScores[rowIndex];
  if (!row) {
    return "";
  }
  if (row.selected && row.isCorrect) {
    return "exam-row-correct";
  }
  if (row.mistaken) {
    return "exam-row-mistake";
  }
  if (row.missed) {
    return "exam-row-missed";
  }
  return "exam-row-neutral";
};

const formatRows = (rows: number[]): string => (rows.length === 0 ? "—" : rows.map((row) => row + 1).join(", "));

const combineImportResults = (results: ExamImportResult[]): ExamImportResult => {
  const allTasks = results.flatMap((result) => result.tasks);
  const extracted = extractItemsFromTasks(allTasks);
  return {
    tasks: allTasks,
    rowPool: extracted.rowPool,
    itemPool: extracted.itemPool,
    importedTasks: allTasks.length,
    extractedRows: extracted.rowPool.length,
    extractedItems: extracted.itemPool.length,
    skippedRecords: results.reduce((acc, result) => acc + result.skippedRecords, 0),
    errors: results.flatMap((result) => result.errors),
  };
};

export const ExamSection = () => {
  const [tasks, setTasks] = useState<ExamTask[]>(() => examStorage.loadTasks());
  const [rowPool, setRowPool] = useState(() => examStorage.loadRowPool());
  const [itemPool, setItemPool] = useState(() => examStorage.loadItemPool());
  const [generatedTasks, setGeneratedTasks] = useState<GeneratedExamTask[]>(() =>
    examStorage.loadGeneratedTasks(),
  );
  const [history, setHistory] = useState<ExamTaskHistoryEntry[]>(() => examStorage.loadHistory());
  const [stats, setStats] = useState(() => examStorage.loadStats());
  const [generatorSettings, setGeneratorSettings] = useState(() => examStorage.loadGeneratorSettings());
  const [uiState, setUiState] = useState(() => examStorage.loadUIState());
  const [generatedSignatures, setGeneratedSignatures] = useState<string[]>(() =>
    examStorage.loadGeneratedSignatures(),
  );

  const [pendingImport, setPendingImport] = useState<ExamImportResult | null>(null);
  const [importMessage, setImportMessage] = useState("");
  const [selectedRows, setSelectedRows] = useState<number[]>([]);
  const [scoreResult, setScoreResult] = useState<ExamScoreResult | null>(null);
  const [didAutoLoadBuiltins, setDidAutoLoadBuiltins] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    examStorage.saveTasks(tasks);
  }, [tasks]);

  useEffect(() => {
    examStorage.saveRowPool(rowPool);
  }, [rowPool]);

  useEffect(() => {
    examStorage.saveItemPool(itemPool);
  }, [itemPool]);

  useEffect(() => {
    examStorage.saveGeneratedTasks(generatedTasks);
  }, [generatedTasks]);

  useEffect(() => {
    examStorage.saveHistory(history);
  }, [history]);

  useEffect(() => {
    examStorage.saveStats(stats);
  }, [stats]);

  useEffect(() => {
    examStorage.saveGeneratorSettings(generatorSettings);
  }, [generatorSettings]);

  useEffect(() => {
    examStorage.saveUIState(uiState);
  }, [uiState]);

  useEffect(() => {
    examStorage.saveGeneratedSignatures(generatedSignatures);
  }, [generatedSignatures]);

  useEffect(() => {
    setStats(computeExamStats(history));
  }, [history]);

  useEffect(() => {
    if (uiState.activeTab !== "ready") {
      setSelectedRows([]);
      setScoreResult(null);
    }
  }, [uiState.activeTab]);

  useEffect(() => {
    if (didAutoLoadBuiltins) {
      return;
    }
    setDidAutoLoadBuiltins(true);

    if (tasks.length > 0 || BUILTIN_EXAM_TASKS.length === 0) {
      return;
    }

    const parsedBuiltins = BUILTIN_EXAM_TASKS.map((builtin) => importExamTasksFromJson(builtin.text));
    const combined = combineImportResults(parsedBuiltins);
    if (combined.importedTasks === 0) {
      return;
    }

    setTasks(combined.tasks);
    setRowPool(combined.rowPool);
    setItemPool(combined.itemPool);
    setImportMessage(
      `Автоматически загружены встроенные шаблоны ЕГЭ: ${combined.importedTasks} заданий.`,
    );
  }, [didAutoLoadBuiltins, tasks.length]);

  const availableRuleGroups = useMemo(() => {
    const groups = new Set<string>();
    itemPool.forEach((item) => {
      if (item.ruleGroup) {
        groups.add(item.ruleGroup);
      }
    });
    tasks.forEach((task) => {
      if (task.ruleGroup) {
        groups.add(task.ruleGroup);
      }
    });
    return Array.from(groups).sort((a, b) => a.localeCompare(b));
  }, [itemPool, tasks]);

  const currentTask = useMemo<CurrentSolveTask | null>(() => {
    if (generatorSettings.solveMode === "generatedOnly") {
      if (generatedTasks.length === 0) {
        return null;
      }
      const index = clampIndex(uiState.generatedIndex, generatedTasks.length);
      return { task: generatedTasks[index], source: "generated" };
    }

    if (generatorSettings.solveMode === "readyThenGenerated") {
      if (tasks.length > 0 && uiState.readyIndex < tasks.length) {
        return { task: tasks[uiState.readyIndex], source: "ready" };
      }
      if (generatedTasks.length > 0) {
        const generatedIndex = clampIndex(uiState.generatedIndex, generatedTasks.length);
        return { task: generatedTasks[generatedIndex], source: "generated" };
      }
      return null;
    }

    if (tasks.length === 0) {
      return null;
    }
    const readyIndex = clampIndex(uiState.readyIndex, tasks.length);
    return { task: tasks[readyIndex], source: "ready" };
  }, [generatorSettings.solveMode, generatedTasks, tasks, uiState.generatedIndex, uiState.readyIndex]);

  const onToggleRow = (rowIndex: number) => {
    if (scoreResult) {
      return;
    }
    setSelectedRows((previous) =>
      previous.includes(rowIndex)
        ? previous.filter((value) => value !== rowIndex)
        : [...previous, rowIndex].sort((a, b) => a - b),
    );
  };

  const onCheckAnswer = () => {
    if (!currentTask || scoreResult) {
      return;
    }
    const score = scoreExamAnswer(currentTask.task, selectedRows);
    setScoreResult(score);
    const entry: ExamTaskHistoryEntry = {
      id: `${currentTask.source}_${currentTask.task.id}_${Date.now()}`,
      taskId: currentTask.task.id,
      source: currentTask.source,
      taskType: currentTask.task.taskType,
      prompt: currentTask.task.prompt,
      selectedRows: score.selectedRows,
      correctRows: score.correctRows,
      missedRows: score.missedRows,
      mistakenRows: score.mistakenRows,
      isFullyCorrect: score.isFullyCorrect,
      answeredAt: new Date().toISOString(),
      ruleGroup: currentTask.task.ruleGroup,
      theme: currentTask.task.theme,
    };
    setHistory((previous) => [entry, ...previous].slice(0, 300));
  };

  const onNextTask = () => {
    setSelectedRows([]);
    setScoreResult(null);
    setUiState((previous) => {
      if (!currentTask) {
        return previous;
      }
      if (currentTask.source === "ready") {
        return { ...previous, readyIndex: previous.readyIndex + 1 };
      }
      if (generatedTasks.length === 0) {
        return previous;
      }
      const nextGenerated = (previous.generatedIndex + 1) % generatedTasks.length;
      return { ...previous, generatedIndex: nextGenerated };
    });
  };

  const onImportJsonFile = async (file: File) => {
    const text = await file.text();
    const result = importExamTasksFromJson(text);
    setPendingImport(result);
    setImportMessage(
      `Разбор «${file.name}»: заданий ${result.importedTasks}, строк ${result.extractedRows}, элементов ${result.extractedItems}, пропущено ${result.skippedRecords}.`,
    );
  };

  const onPickBuiltin = (builtinText: string, label: string) => {
    const result = importExamTasksFromJson(builtinText);
    setPendingImport(result);
    setImportMessage(
      `Встроенный набор «${label}»: заданий ${result.importedTasks}, строк ${result.extractedRows}, элементов ${result.extractedItems}, пропущено ${result.skippedRecords}.`,
    );
  };

  const onPickAllBuiltins = () => {
    const parsedBuiltins = BUILTIN_EXAM_TASKS.map((builtin) => importExamTasksFromJson(builtin.text));
    const combined = combineImportResults(parsedBuiltins);
    setPendingImport(combined);
    setImportMessage(
      `Все встроенные наборы: заданий ${combined.importedTasks}, строк ${combined.extractedRows}, элементов ${combined.extractedItems}, пропущено ${combined.skippedRecords}.`,
    );
  };

  const onFileChanged = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    await onImportJsonFile(file);
    if (fileRef.current) {
      fileRef.current.value = "";
    }
  };

  const applyImport = (mode: "replace" | "merge") => {
    if (!pendingImport) {
      return;
    }

    const nextTasks =
      mode === "replace" ? pendingImport.tasks : mergeTasksWithUniqueIds(tasks, pendingImport.tasks);
    const extracted = extractItemsFromTasks(nextTasks);
    setTasks(nextTasks);
    setRowPool(extracted.rowPool);
    setItemPool(extracted.itemPool);
    setPendingImport(null);
    setUiState((previous) => ({
      ...previous,
      readyIndex: 0,
    }));
    setImportMessage(
      `Импорт применён: заданий в базе ${nextTasks.length}, строк в пуле ${extracted.rowPool.length}, элементов ${extracted.itemPool.length}.`,
    );
  };

  const onGenerateTask = () => {
    const generated = generateExamTask(
      {
        itemPool,
        rowPool,
        generatedSignatures,
        taskType: Number(generatorSettings.selectedTaskType),
        ruleGroup: generatorSettings.selectedRuleGroup || undefined,
      },
      generatorSettings,
    );

    if (!generated) {
      setImportMessage("Не удалось сгенерировать задание: недостаточно валидных данных в пуле.");
      return;
    }

    setGeneratedTasks((previous) => [generated, ...previous].slice(0, 300));
    setGeneratedSignatures((previous) =>
      [...previous, generated.taskSignature || buildTaskSignature([])].slice(-2000),
    );
    setUiState((previous) => ({ ...previous, generatedIndex: 0 }));
    setImportMessage(`Сгенерировано новое задание ${generated.taskType}.`);
  };

  const switchSolveMode = (mode: ExamSolveMode) => {
    setGeneratorSettings((previous) => ({ ...previous, solveMode: mode }));
    setUiState((previous) => ({ ...previous, activeTab: "ready" }));
    setSelectedRows([]);
    setScoreResult(null);
  };

  const renderTaskSolver = () => {
    if (!currentTask) {
      return (
        <div className="card">
          <p className="empty-state">
            {generatorSettings.solveMode === "generatedOnly"
              ? "Нет сгенерированных заданий. Перейдите во вкладку «Генератор»."
              : "Нет готовых заданий. Перейдите во вкладку «Импорт» и загрузите JSON."}
          </p>
        </div>
      );
    }

    return (
      <div className="card">
        <div className="exam-task-head">
          <h3>
            {currentTask.source === "ready" ? "Готовое задание" : "Сгенерированное задание"} #{currentTask.task.id}
          </h3>
          <span className="muted-inline">Тип: {currentTask.task.taskType}</span>
        </div>
        <p className="instruction">{currentTask.task.prompt}</p>

        <div className="exam-rows">
          {currentTask.task.rows.map((row, rowIndex) => (
            <button
              key={`${currentTask.task.id}_${rowIndex}`}
              type="button"
              className={`exam-row ${selectedRows.includes(rowIndex) ? "selected" : ""} ${rowStatusClass(scoreResult, rowIndex)}`}
              onClick={() => onToggleRow(rowIndex)}
            >
              <span className="exam-row-index">{rowIndex + 1}.</span>
              <span className="exam-row-words">{row.words.join("  |  ")}</span>
            </button>
          ))}
        </div>

        <div className="actions-row">
          <button
            type="button"
            className="btn primary"
            onClick={onCheckAnswer}
            disabled={selectedRows.length === 0 || Boolean(scoreResult)}
          >
            Проверить
          </button>
          <button type="button" className="btn" onClick={onNextTask}>
            Следующее задание
          </button>
        </div>

        {scoreResult && (
          <div className="exam-result-block">
            <p>
              Выбрано: <strong>{formatRows(scoreResult.selectedRows)}</strong>
            </p>
            <p>
              Правильные строки: <strong>{formatRows(scoreResult.correctRows)}</strong>
            </p>
            <p>Пропущенные правильные: {formatRows(scoreResult.missedRows)}</p>
            <p>Ошибочно выбранные: {formatRows(scoreResult.mistakenRows)}</p>
            <p className={`feedback ${scoreResult.isFullyCorrect ? "ok" : "bad"}`}>
              {scoreResult.isFullyCorrect ? "Ответ полностью верный" : "Есть ошибки в выборе строк"}
            </p>

            <details open>
              <summary>Разбор по строкам</summary>
              <ul className="import-errors">
                {scoreResult.rowScores.map((rowScore) => (
                  <li key={`row_score_${rowScore.rowIndex}`}>
                    Строка {rowScore.rowIndex + 1}: {rowScore.letters.join(", ")} →{" "}
                    {rowScore.uniformByAnswers ? "верная" : "неверная"}
                  </li>
                ))}
              </ul>
            </details>
          </div>
        )}
      </div>
    );
  };

  return (
    <section className="panel">
      <h2>
        Задания ЕГЭ <span className="exam-demo-badge">демо</span>
      </h2>
      <p className="muted">Автономный раздел: отдельные данные, прогресс, генерация и статистика.</p>

      {importMessage && <div className="banner">{importMessage}</div>}

      <div className="exam-subtabs">
        {sectionTabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            className={`tab ${uiState.activeTab === tab.key ? "active" : ""}`}
            onClick={() => setUiState((previous) => ({ ...previous, activeTab: tab.key }))}
          >
            {tab.title}
          </button>
        ))}
      </div>

      {uiState.activeTab === "ready" && (
        <>
          <div className="card">
            <p>
              Режим решения: <strong>{solveModeTitle[generatorSettings.solveMode]}</strong>
            </p>
            <p className="muted-inline">
              Готовых: {tasks.length}, сгенерированных: {generatedTasks.length}
            </p>
          </div>
          {renderTaskSolver()}
        </>
      )}

      {uiState.activeTab === "generator" && (
        <div className="card">
          <h3>Генератор заданий</h3>
          <div className="exam-generator-grid">
            <div>
              <label htmlFor="exam-task-type">Тип задания</label>
              <select
                id="exam-task-type"
                className="text-input"
                value={Number(generatorSettings.selectedTaskType)}
                onChange={(event) =>
                  setGeneratorSettings((previous) => ({
                    ...previous,
                    selectedTaskType: Number(event.target.value),
                  }))
                }
              >
                <option value={9}>9</option>
                <option value={10}>10</option>
                <option value={11}>11</option>
              </select>
            </div>
            <div>
              <label htmlFor="exam-rule-group">Тема / ruleGroup</label>
              <select
                id="exam-rule-group"
                className="text-input"
                value={generatorSettings.selectedRuleGroup}
                onChange={(event) =>
                  setGeneratorSettings((previous) => ({
                    ...previous,
                    selectedRuleGroup: event.target.value,
                  }))
                }
              >
                <option value="">Все группы</option>
                {availableRuleGroups.map((group) => (
                  <option key={group} value={group}>
                    {group}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="actions-row">
            <button type="button" className="btn primary" onClick={onGenerateTask}>
              Сгенерировать
            </button>
            <button type="button" className="btn" onClick={onGenerateTask}>
              Сгенерировать ещё
            </button>
            <button type="button" className="btn" onClick={() => switchSolveMode("generatedOnly")}>
              Решать только сгенерированные
            </button>
            <button type="button" className="btn ghost" onClick={() => switchSolveMode("readyThenGenerated")}>
              Сначала готовые, потом сгенерированные
            </button>
          </div>

          <p className="muted" style={{ marginTop: 10 }}>
            Для решения сгенерированных заданий используется тот же интерфейс, что и для готовых (вкладка
            «Готовые задания»).
          </p>
        </div>
      )}

      {uiState.activeTab === "import" && (
        <div className="card">
          <h3>Импорт JSON</h3>
          <p className="instruction">
            Встроенные шаблоны лежат в <code>src/default-exam-tasks/task-9.json</code>,{" "}
            <code>task-10.json</code>, <code>task-11.json</code>.
          </p>
          <div className="actions-row">
            <button type="button" className="btn" onClick={onPickAllBuiltins}>
              Загрузить все встроенные наборы
            </button>
            {BUILTIN_EXAM_TASKS.map((builtin) => (
              <button
                key={builtin.id}
                type="button"
                className="btn ghost"
                onClick={() => onPickBuiltin(builtin.text, builtin.name)}
              >
                Загрузить: {builtin.name}
              </button>
            ))}
          </div>
          <p className="instruction">Поддерживается формат с массивом tasks, rows, answers, isUniform и correctRows.</p>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            className="file-input"
            onChange={onFileChanged}
          />

          {pendingImport && (
            <div className="exam-result-block">
              <p>Импортировано заданий: {pendingImport.importedTasks}</p>
              <p>Извлечено строк: {pendingImport.extractedRows}</p>
              <p>Извлечено элементов в пул: {pendingImport.extractedItems}</p>
              <p>Пропущено записей: {pendingImport.skippedRecords}</p>
              {pendingImport.errors.length > 0 && (
                <details>
                  <summary>Ошибки импорта ({pendingImport.errors.length})</summary>
                  <ul className="import-errors">
                    {pendingImport.errors.slice(0, 30).map((error, index) => (
                      <li key={`${error.taskIndex}_${error.rowIndex}_${index}`}>
                        task #{error.taskIndex + 1}
                        {typeof error.rowIndex === "number" ? `, row ${error.rowIndex + 1}` : ""}: {error.reason}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              <div className="actions-row">
                <button type="button" className="btn primary" onClick={() => applyImport("replace")}>
                  Заменить текущую базу
                </button>
                <button type="button" className="btn" onClick={() => applyImport("merge")}>
                  Добавить к текущей базе
                </button>
                <button type="button" className="btn ghost" onClick={() => setPendingImport(null)}>
                  Отмена
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {uiState.activeTab === "stats" && (
        <div className="card">
          <h3>Статистика ЕГЭ</h3>
          <div className="stats-grid">
            <div className="stat-box">
              <span>Решено готовых</span>
              <strong>{stats.solvedReadyCount}</strong>
            </div>
            <div className="stat-box">
              <span>Решено сгенерированных</span>
              <strong>{stats.solvedGeneratedCount}</strong>
            </div>
            <div className="stat-box">
              <span>Всего решений</span>
              <strong>{stats.totalSolved}</strong>
            </div>
            <div className="stat-box">
              <span>Полностью верно</span>
              <strong>{stats.accuracyPercent}%</strong>
            </div>
          </div>

          <div className="table-wrap">
            <table className="stats-table">
              <thead>
                <tr>
                  <th>Срез</th>
                  <th>Ошибки</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(stats.errorsByTaskType).map(([key, count]) => (
                  <tr key={`task_type_${key}`}>
                    <td>taskType {key}</td>
                    <td>{count}</td>
                  </tr>
                ))}
                {Object.entries(stats.errorsByTheme).map(([key, count]) => (
                  <tr key={`theme_${key}`}>
                    <td>Тема: {key}</td>
                    <td>{count}</td>
                  </tr>
                ))}
                {Object.entries(stats.errorsByRuleGroup).map(([key, count]) => (
                  <tr key={`group_${key}`}>
                    <td>ruleGroup: {key}</td>
                    <td>{count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h3 style={{ marginTop: 14 }}>Последние решения</h3>
          {stats.recentHistory.length === 0 ? (
            <p className="muted">История появится после первого решения.</p>
          ) : (
            <ul className="history-list">
              {stats.recentHistory.map((entry) => (
                <li key={entry.id}>
                  <span>
                    {entry.source === "ready" ? "Готовое" : "Сгенерированное"} / тип {entry.taskType}
                  </span>
                  <span>{entry.isFullyCorrect ? "Верно" : "С ошибками"}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
};

export const resetExamData = () => {
  localStorage.removeItem("exam.tasks");
  localStorage.removeItem("exam.rowPool");
  localStorage.removeItem("exam.itemPool");
  localStorage.removeItem("exam.generatedTasks");
  localStorage.removeItem("exam.history");
  localStorage.removeItem("exam.stats");
  localStorage.removeItem("exam.generatorSettings");
  localStorage.removeItem("exam.uiState");
  localStorage.removeItem("exam.generatedSignatures");
};
