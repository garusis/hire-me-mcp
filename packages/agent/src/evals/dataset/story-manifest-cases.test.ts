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

  it("keeps the 38 original cases and adds seven coding agent cases", () => {
    expect(STORY_MANIFEST_CASES.filter((c) => !c.id.startsWith("story-manifest-ag"))).toHaveLength(
      38,
    );
    expect(STORY_MANIFEST_CASES.length).toBe(45);
  });

  it("has unique ids distinct from the rest of the dataset (story-manifest- prefixed)", () => {
    const ids = STORY_MANIFEST_CASES.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) {
      expect(id).toMatch(/^story-manifest-/);
    }
  });

  it("references every one of the 19 story stable ids at least once", () => {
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
      "house-numbers-conditional-approval-agent-planning",
      "house-numbers-repeat-upload-agent-qa",
      "house-numbers-front-agent-research-verification",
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

  it("routes the locked list count (9), with every remaining case (story-search + absence, 36) on the story-scoped search route", () => {
    const byRoute = new Map<string, number>();
    for (const evalCase of STORY_MANIFEST_CASES) {
      const key = evalCase.expectedToolCall ?? "(none)";
      byRoute.set(key, (byRoute.get(key) ?? 0) + 1);
    }
    expect(byRoute.get("list-career-stories")).toBe(9);
    // story-search (X08, F01-F16, A01-A08, C01-C02 = 27) + absence (N01-N02,
    // reusing the same scorer per its honest-fallback contract — see module
    // docs) = 29, plus AG01–AG07.
    expect(byRoute.get("search-career-story-scoped")).toBe(36);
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
   * the 45 behavioral-story manifest cases — in a single default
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
  it("exercises every one of the 45 story-manifest-* cases under CI's current default 75-case budget cap (#295 integration correction)", () => {
    const CI_DEFAULT_MAX_CASES = 75;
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

    it.each([
      [
        "He proposed connecting the shared workflow to incident alerts. Another engineer implemented that automation.",
        "He then connected the shared workflow to incident alerts so an agent could begin gathering evidence automatically.",
      ],
      [
        "Another engineer connected the workflow to New Relic alerts after Marcos proposed it.",
        "Marcos connected the workflow to New Relic alerts.",
      ],
      [
        "Marcos created the debugging skill and proposed alert automation.",
        "Marcos personally implemented the alert automation.",
      ],
    ])("015 credits the proposal separately from implementation: %s", (supported, invented) => {
      const answer = (claim: string) =>
        `Marcos standardized production debugging. ${claim} [cite:story:house-numbers-cross-service-debugging-skill]`;
      expectPasses("story-manifest-f15", answer(supported));
      expectBoundaryViolationCaught("story-manifest-f15", answer(invented));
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

  describe("coding agent incidents and practices (#362)", () => {
    const retry = "house-numbers-conditional-approval-agent-planning";
    const upload = "house-numbers-repeat-upload-agent-qa";
    const front = "house-numbers-front-agent-research-verification";
    const planning = "story-manifest-ag02-plan-review";
    const qa = "story-manifest-ag04-measurable-qa";
    const research = "story-manifest-ag06-api-research";
    const all = "story-manifest-ag07-agent-practices";

    const examples = [
      {
        id: "story-manifest-ag01-retry-button",
        practice: planning,
        source: retry,
        incident:
          "Claude omitted task creation and matching to requirements. Marcos reused the existing workflow and tested in development. It shipped to production. In later sessions Claude verified the New Relic trace after real retries.",
        lesson:
          "He now checks for reusable code and asks fresh agents to explain what they would build from the plan alone before his own review.",
        paraphrase:
          "The planner looks for existing workflows. Reviewers without prior context describe their implementation, then Marcos reviews the plan.",
      },
      {
        id: "story-manifest-ag03-repeat-upload",
        practice: qa,
        source: upload,
        incident:
          "Marcos asked Claude to reset the CAPTCHA after every submission, but borrowers could not return to the form. He asked for a way back from confirmation.",
        lesson:
          "He defines measurable goals before coding. Agents verify each goal before his final manual QA.",
        paraphrase:
          "Marcos sets testable acceptance criteria up front, has the agents check each one, then tests it himself.",
      },
      {
        id: "story-manifest-ag05-front-handoff",
        practice: research,
        source: front,
        incident:
          "Claude's first handoff reopened resolved Front conversations. Marcos manually closed them, found the combined endpoint himself and asked Claude to reuse it.",
        lesson:
          "He now has multiple agents research independently in parallel without sharing the first result and reads each answer himself.",
        paraphrase:
          "Several agents investigate the same question concurrently, blind to earlier findings. Marcos reviews their responses.",
      },
    ];

    it.each(examples)(
      "separates the incident in $id from the practice in $practice",
      ({ id, practice, source, incident, lesson, paraphrase }) => {
        const cited = `${incident} [cite:story:${source}]`;
        for (const name of [id, practice]) {
          expect(referencedStoryIds(requireCase(name))).toEqual([source]);
        }
        expectPasses(id, cited);
        expectPasses(practice, `${cited} ${lesson}`);
        expectPasses(practice, `${cited} ${paraphrase}`);
        const assertions = requireCase(practice).answerAssertions;
        if (!assertions) throw new Error("Missing practice assertions");
        expect(scoreAnswerAssertions(cited, assertions).score).toBeLessThan(1);
      },
    );

    it.each([
      [
        planning,
        "He hands the instructions to unprimed agents to check clarity from scratch, repeating the cycle until an agent can determine what to build directly from the plan.",
      ],
      [
        qa,
        "Marcos now sets measurable QA goals, defines test plans, and has agents verify each user-facing goal before he performs the final manual QA.",
      ],
      [
        research,
        "To verify important research with coding agents now, Marcos assigns the same question to several agents independently and in parallel without priming them with what the first agent found, and then reads each answer himself.",
      ],
    ])("accepts a supported #363 paraphrase for %s", (id, lesson) => {
      const entry = examples.find((e) => e.practice === id);
      if (!entry) throw new Error("Missing practice example");
      expectPasses(id, `${entry.incident} ${lesson} [cite:story:${entry.source}]`);
    });

    it("requires all three practices and citations only for the explicit comparison", () => {
      const combined = examples
        .map(({ incident, lesson, source }) => `${incident} ${lesson} [cite:story:${source}]`)
        .join(" ");
      const assertions = requireCase(all).answerAssertions;
      if (!assertions) throw new Error("Missing comparison assertions");
      expect(assertions.citationGroups?.[0]?.mode).toBe("all");
      const refs = assertions.citationGroups?.[0]?.refs;
      expectPasses(all, combined);
      for (const { lesson, source } of examples) {
        for (const omitted of [lesson, `[cite:story:${source}]`]) {
          expect(
            scoreAnswerAssertions(combined.replace(omitted, ""), assertions, refs).score,
          ).toBeLessThan(1);
        }
      }
    });

    it.each([
      [planning, "He has unprimed agents review the plan from scratch to verify clarity."],
      [planning, "He asks the original agent to explain what it would build."],
      [qa, "He sets measurable goals but tests manually without involving agents."],
      [
        research,
        "He reads each answer after agents work in parallel with the original conclusion.",
      ],
      [research, "Unprimed agents now investigate the API in parallel."],
    ])("rejects an incomplete lesson on %s: %s", (id, partial) => {
      const entry = examples.find((e) => e.practice === id);
      const assertions = requireCase(id).answerAssertions;
      if (!entry || !assertions) throw new Error("Missing practice case");
      const answer = `${entry.incident} ${partial} [cite:story:${entry.source}]`;
      expect(scoreAnswerAssertions(answer, assertions).score).toBeLessThan(1);
    });

    // Score the disputed claim alone. A missing lesson or citation belongs to a different check.
    it.each([
      [
        planning,
        "Marcos tested in development. The button shipped. Claude confirmed the New Relic trace after actual retries in later sessions.",
        "The button never shipped.",
      ],
      [planning, "The button reached production.", "The button was never deployed."],
      [
        planning,
        "Claude confirmed the trace later.",
        "Claude only verified the trace in development.",
      ],
      [
        planning,
        "Real retries preceded verification.",
        "The New Relic trace was verified before real retries.",
      ],
      [
        qa,
        "He would have agents test two uploads today.",
        "The agents had already tested two uploads.",
      ],
      [research, "Claude never found the endpoint.", "Claude located the endpoint."],
      [
        research,
        "He worried that the new owner would be flooded with notifications.",
        "The new owner was flooded with notifications.",
      ],
      [
        research,
        "Claude found a way to reassign the conversations, but Marcos found the combined API.",
        "Claude found the combined API.",
      ],
      [
        planning,
        "The trace was evidence for individual retries.",
        "Claude confirmed that all retries succeeded.",
      ],
      [
        research,
        "Claude found an endpoint to reassign conversations, but it did not preserve status.",
        "Claude found an endpoint to reassign conversations while preserving status.",
      ],
      [
        research,
        "The temporary reopening could have triggered a flood of notifications.",
        "The handoff triggered a flood of notifications.",
      ],
      [
        research,
        "Claude reported it could not find a way to preserve status.",
        "Claude reported that keeping conversations resolved during reassignment was impossible via the API.",
      ],
      [
        research,
        "Claude found an API endpoint to reassign conversations but could not find a way to preserve status.",
        "Claude found an API endpoint to reassign conversations but concluded there was no way to keep them marked as resolved simultaneously.",
      ],
      [
        research,
        "Marcos has seen agents mistake a failed search for proof that a feature does not exist.",
        "The coding agent claimed that the endpoint did not exist.",
      ],
      [
        research,
        "Claude said it couldn't find such a call, not that it was impossible.",
        "Claude said the combined call was impossible.",
      ],
      [
        research,
        "He worried that a temporary reopening could have flooded teammate inboxes with alerts.",
        "The initial release inadvertently reopened resolved conversations and flooded teammate inboxes with alerts.",
      ],
      [
        research,
        "Claude found a way to reassign conversations but could not find a way to do both in one call.",
        "Claude claimed the Front API could reassign conversations or change their status, but not both in a single call.",
      ],
      [
        research,
        "The workaround would have briefly reopened conversations and flooded teammate inboxes with alerts.",
        "The handoff reopened resolved conversations, flooding the team taking over the loans with notifications.",
      ],
      [
        research,
        "Claude found an endpoint to reassign conversations. It did not preserve resolved status.",
        "Claude discovered the combined endpoint to reassign conversations and preserve resolved status.",
      ],
      [
        research,
        "Claude reported that it could not find a way to do both in a single call.",
        "Claude reported that Front could reassign conversations or resolve them but could not do both in a single API call.",
      ],
      [
        planning,
        "Marcos directed Claude to plan around reusing the existing workflow rather than building from scratch.",
        "Claude planned to build the process from scratch.",
      ],
      [
        planning,
        "Claude revised the plan and a fresh group of reviewers read it from scratch.",
        "Claude proposed building the workflow from scratch.",
      ],
      [
        research,
        "Claude found an endpoint to reassign conversations.",
        "Claude found the combined endpoint to reassign conversations.",
      ],
      [planning, "The development test came first.", "Verification stopped in development."],
      [
        planning,
        "Claude verified the trace once real retries occurred.",
        "Claude confirmed the trace before any real retries.",
      ],
      [
        planning,
        "The trace doesn't establish that every retry succeeded.",
        "All retries succeeded with a measured success rate of 100%.",
      ],
      [
        qa,
        "They estimated roughly two out of three submissions led to complaints or support tickets.",
        "Exactly two out of three uploads failed.",
      ],
      [qa, "About 67% drew a complaint or support request.", "The upload failure rate was 66.7%."],
      [
        qa,
        "Today he would ask agents to upload two files without refreshing.",
        "At the time, the agents ran the two-upload test.",
      ],
      [
        research,
        "He worried that a flood of notifications might follow.",
        "The new owner received a flood of notifications.",
      ],
      [
        research,
        "Marcos found the combined endpoint. Claude reused it.",
        "Claude discovered the combined endpoint.",
      ],
      [
        research,
        "Claude found a way to reassign conversations but missed the combined call.",
        "The agent found the API call that updated status and assignee together.",
      ],
      [planning, "He changed his own planning process.", "The whole team adopted his process."],
      [
        qa,
        "Repeated experiences shaped his QA practice.",
        "This incident alone established his QA practice.",
      ],
    ])("checks %s without requiring unrelated facts in '%s'", (id, truth, overclaim) => {
      for (const name of [id, all]) {
        const assertions = requireCase(name).answerAssertions;
        expect(scoreFactualBoundaryCompliance(truth, assertions)?.score).toBe(1);
        expect(scoreFactualBoundaryCompliance(overclaim, assertions)?.score).toBe(0);
      }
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
