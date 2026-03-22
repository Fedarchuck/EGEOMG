import type { ExamScoreResult, ExamTask } from "./types";
import { computeCorrectRows, computeRowUniform } from "./generator";

const uniqueSorted = (values: number[]): number[] => Array.from(new Set(values)).sort((a, b) => a - b);

export const scoreExamAnswer = (task: ExamTask, selectedRows: number[]): ExamScoreResult => {
  const selected = uniqueSorted(
    selectedRows.filter((rowIndex) => Number.isInteger(rowIndex) && rowIndex >= 0 && rowIndex < task.rows.length),
  );
  const correctRows = uniqueSorted(computeCorrectRows(task.rows));
  const selectedSet = new Set(selected);
  const correctSet = new Set(correctRows);

  const missedRows = correctRows.filter((rowIndex) => !selectedSet.has(rowIndex));
  const mistakenRows = selected.filter((rowIndex) => !correctSet.has(rowIndex));

  const rowScores = task.rows.map((row, rowIndex) => {
    const selectedNow = selectedSet.has(rowIndex);
    const correctNow = correctSet.has(rowIndex);
    return {
      rowIndex,
      selected: selectedNow,
      isCorrect: correctNow,
      missed: !selectedNow && correctNow,
      mistaken: selectedNow && !correctNow,
      letters: row.answers.map((answer) => answer.trim()),
      uniformByAnswers: computeRowUniform(row.answers),
    };
  });

  return {
    selectedRows: selected,
    correctRows,
    missedRows,
    mistakenRows,
    isFullyCorrect: missedRows.length === 0 && mistakenRows.length === 0,
    rowScores,
  };
};
