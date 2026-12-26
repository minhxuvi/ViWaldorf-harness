#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

const slug = process.argv[2];
const bundlePublic = process.argv.includes("--bundle-public");
if (!slug) {
  console.error("Usage: node scripts/build-story-seed.mjs <story-repo-slug> [--bundle-public]");
  process.exit(1);
}

const repoDir = path.resolve(process.cwd(), "..", "Stories", slug);
const indexPath = path.join(repoDir, "locales", "vi", "story-index.json");
const summaryPath = path.join(repoDir, "locales", "vi", "level-3-summary-outline", "chapter-summaries.md");

if (!fs.existsSync(indexPath)) {
  console.error(`Missing story-index.json at ${indexPath}`);
  process.exit(1);
}

const indexData = JSON.parse(fs.readFileSync(indexPath, "utf8"));
const summariesMd = fs.existsSync(summaryPath) ? fs.readFileSync(summaryPath, "utf8").replace(/\r\n/g, "\n") : "";

const BOOK_NUMERAL_MAP = {
  I: "quyen-1",
  II: "quyen-2",
  III: "quyen-3",
  IV: "quyen-4",
  V: "quyen-5",
  VI: "quyen-6",
  "1": "quyen-1",
  "2": "quyen-2",
  "3": "quyen-3",
  "4": "quyen-4",
  "5": "quyen-5",
  "6": "quyen-6",
};

