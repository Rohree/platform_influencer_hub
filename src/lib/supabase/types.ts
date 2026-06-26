import type { MediaKitStats } from "@/lib/ocr/parse-stats";

// Minimal hand-written types — replace with generated types once you run
// `supabase gen types typescript` after applying the migrations.

export interface Profile {
  id: string;
  username: string;
  name: string;
  bio: string | null;
  niches: string[];
  instagram_handle: string | null;
  tiktok_handle: string | null;
  contact_email: string | null;
  whatsapp_number: string | null;
  followers: number;
  avg_likes: number;
  avg_comments: number;
  avg_views: number;
  media_kit_data: MediaKitStats | null;
  setup_completed: boolean;
  created_at: string;
  updated_at: string;
}

export interface Screenshot {
  id: string;
  profile_id: string;
  platform: "instagram" | "tiktok" | "other";
  storage_path: string;
  public_url: string | null;
  ocr_raw: string | null;
  ocr_stats: MediaKitStats | null;
  is_active: boolean;
  created_at: string;
}

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: Profile;
        Insert: Partial<Profile> & { id: string; username: string };
        Update: Partial<Profile>;
      };
      screenshots: {
        Row: Screenshot;
        Insert: Omit<Screenshot, "id" | "created_at">;
        Update: Partial<Omit<Screenshot, "id" | "created_at">>;
      };
    };
  };
};
