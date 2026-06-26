"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { Profile } from "@/lib/supabase/types";

const NICHES = [
  "Fashion","Beauty","Fitness","Health & Wellness","Food & Cooking","Travel",
  "Tech","Gaming","Music","Comedy","Lifestyle","Business","Finance",
  "Art & Design","Education","Sports","Parenting","Photography","Film & TV",
  "Sustainability","DIY & Crafts","Relationships",
] as const;

interface Props { initialProfile: Profile | null }
type UsernameState = "idle" | "checking" | "available" | "taken" | "invalid";

export default function SetupForm({ initialProfile }: Props) {
  const supabase = createClient();
  const router = useRouter();

  const [name, setName] = useState(initialProfile?.name ?? "");
  const [username, setUsername] = useState(initialProfile?.username ?? "");
  const [bio, setBio] = useState(initialProfile?.bio ?? "");
  const [niches, setNiches] = useState<string[]>(initialProfile?.niches ?? []);
  const [instagram, setInstagram] = useState(initialProfile?.instagram_handle ?? "");
  const [tiktok, setTiktok] = useState(initialProfile?.tiktok_handle ?? "");
  const [contactEmail, setContactEmail] = useState(initialProfile?.contact_email ?? "");
  const [whatsapp, setWhatsapp] = useState(initialProfile?.whatsapp_number ?? "");
  const [usernameState, setUsernameState] = useState<UsernameState>("idle");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const originalUsername = useRef(initialProfile?.username ?? "");

  useEffect(() => {
    const trimmed = username.trim().toLowerCase();
    if (!trimmed || trimmed === originalUsername.current) { setUsernameState("idle"); return; }
    if (!/^[a-z0-9_]{3,30}$/.test(trimmed)) { setUsernameState("invalid"); return; }
    setUsernameState("checking");
    const timer = setTimeout(async () => {
      const { data } = await supabase.from("profiles").select("username").eq("username", trimmed).maybeSingle();
      setUsernameState(data ? "taken" : "available");
    }, 500);
    return () => clearTimeout(timer);
  }, [username, supabase]);

  function toggleNiche(niche: string) {
    setNiches((prev) => prev.includes(niche) ? prev.filter((n) => n !== niche) : [...prev, niche]);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!name.trim()) { setError("Display name is required."); return; }
    if (!username.trim()) { setError("Username is required."); return; }
    if (usernameState === "taken") { setError("That username is already taken."); return; }
    if (usernameState === "invalid") { setError("Username: 3–30 chars, letters, numbers, underscores only."); return; }
    if (niches.length === 0) { setError("Pick at least one niche."); return; }
    if (!contactEmail.trim() && !whatsapp.trim()) { setError("Add at least one contact method."); return; }
    setSaving(true);

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { router.push("/auth"); return; }

    const coreUpdates = {
      name: name.trim(),
      username: username.trim().toLowerCase(),
      bio: bio.trim() || null,
      niches,
      instagram_handle: instagram.trim().replace(/^@/, "") || null,
      tiktok_handle: tiktok.trim().replace(/^@/, "") || null,
      contact_email: contactEmail.trim() || null,
      whatsapp_number: whatsapp.trim() || null,
    };

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error: dbError } = await (supabase as any).from("profiles").update(coreUpdates).eq("id", user.id);
    if (!dbError) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (supabase as any).from("profiles").update({ setup_completed: true }).eq("id", user.id);
    }
    if (dbError) { setError((dbError as { message: string }).message); setSaving(false); return; }
    router.push("/dashboard");
    router.refresh();
  }

  const isEdit = !!initialProfile?.setup_completed;

  return (
    <div className="min-h-screen bg-app-bg">
      {/* Top bar */}
      <div className="bg-white border-b border-gray-100 sticky top-0 z-10">
        <div className="max-w-2xl mx-auto px-6 h-16 flex items-center justify-between">
          <span className="font-montserrat font-black text-sidebar text-lg tracking-widest">PLATFORM</span>
          {isEdit && (
            <button onClick={() => router.push("/dashboard")} className="text-sm text-gray-500 hover:text-gray-700 transition-colors">
              ← Back
            </button>
          )}
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-6 py-10">
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-gray-900">{isEdit ? "Edit your profile" : "Set up your profile"}</h1>
          <p className="text-gray-500 text-sm mt-1">This becomes your public media kit — brands will see this page.</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">

          {/* Basic info */}
          <Card title="Basic info">
            <Field label="Display name *">
              <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your full name or creator name" maxLength={60} className={inputCls} />
            </Field>
            <Field label="Username *" hint={`Your public link: ${process.env.NEXT_PUBLIC_APP_URL || "thaplatform.com"}/@username`}>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 text-sm select-none">@</span>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/\s/g, ""))}
                  placeholder="yourname"
                  maxLength={30}
                  className={`${inputCls} pl-8 pr-24`}
                />
                {usernameState !== "idle" && (
                  <span className={`absolute right-4 top-1/2 -translate-y-1/2 text-xs font-medium ${
                    usernameState === "available" ? "text-green-600"
                    : usernameState === "taken" || usernameState === "invalid" ? "text-red-500"
                    : "text-gray-400"
                  }`}>
                    {usernameState === "checking" && "Checking…"}
                    {usernameState === "available" && "✓ Available"}
                    {usernameState === "taken" && "✗ Taken"}
                    {usernameState === "invalid" && "✗ Invalid"}
                  </span>
                )}
              </div>
            </Field>
            <Field label="Bio" hint="160 characters max">
              <textarea value={bio} onChange={(e) => setBio(e.target.value)} placeholder="Content creator | Based in SA | Collabs open" maxLength={160} rows={3} className={`${inputCls} resize-none`} />
            </Field>
          </Card>

          {/* Niche */}
          <Card title="Your niche" subtitle="Pick everything that describes your content">
            <div className="flex flex-wrap gap-2">
              {NICHES.map((niche) => {
                const active = niches.includes(niche);
                return (
                  <button key={niche} type="button" onClick={() => toggleNiche(niche)}
                    className={`px-3.5 py-1.5 rounded-full text-sm font-medium border transition-colors ${
                      active ? "bg-violet-600 border-violet-600 text-white" : "bg-white border-gray-200 text-gray-600 hover:border-violet-300 hover:text-violet-600"
                    }`}>
                    {niche}
                  </button>
                );
              })}
            </div>
          </Card>

          {/* Social handles */}
          <Card title="Social handles">
            <Field label="Instagram">
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 text-sm select-none">@</span>
                <input type="text" value={instagram} onChange={(e) => setInstagram(e.target.value.replace(/^@/, ""))} placeholder="yourhandle" className={`${inputCls} pl-8`} />
              </div>
            </Field>
            <Field label="TikTok">
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 text-sm select-none">@</span>
                <input type="text" value={tiktok} onChange={(e) => setTiktok(e.target.value.replace(/^@/, ""))} placeholder="yourhandle" className={`${inputCls} pl-8`} />
              </div>
            </Field>
          </Card>

          {/* Contact */}
          <Card title="Contact for brands" subtitle="At least one required — powers the 'Work With Me' button">
            <Field label="Email">
              <input type="email" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} placeholder="collab@youremail.com" className={inputCls} />
            </Field>
            <Field label="WhatsApp" hint="Include country code, e.g. +27821234567">
              <input type="tel" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} placeholder="+27821234567" className={inputCls} />
            </Field>
          </Card>

          {error && (
            <div className="bg-red-50 border border-red-100 text-red-600 rounded-xl px-4 py-3 text-sm">{error}</div>
          )}

          <button
            type="submit"
            disabled={saving || usernameState === "taken" || usernameState === "invalid"}
            className="w-full bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white font-semibold py-4 rounded-xl transition-colors"
          >
            {saving ? "Saving…" : isEdit ? "Save Changes" : "Save & Continue →"}
          </button>
        </form>
      </div>
    </div>
  );
}

const inputCls = "w-full bg-white border border-gray-200 rounded-xl px-4 py-3 text-gray-900 placeholder-gray-400 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500 focus:border-transparent transition";

function Card({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <div className="bg-white border border-gray-100 rounded-2xl p-6 shadow-sm space-y-4">
      <div>
        <h2 className="font-semibold text-gray-900">{title}</h2>
        {subtitle && <p className="text-gray-500 text-sm mt-0.5">{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label className="block text-sm font-medium text-gray-700">{label}</label>
      {children}
      {hint && <p className="text-xs text-gray-400">{hint}</p>}
    </div>
  );
}
