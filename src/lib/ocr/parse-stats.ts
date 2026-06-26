// ============================================================
// Tha Platform – OCR Stat Parser
// Handles Instagram and TikTok analytics screenshot layouts.
//
// Each screenshot type exposes different fields.  Call parseStats()
// per image, then mergeStats() to accumulate results across multiple
// screenshots before saving to the database.
// ============================================================

// ── Types ────────────────────────────────────────────────────

export interface AgeRange {
  label: string;       // "18-24", "25-34", "55+"
  percentage: number;
}

export interface ContentBreakdown {
  stories: number | null; // % of views/interactions from Stories
  reels: number | null;   // % from Reels
  posts: number | null;   // % from Posts
}

export interface AudienceBreakdown {
  followers: number | null;    // % from existing followers
  nonFollowers: number | null; // % from non-followers
}

/**
 * All analytics stats extracted from one or more screenshots.
 * Numeric fields default to 0, nullable fields default to null.
 * Use mergeStats() to combine results from multiple images.
 */
export interface MediaKitStats {
  platform: "instagram" | "tiktok" | "unknown";

  // ── Audience ────────────────────────────────────────────
  followersTotal: number;
  ageRanges: AgeRange[];
  genderMalePct: number | null;   // % male
  genderFemalePct: number | null; // % female

  // ── Reach / Views ───────────────────────────────────────
  totalViews: number;       // Instagram "Views" total | TikTok "Post views"
  profileViews: number;     // TikTok "Profile views"
  accountsReached: number;  // Instagram only
  viewsByAudience: AudienceBreakdown;
  viewsByContent: ContentBreakdown;

  // ── Interactions ────────────────────────────────────────
  totalInteractions: number;
  likes: number;
  comments: number;
  shares: number;
  saves: number;    // Instagram only
  reposts: number;  // Instagram only
  interactionsByAudience: AudienceBreakdown;
  interactionsByContent: ContentBreakdown;

  // ── Profile Activity (Instagram only) ───────────────────
  profileActivityTotal: number;
  profileVisits: number;
  externalLinkTaps: number;

  // ── TikTok Viewer metrics ────────────────────────────────
  totalViewers: number;
  newViewers: number;
}

// ── Helpers ─────────────────────────────────────────────────

const EMPTY_CONTENT: ContentBreakdown = {
  stories: null,
  reels: null,
  posts: null,
};

const EMPTY_AUDIENCE: AudienceBreakdown = {
  followers: null,
  nonFollowers: null,
};

export const EMPTY_STATS: MediaKitStats = {
  platform: "unknown",
  followersTotal: 0,
  ageRanges: [],
  genderMalePct: null,
  genderFemalePct: null,
  totalViews: 0,
  profileViews: 0,
  accountsReached: 0,
  viewsByAudience: { ...EMPTY_AUDIENCE },
  viewsByContent: { ...EMPTY_CONTENT },
  totalInteractions: 0,
  likes: 0,
  comments: 0,
  shares: 0,
  saves: 0,
  reposts: 0,
  interactionsByAudience: { ...EMPTY_AUDIENCE },
  interactionsByContent: { ...EMPTY_CONTENT },
  profileActivityTotal: 0,
  profileVisits: 0,
  externalLinkTaps: 0,
  totalViewers: 0,
  newViewers: 0,
};

// ── Low-level parsers ────────────────────────────────────────

/** "168K" → 168000 | "3.5M" → 3500000 | "2,414" → 2414 | else 0 */
export function parseTextNumber(raw: string): number {
  const s = raw.replace(/,/g, "").trim();
  const m = s.match(/^(\d+(?:\.\d+)?)\s*([KkMm]?)$/);
  if (!m) return 0;
  const n = parseFloat(m[1]);
  const suffix = m[2].toUpperCase();
  if (suffix === "K") return Math.round(n * 1_000);
  if (suffix === "M") return Math.round(n * 1_000_000);
  return Math.round(n);
}

