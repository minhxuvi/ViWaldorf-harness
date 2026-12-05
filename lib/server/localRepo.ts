import fs from "node:fs";
import path from "node:path";

const ALLOWED_EXTENSIONS: Record<string, string> = {
  ".json": "application/json; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml; charset=utf-8",
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".ogg": "audio/ogg",
  ".opus": "audio/opus",
};

function resolveDefaultStoryRepoDir(primaryRel: string, fallbackRel: string): string {
  const primary = path.resolve(process.cwd(), primaryRel);
  if (fs.existsSync(primary)) {
    return primary;
  }
  const fallback = path.resolve(process.cwd(), fallbackRel);
  if (fs.existsSync(fallback)) {
    return fallback;
  }
  return primary;
}

/**
 * Resolves the root directory of the sibling `from-genesis-to-nativity` repository
 * for pre-push local verification.
 */
export function getLocalGenesisRepoDir(customDir?: string): string {
  if (customDir) {
    return path.resolve(process.cwd(), customDir);
  }
  if (process.env.GENESIS_LOCAL_REPO_DIR) {
    return path.resolve(process.cwd(), process.env.GENESIS_LOCAL_REPO_DIR);
  }
  return resolveDefaultStoryRepoDir(
    "../Stories/from-genesis-to-nativity",
    "../from-genesis-to-nativity"
  );
}

export function getLocalEarthRepoDir(customDir?: string): string {
  if (customDir) {
    return path.resolve(process.cwd(), customDir);
  }
  if (process.env.EARTH_LOCAL_REPO_DIR) {
    return path.resolve(process.cwd(), process.env.EARTH_LOCAL_REPO_DIR);
  }
  return resolveDefaultStoryRepoDir("../Stories/de-dat-de-nuoc", "../de-dat-de-nuoc");
}

/**
 * Validates and resolves a safe file path inside the local story repository.
 * Blocks path traversal, hidden files, and private directories.
 */
export function resolveSafeLocalRepoFile(
  segments: readonly string[],
  customRootDir?: string
): { filePath: string; contentType: string } | null {
  if (!Array.isArray(segments) || segments.length === 0) {
    return null;
  }

  for (const seg of segments) {
    if (
      !seg ||
      seg === "." ||
      seg === ".." ||
      seg.startsWith(".") ||
      seg === "private" ||
      seg.includes("/") ||
      seg.includes("\\") ||
      seg.includes("\0")
    ) {
      return null;
    }
  }

  const relPath = segments.join("/");
  const isAllowedPrefix =
    relPath === "languages.json" ||
    relPath === "README.md" ||
    relPath.startsWith("locales/") ||
    relPath.startsWith("assets/images/") ||
    relPath.startsWith("assets/audio/");

  if (!isAllowedPrefix) {
    return null;
  }

  const ext = path.extname(relPath).toLowerCase();
  const contentType = ALLOWED_EXTENSIONS[ext];
  if (!contentType) {
    return null;
  }

  const rootDir = getLocalGenesisRepoDir(customRootDir);
  const resolved = path.resolve(rootDir, ...segments);
  const rootPrefix = rootDir.endsWith(path.sep) ? rootDir : `${rootDir}${path.sep}`;

  if (!resolved.startsWith(rootPrefix)) {
    return null;
  }

  try {
    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
      return null;
    }
  } catch {
    return null;
  }

  return { filePath: resolved, contentType };
}
