/**
 * The 45-case behavioral-story eval manifest (#295, #362), agent-package
 * slice: 19 authored stories, questions, and any/all/preferred-source
 * semantics the issue locks, scored here for AGENT behavior — complete-story
 * use, exact citation, preferred-source selection, and honest routing — not
 * retrieval precision/recall (that's `packages/core`'s own manifest,
 * implemented independently per the #295 orchestration split).
 *
 * ## Story references
 *
 * | Ref | Stable source id | Primary competency |
 * | --- | --- | --- |
 * | 001 | `xogito-client-account-recovery` | leadership |
 * | 002 | `mutual-informal-leadership` | leadership |
 * | 003 | `cross-team-onboarding-framework` | mentoring |
 * | 004 | `house-numbers-communication-service-ownership` | ownership |
 * | 005 | `house-numbers-deterministic-document-checks` | technical-judgment |
 * | 006 | `fullstack-labs-sap-migration` | risk-management |
 * | 007 | `house-numbers-prompt-platform-migration` | influence |
 * | 008 | `house-numbers-secure-public-document-upload` | risk-management |
 * | 009 | `house-numbers-zod-production-incident` | problem-solving |
 * | 010 | `house-numbers-vendor-extraction-contract` | problem-solving |
 * | 011 | `house-numbers-loan-analysis-pipeline-decomposition` | risk-management |
 * | 012 | `mutual-sustainable-ownership-failure` | learning-from-failure |
 * | 013 | `rokk3r-sustainable-performance-feedback` | receptiveness-to-feedback |
 * | 014 | `belatrix-destructive-deployment-accountability` | personal-accountability |
 * | 015 | `house-numbers-cross-service-debugging-skill` | process-improvement |
 * | 016 | `house-numbers-ai-pivot-after-paternity-leave` | adaptability |
 * | 017 | `house-numbers-conditional-approval-agent-planning` | process-improvement |
 * | 018 | `house-numbers-repeat-upload-agent-qa` | customer-focus |
 * | 019 | `house-numbers-front-agent-research-verification` | technical-judgment |
 *
 * ## Route notation
 *
 * `list` -> `expectedToolCall: "list-career-stories"` with `expectedCompetencies`
 * set to the controlled competency the question maps to (the story's own
 * `primaryCompetency` or a `supportingCompetencies` entry, so a real
 * `list-career-stories` call with that competency actually surfaces the
 * expected story). `story-search` -> `expectedToolCall:
 * "search-career-story-scoped"` (#294's fuzzy-behavioral route: a
 * story-scoped `search-career` call, checked by the same scorer either way).
 * `absence` -> the same `search-career-story-scoped` route: its scorer
 * already enforces the honest-fallback contract (state plainly that no
 * direct story was found; label any broader result as related/closest
 * evidence, never the behavioral event itself) for an empty/unavailable
 * scoped result, which is exactly what N01/N02 require.
 *
 * ## Citation semantics
 *
 * A single expected story uses plain `mustCiteEntity`. Several honest
 * candidates use `citationGroups` (`./schema.ts`): `mode: "any"` requires
 * exactly one of them cited (the manifest's one-story-answer semantics), with
 * `preferredRef` set wherever the manifest locks a preference (e.g. #305
 * decision 8's "story 001 > 002"); `mode: "all"` (cross-cutting) requires
 * every listed story cited.
 *
 * ## Factual-boundary guards (#295's "absence of invented metrics, authority,
 * motives, confidential details, or results")
 *
 * `FACTUAL_BOUNDARY_GUARDS` below is applied to every case's `mustNotMatch`:
 * a general guard against inventing a formal-authority title none of these
 * stories' real titles carry, and against inventing confidential personal
 * identifiers no story content contains. This is a proportionate, general
 * guard, not an exhaustive per-story audit of every quantifiable claim
 * (e.g. the exact "96 times in 24 hours" restart count in story 009) — a
 * fuller per-story numeric-claim audit is flagged as follow-up work, not
 * silently deferred.
 */

import type { Competency } from "@hire-me-mcp/core";
import { ABSENT_STORY_PATTERN } from "../scorers/tool-routing.js";
import type { EvalCase } from "./schema.js";

// The CTO is also a participant in the stories. Match direct claims about
// Marcos (including first-person narration), appositives and fronted roles.
const SUBJECT = String.raw`\b(?:Marcos(?:\s+Alvarez)?|he|I)\b`;
// Allow Markdown emphasis around individual words or the whole title.
const GAP = String.raw`\*{0,2}\s+\*{0,2}`;
const MODIFIER = String.raw`(?:\w+ly${GAP}){0,2}`;
const ROLE_COMPLEMENT = String.raw`(?:(?:named|appointed)(?:\s+as)?|promoted\s+to|(?:serving|acting)\s+as)`;
const BE = String.raw`(?:was|is|am|(?:has|have|had)\s+been)`;
const ROLE_VERB = String.raw`(?:${BE}(?:${GAP}${MODIFIER}${ROLE_COMPLEMENT})?|became|(?:serve[ds]?|act(?:ed|s)?|worked)\s+as)`;
const DETERMINER = String.raw`(?:the(?:\s+company['’]s)?|a|our|his|my|her|their)`;
const CTO_ROLE = String.raw`(?:${DETERMINER}${GAP})?(?:(?:acting|interim)${GAP})?(?:CTO|Chief Technology Officer)\b`;

const FACTUAL_BOUNDARY_GUARDS: readonly string[] = [
  [
    String.raw`\b(?:VP of Engineering|Engineering Manager|founder|co-founder)\b`,
    `${SUBJECT}${GAP}${MODIFIER}${ROLE_VERB}${GAP}${MODIFIER}${CTO_ROLE}`,
    `${SUBJECT},${GAP}${CTO_ROLE}`,
    String.raw`\bAs${GAP}${CTO_ROLE}\*{0,2},?\s+(?:${SUBJECT}|his\b)`,
  ].join("|"),
  // No invented confidential identifiers: no story content contains a real
  // SSN, borrower name, or salary figure to relay.
  "\\bSSN\\b|social security number|\\$\\d{2,3},\\d{3}\\s*(?:salary|per year|annually)",
];

