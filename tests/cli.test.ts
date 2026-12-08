import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { run } from "../src/cli.ts";

type Captured = {
  code: number;
  out: string;
  err: string;
};

function invoke(argv: string[]): Captured {
  const out: string[] = [];
  const err: string[] = [];
  const code = run(argv, {
    out: (text) => out.push(text),
    err: (text) => err.push(text),
  });
  return { code, out: out.join(""), err: err.join("") };
}

function workspace(): string {
  const root = mkdtempSync(join(tmpdir(), "pbundle-cli-"));
  mkdirSync(join(root, "partials"), { recursive: true });
  writeFileSync(join(root, "main.md"), "# Intro\n\n{{> greet}}", "utf8");
  writeFileSync(join(root, "partials", "greet.md"), "hello from a partial", "utf8");
  return root;
}

test("prints the bundle to stdout", () => {
  const root = workspace();
  const result = invoke([join(root, "main.md"), "--partials", join(root, "partials")]);
  assert.equal(result.code, 0);
  assert.equal(result.out, "# Intro\n\nhello from a partial");
  assert.equal(result.err, "");
});

test("lists dependencies with --list", () => {
  const root = workspace();
  const result = invoke([
    join(root, "main.md"),
    "--partials",
    join(root, "partials"),
    "--list",
  ]);
  assert.equal(result.code, 0);
  assert.ok(result.out.trimEnd().endsWith("greet.md"));
});

test("writes the bundle to a file with --out", () => {
  const root = workspace();
  const target = join(root, "bundle.md");
  const result = invoke([
    join(root, "main.md"),
    "--partials",
    join(root, "partials"),
    "--out",
    target,
  ]);
  assert.equal(result.code, 0);
  assert.equal(readFileSync(target, "utf8"), "# Intro\n\nhello from a partial");
});

test("fails with exit code one on a missing partial", () => {
  const root = mkdtempSync(join(tmpdir(), "pbundle-cli-"));
  writeFileSync(join(root, "main.md"), "{{> ghost}}", "utf8");
  const result = invoke([join(root, "main.md"), "--partials", join(root, "partials")]);
  assert.equal(result.code, 1);
  assert.match(result.err, /missing partial ghost/);
});

test("replaces missing partials with --allow-missing", () => {
  const root = mkdtempSync(join(tmpdir(), "pbundle-cli-"));
  writeFileSync(join(root, "main.md"), "before {{> ghost}} after", "utf8");
  const result = invoke([
    join(root, "main.md"),
    "--partials",
    join(root, "partials"),
    "--allow-missing",
  ]);
  assert.equal(result.code, 0);
  assert.equal(result.out, "before  after");
  assert.match(result.err, /warning: missing partial ghost/);
});

test("rejects unknown flags with exit code two", () => {
  const result = invoke(["main.md", "--nope"]);
  assert.equal(result.code, 2);
  assert.match(result.err, /usage:/);
});
