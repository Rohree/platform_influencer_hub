"use client";

import { useState, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { MediaKitStats } from "@/lib/ocr/parse-stats";
import type { ExistingScreenshot } from "./page";
import AppShell from "@/components/AppShell";

type Platform = "instagram" | "tiktok";
type Step = "upload" | "processing" | "review" | "done";

interface UploadedFile { file: File; preview: string }

interface EditableStats {
  followersTotal: number; totalViews: number; profileViews: number;
  accountsReached: number; totalInteractions: number; likes: number;
  comments: number; shares: number; saves: number; reposts: number;
  profileVisits: number; externalLinkTaps: number; totalViewers: number; newViewers: number;
}

const REACH_FIELDS: { key: keyof EditableStats; label: string }[] = [
  { key: "followersTotal", label: "Followers" },
  { key: "totalViews", label: "Total Views" },
  { key: "profileViews", label: "Profile Views" },
  { key: "accountsReached", label: "Accounts Reached" },
  { key: "totalViewers", label: "Total Viewers" },
  { key: "newViewers", label: "New Viewers" },
];
const ENGAGEMENT_FIELDS: { key: keyof EditableStats; label: string }[] = [
  { key: "totalInteractions", label: "Total Interactions" },
  { key: "likes", label: "Likes" },
  { key: "comments", label: "Comments" },
  { key: "shares", label: "Shares" },
  { key: "saves", label: "Saves" },
  { key: "reposts", label: "Reposts" },
];
const PROFILE_FIELDS: { key: keyof EditableStats; label: string }[] = [
  { key: "profileVisits", label: "Profile Visits" },
  { key: "externalLinkTaps", label: "External Link Taps" },
];

const INSTAGRAM_GUIDES = [
  "Overview (total reach, impressions, profile visits)",
  "Followers tab (total + age ranges + gender split)",
  "Reach breakdown by content type / audience",
  "Interactions breakdown",
];
const TIKTOK_GUIDES = [
  "Overview tab (views, likes, comments, shares)",
  "Followers tab (total count + demographics)",
  "Video views by audience (followers vs non-followers)",
  "Profile activity (link taps, visits)",
];

export default function UploadFlow({
  userId, username, name, existingScreenshots,
}: {
  userId: string; username: string; name: string; existingScreenshots: ExistingScreenshot[];
}) {
  const router = useRouter();
  const supabase = createClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<Step>("upload");
  const [platform, setPlatform] = useState<Platform | null>(null);
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [dragging, setDragging] = useState(false);
  const [existing, setExisting] = useState<ExistingScreenshot[]>(existingScreenshots);
  const [deletingPath, setDeletingPath] = useState<string | null>(null);
  const [ocrStats, setOcrStats] = useState<MediaKitStats | null>(null);
  const [rawTexts, setRawTexts] = useState<string[]>([]);
  const [editedStats, setEditedStats] = useState<EditableStats>({
    followersTotal: 0, totalViews: 0, profileViews: 0, accountsReached: 0,
    totalInteractions: 0, likes: 0, comments: 0, shares: 0, saves: 0,
    reposts: 0, profileVisits: 0, externalLinkTaps: 0, totalViewers: 0, newViewers: 0,
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // ── File helpers ────────────────────────────────────────────

  function addFiles(incoming: FileList | File[]) {
    const arr = Array.from(incoming).filter((f) => f.type.startsWith("image/"));
    setFiles((prev) => [...prev, ...arr.map((f) => ({ file: f, preview: URL.createObjectURL(f) }))]);
  }
  function removeFile(idx: number) {
    setFiles((prev) => { URL.revokeObjectURL(prev[idx].preview); return prev.filter((_, i) => i !== idx); });
  }
  const onDrop = useCallback((e: React.DragEvent) => { e.preventDefault(); setDragging(false); addFiles(e.dataTransfer.files); }, []);

  async function deleteExisting(path: string) {
    setDeletingPath(path);
    const res = await fetch("/api/upload", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path }) });
    if (res.ok) setExisting((prev) => prev.filter((s) => s.path !== path));
    setDeletingPath(null);
  }

  function fileToBase64(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve((reader.result as string).split(",")[1]);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  // ── Analyse ─────────────────────────────────────────────────

  async function analyse() {
    if (!platform || files.length === 0) return;
    setError(null);
    setStep("processing");
    try {
      const [base64Images] = await Promise.all([
        Promise.all(files.map(({ file }) => fileToBase64(file))),
        Promise.all(files.map(({ file }) => { const fd = new FormData(); fd.append("file", file); return fetch("/api/upload", { method: "POST", body: fd }); })),
      ]);
      const ocrRes = await fetch("/api/ocr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ images: base64Images.map((base64) => ({ base64 })) }),
      });
      if (!ocrRes.ok) { const j = await ocrRes.json(); throw new Error(j.error ?? "OCR failed"); }
      const { stats, rawTexts: texts, warnings } = (await ocrRes.json()) as { stats: MediaKitStats; rawTexts: string[]; warnings: string[] };
      setRawTexts(texts ?? []);
      if (warnings?.length) setError(warnings.join("\n"));
      setOcrStats(stats);
      setEditedStats({
        followersTotal: stats.followersTotal ?? 0, totalViews: stats.totalViews ?? 0,
        profileViews: stats.profileViews ?? 0, accountsReached: stats.accountsReached ?? 0,
        totalInteractions: stats.totalInteractions ?? 0, likes: stats.likes ?? 0,
        comments: stats.comments ?? 0, shares: stats.shares ?? 0, saves: stats.saves ?? 0,
        reposts: stats.reposts ?? 0, profileVisits: stats.profileVisits ?? 0,
        externalLinkTaps: stats.externalLinkTaps ?? 0, totalViewers: stats.totalViewers ?? 0,
        newViewers: stats.newViewers ?? 0,
      });
      setStep("review");
    } catch (err) { setError((err as Error).message); setStep("upload"); }
  }

  // ── Save ─────────────────────────────────────────────────────

  async function saveToKit() {
    if (!ocrStats || !platform) return;
    setSaving(true);
    setError(null);
    const finalStats: MediaKitStats = { ...ocrStats, ...editedStats, platform };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error: dbErr } = await (supabase as any).from("profiles").update({ media_kit_data: finalStats }).eq("id", userId);
    if (dbErr) { setError(dbErr.message); setSaving(false); return; }
    setStep("done");
  }

  // ── Processing screen ────────────────────────────────────────

  if (step === "processing") {
    return (
      <AppShell username={username} name={name}>
        <div className="flex items-center justify-center min-h-[60vh]">
          <div className="text-center space-y-4">
            <div className="w-14 h-14 border-4 border-violet-600 border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="font-semibold text-gray-900">Analysing your screenshots…</p>
            <p className="text-gray-500 text-sm">Uploading and running OCR — this takes a few seconds</p>
          </div>
        </div>
      </AppShell>
    );
  }

  // ── Done screen ──────────────────────────────────────────────

  if (step === "done") {
    return (
      <AppShell username={username} name={name}>
        <div className="flex items-center justify-center min-h-[60vh] px-4">
          <div className="text-center space-y-6 max-w-sm">
            <div className="w-16 h-16 bg-violet-600 rounded-2xl flex items-center justify-center mx-auto text-white text-3xl shadow-lg shadow-violet-200">
              ✓
            </div>
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Analytics saved!</h1>
              <p className="text-gray-500 text-sm mt-2">Your media kit has been updated with your latest stats.</p>
            </div>
            <div className="flex flex-col gap-3">
              <a href={`/${username}`} target="_blank" rel="noreferrer"
                className="inline-block bg-violet-600 hover:bg-violet-700 text-white font-semibold px-6 py-3 rounded-xl transition-colors">
                View Media Kit ↗
              </a>
              <button onClick={() => { setStep("upload"); setPlatform(null); setFiles([]); setOcrStats(null); setError(null); }}
                className="inline-block bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium px-6 py-3 rounded-xl transition-colors">
                Upload More Screenshots
              </button>
              <button onClick={() => router.push("/dashboard")} className="text-gray-400 hover:text-gray-600 text-sm transition-colors">
                Back to Dashboard
              </button>
            </div>
          </div>
        </div>
      </AppShell>
    );
  }

  // ── Review screen ────────────────────────────────────────────

  if (step === "review" && ocrStats) {
    const isIG = platform === "instagram";
    return (
      <AppShell username={username} name={name}>
        <div className="px-6 py-8 max-w-2xl mx-auto space-y-5">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Review your stats</h1>
            <p className="text-gray-500 text-sm mt-1">We extracted these numbers. Fix anything that looks off before saving.</p>
          </div>

          <StatsSection title="Reach" fields={REACH_FIELDS} stats={editedStats} onChange={setEditedStats} />
          <StatsSection title="Engagement" fields={ENGAGEMENT_FIELDS} stats={editedStats} onChange={setEditedStats} />
          {isIG && <StatsSection title="Profile Activity" fields={PROFILE_FIELDS} stats={editedStats} onChange={setEditedStats} />}

          {(ocrStats.ageRanges?.length ?? 0) > 0 && (
            <div className="bg-white border border-gray-100 rounded-2xl p-6 shadow-sm space-y-4">
              <div>
                <h2 className="font-semibold text-gray-900">Age & Gender</h2>
                <p className="text-gray-400 text-xs mt-0.5">Read-only — upload better screenshots to refine</p>
              </div>
              <div className="space-y-2.5">
                {ocrStats.ageRanges!.map((r) => (
                  <div key={r.label} className="flex items-center gap-3">
                    <span className="text-gray-500 text-sm w-14 shrink-0">{r.label}</span>
                    <div className="flex-1 bg-gray-100 rounded-full h-2">
                      <div className="bg-violet-500 h-2 rounded-full" style={{ width: `${Math.min(r.percentage, 100)}%` }} />
                    </div>
                    <span className="text-gray-700 text-sm w-10 text-right">{r.percentage}%</span>
                  </div>
                ))}
              </div>
              {ocrStats.genderMalePct != null && (
                <div className="flex gap-6 pt-1 text-sm">
                  <span className="text-gray-500">Male <span className="text-gray-900 font-semibold">{ocrStats.genderMalePct}%</span></span>
                  <span className="text-gray-500">Female <span className="text-gray-900 font-semibold">{ocrStats.genderFemalePct}%</span></span>
                </div>
              )}
            </div>
          )}

          {rawTexts.length > 0 && (
            <details className="bg-white border border-gray-100 rounded-2xl p-4">
              <summary className="text-gray-400 text-xs cursor-pointer hover:text-gray-600 transition-colors select-none">Raw OCR text (debug) — click to expand</summary>
              <div className="mt-3 space-y-3">
                {rawTexts.map((t, i) => (
                  <div key={i}>
                    <p className="text-gray-400 text-xs mb-1">Screenshot {i + 1}</p>
                    <pre className="text-gray-600 text-xs whitespace-pre-wrap break-words bg-gray-50 rounded-xl p-3 max-h-48 overflow-y-auto">{t || "(no text extracted)"}</pre>
                  </div>
                ))}
              </div>
            </details>
          )}

          {error && <div className="bg-red-50 border border-red-100 text-red-600 rounded-xl px-4 py-3 text-sm">{error}</div>}

          <button onClick={saveToKit} disabled={saving}
            className="w-full bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white font-semibold py-4 rounded-xl transition-colors">
            {saving ? "Saving…" : "Save to Kit →"}
          </button>
        </div>
      </AppShell>
    );
  }

  // ── Upload screen ────────────────────────────────────────────

  const guides = platform === "instagram" ? INSTAGRAM_GUIDES : TIKTOK_GUIDES;

  return (
    <AppShell username={username} name={name}>
      <div className="px-6 py-8 max-w-2xl mx-auto space-y-5">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Upload Analytics</h1>
          <p className="text-gray-500 text-sm mt-1">Screenshot your analytics and we'll extract the numbers automatically.</p>
        </div>

        {/* Existing screenshots */}
        {existing.length > 0 && (
          <div className="bg-white border border-gray-100 rounded-2xl p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-gray-900">Previously uploaded</h2>
              <span className="text-gray-400 text-xs">{existing.length} screenshot{existing.length !== 1 ? "s" : ""}</span>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
              {existing.map((s) => (
                <div key={s.path} className="relative group">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={s.url} alt={s.name} className="w-full aspect-[9/16] object-cover rounded-xl bg-gray-100" />
                  <button
                    onClick={() => deleteExisting(s.path)}
                    disabled={deletingPath === s.path}
                    className="absolute top-1.5 right-1.5 w-6 h-6 bg-white/90 hover:bg-red-500 hover:text-white text-gray-600 rounded-full text-xs flex items-center justify-center shadow opacity-0 group-hover:opacity-100 transition-all disabled:opacity-50"
                  >
                    {deletingPath === s.path ? "…" : "✕"}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Step 1: Platform */}
        <div className="bg-white border border-gray-100 rounded-2xl p-6 shadow-sm space-y-4">
          <h2 className="font-semibold text-gray-900">
            <span className="inline-flex items-center justify-center w-6 h-6 bg-violet-100 text-violet-600 rounded-full text-xs font-bold mr-2">1</span>
            Choose platform
          </h2>
          <div className="grid grid-cols-2 gap-3">
            {(["instagram", "tiktok"] as Platform[]).map((p) => (
              <button key={p} onClick={() => setPlatform(p)}
                className={`py-4 rounded-xl border-2 text-sm font-semibold transition-all ${
                  platform === p
                    ? "border-violet-600 bg-violet-50 text-violet-700"
                    : "border-gray-200 text-gray-500 hover:border-violet-200 hover:text-gray-700"
                }`}>
                {p === "instagram" ? "📸  Instagram" : "🎵  TikTok"}
              </button>
            ))}
          </div>
        </div>

        {/* Step 2: Guide */}
        {platform && (
          <div className="bg-white border border-gray-100 rounded-2xl p-6 shadow-sm space-y-3">
            <h2 className="font-semibold text-gray-900">
              <span className="inline-flex items-center justify-center w-6 h-6 bg-violet-100 text-violet-600 rounded-full text-xs font-bold mr-2">2</span>
              Which screenshots to take
            </h2>
            <ul className="space-y-2">
              {guides.map((g, i) => (
                <li key={i} className="flex items-start gap-2.5 text-sm text-gray-600">
                  <span className="w-5 h-5 rounded-full bg-gray-100 text-gray-500 text-xs flex items-center justify-center shrink-0 mt-0.5">{i + 1}</span>
                  {g}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Step 3: Upload */}
        {platform && (
          <div className="bg-white border border-gray-100 rounded-2xl p-6 shadow-sm space-y-4">
            <h2 className="font-semibold text-gray-900">
              <span className="inline-flex items-center justify-center w-6 h-6 bg-violet-100 text-violet-600 rounded-full text-xs font-bold mr-2">3</span>
              Upload screenshots
            </h2>

            <div
              onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all ${
                dragging ? "border-violet-400 bg-violet-50" : "border-gray-200 hover:border-violet-300 hover:bg-violet-50/50"
              }`}
            >
              <div className="w-10 h-10 bg-violet-100 rounded-xl flex items-center justify-center mx-auto mb-3">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="w-5 h-5 text-violet-600">
                  <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>
                </svg>
              </div>
              <p className="text-gray-600 text-sm">
                Drop screenshots here or <span className="text-violet-600 font-medium">browse files</span>
              </p>
              <p className="text-gray-400 text-xs mt-1">PNG, JPG, WEBP — multiple files supported</p>
              <input ref={fileInputRef} type="file" accept="image/*" multiple className="hidden" onChange={(e) => e.target.files && addFiles(e.target.files)} />
            </div>

            {files.length > 0 && (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
                {files.map((f, i) => (
                  <div key={i} className="relative group">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={f.preview} alt={f.file.name} className="w-full aspect-[9/16] object-cover rounded-xl bg-gray-100" />
                    <button onClick={() => removeFile(i)}
                      className="absolute top-1.5 right-1.5 w-6 h-6 bg-white/90 hover:bg-red-500 hover:text-white text-gray-600 rounded-full text-xs flex items-center justify-center shadow opacity-0 group-hover:opacity-100 transition-all">
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {error && <div className="bg-red-50 border border-red-100 text-red-600 rounded-xl px-4 py-3 text-sm">{error}</div>}

        <button
          onClick={analyse}
          disabled={!platform || files.length === 0}
          className="w-full bg-violet-600 hover:bg-violet-700 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold py-4 rounded-xl transition-colors"
        >
          Analyse Screenshots →
        </button>
      </div>
    </AppShell>
  );
}

function StatsSection({ title, fields, stats, onChange }: {
  title: string;
  fields: { key: keyof EditableStats; label: string }[];
  stats: EditableStats;
  onChange: React.Dispatch<React.SetStateAction<EditableStats>>;
}) {
  return (
    <div className="bg-white border border-gray-100 rounded-2xl p-6 shadow-sm space-y-4">
      <h2 className="font-semibold text-gray-900">{title}</h2>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
        {fields.map(({ key, label }) => (
          <div key={key} className="space-y-1.5">
            <label className="block text-xs text-gray-500">{label}</label>
            <input
              type="number" min={0}
              value={stats[key] || ""}
              placeholder="0"
              onChange={(e) => onChange((prev) => ({ ...prev, [key]: parseInt(e.target.value, 10) || 0 }))}
              className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2.5 text-gray-900 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500 focus:border-transparent transition"
            />
          </div>
        ))}
      </div>
    </div>
  );
}
