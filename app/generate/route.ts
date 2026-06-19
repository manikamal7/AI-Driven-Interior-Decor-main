import { Ratelimit } from "@upstash/ratelimit";
import redis from "../../utils/redis";
import { NextResponse } from "next/server";
import { headers } from "next/headers";

// ─── Rate limiter ──────────────────────────────────────────────────────────────
const ratelimit = redis
  ? new Ratelimit({
      redis: redis,
      limiter: Ratelimit.fixedWindow(5, "1440 m"),
      analytics: true,
    })
  : undefined;

// ─── Rich per-room, per-theme prompt templates ─────────────────────────────────
const ROOM_DESCRIPTIONS: Record<string, string> = {
  "Living Room": "a spacious living room with a comfortable sofa set, coffee table, TV console, and decorative shelving",
  "Bedroom": "a cosy bedroom with a king-size bed, bedside tables, wardrobe, and layered soft furnishings",
  "Dining Room": "a refined dining room with a large dining table, upholstered chairs, sideboard, and pendant lighting above the table",
  "Gaming Room": "an immersive gaming room with a multi-monitor gaming PC setup, gaming chair, RGB accent lighting, and console shelving",
};

const THEME_DESCRIPTIONS: Record<string, string> = {
  "Modern":       "clean lines, neutral palette of whites and greys, glossy surfaces, recessed LED lighting, open-plan feel, and contemporary minimalist furniture",
  "Minimalist":   "bare essentials only, monochrome whites and beiges, hidden storage, zero clutter, natural light flooding in, Japandi-inspired calm",
  "Vintage":      "warm wood tones, brass fixtures, antique furniture pieces, patterned rugs, Edison bulb lighting, and nostalgic knick-knacks",
  "Professional": "crisp and formal aesthetic, dark navy or charcoal accents, built-in cabinetry, executive furniture, and structured task lighting",
  "Tropical":     "lush indoor plants, rattan and bamboo furniture, earthy terracotta tiles, woven textiles, warm sun-drenched colours, and breezy open feel",
};

const LAYOUT_VARIANTS = [
  "corner angle view showing two walls",
  "straight-on front-facing view",
  "slight 30-degree side angle view",
  "wide shot showing full room depth",
];

const LIGHTING_VARIANTS = [
  "warm afternoon sunlight streaming through windows",
  "soft diffused morning light",
  "bright even ambient lighting",
  "dramatic accent lighting with warm pools of light",
  "golden hour sunset tones filtering in",
];

const WINDOW_VARIANTS = [
  "one standard casement window with sheer curtains",
  "two medium-sized windows with blinds",
  "one large window with floor-length drapes",
  "one arched window with simple curtains",
];

// ─── Prompt builder ────────────────────────────────────────────────────────────
function buildPrompt(
  theme: string,
  room: string,
  seed: number,
  roomAnalysis?: string
): string {
  const roomDesc  = ROOM_DESCRIPTIONS[room]  ?? `a ${room.toLowerCase()}`;
  const themeDesc = THEME_DESCRIPTIONS[theme] ?? `${theme.toLowerCase()} style`;

  const layout  = LAYOUT_VARIANTS[seed % LAYOUT_VARIANTS.length];
  const lighting = LIGHTING_VARIANTS[seed % LIGHTING_VARIANTS.length];
  const windows  = WINDOW_VARIANTS[seed % WINDOW_VARIANTS.length];

  const structureHint = roomAnalysis
    ? `The room has the following structural features: ${roomAnalysis}. Maintain these exact features.`
    : `Standard residential room proportions: normal 8-9 ft ceiling height, ${windows}, one visible door.`;

  return (
    `Photorealistic professional interior design photograph of ${roomDesc}. ` +
    `Design style: ${themeDesc}. ` +
    `${structureHint} ` +
    `Camera: ${layout}. Lighting: ${lighting}. ` +
    `Shot on a professional DSLR camera with 35mm prime lens. ` +
    `Ultra-high detail, 8K resolution, sharp focus throughout, architectural photography quality. ` +
    `Real-world materials and textures, photorealistic rendering indistinguishable from a real photograph.`
  );
}