/** Returns the first "NN.N%" value found in a string, or null. */
function extractPct(s: string): number | null {
  const m = s.match(/(\d+(?:\.\d+)?)\s*%/);
  return m ? parseFloat(m[1]) : null;
}

/**
 * Finds the first number ≥ minVal near a keyword line.
 * Checks inline first (e.g., "Likes 251"), then adjacent lines
 * up to `radius` positions away.
 * Numbers immediately followed by "%" are excluded (they're percentages).
 */
function findNumber(
  lines: string[],
  keywords: string[],
  minVal = 10,
  radius = 4
): number {
  for (let i = 0; i < lines.length; i++) {
    const lower = lines[i].toLowerCase();
    if (!keywords.some((kw) => lower.includes(kw))) continue;

    // Inline match — exclude numbers followed by %
    // e.g. "Likes 251", "Profile views 3,532"
    const inlineMatches = [...lines[i].matchAll(/\b(\d[\d,.]*[KkMm]?)\b(?!\s*%)/g)];
    for (const m of inlineMatches) {
      const n = parseTextNumber(m[1]);
      if (n >= minVal) return n;
    }

    // Adjacent lines — prefer closer offsets: -1, +1, -2, +2 …
    const offsets: number[] = [];
    for (let d = 1; d <= radius; d++) offsets.push(-d, d);

    for (const off of offsets) {
      const j = i + off;
      if (j < 0 || j >= lines.length) continue;
      const n = parseTextNumber(lines[j]);
      if (n >= minVal) return n;
    }
  }
  return 0;
}

// ── Platform & page-type detection ──────────────────────────

function detectPlatform(text: string): "instagram" | "tiktok" | "unknown" {
  const t = text.toLowerCase();
  if (
    t.includes("post views") ||
    t.includes("est. rewards") ||
    t.includes("viewer insights") ||
    t.includes("total viewers")
  )
    return "tiktok";
  if (
    t.includes("accounts reached") ||
    t.includes("profile activity") ||
    t.includes("non-followers") ||
    t.includes("reels")
  )
    return "instagram";
  return "unknown";
}

/**
 * Identifies which analytics tab / page this screenshot shows.
 * Used to assign ambiguous breakdowns (audience %, content %) to the
 * correct field — e.g. "Followers 31.6%" belongs to views if we're
 * on the Views tab, or to interactions if we're on Interactions tab.
 */
type PageType =
  | "ig_followers"
  | "ig_views"
  | "ig_interactions"
  | "ig_age_gender"
  | "tt_overview"
  | "tt_viewers"
  | "unknown";

function detectPageType(lines: string[]): PageType {
  const header = lines.slice(0, 15).map((l) => l.toLowerCase().trim());

  // TikTok pages
  if (header.some((l) => l.includes("post views") || l.includes("profile views")))
    return "tt_overview";
  if (header.some((l) => l.includes("viewer insights") || l.includes("total viewers")))
    return "tt_viewers";

  // Instagram pages — look for standalone page title in first 5 lines
  const top5 = header.slice(0, 5);
  if (top5.some((l) => l === "views")) return "ig_views";
  if (top5.some((l) => l === "interactions")) return "ig_interactions";

  // Age/gender tab comes under "Followers" page in Instagram
  if (header.some((l) => l === "age range" || l.includes("age range")))
    return "ig_age_gender";

  if (top5.some((l) => l === "followers")) return "ig_followers";

  return "unknown";
}

// ── Follower count (dedicated, avoids false matches) ─────────

/**
 * Instagram: "2,600\nFollowers" → 2600
 * Requires "Followers" to appear as a standalone label (not as a
 * bullet-point breakdown like "• Followers 31.6%").
 */
