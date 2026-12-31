import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { isCompetency } from "../schemas/competency.js";
import { loadContentDir, validateContentDir } from "./loader.js";

/**
 * Invariant tests over the real, authored `content/stories/*.json` entries
 * (#289) — the behavioral-story corpus from #290 and #356.
 * These assert the corpus facts
 * and factual boundaries (#300, #305) without overfitting full prose.
 */
const contentDir = fileURLToPath(new URL("../../content/", import.meta.url));
const storiesDir = path.join(contentDir, "stories");

function readStoryFiles(): Record<string, unknown>[] {
  return fs
    .readdirSync(storiesDir)
    .filter((file) => file.endsWith(".json"))
    .map((file) => JSON.parse(fs.readFileSync(path.join(storiesDir, file), "utf-8")));
}

describe("real content: stories/*.json", () => {
  it("has a stories/ collection directory", () => {
    expect(fs.existsSync(storiesDir)).toBe(true);
  });

  it("validates every story file against the CareerStory schema", () => {
    const errors = validateContentDir(contentDir).filter((error) =>
      error.file.startsWith("stories/"),
    );
    expect(errors).toEqual([]);
  });

  it("loads stories through the single career-data loader", () => {
    const dataset = loadContentDir(contentDir);
    expect(dataset.stories).toHaveLength(readStoryFiles().length);
  });

  it("never persists retrievalQuestions in a story file", () => {
    for (const story of readStoryFiles()) {
      expect(story).not.toHaveProperty("retrievalQuestions");
    }
  });
});

