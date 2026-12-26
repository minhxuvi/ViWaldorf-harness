import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { getSeedData } from "../lib/seedData";
import {
  BEES_STORY_ID,
  EARTH_STORY_ID,
  GENESIS_STORY_ID,
  GNOMES_STORY_ID,
  LINHNAM_STORY_ID,
  MONEY_STORY_ID,
  SAINTS_STORY_ID,
  VIET3_STORY_ID,
  VIETHUYENSU_STORY_ID,
  WALDORF3_STORY_ID,
} from "../lib/storyRegistry";
import {
  AGE_FILTER_OPTIONS,
  filterStoriesByAge,
  getShortStoryTitle,
  isValidAgeFilterId,
  matchesAgeFilter,
  parseAgeRange,
  resolveStoryAgeRange,
  splitStoryTitle,
} from "../lib/storyAgeFilter";
import { translations } from "../lib/i18n";

test("parseAgeRange parses multilingual range and single-age strings safely", () => {
  assert.deepEqual(parseAgeRange("5–8 tuổi"), { min: 5, max: 8 });
  assert.deepEqual(parseAgeRange("6-10 years"), { min: 6, max: 10 });
  assert.deepEqual(parseAgeRange("8–13岁"), { min: 8, max: 13 });
  assert.deepEqual(parseAgeRange("9 tuổi"), { min: 9, max: 9 });
  assert.equal(parseAgeRange(""), null);
  assert.equal(parseAgeRange(undefined), null);
  assert.equal(parseAgeRange("không rõ độ tuổi"), null);
});

test("isValidAgeFilterId validates exact child-age filter options", () => {
  for (const opt of AGE_FILTER_OPTIONS) {
    assert.equal(isValidAgeFilterId(opt.id), true);
  }
  assert.equal(isValidAgeFilterId("11"), false);
  assert.equal(isValidAgeFilterId("2"), false);
  assert.equal(isValidAgeFilterId("14"), false);
  assert.equal(isValidAgeFilterId(null), false);
  assert.equal(isValidAgeFilterId(7), false);
});

test("filterStoriesByAge filters all 10 stories accurately and preserves ascending age order across vi/en/zh", () => {
  const expectedByAge: Record<string, string[]> = {
    all: [
      VIET3_STORY_ID,
      WALDORF3_STORY_ID,
      GNOMES_STORY_ID,
      BEES_STORY_ID,
      MONEY_STORY_ID,
      EARTH_STORY_ID,
      GENESIS_STORY_ID,
      LINHNAM_STORY_ID,
      SAINTS_STORY_ID,
      VIETHUYENSU_STORY_ID,
    ],
    "3": [VIET3_STORY_ID, WALDORF3_STORY_ID],
    "4": [VIET3_STORY_ID, WALDORF3_STORY_ID],
    "5": [GNOMES_STORY_ID],
    "6": [GNOMES_STORY_ID, BEES_STORY_ID],
    "7": [GNOMES_STORY_ID, BEES_STORY_ID],
    "8": [GNOMES_STORY_ID, BEES_STORY_ID, MONEY_STORY_ID, SAINTS_STORY_ID],
    "9": [BEES_STORY_ID, MONEY_STORY_ID, EARTH_STORY_ID, GENESIS_STORY_ID, LINHNAM_STORY_ID, SAINTS_STORY_ID],
    "10": [BEES_STORY_ID, MONEY_STORY_ID, EARTH_STORY_ID, GENESIS_STORY_ID, LINHNAM_STORY_ID, SAINTS_STORY_ID, VIETHUYENSU_STORY_ID],
    "11-13": [LINHNAM_STORY_ID, SAINTS_STORY_ID, VIETHUYENSU_STORY_ID],
  };

  for (const langCode of ["vi", "en", "zh"] as const) {
    const stories = getSeedData(langCode).stories;
    for (const [filterId, expectedIds] of Object.entries(expectedByAge)) {
      assert.ok(isValidAgeFilterId(filterId));
      const matched = filterStoriesByAge(stories, filterId);
      assert.deepEqual(
        matched.map((s) => s.id),
        expectedIds,
        `${langCode} filter "${filterId}" returned unexpected story IDs`
      );
    }
  }
});

test("resolveStoryAgeRange falls back to StoryRegistryEntry ageRange when targetAge is empty", () => {
  assert.deepEqual(
    resolveStoryAgeRange({ id: GNOMES_STORY_ID, targetAge: "" }),
    { min: 5, max: 8 }
  );
  assert.equal(
    matchesAgeFilter({ id: SAINTS_STORY_ID, targetAge: "" }, "11-13"),
    true
  );
  assert.equal(
    matchesAgeFilter({ id: SAINTS_STORY_ID, targetAge: "" }, "5"),
    false
  );
});

test("Localized seed targetAge uses interface language rather than leaking Vietnamese suffix", () => {
  const enStories = getSeedData("en").stories;
  const zhStories = getSeedData("zh").stories;
  for (const story of enStories) {
    assert.ok(story.targetAge.length > 0);
    assert.ok(!/tuổi/i.test(story.targetAge), `EN story ${story.id} leaked Vietnamese age suffix`);
  }
  for (const story of zhStories) {
    assert.ok(story.targetAge.length > 0);
    assert.ok(!/tuổi/i.test(story.targetAge), `ZH story ${story.id} leaked Vietnamese age suffix`);
  }
});

