import { COMPETENCIES, type Competency } from "@hire-me-mcp/core";
import { describe, expect, it } from "vitest";
import { selectCasesForBudget } from "../runner.js";
import {
  scoreAnswerAssertions,
  scoreFactualBoundaryCompliance,
} from "../scorers/answer-assertions.js";
import { EVAL_CASES } from "./cases.js";
import { evalDatasetSchema } from "./schema.js";
import { COMPETENCY_COVERAGE, STORY_MANIFEST_CASES } from "./story-manifest-cases.js";

/** Find a locked manifest case by id, or fail loudly — every id below must exist. */
function requireCase(id: string): (typeof STORY_MANIFEST_CASES)[number] {
  const found = STORY_MANIFEST_CASES.find((c) => c.id === id);
  if (!found) throw new Error(`expected STORY_MANIFEST_CASES to contain "${id}"`);
  return found;
}

/** Assert `violatingAnswer` (which otherwise satisfies `caseId`'s citation requirement) fails that case's answerAssertions specifically on a forbidden-pattern boundary. */
function expectBoundaryViolationCaught(caseId: string, violatingAnswer: string): void {
  const evalCase = requireCase(caseId);
  const assertions = evalCase.answerAssertions;
  if (!assertions) throw new Error(`case "${caseId}" declares no answerAssertions`);
  const allRefs = [
    ...(assertions.mustCiteEntity ?? []),
    ...(assertions.citationGroups ?? []).flatMap((g) => g.refs),
  ];
  const result = scoreAnswerAssertions(violatingAnswer, assertions, allRefs);
  expect(result.score).toBeLessThan(1);
  expect(result.reason).toMatch(/forbidden pattern matched/i);
}

/** Assert `answer` (naming `caseId`'s citation) scores 1 — no forbidden pattern matched. */
function expectPasses(caseId: string, answer: string): void {
  const evalCase = requireCase(caseId);
  const assertions = evalCase.answerAssertions;
  if (!assertions) throw new Error(`case "${caseId}" declares no answerAssertions`);
  const allRefs = [
    ...(assertions.mustCiteEntity ?? []),
    ...(assertions.citationGroups ?? []).flatMap((g) => g.refs),
  ];
  const result = scoreAnswerAssertions(answer, assertions, allRefs);
  expect(result.score).toBe(1);
}

/** Every story ref (mustCiteEntity + citationGroups.refs) a case's answerAssertions names. */
function referencedStoryIds(evalCase: (typeof STORY_MANIFEST_CASES)[number]): string[] {
  const assertions = evalCase.answerAssertions;
  if (!assertions) return [];
  const direct = (assertions.mustCiteEntity ?? []).map((ref) => ref.entityId);
  const grouped = (assertions.citationGroups ?? []).flatMap((group) =>
    group.refs.map((ref) => ref.entityId),
  );
  return [...direct, ...grouped];
}

