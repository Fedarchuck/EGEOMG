export interface BuiltinExamTaskSource {
  id: string;
  fileName: string;
  name: string;
  text: string;
  taskType: number | null;
}

const modules = import.meta.glob("../default-exam-tasks/*.json", {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;

const parseTaskTypeFromFileName = (fileName: string): number | null => {
  const match = fileName.match(/task-(\d+)\.json$/i);
  if (!match) {
    return null;
  }
  const value = Number(match[1]);
  return Number.isFinite(value) ? value : null;
};

export const BUILTIN_EXAM_TASKS: BuiltinExamTaskSource[] = Object.entries(modules)
  .map(([path, text]) => {
    const fileName = path.split("/").pop() ?? path;
    const taskType = parseTaskTypeFromFileName(fileName);
    const name = taskType ? `Задание ${taskType}` : fileName;
    return {
      id: path,
      fileName,
      name,
      text,
      taskType,
    };
  })
  .sort((a, b) => {
    const aType = a.taskType ?? Number.MAX_SAFE_INTEGER;
    const bType = b.taskType ?? Number.MAX_SAFE_INTEGER;
    if (aType !== bType) {
      return aType - bType;
    }
    return a.fileName.localeCompare(b.fileName);
  });