test("splitStoryTitle and getShortStoryTitle split Vietnamese, English, and Chinese titles cleanly", () => {
  assert.deepEqual(
    splitStoryTitle("Tinh Linh Rễ Cây — Bí Mật Lòng Đất Và Hang Đá Bạc"),
    {
      mainTitle: "Tinh Linh Rễ Cây",
      subtitle: "Bí Mật Lòng Đất Và Hang Đá Bạc",
    }
  );
  assert.deepEqual(
    splitStoryTitle("树根精灵——大地深处与银石洞之秘"),
    {
      mainTitle: "树根精灵",
      subtitle: "大地深处与银石洞之秘",
    }
  );
  assert.equal(
    getShortStoryTitle("The Birth of Earth and Water — Five-Level Epic Storytelling Collection"),
    "The Birth of Earth and Water"
  );
});

test("StoryPickerPopover UI integration, Safari 15 safety, and localized picker copy", () => {
  const pageSource = fs.readFileSync(path.join(process.cwd(), "app/page.tsx"), "utf8");
  const pickerSource = fs.readFileSync(
    path.join(process.cwd(), "components/StoryPickerPopover.tsx"),
    "utf8"
  );
  const filterSource = fs.readFileSync(
    path.join(process.cwd(), "lib/storyAgeFilter.ts"),
    "utf8"
  );

  assert.ok(pageSource.includes("<StoryPickerPopover"), "app/page.tsx must render StoryPickerPopover");
  assert.ok(
    !pageSource.includes("onChange={(event) => handleStorySelect(event.target.value)}"),
    "Legacy native <select> story switcher must be removed"
  );
  assert.ok(pageSource.includes("selectedStory.targetAge"), "app/page.tsx must render targetAge dynamically");

  // Accessibility & Safari 15 compatibility checks
  assert.ok(!pickerSource.includes('aria-haspopup="menu"'), "StoryPickerPopover trigger must not promise role=menu");
  assert.ok(!pickerSource.includes('role="menu"'), "StoryPickerPopover panel must not use role=menu");
  assert.ok(pickerSource.includes("aria-expanded={isOpen}"));
  assert.ok(pickerSource.includes('aria-live="polite"'));
  assert.ok(!/\(\?<[=!]/.test(filterSource), "storyAgeFilter.ts must avoid RegExp lookbehinds for Safari 15");
  assert.ok(!/\bObject\.hasOwn\b/.test(pickerSource), "StoryPickerPopover must avoid Object.hasOwn for Safari 15");

  for (const langCode of ["vi", "en", "zh"] as const) {
    const t = translations[langCode];
    const picker = t.story.picker;
    assert.ok(picker.panelTitle.length > 0);
    assert.ok(picker.ageFilterLabel.length > 0);
    assert.ok(picker.allAgesLabel.length > 0);
    assert.ok(picker.matchingCountTemplate.includes("{shown}"));
    assert.ok(picker.matchingCountTemplate.includes("{total}"));
    assert.ok(picker.matchingAgeHintTemplate.includes("{age}"));
    assert.ok(
      !/\bai\b|trợ lý ai|人工智能/i.test(JSON.stringify(picker)),
      `${langCode} picker copy must not mention AI`
    );
    assert.ok(
      !/9[–-]10/.test(t.tagline) &&
        !/9[–-]10/.test(t.story.utilities.epicSummary) &&
        !/9[–-]10/.test(t.story.contextSection.subtitle) &&
        !/9[–-]10/.test(t.story.contextSection.metaphorTitle),
      `${langCode} shared copy must not hardcode 9–10`
    );
  }
});

test("bundled static corpora for Linh Nam and Viet Huyen Su Ky contain complete 9-chapter 5-level packs", () => {
  for (const slug of ["linh-nam-chich-quai", "viet-huyen-su-ky"]) {
    const corpusRoot = path.join(process.cwd(), "public", "corpora", slug);
    const index = JSON.parse(fs.readFileSync(path.join(corpusRoot, "locales", "vi", "story-index.json"), "utf8"));
    assert.equal(index.total_books, 3, `${slug} expected 3 books`);
    assert.equal(index.total_chapters, 9, `${slug} expected 9 chapters`);
    assert.equal(index.chapters.length, 9, `${slug} expected 9 chapter entries`);
    assert.equal(fs.existsSync(path.join(corpusRoot, "locales", "vi", "level-3-summary-outline", "chapter-summaries.md")), true);
    assert.equal(fs.existsSync(path.join(corpusRoot, "research")), false, `${slug} must not bundle research/`);
    assert.equal(fs.existsSync(path.join(corpusRoot, "ban-dai-thanh")), false, `${slug} must not bundle ban-dai-thanh/`);
    assert.equal(fs.existsSync(path.join(corpusRoot, "sources")), false, `${slug} must not bundle sources/`);
    for (const book of index.books) {
      assert.equal(fs.existsSync(path.join(corpusRoot, "locales", "vi", book.level_0_file)), true);
      assert.equal(fs.existsSync(path.join(corpusRoot, "locales", "vi", book.level_1_file)), true);
      assert.equal(fs.existsSync(path.join(corpusRoot, "locales", "vi", book.level_2_file)), true);
    }
  }
});
