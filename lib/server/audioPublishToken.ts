import crypto from "node:crypto";

export const MAX_PUBLIC_AUDIO_BYTES = 30 * 1024 * 1024;
export const ALLOWED_PUBLISH_MIME_TYPES = [
  "audio/mp4",
  "audio/mpeg",
  "audio/webm",
  "audio/ogg",
] as const;

export type AudioPublishAction = "publish" | "unpublish";

export interface AudioPublishTokenClaims {
  action: AudioPublishAction;
  repo: string;
  lang: "vi" | "en" | "zh";
  sceneId: string;
  voiceLabel?: string;
  durationSeconds?: number;
  publisherEmail?: string;
}

export interface SignedAudioPublishTokenPayload extends AudioPublishTokenClaims {
  v: 1;
  iat: number;
  exp: number;
  jti: string;
}

function getPublishSecret(): string {
  return (process.env.WALDORF_AUDIO_PUBLISH_SECRET || "").trim();
}

export function getAudioPublisherEmails(): string[] {
  const raw = process.env.AUDIO_PUBLISHER_EMAILS || "";
  return raw
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter((item) => item.length > 0 && item.includes("@"));
}

export function isAudioPublisherEmail(email?: string | null): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  if (!normalized) return false;
  return getAudioPublisherEmails().includes(normalized);
}

export function isAudioPublishConfigured(): boolean {
  return getPublishSecret().length >= 16;
}

export function getDefaultVoiceLabel(userName?: string | null): string {
  const configured = (process.env.WALDORF_AUDIO_DEFAULT_VOICE_LABEL || "").trim();
  if (configured) return configured.slice(0, 80);
  const fallback = (userName || "").trim();
  return fallback.slice(0, 80);
}

export function isValidPublishSceneId(sceneId: string): boolean {
  return /^[a-z0-9][a-z0-9:_-]{0,119}$/.test(sceneId);
}

export function normalizeAudioMimeType(raw?: string | null): string {
  if (!raw) return "";
  const base = raw.split(";")[0].trim().toLowerCase();
  if (base === "audio/x-m4a" || base === "audio/m4a" || base === "audio/aac") {
    return "audio/mp4";
  }
  if (base === "audio/mp3") {
    return "audio/mpeg";
  }
  return base;
}

function toBase64Url(input: Buffer | string): string {
  const buf = typeof input === "string" ? Buffer.from(input, "utf8") : input;
  return buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(encoded: string): string | null {
  if (!encoded) return null;
  try {
    const padded = encoded.replace(/-/g, "+").replace(/_/g, "/");
    const padLen = (4 - (padded.length % 4)) % 4;
    return Buffer.from(padded + "=".repeat(padLen), "base64").toString("utf8");
  } catch {
    return null;
  }
}

export function signAudioPublishToken(
  claims: AudioPublishTokenClaims,
  options?: { ttlSeconds?: number; nowSeconds?: number; secretOverride?: string }
): { token: string; expiresAt: string } {
  const secret = (options?.secretOverride ?? getPublishSecret()).trim();
  if (secret.length < 16) {
    throw new Error("WALDORF_AUDIO_PUBLISH_SECRET is not configured (minimum 16 characters).");
  }

  const nowSeconds = options?.nowSeconds ?? Math.floor(Date.now() / 1000);
  const ttlSeconds = Math.max(30, Math.min(900, options?.ttlSeconds ?? 300));
  const expSeconds = nowSeconds + ttlSeconds;

  const payload: SignedAudioPublishTokenPayload = {
    v: 1,
    action: claims.action,
    repo: claims.repo,
    lang: claims.lang,
    sceneId: claims.sceneId,
    ...(claims.voiceLabel !== undefined ? { voiceLabel: claims.voiceLabel.slice(0, 80) } : {}),
    ...(claims.durationSeconds !== undefined
      ? { durationSeconds: Math.max(1, Math.round(claims.durationSeconds)) }
      : {}),
    ...(claims.publisherEmail !== undefined
      ? { publisherEmail: claims.publisherEmail.trim().toLowerCase().slice(0, 255) }
      : {}),
    iat: nowSeconds,
    exp: expSeconds,
    jti: crypto.randomBytes(12).toString("hex"),
  };

  const encodedPayload = toBase64Url(JSON.stringify(payload));
  const sig = toBase64Url(crypto.createHmac("sha256", secret).update(encodedPayload).digest());
  return {
    token: `${encodedPayload}.${sig}`,
    expiresAt: new Date(expSeconds * 1000).toISOString(),
  };
}

export function verifyAudioPublishToken(
  token: string,
  expectedAction?: AudioPublishAction,
  options?: { nowSeconds?: number; secretOverride?: string }
): SignedAudioPublishTokenPayload | null {
  const secret = (options?.secretOverride ?? getPublishSecret()).trim();
  if (secret.length < 16 || !token) return null;

  const parts = token.trim().split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;

  const [encodedPayload, encodedSig] = parts;
  const expectedSig = toBase64Url(
    crypto.createHmac("sha256", secret).update(encodedPayload).digest()
  );

  const expectedBuf = Buffer.from(expectedSig, "utf8");
  const actualBuf = Buffer.from(encodedSig, "utf8");
  if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
    return null;
  }

  const decoded = fromBase64Url(encodedPayload);
  if (!decoded) return null;

  try {
    const parsed = JSON.parse(decoded) as Partial<SignedAudioPublishTokenPayload>;
    if (!parsed || typeof parsed !== "object" || parsed.v !== 1) return null;
    if (parsed.action !== "publish" && parsed.action !== "unpublish") return null;
    if (expectedAction && parsed.action !== expectedAction) return null;

    const nowSeconds = options?.nowSeconds ?? Math.floor(Date.now() / 1000);
    if (typeof parsed.exp !== "number" || parsed.exp < nowSeconds) return null;
    if (typeof parsed.iat !== "number" || parsed.iat > nowSeconds + 60) return null;

    if (typeof parsed.repo !== "string" || !/^[a-z0-9-]+$/.test(parsed.repo)) return null;
    if (parsed.lang !== "vi" && parsed.lang !== "en" && parsed.lang !== "zh") return null;
    if (typeof parsed.sceneId !== "string" || !isValidPublishSceneId(parsed.sceneId)) return null;

    return parsed as SignedAudioPublishTokenPayload;
  } catch {
    return null;
  }
}
