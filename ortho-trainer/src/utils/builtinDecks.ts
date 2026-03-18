import type { BuiltinDeck } from "../types";

const modules = import.meta.glob("../default-decks/*.txt", {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;

const byFileName = Object.entries(modules).reduce<Record<string, { id: string; text: string }>>(
  (acc, [path, text]) => {
    const fileName = path.split("/").pop() ?? path;
    acc[fileName] = { id: path, text };
    return acc;
  },
  {},
);

const taskFiles = [
  { fileName: "task-1.txt", name: "Задание 1", taskId: "task1" },
  { fileName: "task-2.txt", name: "Задание 2", taskId: "task2" },
  { fileName: "task-3.txt", name: "Задание 3", taskId: "task3" },
  { fileName: "task-4.txt", name: "Задание 4", taskId: "task4" },
];

export const BUILTIN_DECKS: BuiltinDeck[] = taskFiles
  .filter((item) => Boolean(byFileName[item.fileName]))
  .map((item) => ({
    id: byFileName[item.fileName].id,
    text: byFileName[item.fileName].text,
    name: item.name,
    taskId: item.taskId,
  }));
