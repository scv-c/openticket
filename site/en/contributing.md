# For contributors

To change or add to Open ticket, change the spec first, then the tests, and the code last. This page covers the source of this repository, the tool itself. The files inside a board folder, `openticket/`, are in "Where is my data?" in [FAQ and troubleshooting](faq.md).

## Order of changes

The [spec](https://github.com/scv-c/openticket/blob/main/docs/specs/en/data-spec.md) defines the files and messages that the screens, the server and the commands share, so a change starts there, goes into the tests next, and only then into the code.

## Running the tests

Run `npm test` before you send anything. It runs with `node --test` on Node 24. The same tests run on GitHub when you push or open a PR.

```bash
npm test
```

## No dependencies

Please don't add dependencies: Open ticket has none and is meant to stay that way.

## Layers of the source

| Where | What it handles |
|---|---|
| `src/core/` | Rules: dates, levels, statuses, notice decisions, request counts, event envelopes, picking where work goes. Knows nothing of files, HTTP or the command line |
| `src/store/` | Storage: folder layout, the ticket and comment file format, atomic writes, appending history, locks |
| `src/server/` | HTTP: addresses, the live stream to the screens (SSE), waiting, the list of waiters |
| `src/cli/` | Command line: arguments, output, drawing, finding the server, writing directly when there is no server |
| `src/i18n.js` · `src/i18n/` | Command text: one file per language |
| `web/` | The screens: static files with no build step. They know only the addresses and the JSON |
| `skills/openticket/` | Instructions for the AI (`SKILL.md`, `references/`, and the English version in `en/`). They know only the command names and output |
| `test/` | `node:test`. The source file's name plus `.test.js` |

Dependencies point one way: server and cli use core and store. core is pure functions that call nothing.

## Screen text in two languages

Screen text is in `web/i18n/ko.js` and `web/i18n/en.js`, and command text in `src/i18n/ko.js` and `src/i18n/en.js`. Both languages must have the same keys, and the tests (`test/web-i18n.test.js`, `test/i18n.test.js`) check it.

## The skill

`init` copies the version in the board's language into the project's `.claude/skills/openticket/`. The Korean version is `skills/openticket/`, and the English version is `skills/openticket/en/`. `evals/`, and `en/` inside the Korean version, aren't copied. The tests (`test/skill-size.test.js`) check the size limits of the skill's description and body.

## Spec version

The spec version lives in three places: the top of the spec, `spec` in `config.json`, and `spec` in the server's answers and in `--json` output. Adding a field, an event type or an error code keeps the version; renaming, changing a meaning or removing a field raises it by one.

## Seeing the screens

Run this in the repository to create a demo board in `demo/openticket` and start its server. Then open <http://127.0.0.1:4519> in your browser.

```bash
npm run demo
```

## Editing these docs

These docs live in the repository as one Markdown file per page, in `site/en/` (English) and `site/ko/` (Korean). Change both together. The pages use only headings, subheadings, paragraphs, numbered steps, tables, command blocks, "Good to know" boxes and image placeholders; anything else stops the build.

`npm run site` builds the static pages into `_site/`, and pushing to main publishes them to GitHub Pages. `node scripts/site-figures.js` remakes the figures and images by starting the real screens on temporary boards. It needs Chrome.

```bash
npm run site
```

## License

Copyright © 2026 scv-c

The code is Apache-2.0. The UI uses [Pretendard 1.3.9](https://github.com/orioncactus/pretendard), and the font files in `web/fonts/` are licensed under the SIL Open Font License 1.1. This project's code license does not apply to them.
