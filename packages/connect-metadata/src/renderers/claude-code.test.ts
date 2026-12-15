import { describe, expect, it } from "vitest";
import { buildConnectionMetadata } from "../build-connection-metadata";
import { renderClaudeCodeSnippet } from "./claude-code";

const METADATA = buildConnectionMetadata({
  serverName: "garusis.dev",
  description: "A public MCP server over career data.",
  endpointUrl: "https://www.garusis.dev/api/mcp",
  tools: [
    { name: "ping", description: "Connectivity check.", examplePrompt: "Ping the server." },
    {
      name: "get-profile",
      description: "Returns the profile record.",
      examplePrompt: "Who is Marcos Alvarez?",
    },
    {
      name: "get-experience",
      description: "Returns work history.",
      examplePrompt: "What has he worked on?",
    },
  ],
});

describe("renderClaudeCodeSnippet", () => {
  it("renders a `claude mcp add --transport http` command", () => {
    const snippet = renderClaudeCodeSnippet(METADATA);
    expect(snippet).toContain("claude mcp add");
    expect(snippet).toContain("--transport http");
  });

  it("uses a CLI-safe alias for a dotted server name and preserves the endpoint URL", () => {
    const snippet = renderClaudeCodeSnippet(METADATA);
    expect(snippet).toBe(
      "claude mcp add --transport http garusis-dev https://www.garusis.dev/api/mcp",
    );
  });

  it("preserves valid local aliases and maps each dot in other names", () => {
    for (const [serverName, alias] of [
      ["my-server_1", "my-server_1"],
      ["one.two.test", "one-two-test"],
    ] as const) {
      expect(renderClaudeCodeSnippet({ ...METADATA, serverName })).toBe(
        `claude mcp add --transport http ${alias} ${METADATA.endpointUrl}`,
      );
    }
  });

  it("changes when the endpoint URL changes — nothing about it is hardcoded", () => {
    const other = buildConnectionMetadata({
      serverName: "garusis.dev",
      description: "A public MCP server over career data.",
      endpointUrl: "https://a-different-deploy.vercel.app/api/mcp",
      tools: METADATA.tools,
    });
    expect(renderClaudeCodeSnippet(other)).toContain(
      "https://a-different-deploy.vercel.app/api/mcp",
    );
    expect(renderClaudeCodeSnippet(other)).not.toContain("www.garusis.dev");
  });
});