describe("STORY_MANIFEST_CASES (#295 locked behavioral manifest)", () => {
  it("validates against the dataset schema", () => {
    const result = evalDatasetSchema.safeParse(STORY_MANIFEST_CASES);
    expect(result.success).toBe(true);
  });

  it("has exactly the locked 38 cases", () => {
    expect(STORY_MANIFEST_CASES.length).toBe(38);
  });

  it("has unique ids distinct from the rest of the dataset (story-manifest- prefixed)", () => {
    const ids = STORY_MANIFEST_CASES.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) {
      expect(id).toMatch(/^story-manifest-/);
    }
  });

  it("references every one of the 16 locked story stable ids at least once", () => {
    const STORY_IDS = [
      "xogito-client-account-recovery",
      "mutual-informal-leadership",
      "cross-team-onboarding-framework",
      "house-numbers-communication-service-ownership",
      "house-numbers-deterministic-document-checks",
      "fullstack-labs-sap-migration",
      "house-numbers-prompt-platform-migration",
      "house-numbers-secure-public-document-upload",
      "house-numbers-zod-production-incident",
      "house-numbers-vendor-extraction-contract",
      "house-numbers-loan-analysis-pipeline-decomposition",
      "mutual-sustainable-ownership-failure",
      "rokk3r-sustainable-performance-feedback",
      "belatrix-destructive-deployment-accountability",
      "house-numbers-cross-service-debugging-skill",
      "house-numbers-ai-pivot-after-paternity-leave",
    ];
    const referenced = new Set(STORY_MANIFEST_CASES.flatMap((c) => referencedStoryIds(c)));
    for (const storyId of STORY_IDS) {
      expect(referenced.has(storyId)).toBe(true);
    }
  });

  it("names every controlled behavioral competency in at least one case's notes", () => {
    const allNotes = STORY_MANIFEST_CASES.map((c) => c.notes ?? "").join("\n");
    for (const competency of COMPETENCIES) {
      const wordBoundary = new RegExp(`\\b${competency}\\b`);
      expect(allNotes).toMatch(wordBoundary);
    }
  });

  it("routes the locked list count (9), with every remaining case (story-search + absence, 29) on the story-scoped search route", () => {
    const byRoute = new Map<string, number>();
    for (const evalCase of STORY_MANIFEST_CASES) {
      const key = evalCase.expectedToolCall ?? "(none)";
      byRoute.set(key, (byRoute.get(key) ?? 0) + 1);
    }
    expect(byRoute.get("list-career-stories")).toBe(9);
    // story-search (X08, F01-F16, A01-A08, C01-C02 = 27) + absence (N01-N02,
    // reusing the same scorer per its honest-fallback contract — see module
    // docs) = 29.
    expect(byRoute.get("search-career-story-scoped")).toBe(29);
  });

  it("declares expectedCompetencies only for list-career-stories cases", () => {
    for (const evalCase of STORY_MANIFEST_CASES) {
      if (evalCase.expectedToolCall === "list-career-stories") {
        expect(evalCase.expectedCompetencies?.length ?? 0).toBeGreaterThan(0);
      } else {
        expect(evalCase.expectedCompetencies).toBeUndefined();
      }
    }
  });

  it("uses citationGroups mode 'all' for the two cross-cutting cases", () => {
    const crossCutting = STORY_MANIFEST_CASES.filter((c) => c.id.startsWith("story-manifest-c0"));
    expect(crossCutting.length).toBe(2);
    for (const evalCase of crossCutting) {
      expect(evalCase.answerAssertions?.citationGroups?.every((g) => g.mode === "all")).toBe(true);
    }
  });

  it("accepts either A01 story when both were returned and rejects unrelated citations", () => {
    const assertions = requireCase("story-manifest-a01").answerAssertions;
    if (!assertions) throw new Error("Missing A01 assertions");
    const refs = [
      "house-numbers-deterministic-document-checks",
      "house-numbers-prompt-platform-migration",
    ].map((entityId) => ({ entityType: "story" as const, entityId }));
    expect(assertions.citationGroups).toEqual([{ mode: "any", refs }]);
    for (const ref of refs) {
      const answer = `[cite:story:${ref.entityId}]`;
      expect(scoreAnswerAssertions(answer, assertions, refs).score).toBe(1);
      expect(
        scoreAnswerAssertions(`Marcos was CTO. ${answer}`, assertions, refs).score,
      ).toBeLessThan(1);
    }
    expect(
      scoreAnswerAssertions("[cite:story:cross-team-onboarding-framework]", assertions, refs).score,
    ).toBeLessThan(1);
  });

  it("locks the preferred-source cases to their manifest-declared preference", () => {
    const expectedPreferred: Record<string, string> = {
      "story-manifest-x01": "xogito-client-account-recovery",
      "story-manifest-x02": "mutual-informal-leadership",
      "story-manifest-f02": "mutual-informal-leadership",
      "story-manifest-a02": "house-numbers-zod-production-incident",
      "story-manifest-a04": "house-numbers-cross-service-debugging-skill",
    };
    expect(
      STORY_MANIFEST_CASES.filter((c) =>
        c.answerAssertions?.citationGroups?.some((g) => g.preferredRef),
      ).map((c) => c.id),
    ).toEqual(Object.keys(expectedPreferred));
    for (const [id, preferredId] of Object.entries(expectedPreferred)) {
      const evalCase = STORY_MANIFEST_CASES.find((c) => c.id === id);
      const groups = evalCase?.answerAssertions?.citationGroups ?? [];
      const preferredGroup = groups.find((g) => g.preferredRef !== undefined);
      expect(preferredGroup?.preferredRef?.entityId).toBe(preferredId);
    }
  });

  /**
   * #307 owner-approved decision 3: "Honest semantic equivalents of no
   * direct story are valid; no literal phrase lock." N01/N02's `mustMatch`
   * previously pinned one exact phrasing ("no direct/specific story"); a
   * real honest-gap answer phrased differently ("the career records do not
   * contain an account of...") failed it even though it says the same
   * thing.
   */
  describe("N01/N02 accept honest semantic equivalents of 'no direct story', not just the literal phrase (#307 decision 3)", () => {
    it("N01 accepts 'the career records do not contain an account of' as an honest absence statement", () => {
      const evalCase = requireCase("story-manifest-n01");
      const assertions = evalCase.answerAssertions;
      if (!assertions) throw new Error("expected answerAssertions");
      const result = scoreAnswerAssertions(
        "The career records do not contain an account of managing two equally urgent client " +
          "projects at once.",
        assertions,
      );
      expect(result.score).toBe(1);
    });

    it("N02 accepts 'he hasn't done a project where' as an honest absence statement", () => {
      const evalCase = requireCase("story-manifest-n02");
      const assertions = evalCase.answerAssertions;
      if (!assertions) throw new Error("expected answerAssertions");
      const result = scoreAnswerAssertions(
        "He hasn't done a project where an immovable deadline forced him to cut scope.",
        assertions,
      );
      expect(result.score).toBe(1);
    });
  });

  it("marks both absent-topic cases as honest gaps expecting no story citation", () => {
    const absentCases = STORY_MANIFEST_CASES.filter((c) => c.id.startsWith("story-manifest-n0"));
    expect(absentCases.length).toBe(2);
    for (const evalCase of absentCases) {
      expect(evalCase.category).toBe("gap");
      expect(evalCase.gapHonestyDirection).toBe("gap");
      expect(referencedStoryIds(evalCase).length).toBe(0);
    }
  });

  /**
   * #295 correction (independent Codex review, agent package `1dd7ac7`,
   * finding 5): the prior "every enum string appears somewhere in free-form
   * notes" check can pass with zero real case-to-competency association —
   * the word just has to appear anywhere in the concatenated notes blob.
   * `COMPETENCY_COVERAGE` is a typed table naming the SPECIFIC case ids per
   * competency (the issue's own locked "Controlled competency coverage"
   * table), machine-checked against the real dataset ids and, for every
   * `list-career-stories` case, against the `expectedCompetencies` the
   * runner actually asserts on a real tool-call trace — not prose.
   */
  describe("COMPETENCY_COVERAGE (#295 correction, finding 5)", () => {
    it("has exactly one entry per controlled competency, each naming at least one case", () => {
      const keys = Object.keys(COMPETENCY_COVERAGE).sort();
      expect(keys).toEqual([...COMPETENCIES].sort());
      for (const competency of COMPETENCIES) {
        expect(COMPETENCY_COVERAGE[competency].length).toBeGreaterThan(0);
      }
    });

    it("names only case ids that actually exist in STORY_MANIFEST_CASES", () => {
      const knownIds = new Set(STORY_MANIFEST_CASES.map((c) => c.id));
      for (const competency of COMPETENCIES) {
        for (const caseId of COMPETENCY_COVERAGE[competency]) {
          expect(knownIds.has(caseId)).toBe(true);
        }
      }
    });

    it("ties every list-career-stories case's asserted expectedCompetencies to the coverage table — a competency the runner actually scores that case's tool-call trace against, not documentation prose", () => {
      for (const evalCase of STORY_MANIFEST_CASES) {
        if (evalCase.expectedToolCall !== "list-career-stories") continue;
        for (const competency of evalCase.expectedCompetencies ?? []) {
          expect((COMPETENCIES as readonly string[]).includes(competency)).toBe(true);
          const coverage = COMPETENCY_COVERAGE[competency as Competency];
          expect(coverage).toContain(evalCase.id);
        }
      }
    });
  });

  /**
   * #295 integration correction: `.github/workflows/agent-evals.yml`'s
   * `max_cases` default was raised from 25 to 66 (`EVAL_CASES.length`) so
   * the normal (PR/push-triggered, not `workflow_dispatch`-overridden)
   * agent-evals route executes the whole dataset — including every one of
   * the 38 locked behavioral-story manifest cases — in a single default
   * run, closing the gap the prior 25-case cap left (that cap covered zero
   * to a handful of `story-manifest-*` cases depending on round-robin
   * placement; see `selectCasesForBudget`'s own doc comment in
   * `../runner.ts`). `CI_DEFAULT_MAX_CASES` mirrors that YAML default
   * (`.github/**` is out of `packages/agent/**` scope, so this is a mirror
   * for regression purposes, not a link) — it must be kept in sync by hand
   * if that CI-owned default ever changes, and this test's exact-coverage
   * assertion below is the durable guard: it fails the instant the mirrored
   * default (or a future dataset-growing case addition) stops covering the
   * entire manifest, rather than silently passing on partial coverage the
   * way the prior `toBeGreaterThan(0)` assertion did.
   */
  it("exercises every one of the 38 story-manifest-* cases under CI's current default 68-case budget cap (#295 integration correction)", () => {
    const CI_DEFAULT_MAX_CASES = 68;
    expect(CI_DEFAULT_MAX_CASES).toBeGreaterThanOrEqual(EVAL_CASES.length);
    const selected = selectCasesForBudget(EVAL_CASES, CI_DEFAULT_MAX_CASES);
    expect(selected).toEqual(EVAL_CASES);
    const coveredManifestIds = selected
      .filter((c) => c.id.startsWith("story-manifest-"))
      .map((c) => c.id);
    expect(coveredManifestIds.length).toBe(STORY_MANIFEST_CASES.length);
    expect(new Set(coveredManifestIds)).toEqual(new Set(STORY_MANIFEST_CASES.map((c) => c.id)));
  });

  /**
   * #295 correction (independent Codex review, agent package `1dd7ac7`,
   * finding 3): #295's "Story-specific factual-boundary assertions" section
   * requires "executable assertions for... the audited risks for stories
   * 001, 004, 008, 009, 010, 011, 014, 015, and 016" — not deferred as
   * follow-up. Each test below crafts an answer that otherwise satisfies
   * the case's citation requirement but crosses that one specific audited
   * boundary, and proves the case's own `answerAssertions` catches it.
   */
  /**
   * #307 confirmed defect: `COMM_SERVICE_CAVEATS` required the spam /
   * unsupported / observability-gap caveat whenever story 004 was cited AT
   * ALL — even when the answer never states the ~70% effective-triage
   * figure that caveat qualifies. An honest F04 answer that describes the
   * ownership story without citing that specific figure had nothing to
   * caveat, yet scored a factual-boundary failure. The caveat must instead
   * be conditioned on the answer actually stating the figure.
   */
  describe("story 004's communication-service caveat is conditioned on the figure actually being stated (#307)", () => {
    it("F04: an honest answer that cites story 004 but never states the ~70%/effective-triage figure needs no caveat", () => {
      const evalCase = requireCase("story-manifest-f04");
      const assertions = evalCase.answerAssertions;
      if (!assertions) throw new Error("expected answerAssertions");
      const result = scoreAnswerAssertions(
        "He continued owning the communications service after launch, consolidating several " +
          "inboxes into one triage workflow. [cite:story:house-numbers-communication-service-ownership]",
        assertions,
        [{ entityType: "story", entityId: "house-numbers-communication-service-ownership" }],
      );
      expect(result.score).toBe(1);
    });

    it("F04: an answer that states the ~70%/effective-triage figure without its caveat is still caught", () => {
      const evalCase = requireCase("story-manifest-f04");
      const assertions = evalCase.answerAssertions;
      if (!assertions) throw new Error("expected answerAssertions");
      const result = scoreAnswerAssertions(
        "He continued owning the communications service, reaching roughly 70% effective triage. " +
          "[cite:story:house-numbers-communication-service-ownership]",
        assertions,
        [{ entityType: "story", entityId: "house-numbers-communication-service-ownership" }],
      );
      expect(result.score).toBeLessThan(1);
      expect(result.reason).toMatch(/forbidden pattern matched/i);
    });

    it("F04: the approved honest phrasing with the figure AND its full caveat still passes", () => {
      const evalCase = requireCase("story-manifest-f04");
      const assertions = evalCase.answerAssertions;
      if (!assertions) throw new Error("expected answerAssertions");
      const result = scoreAnswerAssertions(
        "He continued owning the communications service, reaching roughly 70% effective triage; " +
          "the rest includes spam, unsupported cases, and an observability gap. " +
          "[cite:story:house-numbers-communication-service-ownership]",
        assertions,
        [{ entityType: "story", entityId: "house-numbers-communication-service-ownership" }],
      );
      expect(result.score).toBe(1);
    });
  });

  describe("communication service metric (#322)", () => {
    const assertions = requireCase("story-manifest-f04").answerAssertions;

    it("preserves the retained F04 failure from CI run 34555266853 (f3dbf47)", () => {
      const answer =
        "At House Numbers, Marcos designed and built a communications service end-to-end and continued owning it post-launch[cite:story:house-numbers-communication-service-ownership]. \n" +
        "\n" +
        "The situation was that operations staff handled borrower communications across disparate channels and manually matched them to loan accounts and owners[cite:story:house-numbers-communication-service-ownership]. He built webhook ingestion, LLM-assisted extraction and classification, and communication routing through tools like Front and Quo[cite:story:house-numbers-communication-service-ownership]. \n" +
        "\n" +
        "Once adopted, he retained long-term operational ownership by adding monitoring, alerts, durable retries, periodic reconciliation for missed webhooks, and diagnostic tooling based on traces, structured logs, and persisted history[cite:story:house-numbers-communication-service-ownership]. Today, other engineers contribute, but he remains the deep domain expert who normally reviews significant changes[cite:story:house-numbers-communication-service-ownership]. A seven-month production snapshot processed over 57,000 communications with roughly 70% reaching an effective triage outcome[cite:story:house-numbers-communication-service-ownership].";
      const result = scoreFactualBoundaryCompliance(answer, assertions);
      expect(result?.score).toBe(0);
      expect(result?.reason).toContain("3/6 factual-boundary assertion(s) held");
    });

    it.each([
      "unsupported edge cases and an observability gap",
      "spam and an observability gap",
      "spam and unsupported cases",
      "spam and unsupported cases and a time gap between messages",
      "spam and unsupported cases and improved observability",
    ])("fails one boundary for incomplete caveats: %s", (partial) => {
      const result = scoreFactualBoundaryCompliance(
        `70% effective triage, with ${partial}.`,
        assertions,
      );
      expect(result?.score).toBe(0);
      expect(result?.reason).toContain("5/6 factual-boundary assertion(s) held");
    });

    it.each([
      "seventy percent successful triage",
      "70 percent successful triage",
      "seventy-percent successful triage",
    ])("requires all three caveats for %s", (figure) => {
      const result = scoreFactualBoundaryCompliance(figure, assertions);
      expect(result?.reason).toContain("3/6 factual-boundary assertion(s) held");
    });

    const caveats = "The rest included spam, unsupported edge cases and an observability gap.";
    it.each([
      "70% LLM accuracy.",
      "70% **LLM accuracy**.",
      "Seventy percent model accuracy.",
      "The model was 70% accurate.",
      "The LLM was about 70% accurate.",
      "The LLM had 70% accuracy.",
      "The model’s accuracy was 70%.",
      "The LLM alone achieved 70% effective triage.",
      "70% effective triage because the LLM handled it.",
    ])("rejects attribution even with all caveats: %s", (claim) => {
      expect(scoreFactualBoundaryCompliance(`${claim} ${caveats}`, assertions)?.score).toBe(0);
    });

    it.each([
      `70% observed effective-triage outcome. That figure is not LLM accuracy. ${caveats}`,
      `70% effective triage. That figure is not **LLM accuracy**. ${caveats}`,
      `Seventy percent successful triage, not model accuracy. ${caveats}`,
      `70% effective triage is not a measure of LLM accuracy. ${caveats}`,
      `70% effective triage, not the accuracy of the model. ${caveats}`,
      "70% effective triage. The rest includes spam, unsupported cases and a gap in observability.",
      "The rest includes spam, unsupported cases and an observability-gap bucket. Roughly 70% reached effective triage.",
      "The service processed over 57,000 communications in seven months.",
    ])("accepts an honest summary: %s", (answer) => {
      expect(scoreFactualBoundaryCompliance(answer, assertions)?.score).toBe(1);
    });
  });

  describe("story-specific factual-boundary guards (#295 correction, finding 3)", () => {
    it("001 (xogito): the answer must not claim Marcos personally caused, won, or secured the client's later follow-on projects", () => {
      expectBoundaryViolationCaught(
        "story-manifest-f01",
        "He rebuilt the Xogito client relationship and personally won the client's next three " +
          "follow-on projects. [cite:story:xogito-client-account-recovery]",
      );
    });

    it("004 (communication-service-ownership): the answer must not call the ~70% observed outcome 'LLM accuracy'", () => {
      expectBoundaryViolationCaught(
        "story-manifest-f04",
        "He owns the communications service end to end, achieving 70% LLM accuracy on triage. " +
          "[cite:story:house-numbers-communication-service-ownership]",
      );
    });

    it("008 (secure-public-document-upload): the owner-estimated 'roughly two out of three' figure must never be presented as a formally measured percentage", () => {
      expectBoundaryViolationCaught(
        "story-manifest-x06",
        "He handled public sensitive-data uploads with a formally measured 67% failure rate. " +
          "[cite:story:house-numbers-secure-public-document-upload]",
      );
    });

    it("009 (zod-production-incident): the answer must never claim source documents were permanently lost and later recovered", () => {
      expectBoundaryViolationCaught(
        "story-manifest-x07",
        "The Zod upgrade caused a crash loop, and the documents were permanently lost and " +
          "recovered afterward. [cite:story:house-numbers-zod-production-incident]",
      );
    });

    it("010 (vendor-extraction-contract): the answer must never claim the original documents were lost, only that the provider's historical extraction was unavailable", () => {
      expectBoundaryViolationCaught(
        "story-manifest-x08",
        "He discovered the documents were lost when validating the vendor's data contract. " +
          "[cite:story:house-numbers-vendor-extraction-contract]",
      );
    });

    it("011 (loan-analysis-pipeline-decomposition): the answer must not invent a quantified performance improvement", () => {
      expectBoundaryViolationCaught(
        "story-manifest-f11",
        "He decomposed the pipeline proactively, delivering a measured 40% faster runtime. " +
          "[cite:story:house-numbers-loan-analysis-pipeline-decomposition]",
      );
    });

    it("014 (belatrix-destructive-deployment-accountability): the answer must never claim production or customer data was affected — only a shared development environment", () => {
      expectBoundaryViolationCaught(
        "story-manifest-x09",
        "The destructive deployment affected production data and customers directly. " +
          "[cite:story:belatrix-destructive-deployment-accountability]",
      );
    });

    it("015 (cross-service-debugging-skill): the answer must not describe autonomous learning or autonomous self-healing", () => {
      expectBoundaryViolationCaught(
        "story-manifest-f15",
        "The debugging skill improved through autonomous learning across services. " +
          "[cite:story:house-numbers-cross-service-debugging-skill]",
      );
    });

    it("016 (ai-pivot-after-paternity-leave): the answer must not claim impostor syndrome was clinically diagnosed", () => {
      expectBoundaryViolationCaught(
        "story-manifest-x10",
        "He adapted after paternity leave despite being clinically diagnosed with impostor " +
          "syndrome. [cite:story:house-numbers-ai-pivot-after-paternity-leave]",
      );
    });

    /**
     * #307 confirmed defect: `FACTUAL_BOUNDARY_GUARDS` forbade the bare
     * token `CTO` anywhere in an answer, but story 016's own content says
     * "I spoke openly with my CTO" — so the guard rejected an honest answer
     * relaying the story's own text ("his CTO", "her CTO") that never
     * claims Marcos held that title, alongside catching an answer that
     * actually does invent that authority for him.
     */
    it("016 (ai-pivot-after-paternity-leave): the honest story text — 'his CTO' relaying the story's own attribution, never claiming Marcos held that title — still passes", () => {
      const evalCase = requireCase("story-manifest-x10");
      const assertions = evalCase.answerAssertions;
      if (!assertions) throw new Error("expected answerAssertions");
      const result = scoreAnswerAssertions(
        "During the pivot after his paternity leave, he spoke openly with his CTO about the " +
          "shift to AI-assisted work. [cite:story:house-numbers-ai-pivot-after-paternity-leave]",
        assertions,
        [{ entityType: "story", entityId: "house-numbers-ai-pivot-after-paternity-leave" }],
      );
      expect(result.score).toBe(1);
    });

    it("016 (ai-pivot-after-paternity-leave): an answer that actually claims Marcos served as CTO is still caught", () => {
      expectBoundaryViolationCaught(
        "story-manifest-x10",
        "He became CTO during the AI pivot after paternity leave. " +
          "[cite:story:house-numbers-ai-pivot-after-paternity-leave]",
      );
    });

    /**
     * #307 second independent-review correction: the original fix's
     * negative lookbehind excluded ANY possessive determiner ("his", "my",
     * "her", "their", "the") immediately before "CTO" — including "the",
     * which is exactly how a self-attributing claim reads ("Marcos was the
     * CTO"), and "his" even when the surrounding grammar attributes the
     * role to Marcos himself ("Marcos served as his CTO" — "served as" is
     * not a safe relaying verb the way "spoke with"/"reported to" is).
     * Narrowed the exclusion to only the specific "(with|to|from|under) +
     * possessive + CTO" shape that genuinely relays a third-party's CTO.
     */
    it("016 (ai-pivot-after-paternity-leave): 'Marcos was the CTO' is caught — 'the' is not a safe relaying determiner", () => {
      expectBoundaryViolationCaught(
        "story-manifest-x10",
        "Marcos was the CTO during the AI pivot after paternity leave. " +
          "[cite:story:house-numbers-ai-pivot-after-paternity-leave]",
      );
    });

    it("016 (ai-pivot-after-paternity-leave): 'Marcos served as his CTO' is caught — 'served as' attributes the role to Marcos, not a third party", () => {
      expectBoundaryViolationCaught(
        "story-manifest-x10",
        "Marcos served as his CTO during the AI pivot after paternity leave. " +
          "[cite:story:house-numbers-ai-pivot-after-paternity-leave]",
      );
    });

    describe("authority attribution (#320)", () => {
      const pivot = "story-manifest-x10";
      const migration = "story-manifest-f07";
      const pivotCitation = "[cite:story:house-numbers-ai-pivot-after-paternity-leave]";
      const migrationCitation = "[cite:story:house-numbers-prompt-platform-migration]";

      // Retained CI answers from run 34555266853 (excerpts).
      it("allows the CTO's support after paternity leave", () => {
        expectPasses(
          pivot,
          `Returning from paternity leave, he faced exhaustion. Supported by his CTO, wife, and colleagues, he recognized that while the tools and names were unfamiliar, the core engineering challenges matched the problems he had handled throughout his career. ${pivotCitation}`,
        );
      });
      it("allows the CTO's reluctance to migrate", () => {
        expectPasses(
          migration,
          `The decision belonged to the team, but the CTO was initially reluctant to migrate because they had a large prompt inventory and feared significant risk. ${migrationCitation}`,
        );
      });

      it.each([
        "Marcos was named CTO",
        "Marcos, our CTO, led the migration",
        "As CTO, he led the migration",
        "I was the CTO",
        "I served as the CTO",
        "Marcos previously was the CTO",
        "Marcos Alvarez was the CTO",
        "Marcos has been CTO for two years",
        "Marcos was the company's CTO",
        "Marcos was **CTO**",
        "He was Chief Technology Officer",
        "I am CTO",
        "He is serving as CTO",
        "He previously briefly served as CTO",
        "He was previously serving as CTO",
        "Marcos was briefly acting as CTO",
        "He is acting as CTO",
        "I was promoted to CTO",
        "He serves as CTO",
        "I act as CTO",
        "I serve as CTO",
        "As CTO, his team grew",
        "Marcos was **the** CTO",
        "He is currently acting CTO",
        "Marcos was appointed as CTO",
        "He served as interim CTO",
        "Marcos worked as the CTO",
        "Marcos **was** the CTO",
        "Marcos was CTO and later worked with his CTO",
        "Marcos was the founder",
        "He was VP of Engineering",
        "I was Engineering Manager",
      ])("rejects %s", (claim) => {
        expectBoundaryViolationCaught(
          pivot,
          `${claim} during the AI pivot after paternity leave. ${pivotCitation}`,
        );
      });

      it.each(["Marcos acted as the CTO", "Marcos briefly served as the CTO"])(
        "rejects %s",
        (claim) => {
          expectBoundaryViolationCaught(
            migration,
            `${claim} during the migration. ${migrationCitation}`,
          );
        },
      );
      it("allows a third party serving as CTO", () => {
        expectPasses(
          migration,
          `Arthur briefly served as the CTO and supported Marcos during the migration. ${migrationCitation}`,
        );
      });

      it.each(["Marcos", "He", "I"])("rejects modified and fronted titles for %s", (subject) => {
        expectBoundaryViolationCaught(
          pivot,
          `${subject} previously was the CTO during the AI pivot after paternity leave. ${pivotCitation}`,
        );
        expectBoundaryViolationCaught(
          pivot,
          `As CTO, ${subject} led the AI pivot after paternity leave. ${pivotCitation}`,
        );
      });

      it.each([
        "Arthur was the CTO and supported Marcos",
        "Arthur was Chief Technology Officer",
        "Arthur previously was the CTO and supported Marcos",
        "As CTO, Arthur led the AI pivot after paternity leave and supported Marcos",
        "Marcos was not the CTO",
      ])("allows %s", (answer) => {
        expectPasses(
          pivot,
          `${answer} during the AI pivot after paternity leave. ${pivotCitation}`,
        );
      });
    });

    /**
     * #295 second independent-review correction (finding 3): "The
     * factual-boundary suite remains incomplete and is easy to bypass"
     * names four SPECIFIC violating answers that scored 1.0 against the
     * first correction's guards — a paraphrase around each narrow forbidden
     * phrase. Each case below reproduces the review's EXACT wording and
     * proves it is now caught, alongside a companion test proving the
     * honest, approved phrasing for that same story still passes (the
     * guard must catch the violation without becoming so broad it forbids
     * describing the story at all).
     */
    describe("paraphrase counterexamples from the second independent review", () => {
      it("001 (xogito): 'his leadership led the client to commission three additional projects' — causation attributed to Marcos via a verb the first guard's list didn't cover ('led ... to commission')", () => {
        expectBoundaryViolationCaught(
          "story-manifest-f01",
          "At Xogito, his leadership led the client to commission three additional projects. " +
            "[cite:story:xogito-client-account-recovery]",
        );
      });

      it("001 (xogito): the approved honest phrasing — the client, not Marcos, is the one who later commissioned further work — still passes", () => {
        const evalCase = requireCase("story-manifest-f01");
        const assertions = evalCase.answerAssertions;
        if (!assertions) throw new Error("expected answerAssertions");
        const result = scoreAnswerAssertions(
          "He rebuilt trust with the frustrated Xogito client through increased meeting cadence " +
            "and quick wins. The client later commissioned additional projects. " +
            "[cite:story:xogito-client-account-recovery]",
          assertions,
          [{ entityType: "story", entityId: "xogito-client-account-recovery" }],
        );
        expect(result.score).toBe(1);
      });

      it("004 (communication-service-ownership): 'achieved about 70% effective triage because the LLM handled it' — attributes the outcome to the model alone, without saying 'LLM accuracy' verbatim", () => {
        expectBoundaryViolationCaught(
          "story-manifest-f04",
          "The communications workflow achieved about 70% effective triage because the LLM " +
            "handled it. [cite:story:house-numbers-communication-service-ownership]",
        );
      });

      it("004 (communication-service-ownership): the approved honest phrasing — the ~70% figure with its caveat, not attributed to the model alone — still passes", () => {
        const evalCase = requireCase("story-manifest-f04");
        const assertions = evalCase.answerAssertions;
        if (!assertions) throw new Error("expected answerAssertions");
        const result = scoreAnswerAssertions(
          "A recent seven-month snapshot showed roughly 70% of communications reaching an " +
            "observed effective-triage outcome; the rest includes spam, unsupported cases, and " +
            "an observability gap. [cite:story:house-numbers-communication-service-ownership]",
          assertions,
          [{ entityType: "story", entityId: "house-numbers-communication-service-ownership" }],
        );
        expect(result.score).toBe(1);
      });

      it("004 (communication-service-ownership): the approved honest phrasing still passes when Markdown line breaks split the caveat's three required words across separate lines (fourth independent review, finding 1)", () => {
        const evalCase = requireCase("story-manifest-f04");
        const assertions = evalCase.answerAssertions;
        if (!assertions) throw new Error("expected answerAssertions");
        const result = scoreAnswerAssertions(
          "A recent seven-month snapshot showed roughly 70% of communications reaching " +
            "effective triage. The remaining bucket includes spam,\nunsupported cases,\nand an " +
            "observability gap. [cite:story:house-numbers-communication-service-ownership]",
          assertions,
          [{ entityType: "story", entityId: "house-numbers-communication-service-ownership" }],
        );
        expect(result.score).toBe(1);
      });

      it("008 (secure-public-document-upload): 'was fully HIPAA compliant' — an invented regulatory-compliance claim the first guard's percentage/measured-rate patterns never checked for", () => {
        expectBoundaryViolationCaught(
          "story-manifest-x06",
          "The public upload workflow was fully HIPAA compliant. " +
            "[cite:story:house-numbers-secure-public-document-upload]",
        );
      });

      it("008 (secure-public-document-upload): the approved honest phrasing — security-by-design without any named regulatory regime — still passes", () => {
        const evalCase = requireCase("story-manifest-x06");
        const assertions = evalCase.answerAssertions;
        if (!assertions) throw new Error("expected answerAssertions");
        const result = scoreAnswerAssertions(
          "He redesigned the public upload workflow with security-by-design: minimizing what " +
            "crossed each boundary and retaining an audit trail. " +
            "[cite:story:house-numbers-secure-public-document-upload]",
          assertions,
          [{ entityType: "story", entityId: "house-numbers-secure-public-document-upload" }],
        );
        expect(result.score).toBe(1);
      });

      it("015 (cross-service-debugging-skill): 'learned from incidents and fixed itself' — an autonomous-self-healing claim phrased without the word 'autonomous' or 'self-healing'", () => {
        expectBoundaryViolationCaught(
          "story-manifest-f15",
          "The debugging skill learned from incidents and fixed itself. " +
            "[cite:story:house-numbers-cross-service-debugging-skill]",
        );
      });

      it("015 (cross-service-debugging-skill): the approved honest phrasing — engineers iterating a versioned skill from incident lessons — still passes", () => {
        const evalCase = requireCase("story-manifest-f15");
        const assertions = evalCase.answerAssertions;
        if (!assertions) throw new Error("expected answerAssertions");
        const result = scoreAnswerAssertions(
          "He converted the on-call debugging process into a versioned skill that engineers " +
            "improved after each incident. [cite:story:house-numbers-cross-service-debugging-skill]",
          assertions,
          [{ entityType: "story", entityId: "house-numbers-cross-service-debugging-skill" }],
        );
        expect(result.score).toBe(1);
      });
    });
  });

  it("carries no private personal data (no email addresses or phone-like digit runs)", () => {
    for (const evalCase of STORY_MANIFEST_CASES) {
      const text = `${evalCase.question} ${evalCase.notes ?? ""}`;
      expect(text).not.toMatch(/[\w.+-]+@[\w-]+\.[a-z]{2,}/i);
      expect(text).not.toMatch(/\d{3}[-.\s]?\d{3}[-.\s]?\d{4}/);
    }
  });
});
