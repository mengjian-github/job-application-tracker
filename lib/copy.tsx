import { Fragment, type ReactNode } from "react";

/**
 * Renders approved copy strings, which may carry markdown-style inline
 * links: [label](/path). Everything else passes through as text.
 */
export function renderCopy(text: string, keyPrefix = ""): ReactNode {
  const parts: ReactNode[] = [];
  const pattern = /\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let i = 0;
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > last) parts.push(text.slice(last, match.index));
    const [, label, href] = match;
    parts.push(
      <a key={`${keyPrefix}l${i}`} href={href}>
        {label}
      </a>,
    );
    last = match.index + match[0].length;
    i += 1;
  }
  if (last < text.length) parts.push(text.slice(last));
  if (parts.length === 1 && typeof parts[0] === "string") return parts[0];
  return <Fragment>{parts}</Fragment>;
}
