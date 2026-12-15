import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  getMcpEndpointUrl,
  getRobotsIndexable,
  getSiteUrl,
  MCP_ROUTE_PATH,
  PRODUCTION_MCP_ENDPOINT_URL,
  PRODUCTION_SITE_URL,
} from "./site-url";

const ENV_KEYS = ["SITE_URL", "VERCEL_ENV", "VERCEL_URL", "VERCEL_PROJECT_PRODUCTION_URL"] as const;

describe("site-url", () => {
  let originalEnv: Record<string, string | undefined>;

  beforeEach(() => {
    originalEnv = {};
    for (const key of ENV_KEYS) {
      originalEnv[key] = process.env[key];
      delete process.env[key];
    }
  });

  afterEach(() => {
    for (const key of ENV_KEYS) {
      if (originalEnv[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = originalEnv[key];
      }
    }
  });

  it("falls back to localhost when no env var is set (local dev)", () => {
    expect(getSiteUrl()).toBe("http://localhost:3000");
  });

  it("prefers an explicit SITE_URL override over anything Vercel-derived", () => {
    process.env.SITE_URL = "https://custom.example.com/";
    process.env.VERCEL_URL = "preview-abc123.vercel.app";
    expect(getSiteUrl()).toBe("https://custom.example.com");
  });

  it("uses the canonical origin even if Vercel still advertises its default domain in production", () => {
    process.env.VERCEL_ENV = "production";
    process.env.VERCEL_PROJECT_PRODUCTION_URL = "hire-me-mcp-web.vercel.app";
    process.env.VERCEL_URL = "hire-me-mcp-web-abc123.vercel.app";
    expect(getSiteUrl()).toBe("https://www.garusis.dev");
  });

  it("uses the public origin in production without any Vercel domain metadata", () => {
    process.env.VERCEL_ENV = "production";
    expect(getSiteUrl()).toBe(PRODUCTION_SITE_URL);
    expect(getMcpEndpointUrl()).toBe("https://www.garusis.dev/api/mcp");
  });

  it("ignores a stale SITE_URL pointing to the retired production origin", () => {
    process.env.VERCEL_ENV = "production";
    process.env.SITE_URL = "https://hire-me-mcp-web.vercel.app/";
    expect(getSiteUrl()).toBe("https://www.garusis.dev");
    expect(getMcpEndpointUrl()).toBe("https://www.garusis.dev/api/mcp");
  });

  it("respects a custom SITE_URL in production", () => {
    process.env.VERCEL_ENV = "production";
    process.env.SITE_URL = "https://custom.example.com/";
    expect(getSiteUrl()).toBe("https://custom.example.com");
  });

  it("uses VERCEL_URL (the deployment-specific domain) on a preview deploy", () => {
    process.env.VERCEL_ENV = "preview";
    process.env.VERCEL_PROJECT_PRODUCTION_URL = "www.garusis.dev";
    process.env.VERCEL_URL = "hire-me-mcp-web-git-feature-branch.vercel.app";
    expect(getSiteUrl()).toBe("https://hire-me-mcp-web-git-feature-branch.vercel.app");
  });

  it("derives the MCP endpoint URL by joining the site URL with the route path — the one place that join happens", () => {
    process.env.SITE_URL = "https://www.garusis.dev";
    expect(getMcpEndpointUrl()).toBe(`https://www.garusis.dev${MCP_ROUTE_PATH}`);
  });

  it("exposes the route path as a constant matching the actual mounted route", () => {
    expect(MCP_ROUTE_PATH).toBe("/api/mcp");
  });

  it("is not indexable on a preview deploy (VERCEL_ENV=preview)", () => {
    process.env.VERCEL_ENV = "preview";
    expect(getRobotsIndexable()).toBe(false);
  });

  it("is not indexable in local dev (no VERCEL_ENV set)", () => {
    expect(getRobotsIndexable()).toBe(false);
  });

  it("is not indexable on a development Vercel deploy (VERCEL_ENV=development)", () => {
    process.env.VERCEL_ENV = "development";
    expect(getRobotsIndexable()).toBe(false);
  });

  it("is indexable only on a production deploy (VERCEL_ENV=production)", () => {
    process.env.VERCEL_ENV = "production";
    expect(getRobotsIndexable()).toBe(true);
  });

  it("exposes the fixed production site URL — the one hardcoded literal for docs/README generation (#17), independent of any env var", () => {
    expect(PRODUCTION_SITE_URL).toBe("https://www.garusis.dev");
  });

  it("derives the fixed production MCP endpoint URL from PRODUCTION_SITE_URL + MCP_ROUTE_PATH, matching the value docs/mcp.md and README.md's generated regions must never diverge from", () => {
    expect(PRODUCTION_MCP_ENDPOINT_URL).toBe(`${PRODUCTION_SITE_URL}${MCP_ROUTE_PATH}`);
    expect(PRODUCTION_MCP_ENDPOINT_URL).toBe("https://www.garusis.dev/api/mcp");
  });
});