/** The owner-approved story ids from #290 and #356, in approval order. */
const APPROVED_STORY_IDS = [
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

/** Every string field of a story joined, for boundary regexes that must hold anywhere in the story. */
function storyText(story: Record<string, unknown>): string {
  return JSON.stringify(story);
}

describe("real content: the #290 and #356 story corpus", () => {
  const dataset = loadContentDir(contentDir);
  const byId = new Map(dataset.stories.map((story) => [story.id, story]));
  const story = (id: string) => {
    const found = byId.get(id);
    if (found === undefined) throw new Error(`story ${id} missing`);
    return found;
  };

  it("contains exactly the nineteen owner-approved stories, one file per story id", () => {
    expect(dataset.stories).toHaveLength(19);
    expect([...byId.keys()].sort()).toEqual([...APPROVED_STORY_IDS].sort());
    const files = fs.readdirSync(storiesDir).filter((file) => file.endsWith(".json"));
    expect(files.sort()).toEqual(APPROVED_STORY_IDS.map((id) => `${id}.json`).sort());
  });

  it("uses only controlled competencies, and never spells a competency as a retrieval tag", () => {
    for (const entry of dataset.stories) {
      expect(isCompetency(entry.primaryCompetency)).toBe(true);
      for (const competency of entry.supportingCompetencies) {
        expect(isCompetency(competency)).toBe(true);
      }
      for (const tag of entry.retrievalTags) {
        expect(isCompetency(tag), `${entry.id} tag ${tag}`).toBe(false);
      }
    }
  });

  it("preserves the #305 tag counts and adds the #358 discovery facets", () => {
    const tags = dataset.stories.flatMap((entry) => entry.retrievalTags);
    // #307 owner-authorized correction: to resolve the story-scoped preference collisions the
    // real-run diagnosis found, one retrieval tag was REPLACED (not appended) in each of two
    // stories — mutual-informal-leadership swapped "personal-sacrifice" for
    // "mission-over-personal-gain" (X02, preferred over mutual-sustainable-ownership-failure);
    // house-numbers-deterministic-document-checks swapped the redundant "nondeterminism" for
    // "challenged-preferred-direction" (A01, preferred over
    // house-numbers-prompt-platform-migration). Net assignment/distinct counts are unchanged —
    // a swap, not an addition — which also keeps every chunk-size boundary unchanged (#296's
    // locked 90-story-chunk count in `packages/core/src/chunking/index.test.ts` is unaffected).
    // Both new tags are accurate paraphrases of facts already stated in each story's own text,
    // never a narrative or fact change.
    const original = APPROVED_STORY_IDS.slice(0, 16).flatMap((id) => story(id).retrievalTags);
    expect(original).toHaveLength(176);
    expect(new Set(original).size).toBe(166);
    expect(tags).toHaveLength(197);
    expect(new Set(tags).size).toBe(185);
    for (const entry of dataset.stories) {
      expect(entry.retrievalTags.length).toBeGreaterThanOrEqual(6);
      expect(entry.retrievalTags.length).toBeLessThanOrEqual(15);
    }
  });

  describe("#307 story-scoped preference-collision retrieval tags", () => {
    function storyById(id: string) {
      const entry = dataset.stories.find((story) => story.id === id);
      expect(entry, `expected a story with id "${id}"`).toBeDefined();
      return entry as (typeof dataset.stories)[number];
    }

    it("X02: the preferred story (mutual-informal-leadership) carries mission-over-personal-gain, and its competing alternative (mutual-sustainable-ownership-failure) does not", () => {
      expect(storyById("mutual-informal-leadership").retrievalTags).toContain(
        "mission-over-personal-gain",
      );
      expect(storyById("mutual-sustainable-ownership-failure").retrievalTags).not.toContain(
        "mission-over-personal-gain",
      );
    });

    it("A01: the preferred story (house-numbers-deterministic-document-checks) carries challenged-preferred-direction, and its competing alternative (house-numbers-prompt-platform-migration) does not", () => {
      expect(storyById("house-numbers-deterministic-document-checks").retrievalTags).toContain(
        "challenged-preferred-direction",
      );
      expect(storyById("house-numbers-prompt-platform-migration").retrievalTags).not.toContain(
        "challenged-preferred-direction",
      );
    });

    it("preserves the global 001 > 002 leadership priority: mutual-informal-leadership's new tag does not touch xogito-client-account-recovery", () => {
      expect(storyById("xogito-client-account-recovery").retrievalTags).not.toContain(
        "mission-over-personal-gain",
      );
    });

    it("X02 reinforcement (#307 post-fix correction, comment 5538575047): the post-fix provider run (33857016367) still ranked mutual-informal-leadership second by only 0.00063 behind mutual-sustainable-ownership-failure, so the unique working-first-version tag is REPLACED (not appended) by mission-over-financial-benefit, retaining mission-over-personal-gain, without changing tag cardinality", () => {
      const tags = storyById("mutual-informal-leadership").retrievalTags;
      expect(tags).toContain("mission-over-financial-benefit");
      expect(tags).toContain("mission-over-personal-gain");
      expect(tags).not.toContain("working-first-version");
    });

    it("A01 reinforcement (#307 owner decision after comment 5568959111): the post-fix provider run (33857016367) still ranked house-numbers-deterministic-document-checks second by only 0.00996 behind house-numbers-prompt-platform-migration, so the unique golden-sets tag is REPLACED (not appended) by compact tech-pushback, retaining challenged-preferred-direction and the locked 90-story-chunk boundary without changing tag cardinality", () => {
      const tags = storyById("house-numbers-deterministic-document-checks").retrievalTags;
      expect(tags).toContain("tech-pushback");
      expect(tags).toContain("challenged-preferred-direction");
      expect(tags).not.toContain("golden-sets");
      expect(tags).not.toContain("challenged-technical-direction");
    });
  });

  it("covers a useful spread of behavioral competencies as primaries", () => {
    const primaries = new Set(dataset.stories.map((entry) => entry.primaryCompetency));
    expect([...primaries].sort()).toEqual(
      [
        "adaptability",
        "customer-focus",
        "influence",
        "leadership",
        "learning-from-failure",
        "mentoring",
        "ownership",
        "personal-accountability",
        "problem-solving",
        "process-improvement",
        "receptiveness-to-feedback",
        "risk-management",
        "technical-judgment",
      ].sort(),
    );
  });

  it("persists related experiences only where the approved comments declare them", () => {
    const related = dataset.stories
      .filter((entry) => entry.relatedExperienceIds !== undefined)
      .map((entry) => [entry.id, entry.relatedExperienceIds]);
    expect(related.sort()).toEqual(
      [
        ["cross-team-onboarding-framework", ["house-numbers-2022-senior-full-stack-engineer"]],
        [
          "rokk3r-sustainable-performance-feedback",
          ["kubesoft-2015-senior-full-stack-and-mobile-developer"],
        ],
      ].sort(),
    );
  });

  it("keeps every story linked to a real primary experience (six of seven roles; Jarvi Games has none by decision)", () => {
    const experienceIds = new Set(dataset.experience.map((entry) => entry.id));
    const parents = new Set<string>();
    for (const entry of dataset.stories) {
      expect(experienceIds.has(entry.experienceId), entry.id).toBe(true);
      parents.add(entry.experienceId);
    }
    expect(parents.size).toBe(6);
    expect(parents.has("jarvi-games-2013-full-stack-developer-and-devops")).toBe(false);
  });

  describe("the Xogito seed story (#290 required story)", () => {
    const xogito = () => story("xogito-client-account-recovery");

    it("is a leadership story on the Xogito role with the approved supporting signals", () => {
      expect(xogito().experienceId).toBe("xogito-group-2020-senior-software-development-engineer");
      expect(xogito().relatedExperienceIds).toBeUndefined();
      expect(xogito().primaryCompetency).toBe("leadership");
      expect([...xogito().supportingCompetencies].sort()).toEqual(
        [
          "stakeholder-management",
          "influence",
          "prioritization",
          "navigating-ambiguity",
          "communication",
        ].sort(),
      );
    });

    it("preserves the situation: the project manager left and the client was frustrated", () => {
      expect(xogito().situation).toMatch(/project manager resigned/i);
      expect(xogito().situation).toMatch(/frustrated/i);
    });

    it("preserves the actions: frontend and QA involved, quick wins alongside core repairs, client-approved sprint plans", () => {
      const actions = xogito().actions.join(" ");
      expect(actions).toMatch(/frontend developer and QA/i);
      expect(actions).toMatch(/quick wins/i);
      expect(actions).toMatch(/client approved each sprint plan/i);
    });

    it("preserves the results: trust rebuilt over a few sprints and the account recovered", () => {
      const results = xogito().results.join(" ");
      expect(results).toMatch(/two or three sprints/i);
      expect(results).toMatch(/accepted the corrected workflows/i);
    });

    it("reports the client's later commissioned work only as a later observed outcome, never as caused or won (#305 point 9)", () => {
      const text = storyText(xogito());
      expect(text).toMatch(/I learned that the same client had commissioned additional projects/);
      expect(text).not.toMatch(/\bwon\b/i);
      expect(text).not.toMatch(/\bcaused\b/i);
      expect(text).not.toMatch(/further work/i);
    });

    it("never claims formal authority", () => {
      expect(xogito().task).toMatch(/no formal product-management authority/);
    });
  });

  describe("House Numbers coding agent stories (#356)", () => {
    it("links twelve stories directly to House Numbers", () => {
      const direct = dataset.stories.filter(
        (entry) => entry.experienceId === "house-numbers-2022-senior-full-stack-engineer",
      );
      expect(direct).toHaveLength(12);
      expect(direct.map((entry) => entry.id).sort()).toEqual(
        APPROVED_STORY_IDS.filter((id) => id.startsWith("house-numbers-")).sort(),
      );
    });

    it("017 separates the development test, production evidence and later planning practice", () => {
      const retry = story("house-numbers-conditional-approval-agent-planning");
      expect(retry.title).toBe("The workflow Claude overlooked");
      expect(retry.primaryCompetency).toBe("process-improvement");
      expect(retry.supportingCompetencies).toEqual(["technical-judgment", "problem-solving"]);
      expect(retry.actions[0]).toMatch(
        /left out creating the tasks and matching each one to the right requirement.*I asked Claude.*reusing that workflow/,
      );
      expect(retry.actions[1]).toMatch(
        /I tested the button myself.*development.*asked Claude to trace/,
      );
      expect(retry.results).toEqual([
        "We shipped the button to production.",
        "Once we had real retries, Claude successfully confirmed the trace in New Relic in later sessions.",
      ]);
      expect(retry.reflection).toMatch(
        /I kept seeing agents.*what we can reuse.*what they’d build.*fresh group of reviewers.*plan alone.*I review it myself/,
      );
    });

    it("018 shares 008’s estimates and observed outcomes but focuses on completing a second upload", () => {
      const upload = story("house-numbers-repeat-upload-agent-qa");
      const privacy = story("house-numbers-secure-public-document-upload");
      expect(upload.title).toBe("Uploading one more file");
      expect(upload.primaryCompetency).toBe("customer-focus");
      expect(upload.supportingCompetencies).toEqual(["process-improvement", "technical-judgment"]);
      expect(upload.task).toContain(
        "same public upload page I redesigned for privacy and traceability",
      );
      for (const entry of [privacy, upload]) {
        expect(entry.situation).toMatch(/we estimated that (roughly )?two out of every three/);
        expect(entry.results[0]).toMatch(
          /complaints about failed uploads stopped|borrowers stopped reporting failed uploads/,
        );
        expect(entry.results[1]).toMatch(/cases we reviewed|every case we looked into/);
        expect(entry.results[1]).toMatch(/renamed, archived,? or moved/);
      }
      expect(upload.actions[0]).toMatch(
        /Claude suggested changing the backend.*reset the CAPTCHA.*browser.*after every submission/,
      );
      expect(upload.actions[1]).toMatch(
        /development environment.*couldn’t even get back to the form.*I asked Claude.*start another upload/,
      );
      expect(upload.reflection).toMatch(
        /measurable goals.*test plan before we start coding.*I’d ask the agents to upload a file.*confirmation screen.*another file without refreshing.*confirm both went through.*agents verify each goal.*I do the final round of manual QA/,
      );
    });

    it("019 distinguishes actual reopenings from imagined notifications and credits Marcos’s research", () => {
      const handoff = story("house-numbers-front-agent-research-verification");
      expect(handoff.title).toBe("Reassigning emails without reopening resolved conversations");
      expect(handoff.primaryCompetency).toBe("technical-judgment");
      expect(handoff.retrievalTags).toContain("coding-agent-api-research");
      expect(handoff.supportingCompetencies).toEqual([
        "customer-focus",
        "risk-management",
        "process-improvement",
      ]);
      expect(handoff.actions[0]).toMatch(
        /Claude built the first version.*reopened.*I had to close again by hand/,
      );
      expect(handoff.actions[1]).toMatch(
        /we considered.*I put myself in the shoes.*flood of notifications/,
      );
      expect(handoff.actions[1]).toMatch(
        /I’d seen the first version reopen conversations.*I was imagining the notifications.*might trigger/,
      );
      expect(handoff.actions[2]).toMatch(
        /Claude still couldn’t find a way to do both things at once/,
      );
      expect(handoff.actions[2]).toMatch(
        /I dug into Front’s documentation myself.*assignee, status and tags in a single call.*already using it.*I asked Claude to reuse it/,
      );
      expect(handoff.results).toEqual(["That’s what we shipped, and it worked without a hitch."]);
      expect(handoff.reflection).toMatch(
        /I give several agents the same question.*independently, in parallel.*leave out what the first agent found.*read each answer myself/,
      );
    });
  });

  describe("factual boundaries carried into #295 (#305 point 9)", () => {
    it("story 008 states the two-out-of-three figure as an operational estimate", () => {
      expect(story("house-numbers-secure-public-document-upload").situation).toMatch(
        /we estimated that roughly two out of every three/,
      );
    });

    it("story 010 keeps the original documents available and only the historical extraction unavailable", () => {
      const text = story("house-numbers-vendor-extraction-contract").results.join(" ");
      expect(text).toMatch(/original documents remained/);
      expect(text).toMatch(/extraction history as unavailable/);
    });

    it("story 014 confines the destructive deployment to a shared development environment", () => {
      const text = storyText(story("belatrix-destructive-deployment-accountability"));
      expect(text).toMatch(/shared development environment/);
      expect(text).toMatch(/No production or customer data was affected/);
    });

    it("story 004 labels its triage figure as an observed outcome, not LLM accuracy", () => {
      expect(story("house-numbers-communication-service-ownership").results.join(" ")).toMatch(
        /not LLM accuracy/,
      );
    });

    it("no story frames the document-extraction PoC as shipped or as a vendor replacement (#300)", () => {
      for (const entry of dataset.stories) {
        expect(storyText(entry)).not.toMatch(/Ocrolus/);
        expect(storyText(entry)).not.toMatch(/30%\s*(?:→|->|to)\s*87%/);
      }
    });
  });
});
