import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { resolveTemplate } from "./resolve.ts";

export type CliIO = {
  out: (text: string) => void;
  err: (text: string) => void;
};

const USAGE = [
  "usage: pbundle <main.md> [options]",
  "",
  "options:",
  "  --partials <dir>   directory holding partial templates (default: partials)",
  "  --out <file>       write the bundle to a file instead of stdout",
  "  --max-depth <n>    include depth limit (default: 12)",
  "  --allow-missing    replace missing partials with an empty string",
  "  --list             print resolved dependency paths instead of the bundle",
  "  --help             show this message",
].join("\n");

export function run(argv: string[], io: CliIO): number {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        partials: { type: "string", default: "partials" },
        out: { type: "string" },
        "max-depth": { type: "string", default: "12" },
        "allow-missing": { type: "boolean", default: false },
        list: { type: "boolean", default: false },
        help: { type: "boolean", default: false },
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    io.err(`${message}\n`);
    io.err(`${USAGE}\n`);
    return 2;
  }

  const { values, positionals } = parsed;
  if (values.help) {
    io.out(`${USAGE}\n`);
    return 0;
  }
  if (positionals.length !== 1) {
    io.err("expected exactly one main template\n");
    io.err(`${USAGE}\n`);
    return 2;
  }

  const maxDepth = Number(values["max-depth"]);
  if (!Number.isInteger(maxDepth) || maxDepth < 1) {
    io.err("--max-depth must be a positive integer\n");
    return 2;
  }

  let result;
  try {
    result = resolveTemplate(positionals[0], {
      partialsDir: values.partials,
      maxDepth,
      allowMissing: values["allow-missing"],
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    io.err(`bundle failed: ${message}\n`);
    return 1;
  }

  for (const warning of result.warnings) {
    io.err(`warning: ${warning}\n`);
  }
  if (values.list) {
    io.out(result.dependencies.map((item) => `${item}\n`).join(""));
    return 0;
  }
  if (values.out) {
    writeFileSync(resolve(values.out), result.output, "utf8");
    io.err(`wrote ${result.output.length} bytes to ${values.out}\n`);
    return 0;
  }
  io.out(result.output);
  return 0;
}

export function main(): void {
  const code = run(process.argv.slice(2), {
    out: (text) => process.stdout.write(text),
    err: (text) => process.stderr.write(text),
  });
  process.exitCode = code;
}

const entry = process.argv[1];
if (entry !== undefined && import.meta.url === pathToFileURL(entry).href) {
  main();
}
