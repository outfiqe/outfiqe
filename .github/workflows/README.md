# CI / CD workflows

## Purpose

GitHub Actions pipeline for the monorepo. Every code change is verified on its pull request; `main`
is the release branch and the only thing that deploys to production.

## Structure

| File                       | Trigger                                                                        | What it owns                                                                                                                                                                                                                                                                                                      |
| -------------------------- | ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ci.yml`                   | `pull_request` (any base)                                                      | The core gate: lint & format, typecheck, build, unit tests, browser (Playwright) tests, integration tests, an API start-up check, Lighthouse. A first `changes` job skips all of them for a docs-only PR. A final `CI` job fans in on the required subset and is the status check the `outfiqe` ruleset requires. |
| `commit-messages.yml`      | `pull_request` (any base)                                                      | commitlint over the PR's `base..head` range. Skipped for the `dev -> main` release PR.                                                                                                                                                                                                                            |
| `coverage.yml`             | `pull_request` -> `main`, excluding docs-only diffs                            | Full `pnpm test:coverage` run with the 80% v8 thresholds. Non-blocking (`continue-on-error`).                                                                                                                                                                                                                     |
| `validate-branch.yml`      | `pull_request` (any base)                                                      | Branch-name convention + "only `dev` may PR into `main`".                                                                                                                                                                                                                                                         |
| `deploy.yml`               | `push` -> `main` touching backend paths, `workflow_dispatch`                   | Build the API image, push to GHCR, migrate and roll the droplet, wait for `/ready`.                                                                                                                                                                                                                               |
| `keepalive.yml`            | `schedule`, `workflow_dispatch`                                                | Pings `/ready` every few days so Supabase doesn't idle-sleep.                                                                                                                                                                                                                                                     |
| `publish-api-docs.yml`     | `push` -> `main` touching `apps/api/openapi/openapi.json`, `workflow_dispatch` | Tells `outfiqe/internal-docs` to rebuild and deploy ops.outfiqe.com, so the API tab always matches production. Needs the `DOCS_SYNC_TOKEN` secret (see below); without it the job only warns.                                                                                                                     |
| `refresh-api-examples.yml` | `workflow_dispatch` only (run it from the Actions tab)                         | Records fresh example responses from the API integration tests and opens or updates one PR, `chore/refresh-api-examples`, with the new `examples.json` and `openapi.json`. Needs the `API_EXAMPLES_PR_TOKENS` secret (see below).                                                                                 |

"Docs-only diffs" means every changed file matches `**/*.md`, `docs/**`, `LICENSE`, `.gitignore`,
or `.gitattributes`. A PR that touches one of those _and_ a code file runs the full `ci.yml` gate.

## Funnel

Feature work:

1. Branch off `dev` as `<type>/<kebab-description>`, open a PR into `dev`.
2. `ci.yml`, `commit-messages.yml`, and `validate-branch.yml` run against the PR. For a
   docs-only diff `ci.yml` skips the build and tests and passes `CI` in seconds. `coverage.yml` does not (it is `main`-only).
3. Merge to `dev`. The PR already proved the merge result, so no checks run on the push to `dev`.
4. When an API change should show new example responses on the API tab, start
   **Refresh API examples** from the Actions tab on `dev`. It opens a
   `chore(api): refresh api examples` PR; check its diff and merge it like any other PR.

Stacked work (a large feature split into PRs that each target the branch below):

1. Each PR in the stack runs the same `ci.yml`, `commit-messages.yml` and
   `validate-branch.yml` as a PR into `dev`, against the branch it targets. Every step is
   therefore proven on its own, not only the top of the stack.
2. A fix that every step needs goes on the bottom branch and is merged up through the stack.
   That way no PR depends on a fix that only lands in a later one.

Release:

1. Open the `dev -> main` promotion PR.
2. `ci.yml`, `commit-messages.yml`, `validate-branch.yml`, and now
   `coverage.yml` run against it.
3. Merge to `main`. If the merged diff touched any backend path, the push to `main` triggers
   `deploy.yml`, which deploys the merge commit to production. A purely frontend or docs release
   merges to `main` with no `deploy.yml` run at all -- `apps/web` / `apps/admin` ship through
   Vercel, not the droplet.

## Non-obvious rationale

**One event, one workflow run -- enforced at the trigger.** A given change is validated by exactly
the workflows its event needs. The one place `if:` guards are used is inside `ci.yml`, to skip the
build and tests for a docs-only PR (see "Docs-only PRs" below):

- `ci.yml` has **no `push` trigger**. If `push` listed any branch that also gets PRs, the same
  commit would run CI twice (once per event) under two different runs. PRs are the gate;
  `dev` and feature branches never start a push-triggered CI run. This is why the required
  check lives only under `pull_request`.
- `push` to `main` is left to `deploy.yml` alone. `main` only ever advances through the
  `dev -> main` promotion PR, which has already run the full `ci.yml` gate, so re-running CI on
  the merge commit would be the same change a second time. The trade-off (accepted): the deploy
  trusts the promotion PR's green run rather than re-verifying the exact merge commit. Use
  `workflow_dispatch` on `deploy.yml` to redeploy without a new push.
- `validate-branch.yml` reads the pull request's current base from the API instead of
  `github.base_ref`. A pull request added to a GitHub stack reports the stack trunk (`main`) as
  `base_ref`, which failed every stacked feature PR with "Only 'dev' can PR into 'main'". It falls
  back to `base_ref` if the lookup fails.
- `coverage.yml` runs on `pull_request` into `main` only. `validate-branch.yml` guarantees that
  is always the `dev -> main` promotion PR, so coverage gates the release without adding a
  skipped job to every feature PR's CI run. It stays non-blocking here, same as before.
  Run sequentially in one job it grew past its 50-minute limit (the API suite alone took 24 to
  40 minutes depending on the runner) and was cancelled with no coverage report. It is now a
  `coverage-run` matrix (API in 4 shards, web, admin, packages) so each leg finishes well inside
  30 minutes. The API shards write vitest blob reports; the final `Coverage gate` job merges them
  (`vitest --merge-reports --coverage`) and enforces the 80% thresholds on the merged result, so
  the thresholds and `coverage.include` are unchanged. Per-shard thresholds are zeroed on the CLI
  because a single shard only sees a quarter of the suite. `Coverage gate` stays `continue-on-error`
  and fails if any leg did not succeed.
- `commit-messages.yml` is skipped for the `dev -> main` release PR. Every commit on `dev` was
  already linted when its own PR merged, and a squash commit already on `dev` cannot be reworded
  without rewriting `dev`. A skipped job still reports a status, so nothing waits on it.
- `commit-messages.yml` and `coverage.yml` are separate files rather than `if:`-gated jobs inside
  `ci.yml` precisely so they never show up as permanently-"skipped" jobs on runs where they
  don't apply.
- `deploy.yml` builds and ships the **API** (Docker image + droplet). Its `push` trigger is
  `paths`-filtered to the API's full workspace dependency closure, so a frontend-only or
  docs-only change landing on `main` produces no `deploy.yml` run in the history at all -- not a
  skipped one. The paths list is: `apps/api/**`, `packages/types/**`, `packages/utils/**`,
  `packages/image-pipeline/**` (the three `@outfiqe/*` packages `apps/api` depends on, plus their
  own closure), `deploy/**` (the compose file and Caddyfile scp'd to the droplet), the root build
  inputs `package.json` / `pnpm-lock.yaml` / `pnpm-workspace.yaml` / `turbo.json` /
  `tsconfig.base.json`, and `deploy.yml` itself. **If you add an `@outfiqe/*` dependency to
  `apps/api` (or to one of those three packages), add its `packages/<name>/**` to this list**, or
  a backend-affecting release can merge to `main` without deploying. `workflow_dispatch` on
  `deploy.yml` is the escape hatch for any deploy the filter misses.

**API docs publish across two repos.** ops.outfiqe.com is built from the separate, private
`outfiqe/internal-docs` repo, which pulls `apps/api/openapi/openapi.json` from this repo's `main`
at build time. `publish-api-docs.yml` only sends it a `repository_dispatch`
(`api-spec-updated`); the build and the Cloudflare Pages deploy happen in that repo's own
`deploy.yml`. The default `GITHUB_TOKEN` can't reach another repo, so both sides use one
fine-grained token, `DOCS_SYNC_TOKEN`, stored as a secret in both repos. It's scoped to the
`outfiqe` org with access to only `outfiqe/outfiqe` (Contents: read) and `outfiqe/internal-docs`
(Contents: read and write, which `repository_dispatch` requires). When it expires, make a new one
with the same scopes and update the secret in both repos. It triggers on `main` only, so the
reference always describes what's running in production.

**API examples are refreshed by a PR, on demand.** The example responses on the API tab come from
`apps/api/openapi/examples.json`, which only a full run of the API integration tests can rebuild
(see `apps/api/src/testing/openapi/README.md`). That is too slow to run on a laptop, so
`refresh-api-examples.yml` does it in CI when someone starts it from the Actions tab.

It is manual on purpose. It first ran after every API merge to `dev`, but the integration tests
run in parallel and share data, so two runs with no API change still picked different sample
records (names, versions, flags, generated codes) and opened a few hundred lines of churn each
time. Running it when an endpoint's response really changed keeps every refresh PR worth
reviewing.

How a run works:

- Four `record` jobs run the integration tests split the same way as `ci.yml`, with
  `API_DOCS_TASK=record`, and each uploads its `recordings/*.jsonl`. A failing test only means
  fewer examples, so it warns instead of failing the job.
- One `merge` job downloads them into one folder (one subfolder per job, so file names can't
  collide), runs `openapi.docs-task.ts merge`, and stops if a full JWT or a bcrypt/argon2 hash
  appears in the diff. Redaction should already have removed them; this is a second check.
- It commits to the `chore/refresh-api-examples` branch and opens or updates the PR into `dev`.
  The rules block direct pushes to `dev`, so it has to be a PR.
- A PR opened with the default `GITHUB_TOKEN` never starts other workflows, so the required checks
  would never report and the PR could never merge. The workflow therefore uses
  `API_EXAMPLES_PR_TOKENS`, a fine-grained token for the `outfiqe` org with access to only
  `outfiqe/outfiqe` (Contents and Pull requests: read and write). It is kept separate from
  `DOCS_SYNC_TOKEN` so the docs repo never holds a token that can write to this one. When it
  expires, make a new one with the same settings and replace the secret's value.
- It duplicates `ci.yml`'s top-level `env:` block for the same reason `coverage.yml` does (see
  below). Keep it in sync too.

**Two required checks: `CI` and `Branch Naming`.** The `outfiqe` ruleset on `dev` and `main`
requires only these two. `CI` is a fan-in job at the end of `ci.yml` -- it `needs` `changes`,
`lint`, `audit`, `typecheck`, `build`, `unit`, `integration` and `api-boot`, and runs `if: always()`. When
code changed, it fails unless every one of them reported `success` (a `skipped` or `cancelled`
upstream job fails it too, so a skipped lint can't sneak a merge through). So requiring `CI`
already requires all of them. `browser` and `lighthouse` still run on every code PR but are not
required; `lighthouse` is `continue-on-error` regardless. To make a new job required, add it to
the `CI` job's `needs` list, not to the ruleset. If you rename the `CI` job, update the ruleset at
the same time, or PRs stop being mergeable.

**`audit` blocks a merge on any high or critical advisory.** It runs
`pnpm audit --audit-level=high` against the lockfile. The accepted trade-off: an advisory published
today can fail a pull request that never touched dependencies. Fix it by upgrading, or add a narrow
`overrides` entry in `pnpm-workspace.yaml` when a parent pins the old version. Moderate and low
advisories are reported but do not fail the job.

**Third-party actions are pinned to a commit SHA, not a tag.** A tag can be moved to new code; a
commit cannot, which matters most for the steps that receive the deploy SSH key. Dependabot opens
the PRs that move the pins forward.

**Dependabot (`.github/dependabot.yml`) opens weekly update PRs into `dev`.** GitHub reads that
file from the default branch, so it takes effect only once it reaches `main`. Its branch names and
commit messages do not follow this repo's conventions, so `validate-branch.yml` lets
`dependabot[bot]` branches into `dev` and commitlint ignores commits it signs off. Runs started by
Dependabot cannot read Actions secrets, so in `ci.yml` and `coverage.yml` every `CI_*` secret
falls back to the throwaway test value from `apps/api/.env.test.example`
(`secrets.CI_X || '<test value>'`). Those runs then build and test against the same disposable
Postgres and Redis services as everyone else instead of failing at `prisma generate` with an empty
`DATABASE_URL`. No Dependabot secrets are needed.

**`api-boot` starts the real API before anything merges.** It applies the migrations to an empty
Postgres, starts the API with the exact command the production image runs (`node --import tsx
--import ./src/instrument.ts src/index.ts`), and fails unless `/ready` answers within 90 seconds.
Tests load modules through Vitest, which is more forgiving than Node, so they cannot catch a module
that fails to load at startup. That happened once: the API imported a runtime value from
`@outfiqe/types`, every test passed, and production returned 502 until a fix was deployed. The
final `CI` job requires `api-boot`, so a PR that breaks startup cannot merge.

**Docs-only PRs skip the build inside `ci.yml`, never in a second workflow.** `ci.yml` runs on
every PR. Its first job, `changes`, lists the PR's files through the GitHub API and sets
`code=false` only when every one is documentation (the globs above). Every heavy job has
`if: needs.changes.outputs.code == 'true'`, so a docs-only PR skips them all, and the `CI` fan-in
passes because `code` is `false`. If the file list can't be read, `changes` fails and so does
`CI`, so an API hiccup can never let code through untested. `Branch Naming` comes from
`validate-branch.yml`, which runs on every PR.

This replaced a separate `ci-docs.yml` that posted its own instant `CI` check whenever a doc
changed. That was unsafe: on a PR that changed code _and_ a README, GitHub accepted the instant
`CI` and allowed the merge while the real tests were still running, which happened to #685 in
November 2026. With one workflow there is only ever one `CI` check per PR, and on a code PR it
only reports once every required job has finished.

**`coverage.yml` and `refresh-api-examples.yml` duplicate `ci.yml`'s top-level `env:` block.** Actions has no supported way to
share an `env:` map across workflow files (no YAML anchors, no `env` in composite actions that
survives into later job steps). The coverage run exercises the same integration + web/admin
suites as `ci.yml`, so it needs the same `CI_*` vars and secrets. Keep the two blocks in sync
when either changes; a divergence shows up as coverage-only test failures.
