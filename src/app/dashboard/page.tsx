import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/supabase/types";
import Link from "next/link";
import CopyButton from "./CopyButton";
import AppShell from "@/components/AppShell";
import type { MediaKitStats } from "@/lib/ocr/parse-stats";

export default async function DashboardPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/auth");

  const { data } = await supabase.from("profiles").select("*").eq("id", user.id).single();
  const profile = data as Profile | null;

  if (!profile || (!profile.setup_completed && !profile.name?.trim())) redirect("/setup");

  const kitUrl = `${process.env.NEXT_PUBLIC_APP_URL}/${profile.username}`;
  const stats = profile.media_kit_data as MediaKitStats | null;
  const platform = stats?.platform ?? null;
  const isIG = platform === "instagram";
  const isTT = platform === "tiktok";
  const firstName = profile.name.split(" ")[0];

  return (
    <AppShell username={profile.username} name={profile.name}>
      <div className="px-6 py-8 max-w-4xl mx-auto space-y-6">

        {/* ── Header ───────────────────────────────────── */}
        <div>
          <p className="text-sm text-gray-500 mb-0.5">
            {greeting()}, {firstName} 👋
          </p>
          <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
        </div>

        {/* ── Media kit link card ──────────────────────── */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-xs font-medium text-gray-500 uppercase tracking-wider mb-1">Your Media Kit</p>
              <a
                href={kitUrl}
                target="_blank"
                rel="noreferrer"
                className="text-violet-600 hover:text-violet-700 text-sm font-medium transition-colors truncate block"
              >
                {kitUrl}
              </a>
            </div>
            <CopyButton url={kitUrl} />
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <Link
              href={`/${profile.username}`}
              target="_blank"
              className="inline-flex items-center gap-1.5 bg-violet-600 hover:bg-violet-700 text-white text-sm font-medium px-4 py-2 rounded-xl transition-colors"
            >
              View Kit
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-3.5 h-3.5">
                <path d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>
              </svg>
            </Link>
            <Link
              href="/setup"
              className="inline-flex items-center gap-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 text-sm font-medium px-4 py-2 rounded-xl transition-colors"
            >
              Edit Profile
            </Link>
          </div>
        </div>

        {/* ── Analytics ────────────────────────────────── */}
        {stats && stats.followersTotal > 0 ? (
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
            {/* Platform header */}
            <div className={`px-6 py-4 border-b border-gray-100 flex items-center justify-between ${
              isIG ? "bg-gradient-to-r from-purple-50 to-pink-50"
                   : isTT ? "bg-gradient-to-r from-red-50 to-orange-50"
                   : "bg-gray-50"
            }`}>
              <h2 className="font-semibold text-gray-900">Analytics</h2>
              {platform && (
                <PlatformBadge platform={platform} />
              )}
            </div>

            <div className="p-6">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <StatTile label="Followers" value={fmt(stats.followersTotal)} accent />
                <StatTile label={isIG ? "Views" : "Post Views"} value={fmt(stats.totalViews)} />
                <StatTile label="Interactions" value={fmt(stats.totalInteractions)} />
                <StatTile label="Likes" value={fmt(stats.likes)} />
                <StatTile label="Comments" value={fmt(stats.comments)} />
                <StatTile
                  label="Audience F / NF"
                  value={
                    stats.viewsByAudience?.followers != null
                      ? `${stats.viewsByAudience.followers}% / ${stats.viewsByAudience.nonFollowers}%`
                      : "—"
                  }
                />
              </div>

              <div className="mt-4 pt-4 border-t border-gray-100 flex justify-end">
                <Link
                  href="/upload"
                  className="text-sm text-violet-600 hover:text-violet-700 font-medium transition-colors"
                >
                  Update analytics →
                </Link>
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-dashed border-gray-200 p-10 text-center">
            <div className="w-12 h-12 bg-violet-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="w-6 h-6 text-violet-600">
                <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>
              </svg>
            </div>
            <p className="font-semibold text-gray-900 mb-1">No analytics yet</p>
            <p className="text-gray-500 text-sm max-w-xs mx-auto mb-5">
              Upload your Instagram or TikTok analytics screenshots to populate your media kit.
            </p>
            <Link
              href="/upload"
              className="inline-flex items-center gap-2 bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold px-5 py-2.5 rounded-xl transition-colors"
            >
              Upload Analytics
            </Link>
          </div>
        )}

        {/* ── Profile snapshot ─────────────────────────── */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
          <h2 className="font-semibold text-gray-900 mb-4">Profile</h2>
          <div className="grid grid-cols-2 gap-x-8 gap-y-3 text-sm">
            <Detail label="Username" value={`@${profile.username}`} />
            <Detail label="Platform" value={stats?.platform ?? "—"} />
            <Detail label="Instagram" value={profile.instagram_handle ? `@${profile.instagram_handle}` : "—"} />
            <Detail label="TikTok" value={profile.tiktok_handle ? `@${profile.tiktok_handle}` : "—"} />
            <Detail label="Niches" value={profile.niches.length > 0 ? profile.niches.join(", ") : "—"} full />
          </div>
        </div>

      </div>
    </AppShell>
  );
}

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

function PlatformBadge({ platform }: { platform: string }) {
  const isIG = platform === "instagram";
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full border ${
      isIG
        ? "bg-pink-50 border-pink-200 text-pink-600"
        : "bg-red-50 border-red-200 text-red-600"
    }`}>
      {isIG ? "📸" : "🎵"} {isIG ? "Instagram" : "TikTok"}
    </span>
  );
}

function StatTile({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className={`rounded-xl p-4 ${accent ? "bg-violet-600" : "bg-gray-50"}`}>
      <p className={`text-xs mb-1 ${accent ? "text-violet-200" : "text-gray-500"}`}>{label}</p>
      <p className={`font-bold text-xl ${accent ? "text-white" : "text-gray-900"}`}>{value || "—"}</p>
    </div>
  );
}

function Detail({ label, value, full }: { label: string; value: string; full?: boolean }) {
  return (
    <div className={full ? "col-span-2" : ""}>
      <p className="text-xs text-gray-400 mb-0.5">{label}</p>
      <p className="text-gray-800 font-medium capitalize">{value}</p>
    </div>
  );
}

function fmt(n: number): string {
  if (!n) return "—";
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + "M";
  if (n >= 1_000) return (n / 1_000).toFixed(1) + "K";
  return n.toLocaleString();
}
