import { getStoryRegistryById, type StoryAgeRange } from "./storyRegistry";
import type { WaldorfStory } from "./types";

export type AgeFilterId = "all" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "10" | "11-13";

export interface AgeFilterOption {
  id: AgeFilterId;
  minAge: number | null;
  maxAge: number | null;
}

export const AGE_FILTER_STORAGE_KEY = "viwaldorf_story_age_filter_v1";

export const AGE_FILTER_OPTIONS: readonly AgeFilterOption[] = [
  { id: "all", minAge: null, maxAge: null },
  { id: "3", minAge: 3, maxAge: 3 },
  { id: "4", minAge: 4, maxAge: 4 },
  { id: "5", minAge: 5, maxAge: 5 },
  { id: "6", minAge: 6, maxAge: 6 },
  { id: "7", minAge: 7, maxAge: 7 },
  { id: "8", minAge: 8, maxAge: 8 },
  { id: "9", minAge: 9, maxAge: 9 },
  { id: "10", minAge: 10, maxAge: 10 },
  { id: "11-13", minAge: 11, maxAge: 13 },
] as const;

const VALID_AGE_FILTER_IDS = new Set<string>(AGE_FILTER_OPTIONS.map((opt) => opt.id));

export function isValidAgeFilterId(value: unknown): value is AgeFilterId {
  return typeof value === "string" && VALID_AGE_FILTER_IDS.has(value);
}

export function loadSavedAgeFilter(): AgeFilterId {
  if (typeof window === "undefined") return "all";
  try {
    const saved = window.localStorage.getItem(AGE_FILTER_STORAGE_KEY);
    return isValidAgeFilterId(saved) ? saved : "all";
  } catch {
    return "all";
  }
}

export function saveAgeFilter(filterId: AgeFilterId): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(AGE_FILTER_STORAGE_KEY, filterId);
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function parseAgeRange(rawTargetAge?: string | null): StoryAgeRange | null {
  if (!rawTargetAge || typeof rawTargetAge !== "string") return null;
  const trimmed = rawTargetAge.trim();
  if (!trimmed) return null;

  const rangeMatch = trimmed.match(/(\d+)\s*[–—-]\s*(\d+)/);
  if (rangeMatch) {
    const min = Number(rangeMatch[1]);
    const max = Number(rangeMatch[2]);
    if (Number.isFinite(min) && Number.isFinite(max) && min <= max) {
      return { min, max };
    }
  }

  const singleMatch = trimmed.match(/(\d+)/);
  if (singleMatch) {
    const age = Number(singleMatch[1]);
    if (Number.isFinite(age)) {
      return { min: age, max: age };
    }
  }

  return null;
}

export function resolveStoryAgeRange(
  story: Pick<WaldorfStory, "id" | "targetAge">
): StoryAgeRange | null {
  const parsed = parseAgeRange(story.targetAge);
  if (parsed) return parsed;
  return getStoryRegistryById(story.id)?.ageRange || null;
}

export function matchesAgeFilter(
  story: Pick<WaldorfStory, "id" | "targetAge">,
  filterId: AgeFilterId
): boolean {
  if (filterId === "all") return true;
  const option = AGE_FILTER_OPTIONS.find((opt) => opt.id === filterId);
  if (!option || option.minAge === null || option.maxAge === null) return true;

  const range = resolveStoryAgeRange(story);
  if (!range) return true;
  return range.min <= option.maxAge && range.max >= option.minAge;
}

export function filterStoriesByAge<T extends Pick<WaldorfStory, "id" | "targetAge">>(
  stories: readonly T[],
  filterId: AgeFilterId
): T[] {
  if (filterId === "all") return [...stories];
  return stories.filter((story) => matchesAgeFilter(story, filterId));
}

export function splitStoryTitle(fullTitle: string): { mainTitle: string; subtitle: string } {
  const trimmed = (fullTitle || "").trim();
  if (!trimmed) return { mainTitle: "", subtitle: "" };

  const separators = [" — ", "——", " – "];
  let bestIdx = -1;
  let bestSep = "";

  for (const sep of separators) {
    const idx = trimmed.indexOf(sep);
    if (idx > 0 && (bestIdx === -1 || idx < bestIdx)) {
      bestIdx = idx;
      bestSep = sep;
    }
  }

  if (bestIdx === -1) {
    return { mainTitle: trimmed, subtitle: "" };
  }

  return {
    mainTitle: trimmed.slice(0, bestIdx).trim(),
    subtitle: trimmed.slice(bestIdx + bestSep.length).trim(),
  };
}

export function getShortStoryTitle(fullTitle: string): string {
  return splitStoryTitle(fullTitle).mainTitle;
}
