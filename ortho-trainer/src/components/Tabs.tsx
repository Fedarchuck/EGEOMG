import type { TabKey } from "../types";

interface TabsProps {
  activeTab: TabKey;
  onChange: (tab: TabKey) => void;
}

const items: Array<{ key: TabKey; title: string }> = [
  { key: "today", title: "Сегодня" },
  { key: "all", title: "Все слова" },
  { key: "errors", title: "Ошибки" },
  { key: "import", title: "Импорт" },
  { key: "exam", title: "Задания ЕГЭ" },
];

export const Tabs = ({ activeTab, onChange }: TabsProps) => (
  <nav className="tabs">
    {items.map((item) => (
      <button
        key={item.key}
        type="button"
        className={`tab ${item.key === activeTab ? "active" : ""}`}
        onClick={() => onChange(item.key)}
      >
        {item.title}
      </button>
    ))}
  </nav>
);
