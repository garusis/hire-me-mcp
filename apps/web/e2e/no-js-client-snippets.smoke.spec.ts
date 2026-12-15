import {
  buildClientSnippets,
  connectionMetadataSchema,
  renderClaudeCodeSnippet,
  renderMcpServersJson,
} from "@hire-me-mcp/connect-metadata";
import { type APIRequestContext, expect, test } from "@playwright/test";

/**
 * Regression guard for #154: `ClientTabs` (`app/mcp/client-tabs.tsx`) used
 * to conditionally mount only the selected tab's panel, so a plain HTTP
 * fetch of the server-rendered HTML — a `curl`, a WebFetch-style agent, any
 * crawler that doesn't execute JS — only ever saw the default client's
 * ("Claude (web/desktop)") setup snippet. Cursor, Claude Code, and the
 * generic-client instructions were invisible to exactly the class of tool
 * most likely to do a first inspection (see #153/#66's onboarding
 * verification and the linked issue for the full story).
 *
 * This test does a raw `request.get()` — Playwright's APIRequestContext,
 * which never launches a browser page or runs JS, the same shape of fetch a
 * non-JS agent would make — against the production build's `/` and `/mcp`
 * routes, and asserts every client's own snippet text is present in the raw
 * HTML body.
 *
 * Use the real server name and endpoint published by /.well-known/mcp.json.
 * The Claude Code CLI requires an alias without dots, while JSON clients
 * use the public name unchanged. Neither is a source for the other.
 *
 * `app/mcp/client-setups.ts` and `lib/mcp/connection-metadata.ts` can't be
 * imported directly from this file: both pull in `src/lib/content/
 * repository.ts`, which is guarded by the real `server-only` package —
 * fine inside a Next.js server build or Vitest (which aliases it away, see
 * `vitest.setup.server-only.ts`), but this suite runs under Playwright's
 * plain Node runtime with no such alias, so importing that chain throws at
 * module load. Validating the live metadata via `@hire-me-mcp/connect-metadata`
 * directly (a framework-free package with no such dependency) avoids that
 * without weakening what's asserted — the renderers are the actual single
 * source of truth every page's snippet ultimately comes from.
 *
 * React escapes `"` as `&quot;` in server-rendered text nodes (confirmed
 * against the real `next build` output for `/mcp`'s Cursor JSON snippet),
 * so raw-HTML comparison first decodes the handful of HTML entities that
 * show up in these snippets — mirroring what any real text-extraction agent
 * (strip tags, decode entities) would see, not literal wire bytes.
 */

const ENDPOINT_URL_PATTERN = /https?:\/\/[^\s"'<]+\/api\/mcp/;
const CLAUDE_CODE_COMMAND_PATTERN = /claude mcp add --transport http (\S+) https?:\/\/\S+/;

const HTML_ENTITIES: Record<string, string> = {
  "&quot;": '"',
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&#39;": "'",
  "&#x27;": "'",
};

function decodeHtmlEntities(html: string): string {
  let decoded = html;
  for (const [entity, char] of Object.entries(HTML_ENTITIES)) {
    decoded = decoded.split(entity).join(char);
  }
  return decoded;
}

function extractEndpointUrl(html: string): string {
  const match = ENDPOINT_URL_PATTERN.exec(html);
  if (!match) {
    throw new Error("expected the MCP endpoint URL to appear in the raw HTML, found none");
  }
  return match[0];
}

async function readConnectionMetadata(request: APIRequestContext, html: string) {
  const descriptor = await request.get("/.well-known/mcp.json");
  expect(descriptor.ok()).toBe(true);
  const metadata = connectionMetadataSchema.parse(await descriptor.json());
  expect(extractEndpointUrl(html)).toBe(metadata.endpointUrl);

  const command = CLAUDE_CODE_COMMAND_PATTERN.exec(html);
  expect(command?.[1], "expected a valid Claude Code CLI alias in the raw HTML").toMatch(
    /^[a-zA-Z0-9_-]+$/,
  );
  expect(html).toContain(renderClaudeCodeSnippet(metadata));
  expect(html).toContain(renderMcpServersJson(metadata));
  return metadata;
}

function assertEverySnippetPresent(
  decodedHtml: string,
  items: ReadonlyArray<{ label: string; snippet: string }>,
) {
  for (const item of items) {
    expect(
      decodedHtml.includes(item.snippet),
      `expected the raw (entity-decoded) HTML to include the "${item.label}" client's snippet:\n${item.snippet}`,
    ).toBe(true);
  }
}

test("/ (home Connect panel) — every client's snippet from buildClientSnippets is present in the raw server-rendered HTML, not just the default tab's", async ({
  request,
}) => {
  const response = await request.get("/");
  expect(response.ok()).toBe(true);
  const html = decodeHtmlEntities(await response.text());

  const metadata = await readConnectionMetadata(request, html);
  const snippets = buildClientSnippets(metadata);
  // Sanity check the fixture itself isn't accidentally trivial — the whole
  // point of #154 is that there's more than one client tab to hide.
  expect(snippets.length).toBeGreaterThan(1);

  assertEverySnippetPresent(html, snippets);
});

test("/mcp — every client's snippet (rendered via the same connect-metadata functions client-setups.ts calls) is present in the raw server-rendered HTML, not just the default tab's", async ({
  request,
}) => {
  const response = await request.get("/mcp");
  expect(response.ok()).toBe(true);
  const html = decodeHtmlEntities(await response.text());

  const metadata = await readConnectionMetadata(request, html);

  const setups = buildClientSnippets(metadata);
  expect(setups.length).toBeGreaterThan(1);

  assertEverySnippetPresent(html, setups);
});