function buildNegativePrompt(room: string): string {
  const roomSpecific: Record<string, string> = {
    "Gaming Room": "office desk without gaming setup, formal dining, bedroom without gaming elements",
    "Bedroom":     "sofa, dining table, office desk, gaming monitors",
    "Living Room": "bed, toilet, gaming monitors",
    "Dining Room": "bed, sofa, gaming chair",
  };
  return [
    "cartoon, painting, sketch, illustration, anime, CGI, 3D render, low quality, blurry, watermark, text, logo, signature",
    "fisheye lens, wide angle distortion, ultra-wide, panoramic",
    "extremely high ceiling, double height ceiling, cathedral ceiling",
    "floor-to-ceiling windows, 3 or more windows, panoramic windows, glass wall",
    "ballroom, hotel lobby, luxury mansion, exhibition hall",
    "overexposed, underexposed, dark, noisy, grainy, low resolution",
    roomSpecific[room] ?? "",
  ]
    .filter(Boolean)
    .join(", ");
}

// ─── Image fingerprint → stable seed per uploaded image ───────────────────────
async function imageFingerprint(blob: Blob): Promise<number> {
  const sampleSize = Math.min(4096, blob.size);
  const sample = await blob.slice(0, sampleSize).arrayBuffer();
  const bytes = new Uint8Array(sample);
  let hash = blob.size;
  for (let i = 0; i < bytes.length; i += 16) {
    hash = ((hash * 31) ^ bytes[i]) >>> 0;
  }
  return (hash % 1_000_000) + 1;
}

// ─── Gemini Vision: structural room analysis ───────────────────────────────────
async function analyzeRoomWithGemini(imageBlob: Blob): Promise<string | null> {
  const apiKey = process.env.GOOGLE_API_KEY;
  if (!apiKey) return null;
  try {
    const b64 = Buffer.from(await imageBlob.arrayBuffer()).toString("base64");
    const mimeType = imageBlob.type || "image/jpeg";
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{
            parts: [
              { inlineData: { mimeType, data: b64 } },
              { text: `Describe ONLY the structural features of this room in ONE concise sentence (max 50 words). Include: exact window count and size, door count, room size (small/medium/large), ceiling height (normal ~8ft / high ~10ft / very high), wall colour, flooring type, camera angle. Example: "medium room, 2 medium windows, 1 door, 9ft ceiling, white walls, wooden floor, corner angle".` },
            ],
          }],
        }),
      }
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      if ((err as any)?.error?.code === 429) console.warn("[Gemini] Quota exceeded — skipping.");
      else console.warn("[Gemini] Error:", JSON.stringify(err).slice(0, 150));
      return null;
    }
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text as string | undefined;
    if (text) { console.log("[Gemini] Room:", text.trim()); return text.trim(); }
  } catch (e: any) {
    console.warn("[Gemini] Call error:", e?.message);
  }
  return null;
}

// ─── Pollinations.ai — completely free, no API key, FLUX model ────────────────
/**
 * Pollinations.ai is a free public image generation API backed by FLUX.
 * No account or API key needed. Supports seeds for reproducibility.
 *
 * Key constraints:
 *  - Rate limit: 1 concurrent request per IP. Returns a ~700 byte JSON error
 *    {"error":"Too Many Requests"} when another request is in flight.
 *  - Generation time: 1–60s depending on load and whether result is cached.
 *  - model=flux is faster and more reliable than flux-realism for this use case.
 */
async function generateWithPollinations(
  prompt: string,
  negativePrompt: string,
  seed: number,
  attempt = 1
): Promise<Blob | null> {
  const MAX_ATTEMPTS = 4;
  const TIMEOUT_MS   = 80_000; // 80s timeout — gives Pollinations enough time

  // 'flux' is faster than 'flux-realism' and sufficient for interior design
  const encodedPrompt   = encodeURIComponent(prompt);
  const encodedNegative = encodeURIComponent(negativePrompt);
  const url =
    `https://image.pollinations.ai/prompt/${encodedPrompt}` +
    `?width=1024&height=1024` +
    `&model=flux` +
    `&negative=${encodedNegative}` +
    `&seed=${seed}` +
    `&nologo=true` +
    `&enhance=false`;

  console.log(`[Pollinations] Attempt ${attempt}/${MAX_ATTEMPTS}, seed=${seed}`);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);

    const contentType = res.headers.get("content-type") || "";
    const buf = await res.arrayBuffer();

    // Pollinations returns a JSON error body (not HTTP error status) for rate limiting:
    // {"error":"Too Many Requests","message":"Queue full for IP: ..."}
    // These are always <2KB. Real images are always >10KB.
    if (buf.byteLength < 5000) {
      const bodyText = Buffer.from(buf).toString("utf8");
      const isTooManyRequests = bodyText.includes("Too Many Requests") || bodyText.includes("Queue full");
      const waitMs = isTooManyRequests ? 8000 * attempt : 3000 * attempt;
      console.warn(`[Pollinations] Small response (${buf.byteLength}B) on attempt ${attempt}: ${bodyText.slice(0, 80)}`);
      if (attempt < MAX_ATTEMPTS) {
        console.log(`[Pollinations] Waiting ${waitMs}ms before retry…`);
        await new Promise(r => setTimeout(r, waitMs));
        return generateWithPollinations(prompt, negativePrompt, seed, attempt + 1);
      }
      return null;
    }

    if (!res.ok) {
      console.warn(`[Pollinations] HTTP ${res.status} on attempt ${attempt}`);
      if (attempt < MAX_ATTEMPTS) {
        await new Promise(r => setTimeout(r, 4000 * attempt));
        return generateWithPollinations(prompt, negativePrompt, seed + attempt, attempt + 1);
      }
      return null;
    }

    console.log(`[Pollinations] ✅ Success — ${buf.byteLength} bytes`);
    return new Blob([buf], { type: contentType || "image/jpeg" });

  } catch (err: any) {
    clearTimeout(timer);
    if (err.name === "AbortError") {
      console.warn(`[Pollinations] Timeout (${TIMEOUT_MS}ms) on attempt ${attempt}`);
    } else {
      console.warn(`[Pollinations] Error on attempt ${attempt}:`, err.message);
    }
    if (attempt < MAX_ATTEMPTS) {
      await new Promise(r => setTimeout(r, 5000 * attempt));
      return generateWithPollinations(prompt, negativePrompt, seed, attempt + 1);
    }
    return null;
  }
}

