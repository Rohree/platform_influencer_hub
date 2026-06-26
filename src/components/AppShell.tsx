"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

const NAV = [
  {
    href: "/dashboard",
    label: "Dashboard",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="w-5 h-5">
        <rect x="3" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="3" width="7" height="7" rx="1.5" />
        <rect x="3" y="14" width="7" height="7" rx="1.5" />
        <rect x="14" y="14" width="7" height="7" rx="1.5" />
      </svg>
    ),
  },
  {
    href: "/upload",
    label: "Upload Stats",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="w-5 h-5">
        <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
        <polyline points="17 8 12 3 7 8" />
        <line x1="12" y1="3" x2="12" y2="15" />
      </svg>
    ),
  },
  {
    href: "/setup",
    label: "Edit Profile",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="w-5 h-5">
        <path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2" />
        <circle cx="12" cy="7" r="4" />
      </svg>
    ),
  },
];

interface Props {
  children: React.ReactNode;
  username: string;
  name: string;
}

export default function AppShell({ children, username, name }: Props) {
  const pathname = usePathname();
  const router = useRouter();
  const supabase = createClient();
  const [collapsed, setCollapsed] = useState(false);

  async function signOut() {
    await supabase.auth.signOut();
    router.push("/auth");
    router.refresh();
  }

  const initials = name
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

  return (
    <div className="flex min-h-screen bg-app-bg">

      {/* ── Desktop sidebar ───────────────────────────────── */}
      <aside
        className={`hidden lg:flex flex-col fixed top-0 left-0 h-screen bg-sidebar z-40 transition-all duration-300 ${
          collapsed ? "w-[72px]" : "w-60"
        }`}
      >
        {/* Logo */}
        <div className={`flex items-center h-16 border-b border-white/5 ${collapsed ? "justify-center px-0" : "px-6"}`}>
          {collapsed ? (
            <div className="w-8 h-8 bg-violet-600 rounded-lg flex items-center justify-center shrink-0">
              <span className="font-montserrat font-black text-white text-xs">P</span>
            </div>
          ) : (
            <span className="font-montserrat font-black text-white text-lg tracking-widest">
              PLATFORM
            </span>
          )}
        </div>

        {/* Nav items */}
        <nav className="flex-1 px-3 py-6 space-y-1 overflow-y-auto">
          {NAV.map((item) => {
            const active = pathname === item.href || pathname.startsWith(item.href + "/");
            return (
              <Link
                key={item.href}
                href={item.href}
                title={collapsed ? item.label : undefined}
                className={`flex items-center gap-3 rounded-xl text-sm font-medium transition-all ${
                  collapsed ? "justify-center px-0 py-3" : "px-3 py-2.5"
                } ${
                  active
                    ? "bg-violet-600 text-white shadow-lg shadow-violet-900/30"
                    : "text-white/50 hover:text-white hover:bg-white/5"
                }`}
              >
                {item.icon}
                {!collapsed && <span>{item.label}</span>}
              </Link>
            );
          })}

          <a
            href={`/${username}`}
            target="_blank"
            rel="noreferrer"
            title={collapsed ? "View Kit" : undefined}
            className={`flex items-center gap-3 rounded-xl text-sm font-medium text-white/50 hover:text-white hover:bg-white/5 transition-all ${
              collapsed ? "justify-center px-0 py-3" : "px-3 py-2.5"
            }`}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="w-5 h-5 shrink-0">
              <path d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6" />
              <polyline points="15 3 21 3 21 9" />
              <line x1="10" y1="14" x2="21" y2="3" />
            </svg>
            {!collapsed && <span>View Kit</span>}
          </a>
        </nav>

        {/* Bottom: avatar + sign out */}
        <div className={`border-t border-white/5 py-4 ${collapsed ? "px-3 flex flex-col items-center gap-3" : "px-4 space-y-3"}`}>
          {!collapsed && (
            <div className="flex items-center gap-3 px-1">
              <div className="w-8 h-8 rounded-full bg-violet-600 flex items-center justify-center shrink-0">
                <span className="text-white text-xs font-semibold">{initials}</span>
              </div>
              <div className="min-w-0">
                <p className="text-white text-xs font-medium truncate">{name}</p>
                <p className="text-white/40 text-xs truncate">@{username}</p>
              </div>
            </div>
          )}

          <button
            onClick={signOut}
            title={collapsed ? "Sign out" : undefined}
            className={`flex items-center gap-2 text-white/40 hover:text-white/70 text-xs transition-colors ${collapsed ? "" : "px-1"}`}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="w-4 h-4 shrink-0">
              <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4" />
              <polyline points="16 17 21 12 16 7" />
              <line x1="21" y1="12" x2="9" y2="12" />
            </svg>
            {!collapsed && "Sign out"}
          </button>
        </div>

        {/* Collapse toggle */}
        <button
          onClick={() => setCollapsed((c) => !c)}
          className="absolute -right-3 top-20 w-6 h-6 bg-sidebar border border-white/10 rounded-full flex items-center justify-center text-white/50 hover:text-white transition-colors"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={`w-3 h-3 transition-transform ${collapsed ? "rotate-180" : ""}`}>
            <polyline points="15 18 9 12 15 6" />
          </svg>
        </button>
      </aside>

      {/* ── Main content ─────────────────────────────────── */}
      <main
        className={`flex-1 transition-all duration-300 pb-24 lg:pb-8 ${
          collapsed ? "lg:ml-[72px]" : "lg:ml-60"
        }`}
      >
        {children}
      </main>

      {/* ── Mobile bottom nav ────────────────────────────── */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-gray-100 px-2 py-2 flex items-center justify-around">
        {NAV.map((item) => {
          const active = pathname === item.href || pathname.startsWith(item.href + "/");
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center gap-1 px-3 py-1.5 rounded-xl transition-colors ${
                active ? "text-violet-600" : "text-gray-400 hover:text-gray-600"
              }`}
            >
              {item.icon}
              <span className="text-[10px] font-medium">{item.label}</span>
            </Link>
          );
        })}
        <a
          href={`/${username}`}
          target="_blank"
          rel="noreferrer"
          className="flex flex-col items-center gap-1 px-3 py-1.5 rounded-xl text-gray-400 hover:text-gray-600 transition-colors"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="w-5 h-5">
            <path d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6" />
            <polyline points="15 3 21 3 21 9" />
            <line x1="10" y1="14" x2="21" y2="3" />
          </svg>
          <span className="text-[10px] font-medium">View Kit</span>
        </a>
      </nav>

    </div>
  );
}
