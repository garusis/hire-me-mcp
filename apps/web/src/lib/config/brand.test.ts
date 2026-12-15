import { expect, it } from "vitest";
import { SITE_BRAND } from "./brand";
import { PRODUCTION_SITE_URL } from "./site-url";

it("uses the canonical domain without www as the public brand", () => {
  expect(SITE_BRAND).toBe("garusis.dev");
  expect(PRODUCTION_SITE_URL).toBe(`https://www.${SITE_BRAND}`);
});
