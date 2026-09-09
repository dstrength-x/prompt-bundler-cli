import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { countIncludes, parseTemplate } from "../src/parse.ts";
import { resolveTemplate } from "../src/resolve.ts";

function workspace(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), "pbundle-test-"));
  for (const [name, body] of Object.entries(files)) {
    const target = join(root, name);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, body, "utf8");
  }
  return root;
}

test("tokenizes include tags with line numbers", () => {
  const tokens = parseTemplate("# Title\n\n{{> header}}\nbody\n");
  assert.equal(countIncludes(tokens), 1);
  const include = tokens.find((token) => token.kind === "include");
  assert.ok(include !== undefined);
  if (include.kind === "include") {
    assert.equal(include.name, "header");
    assert.equal(include.line, 3);
    assert.equal(include.indent, "");
  }
});

test("resolves nested partials in order", () => {
  const root = workspace({
    "main.md": "{{> outer}}",
    "partials/outer.md": "start\n{{> inner}}\nend",
    "partials/inner.md": "middle",
  });
  const result = resolveTemplate(join(root, "main.md"), {
    partialsDir: join(root, "partials"),
  });
  assert.equal(result.output, "start\nmiddle\nend");
  assert.deepEqual(result.warnings, []);
});

test("keeps the indentation of included blocks", () => {
  const root = workspace({
    "main.md": "  {{> item}}",
    "partials/item.md": "one\ntwo",
  });
  const result = resolveTemplate(join(root, "main.md"), {
    partialsDir: join(root, "partials"),
  });
  assert.equal(result.output, "  one\n  two");
});

test("reports dependencies in sorted order", () => {
  const root = workspace({
    "main.md": "{{> b}} {{> a}}",
    "partials/a.md": "a",
    "partials/b.md": "b",
  });
  const result = resolveTemplate(join(root, "main.md"), {
    partialsDir: join(root, "partials"),
  });
  assert.equal(result.dependencies.length, 2);
  assert.ok(result.dependencies[0].endsWith("a.md"));
  assert.ok(result.dependencies[1].endsWith("b.md"));
});

test("throws on include cycles", () => {
  const root = workspace({
    "main.md": "{{> a}}",
    "partials/a.md": "{{> b}}",
    "partials/b.md": "{{> a}}",
  });
  assert.throws(
    () => resolveTemplate(join(root, "main.md"), { partialsDir: join(root, "partials") }),
    /cycle/,
  );
});

test("throws on missing partials unless allowed", () => {
  const root = workspace({ "main.md": "{{> ghost}}" });
  assert.throws(
    () => resolveTemplate(join(root, "main.md"), { partialsDir: join(root, "partials") }),
    /missing partial ghost/,
  );
  const result = resolveTemplate(join(root, "main.md"), {
    partialsDir: join(root, "partials"),
    allowMissing: true,
  });
  assert.equal(result.output, "");
  assert.equal(result.warnings.length, 1);
});

test("enforces the depth limit", () => {
  const root = workspace({
    "main.md": "{{> a}}",
    "partials/a.md": "{{> b}}",
    "partials/b.md": "{{> c}}",
    "partials/c.md": "leaf",
  });
  assert.throws(
    () =>
      resolveTemplate(join(root, "main.md"), {
        partialsDir: join(root, "partials"),
        maxDepth: 1,
      }),
    /depth limit 1/,
  );
});
