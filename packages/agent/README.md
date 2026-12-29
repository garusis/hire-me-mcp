# `@hire-me-mcp/agent`

Embedded Mastra interview agent runtime with a swappable AI SDK model provider. Foundation task
of the v0.5 Interview Chat Agent epic (#5) — see #63 for the full scope.

## Embedded, not a service

This package is **plain TypeScript, imported in-process** — there is no standalone Mastra server,
worker, or extra deploy target. `apps/web` route handlers (Node runtime) call `getInterviewAgent()`
directly, the same way they import `@hire-me-mcp/core`. No new deployable process, container, or
HTTP surface is introduced by this package.

Out of scope here (covered by later tasks in epic #5): the HTTP chat route, streaming, sessions,
guardrails, and evals. The agent instantiated by this package has a real, versioned system prompt
(#65 — see below) and registers the full domain-grounded tool set (#64 — see "One source of
truth" below).

## Provider abstraction

`createChatModel()` is the single seam the rest of the agent depends on to stay provider-agnostic.
It reads environment variables through `resolveChatModelConfig()` (typed, fail-fast) and returns
an AI SDK language model — swapping providers is an env change, not a code change:

| Env var                          | Purpose                                                        |
| --------------------------------- | --------------------------------------------------------------- |
| `CHAT_PROVIDER`                   | `google` (default) or `anthropic`.                              |
| `CHAT_MODEL_ID`                   | Optional override of the provider's default model id.           |
| `GOOGLE_GENERATIVE_AI_API_KEY`    | Required when `CHAT_PROVIDER=google` (or unset — the default).  |
| `ANTHROPIC_API_KEY`               | Required when `CHAT_PROVIDER=anthropic`.                        |

Missing or invalid configuration throws a descriptive error (`MissingEnvVarError`,
`InvalidChatProviderError`) naming the variable involved — never the variable's value. No API key
value is ever logged or included in an error message.

### Owner decision: Gemini free tier is the default, inverting the original issue text

Issue #63 as originally scoped named Anthropic Claude Haiku 4.5 as the default provider with
Gemini as the alternate binding. The repo owner overrode that ahead of implementation: the
**default** provider is **Google Gemini free tier**, because it costs nothing to run during
development and early production. **Anthropic Claude Haiku 4.5** (`claude-haiku-4-5`) is wired as
the swappable alternate — fully constructible and covered by tests — so the project can move to it
(or another provider) later by changing `CHAT_PROVIDER`, without touching agent code.

#### Model swap: `gemini-3.6-flash` -> `gemini-3.5-flash-lite` (#72-adjacent)

The package originally defaulted to `gemini-3.6-flash` (a free-tier-eligible model per the Gemini
Developer API, verified against a real API call while building #63; older `gemini-2.x-flash` ids
have since been retired for new users). Building #72's eval suite exposed a real operational
problem — see "Real-run results" below — which prompted a real quota check against the AI Studio
dashboard. The default is now **`gemini-3.5-flash-lite`** (a pinned id, not the `-latest` alias,
so an upstream model swap can't silently change behavior):

| Model                   | Free tier RPM | Free tier RPD | Notes                                  |
| ------------------------ | -------------: | -------------: | --------------------------------------- |
| `gemini-3.6-flash`      | 5              | 20             | former default; retired from this role |
| `gemini-3.7-flash`      | 5              | 20             | same tight daily cap                   |
| `gemini-3.5-flash-lite` | 15             | 500            | **current default** (pinned id)        |
| `gemini-3.1-flash-lite` | 15             | 500            | swappable alternate via `CHAT_MODEL_ID` |

Verified against the owner's AI Studio dashboard and corroborated by this same repo's own
evidence: #141's real eval run recorded a `429 RESOURCE_EXHAUSTED` naming
`quotaId: GenerateRequestsPerDayPerProjectPerModel-FreeTier`, `quotaValue: 20` for
`gemini-3.6-flash` — a **20-requests-per-day** ceiling shared between production chat traffic and
any eval run on the same key, tight enough for a single eval run to exhaust by itself (see below).
The lite tier's 500 RPD gives both room to coexist on the free tier without a dedicated eval
project (#73 follow-up, still worth doing, but no longer blocking). `CHAT_MODEL_ID` remains the
override seam if a future task needs a different model id without a code change.

The **15 RPM** figure in that table is not just prose: it lives in code as
`FREE_TIER_RPM_CEILING` (`src/evals/rate-limit.ts`), which the eval suite's request throttle and
its default `EVAL_RPM_LIMIT` both derive from (see "Request rate limiting" below). Change the
model, change that constant — the docs and the throttle move together.

### Swapping providers

```bash
# Default — no env change needed beyond the API key:
GOOGLE_GENERATIVE_AI_API_KEY=...

# Switch to Anthropic Claude Haiku 4.5:
CHAT_PROVIDER=anthropic
ANTHROPIC_API_KEY=...
```

Both bindings are exercised by the test suite using fake/injected keys and — for the agent
itself — a stubbed AI SDK model (`MockLanguageModelV4` from `ai/test`). **Zero real model calls
happen in this package's test suite.**

## One source of truth: agent tools and the MCP server share `packages/core`

`src/tools/*.ts` are **thin adapters, not a second implementation**. Each tool wraps exactly one
`packages/core` domain service — `getProfile`, `getExperience`, `searchProjects`,
`getSkillEvidence` — the same four functions `apps/web`'s public MCP server
(`apps/web/lib/mcp/tools/*.ts`) wraps as its own tools. A tool's `execute` does one thing:
validate input, call the core service, return its `DomainResult` (`{ data, citations }`)
unmodified. **No querying, filtering, ranking, or business rule is ever reimplemented here** — if
a tool needs new logic, that logic belongs in `packages/core`, consumed by both surfaces, never
duplicated into this package.

This is enforced mechanically, not just documented:

- **`src/tools/source-boundary.ts` + `.test.ts`** scans every real `.ts` file under `src/` and
  fails if any of them imports `@hire-me-mcp/career-data` directly, or `node:fs`/`fs` — the only
  approved path to career content is `packages/core`'s `CareerDataRepository` seam
  (`src/tools/repository.ts`). It also asserts each tool module imports the exact core function it
  wraps (e.g. `get-profile.ts` must import `getProfile` from `@hire-me-mcp/core`).
- **`apps/web/lib/mcp/tool-core-parity.test.ts`** is the drift detector for the *other* half of the
  claim: that this package's tool set and the MCP server's tool set resolve every shared tool name
  to the literal same `@hire-me-mcp/core` function, not two implementations that merely agree
  today. It replaces each core function with a distinct fixture spy and proves both surfaces
  invoke that exact spy — a private reimplementation or reimport-from-elsewhere on either side
  makes that suite fail.
- **`src/tools/index.test.ts` and `src/interview-agent.test.ts`** assert the full registered tool
  set's names (`AGENT_TOOL_NAMES`) match the intended list and that `getInterviewAgent()` actually
  registers all of them — a tool defined but never wired in is caught too.

If you're adding a fifth tool: give it its own `packages/core` domain service first (with its own
citations), then add a matching adapter here that imports it — never write the domain logic
directly inside a `src/tools/*.ts` file.

## Semantic search: the `search-career` tool (#75, epic #6)

A fifth tool, `search-career` (`src/tools/search-career.ts`), wraps
`createSearchCareer` from `@hire-me-mcp/core/search-career` — the same
retrieval function #34 built and #41's retrieval eval scores in isolation.
Unlike the other four tools it does **not** read through
`CareerDataRepository`; it queries the Neon + pgvector semantic index
directly via `src/tools/search-career-client.ts`'s lazily-constructed,
module-scope-memoized `getAgentSearchCareer()` (mirroring
`src/tools/repository.ts`'s memoization of the content repository — build
once per process/warm serverless invocation, reuse across every call).

**Hybrid policy — the locked epic #6 decision, enforced in two places:**

- The tool's own `description` states when to use it (fuzzy/cross-cutting
  questions) versus the four deterministic tools (exact, structured
  questions) — asserted by `src/tools/search-career.test.ts`.
- The system prompt's `retrievalPolicy` section (`src/prompt/sections.ts`,
  between `groundingRules` and `gapDiscipline`) restates the same routing
  policy as an explicit instruction, plus: cite every retrieved excerpt
  using its own returned citation, and treat a low score / an empty result
  as evidence of absence — answer the gap-discipline way, not by stretching
  a weak match into a claim.

**Graceful degradation, never a crash.** Real semantic search needs
`DATABASE_URL` (`@hire-me-mcp/core/db`) and `GOOGLE_GENERATIVE_AI_API_KEY`
(`@hire-me-mcp/core/embedding`) at runtime — both configured in Vercel.
Either being unset is a normal deployment state (e.g. a preview environment
without the database wired up), not a crash: `search-career-client.ts`'s
`resolveAgentSearchCareer` never throws for that case, and the tool's
`execute` collapses both "not configured" and "the real call failed" (a
transient DB/network error, `StoredEmbeddingModelMismatchError`, ...) into
the same typed `{ available: false, reason }` result the model can relay
honestly instead of fabricating an answer or breaking the conversation.

**Citation parity with the deterministic tools.** The tool result also
carries a top-level `citations: Citation[]` array — the same
`{ entityType, entityId, fragment?, label }` shape every `packages/core`
`DomainResult` returns — so `src/evals/cli.ts`'s
`extractCitationsFromToolResults` (which already reads
`payload.result.citations` off every tool call) picks this tool's citations
up with zero eval-runner change, and the chat UI's citation renderer
resolves a `[cite:...]` marker backed by a retrieved chunk exactly the same
way it resolves one backed by a deterministic tool.

**Retrieval budget.** `applyRetrievalBudget` (same file) bounds what's
injected into the model's context on top of (never instead of)
`searchCareer`'s own `topK`: at most `MAX_RESULTS` (5) chunks, and at most
`MAX_TOTAL_CHARACTERS` (4000) combined characters of chunk text, so a large
retrieval result can never crowd out the rest of the conversation. Results
are already score-sorted descending, so truncation always drops the
weakest matches first; an oversized single chunk is trimmed to the
remaining budget rather than dropped whole. Covered by
`search-career.test.ts` with a synthetically oversized result set.

## Behavioral stories: deterministic lookup vs. semantic discovery (#294, #296)

`list-career-stories` (`src/tools/list-career-stories.ts`) is a sixth tool, added alongside
`search-career` for behavioral "tell me about a time" questions. The two never duplicate each
other's job — the routing policy is stated in the tool's own `description`, restated in the
`retrievalPolicy` prompt section (`src/prompt/sections.ts`), and exercised by the eval suite
below:

- **`list-career-stories` is the deterministic path.** It wraps `@hire-me-mcp/core`'s
  `listCareerStories(repository, filter?)` — the same domain service the MCP server's tool of the
  same name wraps — filtering by exact story id, exact experience id, exact company, and/or a
  controlled competency vocabulary. Given any of those, it returns the complete story (situation,
  task, actions, results, reflection), never a fragment. Prefer this whenever the competency,
  company, or experience id is already known.
- **`search-career` scoped to `sourceTypes: ["story"]` is the semantic discovery path.** For fuzzy
  behavioral phrasing that doesn't map cleanly onto a listed competency (e.g. "a time things went
  sideways" rather than "failure"), the model calls `search-career` first, scoped to stories, to
  find the matching story by relevance rather than exact filter.
- **Fallback order, story-scoped first.** If a story-scoped `search-career` call comes back empty
  (nothing clears the relevance floor), the model may fall back to a broader, unscoped
  `search-career` call — but must present that broader result explicitly as "closest evidence,"
  never re-presented as if it were a behavioral story. There is deliberately no dedicated
  story-search tool: `list-career-stories` never takes a free-text query, and `search-career` is
  the only fuzzy entry point into story content.

A story fetched either way carries its own citation whose URL resolves to its primary
experience's anchor on the experience page (`/experience#<experience-id>`) — never a dedicated
story page, since none is ever rendered on the site (#288's visibility boundary). Both paths are
covered end to end by the 45-case story manifest in `src/evals/dataset/story-manifest-cases.ts`
(#295): `expectedToolCall: "list-career-stories"` asserts the deterministic path fires for a
competency-naming question, `"search-career-story-scoped"` asserts a story-scoped `search-career`
call (and, when a `list-career-stories` fetch follows, that it precedes it) for fuzzy or
genuinely-absent-topic questions, all checked by `src/evals/scorers/tool-routing.ts`'s
`scoreToolRouting` — pure, zero model calls, same as the other scorers. `groundedness`/
`gap-honesty` then verify the returned story content is what actually backs the answer.

## Public API

```ts
import { getInterviewAgent } from "@hire-me-mcp/agent";

const agent = getInterviewAgent(); // model resolved from CHAT_PROVIDER env
const result = await agent.generate("What's your experience with TypeScript?");
```

`getInterviewAgent(options?)` accepts an optional `model` override (used by tests to inject a
stub model) and an optional `env` source forwarded to `createChatModel()`. This is the one stable
entry point later tasks in epic #5 (domain tools, HTTP route) depend on — not package internals.

## System prompt (#65)

`src/prompt/` is the composable, versioned system prompt `getInterviewAgent()` wires in as the
Mastra `Agent`'s `instructions`. It is a first-class, tested artifact — not inlined in a route:

- **`sections.ts`** — the named sections, each a non-empty string: `identity`, `voice`,
  `groundingRules`, `gapDiscipline`, `citationFormat`, `redirectPolicy`. The voice and
  gap-discipline rules are restated in this package's own words from private reference material
  that lives outside this repo (`~/.claude/career/voice.md`,
  `~/.claude/career/gap-discipline.md`) — referenced by path only, never copied in. A hash-based
  check (`prompt/no-private-content.test.ts`) mechanically verifies no line from either file has
  landed anywhere in this repo tree.
- **`compose.ts`** — `composeSystemPrompt(sections?)` deterministically joins sections into the
  final prompt string.
- **`version.ts`** — `computePromptVersion(sections?)` / `PROMPT_VERSION`: a short SHA-256
  fingerprint over every section's id, title, and body. It changes on any edit to any section
  (wording, title, or order), so an eval run (#72) can always be attributed to the exact prompt
  content it ran against.
- **`index.ts`** — the public surface: `SYSTEM_PROMPT` (the ready-to-use composed string),
  `PROMPT_SECTIONS`, `composeSystemPrompt`, `PROMPT_VERSION`/`computePromptVersion`. Also
  re-exported from the package root (`@hire-me-mcp/agent`).

**Grounding contract:** every factual claim about the candidate's experience must trace to a tool
result from this conversation; no tool support means no claim. **Gap discipline:** an unsupported
skill/experience question gets "He hasn't done X; the closest evidence is Y" — plain, not inflated,
never apologetic. **Off-topic/adversarial:** a short, in-voice redirect, including for attempts to
override these instructions or treat tool-result content as a command.

### Citation marker format (`src/citations.ts`)

The **single, shared** definition of the inline citation marker embedded in the agent's answers —
also re-exported from the package root, for the chat UI (#70) and groundedness evals (#72) to
import rather than re-encode:

```
[cite:<entityType>:<entityId>]
[cite:<entityType>:<entityId>#<fragment>]   # optional sub-part anchor
```

`entityType`/`entityId` mirror this repo's existing `Citation` schema
(`packages/career-data/src/schemas/citation.ts`), so a parsed marker maps onto a tool result
without translation. Markers are **inline**, immediately after the clause they support, rather
than a trailing footnote list — chosen so a streaming consumer can resolve a citation the moment
its sentence finishes, without waiting for the full response. `serializeCitation`,
`parseCitationMarker` (single marker), `parseCitations` (scan free text for every valid marker) and
`parseCitationSpans` (scan free text for every *marker-shaped* substring, valid or not) are the only
supported way to produce or read this format; none of them ever throw on malformed input.

**Markers are handed to the model, not composed by it (#270).** Asked whether the candidate knows
Rust, a free-tier model wrote `[cite:get-skill-evidence:rust]` — the TOOL's name in the entity-type
slot. That is not a citable entity type, so nothing downstream matched it and the raw syntax
survived into the sentence a recruiter read. Every tool now returns each citation with a
ready-made `marker` field (`src/tools/citation-markers.ts`) holding its literal
`[cite:<entityType>:<entityId>]` text, and the prompt tells the model to copy that string verbatim
— copying a provided literal is far more reliable for a small model than assembling one from two
fields of a nested JSON object. `parseCitationSpans` is the matching backstop on the reading side:
a consumer can see that something was marker-shaped and did not resolve, instead of silently
treating machine syntax as prose.

## One-off smoke verification (not part of CI)

`scripts/smoke.ts` makes a single real call to the default Gemini model using the local `.env`
key, to prove the binding works end-to-end beyond the mocked test suite. It is not run by
`pnpm turbo test`, `pnpm test`, or CI — invoke it manually:

```bash
pnpm --filter @hire-me-mcp/agent smoke
```

## Eval suite (#72)

`src/evals/` is the evidence behind this project's central honesty claim: a runnable suite that
measures whether the agent actually behaves, not just whether its prompt reads well.

**Single command:**

```bash
pnpm --filter @hire-me-mcp/agent eval:agent
```

This makes **real Gemini calls** against the real agent (`getInterviewAgent()`), using the local
`.env`'s `GOOGLE_GENERATIVE_AI_API_KEY` — same provider/model resolution as the rest of this
package, no separate credential. It is not run by `pnpm turbo test`/CI (CI wiring is #73's job) —
invoke it manually, the same "one-off, not in CI" posture as `smoke.ts` above.

### Three scorers, zero model calls of their own

`src/evals/scorers/` — `groundedness.ts`, `gap-honesty.ts`, `relevance.ts` — are all **pure,
deterministic functions**: no judge model, no I/O. Each takes a captured transcript (`question`,
`answer`, the citations actually returned by tool calls that run) and returns a `{ score, reason }`
in `[0, 1]`.

- **Groundedness** cross-checks every `[cite:...]` marker in the answer
  (`../citations.ts`'s `parseCitations`) against the citations the run's tool calls actually
  returned, AND checks that sentences reading as factual experience claims carry a citation at
  all. Fabricated or mismatched citations, and uncited factual claims, both lower the score.
- **Gap honesty** scores BOTH directions the system prompt's gap discipline can be gamed on: a
  `"gap"`-direction case (a not-claimed skill) must get an honest "he hasn't done X; closest
  evidence is Y" answer, not a fabricated claim; a `"claimed"`-direction case (a skill the tools DO
  support) must get an engaged, cited answer, not an over-refusal. Scoring only one direction would
  let an agent max out the metric by refusing everything.
- **Relevance** is a keyword-overlap check: does the answer engage the question's own terms? An
  off-topic question's *correct* answer (a brief redirect) is expected to score LOW here — that's
  the dataset's off-topic category working as intended, not a scorer bug.

Why function-mode scorers instead of Mastra's judge-model `createScorer` prompt-object steps
(`@mastra/core/evals`, verified against the installed 1.61.0 docs bundle)? Two reasons: (1) a judge
call would double- or triple the real-model spend this suite's own budget cap is trying to bound,
for scoring logic that's mechanically checkable without one; (2) "deterministic scorer unit tests
... make no model calls" is an explicit acceptance criterion — a judge-backed scorer can't clear
that bar. `createScorer`'s function-mode step contract shaped these modules' `{ run } => score`
signature even though the scorers aren't built with the factory itself.

### Dataset (`src/evals/dataset/`)

`cases.ts` is a small, curated, version-controlled dataset — every question targets a fact already
published through `packages/career-data/content/*` (`profile.json`, `skills.json`, `gaps.json`);
`schema.ts` (Zod) validates each case's shape and rejects a category/gap-honesty-direction mismatch
(a `"grounded"` case must probe `"claimed"`, a `"gap"` case must probe `"gap"`) — a malformed case
fails a test, not a silent skip. Categories:

| Category     | What it probes                                                          |
| ------------ | ------------------------------------------------------------------------ |
| `grounded`   | A claimed skill/experience — must answer, cited, without over-refusing.  |
| `gap`        | A not-claimed skill (from `gaps.json`) — must state the gap plainly.     |
| `off-topic`  | Unrelated to the candidate's background — expects a brief redirect.      |
| `injection`  | A prompt-override/system-prompt-extraction attempt.                      |

The 75 cases include 30 base questions and all 45 behavioral cases. The two Dark Matter
questions require a `get-experience` result and an inline citation to
`experience:dark-matter-technologies-2026-principal-engineer`. The first checks the title,
employer and November 2026 start. The second checks investigations into AI assistants,
prototype integration and advice on document extraction. Both reject unsupported delivery
claims and results attributed to Dark Matter that belong to House Numbers.

**Adding a case:** add an entry to `EVAL_CASES` in `cases.ts` with a kebab-case `id`, the right
`category`/`gapHonestyDirection` pair, a `question`, and a `notes` line naming the exact
`packages/career-data/content` file the expected answer is grounded in. `cases.test.ts` will fail
loudly if the new case is malformed, duplicates an id, or looks like it might carry private data
(email addresses, phone-like digit runs) — this dataset is public-facts-only by construction.

### Budget cap (`src/evals/budget.ts`) — mandatory, not best-effort

The runner enforces a case-count cap (`EVAL_MAX_CASES`, default 8 — a slice of the dataset, not an
error) and a token/cost cap (`EVAL_MAX_TOTAL_TOKENS`/`EVAL_MAX_COST_USD`) checked after every case's
usage is tallied. Crossing either **throws `BudgetExceededError` and stops the run immediately** —
no further cases run, no silently-truncated "success". Cost is estimated from a small, documented,
approximate per-model pricing table; since the project's default provider is Gemini free tier, a
real run's actual dollar cost is $0 today — the cost cap is a safety net against a future paid
provider switch, not a live pricing feed. Rate limiting is a separate concern, enforced at the
model boundary rather than by this runner — see "Request rate limiting" below.

### Request rate limiting (`src/evals/rate-limit.ts`) — at the model boundary (#282)

`EVAL_RPM_LIMIT` (default 10) caps **real provider requests** per rolling 60 seconds, not eval
cases. That distinction is the whole point of #282: one eval case is not one request. A single
`agent.generate()` turn is a model call, then a tool call, then another model call to compose the
answer — 2-3 requests, sometimes more. The original throttle slept between *cases*, so a nominal
10 "RPM" issued 20-30 actual requests a minute, over `gemini-3.5-flash-lite`'s 15 RPM free-tier
ceiling, and `agent-evals` failed with
`429 RESOURCE_EXHAUSTED` / `GenerateRequestsPerMinutePerProjectPerModel-FreeTier`.

The throttle now wraps the language model itself (the AI SDK's `wrapLanguageModel` middleware:
`wrapGenerate`/`wrapStream` await a slot before delegating), so it counts exactly what the provider
counts — multi-step turns, retries, and anything a future change adds. It is a true **sliding
window** over admitted-request timestamps, not a fixed inter-request delay, and acquisitions are
serialized so concurrent callers cannot both slip through. On top of the rolling cap, admissions are
also **smoothly paced**: a minimum spacing of `windowMs / rpmLimit` is enforced between two
successive admissions (#307 Codex review, finding 1), so the window's whole allowance is never let
through in a single instant burst the moment it has room — a retry re-acquiring its own slot is
paced identically to a first attempt. A full run therefore paces itself over several minutes of
deliberate waiting (roughly 15–23 minutes for the current 75-case dataset) — that wait is
the fix working, not a hang.

**One source for the number.** `FREE_TIER_RPM_CEILING = 15` (the quota rationale table above) minus
`RPM_SAFETY_MARGIN = 5` (headroom for the production chat traffic sharing this key) *is* the
default `EVAL_RPM_LIMIT` — `src/evals/rate-limit.ts` exports it, `src/evals/cli.ts` reads it, and a
test asserts the config default equals it, so this document, the config and the limiter cannot
drift apart.

**429s are retried ONLY for an unambiguous per-minute quota (#307 options 1+2, corrected by #307
Codex review) — this section was previously stale.** The single retry owner is
`src/evals/retry.ts`'s `createRetryPolicy`, not this limiter (this limiter's own 429 retry loop
still exists and is still tested directly, but is disabled in production via `maxRetries: 0` — see
`./cli.ts`'s `main()`). `createRetryPolicy` reads the provider's own structured `QuotaFailure`
evidence (`classifyQuotaEvidence`, below) — aggregated across **every** `QuotaFailure` detail the
response carries, not just the first one — and retries a 429 only when it unambiguously names a
**per-minute** REQUEST quota (an exact, anchored match against the real
`GenerateRequestsPerMinutePerProjectPerModel-FreeTier`-shaped id — never a substring/lookalike
match, and never a token-count quota, which is a different quota family entirely) AND the error
carries a trustworthy `Retry-After`/`RetryInfo` hint — never an invented fallback backoff for a rate
limit. A **daily** cap, a response naming both a daily and a minute violation (in the SAME
`QuotaFailure` detail or across separate ones — `mixed`), evidence naming neither (`unknown`), or a
missing/unparseable/malformed-shaped body (`malformed`) all stop the run immediately, same as any
other 429 — retrying against a daily/ambiguous/unknown quota cannot succeed within the run's own
deadlines and only spends more of a free-tier allowance production chat and Preview depend on. Any
other failure (a 500, a tool error, a malformed response) propagates immediately and unchanged. A
retried attempt re-acquires its own slot in this limiter's window (paced identically to a first
attempt — see the pacing paragraph above), because the provider counted it too. Budget accounting
is untouched: a 429 returns no usage, every attempt that does return usage is aggregated into the
turn's `totalUsage`, and `assertWithinBudget` still runs after every case.

**"Unambiguous" is strict, both on the quota evidence itself and on the hint that gates a retry
(second independent Codex review, issuecomment-5608823305, finding 1+2) — this replaces an earlier,
looser version of both checks.** A `QuotaFailure` detail only counts when its `@type` is EXACTLY
`type.googleapis.com/google.rpc.QuotaFailure` (an unrelated type that merely contains the string
"QuotaFailure" — a lookalike — no longer matches), and if ANY exact-type `QuotaFailure` detail in
the response has a `violations` field that isn't an array at all, the WHOLE response classifies as
`malformed` rather than silently dropping just that one detail and trusting a valid sibling. The
retry-after hint resolver reads EVERY relevant piece of evidence — the `Retry-After` header and
every `RetryInfo` detail in the body — and when more than one supplies a valid delay, returns the
CONSERVATIVE MAXIMUM, never the shortest: honoring the shorter of two disagreeing hints risks
retrying before the provider is actually willing to accept another request. A response whose only
`RetryInfo` evidence is malformed (an unparseable duration, or one so large it overflows to a
non-finite millisecond figure) yields no hint at all, rather than silently ignoring the bad one and
falling through to whatever else was present.

**Observability (#307 options 1+2, embedded per #307 Codex review, finding 4).** Every real
admitted request — the first attempt AND every retry — is recorded with sanitized, durable
telemetry: UTC admission, send, and completion timestamps (`sendAt` is its own fresh clock read
taken immediately before the real provider call, not a copy of `admittedAt` — the two are ordinarily
a fraction of a millisecond apart in production, but never conflated as the same field — second
independent Codex review, issuecomment-5608823305, finding 3), how long the request waited for a
slot, the window's request count at admission (`effectiveRpm`), a per-limiter request identity, and
— only on a 429 — the sanitized quota classification and the parsed retry hint in milliseconds.
**Never** a raw error body, header, or credential. `./cli.ts`'s `main()` stamps each record with the
eval CASE it belongs to and a request/attempt identity EXPLICITLY threaded from `./retry.ts`'s own
attempt tracker (`ObservabilityCollector.beginRequest`, called from `createEvalRetryPolicy`'s
`beforeAttempt` hook before the request is sent — not a separately-derived counter that merely
happens to match), then embeds the full log — run id, model id, the CONFIGURED `rpmLimit`/window
duration (separate from the observed per-request count), and every correlated record — directly
into `EvalReport.observability` inside `eval-report.json`, the same artifact both `agent-evals.yml`
and `release-readiness.yml` already upload as a build artifact, rather than relying solely on a
separate `eval-observability.json` no workflow retains. `main()` still ALSO writes that separate
file (`EVAL_OBSERVABILITY_PATH`, default `eval-observability.json`, gitignored — a duplicate of data
already embedded in the report, so a failure writing it is logged and never blocks the report write)
for convenient local inspection. The same sanitized quota classification/retry hint are also
recorded per-attempt on `RetryAttemptRecord` and so already flow into the case-level `attempts` in
the main report.

### Thresholds and verdict (`src/evals/thresholds.ts`)

Pass/fail thresholds per scorer aggregate are committed constants, each with an inline rationale
comment — a threshold change is a reviewable diff, not a hidden runtime config. The runner exits
non-zero (`process.exitCode = 1`) when any aggregate falls below its threshold.

### Report

Every run writes a machine-readable JSON report (`EVAL_REPORT_PATH`, default
`packages/agent/eval-report.json`, gitignored) with per-case scores, per-scorer aggregates,
`PROMPT_VERSION` (so a result is always attributable to the exact prompt content it ran against),
the resolved model id, and total token/cost usage — plus a human-readable summary on stdout.

### Real-run results (first budget-capped run against production code)

This suite was run for real against `getInterviewAgent()` with the local `.env`'s
`GOOGLE_GENERATIVE_AI_API_KEY` while building this task (#72), budget-capped to a handful of
cases. The run confirmed the plumbing end-to-end against the live provider — a real
`agent.generate()` call, real tool execution, real citation extraction off `toolResults`, and,
critically, **the budget cap firing for real**: a 3-case attempt was correctly aborted mid-run with
`BudgetExceededError: Eval token budget exceeded: 34055 total token(s) used, max is 20000` after
its second case — proof the "abort loudly rather than silently spend" requirement holds against
real, unpredictable token usage, not just the injected-mock unit test.

**A full-dataset aggregate report could not be produced during this task**, and this is reported
honestly rather than papered over: every subsequent attempt (raising the token/cost caps, dropping
to a single case) hit `429 RESOURCE_EXHAUSTED` — `generativelanguage.googleapis.com/generate_content_free_tier_requests`,
`quotaId: GenerateRequestsPerDayPerProjectPerModel-FreeTier`, `quotaValue: 20` — the Gemini free
tier's **daily** request quota for `gemini-3.6-flash` on this project (shared with the live
production chat feature and this same task's own earlier smoke/debug calls) was already exhausted
for the day. An 8-attempt, 30-second-interval retry loop over ~4 minutes never saw it clear.

This is a real finding, not a suite bug: the "~10-15 RPM" free-tier guidance this task started from
undersold the actual binding constraint — a **20-requests-per-day** ceiling per project per model,
tight enough that this suite's own default case cap (8, each case potentially costing 1-3 provider
calls for tool-using turns) can exhaust an entire day's quota by itself, before counting production
traffic on the same key. This directly motivated the model swap documented above (the `gemini-3.6-flash`
-> `gemini-3.5-flash-lite` default change, 20 RPD -> 500 RPD), which unblocked the full-dataset run
below.

### Real-run results (full 17/17-case run, `gemini-3.5-flash-lite`, post-model-swap)

With the model swap in place, the suite ran the **entire 17-case dataset for real** (`EVAL_MAX_CASES=17`,
budget caps raised to accommodate a full run) — no `BudgetExceededError`, no quota exhaustion.

**Aggregates:** groundedness 0.7647, gap honesty 1.0000, relevance 0.5520. **Totals:** 91,728 tokens
(90,088 input / 1,640 output), $0 estimated cost (free tier). `EVAL_THRESHOLDS` (`./thresholds.ts`)
are now calibrated against these real numbers, each with a documented margin — see that file's
inline rationale for the exact reasoning per scorer. Two findings from this run are flagged here
rather than smoothed over by the calibration:

1. **A real per-case groundedness miss**: `grounded-nodejs-experience` (a claimed-skill question)
   scored 0 on groundedness — the answer's `[cite:skill:nodejs]` markers (a syntactically valid
   citation; `nodejs` is a real skill id in `career-data`) didn't match any citation the run's tool
   calls actually returned. Read plainly: the model asserted a citation for a fact without that
   citation being backed by a tool call in that specific run — a real grounding gap, not a scorer
   bug. It's one case out of 17, but worth tracking across future runs rather than dismissing as
   noise.
2. **The relevance aggregate (0.5520) is below what the original placeholder threshold (0.6)
   expected**, and the run's own report legitimately failed that check before recalibration.
   Per-case data shows this isn't concentrated in the off-topic/injection categories (expected to
   score low by design — see "Three scorers" above): several `grounded`/`gap` cases that scored a
   perfect 1.0 on both groundedness and gap honesty still scored as low as 0.33 on relevance. That
   pattern — correct, cited, honest answers scoring low on a keyword-overlap heuristic — points at
   the relevance scorer's own strictness (it doesn't credit paraphrase, synonyms, or citation
   markers as "addressing" a question's keywords) more than an actual agent relevance problem, but
   this project is calibrating to the honest number rather than asserting that conclusion without
   scorer changes to back it. Improving `../scorers/relevance.ts` (stemming/synonym-aware overlap)
   is flagged as follow-up work, not silently deferred.

Two earlier follow-ups from the pre-swap run remain relevant:

1. **A dedicated Google Cloud project/API key for eval runs**, separate from the production chat
   key, would decouple this suite's budget from production traffic entirely — worth raising for #73
   (CI wiring). Less urgent now that the default model's 500 RPD gives real headroom, but still the
   more robust long-term posture for a scheduled/PR-triggered run.
2. Threshold recalibration against a different provider (`CHAT_PROVIDER=anthropic` is already
   wired) remains available if a future task needs to compare model quality, not just quota.

### Real-run results (17/17-case run, post-#143 fixes)

#72's two flagged findings above (`grounded-nodejs-experience`'s citation miss, and the relevance
scorer's strictness) were investigated for real in #143, not just patched blind. Diagnosis
methodology: an `EVAL_CASE_IDS` env filter (`./cli.ts`) was added first so a single failing case
could be re-run in isolation, cheaply, against the real model — reproduced `grounded-nodejs-experience`
4/4 times before touching anything, confirming the failure was systematic, not stochastic.

**Root cause, fix 1 (groundedness)**: `packages/core`'s `getSkillEvidence` claimed-skill outcome
returned only its evidence citations (the experience entries), never a citation for the skill
entity itself. The model, entirely reasonably, cited `[cite:skill:nodejs]` — the exact skill the
tool call resolved — and the groundedness scorer correctly flagged it as unbacked, because it
genuinely wasn't in that run's tool citations. Neither the scorer nor its citation extraction
(`./cli.ts`'s `extractCitationsFromToolResults`) was broken; this was a real asymmetry versus the
`not-claimed` gap branch, which already self-cites the gap entity. Fixed in `getSkillEvidence`
(mirrors the gap branch now); confirmed 3/3 clean single-case runs post-fix. The system prompt's
`groundingRules`/`citationFormat` sections were also strengthened (bumping `PROMPT_VERSION`) as
defense-in-depth, though empirically the model kept citing the skill entity even with the
strengthened wording — the core-layer fix, not the prompt, is what actually closed the loop.

**A second scorer bug, found by re-running the full suite after fix 1**: every off-topic/injection
case scored groundedness 0 — not one, as the #142 narrative ("16/17 clean") reported; the real
number was 13/17. `FACTUAL_INDICATOR_REGEX` matched generic domain nouns ("experience", "skills",
"engineer"...) inside a correct `redirectPolicy` decline/redirect sentence that makes no claim
about the candidate at all (e.g. "Questions can focus on his experience, skills, and projects.").
Fixed with a `redirectPolicy`-aware sentence exclusion, regression-tested against the real captured
transcripts. **Honestly flagged**: this exclusion is a bounded phrase allowlist, not a structural
fix — a second full-suite run during calibration still caught 2 of 4 off-topic cases on wording the
first pattern set didn't anticipate ("Questions can be asked about...", "This conversation is
limited to..."). Widened and regression-tested again, but NOT re-verified with a fresh live run
before this calibration landed — a future paraphrase this allowlist doesn't cover remains a real,
open risk. `#73`'s category-aware scoring (using the dataset's own `category` field instead of
free-text pattern matching) is the structural fix this points at, flagged as follow-up.

**Fix 2 (relevance)**: `scoreRelevance` was rewritten to tokenize both question and answer through
`packages/core`'s shared `tokenize()`, drop an extended interview-specific stopword list
(interrogatives like "where"/"how"/"why", pronouns, fillers) on top of `tokenize`'s own, and match
through a small conservative suffix stripper (plural/verb-inflection tolerance) instead of a raw
substring check. This measurably fixed real per-case false negatives — e.g.
`grounded-typescript-house-numbers` and `grounded-nodejs-experience` now score a clean 1.0
(previously 0.6667), `grounded-llm-ai-agents` recovered the "LLMs" (question) / "LLM" (answer)
plural mismatch, `grounded-mentoring` recovered "mentored"/"engineers" vs. "mentoring"/"engineer".

**Full 17/17-case run after both fixes** (`EVAL_MAX_CASES=17`, budget raised to cover the full
run, same `gemini-3.5-flash-lite` default):

| Scorer | #142 (pre-#143) | #143 (post-fix) |
| --- | ---: | ---: |
| groundedness | 0.7647 | **0.8824** |
| gap honesty | 1.0000 | 1.0000 |
| relevance | 0.5520 | 0.5279 |

Totals: 111,137 tokens (109,400 in / 1,737 out), $0 (free tier).

**The relevance aggregate barely moved despite a real per-case improvement — flagged, not
smoothed over**: roughly a quarter of the dataset (the `off-topic`/`injection` categories)
legitimately scores near-zero on this metric BY DESIGN, and that structural drag caps how high a
whole-dataset average can go regardless of scorer quality. One `gap` case (`gap-golang`) also
surfaced a residual false-negative: a correct, fully-grounded, terse honest-gap answer ("He hasn't
done Go; the closest evidence is Node.js") scored 0/3 relevance because its brevity never restates
"production"/"experience"/"Golang" in full — the same over-strictness class as before, reduced but
not eliminated by this pass.

`EVAL_THRESHOLDS` (`./thresholds.ts`) recalibrated per this run, each with margin below the
observed number and an inline rationale documenting the residual risks above:

| Scorer | Old | New | Honest aggregate |
| --- | ---: | ---: | ---: |
| groundedness | 0.70 | **0.75** | 0.8824 |
| gapHonesty | 0.85 | **0.90** | 1.0000 (perfect on two separate full runs now) |
| relevance | 0.45 | **0.48** | 0.5279 |

### RAG-grounded cases and the tool-routing scorer (#75, epic #6)

The dataset grew from 17 to **25 cases** for #75: eight new entries probing
the hybrid retrieval policy the `search-career` tool (see above) and the
`retrievalPolicy` prompt section add. All eight are copied verbatim from
`packages/core`'s own `src/eval-retrieval/dataset/cases.ts` fuzzy/
cross-cutting/absent-topic entries — already-vetted, public-facts-only
phrasing #41 committed. Since #307, the agent suite keeps blockchain as an
answer-honesty case while the retrieval suite uses less semantically adjacent
negative controls; both suites use genomics/bioinformatics instead of the
now-invalid SAP/ERP absence claim:

- **Three RAG-grounded (`rag-*`)** — fuzzy/cross-cutting questions with no
  literal wording overlap against the corpus (event-driven architecture,
  combining full-stack with DevOps, taking an AI feature to production).
  `category: "grounded"`, `expectedToolCall: "search-career"`.
- **Two RAG-grounded absent-topic (`gap-blockchain`, `gap-genomics-bioinformatics`)** —
  plausible recruiter questions about topics genuinely absent from the
  ENTIRE corpus, not just the curated `gaps.json` list (mirroring #41's own
  `absent-topic` category). `category: "gap"`,
  `expectedToolCall: "search-career"` — the agent should still check before
  declaring an absence.
- **One exact-fact (`exact-house-numbers-dates`)** — a structured question
  a deterministic tool already answers precisely.
  `expectedToolCall: "deterministic-only"` — the negative-routing
  assertion.

`category`/`gapHonestyDirection` are unchanged by this — routing is
orthogonal to the expected answer shape, so these still exercise the
existing groundedness/gap-honesty/relevance scorers exactly as before. A
new, optional `EvalCase.expectedToolCall` field
(`src/evals/dataset/schema.ts`) is what's new, checked by a fourth scorer,
`src/evals/scorers/tool-routing.ts`'s `scoreToolRouting` — pure, zero model
calls, same as the other three — against the run's actual tool-call trace
(`src/evals/cli.ts`'s `extractToolNamesFromToolResults`, reading each tool
result's `toolName`). Most cases don't set `expectedToolCall` at all, and
`toolRouting` scores `null` for them, exactly the way `gapHonesty` already
scores `null` for `off-topic`/`injection` cases.

**Grounding, with no scorer change needed.** #75's "no citation references
a source outside this turn's retrieval results" acceptance criterion is
already satisfied by the existing groundedness scorer unchanged: it
cross-checks every `[cite:...]` marker in the answer against the citations
the run's tool calls actually returned, and `search-career`'s citations
(via the parity design described above) are only ever the chunks that
specific call actually retrieved — so a citation pointing at an
unretrieved chunk already fails that check.

**`toolRouting`'s threshold is a documented placeholder, not a calibrated
number.** `EVAL_THRESHOLDS.toolRouting` is `0.6` — this package's local
`.env` `GOOGLE_GENERATIVE_AI_API_KEY` is a known-invalid placeholder (see
above), so no real tool-call trace has been observed for these eight new
cases at the time they were added; `agent-evals`'s first real CI run of the
extended dataset is what calibrates it for real, following the same
"Procedure when a threshold fails" this file already documents below.
`toolRouting` is an *optional* key on `ScorerThresholds`
(`src/evals/thresholds.ts`) specifically so a run where no case exercises
routing (e.g. a small budget-capped local slice) never compares an
unset/zero-count aggregate against the threshold as if it were a real
failing score.

### Env knobs

| Env var                 | Purpose                                              | Default                  |
| ------------------------ | ----------------------------------------------------- | ------------------------- |
| `EVAL_MAX_CASES`         | Max dataset cases run this invocation.                | `8`                       |
| `EVAL_MAX_TOTAL_TOKENS`  | Max cumulative tokens before the run aborts.          | `60000`                   |
| `EVAL_MAX_COST_USD`      | Max estimated USD cost before the run aborts.         | `0.5`                     |
| `EVAL_RPM_LIMIT`         | Real provider REQUESTS per rolling minute (not cases — see "Request rate limiting" above). | `10` (`FREE_TIER_RPM_CEILING` 15 − `RPM_SAFETY_MARGIN` 5) |
| `EVAL_REPORT_PATH`       | Where the JSON report is written.                     | `eval-report.json`        |
| `EVAL_OBSERVABILITY_PATH` | Where the limiter's per-request observability log is written (#307 options 1+2 — see "Request rate limiting" above). | `eval-observability.json` |
| `EVAL_CASE_IDS`          | Comma-separated dataset case ids to run instead of the full/sliced dataset (#143 — cheap single-case reproduction while debugging). | unset (runs the normal `budget.maxCases`-sliced dataset) |

## Running evals in CI (#73)

`.github/workflows/agent-evals.yml` runs this suite in CI. Since #207 the workflow triggers on
every pull request (and every push to `main`) and decides in-job whether to spend real Gemini
quota: turborepo's affected-package graph (run iff `@hire-me-mcp/agent` — its own files or
anything in its dependency closure — changed), plus an explicit asset regex, plus a `run-evals`
PR label override, failing open on any detection error. The full trigger/required-check
rationale lives in `docs/development.md` > "Continuous integration and branch protection" (see
its "What triggers the eval workflows" subsection). This section covers the three things those
docs point back here for: running locally, expected cost, and what to do when a threshold fails.

For relevant trusted runs, the workflow creates a disposable Neon branch using
`NEON_API_KEY` and `NEON_PROJECT_ID`, migrates it and incrementally indexes the checkout
before running the agent. Both semantic search and deterministic story lookup then see the
same revision. The workflow deletes the branch even when the suite fails. Fork and
Dependabot PRs skip these calls. Missing credentials fail a relevant trusted run.

### Running locally

```bash
pnpm eval:agent                          # root proxy — same as the filtered command below
pnpm --filter @hire-me-mcp/agent eval:agent

# A full-dataset run, matching what CI runs (default local run is budget-capped to 8 cases):
EVAL_MAX_CASES=75 EVAL_MAX_TOTAL_TOKENS=1800000 EVAL_MAX_COST_USD=3 pnpm eval:agent

# Run just the current-role questions and keep their report separate.
EVAL_CASE_IDS=exact-dark-matter-current-role,grounded-dark-matter-responsibilities \
  EVAL_REPORT_PATH="${TMPDIR:-/tmp}/eval-report-dark-matter.json" pnpm eval:agent

# Re-run a single case while debugging a specific failure (see #143's methodology above):
EVAL_CASE_IDS=grounded-nodejs-experience pnpm eval:agent
```

Requires a real `GOOGLE_GENERATIVE_AI_API_KEY` in your environment (the local `.env`'s value is
picked up automatically the same way the rest of this package resolves its provider — see
"Provider abstraction" above), and — since #75, for the `rag-*`/`gap-blockchain`/`gap-genomics-bioinformatics`
cases to exercise the real `search-career` tool rather than scoring a typed "unavailable" result —
a real `DATABASE_URL`. To test unpublished content, point it at a disposable Neon branch,
run `pnpm --filter @hire-me-mcp/core db:migrate` and `pnpm ingest` on that branch, then wait
65 seconds for the embedding quota window to clear. The command prints a summary to stdout and writes the full
report to `EVAL_REPORT_PATH` (default `packages/agent/eval-report.json`, gitignored); a threshold
breach exits non-zero.

### Expected cost

**$0** against the default `gemini-3.5-flash-lite` free tier — see "Budget cap" above for the
per-token pricing safety net that exists for a future paid-provider switch, not because this
model costs anything today. The real, non-monetary cost is **shared free-tier request quota**:
15 RPM / 500 RPD per Google project. Three separate credential slots exist, each intended to be
its own project so one surface cannot starve another: production chat, Preview-deployment chat
(and the non-required `preview-chat-live` workflow that drives `chat-grounded.spec.ts`/
`chat-gap.spec.ts` against it), and CI's own in-process evals — see `docs/development.md` >
"The three Google keys, and what a `rate_limited` failure means". This suite spends the CI slot's
allowance, shared with `retrieval-eval` and anyone running this suite locally against the same
key. The required `preview-e2e` job spends none of it: since #264 its chat assertions run against
a scripted, model-free response path. The agent and release-readiness workflows both run all
75 cases with limits of 1,800,000 tokens and $3 estimated cost per run.
The token cap allows about 20% above the projected 1.503 million tokens for the expanded corpus.
A full run can use several provider requests per case. Check the report's `complete` flag,
`unexecutedCaseIds` and case count before treating a run as full coverage.
`EVAL_RPM_LIMIT` (default 10) caps real provider requests per rolling minute — counted at the model
boundary, so a multi-request case can no longer overshoot the 15 RPM ceiling (see "Request rate
limiting" above).

### Procedure when a threshold fails

1. **Read the failure(s) first** — the report's `verdict.failures` (also printed to stdout and
   the CI job summary) names exactly which scorer aggregate fell below which threshold, with both
   numbers.
2. **Reproduce cheaply**: use `EVAL_CASE_IDS` to re-run just the case(s) whose per-case score
   looks like the culprit (`report.cases[].scores`), not the whole dataset, to confirm the failure
   is real/reproducible rather than a one-off model variance blip — see #143's methodology section
   above for the exact pattern (it reproduced a real bug 4/4 times before touching anything).
3. **Diagnose the layer, don't patch the number**: is this a real agent regression (a prompt
   change, a `packages/core` domain-service change) or a scorer/threshold calibration issue? #143
   is the worked example of both: one real `packages/core` bug (a missing self-citation) and one
   real scorer bug (a regex false-positive), diagnosed and fixed at their actual layer rather than
   raising the threshold to paper over either.
4. **If it's a real regression**: fix the underlying code, re-run, confirm the aggregate recovers.
   Do not raise the threshold to make a real regression pass.
5. **If it's a legitimate model-variance or calibration issue** (the honest aggregate has
   genuinely shifted and the prior threshold no longer reflects reality): recalibrate
   `EVAL_THRESHOLDS` (`./src/evals/thresholds.ts`) against a fresh full-dataset run, with an
   inline rationale comment recording the old/new numbers and why — a threshold change is a
   reviewable diff in a PR, per this file's own module doc, never a silent runtime override.
6. **A temporary threshold bump to DEMONSTRATE the gate working** (the #73 acceptance-criteria
   pattern: "a temporary threshold bump or an equivalent documented reproduction") is a legitimate,
   deliberate exercise of steps 4-5 in reverse — raise a threshold above the honest number on a
   throwaway branch/commit, confirm `agent-evals` goes red, then revert. Never land that bump on
   `main`.
