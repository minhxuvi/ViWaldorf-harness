import {
  getRepoKeyByStoryId,
  getStoryRegistryById,
  type RepoLanguage,
} from "./storyRegistry";
import { getAudioFileExtension } from "./voiceRecorder";

export type StoryAudioSourceType = "human" | "cloned_voice" | "tts" | "browser_tts";
export type StoryAudioSourcePreference = "auto" | "human" | "tts" | "browser_tts";
export type StoryAudioPlaybackMode = "auto-next" | "loop-one" | "once";
export type StoryAudioEndAction = "advance" | "repeat" | "stop";

export const STORY_AUDIO_PLAYBACK_MODE_STORAGE_KEY = "viwaldorf_audio_playback_mode_v1";
export const LEGACY_AUDIO_AUTO_NEXT_STORAGE_KEY = "viwaldorf_audio_auto_next_v1";

export function isStoryAudioPlaybackMode(value: unknown): value is StoryAudioPlaybackMode {
  return value === "auto-next" || value === "loop-one" || value === "once";
}

/**
 * Resolve persisted playback mode with seamless backward compatibility
 * for users who previously saved `viwaldorf_audio_auto_next_v1 = false`.
 */
export function resolveInitialPlaybackMode(
  savedMode: unknown,
  legacyAutoNext?: unknown
): StoryAudioPlaybackMode {
  if (isStoryAudioPlaybackMode(savedMode)) {
    return savedMode;
  }
  if (legacyAutoNext === false) {
    return "once";
  }
  return "auto-next";
}

/**
 * Normalize playback mode when the current surface has no next chapter
 * (e.g., standalone Ancient Text Reader).
 */
export function resolveEffectivePlaybackMode(
  mode: StoryAudioPlaybackMode,
  supportsAutoNext: boolean
): StoryAudioPlaybackMode {
  if (!supportsAutoNext && mode === "auto-next") {
    return "once";
  }
  return mode;
}

/**
 * Decide what should happen when a chapter or ancient text finishes playing.
 */
export function resolveAudioEndAction(params: {
  playbackMode: StoryAudioPlaybackMode;
  hasNext: boolean;
  isRecorderActive: boolean;
}): StoryAudioEndAction {
  if (params.isRecorderActive) return "stop";
  if (params.playbackMode === "loop-one") return "repeat";
  if (params.playbackMode === "auto-next" && params.hasNext) return "advance";
  return "stop";
}

export function getNextPlaybackMode(
  current: StoryAudioPlaybackMode,
  supportsAutoNext: boolean
): StoryAudioPlaybackMode {
  if (!supportsAutoNext) {
    return current === "loop-one" ? "once" : "loop-one";
  }
  if (current === "auto-next") return "loop-one";
  if (current === "loop-one") return "once";
  return "auto-next";
}

export interface StoryAudioManifestTrack {
  path: string;
  mime_type?: string;
  duration_seconds?: number;
  size_bytes?: number;
  sha256?: string;
  source_type?: Exclude<StoryAudioSourceType, "browser_tts">;
  voice_label?: string;
  engine?: string;
  published_at?: string;
}

export interface StoryAudioManifest {
  version: number;
  generated_at?: string;
  tracks: Record<string, StoryAudioManifestTrack>;
}

export interface LoadedStoryAudioManifest {
  manifest: StoryAudioManifest;
  resolveTrackUrl: (relativePath: string) => string;
}

export interface ResolvedSceneAudio {
  url: string;
  mimeType: string;
  durationSeconds: number;
  sourceType: Exclude<StoryAudioSourceType, "browser_tts">;
  voiceLabel: string;
  publishedAt?: string;
  isPublishedHuman?: boolean;
}

export const DEFAULT_PRODUCTION_AUDIO_BASE_URL = "https://xuvi.vn/media/waldorf";
export const DEFAULT_PRODUCTION_HUMAN_AUDIO_BASE_URL = "https://xuvi.vn/media/waldorf-human";
export const DEFAULT_PRODUCTION_AUDIO_PUBLISH_API_URL = "https://xuvi.vn/api/waldorf-audio";

export function getStoryAudioSlug(storyId?: string | null): string {
  return getStoryRegistryById(storyId)?.audioSlug || "from-genesis-to-nativity";
}

