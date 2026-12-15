/**
 * Single source of truth for the site's own absolute origin and the MCP
 * endpoint URL derived from it (#43). Every place on the site that needs to
 * *display* the public MCP endpoint — today only `app/mcp/page.tsx` —
 * imports `getMcpEndpointUrl()` rather than concatenating a literal, so
 * preview and production deploys each show their own correct URL and there
 * is exactly one string to change if the mounted route
 * (`app/api/mcp/route.ts`, #11) ever moves.
 *
 * SITE_URL overrides the deployment default unless production still has
 * the retired Vercel origin configured. Production defaults to the same
 * canonical origin as the generated docs and CV, even when Vercel reports
 * its platform alias in VERCEL_PROJECT_PRODUCTION_URL. Preview deployments
 * use their own VERCEL_URL. Local development falls back to pnpm dev.
 */

/** The MCP server's mounted path — must match `apps/web/app/api/mcp/route.ts`. */
export const MCP_ROUTE_PATH = "/api/mcp";

/**
 * The one hardcoded production origin in the repo (#17) — every
 * connection-metadata surface (`apps/web/lib/mcp/connection-metadata.ts`,
 * and through it `docs/mcp.md`'s and the root `README.md`'s generated
 * regions) derives the fixed production MCP endpoint URL from this
 * constant plus `MCP_ROUTE_PATH`, rather than re-typing the domain. This
 * is deliberately distinct from `getSiteUrl()`, which resolves per-deploy
 * (production, preview, or local) from environment variables — the
 * generator that writes docs runs outside any Vercel deploy context, so it
 * needs a value that doesn't depend on `VERCEL_ENV` being set at all.
 */
export const PRODUCTION_SITE_URL = "https://www.garusis.dev";

/** The fixed production MCP endpoint URL — `PRODUCTION_SITE_URL` + `MCP_ROUTE_PATH`. */
export const PRODUCTION_MCP_ENDPOINT_URL = `${PRODUCTION_SITE_URL}${MCP_ROUTE_PATH}`;

function stripTrailingSlash(url: string): string {
  return url.endsWith("/") ? url.slice(0, -1) : url;
}

function resolveSiteUrl(): string {
  const production = process.env.VERCEL_ENV === "production";
  const explicit = process.env.SITE_URL && stripTrailingSlash(process.env.SITE_URL);
  if (explicit && !(production && explicit === "https://hire-me-mcp-web.vercel.app")) {
    return explicit;
  }

  if (production) {
    return PRODUCTION_SITE_URL;
  }

  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL}`;
  }

  return "http://localhost:3000";
}

/** The site's own absolute origin, e.g. `https://www.garusis.dev`. */
export function getSiteUrl(): string {
  return resolveSiteUrl();
}

/** The full, absolute public MCP endpoint URL — `getSiteUrl()` + `MCP_ROUTE_PATH`. */
export function getMcpEndpointUrl(): string {
  return `${getSiteUrl()}${MCP_ROUTE_PATH}`;
}

/**
 * Whether this deploy should be indexed by search engines (#44). Only a
 * genuine Vercel **production** deploy (`VERCEL_ENV === "production"`) is
 * indexable — preview deploys, Vercel "development" deploys, and local dev
 * (no `VERCEL_ENV` at all) all emit `noindex`, so a preview URL can never
 * outrank or duplicate the production site in search results.
 */
export function getRobotsIndexable(): boolean {
  return process.env.VERCEL_ENV === "production";
}
