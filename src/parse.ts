export type Token =
  | { kind: "text"; value: string; line: number }
  | { kind: "include"; name: string; line: number; indent: string };

const INCLUDE_PATTERN = /\{\{>\s*([A-Za-z0-9._/-]+)\s*\}\}/g;

function countNewlines(text: string): number {
  let total = 0;
  for (const char of text) {
    if (char === "\n") {
      total += 1;
    }
  }
  return total;
}

export function parseTemplate(source: string): Token[] {
  const tokens: Token[] = [];
  let cursor = 0;
  let line = 1;
  INCLUDE_PATTERN.lastIndex = 0;

  for (;;) {
    const match = INCLUDE_PATTERN.exec(source);
    if (match === null) {
      break;
    }
    const start = match.index;
    if (start > cursor) {
      const chunk = source.slice(cursor, start);
      tokens.push({ kind: "text", value: chunk, line });
      line += countNewlines(chunk);
    }
    const lineStart = source.lastIndexOf("\n", start - 1) + 1;
    const prefix = source.slice(lineStart, start);
    const indent = /^[ \t]*$/.test(prefix) ? prefix : "";
    tokens.push({ kind: "include", name: match[1], line, indent });
    line += countNewlines(match[0]);
    cursor = start + match[0].length;
  }

  if (cursor < source.length) {
    tokens.push({ kind: "text", value: source.slice(cursor), line });
  }

  return tokens;
}

export function countIncludes(tokens: Token[]): number {
  let total = 0;
  for (const token of tokens) {
    if (token.kind === "include") {
      total += 1;
    }
  }
  return total;
}
