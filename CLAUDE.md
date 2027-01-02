# CLAUDE.md

Finnish passphrase generator, live at [salasanaseppa.com](https://salasanaseppa.com). Random words from the Kotus wordlist plus a digit are turned into a short Finnish sentence by an LLM.

## Setup

- Node.js comes from [mise](https://mise.jdx.dev): run `mise install`, then prefix `node`, `npm` and `npx` with `mise exec --`
- `npm run check` runs typecheck, lint, Prettier and unit tests. It does not run `next build`, and neither does GitHub Actions. The Vercel preview deployment on each pull request does
- Merging to `main` deploys to production through Vercel
- Environment variables come from Vercel (`npm run vercel:env` writes `.env.local`). `npm run check` works without them, but generating passphrases needs `NEXT_PUBLIC_WORD_LIST_URL`

## How generation works

- `PasswordGenerator` picks the random parts, then the builder for `mode` in `app/passphrase/phrase-builder.ts` turns them into a phrase. To add a model, register it there
- `mode` defaults to `basic` (no AI). The batch script hardcodes `gpt-6-luna` and the CLI has it as its default
- The web page, MCP route and legacy `?ai=true` use the model, prompt and thinking level saved on `/admin/passphrases` instead of a `mode` (`app/passphrase/live-setup.ts`). They are in Global Config, separately for each environment. Until something is saved, or without `GLOBAL_CONFIG`, they use `gpt-6-luna` and the prompt in the code
- All models go through Vercel AI Gateway and share the prompt in `app/passphrase/ai/core.ts`, except `gpt-oss-120b` and a saved setup, which have their own
- The web app, MCP route and `/api/salasana` use the word list version chosen on `/admin`, with separate versions for each environment (`app/passphrase/word-list-versions.ts`). The files are in Vercel Blob and the choice is in Global Config, which is written with `VERCEL_ACCESS_TOKEN`. Without a chosen version or `GLOBAL_CONFIG` they use `NEXT_PUBLIC_WORD_LIST_URL`, which the CLI and batch script always use
- The first page load serves random lines from the file at `PREGENERATED_PASSPHRASES_URL` when that is set. Only later generations call the AI live
- `npm run cli:batch` produces that file's format: one passphrase per line, `-` between words, umlauts kept. Separator and umlaut settings are applied when a line is read
- `app/passphrase/login-passwords.ts` is another way to generate, for short login passwords that a managed Mac accepts. Each password has its own agent, which draws its words with a tool. Code checks the rules (`login-password-rules.ts`) and another model proofreads. `/admin/login-passwords` runs it with adjustable rules and optional proofreading, streams the steps and thinking of the agent, and saves nothing, and `npm run cli:mac` runs it with the default rules. Visitors don't get these. It reads `word-list/`, the original Kotus file, because it filters by word class
- `usePasswordGenerator`, `IndexedDbWordSource` and the wordlist worker are left over from client-side generation and nothing uses them

## Things to know

- `/api/salasana` (`app/(legacy)/`) keeps the old site's API working for existing callers: `{ "password": "..." }`, without AI unless `?ai=true`
- `npm run test:ai` makes real, paid model calls. It is the only automated test of prompt quality, so it is the one to run after changing the prompt or model in the code. It does not test a saved setup. `/admin/passphrases` compares a draft prompt with the live one on the same seed words, using any AI Gateway language model, a thinking level for each prompt and the same checks (`app/passphrase/ai/checks.ts`). On request it also has Claude Opus judge the Finnish (`app/admin/passphrases/judge.ts`)
- `CHANGELOG.md` is shown to users in the app, next to the version from `package.json`. Versions are `YYYY.minor.patch`
- UI text lives in both `messages/fi.json` and `messages/en.json`
- The Node.js major version is set in `.nvmrc`, `package.json` and `.github/workflows/ci.yml`
- Commit messages have no co-author lines