function findFollowersTotal(lines: string[]): number {
  for (let i = 0; i < lines.length; i++) {
    const stripped = lines[i].toLowerCase().trim().replace(/^[•\s]+/, "");
    if (stripped !== "followers" && stripped !== "follower") continue;
    // Must not start with bullet — that would be the audience % row
    if (lines[i].trim().startsWith("•")) continue;

    // Check line before first (Instagram pattern: "2,600\nFollowers")
    for (const off of [-1, 1, -2, 2]) {
      const j = i + off;
      if (j < 0 || j >= lines.length) continue;
      const n = parseTextNumber(lines[j]);
      if (n >= 100) return n; // follower counts are always ≥ 100
    }
  }
  return 0;
}

// ── Age ranges ───────────────────────────────────────────────

function parseAgeRanges(lines: string[]): AgeRange[] {
  const ranges: AgeRange[] = [];
  const seen = new Set<string>();

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();

    // Instagram format: "18-24 30.2%" or "65+ 2.7%" on the same line
    const sameLine = line.match(
      /^(\d{2,3}[-–]\d{2,3}|\d{2,3}\+)\s+(\d+(?:\.\d+)?)\s*%?$/
    );
    if (sameLine) {
      const label = sameLine[1].replace(/\s+/g, "").replace("–", "-");
      if (!seen.has(label)) {
        seen.add(label);
        ranges.push({ label, percentage: parseFloat(sameLine[2]) });
      }
      continue;
    }

    // TikTok format: "18 - 24" alone, then "7.8%" on the next 1–2 lines
    const ageOnly = line.match(/^(\d{2})\s*[-–]\s*(\d{2})$|^(\d{2,3})\s*\+$/);
    if (ageOnly) {
      const label = line.replace(/\s+/g, "").replace("–", "-");
      if (seen.has(label)) continue;

      for (const off of [1, 2]) {
        const pct = extractPct(lines[i + off] ?? "");
        if (pct !== null) {
          seen.add(label);
          ranges.push({ label, percentage: pct });
          break;
        }
      }
    }
  }
  return ranges;
}

// ── Gender split ─────────────────────────────────────────────

function parseGender(
  lines: string[],
  platform: "instagram" | "tiktok" | "unknown"
): { male: number | null; female: number | null } {
  // Instagram uses "Men"/"Women", TikTok uses "Male"/"Female"
  const maleKw = platform === "instagram" ? "men" : "male";
  const femaleKw = platform === "instagram" ? "women" : "female";

  let male: number | null = null;
  let female: number | null = null;

  for (let i = 0; i < lines.length; i++) {
    const stripped = lines[i].toLowerCase().trim().replace(/^[•\s]+/, "");

    if (stripped === maleKw || stripped.startsWith(maleKw + " ")) {
      // Same line first: "Men 38.3%"
      const pct =
        extractPct(lines[i]) ??
        extractPct(lines[i + 1] ?? "") ??
        extractPct(lines[i + 2] ?? "");
      if (pct !== null) male = pct;
    }

    if (stripped === femaleKw || stripped.startsWith(femaleKw + " ")) {
      const pct =
        extractPct(lines[i]) ??
        extractPct(lines[i + 1] ?? "") ??
        extractPct(lines[i + 2] ?? "");
      if (pct !== null) female = pct;
    }
  }

  // Infer the missing gender if we have the other
  if (male !== null && female === null)
    female = Math.round((100 - male) * 10) / 10;
  if (female !== null && male === null)
    male = Math.round((100 - female) * 10) / 10;

  return { male, female };
}

// ── Content-type breakdown ────────────────────────────────────

/**
 * Parses the "By content type" section starting at startIdx.
 * Handles both "Stories 79.4%" (same line) and "Stories\n79.4%" (split).
 */
function parseContentBreakdown(
  lines: string[],
  startIdx: number
): ContentBreakdown {
  const result: ContentBreakdown = { stories: null, reels: null, posts: null };

  for (let i = startIdx; i < Math.min(startIdx + 20, lines.length); i++) {
    const lower = lines[i].toLowerCase();

    // Same-line: "Stories 79.4%"
    const pct = extractPct(lines[i]);

    if (lower.includes("stori")) {
      result.stories = pct ?? extractPct(lines[i + 1] ?? "");
    } else if (lower.includes("reel")) {
      result.reels = pct ?? extractPct(lines[i + 1] ?? "");
    } else if (lower.includes("post") && !lower.includes("profile")) {
      result.posts = pct ?? extractPct(lines[i + 1] ?? "");
    }
  }
  return result;
}

