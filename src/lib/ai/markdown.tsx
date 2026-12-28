// Safe Markdown subset renderer with zero raw HTML and strict link allow-listing.
// Allows headings (## / ###), paragraphs, bullet lists, numbered lists, fenced code blocks,
// **bold**, `inline code`, and [text](url) only when url is https:// or an internal / path.
import type { ReactNode } from "react";

export function isSafeHref(href: string): boolean {
  const h = href.trim();
  if (!h) return false;
  if (h.startsWith("/") && !h.startsWith("//")) return true;
  try {
    const u = new URL(h);
    return u.protocol === "https:";
  } catch {
    return false;
  }
}

export interface MdBlock {
  kind: "h2" | "h3" | "p" | "ul" | "ol" | "code";
  text?: string;
  items?: string[];
}

export function parseSafeMarkdown(input: string): MdBlock[] {
  const lines = input.replace(/\r\n/g, "\n").split("\n");
  const blocks: MdBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    if (/^```/.test(line.trim())) {
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i].trim())) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      blocks.push({ kind: "code", text: codeLines.join("\n") });
      continue;
    }
    if (!line.trim()) {
      i++;
      continue;
    }
    const h3 = /^###\s+(.+)$/.exec(line);
    if (h3) {
      blocks.push({ kind: "h3", text: h3[1].trim() });
      i++;
      continue;
    }
    const h2 = /^#{1,2}\s+(.+)$/.exec(line);
    if (h2) {
      blocks.push({ kind: "h2", text: h2[1].trim() });
      i++;
      continue;
    }
    if (/^[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^[-*]\s+/, "").trim());
        i++;
      }
      blocks.push({ kind: "ul", items });
      continue;
    }
    if (/^\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\d+\.\s+/, "").trim());
        i++;
      }
      blocks.push({ kind: "ol", items });
      continue;
    }
    const para: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^```/.test(lines[i].trim()) &&
      !/^#{1,3}\s+/.test(lines[i]) &&
      !/^[-*]\s+/.test(lines[i]) &&
      !/^\d+\.\s+/.test(lines[i])
    ) {
      para.push(lines[i].trim());
      i++;
    }
    if (para.length) blocks.push({ kind: "p", text: para.join(" ") });
  }
  return blocks;
}

const INLINE_RE = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const parts = text.split(INLINE_RE);
  return parts.map((part, idx) => {
    const key = `${keyPrefix}-${idx}`;
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={key} className="font-semibold text-fg">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code key={key} className="rounded bg-paper-3 px-1 py-0.5 font-mono text-[0.88em] text-fg">
          {part.slice(1, -1)}
        </code>
      );
    }
    const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
    if (linkMatch) {
      const [, label, href] = linkMatch;
      if (isSafeHref(href)) {
        const external = href.trim().startsWith("https://");
        return (
          <a
            key={key}
            href={href.trim()}
            target={external ? "_blank" : undefined}
            rel={external ? "noopener noreferrer" : undefined}
            className="font-medium text-blue-t underline underline-offset-2 hover:text-accent-hi"
          >
            {label}
          </a>
        );
      }
      return <span key={key}>{label}</span>;
    }
    return <span key={key}>{part}</span>;
  });
}

export function renderSafe(markdown: string, className = "space-y-2.5 text-sm leading-relaxed text-soft"): ReactNode {
  const blocks = parseSafeMarkdown(markdown);
  return (
    <div className={className}>
      {blocks.map((b, i) => {
        if (b.kind === "h2") return <h3 key={i} className="font-display pt-1 text-base font-bold text-fg">{renderInline(b.text ?? "", `h2-${i}`)}</h3>;
        if (b.kind === "h3") return <h4 key={i} className="pt-1 text-sm font-semibold text-fg">{renderInline(b.text ?? "", `h3-${i}`)}</h4>;
        if (b.kind === "code") {
          return (
            <pre key={i} className="overflow-x-auto rounded-lg bg-[var(--code-well)] p-3 font-mono text-xs text-[var(--term-fg)]">
              <code>{b.text}</code>
            </pre>
          );
        }
        if (b.kind === "ul") {
          return (
            <ul key={i} className="list-disc space-y-1 pl-5">
              {(b.items ?? []).map((it, j) => (
                <li key={j}>{renderInline(it, `ul-${i}-${j}`)}</li>
              ))}
            </ul>
          );
        }
        if (b.kind === "ol") {
          return (
            <ol key={i} className="list-decimal space-y-1 pl-5">
              {(b.items ?? []).map((it, j) => (
                <li key={j}>{renderInline(it, `ol-${i}-${j}`)}</li>
              ))}
            </ol>
          );
        }
        return <p key={i}>{renderInline(b.text ?? "", `p-${i}`)}</p>;
      })}
    </div>
  );
}
