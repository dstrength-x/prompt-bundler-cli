# prompt-bundler-cli

A small bundler for prompt templates. It reads a main Markdown file, resolves
`{{> name}}` include tags against a partials directory, and writes one flat
document. Cycles, missing partials, and excessive nesting are reported as
errors.

Partial names resolve inside the partials directory, so `{{> shared/head}}`
reads `partials/shared/head.md`.

```
node --experimental-strip-types src/cli.ts main.md --partials partials --out bundle.md
```

Exit codes: 0 on success, 1 when a template cannot be resolved, 2 for usage
errors. Dependencies can be listed with `--list`.

Source: https://github.com/dstrength-x/prompt-bundler-cli
