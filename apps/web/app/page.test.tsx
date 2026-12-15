import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createContentCareerDataRepository } from "@hire-me-mcp/core";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  ExperienceListItemView,
  ProfileView,
  ProjectListItemView,
  Skill,
  SkillEvidenceView,
} from "../src/lib/content";
import { DEMO_SKILL_TERM } from "./mcp/demo-transcript-data";
import Home from "./page.js";
import { resolveCitationHref } from "./skills/citation-href";

/**
 * Stubs the entire content-layer barrel `Home` imports from. Every value
 * asserted below flows through these stubs — proving the page has no
 * hardcoded career content (the point of #28's ACs) — rather than against
 * the real `packages/career-data` content. `vi.hoisted` is required here
 * because `vi.mock` factories are hoisted above ordinary `const`
 * declarations, so the mock functions themselves must be created inside a
 * hoisted block to be safely referenced from the factory below.
 */
const {
  getProfileView,
  getExperienceListView,
  getProjectsListView,
  getSkillsListView,
  getSkillEvidenceView,
} = vi.hoisted(() => ({
  getProfileView: vi.fn<() => ProfileView>(),
  getExperienceListView: vi.fn<() => { items: ExperienceListItemView[] }>(),
  getProjectsListView: vi.fn<() => { items: ProjectListItemView[] }>(),
  getSkillsListView: vi.fn<() => { items: Skill[] }>(),
  // Backs the hero's HeroMcpPanel (issue 308), which reuses /mcp's real
  // demo-transcript-data.ts build rather than inventing sample content —
  // see that module's own test for the real, non-stubbed lookup.
  getSkillEvidenceView: vi.fn<(term: string) => SkillEvidenceView>(),
}));

vi.mock("../src/lib/content", () => ({
  getProfileView,
  getExperienceListView,
  getProjectsListView,
  getSkillsListView,
  getSkillEvidenceView,
}));

const { getRequestNonce } = vi.hoisted(() => ({
  getRequestNonce: vi.fn(async () => "test-nonce-value"),
}));
vi.mock("../src/lib/security/get-request-nonce", () => ({ getRequestNonce }));

function buildProfile(overrides: Partial<ProfileView["profile"]> = {}): ProfileView {
  return {
    profile: {
      id: "stub-profile",
      name: "Ada Stubwell",
      headline: "Staff Engineer, Distributed Systems",
      location: "Remote",
      availability: "open",
      summary:
        "Ada builds resilient distributed systems. She has shipped payments infrastructure at global scale and mentors engineers on reliability practice.",
      contacts: [
        { label: "Email", url: "mailto:ada@example.com" },
        { label: "GitHub", url: "https://github.com/ada-stubwell" },
      ],
      ...overrides,
    },
    citations: [],
  };
}

function buildExperienceItem(
  id: string,
  overrides: Partial<ExperienceListItemView["entry"]> = {},
): ExperienceListItemView {
  return {
    slug: id,
    entry: {
      id,
      company: `${id}-co`,
      role: `${id}-role`,
      startDate: "2020-01",
      endDate: "2021-01",
      summary: `${id} summary text`,
      highlights: [`${id} highlight`],
      tech: ["TypeScript"],
      ...overrides,
    },
    citation: { entityType: "experience", entityId: id, label: `${id} citation` },
  };
}

function buildProjectItem(
  id: string,
  overrides: Partial<ProjectListItemView["project"]> = {},
): ProjectListItemView {
  return {
    slug: id,
    project: {
      id,
      name: `${id}-name`,
      summary: `${id} project summary`,
      role: "Lead engineer",
      tech: ["TypeScript"],
      links: [],
      body: `${id} body`,
      ...overrides,
    },
    citation: { entityType: "project", entityId: id, label: `${id} citation` },
  };
}

function buildSkill(id: string, proficiency: Skill["proficiency"] = "expert"): Skill {
  return {
    id,
    name: `${id}-name`,
    aliases: [],
    category: "language",
    proficiency,
    evidence: [{ entityType: "experience", entityId: "some-role", label: "some-role" }],
  };
}