async function blobToBase64(blob: Blob): Promise<string> {
  const buf = Buffer.from(await blob.arrayBuffer());
  return `data:${blob.type || "image/jpeg"};base64,${buf.toString("base64")}`;
}

// ─── Main handler ──────────────────────────────────────────────────────────────
export async function POST(request: Request) {
  // ── Rate limiting ────────────────────────────────────────────────────────
  if (ratelimit) {
    const headersList = headers();
    const ipIdentifier = headersList.get("x-real-ip");
    const result = await ratelimit.limit(ipIdentifier ?? "");
    if (!result.success) {
      return new Response("Too many uploads in 1 day. Please try again in 24 hours.", {
        status: 429,
        headers: {
          "X-RateLimit-Limit": result.limit,
          "X-RateLimit-Remaining": result.remaining,
        } as any,
      });
    }
  }

  // ── Parse form data ──────────────────────────────────────────────────────
  const formData = await request.formData();
  const imageField = formData.get("image");
  const theme = formData.get("theme") as string;
  const room  = formData.get("room")  as string;

  if (!imageField || !theme || !room) {
    return NextResponse.json({ error: "Missing image, theme, or room." }, { status: 400 });
  }

  // ── Resolve to Blob ──────────────────────────────────────────────────────
  let imageBlob: Blob;
  if (typeof imageField === "object" && imageField !== null && "size" in imageField) {
    imageBlob = imageField as Blob;
  } else if (typeof imageField === "string" && imageField.startsWith("data:")) {
    imageBlob = await (await fetch(imageField)).blob();
  } else if (typeof imageField === "string") {
    imageBlob = await (await fetch(imageField)).blob();
  } else {
    return NextResponse.json({ error: "Invalid image format." }, { status: 400 });
  }

  // ── Image fingerprint → unique seed per uploaded file ───────────────────
  const seed = await imageFingerprint(imageBlob);
  console.log(`[Generate] room=${room}, theme=${theme}, seed=${seed}`);

  // ── Optional: Gemini Vision structural analysis ──────────────────────────
  const roomAnalysis = await analyzeRoomWithGemini(imageBlob);

  // ── Build prompt ─────────────────────────────────────────────────────────
  const prompt = buildPrompt(theme, room, seed, roomAnalysis ?? undefined);
  const negativePrompt = buildNegativePrompt(room);
  console.log("[Generate] Prompt:", prompt.slice(0, 200));

  // ── Generate via Pollinations.ai (free, no API key) ──────────────────────
  const resultBlob = await generateWithPollinations(prompt, negativePrompt, seed);

  if (!resultBlob) {
    return NextResponse.json(
      { error: "Image generation failed after 3 attempts. Pollinations.ai may be under high load. Please try again in a moment." },
      { status: 503 }
    );
  }

  try {
    const base64Str = await blobToBase64(resultBlob);
    return NextResponse.json(base64Str);
  } catch (err: any) {
    console.error("Encode error:", err);
    return NextResponse.json({ error: "Failed to encode generated image." }, { status: 500 });
  }
}
