import type { MetadataRoute } from "next";
import { SITE_BRAND } from "../src/lib/config/brand";
import { getProfileView } from "../src/lib/content";
import { COLOR_ACCENT, COLOR_BG_LIGHT } from "../src/lib/seo/site-colors";

/**
 * Web app manifest (#44). Full name from the profile, short name from
 * the same brand the header shows.
 */
export default function manifest(): MetadataRoute.Manifest {
  const { profile } = getProfileView();

  return {
    name: `${profile.name} — ${profile.headline}`,
    short_name: SITE_BRAND,
    description: profile.summary,
    start_url: "/",
    display: "standalone",
    background_color: COLOR_BG_LIGHT,
    theme_color: COLOR_ACCENT,
    icons: [
      { src: "/icon", sizes: "32x32", type: "image/png" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
  };
}
