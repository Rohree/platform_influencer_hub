import { NextRequest, NextResponse } from "next/server";
import { GoogleAuth } from "google-auth-library";
import { parseStats, mergeStats, EMPTY_STATS, type MediaKitStats } from "@/lib/ocr/parse-stats";

export const runtime = "nodejs";

function getAuthClient() {
  const privateKey = process.env.GOOGLE_CLOUD_PRIVATE_KEY;
  if (!privateKey) throw new Error("GOOGLE_CLOUD_PRIVATE_KEY is not set");

  return new GoogleAuth({
    credentials: {
      client_email: process.env.GOOGLE_CLOUD_CLIENT_EMAIL,
      // .env stores the key with literal \n — convert to real newlines
      private_key: privateKey.replace(/\\n/g, "\n"),
    },
    scopes: ["https://www.googleapis.com/auth/cloud-platform"],
  });
}

const auth = getAuthClient();

interface VisionResponse {
  responses?: Array<{
    fullTextAnnotation?: { text?: string };
    error?: { message: string };
  }>;
}

/**
 * Calls Google Cloud Vision DOCUMENT_TEXT_DETECTION on a single image.
 * Returns the extracted full-text string.
 */
async function runVision(
  image: { content: string } | { source: { imageUri: string } }
): Promise<string> {
  const client = await auth.getClient();
  const tokenResponse = await client.getAccessToken();
  const token = tokenResponse.token;
  if (!token) throw new Error("Failed to obtain Google access token");

  const res = await fetch("https://vision.googleapis.com/v1/images:annotate", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      requests: [{ image, features: [{ type: "DOCUMENT_TEXT_DETECTION" }] }],
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Vision API HTTP ${res.status}: ${body}`);
  }

  const data: VisionResponse = await res.json();
  const response = data.responses?.[0];

  if (response?.error) throw new Error(response.error.message);

  return response?.fullTextAnnotation?.text ?? "";
}

// ── Route ─────────────────────────────────────────────────────

/**
 * POST /api/ocr
 *
 * Body (JSON) — two modes:
 *
 * Single image:
 *   { "imageBase64": "..." }         base64-encoded image (no data-URI prefix)
 *   { "imageUrl": "https://..." }    public URL (e.g. Supabase Storage)
 *
 * Multiple images (user uploads several analytics tabs):
 *   { "images": [
 *       { "base64": "..." },         at least one of base64 / url
 *       { "url": "https://..." }
 *     ]
 *   }
 *
 * Response:
 *   {
 *     stats: MediaKitStats,   ← merged result across all images
 *     rawTexts: string[],     ← one plain-text string per image (store for debugging)
 *     warnings: string[]      ← non-fatal issues (empty image, etc.)
 *   }
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    // Normalise input into a list of Vision image descriptors
    type VisionImage =
      | { content: string }
      | { source: { imageUri: string } };

    const visionImages: VisionImage[] = [];

    if (Array.isArray(body.images)) {
      // Multi-image mode
      for (const img of body.images as Array<{
        base64?: string;
        url?: string;
      }>) {
        if (img.base64) visionImages.push({ content: img.base64 });
        else if (img.url) visionImages.push({ source: { imageUri: img.url } });
      }
    } else if (body.imageBase64) {
      visionImages.push({ content: body.imageBase64 });
    } else if (body.imageUrl) {
      visionImages.push({ source: { imageUri: body.imageUrl } });
    }

    if (visionImages.length === 0) {
      return NextResponse.json(
        { error: "Provide imageBase64, imageUrl, or an images array." },
        { status: 400 }
      );
    }

    // Run OCR on every image, collect raw texts & per-image stats
    const rawTexts: string[] = [];
    const warnings: string[] = [];
    const statsList: MediaKitStats[] = [];

    await Promise.all(
      visionImages.map(async (img, idx) => {
        try {
          const text = await runVision(img);
          rawTexts[idx] = text;

          if (!text) {
            warnings.push(`Image ${idx + 1}: no text detected — enter stats manually.`);
            statsList[idx] = { ...EMPTY_STATS };
          } else {
            statsList[idx] = parseStats(text);
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          console.error(`[OCR] image ${idx + 1} failed:`, err);
          warnings.push(`Image ${idx + 1}: OCR failed — ${msg}`);
          rawTexts[idx] = "";
          statsList[idx] = { ...EMPTY_STATS };
        }
      })
    );

    // Merge all per-image stats into one final object
    const stats = statsList.reduce(mergeStats, { ...EMPTY_STATS });

    return NextResponse.json({ stats, rawTexts, warnings });
  } catch (err) {
    console.error("OCR route error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