function stubBaseContent(): void {
  getProfileView.mockReturnValue(buildProfile());
  getExperienceListView.mockReturnValue({
    items: [
      buildExperienceItem("recent-role"),
      buildExperienceItem("older-role"),
      buildExperienceItem("oldest-role"),
    ],
  });
  getProjectsListView.mockReturnValue({
    items: [
      buildProjectItem("first-project"),
      buildProjectItem("second-project"),
      buildProjectItem("third-project"),
    ],
  });
  getSkillsListView.mockReturnValue({
    items: [
      buildSkill("skill-one", "expert"),
      buildSkill("skill-two", "expert"),
      buildSkill("skill-three", "proficient"),
    ],
  });
  getSkillEvidenceView.mockReturnValue({
    outcome: {
      kind: "claimed",
      skill: {
        id: "demo-skill",
        name: DEMO_SKILL_TERM,
        aliases: [],
        category: "practice",
        proficiency: "expert",
      },
      evidence: [{ entityType: "experience", entityId: "some-role", label: "some-role" }],
    },
    citations: [],
  });
}

describe("Home", () => {
  beforeEach(() => {
    stubBaseContent();
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  describe("hero", () => {
    it("renders the profile name from the content layer as the single page h1", async () => {
      render(await Home());

      const heading = screen.getByRole("heading", { level: 1 });
      expect(heading.textContent).toBe("Ada Stubwell");
    });

    it("renders the profile headline from the content layer", async () => {
      render(await Home());

      expect(screen.getByText("Staff Engineer, Distributed Systems")).toBeDefined();
    });

    it("renders a one-line positioning statement derived from the profile summary", async () => {
      render(await Home());

      const heroRegion = screen.getByRole("region", { name: "Ada Stubwell" });
      expect(
        within(heroRegion).getByText(/Ada builds resilient distributed systems\./),
      ).toBeDefined();
    });

    it("renders a call to action built from the profile's first contact", async () => {
      render(await Home());

      const cta = screen.getByRole("link", { name: /email/i });
      expect(cta.getAttribute("href")).toBe("mailto:ada@example.com");
    });

    it("renders the MCP query panel in the hero, with the get-skill-evidence call (issue 308)", async () => {
      render(await Home());

      const heroRegion = screen.getByRole("region", { name: "Ada Stubwell" });
      expect(within(heroRegion).getByText(/get-skill-evidence/)).toBeDefined();
      expect(within(heroRegion).getByTestId("hero-mcp-answer")).toBeDefined();
    });

    it("changes the rendered hero when the stubbed profile changes", async () => {
      getProfileView.mockReturnValue(
        buildProfile({ name: "Different Name", headline: "A totally different headline" }),
      );

      render(await Home());

      expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Different Name");
      expect(screen.getByText("A totally different headline")).toBeDefined();
      expect(screen.queryByText("Ada Stubwell")).toBeNull();
    });
  });

  describe("bio", () => {
    it("renders the full profile summary from the content layer", async () => {
      render(await Home());

      const bioRegion = screen.getByRole("region", { name: "About" });
      expect(
        within(bioRegion).getByText(/mentors engineers on reliability practice\./),
      ).toBeDefined();
    });

    // Issue 227: an `[cite:profile:...]` chat citation resolves to
    // `/#profile`, so that anchor has to exist on this page.
    it("anchors the profile section at the id a profile citation resolves to (issue 227)", async () => {
      const { container } = render(await Home());

      const href = resolveCitationHref(
        { entityType: "profile", entityId: "marcos", label: "Marcos" },
        [],
      );
      const [, fragment] = href.split("#");
      expect(fragment, `no fragment in "${href}"`).toBeTruthy();
      expect(container.querySelector(`#${fragment}`)).not.toBeNull();
    });

    it("changes the rendered bio when the stubbed summary changes", async () => {
      getProfileView.mockReturnValue(buildProfile({ summary: "A brand new summary sentence." }));

      render(await Home());

      const bioRegion = screen.getByRole("region", { name: "About" });
      expect(within(bioRegion).getByText("A brand new summary sentence.")).toBeDefined();
    });
  });

  describe("highlights — experience", () => {
    it("links the current summary to the same role on the experience page", async () => {
      const real = await vi.importActual<typeof import("../src/lib/content")>("../src/lib/content");
      const experience = real.getExperienceListView();
      const current = experience.items.find(({ entry }) => entry.endDate === undefined);
      if (!current) throw new Error("Missing current role");
      getExperienceListView.mockReturnValue(experience);
      render(await Home());
      const card = screen.getByText(current.entry.summary).closest("article");
      if (!card) throw new Error("Missing current role card");
      expect(within(card).getByRole("link")).toHaveAttribute(
        "href",
        `/experience#${current.entry.id}`,
      );
    });

    it("renders experience highlights in the order the content layer returns them", async () => {
      render(await Home());

      const summaries = screen.getAllByText(/summary text$/).map((node) => node.textContent);
      expect(summaries).toEqual([
        "recent-role summary text",
        "older-role summary text",
        "oldest-role summary text",
      ]);
    });

    it("follows the content layer's ordering, not a hardcoded id list — reordering the stub reorders the output", async () => {
      getExperienceListView.mockReturnValue({
        items: [
          buildExperienceItem("oldest-role"),
          buildExperienceItem("recent-role"),
          buildExperienceItem("older-role"),
        ],
      });

      render(await Home());

      const summaries = screen.getAllByText(/summary text$/).map((node) => node.textContent);
      expect(summaries).toEqual([
        "oldest-role summary text",
        "recent-role summary text",
        "older-role summary text",
      ]);
    });

    it("surfaces a brand-new entry placed first in the stub, proving selection isn't a literal id list", async () => {
      getExperienceListView.mockReturnValue({
        items: [
          buildExperienceItem("never-seen-before-role"),
          buildExperienceItem("recent-role"),
          buildExperienceItem("older-role"),
        ],
      });

      render(await Home());

      const summaries = screen.getAllByText(/summary text$/).map((node) => node.textContent);
      expect(summaries[0]).toBe("never-seen-before-role summary text");
    });
  });

  describe("highlights — projects", () => {
    it("renders project highlights in the order the content layer returns them", async () => {
      render(await Home());

      const names = screen
        .getAllByText(/-name$/)
        .map((node) => node.textContent)
        .filter((text) => text?.includes("-project-name"));
      expect(names).toEqual(["first-project-name", "second-project-name", "third-project-name"]);
    });

    it("follows the content layer's ordering, not a hardcoded id list — reordering the stub reorders the output", async () => {
      getProjectsListView.mockReturnValue({
        items: [
          buildProjectItem("third-project"),
          buildProjectItem("first-project"),
          buildProjectItem("second-project"),
        ],
      });

      render(await Home());

      const names = screen
        .getAllByText(/-name$/)
        .map((node) => node.textContent)
        .filter((text) => text?.includes("-project-name"));
      expect(names).toEqual(["third-project-name", "first-project-name", "second-project-name"]);
    });
  });

  describe("highlights — flagship project (#191)", () => {
    function stubWithFlagship(): void {
      getProjectsListView.mockReturnValue({
        items: [
          buildProjectItem("flagship-project", {
            featured: true,
            role: "Creator and maintainer",
          }),
          buildProjectItem("first-project"),
          buildProjectItem("second-project"),
          buildProjectItem("third-project"),
        ],
      });
    }

    it("renders the featured project in its own flagship group, linking to its detail page", async () => {
      stubWithFlagship();

      render(await Home());

      const heading = screen.getByRole("heading", { name: /flagship project/i });
      expect(heading).toBeDefined();
      const link = screen.getByRole("link", { name: /flagship-project-name/i });
      expect(link).toHaveAttribute("href", "/projects/flagship-project");
      expect(screen.getByText("flagship-project project summary")).toBeDefined();
    });

    it("excludes the flagship from the Selected projects rail rather than duplicating it", async () => {
      stubWithFlagship();

      render(await Home());

      const names = screen
        .getAllByText(/-name$/)
        .map((node) => node.textContent)
        .filter((text) => text?.includes("-project-name"));
      expect(names).toEqual([
        "flagship-project-name",
        "first-project-name",
        "second-project-name",
        "third-project-name",
      ]);
    });

    it("renders no flagship group at all when no project is featured", async () => {
      render(await Home());

      expect(screen.queryByRole("heading", { name: /flagship project/i })).toBeNull();
    });
  });

  describe("highlights — skills", () => {
    it("renders skill highlights in the order the content layer returns them", async () => {
      render(await Home());

      const skillNames = screen
        .getAllByText(/-name$/)
        .map((node) => node.textContent)
        .filter((text) => text?.startsWith("skill-"));
      expect(skillNames).toEqual(["skill-one-name", "skill-two-name", "skill-three-name"]);
    });

    it("follows the content layer's ordering, not a hardcoded id list — reordering the stub reorders the output", async () => {
      getSkillsListView.mockReturnValue({
        items: [
          buildSkill("skill-three", "proficient"),
          buildSkill("skill-one", "expert"),
          buildSkill("skill-two", "expert"),
        ],
      });

      render(await Home());

      const skillNames = screen
        .getAllByText(/-name$/)
        .map((node) => node.textContent)
        .filter((text) => text?.startsWith("skill-"));
      expect(skillNames).toEqual(["skill-three-name", "skill-one-name", "skill-two-name"]);
    });
  });

  describe("MCP teaser", () => {
    it("renders a teaser heading and description", async () => {
      render(await Home());

      expect(screen.getByRole("heading", { name: /add me to your ai/i })).toBeDefined();
    });

    it("links to the /mcp section", async () => {
      render(await Home());

      const links = screen
        .getAllByRole("link")
        .filter((link) => link.getAttribute("href") === "/mcp");
      expect(links.length).toBeGreaterThan(0);
    });
  });

  describe("connect panel (#45)", () => {
    it("renders a client tablist with a copy-ready snippet for the selected client", async () => {
      render(await Home());

      const tablist = screen.getByRole("tablist");
      expect(within(tablist).getAllByRole("tab").length).toBeGreaterThan(0);
    });

    it("renders an endpoint URL copy button", async () => {
      render(await Home());

      expect(screen.getByRole("button", { name: /copy.*endpoint|copy.*url/i })).toBeInTheDocument();
    });

    it("shows at least 3 example prompts sourced from the connection metadata module", async () => {
      render(await Home());

      const heading = screen.getByRole("heading", { name: /try asking/i });
      const promptsList = heading.nextElementSibling;
      if (promptsList === null) {
        throw new Error("expected an example-prompts list after the 'Try asking' heading");
      }
      expect(
        within(promptsList as HTMLElement).getAllByRole("listitem").length,
      ).toBeGreaterThanOrEqual(3);
    });

    it("links to /mcp for the full setup, tools, and demo", async () => {
      render(await Home());

      expect(screen.getByRole("link", { name: /full setup/i })).toHaveAttribute("href", "/mcp");
    });
  });

  describe("heading structure", () => {
    it("renders exactly one h1", async () => {
      render(await Home());

      const h1s = screen.getAllByRole("heading", { level: 1 });
      expect(h1s).toHaveLength(1);
    });

    it("never skips a heading level going deeper (no h1 -> h3 jump)", async () => {
      render(await Home());

      const headings = screen.getAllByRole("heading");
      const levels = headings.map((heading) => Number(heading.tagName.slice(1)));

      let maxSeen = 0;
      for (const level of levels) {
        if (level > maxSeen) {
          expect(level - maxSeen).toBeLessThanOrEqual(1);
        }
        maxSeen = Math.max(maxSeen, level);
      }
    });

    it("starts the document outline with the h1", async () => {
      render(await Home());

      const headings = screen.getAllByRole("heading");
      expect(Number(headings[0]?.tagName.slice(1))).toBe(1);
    });
  });

  describe("images", () => {
    it("renders no images, since the stubbed/real content layer exposes no imagery yet", async () => {
      render(await Home());

      expect(screen.queryAllByRole("img")).toEqual([]);
    });
  });

  describe("server component boundary", () => {
    it('does not declare "use client" in the page module', () => {
      const filePath = join(dirname(fileURLToPath(import.meta.url)), "page.tsx");
      const source = readFileSync(filePath, "utf8");

      expect(source.includes('"use client"')).toBe(false);
    });
  });

  describe("structured data", () => {
    it("renders a Person JSON-LD script built from the stubbed profile", async () => {
      const { container } = render(await Home());

      const script = container.querySelector('script[type="application/ld+json"]');
      expect(script).not.toBeNull();
      const jsonLd = JSON.parse(script?.textContent ?? "{}");
      expect(jsonLd["@type"]).toBe("Person");
      expect(jsonLd.name).toBe("Ada Stubwell");
      expect(jsonLd.jobTitle).toBe("Staff Engineer, Distributed Systems");
    });

    it("changes the JSON-LD when the stubbed profile changes", async () => {
      getProfileView.mockReturnValue(buildProfile({ name: "Different Name" }));

      const { container } = render(await Home());

      const script = container.querySelector('script[type="application/ld+json"]');
      const jsonLd = JSON.parse(script?.textContent ?? "{}");
      expect(jsonLd.name).toBe("Different Name");
    });

    it("renders exactly one JSON-LD script, with knowsAbout listing every authored skill (not just the highlighted subset)", async () => {
      const { container } = render(await Home());

      const scripts = container.querySelectorAll('script[type="application/ld+json"]');
      expect(scripts).toHaveLength(1);
      const jsonLd = JSON.parse(scripts[0]?.textContent ?? "{}");
      expect(jsonLd.knowsAbout).toEqual(["skill-one-name", "skill-two-name", "skill-three-name"]);
    });

    it("carries the request's CSP nonce (#42) on the JSON-LD script tag", async () => {
      const { container } = render(await Home());

      const script = container.querySelector('script[type="application/ld+json"]');
      expect(script).toHaveAttribute("nonce", "test-nonce-value");
    });
  });
});

describe("Home page metadata", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("sets a canonical URL for the home route", async () => {
    stubBaseContent();
    const { generateMetadata } = await import("./page.js");

    const metadata = generateMetadata();

    expect(metadata.alternates?.canonical).toBe("/");
  });
});

describe("Home highlight links (issues 229 and 234)", () => {
  beforeEach(() => {
    stubBaseContent();
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("shows the profile's location and remote status next to the availability badge (issue 229)", async () => {
    render(await Home());

    const heroRegion = screen.getByRole("region", { name: "Ada Stubwell" });
    expect(within(heroRegion).getByText("Remote")).toBeDefined();
  });

  it("changing the stubbed location changes the hero (issue 229) — no hardcoded place", async () => {
    getProfileView.mockReturnValue(buildProfile({ location: "Stubville, Testland (Remote)" }));
    render(await Home());

    expect(screen.getByText("Stubville, Testland (Remote)")).toBeDefined();
  });

  it("links every experience highlight card into its /experience entry anchor (issue 234)", async () => {
    render(await Home());

    for (const slug of ["recent-role", "older-role", "oldest-role"]) {
      const link = screen.getByRole("link", { name: new RegExp(`${slug}-role, ${slug}-co`) });
      expect(link).toHaveAttribute("href", `/experience#${slug}`);
    }
  });

  it("links every project highlight card to its project page (issue 234), like the flagship always did", async () => {
    render(await Home());

    for (const slug of ["first-project", "second-project", "third-project"]) {
      const link = screen.getByRole("link", { name: `${slug}-name` });
      expect(link).toHaveAttribute("href", `/projects/${slug}`);
    }
  });

  it("ends each highlight rail with a see-all link (issue 234)", async () => {
    render(await Home());

    expect(screen.getByRole("link", { name: "See full experience" })).toHaveAttribute(
      "href",
      "/experience",
    );
    expect(screen.getByRole("link", { name: "See all projects" })).toHaveAttribute(
      "href",
      "/projects",
    );
    expect(screen.getByRole("link", { name: "See all skills and evidence" })).toHaveAttribute(
      "href",
      "/skills",
    );
  });
});

// #296 — the locked visibility boundary (#288): every sentence (>= 8
// words, same normalisation as the career-data `no-story-detail-in-
// experience` lint rule) of every real authored story's situation/task/
// actions/results/reflection, plus every story's title. The stubs above
// are replaced with the real content layer's own return values for this
// one test (via `vi.importActual`), so `Home` renders exactly what
// production renders.
const MIN_STORY_SENTENCE_WORDS = 8;

function normalizeStoryProse(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function storySentencesOf(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+/u)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 0);
}

function realStorySentences(): string[] {
  const dataset = createContentCareerDataRepository().getDataset();
  const sentences: string[] = [];
  for (const story of dataset.stories) {
    const units = [
      story.situation,
      story.task,
      ...story.actions,
      ...story.results,
      ...(story.reflection === undefined ? [] : [story.reflection]),
    ];
    for (const unit of units) {
      for (const sentence of storySentencesOf(unit)) {
        const normalized = normalizeStoryProse(sentence);
        if (normalized.split(" ").length >= MIN_STORY_SENTENCE_WORDS) {
          sentences.push(normalized);
        }
      }
    }
  }
  return sentences;
}

function realStoryTitles(): string[] {
  return createContentCareerDataRepository()
    .getDataset()
    .stories.map((story) => normalizeStoryProse(story.title));
}

describe("Home page never leaks real story content (#296)", () => {
  afterEach(() => {
    cleanup();
  });

  it("the real home page contains no story sentence or title from the real dataset", async () => {
    const real = await vi.importActual<typeof import("../src/lib/content")>("../src/lib/content");
    getProfileView.mockReturnValue(real.getProfileView());
    getExperienceListView.mockReturnValue(real.getExperienceListView());
    getProjectsListView.mockReturnValue(real.getProjectsListView());
    getSkillsListView.mockReturnValue(real.getSkillsListView());

    render(await Home());

    const normalized = ` ${normalizeStoryProse(document.body.innerHTML)} `;
    const needles = [...realStorySentences(), ...realStoryTitles()];
    expect(needles.length).toBeGreaterThan(0);

    for (const needle of needles) {
      expect(normalized).not.toContain(` ${needle} `);
    }
  });
});
