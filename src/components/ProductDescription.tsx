import React from "react";

function renderInlineBold(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-text-editorial">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

/**
 * Renders product descriptions with clean paragraphs and bullet lists from simple markdown.
 */
export default function ProductDescription({ text }: { text?: string | null }) {
  if (!text) return null;

  const lines = text.split(/\r?\n/);
  const blocks: Array<
    | { type: "p"; text: string }
    | { type: "ul"; items: string[] }
  > = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (/^[-*•]\s+/.test(line)) {
      const content = line.replace(/^[-*•]\s+/, "");
      const last = blocks[blocks.length - 1];
      if (last && last.type === "ul") {
        last.items.push(content);
      } else {
        blocks.push({ type: "ul", items: [content] });
      }
    } else {
      blocks.push({ type: "p", text: line });
    }
  }

  return (
    <div className="space-y-space-sm font-body-md text-body-md text-text-muted leading-relaxed break-words">
      {blocks.map((block, idx) =>
        block.type === "ul" ? (
          <ul key={idx} className="space-y-1.5 pl-1">
            {block.items.map((item, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="text-primary-container font-bold leading-6 shrink-0">•</span>
                <span>{renderInlineBold(item)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p key={idx}>{renderInlineBold(block.text)}</p>
        )
      )}
    </div>
  );
}
