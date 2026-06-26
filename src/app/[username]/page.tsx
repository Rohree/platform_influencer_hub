import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import type { Profile, Screenshot } from "@/lib/supabase/types";
import type { MediaKitStats, AgeRange } from "@/lib/ocr/parse-stats";

interface Props { params: Promise<{ username: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { username } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("name, bio").eq("username", username).single();
  if (!data) return { title: "Not found" };
  const p = data as Pick<Profile, "name" | "bio">;
  return {
    title: `${p.name} – Media Kit`,
    description: p.bio ?? `${p.name}'s influencer media kit on PLATFORM`,
    openGraph: { title: `${p.name} – Media Kit`, description: p.bio ?? `${p.name}'s influencer media kit` },
  };
}

export default async function MediaKitPage({ params }: Props) {
  const { username } = await params;
  const supabase = await createClient();

  const { data: profileData } = await supabase.from("profiles").select("*").eq("username", username).single();
  if (!profileData) notFound();

  const profile = profileData as Profile;
  const stats = profile.media_kit_data as MediaKitStats | null;
  const { data: shotData } = await supabase
    .from("screenshots").select("public_url, platform")
    .eq("profile_id", profile.id).eq("is_active", true)
    .order("created_at", { ascending: false }).limit(1).maybeSingle();
  const screenshot = shotData as Pick<Screenshot, "public_url" | "platform"> | null;

  const platform = stats?.platform ?? "unknown";
  const isIG = platform === "instagram";
  const isTT = platform === "tiktok";
  const hasStats = !!stats && stats.followersTotal > 0;

  const emailHref = profile.contact_email
    ? `mailto:${profile.contact_email}?subject=Collaboration%20Inquiry%20–%20${encodeURIComponent(profile.name)}`
    : null;
  const whatsappHref = profile.whatsapp_number
    ? `https://wa.me/${profile.whatsapp_number.replace(/[^0-9]/g, "")}`
    : null;

  return (
    <div className="min-h-screen" style={{ background: "#09080F", color: "#fff" }}>

      {/* ── Top bar ─────────────────────────────────────── */}
      <div className="border-b border-white/5 px-6 py-4 flex items-center justify-between max-w-3xl mx-auto">
        <span className="font-montserrat font-black text-white text-sm tracking-widest opacity-60">PLATFORM</span>
        {(emailHref || whatsappHref) && (
          <a href={emailHref ?? whatsappHref ?? "#"}
            className="bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold px-4 py-2 rounded-lg transition-colors">
            Work With Me
          </a>
        )}
      </div>

      <div className="max-w-3xl mx-auto px-6 py-10 space-y-6">

        {/* ── Hero ─────────────────────────────────────── */}
        <div className="rounded-3xl overflow-hidden relative" style={{ background: "linear-gradient(135deg,#1a0a36 0%,#0f0f1a 60%,#130a2a 100%)" }}>
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(124,58,237,0.25)_0%,transparent_55%)] pointer-events-none" />
          <div className="relative px-8 py-10">
            <div className="flex flex-col sm:flex-row sm:items-center gap-6">
              {/* Avatar */}
              <div className="shrink-0 w-20 h-20 rounded-2xl bg-gradient-to-br from-violet-500 to-fuchsia-600 flex items-center justify-center text-3xl font-bold text-white shadow-xl">
                {profile.name.charAt(0).toUpperCase()}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <h1 className="text-2xl sm:text-3xl font-bold text-white">{profile.name}</h1>
                  {platform !== "unknown" && (
                    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full border ${
                      isIG ? "bg-pink-500/10 border-pink-500/30 text-pink-300"
                           : "bg-red-500/10 border-red-500/30 text-red-300"
                    }`}>
                      {isIG ? "📸 Instagram" : "🎵 TikTok"}
                    </span>
                  )}
                </div>
                <p className="text-white/40 text-sm mb-3">@{profile.username}</p>
                {profile.bio && <p className="text-white/70 text-sm leading-relaxed mb-4 max-w-lg">{profile.bio}</p>}

                {/* Niches */}
                {profile.niches.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mb-4">
                    {profile.niches.map((niche) => (
                      <span key={niche} className="bg-white/5 border border-white/10 text-white/60 text-xs px-3 py-1 rounded-full">{niche}</span>
                    ))}
                  </div>
                )}

                {/* Social links */}
                <div className="flex flex-wrap gap-3 text-sm">
                  {profile.instagram_handle && (
                    <a href={`https://instagram.com/${profile.instagram_handle}`} target="_blank" rel="noreferrer"
                      className="flex items-center gap-1.5 text-white/50 hover:text-white transition-colors text-xs">
                      <InstagramIcon /> @{profile.instagram_handle}
                    </a>
                  )}
                  {profile.tiktok_handle && (
                    <a href={`https://tiktok.com/@${profile.tiktok_handle}`} target="_blank" rel="noreferrer"
                      className="flex items-center gap-1.5 text-white/50 hover:text-white transition-colors text-xs">
                      <TikTokIcon /> @{profile.tiktok_handle}
                    </a>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ── Key numbers ──────────────────────────────── */}
        {hasStats && stats && (
          <Section title={isIG ? "Instagram Analytics" : isTT ? "TikTok Analytics" : "Analytics"} platform={platform}>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <BigStat label="Followers" value={fmt(stats.followersTotal)} highlight />
              <BigStat label={isTT ? "Post Views" : "Views"} value={fmt(stats.totalViews)} />
              <BigStat label="Interactions" value={fmt(stats.totalInteractions)} />
              <BigStat label="Likes" value={fmt(stats.likes)} />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-3">
              {stats.comments > 0 && <SmallStat label="Comments" value={fmt(stats.comments)} />}
              {stats.shares > 0 && <SmallStat label="Shares" value={fmt(stats.shares)} />}
              {isIG && stats.accountsReached > 0 && <SmallStat label="Accounts Reached" value={fmt(stats.accountsReached)} />}
              {isIG && stats.saves > 0 && <SmallStat label="Saves" value={fmt(stats.saves)} />}
              {isTT && stats.totalViewers > 0 && <SmallStat label="Total Viewers" value={fmt(stats.totalViewers)} />}
              {isTT && stats.newViewers > 0 && <SmallStat label="New Viewers" value={fmt(stats.newViewers)} />}
            </div>
          </Section>
        )}

        {/* ── Audience ─────────────────────────────────── */}
        {hasStats && stats && (stats.ageRanges.length > 0 || stats.genderMalePct !== null) && (
          <Section title="Audience" platform={platform}>
            <div className="grid sm:grid-cols-2 gap-8">
              {stats.ageRanges.length > 0 && (
                <div>
                  <p className="text-white/40 text-xs font-medium uppercase tracking-wider mb-4">Age Range</p>
                  <div className="space-y-3">
                    {[...stats.ageRanges].sort((a, b) => b.percentage - a.percentage).map((range: AgeRange) => (
                      <AgeBar key={range.label} range={range} />
                    ))}
                  </div>
                </div>
              )}
              {stats.genderMalePct !== null && stats.genderFemalePct !== null && (
                <div>
                  <p className="text-white/40 text-xs font-medium uppercase tracking-wider mb-4">Gender Split</p>
                  <div className="rounded-full overflow-hidden h-3 flex mb-4">
                    <div className="bg-blue-500 h-full" style={{ width: `${stats.genderMalePct}%` }} />
                    <div className="bg-fuchsia-500 h-full" style={{ width: `${stats.genderFemalePct}%` }} />
                  </div>
                  <div className="flex justify-between text-sm">
                    <div>
                      <p className="text-white/40 text-xs">{isIG ? "Men" : "Male"}</p>
                      <p className="text-white font-bold text-xl">{stats.genderMalePct}%</p>
                    </div>
                    <div className="text-right">
                      <p className="text-white/40 text-xs">{isIG ? "Women" : "Female"}</p>
                      <p className="text-white font-bold text-xl">{stats.genderFemalePct}%</p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </Section>
        )}

        {/* ── Reach breakdown ──────────────────────────── */}
        {hasStats && stats && (stats.viewsByAudience.followers !== null || stats.viewsByContent.stories !== null) && (
          <Section title="Reach Breakdown" platform={platform}>
            <div className="grid sm:grid-cols-2 gap-6">
              {stats.viewsByAudience.followers !== null && (
                <div>
                  <p className="text-white/40 text-xs font-medium uppercase tracking-wider mb-4">By Audience</p>
                  <PctBar label="Followers" value={stats.viewsByAudience.followers} color="bg-violet-500" />
                  {stats.viewsByAudience.nonFollowers !== null && <PctBar label="Non-followers" value={stats.viewsByAudience.nonFollowers} color="bg-fuchsia-500" />}
                </div>
              )}
              {stats.viewsByContent.stories !== null && (
                <div>
                  <p className="text-white/40 text-xs font-medium uppercase tracking-wider mb-4">By Content Type</p>
                  {stats.viewsByContent.stories !== null && <PctBar label="Stories" value={stats.viewsByContent.stories} color="bg-violet-500" />}
                  {stats.viewsByContent.reels !== null && <PctBar label="Reels" value={stats.viewsByContent.reels} color="bg-fuchsia-500" />}
                  {stats.viewsByContent.posts !== null && <PctBar label="Posts" value={stats.viewsByContent.posts} color="bg-pink-500" />}
                </div>
              )}
            </div>
          </Section>
        )}

        {/* ── Engagement breakdown ─────────────────────── */}
        {hasStats && stats && (stats.interactionsByAudience.followers !== null || stats.interactionsByContent.stories !== null) && (
          <Section title="Engagement Breakdown" platform={platform}>
            <div className="grid sm:grid-cols-2 gap-6">
              {stats.interactionsByAudience.followers !== null && (
                <div>
                  <p className="text-white/40 text-xs font-medium uppercase tracking-wider mb-4">By Audience</p>
                  <PctBar label="Followers" value={stats.interactionsByAudience.followers} color="bg-violet-500" />
                  {stats.interactionsByAudience.nonFollowers !== null && <PctBar label="Non-followers" value={stats.interactionsByAudience.nonFollowers} color="bg-fuchsia-500" />}
                </div>
              )}
              {stats.interactionsByContent.stories !== null && (
                <div>
                  <p className="text-white/40 text-xs font-medium uppercase tracking-wider mb-4">By Content Type</p>
                  {stats.interactionsByContent.stories !== null && <PctBar label="Stories" value={stats.interactionsByContent.stories} color="bg-violet-500" />}
                  {stats.interactionsByContent.reels !== null && <PctBar label="Reels" value={stats.interactionsByContent.reels} color="bg-fuchsia-500" />}
                  {stats.interactionsByContent.posts !== null && <PctBar label="Posts" value={stats.interactionsByContent.posts} color="bg-pink-500" />}
                </div>
              )}
            </div>
          </Section>
        )}

        {/* ── Profile activity (IG only) ───────────────── */}
        {isIG && hasStats && stats && stats.profileActivityTotal > 0 && (
          <Section title="Profile Activity" platform={platform}>
            <div className="grid grid-cols-3 gap-3">
              <SmallStat label="Total Activity" value={fmt(stats.profileActivityTotal)} />
              {stats.profileVisits > 0 && <SmallStat label="Profile Visits" value={fmt(stats.profileVisits)} />}
              {stats.externalLinkTaps > 0 && <SmallStat label="Link Taps" value={fmt(stats.externalLinkTaps)} />}
            </div>
          </Section>
        )}

        {/* ── Work With Me CTA ─────────────────────────── */}
        {(emailHref || whatsappHref) && (
          <div className="rounded-3xl p-8 sm:p-10 text-center" style={{ background: "linear-gradient(135deg,#2d1065 0%,#1a0a36 50%,#220c4a 100%)" }}>
            <h2 className="text-2xl font-bold text-white mb-2">Work With Me</h2>
            <p className="text-white/50 text-sm mb-8">Open to brand deals, sponsored content &amp; collaborations</p>
            <div className="flex flex-col sm:flex-row justify-center gap-3">
              {emailHref && (
                <a href={emailHref}
                  className="inline-flex items-center justify-center gap-2 bg-white text-gray-900 font-semibold px-7 py-3.5 rounded-xl hover:bg-gray-100 transition-colors text-sm">
                  <EmailIcon /> Send an Email
                </a>
              )}
              {whatsappHref && (
                <a href={whatsappHref} target="_blank" rel="noreferrer"
                  className="inline-flex items-center justify-center gap-2 bg-green-500 hover:bg-green-400 text-white font-semibold px-7 py-3.5 rounded-xl transition-colors text-sm">
                  <WhatsAppIcon /> WhatsApp Me
                </a>
              )}
            </div>
          </div>
        )}

        {/* Footer */}
        <p className="text-center text-white/20 text-xs pb-4">
          Media kit powered by{" "}
          <a href={process.env.NEXT_PUBLIC_APP_URL} className="hover:text-white/40 transition-colors font-montserrat font-bold tracking-wider">PLATFORM</a>
        </p>
      </div>
    </div>
  );
}

// ── Section wrapper ───────────────────────────────────────────

function Section({ title, platform, children }: { title: string; platform?: string; children: React.ReactNode }) {
  const isIG = platform === "instagram";
  const isTT = platform === "tiktok";
  return (
    <div className="rounded-2xl overflow-hidden" style={{ background: "#12101A", border: "1px solid rgba(255,255,255,0.06)" }}>
      <div className={`px-6 py-4 border-b flex items-center justify-between ${
        isIG ? "border-pink-500/10 bg-gradient-to-r from-purple-900/20 to-pink-900/20"
             : isTT ? "border-red-500/10 bg-gradient-to-r from-red-900/20 to-orange-900/20"
             : "border-white/5"
      }`}>
        <h2 className="font-semibold text-white text-base">{title}</h2>
        {platform && platform !== "unknown" && (
          <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full border ${
            isIG ? "bg-pink-500/10 border-pink-500/20 text-pink-300"
                 : "bg-red-500/10 border-red-500/20 text-red-300"
          }`}>
            {isIG ? "📸 Instagram" : "🎵 TikTok"}
          </span>
        )}
      </div>
      <div className="p-6">{children}</div>
    </div>
  );
}

// ── Stat components ───────────────────────────────────────────

function BigStat({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className={`rounded-xl p-4 ${highlight ? "bg-violet-600" : ""}`} style={highlight ? {} : { background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.06)" }}>
      <p className={`text-xs mb-1 ${highlight ? "text-violet-200" : "text-white/40"}`}>{label}</p>
      <p className={`font-bold text-2xl ${highlight ? "text-white" : "text-white"}`}>{value}</p>
    </div>
  );
}

function SmallStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl p-4" style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.06)" }}>
      <p className="text-white/40 text-xs mb-1">{label}</p>
      <p className="text-white font-bold text-xl">{value}</p>
    </div>
  );
}

function AgeBar({ range }: { range: AgeRange }) {
  return (
    <div className="flex items-center gap-3">
      <span className="text-white/40 text-xs w-12 shrink-0">{range.label}</span>
      <div className="flex-1 rounded-full h-1.5" style={{ background: "rgba(255,255,255,0.08)" }}>
        <div className="bg-gradient-to-r from-violet-500 to-fuchsia-500 h-1.5 rounded-full" style={{ width: `${Math.min(range.percentage, 100)}%` }} />
      </div>
      <span className="text-white/60 text-xs w-10 text-right">{range.percentage}%</span>
    </div>
  );
}

function PctBar({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="mb-3 last:mb-0">
      <div className="flex justify-between text-xs mb-1.5">
        <span className="text-white/50">{label}</span>
        <span className="text-white/80 font-medium">{value}%</span>
      </div>
      <div className="rounded-full h-1.5" style={{ background: "rgba(255,255,255,0.08)" }}>
        <div className={`${color} h-1.5 rounded-full`} style={{ width: `${Math.min(value, 100)}%` }} />
      </div>
    </div>
  );
}

function fmt(n: number): string {
  if (!n) return "—";
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + "M";
  if (n >= 1_000) return (n / 1_000).toFixed(1) + "K";
  return n.toLocaleString();
}

// ── Icons ─────────────────────────────────────────────────────

function InstagramIcon() {
  return <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/></svg>;
}
function TikTokIcon() {
  return <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M19.59 6.69a4.83 4.83 0 01-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 01-2.88 2.5 2.89 2.89 0 01-2.89-2.89 2.89 2.89 0 012.89-2.89c.28 0 .54.04.79.1V9.01a6.32 6.32 0 00-.79-.05 6.34 6.34 0 00-6.34 6.34 6.34 6.34 0 006.34 6.34 6.34 6.34 0 006.33-6.34V8.69a8.18 8.18 0 004.78 1.52V6.75a4.85 4.85 0 01-1.01-.06z"/></svg>;
}
function EmailIcon() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>;
}
function WhatsAppIcon() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>;
}
