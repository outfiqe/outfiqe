# CLAUDE.md — Outfiqe

Outfiqe ships to real, public users. Treat every change as production code: build the full scope asked for, correctly and securely, in the first commit. The initial release has a scoped feature set, not a lower engineering bar.

## Priorities

When rules pull in different directions, resolve them in this order:

**correctness > consistency > simplicity > abstraction**

- **Existing code is the source of truth** for how things are done here. Before creating anything: `Graphify → existing implementation → reuse/extend → create only if necessary`.
- Correctness for the case at hand beats matching a nearby pattern. When the two conflict, say so and ask (see [When to ask vs. just do it](#when-to-ask-vs-just-do-it)).
- Keep changes focused on the task. Touch code outside its scope only when the task can't be done correctly without it, and call out why in your summary.

## Project overview

Outfiqe is a fashion platform: creators publish looks and products, users browse, like and follow them, and creators earn commissions. Admins run the platform through a separate admin app.

**Scale:** plan for a moderate, real-world user base, not viral traffic. Pagination, indexes and bounded queries are sound defaults here, not premature optimization.

### Layout

```
apps/
  api/      Express API
    src/modules/<module>/   one folder per domain module (see API)
    src/shared/             cross-module behavior: utils, middlewares, db/redis clients, socket server
    src/jobs/               the list of scheduled jobs; job logic lives in its owning module
    src/processes/          what each process starts: api, worker, scheduler, or all combined
    src/testing/            integration fixtures and the API docs generator
    openapi/                generated API reference; never edited by hand
  web/      User-facing app, features in src/features/<feature>/
  admin/    Admin app, features in src/features/<feature>/
packages/
  design-system/  UI primitives (Radix + class-variance-authority), exported from src/index.ts
  components/     Composed cross-app widgets (sidebar, shared record lists, brand pages)
  client/         API client + ApiClientError
  hooks/          Shared React hooks
  types/          Shared types
  utils/          Shared utilities
  error-boundary/ App-wide error boundary and its fallback
  image-pipeline/ Image processing queue and workers
```

**Who uses what:** `apps/web` serves shoppers, muses, brand accounts and riders. `apps/admin` serves Outfiqe staff, hub and delivery staff, and the brand workspace with its CRM. "Muse" is the word people read; the code says "creator".

### Load the skill for the app you are changing

This file holds the rules. The skills say which existing code to copy, step by step, with real examples.

| Working in                                  | Load                                                                           |
| ------------------------------------------- | ------------------------------------------------------------------------------ |
| `apps/api`                                  | `.claude/skills/api-architecture`                                              |
| `apps/web`                                  | `.claude/skills/web-architecture`                                              |
| `apps/admin`, including the brand workspace | `.claude/skills/admin-architecture`                                            |
| More than one app                           | each app's skill                                                               |
| A UI consistency audit of `apps/web`        | `.claude/skills/ui-consistency`                                                |
| `packages/*`                                | [Monorepo](#monorepo) below, plus the skill of every app that uses the package |

### Stack

| Area             | Technology                                                      |
| ---------------- | --------------------------------------------------------------- |
| Monorepo         | Turborepo, pnpm workspaces                                      |
| API              | Express, Zod, Prisma (raw SQL where Prisma can't express it)    |
| Cache and events | Redis (cache + Redis Streams), BullMQ behind the outbox         |
| Real-time        | Socket.IO                                                       |
| UI               | React, Radix primitives, class-variance-authority               |
| Logging          | Winston via `logger` + `describeError`                          |
| Testing          | Vitest (`unit` / `integration` projects), React Testing Library |
| Quality          | ESLint (single root `eslint.config.mjs`), commitlint            |

### Load-bearing infrastructure: use it, don't rebuild it

- **Auth** (`apps/api/src/modules/auth`): hashed passwords, short-lived JWT access tokens, and a DB-backed, hashed, TTL'd, rotating refresh-token store. Every protected route goes through `requireAuth` / `requireRole`. Authorization is enforced server-side, never only in the UI.
- **Outbox** (`apps/api/src/shared/outbox`): new features announce a change with `enqueueOutboxEvent(tx, …)` inside the same transaction as the change, so neither can happen without the other. A relay job passes the event to a BullMQ queue and the handler registered for its topic. Handlers can run twice, so they must be idempotent.
- **Domain events** (`apps/api/src/shared/events`): the older events stay on Redis Streams; don't move them, and don't add new ones there. Likes, follows, new looks, signups and other domain events travel over Redis Streams, never an in-process event emitter. Consumer groups ack on success, `XAUTOCLAIM` reclaims stuck messages, and after 5 failed attempts a message moves to a dead-letter stream. Delivery is at-least-once, so **every event handler must be idempotent**: a reclaimed message can run twice.
- **Real-time** (`apps/api/src/shared/socket`): Socket.IO with exponential backoff and jitter on reconnect.
- **Caching:** cache reads fail open. Catch, log via `logger` / `describeError`, then fall back to a live recompute. Follow the `cacheService` usage in `trending` and `creator-looks`.
- **Scheduled jobs:** `apps/api/src/jobs/` composes the `{ name, run, intervalMs }` / `{ name, run, nextRunAt }` entries that `src/processes/` hands to `startIntervalScheduler` / `startBoundaryScheduler` at boot. Never inline them in `index.ts` or a process file. Job logic stays in its owning module (e.g. `commission.lifecycle.ts`, `trending.service.ts`).

## Navigating the codebase: Graphify first

If `graphify-out/graph.json` exists, query Graphify **before** reading source files:

```bash
graphify query "<specific question>"   # default: locate code, find patterns, trace dependencies and data flow
graphify path "<A>" "<B>"              # relationship / data flow between two known files, modules or concepts
graphify explain "<concept>"           # focused understanding of one module or concept
```

- Use `graphify-out/wiki/index.md`, if present, for broad navigation.
- Don't read `GRAPH_REPORT.md`, walk large source trees, or run broad greps when a Graphify query can answer the question. Open only the files you need to implement or verify the change.

## Before you write code

1. Load the skill for each app you will touch (see the table above).
2. Open the two existing features most like the one you are building. Tell the user which one you copy and which files you will add or change.
3. Check the shared packages and `apps/api/src/shared` for every piece you need.
4. If an API request or response changes, list every place in `apps/web`, `apps/admin` and `packages` that uses it, and update them in the same change.

While you code, copy the style of that reference, even where you would do it differently. No new kind of folder, layer, library or wrapper without approval. If these instructions and the code disagree, tell the user instead of picking one quietly.

**Old and new patterns.** Some code still uses an older version of a pattern. Each skill lists the current one beside the old one. New code uses the current one. Leave old code as it is unless the task is to change it.

## Commands

```bash
pnpm test                                               # unit + integration for every app; CI runs this in the pull request
pnpm test:unit
pnpm test:integration                                   # needs DATABASE_URL, TEST_DATABASE_URL, REDIS_URL, JWT_SECRET (see .env.test)
turbo test --filter=...[HEAD^1]                         # changed packages + their dependents
pnpm --filter @outfiqe/<app> test                       # one app
pnpm --filter @outfiqe/<app> exec vitest run <file>     # one test file
pnpm --filter @outfiqe/<app> exec eslint .              # lint one app or package
pnpm --filter @outfiqe/<app> typecheck                  # typecheck one app or package that has the script
pnpm --filter @outfiqe/api docs:openapi                 # regenerate the API reference after an API change
graphify update .                                       # refresh the graph after code changes
```

Never run Vitest in watch mode in this environment. Always use `vitest run`, never bare `vitest`. Never run `test:coverage` locally without asking first: the CI coverage gate owns the 80% thresholds.

## Definition of done

Before you report a task as complete, go through these in order:

1. **Reread every change as a stranger would.** Any name, function or block that doesn't announce its purpose on its own is a defect. Fix it now (see [Readability](#readability-the-code-is-the-documentation)). Remove any comment that isn't [very important](#comments-only-when-very-important).
2. **Tests** for new or changed behavior are in the same change, and every new source file is added to its app's `coverage.include`.
3. **Lint and typecheck** the affected packages. Both must be clean with no suppressions. Report the real result.
4. **Tests run in the pull request's CI**, not on the developer's machine (see [Testing](#testing)). Until CI has passed, say "tests not run yet".
5. **Module README** is created or updated if the module is new or its structure or flow changed, and **`openapi.json`** is regenerated if the API changed (see [API reference docs](#api-reference-docs-update-them-with-every-api-change)).
6. **`graphify update .`** has been run.
7. **Your summary** names the existing file each new file mirrors, any tradeoff you accepted and any code you touched outside the task's scope.
8. **CI is green** before the change is merged. Never report a check as passed unless it ran and passed.

Steps 1 to 7 apply before committing. Step 8 applies before merging to dev, qa, staging or prod.

## When to ask vs. just do it

**Just do it.** These are the default, not extra scope, so don't ask permission:

- Move a helper or constant into `apps/api/src/shared/` once a second module needs it, and update every caller.
- Add to an existing shared package under `packages/` once a second app needs something.
- Build a missing reusable UI primitive into `packages/design-system` and export it.
- Add empty, loading and error states, failure paths for external dependencies, and edge-case handling.
- Add validation, rate limiting, abuse filtering, DB constraints, tests and README updates.
- Build a small missing piece that is a proportionate extension of what exists: a new field on an existing response, a small endpoint that composes existing services, or wiring two pieces together the way a sibling feature already does. Build the complete version, not half of it with the rest left as a follow-up.

**Stop and ask first.** Explain what exists, why it doesn't fit, and the realistic options with the one you recommend, so the user can pick a direction:

- An existing pattern looks similar but doesn't fit this case: a different behavior requirement, UX expectation or failure mode. Don't blindly carry over its tradeoff (e.g. silently hiding a section), and don't silently swap in your own alternative.
- Something genuinely new and large with no existing pattern, such as a new architectural layer, cross-cutting mechanism or abstraction. Show the closest existing example, suggest one option and wait.
- A new dependency.
- A new top-level package under `packages/`.
- The _shape_ of a fallback UX is a real product decision (e.g. hide a section vs. show a message). Whether a fallback exists at all is not a question; it always does.

## Production bar

- Never trade correctness, security or data integrity for speed. Build the full scope asked for rather than trimming it to fit a deadline, and don't ship known bugs with a plan to harden them later.
- Prefer a real DB constraint (unique index, foreign key, transaction) over a read-then-write check wherever one is available.
- Every public-facing write endpoint gets input validation and abuse/bot filtering. Anything a script could hammer gets rate limiting.
- Paginate collections, index what you filter and sort on, and never run unbounded queries or process full tables in memory.
- Never trust client input. Never expose secrets or sensitive internal data, and never commit `.env` files.
- If you accept a tradeoff, state it. Never make one silently.

These apply to every module you build by default, not only the ones a request calls out.

## Code style

### Readability: the code is the documentation

Comments are a rare exception, so names and structure must carry nearly all meaning. A reader with zero context, including you in six months, should be able to tell what the code does and why. When something needs explaining, work down this list and stop at the first step that solves it:

1. **Rename** the variable, function or type until it reads clearly. This solves most cases.
2. **Restructure:** extract a function, split a step, or name a constant so the intent is obvious from shape alone.
3. **Module README:** for module-level context, such as a non-obvious business rule, an architectural tradeoff, or why an approach was chosen.
4. **Inline comment:** only when the explanation is very important and has to sit on that exact line (see below).

This applies at every scale, from a one-letter loop variable to a module's file layout.

### Comments: only when very important

Default to no comments. Write one only when **all three** are true:

- Renaming and restructuring can't make the point clear.
- The point belongs to that exact line, not to the module, so a README would be too far away.
- A future reader who misses it would likely break something.

Typical cases that qualify:

- A workaround for a third-party bug or quirk, with a link to the issue.
- A deliberate choice that looks wrong but is correct, such as an ordering a race condition depends on or a security check that must not be removed.
- A regex or algorithm whose intent can't be named any clearer.

When you do write one, explain **why**, never what the code does, and keep it to one or two lines.

Never allowed:

- Comments that restate the code (`// increment counter`).
- JSDoc that repeats the signature.
- Commented-out code.
- `TODO` / `FIXME` notes. Follow-ups go in the module README or a tracked ticket, with enough context to act on later.
- Suppression directives (`eslint-disable*`, `@ts-ignore`, `@ts-expect-error`). Fix the cause instead, and if you genuinely can't, stop and ask.

When rereading your change (see [Definition of done](#definition-of-done)), check each comment against the three conditions above. If a comment fails any of them, delete it and rename or restructure the code instead.

### Module README.md

Every module and feature directory has one: `apps/api/src/modules/<module>/`, `apps/web/src/features/<feature>/`, `apps/admin/src/features/<feature>/`, and `packages/<package>/`. It covers:

- **Purpose:** what the module does, in a sentence or two.
- **Structure:** its files and what each one owns.
- **Funnel**, in both directions:
  - User-facing flow: what a person actually experiences, step by step.
  - Technical flow: the request/data path through the files (route → controller → service → repository → DB for an API module; component → hook → API client → backend for a web or admin feature).
- **Non-obvious rationale:** business rules, tradeoffs, gotchas and workarounds. Omit this section when there is nothing non-obvious to say; don't pad it.
- **Follow-ups:** open TODO-style items, if any.

Create or update it in the same change that creates the module or changes its structure or flow. A stale README is worse than none.

### Naming

| ❌ Avoid                                                                                        | ✅ Prefer                                                     | Rule                                             |
| ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------ |
| `data`, `item`, `items`, `temp`, `res`, `val`, `obj`, `payload`, `info`, `thing`, `list`, `arr` | `creatorLooks = await fetchCreatorLooks()`                    | Name the domain thing, not its shape             |
| `handleClick`, `handleChange` (when a component has several handlers)                           | `submitProfileForm`, `toggleFollowCreator`                    | Name handlers after the action                   |
| `process`, `handleData`, `doStuff`                                                              | `debounceSearchInput`, `mapToPublicCreator`                   | Verb + the subject it acts on                    |
| `flag`, `check`, `status`                                                                       | `isLoading`, `hasError`, `canSubmit`, `shouldRetry`           | Booleans read as a question or state             |
| `tagList`                                                                                       | `trendingTagIds`                                              | Collections are plural, named for contents       |
| `usr`, `crtr`                                                                                   | `user`, `creator`                                             | No invented abbreviations                        |
| `LIMIT`, `10`, bare `0` / `1` / `-1`                                                            | `MAX_FREE_LISTINGS`, `TOP_LEVEL_INDEX`, `NEXT_LEVEL_STEP`     | Name the rule or meaning, whatever the magnitude |
| `const result = await repo.like(...)` then `result.likeCount`                                   | `const { likeCount } = await creatorLookRepository.like(...)` | Destructure the fields you need                  |

- Established abbreviations are fine: `ctx`, `req`, `res`, `err` in Express handlers.
- A name that looks generic is fine when it's the library's own documented field: `payload` for a JWT payload, `info` for a Winston log object, `res` for an axios/fetch response, `data` from Zod `safeParse()` or the REST envelope. This never extends to your own domain objects.
- If you can't name something without a generic fallback, the abstraction is unclear. Reshape it before reaching for a vague name.

### TypeScript

- Never use `any`. Never use `as unknown as`. Avoid type assertions generally; narrow the value or fix the underlying type.
- Use `unknown` only at genuinely untrusted boundaries, and narrow or validate it before use.
- Prefer inference when the type is obvious. Types must represent the actual data; never force one to silence an error.
- Reuse existing types first. Prefer precise types, unions, generics and type guards.
- When a Zod schema defines a shape, derive the type with `z.infer` instead of declaring it a second time.
- A `switch` over a union ends in a `never` check, so adding a variant becomes a compile error instead of a silent fall-through:

  ```ts
  default: {
    const unhandledCommissionStatus: never = commission.status;
    throw new Error(`Unhandled commission status: ${unhandledCommissionStatus}`);
  }
  ```

### General

- Use arrow functions, not `function`, unless `function` is required: generators (`function*`), or a declaration whose call site relies on hoisting. When unsure whether hoisting matters, leave it as `function`.
- Destructure an object once its properties are accessed with dot notation two or more times in the same scope.
- Keep functions under about 60 lines. Past that, split into named steps in the order they run, keeping every write inside the same transaction. Exceptions, because splitting reads worse: a single SQL query, a single `switch`, a flat mapper, a declarative list, or an orchestrating function that already reads as a list of named steps. In a React component the limit covers the logic above its `return`.
- Keep lines within 100 characters (Prettier's `printWidth`). Imports, SQL text and single long strings are the exceptions.
- Use `date-fns` for date arithmetic and comparison in `apps/api` (`addDays`, `subDays`, `isPast`), not raw `Date.now() + ms`. Import each function from its subpath (`date-fns/addDays`), never the barrel.
- Money that people read is written `Rs. 100,000`: `Rs.`, a space, and commas every three digits, never lakh commas. Use `formatRupees` from `@outfiqe/utils` in every app and package, or `formatRupeeAmount` when translated text adds its own currency sign. Don't write another formatter or type `Rs` by hand.
- Use enums and named constants instead of repeated raw strings or magic values, including small literals (see Naming). A constant used in only one file stays in that file; don't give it a file of its own.
- Prefer simple, readable code over clever abstractions. Apply DRY where it pays off; avoid premature abstraction.
- Keep presentation, business logic and data access separate.
- Keep heavy data processing and business logic on the backend. The frontend stays light.

### Moving and splitting code safely

A move, split or rename changes structure only, never behavior:

- Move with `git mv` so history follows the file, and put nothing else in that commit: no logic change, no "while I'm here" fix.
- Rewrite every reference in the same commit: imports, lazy `import()`, `vi.mock` / `vi.importActual` paths, `coverage.include` entries, README file names, and plain-string paths such as the page-skeleton `sourceFiles` in `apps/admin`. A typecheck only catches the imports.
- Copy exact line ranges rather than retyping them. Before committing, confirm that every non-import line still exists and that a split test file has the same number of test cases as before.
- Rename only local things (a variable, parameter or private function) unless the task is about renaming an export.
- On Windows, lint-staged can fail with "The command line is too long" on a large move. Split it into smaller commits that each typecheck. Never use `--no-verify`.

## API (`apps/api`)

### Module structure

Each module in `apps/api/src/modules/<module>/` owns its local files:

| File                     | Owns                                                                                 |
| ------------------------ | ------------------------------------------------------------------------------------ |
| `<module>.routes.ts`     | Routes and their middleware (`requireAuth` / `requireRole`, validation, rate limits) |
| `<module>.controller.ts` | HTTP request in, response out                                                        |
| `<module>.service.ts`    | Business logic                                                                       |
| `<module>.repository.ts` | Database access                                                                      |
| `<module>.schemas.ts`    | Zod input schemas                                                                    |
| `<module>.types.ts`      | Module types                                                                         |
| `<module>.utils.ts`      | Pure module-only helpers: mappers (`toPublicX`), guards, formatters                  |
| `<module>.constants.ts`  | Structured constants: lookup maps, enum-keyed records                                |
| `<module>.guards.ts`     | Load-or-throw checks (`requireActiveLook`) that several parts of the module need     |
| `<module>.errors.ts`     | Errors the module throws in more than one place (`withdrawErrors.notFound()`)        |
| `README.md`              | See [Module README.md](#module-readmemd)                                             |

The full layout rules are in `apps/api/README.md`, and `modules/creator-looks/` is the reference for the folder layout. The `api-architecture` skill lists what to copy for each kind of task. In short:

- File names are kebab-case, `<name>.<layer>.ts` (`creator-look.service.ts`). Tests sit beside the file they cover.
- Every file reads in the same order: imports, constants, local types, private helpers, then one exported object (`<module>Service`, `<module>Repository`, `<module>Controller`).
- **Split a file into topic folders once it passes about 400 lines**, or earlier if it plainly holds more than one topic. Split by topic, not by layer: `<module>/<topic>/<topic>.service.ts`. Small modules stay flat. Name topic objects `<module><Topic><Layer>` (`creatorLookFeedService`).
- **The root object keeps working after a split.** `<module>Service` and `<module>Repository` keep their names and methods and spread in each topic object, so a split never changes a caller. The module's own controller uses the root object. Another module may import the root object or a topic's service or repository directly (`logistics/rider-pay/rider-pay.repository.js`). Inside the module, a topic service calls its own topic repository directly.
- **A topic file never imports the root object**, or anything defined in the root file. The root imports every topic, so that cycle crashes at runtime. Put what two topics share in its own file at the module root: `<module>.guards.ts`, `<module>.query-helpers.ts`, `<module>.utils.ts`, `<module>.constants.ts`, or a named concern such as `auth.tokens.ts`.
- Shared integration-test setup goes in `src/testing/integration/<module>-fixtures.ts`.
- For a long flow, copy `orders/checkout/`: the orchestrating function reads as a list of steps (`checkout.lines.ts` → `checkout.pricing.ts` → `checkout.attribution.ts` → `checkout.settlement.ts` → `checkout.commit.ts` → `checkout.after-commit.ts`), and every write stays in one transaction.

- The moment a second module needs the same helper or constant, verbatim or nearly so, move it to `apps/api/src/shared/` (`shared/utils`, `shared/middlewares`, `shared/types`, `shared/constants`, …), behind its own `#alias/*` in `package.json`, and update every module to import it. Never keep copies.
- `src/shared/` holds behavior: utilities, the db and redis clients, middleware, the socket server. `#types/*` and `#constants/*` hold pure declarations (enums, type shapes, no runtime logic), alongside `#config/*` and `#generated/*`.

### REST

- Use resource-oriented URLs and the correct HTTP methods and status codes.
- Status codes come from `HTTP_STATUS` in `#constants/http.constants.js`, never a bare number or a per-file copy. A name that says why a status is used is fine: `const CART_EMPTY_STATUS = HTTP_STATUS.BAD_REQUEST`.
- Validate every input against the module's Zod schemas.
- Responses use the existing `{ success, message, data }` envelope, and errors stay consistent.
- Paginate and filter collections, and test the boundary values of every cursor and limit. Build pages with `buildCursorPage` from `#lib/pagination.utils.js`. A new search parameter is called `q`.
- Follow existing API conventions; don't invent a new pattern when one exists.

### API reference docs: update them with every API change

`apps/api/openapi/openapi.json` is the reference for every `/api` endpoint. It is generated from the running app and powers the API tab on ops.outfiqe.com. See `apps/api/src/testing/openapi/README.md`.

- **Any change to a route, guard, request schema, controller handler name or module README in `apps/api` ships with the regenerated `openapi.json` in the same commit.** The pre-commit hook does this when the Docker test containers can run. If it only warns, run `pnpm --filter @outfiqe/api docs:openapi` yourself before pushing.
- CI fails when the file doesn't match the code. Fix that by regenerating. Never hand-edit `openapi.json` or `examples.json`, and never skip the test.
- A new middleware that limits who can call an endpoint is labelled with `describeRouteHandler` (`#lib/route-docs.utils.js`), and `openapi.access.ts` must know how to describe it.
- Refresh example responses with `pnpm --filter @outfiqe/api docs:record` after adding endpoints or changing response shapes. It runs the whole integration suite. Check the `examples.json` diff for anything sensitive before committing.
- Publishing is automatic once the file reaches `main`. Don't deploy it by hand.

### Database queries

Do filtering, exclusion, joins and aggregation in the query itself. Don't fetch rows and then reshape them in application code with `.map` / `.filter` / `.reduce`, or build id lists to feed into a second query. In order of preference:

1. Prisma `where` / `select` / `orderBy`.
2. Raw SQL, when Prisma genuinely can't express it (computed-value ordering, window functions). See `listTrendingIds` in `creator-looks/feed/trending-tab.repository.ts` and `fetchTrendingTags` in `creator-looks/trending/hashtag-trending.repository.ts`.
3. Application code, only when the logic isn't a database concern at all (merging separate data sources, display formatting).

This is about where the work happens, not premature tuning, so it applies from the first commit.

Prisma calls live in the repository, not in the service. A service opens the transaction and passes `tx` to repository methods, which take `client: DbClient = prisma`.

### Errors and failure isolation

- Anything that reaches a client (an `AppError`, a response body, rendered UI text) carries a short, safe, generic message: never a stack trace, a Prisma/DB error object or its `.message`, an internal file path, or SQL. Log the full original error server-side with `logger` + `describeError`. Dev-time bootstrap errors that never reach a client are exempt.
- Every read from an external dependency (DB, Redis, third-party API, another service) has a considered failure path. Non-critical dependencies fail open: log, degrade, and let the request succeed rather than propagating an unguarded throw (see Caching above).
- Handle edge cases while building, not as a follow-up: zero results, a single result, the first-ever record (no history to compute a baseline from), partial records, concurrent writes, and pagination boundaries.

### Authentication and session security

These rules apply to every way of signing in, including any future provider. They follow the OWASP ASVS and Top 10; name the relevant chapter when you add or review auth code.

- **Passwords:** hash with argon2id, never a fast hash or reversible encryption. Prefer length over composition rules, and check new passwords against the breached-password list without sending the password itself.
- **Login abuse:** rate limit per IP and per account, back off or lock after repeated failures, and add a bot challenge past the threshold.
- **Refresh tokens:** rotate on every use. A replayed old token revokes the whole token family.
- **Revocation:** a password change, a password reset and "sign out everywhere" all end every other session of that user.
- **Cookies:** a cookie carrying a refresh token is `httpOnly`, `Secure` outside local development, and `SameSite=Lax` or `Strict`.
- **CSRF:** every state-changing endpoint that relies on a cookie has CSRF protection.
- **Emailed links and codes:** random, short-lived, single-use, and cancelled when a newer one is sent.
- **No account enumeration:** sign-in, sign-up and reset responses never reveal whether an account exists, through text, status code or timing.
- **Social login:** authorization code with PKCE, handled on the server, so client secrets never reach a browser. Verify Google ID tokens fully, and trust a Facebook identity only from a server-to-server call with `appsecret_proof`. Reject an email the provider reports as unverified. Never link to an existing account on a matching email alone; require proof of ownership.
- **One session type:** every sign-in path issues the same access and refresh tokens through the same code.
- **Transport:** HTTPS and HSTS outside local development, and `frame-ancestors` limits on auth pages.
- **Audit log:** record sign-in, sign-up, password change, lockout and sign-out-everywhere with account, outcome, time and IP. Never log a password, token or reset link.

## Frontend (`apps/web`, `apps/admin`)

### Feature structure

Every feature in `src/features/<feature>/` uses the same layer folders in both apps, and only the ones it needs:

| Folder        | Holds                                                                        |
| ------------- | ---------------------------------------------------------------------------- |
| `api/`        | `<feature>Api.ts` (`apiClient` calls), `<feature>Schemas.ts` (Zod responses) |
| `components/` | Pages, sections and modals, one PascalCase component per file                |
| `hooks/`      | One hook per file (`useInfiniteOrders.ts`), never a shared `hooks.ts`        |
| `schemas/`    | Form validation schemas (`couponForm.schema.ts`)                             |
| `constants/`  | Named values, labels, lookup maps, query keys                                |
| `utils/`      | Pure helpers with no React                                                   |
| `types/`      | Shared type shapes                                                           |

- Web features may also have `context/` (React providers) and `testing/` (shared fixtures).
- `README.md`, and `index.ts` when other features import from it, stay at the feature root. Nothing else is loose there. Tests sit beside the file they cover.
- One feature may import from another through its `index.ts` or by a direct path. Both are fine.
- Component files are PascalCase and everything else is camelCase. A component never lives in an `index.tsx`.
- **Large features get kebab-case topic folders** with the same layer folders inside (`crm/billing/components/`). Code shared by several topics stays in the feature root's own layer folders. Copy `crm` and `gamification` in admin, or `creator-dashboard`, `outfit-build` and `pwa` in web. The full rules are under "Feature layout" in each app's README.
- **Split a component file past about 300 to 400 lines** into the pieces it already has: each section, card, modal or group of form fields becomes its own component, labels go to `constants/`, and formatters and form mapping go to `utils/`. The page then reads as a list of its sections, as in `tag-reviews/components/TagReviewMetricsPage.tsx`.

### Components

- **Reuse before you create. Never introduce a new UI component or pattern when one already exists.** Inconsistent design hurts the experience of customers and brands. Before building any screen, find the existing screen, row, card, filter, empty state or dialog that does the same job, in either app, and use it. If it lives in one app and a second one needs it, move it to a shared package and use it in both. If it almost fits, extend it. A genuinely new component needs approval first.
- **One thing, one design.** The same record (a product, order, discount, return, sale, tag review or pickup location) looks and reads the same everywhere it appears. The brand workspace (`apps/admin`) and the brand account on the main site (`apps/web`) share `packages/components/src/brand-dashboard`; change it there, never in one app only. Foundation brand features stay available in both places. A row that stands for a record opens that record's detail.
- **Design system first.** Before writing a raw `<button>`, `<select>`, `<input type="checkbox">`, dropdown or modal, check `@outfiqe/design-system` (`packages/design-system/src/index.ts`: `Button`, `Input`, `Modal`, `MultiSelect`, `FormBanner`, `Skeleton`, `Toast`, …).
- If a reusable primitive is missing (e.g. `Select`, `Checkbox`), build it in `packages/design-system` as a Radix primitive with `class-variance-authority` variants, matching `button.tsx` / `modal.tsx`, and export it from `src/index.ts`. A raw HTML element is only right for bespoke, one-off chrome that matches an established local pattern, such as an overlay icon-button on a photo thumbnail (`PostActionsMenu`, `BrandProductActionsMenu`).
- Prefer small, focused, composable components, and reuse existing components and hooks.
- Avoid unnecessary `useEffect` and duplicated derived state.
- Keep business and API logic out of presentation components: component → hook → API client → backend.
- Give every query key a name in the feature's `constants/`, and write changes with `useApiMutation` from `@outfiqe/hooks` so they refresh the right queries.
- Extract logic only at a meaningful responsibility or reuse boundary.
- Give every clickable element that isn't a link or a design system `Button` an explicit `cursor-pointer` class, including full-row and full-card click targets. Browsers don't add it to a `<button>`.

### States

- Every list, feed, rail, table and search result has explicit loading, empty and error states. "No items" never renders as a bare blank area. Follow the existing empty-state conventions rather than inventing copy or layout per feature.
- API failures arrive as `ApiClientError` from `packages/client`.

### Accessibility

User-facing UI must be accessible:

- Prefer semantic HTML over unnecessary ARIA.
- All interactions work from the keyboard, with visible focus.
- Forms and errors have accessible labels.
- Heading hierarchy is logical.
- Images have meaningful alt text.
- Loading and error states are accessible, not only visual.

### SEO

For public, searchable pages (lower priority for authenticated UI):

- Semantic HTML, correct titles and headings, meta descriptions.
- Canonical, crawlable URLs and internal linking.
- Image alt text, and structured data where appropriate.
- SSR or pre-rendering where applicable.

## Monorepo

- Respect workspace boundaries and dependency direction. Apps import packages; a package never imports an app, and apps never import each other. No circular dependencies.
- A change in `packages/*` reaches every app that uses it. Find those uses first, keep existing exports working or update every caller in the same change, and export new code from the package's `src/index.ts`.
- Check the shared packages before writing a local implementation.
- When something is used, or will obviously be needed, by a second app, put it in the matching existing package and import it everywhere. No app-local copies, and no need to ask.
- Keep app-specific code local. Shared packages are not dumping grounds.
- A new top-level package under `packages/` needs approval first.
- Linting is unified: every app and package runs `eslint .` against the root `eslint.config.mjs`. Extend that config; never add a per-app linter (e.g. oxlint) or a local ESLint config.

## Testing

Every change that adds or modifies behavior ships with tests in the same commit.

| Kind        | What                                                                | Where / how                                                                                    |
| ----------- | ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Unit        | Pure functions, services, hooks, utils in isolation                 | `*.test.ts(x)` next to the source; `vitest run --project unit`                                 |
| Integration | Real DB and Redis, not mocked                                       | `*.integration.test.ts`; `vitest run --project integration`                                    |
| Component   | Web/admin components rendered and driven with React Testing Library | In the `unit` project under `jsdom` (`apps/web/src/testing/setup.ts` and the admin equivalent) |

- **Coverage:** 80% lines, functions, branches and statements, enforced per app by `coverage.thresholds` in each `vitest.config.ts`. Coverage is measured only against each app's `coverage.include` allowlist, so make sure every new file is covered there, or the threshold check will silently pass on unrelated files. Prefer a folder pattern (`src/features/addresses/**/*.{ts,tsx}`) to a single path.
- **Reference tests** to copy patterns from: `apps/api/src/shared/utils/*.test.ts`, `apps/web/src/components/ProductGridSkeleton.test.tsx`, `apps/admin/src/components/Logo.test.tsx`.

### While iterating

- **The full suite runs in the pull request's CI, never on a developer's machine.** The same goes for the API integration suite.
- Write the tests in the same change as the code, and say "tests not run yet" until CI has run them.
- If you need a quick check while iterating, run only the test files you changed (`vitest run <file>`), unit tests first, once per logical chunk of edits.
- After a CI failure, read the log, fix the cause, and rerun only the failing files if you need to confirm it.
- Trust Turborepo's cache. Don't pass `--force` or clear it unless a result looks stale or wrong.
- A green CI run is the mandatory final gate (see [Definition of done](#definition-of-done)).

## Git

- Never commit directly to `main`. Branch first.
- Branch names are `<type>/<short-kebab-case-description>`, where `<type>` is one of the commitlint `type-enum` values: `feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `build`, `ci`, `perf`, `style`, `revert`. No personal or username branches. See README "Code Quality & Commits" for the full convention.
- Commit messages follow Conventional Commits, enforced by commitlint (`commitlint.config.js`), with an optional scope from `commitlint.scopes.cjs`.
- Keep PRs reviewable: one logical change per PR. Around 500 changed lines is a signal to split.
- **No AI attribution anywhere.** Commit messages, PR titles and descriptions, PR and review comments, issues, and code must never credit or mention an AI tool: no `Co-Authored-By: Claude` (or any AI) trailer, no "Generated with Claude Code" line, no 🤖 badge, no session links. This applies to every agent and sub-agent you spawn, so repeat it in their briefs. When squash-merging, check the merge message for co-author lines carried over from branch commits and remove them.

## Database migrations and releases

A push to `main` deploys production, and the deploy runs `prisma migrate deploy` against the production database automatically (`.github/workflows/deploy.yml`) before the new API starts. A migration that fails there can leave production half-migrated. So:

- **Never push to, merge into, or open a release PR against `main` yourself**, and never run migrations or data scripts against production or any shared database. Prepare the change and stop; a person does the release.
- **Warn prominently whenever a change contains a migration.** In the summary of the task, the PR description and any release discussion, put a clearly marked warning at the top, not buried in a list:

  > ⚠️ **DATABASE MIGRATION:** this change alters the database and runs automatically on production when it reaches `main`. Test it on a copy of production data before releasing.

  Name each migration and what it does, and call out the risky operations explicitly: dropping or renaming columns or tables, new `NOT NULL` columns or constraints on existing tables, unique indexes, enum changes, data backfills or rewrites, and anything that locks a large table.

- **Copy-of-production test:** once production holds real user data, every migration must be run on a recent copy of production (or a staging database restored from it) before it is released, and the result checked. CI only runs migrations on empty databases, which cannot reveal conflicts with existing rows. Remind the user of this before any release that includes migrations, and ask whether it has been done; do not treat a green CI as proof the migration is safe on real data.
- Until production has real user data, say so in the warning ("no real data yet, so this check is not needed for this release") rather than silently skipping it.
