import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import type { Profile } from "@/lib/supabase/types";
import UploadFlow from "./UploadFlow";

const adminClient = createAdminClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export interface ExistingScreenshot {
  path: string;
  url: string;
  name: string;
}

export default async function UploadPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/auth");

  const { data } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();

  const profile = data as Profile | null;
  if (!profile?.setup_completed) redirect("/setup");

  // List existing screenshots for this user
  const { data: files } = await adminClient.storage
    .from("screenshots")
    .list(user.id, { sortBy: { column: "created_at", order: "desc" } });

  const existing: ExistingScreenshot[] = (files ?? [])
    .filter((f) => f.name !== ".emptyFolderPlaceholder")
    .map((f) => {
      const path = `${user.id}/${f.name}`;
      const { data: { publicUrl } } = adminClient.storage
        .from("screenshots")
        .getPublicUrl(path);
      return { path, url: publicUrl, name: f.name };
    });

  return (
    <UploadFlow
      userId={user.id}
      username={profile.username}
      name={profile.name}
      existingScreenshots={existing}
    />
  );
}
