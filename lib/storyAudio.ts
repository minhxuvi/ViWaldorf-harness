import { EARTH_STORY_ID, getRepoKeyByStoryId, RepoLanguage } from "./repoStoryLoader";

export type StoryAudioSourceType = "human" | "cloned_voice" | "tts" | "browser_tts";

export interface StoryAudioManifestTrack {
  path: string;
  mime_type?: string;
  duration_seconds?: number;
  size_bytes?: number;
  sha256?: string;
  source_type?: Exclude<StoryAudioSourceType, "browser_tts">;
  voice_label?: string;
  engine?: string;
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
}

export const DEFAULT_PRODUCTION_AUDIO_BASE_URL = "https://xuvi.vn/media/waldorf";

export function getStoryAudioSlug(storyId?: string | null): "de-dat-de-nuoc" | "from-genesis-to-nativity" {
  return storyId === EARTH_STORY_ID ? "de-dat-de-nuoc" : "from-genesis-to-nativity";
}

export function getAudioBaseUrl(options?: { envBaseUrl?: string }): string {
  const raw =
    options?.envBaseUrl ??
    (typeof process !== "undefined" ? process.env.NEXT_PUBLIC_AUDIO_BASE_URL : undefined) ??
    "";
  const trimmed = raw.trim().replace(/\/+$/, "");
  return trimmed || DEFAULT_PRODUCTION_AUDIO_BASE_URL;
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
    const query = repoKey === "earth" ? "?repo=earth" : "";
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
  };
}