export function getAudioBaseUrl(options?: { envBaseUrl?: string }): string {
  const raw =
    options?.envBaseUrl ??
    (typeof process !== "undefined" ? process.env.NEXT_PUBLIC_AUDIO_BASE_URL : undefined) ??
    "";
  const trimmed = raw.trim().replace(/\/+$/, "");
  return trimmed || DEFAULT_PRODUCTION_AUDIO_BASE_URL;
}

export function getHumanAudioBaseUrl(options?: {
  envHumanBaseUrl?: string;
  envBaseUrl?: string;
}): string {
  const explicit =
    options?.envHumanBaseUrl ??
    (typeof process !== "undefined" ? process.env.NEXT_PUBLIC_HUMAN_AUDIO_BASE_URL : undefined) ??
    "";
  const trimmedExplicit = explicit.trim().replace(/\/+$/, "");
  if (trimmedExplicit) return trimmedExplicit;

  const rawBase =
    options?.envBaseUrl ??
    (typeof process !== "undefined" ? process.env.NEXT_PUBLIC_AUDIO_BASE_URL : undefined) ??
    "";
  const trimmedBase = rawBase.trim().replace(/\/+$/, "");
  if (!trimmedBase) return DEFAULT_PRODUCTION_HUMAN_AUDIO_BASE_URL;

  if (trimmedBase.endsWith("/media/waldorf")) {
    return trimmedBase.slice(0, -"/media/waldorf".length) + "/media/waldorf-human";
  }
  return `${trimmedBase}-human`;
}

export function getAudioPublishApiBaseUrl(options?: {
  envPublishApiUrl?: string;
  envBaseUrl?: string;
}): string {
  const explicit =
    options?.envPublishApiUrl ??
    (typeof process !== "undefined" ? process.env.NEXT_PUBLIC_AUDIO_PUBLISH_API_URL : undefined) ??
    "";
  const trimmedExplicit = explicit.trim().replace(/\/+$/, "");
  if (trimmedExplicit) return trimmedExplicit;

  const rawBase =
    options?.envBaseUrl ??
    (typeof process !== "undefined" ? process.env.NEXT_PUBLIC_AUDIO_BASE_URL : undefined) ??
    "";
  const trimmedBase = rawBase.trim();
  if (trimmedBase) {
    try {
      const parsed = new URL(trimmedBase);
      return `${parsed.origin}/api/waldorf-audio`;
    } catch {
      // Fallback to default below if envBaseUrl is relative/invalid.
    }
  }
  return DEFAULT_PRODUCTION_AUDIO_PUBLISH_API_URL;
}

export interface AudioManifestCandidate {
  manifestUrl: string;
  resolveTrackUrl: (relativePath: string) => string;
}