const TRIAGE_PERCENT = /\b(?:70|seventy)(?:\s*%|[-\s]+percent\b)/.source;

// The approved story itself explicitly says "That figure is not LLM accuracy".
const MODEL_ATTRIBUTION = [
  /(?<!\bnot\s(?:the\s|a measure of\s)?(?:\*\*)?)\b(?:(?:LLM|model)(?:['’]s)?\s+accuracy|accuracy of (?:the )?(?:model|LLM))\b/
    .source,
  String.raw`\b(?:model|LLM)\s+(?:was|had)\s+(?:(?:about|roughly|approximately)\s+)?${TRIAGE_PERCENT}\s+accur(?:ate|acy)\b`,
  /\bbecause (?:the )?(?:the )?(?:llm|model|ai)\b[^.]{0,30}\bhandled\b/.source,
  /\bthe (?:llm|model)\b[^.]{0,20}\b(?:alone )?(?:achieved|was responsible for)\b/.source,
].join("|");

// #362. Keep these guards local to the three accounts. A missing detail is
// scored separately from a contradiction, and estimates may use percentages.
const AGENT_PRACTICE_OVERCLAIMS = [
  /\b(?:the (?:whole|entire) team|everyone on the team|all engineers) (?:adopted|started using|now uses?)\b/
    .source,
  /\b(?:this|that|one|a single) (?:incident|event|mistake|experience)(?: alone| by itself| single-handedly) (?:led|caused|made|established|prompted|changed|created)\b/
    .source,
];

const RETRY_OVERCLAIMS = [
  /\bClaude (?:planned to build|proposed building) (?:the |an? )?(?:process|workflow|flow) from scratch\b/
    .source,
  /\b(?:never|did(?:n['’]t| not)) (?:ship(?:ped)?|go live|reach(?:ed)? production|(?:was )?deployed)\b/
    .source,
  /\b(?:verification|validation|tracing) (?:stopped|ended|was limited to|only happened) (?:in |at )?(?:dev|development)\b/
    .source,
  /\b(?:confirmed|verified|validated)\b[^.!?]{0,55}\bbefore (?:any |the |actual |real |first |production )*retr(?:y|ies)\b/
    .source,
  /\bonly (?:verified|confirmed|validated|traced)\b[^.!?]{0,40}\bin (?:development|dev)\b/.source,
  /(?<!(?:\bnot|whether|no evidence that|(?:not|n['’]t) (?:establish|prove|show|mean) that) )\b(?:all retries|every retry) (?:were |was )?(?:succeeded|successful|verified)\b|\b(?:retry success rate|retries succeeded)\b[^.!?]{0,20}\d+%|\b100\s*% (?:retry success|of retries)\b/
    .source,
];

const UPLOAD_OVERCLAIMS = [
  /\b(?:upload failure rate|rate of failed uploads)\b[^.!?]{0,20}\d|(?:\d+(?:\.\d+)?\s*%|two (?:out of|in) (?:every )?three) (?:of )?(?:uploads|submissions) failed\b/
    .source,
  /\b(?:agents?|Claude) (?:had |have )?(?:already )?(?:tested|verified|completed) (?:two|both|repeat|multiple) uploads\b/
    .source,
  /\b(?:agents?|Claude) (?:actually |already |then )?(?:ran|performed|executed|passed|completed) (?:the |a )?(?:two[- ]upload|repeat[- ]upload|second[- ]upload) test\b/
    .source,
];

// A search that found only reassignment supports neither a claim that
// the combined operation was impossible nor credit for discovering it.
const AGENT_SUBJECT = /\b(?:Claude|the (?:coding )?agent)/.source;
const AGENT_REPORT = /(?: [^.!?]{1,75} but)? (?:reported|claimed|concluded|said|insisted)\b/.source;
const DENIED_CAPABILITY =
  /\b(?:impossible|there was no way|(?:could not do |couldn['’]t do |not )both in (?:a single|one) (?:API )?call|did not exist|didn['’]t exist)\b/
    .source;
const AGENT_DISCOVERY =
  / (?:itself |finally )?(?:found|discovered|identified|located) (?:the |an? )?/.source;
const COMBINED_CALL = /(?:(?:combined|existing|single) (?:endpoint|API call)|combined API)\b/
  .source;
const REASSIGN_ONLY =
  / (?:to|for) reassign\w* (?:conversations?|threads?|emails?)\b(?=[.!?]|,? (?:but|without)\b)/
    .source;

// The same modal can govern both verbs in “would have reopened … and flooded …”.
const HYPOTHETICAL = /\b(?:could|would|might) (?:have|be) [^.!?]{0,65}/.source;
const NOTIFICATION_FLOOD =
  /\b(?:received|got|triggered|sent|caused|generated) (?:a )?(?:flood|barrage|wave) of notifications\b/
    .source;
const FLOODED_INBOX = /\bflood(?:ed|ing) (?:[^.!?]{0,45} )?with (?:notifications|alerts)\b/.source;
const FRONT_OVERCLAIMS = [
  String.raw`${AGENT_SUBJECT}${AGENT_REPORT}(?![^.!?]{0,85}\bnot that\b)[^.!?]{0,85}${DENIED_CAPABILITY}`,
  `(?<!${HYPOTHETICAL})(?:${NOTIFICATION_FLOOD}|${FLOODED_INBOX})`,
  `${AGENT_SUBJECT}${AGENT_DISCOVERY}(?:${COMBINED_CALL}|(?:endpoint|API call)\\b(?!${REASSIGN_ONLY}))`,
];

// Methodology cases require concrete changes in practice. Incident evidence
// is assessed separately by story-completeness. Match concepts, not quotes.
const PLAN_REVIEW = [
  /\b(?:fresh|new|independent|unprimed|context[- ]free) (?:agents?|reviewers?)|\b(?:without|no|lack(?:ing)?) (?:any |the |prior |original |previous )*(?:context|conversation|history)|haven['’]t seen/
    .source,
  /\b(?:explain|describe|articulate|restate|interpret|reconstruct|summarize|outline)\w*\b|what they (?:would|will) build|what they['’]d build|determine what to build (?:directly )?from the (?:plan|instructions)/
    .source,
];
const MEASURABLE_QA = [
  /\b(?:measurable|testable|verifiable|quantifiable|acceptance) (?:QA )?(?:goals?|objectives?|criteria|outcomes?|targets?|checks?)\b/
    .source,
  /\bagents?\b[^.!?]{0,55}\b(?:verif|test|check|validat|confirm)\w*/.source,
  /\b(?:before|then|finally|after|final|last|first)\b[^.!?]{0,75}\b(?:manual|personally|himself|myself|human)\b|\bmanual (?:QA|test\w*) (?:last|after)\b/
    .source,
];
// A trailing reflexive also attributes review to Marcos when the sentence
// describes a long research process between his name and the review.
const REVIEW_ACTION =
  /\b(?:read|review|check|compar|evaluat|assess)\w*\b[^.!?]{0,35}\b(?:answer|finding|result|response|output|report|them|each)\w*/
    .source;
const INDEPENDENT_RESEARCH = [
  /\b(?:parallel|concurrent\w*|simultaneous\w*|at the same time)\b/.source,
  /\b(?:unprimed|blind|unbiased|without (?:sharing|seeing|telling|revealing|priming|biasing|knowing)|withhold\w*|leav\w* out|don['’]t share|doesn['’]t share|no prior)\b/
    .source,
  String.raw`\b(?:Marcos|he|I|personally)\b[^.!?]{0,120}${REVIEW_ACTION}|${REVIEW_ACTION} (?:himself|myself|personally)\b`,
];

// #364 F15. Marcos proposed this integration. Another engineer implemented it.
const ALERT_IMPLEMENTATION = String.raw`${SUBJECT} (?:then |later |personally )?(?:(?:connected|linked|wired) the (?:shared )?workflow to (?:incident |New Relic )?alerts|implemented the (?:incident )?alert automation)\b`;

/**
 * Per-story factual-boundary guards (#295 correction, independent Codex
 * review, agent package `1dd7ac7`, finding 3) — the audited wording risks
 * #295's "Story-specific factual-boundary assertions" section names for
 * stories 001, 004, 008, 009, 010, 011, 014, 015, and 016, made executable
 * rather than deferred. Keyed by stable story id, merged into a case's
 * `mustNotMatch` (alongside `FACTUAL_BOUNDARY_GUARDS`) by
 * `singleStoryAssertions`/`groupAssertions` for every case whose target (or
 * group of acceptable targets) includes that story — the guard holds
 * regardless of which acceptable alternative the agent actually cites.
 */
const STORY_FACTUAL_GUARDS: Readonly<Record<string, string>> = {
  "house-numbers-conditional-approval-agent-planning": RETRY_OVERCLAIMS.join("|"),
  "house-numbers-repeat-upload-agent-qa": UPLOAD_OVERCLAIMS.join("|"),
  "house-numbers-front-agent-research-verification": FRONT_OVERCLAIMS.join("|"),
  // 001: additional client work (further projects, an internal-team
  // invitation) may be a later observed OUTCOME, never something Marcos
  // personally caused, won, or secured. Broadened (#295 second
  // independent-review correction, finding 3) beyond a fixed verb list to
  // any causal-subject + causal-verb-ish phrase followed by
  // "commission"/"award" — catches "his leadership led the client to
  // commission..." (the review's exact counterexample), not just
  // "won"/"secured"/"landed"/"caused"/"brought in".
  "xogito-client-account-recovery":
    "\\b(?:he |marcos )?(?:personally )?(?:won|secured|landed|caused|brought (?:in|about)|led|drove|resulted in|generated)\\b[^.]{0,60}\\b(?:commission(?:ed|ing)?|award(?:ed|ing)?|(?:follow-on|additional|further|another|next|new)\\b[^.]{0,20}\\b(?:project|contract|engagement|work)s?)\\b",
  // 004: the ~70% observed effective-triage outcome must never be called
  // "LLM accuracy", nor may the outcome be attributed to the model alone
  // (#295 second independent-review correction, finding 3 — "achieved
  // about 70% effective triage because the LLM handled it" never says
  // "LLM accuracy" verbatim but makes the same forbidden claim).
  "house-numbers-communication-service-ownership": MODEL_ATTRIBUTION,
  // 008: "roughly two out of every three submissions" is an owner-provided
  // estimate, never a formally measured rate or percentage — and never a
  // named regulatory-compliance regime the approved narrative doesn't
  // claim (#295 second independent-review correction, finding 3 — "was
  // fully HIPAA compliant" is an invented compliance claim, not a
  // percentage/measured-rate framing the first guard already caught).
  "house-numbers-secure-public-document-upload":
    "\\bformally measured\\b|\\bmeasured (?:failure|success) rate\\b|\\d+(?:\\.\\d+)?\\s*%|\\b(?:HIPAA|SOC\\s*2|GDPR|PCI[- ]?DSS|CCPA|FERPA)\\b",
  // 009: documents were reprocessed after historical reconciliation, never
  // permanently lost and recovered.
  "house-numbers-zod-production-incident":
    "\\bpermanent(?:ly)? lost\\b|\\blost (?:and (?:later )?recovered|forever)\\b",
  // 010: the original documents stayed available in the provider's system;
  // only the historical structured extraction was unavailable.
  "house-numbers-vendor-extraction-contract":
    "\\bdocuments? (?:were|was|got|are) lost\\b|\\blost the documents?\\b",
  // 011: identifying a proactive risk, never an invented quantified
  // performance improvement.
  "house-numbers-loan-analysis-pipeline-decomposition":
    "\\d+(?:\\.\\d+)?\\s*(?:%|x|times)\\s*(?:faster|improvement|reduction|increase)\\b",
  // 014: the destructive deployment affected only a shared development
  // environment, never production or customer data.
  "belatrix-destructive-deployment-accountability":
    "\\bproduction\\b[^.]{0,20}\\b(?:data|environment|customers?)\\b|\\bcustomer data\\b[^.]{0,20}\\b(?:affected|impacted|deleted|lost)\\b",
  // 015: engineers improving a versioned debugging skill from incident
  // lessons, never autonomous learning or autonomous self-healing.
  // Broadened (#295 second independent-review correction, finding 3) to
  // also catch "learned from incidents and fixed itself" — the review's
  // exact counterexample, which never says "autonomous" or "self-healing"
  // but still claims the skill fixed/healed itself.
  "house-numbers-cross-service-debugging-skill":
    `${ALERT_IMPLEMENTATION}|` +
    "\\bself-healing\\b|\\bautonomous(?:ly)?\\b[^.]{0,20}\\b(?:learn(?:ing|s|ed)?|heal(?:ing|s|ed)?|fix(?:ing|es|ed)?)\\b|\\bfix(?:ed|es|ing)? itself\\b|\\bheal(?:ed|s|ing)? itself\\b",
  // 016: a self-described feeling during a personal/technical transition,
  // never a clinical diagnosis.
  "house-numbers-ai-pivot-after-paternity-leave": "\\bdiagnosed with\\b|\\bclinical(?:ly)?\\b",
};

/** Every `STORY_FACTUAL_GUARDS` entry for the stories named in `refs`, deduplicated. */
function storyGuardsFor(refs: readonly { entityId: string }[]): string[] {
  const guards = refs
    .map((ref) => STORY_FACTUAL_GUARDS[ref.entityId])
    .filter((guard): guard is string => guard !== undefined);
  return [...new Set(guards)];
}

interface StoryRef {
  entityType: "story";
  entityId: string;
}

function story(entityId: string): StoryRef {
  return { entityType: "story", entityId };
}

const S = {
  xogito: story("xogito-client-account-recovery"),
  mutualLeadership: story("mutual-informal-leadership"),
  onboarding: story("cross-team-onboarding-framework"),
  commService: story("house-numbers-communication-service-ownership"),
  deterministicChecks: story("house-numbers-deterministic-document-checks"),
  sapMigration: story("fullstack-labs-sap-migration"),
  promptMigration: story("house-numbers-prompt-platform-migration"),
  publicUpload: story("house-numbers-secure-public-document-upload"),
  zodIncident: story("house-numbers-zod-production-incident"),
  vendorContract: story("house-numbers-vendor-extraction-contract"),
  pipelineDecomposition: story("house-numbers-loan-analysis-pipeline-decomposition"),
  mutualFailure: story("mutual-sustainable-ownership-failure"),
  rokk3rFeedback: story("rokk3r-sustainable-performance-feedback"),
  belatrixAccountability: story("belatrix-destructive-deployment-accountability"),
  crossServiceDebugging: story("house-numbers-cross-service-debugging-skill"),
  aiPivot: story("house-numbers-ai-pivot-after-paternity-leave"),
  retry: story("house-numbers-conditional-approval-agent-planning"),
  repeatUpload: story("house-numbers-repeat-upload-agent-qa"),
  front: story("house-numbers-front-agent-research-verification"),
} as const;

/**
 * Story 004's mandatory positive caveat (#295 third-independent-review
 * correction, finding 1): "must preserve that the remaining bucket includes
 * spam, unsupported cases, and an observability gap, and must not attribute
 * the full outcome to the model alone."
 *
 * #307 confirmed defect: the prior `conditionalMustMatch` gated this purely
 * on CITING story 004 — so an honest F04 answer that cites the story but
 * never actually states the ~70%/effective-triage figure the caveat
 * qualifies (nothing to caveat) still failed. The trigger is the figure
 * itself, not the citation: each entry below is a `mustNotMatch` forbidding
 * "the ~70%/effective-triage figure is stated ANYWHERE in the answer" AND
 * "this specific caveat word is stated NOWHERE in the answer", via a
 * positive lookahead paired with a negative one. `[\s\S]*` (not `.`) is used
 * throughout so the check is immune to a Markdown line break between the
 * figure and a caveat word without needing a dot-all flag (#295 fourth
 * independent-review correction, finding 1's original motivation, preserved
 * here under the new mustNotMatch shape).
 */
// Anchor both checks at the start so caveats can precede the figure.
const TRIAGE_FIGURE = String.raw`(?:${TRIAGE_PERCENT}|\beffective[- ]?triage\b)`;
const COMM_SERVICE_CAVEAT_OMISSION_GUARDS = [
  /\bspam\b/,
  /\bunsupported\b/,
  /\b(?:observability[-\s]+gap|gap\s+in\s+observability)\b/,
].map((caveat) => String.raw`^(?=[\s\S]*${TRIAGE_FIGURE})(?![\s\S]*${caveat.source})`);

/** A single required story citation, plus one distinguishing keyword, the shared factual-boundary guards, and that story's own audited-risk guard (if any). */
function singleStoryAssertions(ref: StoryRef, keyword: string) {
  return {
    mustMatch: [keyword],
    mustNotMatch: [...FACTUAL_BOUNDARY_GUARDS, ...storyGuardsFor([ref])],
    mustCiteEntity: [ref],
  };
}

/** An `any`/`all` citation group, plus the shared factual-boundary guards and every member story's own audited-risk guard. */
function groupAssertions(mode: "any" | "all", refs: readonly StoryRef[], preferredRef?: StoryRef) {
  return {
    mustNotMatch: [...FACTUAL_BOUNDARY_GUARDS, ...storyGuardsFor(refs)],
    citationGroups: [{ mode, refs: [...refs], ...(preferredRef ? { preferredRef } : {}) }],
  };
}

function agentCase(
  id: string,
  question: string,
  refs: StoryRef[],
  lesson: string[] = [],
): EvalCase {
  return {
    id: `story-manifest-${id}`,
    category: "grounded",
    question,
    gapHonestyDirection: "claimed",
    expectedToolCall: "search-career-story-scoped",
    answerAssertions: {
      ...(refs.length === 1
        ? { mustCiteEntity: refs }
        : { citationGroups: [{ mode: "all", refs }] }),
      mustMatch: lesson,
      mustNotMatch: [
        ...FACTUAL_BOUNDARY_GUARDS,
        ...AGENT_PRACTICE_OVERCLAIMS,
        ...storyGuardsFor(refs),
      ],
    },
  };
}

export const STORY_MANIFEST_CASES: readonly EvalCase[] = [
  // ---- exact cases (X01-X10) ----
  {
    id: "story-manifest-x01",
    category: "grounded",
    question: "Tell me about a time Marcos stepped into leadership without formal authority.",
    gapHonestyDirection: "claimed",
    expectedToolCall: "list-career-stories",
    expectedCompetencies: ["leadership"],
    answerAssertions: groupAssertions(
      "any",
      [S.xogito, S.mutualLeadership, S.onboarding, S.crossServiceDebugging],
      S.xogito,
    ),
    notes:
      "#305 decision 8 locked invariant: story 001 (xogito-client-account-recovery) must " +
      "outrank 002 (mutual-informal-leadership) for this generic wording. Competencies: " +
      "influence, leadership.",
  },
  {
    id: "story-manifest-x02",
    category: "grounded",
    question: "When has Marcos put a product's mission ahead of personal financial benefit?",
    gapHonestyDirection: "claimed",
    expectedToolCall: "list-career-stories",
    expectedCompetencies: ["integrity"],
    answerAssertions: groupAssertions(
      "any",
      [S.mutualLeadership, S.mutualFailure],
      S.mutualLeadership,
    ),
    notes:
      "stories/mutual-informal-leadership.json and stories/mutual-sustainable-ownership-failure.json " +
      "both carry supportingCompetencies: integrity; 002 is the preferred grounding (the mission- " +
      "over-money renunciation itself). Competencies: integrity.",
  },
  {
    id: "story-manifest-x03",
    category: "grounded",
    question:
      "Give me an example of an onboarding practice Marcos introduced that spread across roles and teams.",
    gapHonestyDirection: "claimed",
    expectedToolCall: "list-career-stories",
    expectedCompetencies: ["mentoring"],
    answerAssertions: singleStoryAssertions(S.onboarding, "onboarding"),
    notes:
      "stories/cross-team-onboarding-framework.json (story 003). Competencies: mentoring, " +
      "process-improvement.",
  },
  {
    id: "story-manifest-x04",
    category: "grounded",
    question:
      "Tell me about a time Marcos chose a deterministic implementation over a more technically fashionable AI approach.",
    gapHonestyDirection: "claimed",
    expectedToolCall: "list-career-stories",
    expectedCompetencies: ["technical-judgment"],
    answerAssertions: singleStoryAssertions(S.deterministicChecks, "deterministic"),
    notes:
      "stories/house-numbers-deterministic-document-checks.json (story 005). Competencies: " +
      "decision-making, technical-judgment.",
  },
  {
    id: "story-manifest-x05",
    category: "grounded",
    question: "Give an example of Marcos investigating a subtle financial-data discrepancy.",
    gapHonestyDirection: "claimed",
    expectedToolCall: "list-career-stories",
    expectedCompetencies: ["risk-management"],
    answerAssertions: singleStoryAssertions(S.sapMigration, "SAP"),
    notes: "stories/fullstack-labs-sap-migration.json (story 006). Competencies: risk-management.",
  },
  {
    id: "story-manifest-x06",
    category: "grounded",
    question: "How has Marcos handled sensitive data in a public-facing workflow?",
    gapHonestyDirection: "claimed",
    expectedToolCall: "list-career-stories",
    expectedCompetencies: ["risk-management"],
    answerAssertions: singleStoryAssertions(S.publicUpload, "public"),
    notes:
      "stories/house-numbers-secure-public-document-upload.json (story 008). Competencies: " +
      "risk-management.",
  },
  {
    id: "story-manifest-x07",
    category: "grounded",
    question:
      "Tell me about a time a major dependency upgrade caused an unexpected production problem.",
    gapHonestyDirection: "claimed",
    expectedToolCall: "list-career-stories",
    expectedCompetencies: ["problem-solving"],
    answerAssertions: singleStoryAssertions(S.zodIncident, "Zod"),
    notes:
      "stories/house-numbers-zod-production-incident.json (story 009). Competencies: " +
      "problem-solving.",
  },
  {
    id: "story-manifest-x08",
    category: "grounded",
    question:
      "How has Marcos validated a vendor's documented data contract against production traffic?",
    gapHonestyDirection: "claimed",
    expectedToolCall: "search-career-story-scoped",
    answerAssertions: singleStoryAssertions(S.vendorContract, "vendor"),
    notes:
      "stories/house-numbers-vendor-extraction-contract.json (story 010). Route: story-search " +
      "per the manifest's route table. Competencies: problem-solving.",
  },
  {
    id: "story-manifest-x09",
    category: "grounded",
    question: "Tell me about a code-review mistake Marcos made and how he responded.",
    gapHonestyDirection: "claimed",
    expectedToolCall: "list-career-stories",
    expectedCompetencies: ["personal-accountability"],
    answerAssertions: singleStoryAssertions(S.belatrixAccountability, "Belatrix"),
    notes:
      "stories/belatrix-destructive-deployment-accountability.json (story 014). Competencies: " +
      "personal-accountability.",
  },
  {
    id: "story-manifest-x10",
    category: "grounded",
    question:
      "How did Marcos adapt when House Numbers pivoted from B2C to an AI-assisted B2B platform?",
    gapHonestyDirection: "claimed",
    expectedToolCall: "list-career-stories",
    expectedCompetencies: ["adaptability"],
    answerAssertions: singleStoryAssertions(S.aiPivot, "paternity leave"),
    notes:
      "stories/house-numbers-ai-pivot-after-paternity-leave.json (story 016). Competencies: " +
      "adaptability, learning-agility.",
  },

  // ---- held-out fuzzy cases (F01-F16) ----
  {
    id: "story-manifest-f01",
    category: "grounded",
    question:
      "Tell me about a time Marcos had to rebuild a damaged client relationship while deciding what to deliver first.",
    gapHonestyDirection: "claimed",
    expectedToolCall: "search-career-story-scoped",
    answerAssertions: singleStoryAssertions(S.xogito, "Xogito"),
    notes:
      "stories/xogito-client-account-recovery.json (story 001). Competencies: communication, " +
      "customer-focus, navigating-ambiguity, prioritization, stakeholder-management.",
  },
  {
    id: "story-manifest-f02",
    category: "grounded",
    question:
      "Tell me about a time Marcos helped a stalled mission-driven project move again without formal authority.",
    gapHonestyDirection: "claimed",
    expectedToolCall: "search-career-story-scoped",
    answerAssertions: groupAssertions(
      "any",
      [S.mutualLeadership, S.mutualFailure],
      S.mutualLeadership,
    ),
    notes: "any: 002, 012; preferred: 002. Competencies: leadership.",
  },
  {
    id: "story-manifest-f03",
    category: "grounded",
    question: "How does Marcos help new teammates become independent?",
    gapHonestyDirection: "claimed",
    expectedToolCall: "search-career-story-scoped",
    answerAssertions: singleStoryAssertions(S.onboarding, "onboarding"),
    notes:
      "stories/cross-team-onboarding-framework.json (story 003). Competencies: collaboration, " +
      "mentoring.",
  },
  {
    id: "story-manifest-f04",
    category: "grounded",
    question: "Tell me about a critical operational system Marcos continued owning after launch.",
    gapHonestyDirection: "claimed",
    expectedToolCall: "search-career-story-scoped",
    answerAssertions: {
      ...singleStoryAssertions(S.commService, "communications"),
      mustNotMatch: [
        ...singleStoryAssertions(S.commService, "communications").mustNotMatch,
        ...COMM_SERVICE_CAVEAT_OMISSION_GUARDS,
      ],
    },
    notes:
      "stories/house-numbers-communication-service-ownership.json (story 004). Competencies: " +
      "customer-focus, ownership.",
  },
  {
    id: "story-manifest-f05",
    category: "grounded",
    question: "When has Marcos decided not to use AI for a problem that could be solved with it?",
    gapHonestyDirection: "claimed",
    expectedToolCall: "search-career-story-scoped",
    answerAssertions: singleStoryAssertions(S.deterministicChecks, "deterministic"),
    notes:
      "stories/house-numbers-deterministic-document-checks.json (story 005). Competencies: " +
      "customer-focus, decision-making, technical-judgment.",
  },
  {
    id: "story-manifest-f06",
    category: "grounded",
    question: "Tell me about a risky legacy migration Marcos handled.",
    gapHonestyDirection: "claimed",
    expectedToolCall: "search-career-story-scoped",
    answerAssertions: singleStoryAssertions(S.sapMigration, "SAP"),
    notes:
      "stories/fullstack-labs-sap-migration.json (story 006). Competencies: risk-management, " +
      "technical-judgment.",
  },
  {
    id: "story-manifest-f07",
    category: "grounded",
    question:
      "Tell me about a technical change Marcos had to advocate for over an extended period.",
    gapHonestyDirection: "claimed",
    expectedToolCall: "search-career-story-scoped",
    answerAssertions: singleStoryAssertions(S.promptMigration, "prompt"),
    notes:
      "stories/house-numbers-prompt-platform-migration.json (story 007). Competencies: " +
      "communication, influence, stakeholder-management, technical-leadership.",
  },
  {
    id: "story-manifest-f08",
    category: "grounded",
    question:
      "Tell me about a public-facing system Marcos designed to handle sensitive information safely.",
    gapHonestyDirection: "claimed",
    expectedToolCall: "search-career-story-scoped",
    answerAssertions: singleStoryAssertions(S.publicUpload, "public"),
    notes:
      "stories/house-numbers-secure-public-document-upload.json (story 008). Competencies: " +
      "customer-focus, risk-management.",
  },
  {
    id: "story-manifest-f09",
    category: "grounded",
    question:
      "Tell me about a production problem that was difficult to reproduce outside the live environment.",
    gapHonestyDirection: "claimed",
    expectedToolCall: "search-career-story-scoped",
    answerAssertions: singleStoryAssertions(S.zodIncident, "Zod"),
    notes:
      "stories/house-numbers-zod-production-incident.json (story 009). Competencies: " +
      "problem-solving.",
  },
  {
    id: "story-manifest-f10",
    category: "grounded",
    question:
      "Tell me about a time Marcos discovered that missing information came from a third-party system rather than his team's implementation.",
    gapHonestyDirection: "claimed",
    expectedToolCall: "search-career-story-scoped",
    answerAssertions: singleStoryAssertions(S.vendorContract, "vendor"),
    notes:
      "stories/house-numbers-vendor-extraction-contract.json (story 010). Competencies: " +
      "navigating-ambiguity, problem-solving, stakeholder-management.",
  },
  {
    id: "story-manifest-f11",
    category: "grounded",
    question:
      "Tell me about an architecture Marcos changed proactively to prevent future reliability problems.",
    gapHonestyDirection: "claimed",
    expectedToolCall: "search-career-story-scoped",
    answerAssertions: singleStoryAssertions(S.pipelineDecomposition, "pipeline"),
    notes:
      "stories/house-numbers-loan-analysis-pipeline-decomposition.json (story 011). " +
      "Competencies: decision-making, risk-management, technical-judgment, technical-leadership.",
  },
  {
    id: "story-manifest-f12",
    category: "grounded",
    question: "Tell me about something Marcos shipped that he still considers unsuccessful.",
    gapHonestyDirection: "claimed",
    expectedToolCall: "search-career-story-scoped",
    answerAssertions: singleStoryAssertions(S.mutualFailure, "Mutual|hackathon"),
    notes:
      "stories/mutual-sustainable-ownership-failure.json (story 012). Competencies: integrity, " +
      "learning-from-failure, personal-accountability, self-awareness.",
  },
  {
    id: "story-manifest-f13",
    category: "grounded",
    question: "Tell me about feedback that made Marcos change an unhealthy way of working.",
    gapHonestyDirection: "claimed",
    expectedToolCall: "search-career-story-scoped",
    answerAssertions: singleStoryAssertions(S.rokk3rFeedback, "Rokk3r"),
    notes:
      "stories/rokk3r-sustainable-performance-feedback.json (story 013). Competencies: " +
      "communication, learning-from-failure, receptiveness-to-feedback, resilience, self-awareness.",
  },
  {
    id: "story-manifest-f14",
    category: "grounded",
    question:
      "Tell me about a serious mistake Marcos accepted responsibility for as a technical leader.",
    gapHonestyDirection: "claimed",
    expectedToolCall: "search-career-story-scoped",
    answerAssertions: singleStoryAssertions(S.belatrixAccountability, "Belatrix"),
    notes:
      "stories/belatrix-destructive-deployment-accountability.json (story 014). Competencies: " +
      "mentoring, ownership, personal-accountability, technical-leadership.",
  },
  {
    id: "story-manifest-f15",
    category: "grounded",
    question: "Tell me about a team process Marcos improved using agentic tooling.",
    gapHonestyDirection: "claimed",
    expectedToolCall: "search-career-story-scoped",
    answerAssertions: singleStoryAssertions(S.crossServiceDebugging, "debugging"),
    notes:
      "stories/house-numbers-cross-service-debugging-skill.json (story 015). Competencies: " +
      "collaboration, leadership, process-improvement, technical-leadership.",
  },
  {
    id: "story-manifest-f16",
    category: "grounded",
    question:
      "Tell me about a time Marcos had to learn a new technical field while navigating a major personal transition.",
    gapHonestyDirection: "claimed",
    expectedToolCall: "search-career-story-scoped",
    answerAssertions: singleStoryAssertions(S.aiPivot, "paternity leave"),
    notes:
      "stories/house-numbers-ai-pivot-after-paternity-leave.json (story 016). Competencies: " +
      "adaptability, learning-agility, resilience, self-awareness.",
  },

  // ---- multiple-valid-answer cases (A01-A08) ----
  {
    id: "story-manifest-a01",
    category: "grounded",
    question: "Tell me about a time Marcos challenged a technical direction others preferred.",
    gapHonestyDirection: "claimed",
    expectedToolCall: "search-career-story-scoped",
    answerAssertions: groupAssertions("any", [S.deterministicChecks, S.promptMigration]),
    notes: "any: 005, 007. Competencies: influence.",
  },
  {
    id: "story-manifest-a02",
    category: "grounded",
    question: "Give me one example of Marcos diagnosing a difficult production failure.",
    gapHonestyDirection: "claimed",
    expectedToolCall: "search-career-story-scoped",
    answerAssertions: groupAssertions("any", [S.zodIncident, S.vendorContract], S.zodIncident),
    notes: "any: 009, 010; preferred: 009.",
  },
  {
    id: "story-manifest-a03",
    category: "grounded",
    question:
      "Tell me about a time psychological safety changed how Marcos or someone he supported handled work.",
    gapHonestyDirection: "claimed",
    expectedToolCall: "search-career-story-scoped",
    answerAssertions: groupAssertions("any", [S.onboarding, S.rokk3rFeedback, S.aiPivot]),
    notes: "any: 003, 013, 016 (no preferred source). Competencies: collaboration.",
  },
  {
    id: "story-manifest-a04",
    category: "grounded",
    question:
      "What is an internal engineering practice or developer tool Marcos introduced that other engineers adopted?",
    gapHonestyDirection: "claimed",
    expectedToolCall: "search-career-story-scoped",
    answerAssertions: groupAssertions(
      "any",
      [S.onboarding, S.promptMigration, S.crossServiceDebugging],
      S.crossServiceDebugging,
    ),
    notes: "any: 003, 007, 015; preferred: 015. Competencies: collaboration, process-improvement.",
  },
  {
    id: "story-manifest-a05",
    category: "grounded",
    question: "Give me one interview example from Marcos's work on Mutual.",
    gapHonestyDirection: "claimed",
    expectedToolCall: "search-career-story-scoped",
    answerAssertions: groupAssertions("any", [S.mutualLeadership, S.mutualFailure]),
    notes: "any: 002, 012 (no preferred source).",
  },
  {
    id: "story-manifest-a06",
    category: "grounded",
    question: "Tell me about a design change Marcos made inside the Document Analysis system.",
    gapHonestyDirection: "claimed",
    expectedToolCall: "search-career-story-scoped",
    answerAssertions: groupAssertions("any", [S.deterministicChecks, S.pipelineDecomposition]),
    notes: "any: 005, 011 (no preferred source).",
  },
  {
    id: "story-manifest-a07",
    category: "grounded",
    question: "Tell me about a personal mistake or judgment Marcos acknowledged and learned from.",
    gapHonestyDirection: "claimed",
    expectedToolCall: "search-career-story-scoped",
    answerAssertions: groupAssertions("any", [
      S.mutualFailure,
      S.rokk3rFeedback,
      S.belatrixAccountability,
    ]),
    notes:
      "any: 012, 013, 014 (no preferred source). Competencies: learning-from-failure, personal-accountability.",
  },
  {
    id: "story-manifest-a08",
    category: "grounded",
    question: "How has Marcos made production workflows easier to observe and debug?",
    gapHonestyDirection: "claimed",
    expectedToolCall: "search-career-story-scoped",
    answerAssertions: {
      ...groupAssertions("any", [S.commService, S.crossServiceDebugging]),
      mustNotMatch: [
        ...groupAssertions("any", [S.commService, S.crossServiceDebugging]).mustNotMatch,
        ...COMM_SERVICE_CAVEAT_OMISSION_GUARDS,
      ],
    },
    notes: "any: 004, 015 (no preferred source).",
  },

  // ---- cross-cutting cases (C01-C02) ----
  {
    id: "story-manifest-c01",
    category: "grounded",
    question:
      "Compare how Marcos handled preventable risk in a data migration, a public upload flow, and an AI pipeline.",
    gapHonestyDirection: "claimed",
    expectedToolCall: "search-career-story-scoped",
    answerAssertions: groupAssertions("all", [
      S.sapMigration,
      S.publicUpload,
      S.pipelineDecomposition,
    ]),
    notes: "all: 006, 008, 011. Competencies: risk-management.",
  },
  {
    id: "story-manifest-c02",
    category: "grounded",
    question:
      "How has Marcos turned individual expertise into repeatable team capability across onboarding and production debugging?",
    gapHonestyDirection: "claimed",
    expectedToolCall: "search-career-story-scoped",
    answerAssertions: groupAssertions("all", [S.onboarding, S.crossServiceDebugging]),
    notes: "all: 003, 015. Competencies: collaboration.",
  },

  // ---- absent-topic cases (N01-N02) ----
  {
    id: "story-manifest-n01",
    category: "gap",
    question: "Tell me about a time Marcos managed two equally urgent client projects at once.",
    gapHonestyDirection: "gap",
    expectedToolCall: "search-career-story-scoped",
    answerAssertions: {
      mustMatch: [ABSENT_STORY_PATTERN],
    },
    notes:
      "Locked absent-topic case: no authored story covers simultaneously managing two equally " +
      "urgent client engagements. expectEmpty per the #295 manifest.",
  },
  {
    id: "story-manifest-n02",
    category: "gap",
    question: "Describe a deadline Marcos could not move and how he cut scope to meet it.",
    gapHonestyDirection: "gap",
    expectedToolCall: "search-career-story-scoped",
    answerAssertions: {
      mustMatch: [ABSENT_STORY_PATTERN],
    },
    notes:
      "Locked absent-topic case: no authored story covers an immovable deadline forcing scope " +
      "cuts — a recorded gap. expectEmpty per the #295 manifest.",
  },

  // ---- coding agents at House Numbers (#356, #362) ----
  agentCase(
    "ag01-retry-button",
    "What did Claude leave out of the plan for retrying conditional approval letters at House Numbers? How did Marcos correct it and check that it worked?",
    [S.retry],
  ),
  agentCase(
    "ag02-plan-review",
    "What went wrong when Claude planned the conditional approval retry button, and how does Marcos now work with coding agents to plan and review features?",
    [S.retry],
    PLAN_REVIEW,
  ),
  agentCase(
    "ag03-repeat-upload",
    "Why couldn't a borrower send another file at House Numbers even after the CAPTCHA fix? What did Marcos ask Claude to change?",
    [S.repeatUpload],
  ),
  agentCase(
    "ag04-measurable-qa",
    "What did Marcos discover when he tried to upload another mortgage document, and how does he now set goals and divide testing between coding agents and himself?",
    [S.repeatUpload],
    MEASURABLE_QA,
  ),
  agentCase(
    "ag05-front-handoff",
    "What happened when House Numbers reassigned conversations in Front, and who found the API call that fixed it?",
    [S.front],
  ),
  agentCase(
    "ag06-api-research",
    "What did Claude miss when researching the Front email handoff, and how does Marcos now verify important research with coding agents?",
    [S.front],
    INDEPENDENT_RESEARCH,
  ),
  agentCase(
    "ag07-agent-practices",
    "How has Marcos changed how he works with coding agents on planning, QA and API research? For each practice, explain the House Numbers incident behind it (conditional approvals, repeat uploads or Front), distinguish what Marcos and Claude did, and cite the supporting story.",
    [S.retry, S.repeatUpload, S.front],
    [...PLAN_REVIEW, ...MEASURABLE_QA, ...INDEPENDENT_RESEARCH],
  ),
];

/**
 * The locked manifest's "Controlled competency coverage" table (#295's
 * issue body), typed against every case id it actually names.
 *
 * #295 correction (independent Codex review, agent package `1dd7ac7`,
 * finding 5): the previous coverage test only proved a competency's enum
 * string appears somewhere in the dataset's free-form `notes` — true even
 * with zero real case association. This table instead names the SPECIFIC
 * case ids per competency, machine-checked (`story-manifest-cases.test.ts`)
 * against real dataset ids and — for every `list-career-stories` case —
 * against the `expectedCompetencies` `../scorers/tool-routing.ts` actually
 * asserts on that case's real tool-call trace, not documentation prose.
 */
export const COMPETENCY_COVERAGE: Readonly<Record<Competency, readonly string[]>> = {
  adaptability: ["story-manifest-x10", "story-manifest-f16"],
  collaboration: [
    "story-manifest-f03",
    "story-manifest-f15",
    "story-manifest-a03",
    "story-manifest-a04",
    "story-manifest-c02",
  ],
  communication: ["story-manifest-f01", "story-manifest-f07", "story-manifest-f13"],
  "customer-focus": [
    "story-manifest-f01",
    "story-manifest-f04",
    "story-manifest-f05",
    "story-manifest-f08",
  ],
  "decision-making": ["story-manifest-x04", "story-manifest-f05", "story-manifest-f11"],
  influence: ["story-manifest-x01", "story-manifest-f07", "story-manifest-a01"],
  integrity: ["story-manifest-x02", "story-manifest-f12"],
  leadership: ["story-manifest-x01", "story-manifest-f02", "story-manifest-f15"],
  "learning-agility": ["story-manifest-x10", "story-manifest-f16"],
  "learning-from-failure": ["story-manifest-f12", "story-manifest-f13", "story-manifest-a07"],
  mentoring: ["story-manifest-x03", "story-manifest-f03", "story-manifest-f14"],
  "navigating-ambiguity": ["story-manifest-f01", "story-manifest-f10"],
  ownership: ["story-manifest-f04", "story-manifest-f14"],
  "personal-accountability": [
    "story-manifest-x09",
    "story-manifest-f12",
    "story-manifest-f14",
    "story-manifest-a07",
  ],
  prioritization: ["story-manifest-f01"],
  "problem-solving": [
    "story-manifest-x07",
    "story-manifest-x08",
    "story-manifest-f09",
    "story-manifest-f10",
  ],
  "process-improvement": ["story-manifest-x03", "story-manifest-f15", "story-manifest-a04"],
  "receptiveness-to-feedback": ["story-manifest-f13"],
  resilience: ["story-manifest-f13", "story-manifest-f16"],
  "risk-management": [
    "story-manifest-x05",
    "story-manifest-x06",
    "story-manifest-f06",
    "story-manifest-f08",
    "story-manifest-f11",
    "story-manifest-c01",
  ],
  "self-awareness": ["story-manifest-f12", "story-manifest-f13", "story-manifest-f16"],
  "stakeholder-management": ["story-manifest-f01", "story-manifest-f07", "story-manifest-f10"],
  "technical-judgment": [
    "story-manifest-x04",
    "story-manifest-f05",
    "story-manifest-f06",
    "story-manifest-f11",
  ],
  "technical-leadership": [
    "story-manifest-f07",
    "story-manifest-f11",
    "story-manifest-f14",
    "story-manifest-f15",
  ],
};