function cleanInline(md) {
  return String(md || "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .trim();
}

const summaryMap = {};
let currentBookId = "quyen-1";
let currentKey = "";
for (const rawLine of summariesMd.split("\n")) {
  const trimmed = rawLine.trim();
  const bookMatch = trimmed.match(/^##\s+(?:Quyển|Hồi|Book|Act|Chapter)\s+([IVX1-6]+)(?=[\s:：（(]|$)/);
  if (bookMatch) {
    currentBookId = BOOK_NUMERAL_MAP[bookMatch[1]] || "quyen-1";
    currentKey = "";
    continue;
  }
  const chMatch = trimmed.match(/^###\s+(?:Chương|Chapter)\s+(\d+)\s*[:：]\s*(.+)$/);
  if (chMatch) {
    currentKey = `${currentBookId}-chuong-${String(Number(chMatch[1])).padStart(2, "0")}`;
    summaryMap[currentKey] = [];
    continue;
  }
  if (currentKey && trimmed.startsWith("- ")) {
    const pt = cleanInline(trimmed.slice(2));
    if (pt) summaryMap[currentKey].push(pt);
  }
}

function parseBookSoul(bookFileRel) {
  const fullPath = path.join(repoDir, "locales", "vi", bookFileRel);
  if (!fs.existsSync(fullPath)) return null;
  const md = fs.readFileSync(fullPath, "utf8").replace(/\r\n/g, "\n");
  const lines = md.split("\n");
  let culturalSpirit = "";
  let storytellingRhythm = "";
  let ageMetaphor = "";
  const pronunciations = [];
  let section = "";

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line.startsWith("## ")) {
      const lower = line.toLowerCase();
      if (lower.includes("tinh thần") || lower.includes("linh hồn") || lower.includes("bối cảnh")) section = "spirit";
      else if (lower.includes("nhịp điệu") || lower.includes("giọng kể")) section = "rhythm";
      else if (lower.includes("ẩn dụ") || lower.includes("tâm lý") || lower.includes("độ tuổi")) section = "age";
      else if (lower.includes("phát âm") || lower.includes("tên riêng")) section = "pron";
      else section = "";
      continue;
    }
    if (!line || line.startsWith("#")) continue;
    if (section === "spirit" && !line.startsWith("---") && culturalSpirit.length < 400) {
      culturalSpirit += (culturalSpirit ? " " : "") + cleanInline(line.replace(/^[-*]\s+/, ""));
    } else if (section === "rhythm" && !line.startsWith("---") && storytellingRhythm.length < 400) {
      storytellingRhythm += (storytellingRhythm ? " " : "") + cleanInline(line.replace(/^[-*]\s+/, ""));
    } else if (section === "age" && !line.startsWith("---") && ageMetaphor.length < 400) {
      ageMetaphor += (ageMetaphor ? " " : "") + cleanInline(line.replace(/^[-*]\s+/, ""));
    } else if (section === "pron" && line.startsWith("|")) {
      const cols = line.split("|").map((c) => c.trim()).filter(Boolean);
      if (cols.length >= 3 && !/^-+$/.test(cols[0]) && !cols[0].toLowerCase().includes("thuật ngữ") && !cols[0].toLowerCase().includes("tên")) {
        pronunciations.push({
          term: cleanInline(cols[0]),
          pronunciation: cleanInline(cols[1]),
          meaning: cleanInline(cols[2]),
        });
      }
    }
  }
  return {
    culturalSpirit: culturalSpirit || "",
    storytellingRhythm: storytellingRhythm || "",
    ageMetaphor: ageMetaphor || "",
    pronunciations: pronunciations.slice(0, 12),
  };
}

const bookSouls = {};
for (const bk of indexData.books || []) {
  const parsed = parseBookSoul(bk.level_0_file);
  if (parsed) bookSouls[bk.id] = parsed;
}

const level4Config = (indexData.levels || []).find((l) => l.level === 4) || {};
const seedPayload = {
  slug,
  title: indexData.title,
  targetAge: indexData.target_age,
  styleReference: indexData.style_reference,
  level3File: ((indexData.levels || []).find((l) => l.level === 3) || {}).file || "level-3-summary-outline/chapter-summaries.md",
  level4Gallery: level4Config.gallery_file || "level-4-visual-prompts/illustration-gallery.md",
  level4PromptSpec: level4Config.prompt_spec_file || "level-4-visual-prompts/prompts-scenes.md",
  ancientBooks: ((indexData.levels || [])[0]?.ancient_books || []).map((ab) => ({
    id: ab.id,
    title: ab.title,
    category: ab.category,
    file: ab.file,
  })),
  bookSouls,
  books: (indexData.books || []).map((bk) => ({
    id: bk.id,
    number: bk.number,
    slug: bk.slug,
    title: bk.title,
    subtitle: cleanInline(bk.subtitle),
    isEpilogue: Boolean(bk.is_epilogue),
    illustrationStyle: bk.illustration_style,
    totalChapters: bk.total_chapters,
    level0File: bk.level_0_file,
    level1File: bk.level_1_file,
    level2File: bk.level_2_file,
  })),
  illustrations: (indexData.illustrations || []).map((il) => ({
    id: il.id,
    number: il.number,
    bookId: il.book_id,
    chaptersRef: il.chapters_ref,
    title: il.title,
    image: il.image,
    imageGenerated: Boolean(il.image_generated),
  })),
  chapters: (indexData.chapters || []).map((ch) => ({
    id: ch.id,
    globalNumber: ch.global_number,
    bookId: ch.book_id,
    chapterNumber: ch.chapter_number,
    section: ch.section,
    title: ch.title,
    isEpilogue: Boolean(ch.is_epilogue),
    illustrationId: ch.illustration_id,
    image: ch.image,
    summaryPoints: summaryMap[ch.id] || [],
  })),
};

const outDir = path.resolve(process.cwd(), "lib", "generated");
fs.mkdirSync(outDir, { recursive: true });
const outPath = path.join(outDir, `${slug}.seed.json`);
fs.writeFileSync(outPath, JSON.stringify(seedPayload, null, 2) + "\n", "utf8");
console.log(`Generated ${outPath}: ${seedPayload.books.length} books, ${seedPayload.chapters.length} chapters, ${seedPayload.illustrations.length} illustrations.`);

if (bundlePublic) {
  const publicCorpusDir = path.resolve(process.cwd(), "public", "corpora", slug);
  fs.rmSync(publicCorpusDir, { recursive: true, force: true });
  fs.mkdirSync(publicCorpusDir, { recursive: true });
  const languagesSrc = path.join(repoDir, "languages.json");
  if (fs.existsSync(languagesSrc)) {
    fs.copyFileSync(languagesSrc, path.join(publicCorpusDir, "languages.json"));
  }
  const localesSrc = path.join(repoDir, "locales");
  if (fs.existsSync(localesSrc)) {
    fs.cpSync(localesSrc, path.join(publicCorpusDir, "locales"), { recursive: true });
  }
  console.log(`Bundled public corpus (languages.json + locales/) to ${publicCorpusDir}`);
}
