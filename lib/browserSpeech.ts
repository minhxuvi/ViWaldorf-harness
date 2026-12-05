import { RepoLanguage } from "./repoStoryLoader";

export interface SpeechVoiceCandidate {
  name: string;
  lang: string;
  localService?: boolean;
  default?: boolean;
}

export function getSpeechLangTag(lang: RepoLanguage): string {
  if (lang === "en") return "en-US";
  if (lang === "zh") return "zh-CN";
  return "vi-VN";
}

export function splitTextForSpeech(
  text: string,
  lang: RepoLanguage,
  maxChars = lang === "zh" ? 90 : 185
): string[] {
  const normalized = (text || "").replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];

  const paragraphs = normalized
    .split(/\n+/)
    .map((p) => p.replace(/\s+/g, " ").trim())
    .filter(Boolean);

  const sentenceSplitRegex =
    lang === "zh" ? /(?<=[。！？；])/u : /(?<=[.!?…;:])\s+/u;
  const clauseSplitRegex =
    lang === "zh" ? /(?<=[，、：])/u : /(?<=,)\s+/u;

  const chunks: string[] = [];

  for (const para of paragraphs) {
    if (para.length <= maxChars) {
      chunks.push(para);
      continue;
    }

    const sentences = para.split(sentenceSplitRegex).map((s) => s.trim()).filter(Boolean);
    let buffer = "";

    const flushBuffer = () => {
      if (buffer) {
        chunks.push(buffer);
        buffer = "";
      }
    };

    for (const sentence of sentences) {
      if (sentence.length > maxChars) {
        flushBuffer();
        const clauses = sentence.split(clauseSplitRegex).map((c) => c.trim()).filter(Boolean);
        let clauseBuf = "";
        for (const clause of clauses) {
          const joined = clauseBuf ? (lang === "zh" ? `${clauseBuf}${clause}` : `${clauseBuf} ${clause}`) : clause;
          if (joined.length <= maxChars) {
            clauseBuf = joined;
          } else {
            if (clauseBuf) chunks.push(clauseBuf);
            if (clause.length <= maxChars) {
              clauseBuf = clause;
            } else {
              for (let i = 0; i < clause.length; i += maxChars) {
                const slice = clause.slice(i, i + maxChars).trim();
                if (slice) chunks.push(slice);
              }
              clauseBuf = "";
            }
          }
        }
        if (clauseBuf) chunks.push(clauseBuf);
        continue;
      }

      const candidate = buffer
        ? lang === "zh"
          ? `${buffer}${sentence}`
          : `${buffer} ${sentence}`
        : sentence;

      if (candidate.length <= maxChars) {
        buffer = candidate;
      } else {
        flushBuffer();
        buffer = sentence;
      }
    }

    flushBuffer();
  }

  return chunks;
}

export function pickPreferredSpeechVoice<T extends SpeechVoiceCandidate>(
  voices: readonly T[],
  lang: RepoLanguage
): T | null {
  if (!voices || voices.length === 0) return null;

  const prefix = lang === "en" ? "en" : lang === "zh" ? "zh" : "vi";
  const matching = voices.filter((v) =>
    (v.lang || "").toLowerCase().startsWith(prefix)
  );
  if (matching.length === 0) return null;

  const preferredKeywords = ["natural", "enhanced", "premium", "google", "linh", "hoaimy", "namminh", "tingting"];
  for (const kw of preferredKeywords) {
    const found = matching.find((v) => v.name.toLowerCase().includes(kw));
    if (found) return found;
  }

  return matching.find((v) => v.default) || matching[0];
}
