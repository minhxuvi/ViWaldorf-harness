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

function splitAfterDelimiter(text: string, delimiterRegex: RegExp): string[] {
  const parts: string[] = [];
  let start = 0;
  delimiterRegex.lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = delimiterRegex.exec(text)) !== null) {
    const keepLen = match[1] ? match[1].length : match[0].length;
    const piece = text.slice(start, match.index + keepLen).trim();
    if (piece) parts.push(piece);
    start = match.index + match[0].length;
    if (match[0].length === 0) {
      delimiterRegex.lastIndex += 1;
    }
  }

  const tail = text.slice(start).trim();
  if (tail) parts.push(tail);
  return parts;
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

  const sentenceDelimiterRegex =
    lang === "zh" ? /([。！？；]+)/gu : /([.!?…;:])\s+/gu;
  const clauseDelimiterRegex =
    lang === "zh" ? /([，、：]+)/gu : /(,)\s+/gu;

  const chunks: string[] = [];

  for (const para of paragraphs) {
    if (para.length <= maxChars) {
      chunks.push(para);
      continue;
    }

    const sentences = splitAfterDelimiter(para, sentenceDelimiterRegex);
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
        const clauses = splitAfterDelimiter(sentence, clauseDelimiterRegex);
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
