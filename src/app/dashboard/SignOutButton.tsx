"use client";

import { createClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";

export default function SignOutButton() {
  const supabase = createClient();
  const router = useRouter();

  async function signOut() {
    await supabase.auth.signOut();
    router.push("/auth");
    router.refresh();
  }

  return (
    <button
      onClick={signOut}
      className="text-zinc-500 bg-red-600 hover:text-zinc-300 text-sm transition-colors"
    >
      Sign out
    </button>
  );
}
