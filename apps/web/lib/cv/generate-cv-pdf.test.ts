// @vitest-environment node
import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInMemoryCareerDataRepository, emptyCareerDataset } from "@hire-me-mcp/core";
import { PDFParse } from "pdf-parse";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PRODUCTION_MCP_ENDPOINT_URL, PRODUCTION_SITE_URL } from "../../src/lib/config/site-url";
import { getCvView } from "../../src/lib/content/cv";
import { generateCvPdf } from "./generate-cv-pdf";
import { renderCvHtml } from "./render-cv-html";

it("keeps the public CV's two links on one line and the first three roles together on page one", async () => {
  const view = getCvView();
  const parser = new PDFParse({ data: readFileSync(join("public", "cv", view.filename)) });
  try {
    const { pages } = await parser.getText();
    expect(pages).toHaveLength(2);
    const first = pages[0]?.text ?? "";
    const links = first.split("\n").find((line) => line.startsWith("Portfolio and references:"));
    expect(links).toContain(`${new URL(PRODUCTION_SITE_URL).host} · For MCP clients:`);
    expect(links).toContain(PRODUCTION_MCP_ENDPOINT_URL.replace(/^https?:\/\//, ""));
    const text = first.replace(/-\n/g, "-").replace(/\s+/g, " ");
    expect(text).toContain(view.summary);
    for (const role of view.experience.slice(0, 3)) {
      expect(text).toContain(role.company);
      if (role.summary !== undefined) expect(text).toContain(role.summary);
      for (const highlight of role.highlights) expect(text).toContain(highlight);
      expect(text).toContain(`Tech: ${role.tech.join(", ")}.`);
    }
    expect(pages[1]?.text).toMatch(/^FullStack Labs/);
    expect(pages[1]?.text).toContain("legacy SAP system with zero data loss");
    expect(pages[1]?.text).toContain("garusis.dev — Creator and maintainer");
    expect(pages[1]?.text).not.toContain("hire-me-mcp");
  } finally {
    await parser.destroy();
  }
});

/**
 * Integration coverage for #35's AC: the generated PDF exists, is
 * non-empty, is within the agreed 1–2 page bound, and its extracted text
 * contains key values pulled straight from a career-data fixture — so a
 * content change (a different fixture here) is reflected in the artifact,
 * not just in the HTML that feeds it. Runs real headless Chromium
 * (Playwright, already a repo dependency) and a real PDF text extractor
 * (`pdf-parse`) rather than mocking either — this is the one place in the
 * suite that has to prove the whole HTML->PDF pipeline actually works.
 */
describe("generateCvPdf", () => {
  let outputDir: string;
  let outputPath: string;

  beforeEach(() => {
    outputDir = mkdtempSync(join(tmpdir(), "cv-pdf-test-"));
    outputPath = join(outputDir, "fixture-cv.pdf");
  });

  afterEach(() => {
    rmSync(outputDir, { recursive: true, force: true });
  });

  it("writes a non-empty PDF, within the 1-2 page bound, whose extracted text contains key career-data values", async () => {
    const repository = createInMemoryCareerDataRepository({
      ...emptyCareerDataset(),
      profile: {
        id: "pdf-fixture-profile",
        name: "PDF Fixture Person",
        headline: "PDF Fixture Headline",
        location: "PDF Fixture City",
        availability: "open",
        summary: "PDF fixture summary paragraph.",
        contacts: [{ label: "Email", url: "mailto:pdf-fixture@example.com" }],
      },
      experience: [
        {
          id: "pdf-fixture-role",
          company: "PDF Fixture Employer",
          role: "PDF Fixture Role",
          startDate: "2021-01",
          summary: "summary",
          highlights: ["PDF fixture highlight one"],
          tech: [],
        },
      ],
      skills: [
        {
          id: "pdf-fixture-skill",
          name: "PDF Fixture Skill",
          aliases: [],
          category: "language",
          proficiency: "expert",
          evidence: [],
        },
      ],
    });
    const view = getCvView(repository);
    const html = renderCvHtml(view, {
      siteUrl: "https://example.test",
      mcpUrl: "https://example.test/api/mcp",
    });

    await generateCvPdf(html, outputPath);

    const stats = statSync(outputPath);
    expect(stats.size).toBeGreaterThan(0);

    const buffer = readFileSync(outputPath);
    const parser = new PDFParse({ data: buffer });
    const info = await parser.getInfo();
    const text = await parser.getText();
    await parser.destroy();

    expect(info.total).toBeGreaterThanOrEqual(1);
    expect(info.total).toBeLessThanOrEqual(2);

    expect(text.text).toContain("PDF Fixture Person");
    expect(text.text).toContain("PDF Fixture Employer");
    expect(text.text).toContain("PDF Fixture Skill");
    expect(text.text).toContain("pdf-fixture@example.com");
  }, 60_000);
});
