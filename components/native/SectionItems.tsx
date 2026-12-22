import { renderCopy } from "@/lib/copy";

type Item = string | { title: string; body?: string };

export default function SectionItems({ items }: { items: Item[] }) {
  return (
    <ul className="jt-list">
      {items.map((raw, i) => {
        const item = typeof raw === "string" ? { title: raw, body: undefined } : raw;
        return (
          <li key={i}>
            <span className="jt-item-title">{renderCopy(item.title, `${i}-t`)}</span>
            {item.body ? (
              <span className="jt-item-body">
                {renderCopy(item.body, `${i}-`)}
              </span>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