// ── Audience (Followers / Non-followers) breakdown ────────────

/**
 * Finds "• Followers 31.6%" and "• Non-followers 68.4%" patterns.
 * Requires the line to START with the keyword to avoid matching
 * tab-selector lines like "All Followers Non-followers".
 */
function parseAudienceBreakdown(
  lines: string[],
  startIdx: number,
  endIdx: number
): AudienceBreakdown {
  const result: AudienceBreakdown = { followers: null, nonFollowers: null };

  for (let i = startIdx; i < Math.min(endIdx, lines.length); i++) {
    const stripped = lines[i].toLowerCase().trim().replace(/^[•\s]+/, "");

    if (stripped.startsWith("non-follower") || stripped.startsWith("non follower")) {
      result.nonFollowers =
        extractPct(lines[i]) ?? extractPct(lines[i + 1] ?? "");
    } else if (stripped.startsWith("follower")) {
      result.followers =
        extractPct(lines[i]) ?? extractPct(lines[i + 1] ?? "");
    }
  }
  return result;
}

// ── Main parse function ───────────────────────────────────────

/**
 * Parses the full plain-text output of Google Vision's
 * DOCUMENT_TEXT_DETECTION and returns a MediaKitStats object.
 *
 * Works on a SINGLE screenshot at a time.
 * Call mergeStats() to combine results across multiple images.
 */
export function parseStats(fullText: string): MediaKitStats {
  const lines = fullText
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  const platform = detectPlatform(fullText);
  const pageType = detectPageType(lines);

  // ── Audience ─────────────────────────────────────────────
  const followersTotal = findFollowersTotal(lines);
  const ageRanges = parseAgeRanges(lines);
  const { male: genderMalePct, female: genderFemalePct } = parseGender(
    lines,
    platform
  );

  // ── Reach / Views ─────────────────────────────────────────
  const totalViews =
    platform === "tiktok"
      ? findNumber(lines, ["post views"], 100)
      : findNumber(lines, ["views"], 1000); // Instagram views are large numbers

  const profileViews = findNumber(lines, ["profile views"], 10);
  const accountsReached = findNumber(lines, ["accounts reached"], 10);

  // ── TikTok viewer metrics ─────────────────────────────────
  const totalViewers = findNumber(lines, ["total viewers"], 100);
  const newViewers = findNumber(lines, ["new viewers"], 100);

  // ── Interactions ──────────────────────────────────────────
  const likes = findNumber(lines, ["likes", "like"], 1);
  const comments = findNumber(lines, ["comments", "comment"], 0);
  const shares = findNumber(lines, ["shares", "share"], 0);
  const saves = findNumber(lines, ["saves", "save"], 0);
  const reposts = findNumber(lines, ["reposts", "repost"], 0);

  const totalInteractions =
    platform === "tiktok"
      ? likes + comments + shares
      : findNumber(lines, ["interactions"], 10);

  // ── Profile Activity (Instagram) ─────────────────────────
  const profileActivityTotal = findNumber(lines, ["profile activity"], 1);
  const profileVisits = findNumber(lines, ["profile visits", "profile visit"], 1);
  const externalLinkTaps = findNumber(lines, ["external link"], 0);

  // ── Audience & content breakdowns ─────────────────────────
  // Find the "By content type" section (if present on this screenshot)
  const contentTypeIdx = lines.findIndex((l) =>
    l.toLowerCase().includes("by content type")
  );
  const contentBreakdown =
    contentTypeIdx >= 0
      ? parseContentBreakdown(lines, contentTypeIdx)
      : { ...EMPTY_CONTENT };

  // Audience breakdown — scan the whole page
  const audienceBreakdown = parseAudienceBreakdown(lines, 0, lines.length);

  // Assign audience/content breakdowns to the right field based on page type
  const onViewsPage = pageType === "ig_views";
  const onInteractionsPage = pageType === "ig_interactions";

  return {
    platform,

    followersTotal,
    ageRanges,
    genderMalePct,
    genderFemalePct,

    totalViews,
    profileViews,
    accountsReached,
    viewsByAudience: onViewsPage ? audienceBreakdown : { ...EMPTY_AUDIENCE },
    viewsByContent: onViewsPage ? contentBreakdown : { ...EMPTY_CONTENT },

    totalInteractions,
    likes,
    comments,
    shares,
    saves,
    reposts,
    interactionsByAudience: onInteractionsPage
      ? audienceBreakdown
      : { ...EMPTY_AUDIENCE },
    interactionsByContent: onInteractionsPage
      ? contentBreakdown
      : { ...EMPTY_CONTENT },

    profileActivityTotal,
    profileVisits,
    externalLinkTaps,

    totalViewers,
    newViewers,
  };
}