export function getAudioManifestCandidates(
  storyId: string,
  lang: RepoLanguage,
  options?: { isLocalhost?: boolean; envBaseUrl?: string }
): AudioManifestCandidate[] {
  const storySlug = getStoryAudioSlug(storyId);
  const repoKey = getRepoKeyByStoryId(storyId);
  const isBrowserLocalhost =
    options?.isLocalhost ??
    (typeof window !== "undefined" &&
      (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1"));

  const candidates: AudioManifestCandidate[] = [];

  if (isBrowserLocalhost) {
    const query = repoKey === "genesis" ? "" : `?repo=${repoKey}`;
    candidates.push({
      manifestUrl: `/api/local-repo/assets/audio/${lang}/audio-manifest.json${query}`,
      resolveTrackUrl: (relPath: string) => {
        const clean = relPath.replace(/^\/+/, "");
        const filePart = clean.split("/").pop() || clean;
        return `/api/local-repo/assets/audio/${lang}/${encodeURIComponent(filePart)}${query}`;
      },
    });
  }

  const baseUrl = getAudioBaseUrl({ envBaseUrl: options?.envBaseUrl });
  candidates.push({
    manifestUrl: `${baseUrl}/${storySlug}/${lang}/audio-manifest.json`,
    resolveTrackUrl: (relPath: string) => {
      const clean = relPath.replace(/^\/+/, "");
      const filePart = clean.split("/").pop() || clean;
      return `${baseUrl}/${storySlug}/${lang}/${encodeURIComponent(filePart)}`;
    },
  });

  return candidates;
}

const manifestCache = new Map<string, LoadedStoryAudioManifest | null>();
const humanManifestCache = new Map<string, LoadedStoryAudioManifest | null>();

export function invalidateHumanStoryAudioCache(
  storyId?: string,
  lang?: RepoLanguage
): void {
  if (storyId && lang) {
    humanManifestCache.delete(`${storyId}:${lang}`);
    return;
  }
  humanManifestCache.clear();
}

export async function fetchStoryAudioManifest(
  storyId: string,
  lang: RepoLanguage,
  options?: { preferFresh?: boolean }
): Promise<LoadedStoryAudioManifest | null> {
  const cacheKey = `${storyId}:${lang}`;
  if (!options?.preferFresh && manifestCache.has(cacheKey)) {
    return manifestCache.get(cacheKey) ?? null;
  }

  const candidates = getAudioManifestCandidates(storyId, lang);
  for (const candidate of candidates) {
    try {
      const res = await fetch(candidate.manifestUrl, {
        cache: options?.preferFresh ? "no-cache" : "default",
      });
      if (!res.ok) continue;
      const json = (await res.json()) as Partial<StoryAudioManifest>;
      if (json && typeof json.tracks === "object" && json.tracks !== null) {
        const loaded: LoadedStoryAudioManifest = {
          manifest: {
            version: typeof json.version === "number" ? json.version : 1,
            generated_at: json.generated_at,
            tracks: json.tracks,
          },
          resolveTrackUrl: candidate.resolveTrackUrl,
        };
        manifestCache.set(cacheKey, loaded);
        return loaded;
      }
    } catch {
      // Fail-silent: fallback cleanly to browser Web Speech API.
    }
  }

  manifestCache.set(cacheKey, null);
  return null;
}

export async function fetchHumanStoryAudioManifest(
  storyId: string,
  lang: RepoLanguage,
  options?: { preferFresh?: boolean; envHumanBaseUrl?: string; envBaseUrl?: string }
): Promise<LoadedStoryAudioManifest | null> {
  const cacheKey = `${storyId}:${lang}`;
  if (!options?.preferFresh && humanManifestCache.has(cacheKey)) {
    return humanManifestCache.get(cacheKey) ?? null;
  }

  const storySlug = getStoryAudioSlug(storyId);
  const humanBaseUrl = getHumanAudioBaseUrl({
    envHumanBaseUrl: options?.envHumanBaseUrl,
    envBaseUrl: options?.envBaseUrl,
  });
  const manifestUrl = `${humanBaseUrl}/${storySlug}/${lang}/human-manifest.json`;

  const resolveTrackUrl = (relPath: string) => {
    const clean = relPath.replace(/^\/+/, "");
    const filePart = clean.split("/").pop() || clean;
    return `${humanBaseUrl}/${storySlug}/${lang}/${encodeURIComponent(filePart)}`;
  };

  try {
    const res = await fetch(manifestUrl, {
      cache: options?.preferFresh ? "no-cache" : "default",
    });
    if (res.ok) {
      const json = (await res.json()) as Partial<StoryAudioManifest>;
      if (json && typeof json.tracks === "object" && json.tracks !== null) {
        const loaded: LoadedStoryAudioManifest = {
          manifest: {
            version: typeof json.version === "number" ? json.version : 1,
            generated_at: json.generated_at,
            tracks: json.tracks,
          },
          resolveTrackUrl,
        };
        humanManifestCache.set(cacheKey, loaded);
        return loaded;
      }
    }
  } catch {
    // Fail-silent: fallback cleanly to static TTS or browser Web Speech API.
  }

  humanManifestCache.set(cacheKey, null);
  return null;
}

export function resolveSceneAudioTrack(
  loaded: LoadedStoryAudioManifest | null,
  sceneId?: string | null
): ResolvedSceneAudio | null {
  if (!loaded || !sceneId) return null;
  const track = loaded.manifest.tracks[sceneId];
  if (!track || !track.path) return null;

  const sourceType: Exclude<StoryAudioSourceType, "browser_tts"> =
    track.source_type === "human" || track.source_type === "cloned_voice"
      ? track.source_type
      : "tts";

  return {
    url: loaded.resolveTrackUrl(track.path),
    mimeType: track.mime_type || "audio/mpeg",
    durationSeconds: Math.max(0, Math.round(track.duration_seconds || 0)),
    sourceType,
    voiceLabel: track.voice_label || "",
    ...(track.published_at ? { publishedAt: track.published_at } : {}),
  };
}

export function getAudioSourcePriority(sourceType: StoryAudioSourceType): number {
  if (sourceType === "human") return 0;
  if (sourceType === "cloned_voice") return 1;
  if (sourceType === "tts") return 2;
  return 3; // browser_tts
}

export function sortAudioTracksByPriority(
  tracks: readonly ResolvedSceneAudio[]
): ResolvedSceneAudio[] {
  return [...tracks].sort((a, b) => {
    const diff = getAudioSourcePriority(a.sourceType) - getAudioSourcePriority(b.sourceType);
    if (diff !== 0) return diff;
    if (a.isPublishedHuman !== b.isPublishedHuman) {
      return a.isPublishedHuman ? -1 : 1;
    }
    return 0;
  });
}

export interface ResolvedPreferredAudioSelection {
  mode: "file" | "browser";
  track: ResolvedSceneAudio | null;
  trackIndex: number;
}

export function resolvePreferredAudioSelection(
  tracks: readonly ResolvedSceneAudio[],
  preference: StoryAudioSourcePreference
): ResolvedPreferredAudioSelection {
  if (preference === "browser_tts" || tracks.length === 0) {
    return { mode: "browser", track: null, trackIndex: -1 };
  }

  const sorted = sortAudioTracksByPriority(tracks);
  if (preference === "human") {
    const humanIdx = sorted.findIndex((t) => t.sourceType === "human");
    if (humanIdx >= 0) {
      return { mode: "file", track: sorted[humanIdx], trackIndex: humanIdx };
    }
  } else if (preference === "tts") {
    const ttsIdx = sorted.findIndex((t) => t.sourceType !== "human");
    if (ttsIdx >= 0) {
      return { mode: "file", track: sorted[ttsIdx], trackIndex: ttsIdx };
    }
  }

  // Default ("auto") or graceful fallback when the preferred source is absent in this chapter
  return { mode: "file", track: sorted[0], trackIndex: 0 };
}

/**
 * Resolve all available audio tracks for a scene or ancient text,
 * placing the published human recording first when present, followed by TTS.
 */
export function resolveSceneAudioTracks(
  staticLoaded: LoadedStoryAudioManifest | null,
  humanLoaded: LoadedStoryAudioManifest | null,
  sceneId?: string | null
): ResolvedSceneAudio[] {
  if (!sceneId) return [];
  const tracks: ResolvedSceneAudio[] = [];

  const humanTrack = resolveSceneAudioTrack(humanLoaded, sceneId);
  if (humanTrack) {
    tracks.push({
      ...humanTrack,
      sourceType: "human",
      isPublishedHuman: true,
    });
  }

  const staticTrack = resolveSceneAudioTrack(staticLoaded, sceneId);
  if (staticTrack) {
    tracks.push({
      ...staticTrack,
      isPublishedHuman: false,
    });
  }

  return sortAudioTracksByPriority(tracks);
}

export interface ChapterNavItem {
  id: string;
  bookId?: string;
}

export interface ChapterJumpTarget<T extends ChapterNavItem = ChapterNavItem> {
  scene: T;
  bookId: string;
  sceneIndexInBook: number;
}

/**
 * Resolve the next chapter target for continuous audio playback.
 * Advances within the current book filter first, and when reaching the last chapter
 * of a book (including when landing on a chapter route that scopes selectedBookId),
 * seamlessly crosses into the next book in the same story.
 */
export function resolveNextChapterTarget<T extends ChapterNavItem>(params: {
  allScenes: readonly T[];
  visibleScenes: readonly T[];
  currentScene?: T | null;
  selectedBookId: string;
}): ChapterJumpTarget<T> | null {
  const { allScenes, visibleScenes, currentScene, selectedBookId } = params;
  if (!currentScene || allScenes.length === 0) return null;

  const visibleIdx = visibleScenes.findIndex((sc) => sc.id === currentScene.id);
  if (visibleIdx >= 0 && visibleIdx + 1 < visibleScenes.length) {
    return {
      scene: visibleScenes[visibleIdx + 1],
      bookId: selectedBookId,
      sceneIndexInBook: visibleIdx + 1,
    };
  }

  const allIdx = allScenes.findIndex((sc) => sc.id === currentScene.id);
  if (allIdx < 0 || allIdx + 1 >= allScenes.length) return null;

  const nextScene = allScenes[allIdx + 1];
  const nextBookId =
    selectedBookId === "all" ? "all" : nextScene.bookId || "all";
  const nextBookScenes =
    nextBookId === "all"
      ? allScenes
      : allScenes.filter((sc) => sc.bookId === nextBookId);
  const idxInNextBook = Math.max(
    0,
    nextBookScenes.findIndex((sc) => sc.id === nextScene.id)
  );

  return {
    scene: nextScene,
    bookId: nextBookId,
    sceneIndexInBook: idxInNextBook,
  };
}

export interface PublishRecordedAudioParams {
  storyId: string;
  lang: RepoLanguage;
  sceneId: string;
  voiceLabel: string;
  durationSeconds: number;
  blob: Blob;
  mimeType?: string;
}

export interface PublishRecordedAudioResult {
  publicUrl: string;
  track: StoryAudioManifestTrack;
  transcoded: boolean;
}

async function readErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const json = (await res.json()) as { error?: string; message?: string };
    if (typeof json?.error === "string" && json.error.trim()) return json.error;
    if (typeof json?.message === "string" && json.message.trim()) return json.message;
  } catch {
    // Ignore non-JSON error bodies.
  }
  return fallback;
}

