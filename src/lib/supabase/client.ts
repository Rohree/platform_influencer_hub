import { createBrowserClient } from "@supabase/ssr";

// No Database generic — we cast manually at call sites to avoid fighting
// TypeScript over the incomplete hand-written schema type.
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}