// ── Merge ─────────────────────────────────────────────────────

function pick(a: number, b: number) {
  return a || b;
}
function pickNull(a: number | null, b: number | null): number | null {
  return a !== null ? a : b;
}
function mergeContent(a: ContentBreakdown, b: ContentBreakdown): ContentBreakdown {
  return {
    stories: pickNull(a.stories, b.stories),
    reels: pickNull(a.reels, b.reels),
    posts: pickNull(a.posts, b.posts),
  };
}
function mergeAudience(
  a: AudienceBreakdown,
  b: AudienceBreakdown
): AudienceBreakdown {
  return {
    followers: pickNull(a.followers, b.followers),
    nonFollowers: pickNull(a.nonFollowers, b.nonFollowers),
  };
}

/**
 * Merges two MediaKitStats objects, taking non-zero / non-null values
 * from either.  Use this to accumulate stats across multiple screenshots
 * before saving the final result to the database.
 *
 * Example:
 *   const merged = [instagramFollowersStats, instagramViewsStats, instagramInteractionsStats]
 *     .reduce(mergeStats, EMPTY_STATS);
 */
export function mergeStats(
  base: MediaKitStats,
  next: MediaKitStats
): MediaKitStats {
  return {
    platform:
      base.platform !== "unknown" ? base.platform : next.platform,

    followersTotal: pick(base.followersTotal, next.followersTotal),
    ageRanges: base.ageRanges.length > 0 ? base.ageRanges : next.ageRanges,
    genderMalePct: pickNull(base.genderMalePct, next.genderMalePct),
    genderFemalePct: pickNull(base.genderFemalePct, next.genderFemalePct),

    totalViews: pick(base.totalViews, next.totalViews),
    profileViews: pick(base.profileViews, next.profileViews),
    accountsReached: pick(base.accountsReached, next.accountsReached),
    viewsByAudience: mergeAudience(base.viewsByAudience, next.viewsByAudience),
    viewsByContent: mergeContent(base.viewsByContent, next.viewsByContent),

    totalInteractions: pick(base.totalInteractions, next.totalInteractions),
    likes: pick(base.likes, next.likes),
    comments: pick(base.comments, next.comments),
    shares: pick(base.shares, next.shares),
    saves: pick(base.saves, next.saves),
    reposts: pick(base.reposts, next.reposts),
    interactionsByAudience: mergeAudience(
      base.interactionsByAudience,
      next.interactionsByAudience
    ),
    interactionsByContent: mergeContent(
      base.interactionsByContent,
      next.interactionsByContent
    ),

    profileActivityTotal: pick(
      base.profileActivityTotal,
      next.profileActivityTotal
    ),
    profileVisits: pick(base.profileVisits, next.profileVisits),
    externalLinkTaps: pick(base.externalLinkTaps, next.externalLinkTaps),

    totalViewers: pick(base.totalViewers, next.totalViewers),
    newViewers: pick(base.newViewers, next.newViewers),
  };
}
