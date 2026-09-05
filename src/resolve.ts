import { existsSync, readFileSync } from "node:fs";
import { isAbsolute, join, normalize, relative, resolve } from "node:path";
import { parseTemplate } from "./parse.ts";

export type ResolveOptions = {
  partialsDir: string;
  maxDepth?: number;
  allowMissing?: boolean;
};

export type ResolveResult = {
  output: string;
  dependencies: string[];
  warnings: string[];
};

const DEFAULT_MAX_DEPTH = 12;

function isInside(root: string, candidate: string): boolean {
  const rel = relative(root, candidate);
  return rel !== "" && !rel.startsWith("..") && !isAbsolute(rel);
}

function partialPath(partialsDir: string, name: string): string {
  const withExtension = name.endsWith(".md") ? name : `${name}.md`;
  const target = normalize(join(partialsDir, withExtension));
  if (!isInside(partialsDir, target)) {
    throw new Error(`partial path escapes the partials directory: ${name}`);
  }
  return target;
}

function indentBlock(body: string, indent: string): string {
  if (indent === "" || body === "") {
    return body;
  }
  const lines = body.split("\n");
  for (let index = 1; index < lines.length; index += 1) {
    if (lines[index] !== "") {
      lines[index] = indent + lines[index];
    }
  }
  return lines.join("\n");
}

export function resolveTemplate(mainPath: string, options: ResolveOptions): ResolveResult {
  const root = resolve(options.partialsDir);
  const maxDepth = options.maxDepth ?? DEFAULT_MAX_DEPTH;
  const allowMissing = options.allowMissing ?? false;
  const dependencies = new Set<string>();
  const warnings: string[] = [];
  const stack: string[] = [];

  const walk = (filePath: string, depth: number): string => {
    if (depth > maxDepth) {
      throw new Error(`include depth limit ${maxDepth} exceeded at ${filePath}`);
    }
    const absolute = resolve(filePath);
    if (stack.includes(absolute)) {
      const trail = [...stack, absolute]
        .map((item) => relative(process.cwd(), item))
        .join(" -> ");
      throw new Error(`include cycle detected: ${trail}`);
    }
    stack.push(absolute);
    const tokens = parseTemplate(readFileSync(absolute, "utf8"));
    let output = "";
    for (const token of tokens) {
      if (token.kind === "text") {
        output += token.value;
        continue;
      }
      const target = partialPath(root, token.name);
      if (!existsSync(target)) {
        const message = `missing partial ${token.name} referenced at line ${token.line}`;
        if (!allowMissing) {
          throw new Error(message);
        }
        warnings.push(message);
        continue;
      }
      dependencies.add(target);
      output += indentBlock(walk(target, depth + 1), token.indent);
    }
    stack.pop();
    return output;
  };

  const output = walk(mainPath, 0);
  return {
    output,
    dependencies: [...dependencies].sort(),
    warnings,
  };
}