export async function publishRecordedAudio(
  params: PublishRecordedAudioParams
): Promise<PublishRecordedAudioResult> {
  const mimeType = params.mimeType || params.blob.type || "audio/webm";
  const tokenRes = await fetch("/api/audio/publish-token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "publish",
      storyId: params.storyId,
      lang: params.lang,
      sceneId: params.sceneId,
      voiceLabel: params.voiceLabel,
      durationSeconds: params.durationSeconds,
      sizeBytes: params.blob.size,
      mimeType,
    }),
  });

  if (!tokenRes.ok) {
    throw new Error(
      await readErrorMessage(tokenRes, "Không thể cấp quyền tải bản thu lên máy chủ.")
    );
  }

  const tokenData = (await tokenRes.json()) as {
    token: string;
    endpointUrl: string;
  };

  const ext = getAudioFileExtension(mimeType);
  const formData = new FormData();
  formData.append(
    "audio",
    new File([params.blob], `recording.${ext}`, { type: mimeType })
  );

  const uploadRes = await fetch(tokenData.endpointUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${tokenData.token}`,
    },
    body: formData,
  });

  if (!uploadRes.ok) {
    throw new Error(
      await readErrorMessage(uploadRes, "Không thể tải bản thu lên máy chủ lưu trữ.")
    );
  }

  const uploadJson = (await uploadRes.json()) as {
    ok?: boolean;
    track?: StoryAudioManifestTrack;
    public_url?: string;
    transcoded?: boolean;
  };

  if (!uploadJson?.ok || !uploadJson.track) {
    throw new Error("Phản hồi từ máy chủ lưu trữ audio không hợp lệ.");
  }

  invalidateHumanStoryAudioCache(params.storyId, params.lang);
  const humanBase = getHumanAudioBaseUrl();
  const storySlug = getStoryAudioSlug(params.storyId);
  const resolvedUrl = `${humanBase}/${storySlug}/${params.lang}/${encodeURIComponent(
    uploadJson.track.path
  )}`;

  return {
    publicUrl: resolvedUrl,
    track: uploadJson.track,
    transcoded: Boolean(uploadJson.transcoded),
  };
}

export async function unpublishHumanAudio(params: {
  storyId: string;
  lang: RepoLanguage;
  sceneId: string;
}): Promise<boolean> {
  const tokenRes = await fetch("/api/audio/publish-token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "unpublish",
      storyId: params.storyId,
      lang: params.lang,
      sceneId: params.sceneId,
    }),
  });

  if (!tokenRes.ok) {
    throw new Error(
      await readErrorMessage(tokenRes, "Không thể xác thực quyền gỡ bản thu.")
    );
  }

  const tokenData = (await tokenRes.json()) as {
    token: string;
    endpointUrl: string;
  };

  const res = await fetch(tokenData.endpointUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${tokenData.token}`,
    },
  });

  if (!res.ok) {
    throw new Error(
      await readErrorMessage(res, "Không thể gỡ bản thu khỏi máy chủ.")
    );
  }

  const json = (await res.json()) as { ok?: boolean; removed?: boolean };
  invalidateHumanStoryAudioCache(params.storyId, params.lang);
  return Boolean(json?.removed);
}
