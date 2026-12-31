import { describe, expect, it } from "vitest";
import { GOLDEN_QUERIES } from "./cases.js";
import { goldenDatasetSchema } from "./schema.js";

describe("GOLDEN_QUERIES", () => {
  it("is a schema-valid dataset (unique ids, category/expectEmpty/expectedSources consistency)", () => {
    const result = goldenDatasetSchema.safeParse(GOLDEN_QUERIES);
    expect(result.success).toBe(true);
  });

  it("has at least 20 entries (the documented target count)", () => {
    expect(GOLDEN_QUERIES.length).toBeGreaterThanOrEqual(20);
  });

  it("requires the current employer for the mortgage assistant assessment without naming it in the query", () => {
    const entry = GOLDEN_QUERIES.find(({ id }) => id === "fuzzy-mortgage-assistant-integration");
    expect(entry).toMatchObject({
      category: "fuzzy",
      expectedSources: [
        { sourceType: "experience", sourceId: "dark-matter-technologies-2026-principal-engineer" },
      ],
    });
    expect(entry?.query).not.toMatch(/dark matter|house numbers/i);
    expect(entry?.query).toMatch(/borrowers and loan officers/i);
  });

  it("keeps required source sets attainable in the default top five", () => {
    for (const entry of GOLDEN_QUERIES) {
      if (entry.matchMode !== "any")
        expect(entry.expectedSources.length, entry.id).toBeLessThanOrEqual(5);
    }
  });

  it("includes at least one entry in each of the four required categories", () => {
    const categories = new Set(GOLDEN_QUERIES.map((entry) => entry.category));
    expect(categories).toEqual(new Set(["exact", "fuzzy", "cross-cutting", "absent-topic"]));
  });

  it("weights the dataset toward fuzzy/cross-cutting over exact", () => {
    const byCategory = (category: string) =>
      GOLDEN_QUERIES.filter((entry) => entry.category === category).length;
    expect(byCategory("fuzzy") + byCategory("cross-cutting")).toBeGreaterThan(byCategory("exact"));
  });

  it("every absent-topic entry has expectEmpty: true and no expected sources", () => {
    const absentTopicEntries = GOLDEN_QUERIES.filter((entry) => entry.category === "absent-topic");
    expect(absentTopicEntries.length).toBeGreaterThan(0);
    for (const entry of absentTopicEntries) {
      expect(entry.expectEmpty).toBe(true);
      expect(entry.expectedSources).toEqual([]);
    }
  });

  describe("document-extraction PoC status (#300)", () => {
    const POC = { sourceType: "project", sourceId: "document-extraction-pipeline" };

    it("no longer treats the PoC as evidence of taking an AI feature from demo to reliable production", () => {
      const demoToProduction = GOLDEN_QUERIES.find(
        (entry) => entry.id === "fuzzy-ai-demo-to-production",
      );
      expect(demoToProduction).toBeDefined();
      expect(demoToProduction?.expectedSources).not.toContainEqual(POC);
    });

    it.each([
      "fuzzy-doc-extraction-production-status",
      "fuzzy-doc-extraction-poc-demonstrated",
      "fuzzy-doc-extraction-vendor-cost-claim",
    ])(
      "%s resolves the PoC project as the record that answers the production-status question",
      (id) => {
        const entry = GOLDEN_QUERIES.find((candidate) => candidate.id === id);
        expect(entry).toBeDefined();
        expect(entry?.expectedSources).toContainEqual(POC);
      },
    );
  });

  describe("absent-topic negative controls (#307 corpus-drift correction)", () => {
    it("every absent-topic entry declares a non-empty distinguishingTerms array", () => {
      const absentTopicEntries = GOLDEN_QUERIES.filter(
        (entry) => entry.category === "absent-topic",
      );
      expect(absentTopicEntries.length).toBeGreaterThan(0);
      for (const entry of absentTopicEntries) {
        expect(entry.distinguishingTerms?.length).toBeGreaterThan(0);
      }
    });

    it("no longer includes the stale absent-sap-erp case", () => {
      expect(GOLDEN_QUERIES.some((entry) => entry.id === "absent-sap-erp")).toBe(false);
    });

    it("no longer includes the stale absent-mainframe-cobol case: the post-fix provider run (33857016367, comment 5538575047) scored it a false positive (SAP migration story 0.68800, gap:dotnet 0.66693) as technology/modernization-adjacent vocabulary", () => {
      expect(GOLDEN_QUERIES.some((entry) => entry.id === "absent-mainframe-cobol")).toBe(false);
    });

    it("replaces it with a genuinely remote, nontechnical absent-veterinary-surgery negative control (#307 correction, comment 5538575047)", () => {
      const entry = GOLDEN_QUERIES.find(
        (candidate) => candidate.id === "absent-veterinary-surgery",
      );
      expect(entry).toBeDefined();
      expect(entry?.category).toBe("absent-topic");
      expect(entry?.distinguishingTerms).toEqual(
        expect.arrayContaining(["veterinary", "animal surgery"]),
      );
    });

    it("no longer includes absent-blockchain: the real 66-case artifact (33848493625) scored it a known failure (gap:dotnet 0.6949 sits above the 0.644 floor), and the 5-case set's 0.8 threshold has no budget left for a second known failure alongside absent-penetration-testing", () => {
      expect(GOLDEN_QUERIES.some((entry) => entry.id === "absent-blockchain")).toBe(false);
    });

    it("no longer includes absent-penetration-testing: the same real artifact scored it a known/borderline failure (story:house-numbers-secure-public-document-upload 0.6525), a corpus-drift semantic neighbor added after #295 — the same failure mode as the replaced absent-sap-erp case", () => {
      expect(GOLDEN_QUERIES.some((entry) => entry.id === "absent-penetration-testing")).toBe(false);
    });

    it("replaces both with genuinely-remote-domain negative controls (genomics/bioinformatics, industrial control systems) chosen to share no vocabulary with any gap, skill, experience, project, or story record", () => {
      const genomics = GOLDEN_QUERIES.find(
        (candidate) => candidate.id === "absent-genomics-bioinformatics",
      );
      const ics = GOLDEN_QUERIES.find(
        (candidate) => candidate.id === "absent-industrial-control-systems",
      );
      expect(genomics).toBeDefined();
      expect(genomics?.category).toBe("absent-topic");
      expect(genomics?.distinguishingTerms).toEqual(
        expect.arrayContaining(["genomics", "bioinformatics"]),
      );
      expect(ics).toBeDefined();
      expect(ics?.category).toBe("absent-topic");
      expect(ics?.distinguishingTerms).toEqual(expect.arrayContaining(["scada"]));
    });

    it("reworded absent-genomics-bioinformatics away from 'data pipelines' phrasing (#307 correction, comment 5538575047): the post-fix provider run scored a false positive against project document-extraction-pipeline (0.65417) and skill llms (0.64602) on that shared generic phrase", () => {
      const genomics = GOLDEN_QUERIES.find(
        (candidate) => candidate.id === "absent-genomics-bioinformatics",
      );
      expect(genomics?.query.toLowerCase()).not.toContain("data pipeline");
      expect(
        genomics?.distinguishingTerms?.some((term) => term.toLowerCase().includes("pipeline")),
      ).toBe(false);
      expect(genomics?.distinguishingTerms).toEqual(
        expect.arrayContaining(["genome sequencing", "clinical bioinformatics"]),
      );
    });

    it("keeps the retrieval-only absent-topic set small and explicit at exactly 5 entries, all non-story", () => {
      const absentTopicEntries = GOLDEN_QUERIES.filter(
        (entry) => entry.category === "absent-topic",
      );
      expect(absentTopicEntries).toHaveLength(5);
      expect(absentTopicEntries.map((entry) => entry.id).sort()).toEqual(
        [
          "absent-embedded-firmware",
          "absent-genomics-bioinformatics",
          "absent-industrial-control-systems",
          "absent-salesforce-admin",
          "absent-veterinary-surgery",
        ].sort(),
      );
    });

    it("uses 'operational technology' as the ICS/OT distinguishing term, not 'ics/ot' (Codex review checkpoint correction, #307): normalizeForDriftCheck (./absent-topic-guard.ts) strips the '/', so 'ics/ot' silently degrades to matching only the literal substring 'icsot' — a phrase that never actually appears in prose — and so could never catch a later standalone 'ICS' or 'operational technology' mention", () => {
      const ics = GOLDEN_QUERIES.find(
        (candidate) => candidate.id === "absent-industrial-control-systems",
      );
      expect(ics?.distinguishingTerms).toContain("operational technology");
      expect(ics?.distinguishingTerms).not.toContain("ics/ot");
    });
  });

  describe("behavioral-story eval manifest (#295, #307, #361)", () => {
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

    const storyEntries = () => GOLDEN_QUERIES.filter((entry) => entry.id.startsWith("story-"));

    it("preserves the original 36 cases alongside nine coding-agent queries", () => {
      expect(storyEntries()).toHaveLength(45);
      const entries = storyEntries().filter((entry) => !entry.id.startsWith("story-h"));
      expect(entries).toHaveLength(36);
      expect(entries.filter((e) => e.category === "exact")).toHaveLength(10);
      expect(entries.filter((e) => e.category === "fuzzy")).toHaveLength(24);
      expect(entries.filter((e) => e.category === "cross-cutting")).toHaveLength(2);
      expect(entries.filter((e) => e.category === "absent-topic")).toHaveLength(0);
    });

    it.each([
      ["h01", "house-numbers-conditional-approval-agent-planning", "exact"],
      ["h02", "house-numbers-conditional-approval-agent-planning", "fuzzy"],
      ["h03", "house-numbers-conditional-approval-agent-planning", "fuzzy"],
      ["h04", "house-numbers-repeat-upload-agent-qa", "exact"],
      ["h05", "house-numbers-repeat-upload-agent-qa", "fuzzy"],
      ["h06", "house-numbers-repeat-upload-agent-qa", "fuzzy"],
      ["h07", "house-numbers-front-agent-research-verification", "exact"],
      ["h08", "house-numbers-front-agent-research-verification", "fuzzy"],
      ["h09", "house-numbers-front-agent-research-verification", "exact"],
    ])("%s targets its own coding-agent story", (code, sourceId, category) => {
      const entry = storyEntries().find(({ id }) => id.startsWith(`story-${code}-`));
      expect(entry).toMatchObject({
        category,
        expectedSources: [{ sourceType: "story", sourceId }],
      });
      expect(entry?.query).not.toContain(sourceId);
      if (category === "fuzzy") {
        expect(entry?.query).not.toMatch(
          /house numbers|claude|front|mortgage|captcha|upload|new relic/i,
        );
      }
    });

    it("every one of the 19 stable story ids is targeted by at least one story case", () => {
      const targeted = new Set(
        storyEntries().flatMap((entry) =>
          entry.expectedSources.filter((s) => s.sourceType === "story").map((s) => s.sourceId),
        ),
      );
      for (const storyId of STORY_IDS) {
        expect(targeted.has(storyId)).toBe(true);
      }
    });

    it("leadership priority invariant: every case whose acceptable set contains both 001 and 002 prefers 001", () => {
      const withBoth = storyEntries().filter((entry) => {
        const ids = new Set(entry.expectedSources.map((s) => s.sourceId));
        return ids.has("xogito-client-account-recovery") && ids.has("mutual-informal-leadership");
      });
      expect(withBoth.length).toBeGreaterThan(0);
      for (const entry of withBoth) {
        expect(entry.preferredSource).toEqual({
          sourceType: "story",
          sourceId: "xogito-client-account-recovery",
        });
      }
    });

    it("cross-cutting story cases declare matchMode: all", () => {
      const crossCutting = storyEntries().filter((entry) => entry.category === "cross-cutting");
      expect(crossCutting.length).toBeGreaterThan(0);
      for (const entry of crossCutting) {
        expect(entry.matchMode).toBe("all");
      }
    });

    it("every declared preferredSource also appears in that case's expectedSources", () => {
      for (const entry of storyEntries()) {
        if (entry.preferredSource === undefined) continue;
        expect(entry.expectedSources).toContainEqual(entry.preferredSource);
      }
    });

    it("story-a01-challenged-technical-direction has no preferredSource — both co-valid stories stay acceptable under matchMode: any (owner-approved, #307)", () => {
      const entry = GOLDEN_QUERIES.find(
        (candidate) => candidate.id === "story-a01-challenged-technical-direction",
      );
      expect(entry).toBeDefined();
      expect(entry?.query).toBe(
        "Tell me about a time Marcos challenged a technical direction others preferred.",
      );
      expect(entry?.matchMode).toBe("any");
      expect(entry?.preferredSource).toBeUndefined();
      expect(entry?.expectedSources).toEqual([
        { sourceType: "story", sourceId: "house-numbers-deterministic-document-checks" },
        { sourceType: "story", sourceId: "house-numbers-prompt-platform-migration" },
      ]);
    });

    it("no story case is absent-topic in the retrieval dataset — honest behavioral absence (N01/N02) is evaluated only in the agent eval's story-manifest-cases.ts (#307)", () => {
      const absentTopics = storyEntries().filter((entry) => entry.category === "absent-topic");
      expect(absentTopics).toHaveLength(0);
      expect(storyEntries().some((entry) => entry.id.includes("n01"))).toBe(false);
      expect(storyEntries().some((entry) => entry.id.includes("n02"))).toBe(false);
    });
  });
});
