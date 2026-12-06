export type RepoLanguage = "vi" | "en" | "zh";

export type StoryRepoKey = "gnomes" | "bees" | "earth" | "genesis" | "saints";

export const EARTH_STORY_ID = "story-de-dat-de-nuoc";
export const GENESIS_STORY_ID = "story-from-genesis-to-nativity";
export const SAINTS_STORY_ID = "story-thanh-tich-va-hiep-si";
export const BEES_STORY_ID = "story-doi-song-loai-ong";
export const GNOMES_STORY_ID = "story-tinh-linh-re-cay";

export const DEFAULT_ACTIVE_STORY_ID = EARTH_STORY_ID;

export interface StoryAgeRange {
  min: number;
  max: number;
}

export interface StoryRegistryEntry {
  id: string;
  repoKey: StoryRepoKey;
  repoOwner: string;
  repoName: string;
  branch: string;
  seoSlug: string;
  audioSlug: string;
  localDirRel: string;
  localDirFallbackRel: string;
  envLocalDirVar: string;
  unitLabel: Record<RepoLanguage, string>;
  allowProceduralFallback: boolean;
  defaultLanguage: RepoLanguage;
  supportedLanguages: readonly RepoLanguage[];
  ageRange: StoryAgeRange;
  ageOrder: number;
  enabled: boolean;
  fallbackMeta: {
    title: Record<RepoLanguage, string>;
    titleEn: string;
    targetAge: Record<RepoLanguage, string>;
    styleReference: Record<RepoLanguage, string>;
    goal: Record<RepoLanguage, string>;
    culturalSpirit: string;
    storytellingRhythm: string;
    ageMetaphor: string;
  };
}

/**
 * Thứ tự hiển thị trên waldorf.xuvi.vn theo độ tuổi Waldorf tăng dần:
 * 1. Tinh Linh Rễ Cây (5–8 tuổi)
 * 2. Đời Sống Loài Ong (6–10 tuổi)
 * 3. Đẻ Đất Đẻ Nước (9–10 tuổi — giữ làm mặc định khi vào trang chủ)
 * 4. Từ Sáng Thế Đến Giáng Sinh (9–10 tuổi)
 * 5. Thánh Tích & Hiệp Sĩ (8–13 tuổi)
 */
export const STORY_REGISTRY: readonly StoryRegistryEntry[] = [
  {
    id: GNOMES_STORY_ID,
    repoKey: "gnomes",
    repoOwner: "xuvivn",
    repoName: "tinh-linh-re-cay",
    branch: "main",
    seoSlug: "tinh-linh-re-cay",
    audioSlug: "tinh-linh-re-cay",
    localDirRel: "../Stories/tinh-linh-re-cay",
    localDirFallbackRel: "../tinh-linh-re-cay",
    envLocalDirVar: "GNOMES_LOCAL_REPO_DIR",
    unitLabel: { vi: "Quyển", en: "Book", zh: "卷" },
    allowProceduralFallback: false,
    defaultLanguage: "vi",
    supportedLanguages: ["vi"],
    ageRange: { min: 5, max: 8 },
    ageOrder: 1,
    enabled: true,
    fallbackMeta: {
      title: {
        vi: "Tinh Linh Rễ Cây — Bí Mật Lòng Đất Và Hang Đá Bạc",
        en: "Root Spirits — Secrets of Deep Earth and Silver Caves",
        zh: "树根精灵——大地深处与银石洞之秘",
      },
      titleEn: "Root Spirits — Secrets of Deep Earth and Silver Caves",
      targetAge: { vi: "5–8 tuổi", en: "5–8 years", zh: "5–8岁" },
      styleReference: {
        vi: "Cổ tích thiên nhiên Việt Nam theo tinh thần Waldorf",
        en: "Vietnamese nature tales in the Waldorf tradition",
        zh: "华德福精神下的越南自然童话",
      },
      goal: {
        vi: "Đọc hiểu thế giới rễ cây & luyện kể 56 Chương theo 4 cấp độ từ toàn văn đến khung hình gợi nhớ.",
        en: "Explore the underground root-spirit world and practice telling all 56 chapters across 4 levels.",
        zh: "走进地下树根世界，按四阶循序练习讲述全56章故事。",
      },
      culturalSpirit:
        "Thế giới tinh linh rễ cây, suối ngầm, gốc đa già và hang đá vôi Việt Nam giàu nhịp điệu ru êm cho trẻ 5–8 tuổi.",
      storytellingRhythm: "Giọng kể chậm rãi, êm ái, giàu âm vang thiên nhiên và sự ngạc nhiên trong trẻo.",
      ageMetaphor: "Lòng cần mẫn thầm lặng, sự chăm sóc sự sống nhỏ bé và lòng dũng cảm chân thật.",
    },
  },
  {
    id: BEES_STORY_ID,
    repoKey: "bees",
    repoOwner: "xuvivn",
    repoName: "doi-song-loai-ong",
    branch: "main",
    seoSlug: "doi-song-loai-ong",
    audioSlug: "doi-song-loai-ong",
    localDirRel: "../Stories/doi-song-loai-ong",
    localDirFallbackRel: "../doi-song-loai-ong",
    envLocalDirVar: "BEES_LOCAL_REPO_DIR",
    unitLabel: { vi: "Quyển", en: "Book", zh: "卷" },
    allowProceduralFallback: false,
    defaultLanguage: "vi",
    supportedLanguages: ["vi"],
    ageRange: { min: 6, max: 10 },
    ageOrder: 2,
    enabled: true,
    fallbackMeta: {
      title: {
        vi: "Đời Sống Loài Ong — Bốn Mùa Hương Mật Rừng Hoa",
        en: "Life of the Honeybee — Four Seasons of Blossom and Honey",
        zh: "蜜蜂的生命——花林四时蜜香",
      },
      titleEn: "Life of the Honeybee — Four Seasons of Blossom and Honey",
      targetAge: { vi: "6–10 tuổi", en: "6–10 years", zh: "6–10岁" },
      styleReference: {
        vi: "Truyện thiên nhiên & sinh học Waldorf Việt Nam",
        en: "Vietnamese Waldorf nature & bee biology storytelling",
        zh: "越南华德福自然与蜜蜂生态故事",
      },
      goal: {
        vi: "Đọc hiểu đời sống đàn ong qua bốn mùa hoa Việt Nam & luyện kể 52 Chương theo 4 cấp độ.",
        en: "Explore honeybee life through four Vietnamese blossom seasons and practice all 52 chapters.",
        zh: "通过越南四季花期理解蜂群生命，按四阶练习讲述全52章。",
      },
      culturalSpirit:
        "Vòng tuần hoàn bốn mùa hoa nhãn, hoa ban, hoa cà phê và tình gắn bó hài hòa giữa con người, đàn ong và khu rừng.",
      storytellingRhythm: "Giọng kể ấm áp, tươi sáng, giàu chất quan sát thiên nhiên và nhịp điệu mùa vụ.",
      ageMetaphor: "Sự cộng tác hài hòa trong tập thể, lòng biết ơn hoa trái và trách nhiệm với mái nhà chung.",
    },
  },
  {
    id: EARTH_STORY_ID,
    repoKey: "earth",
    repoOwner: "xuvivn",
    repoName: "de-dat-de-nuoc",
    branch: "main",
    seoSlug: "de-dat-de-nuoc",
    audioSlug: "de-dat-de-nuoc",
    localDirRel: "../Stories/de-dat-de-nuoc",
    localDirFallbackRel: "../de-dat-de-nuoc",
    envLocalDirVar: "EARTH_LOCAL_REPO_DIR",
    unitLabel: { vi: "Hồi", en: "Act", zh: "幕" },
    allowProceduralFallback: false,
    defaultLanguage: "vi",
    supportedLanguages: ["vi", "en", "zh"],
    ageRange: { min: 9, max: 10 },
    ageOrder: 3,
    enabled: true,
    fallbackMeta: {
      title: {
        vi: "Đẻ Đất Đẻ Nước — Bộ Sử Thi Luyện Kể Chuyện 5 Cấp Độ",
        en: "The Birth of Earth and Water — Five-Level Epic Storytelling Collection",
        zh: "天地水生——五级史诗故事讲述练习集",
      },
      titleEn: "The Birth of Earth and Water — Five-Level Epic Storytelling Collection",
      targetAge: { vi: "9–10 tuổi", en: "9–10 years", zh: "9–10岁" },
      styleReference: {
        vi: "Sử thi Mường — lời mo",
        en: "Muong epic — mo chant",
        zh: "芒族史诗——莫礼吟诵",
      },
      goal: {
        vi: "Đọc hiểu bối cảnh sử thi Mường & luyện kể trọn vẹn 28 Chương theo 4 cấp độ.",
        en: "Explore the Mường epic background and practice all 28 chapters across 4 levels.",
        zh: "理解芒族史诗背景与精神，并循序练习讲述全28章。",
      },
      culturalSpirit:
        "Sử thi Mường Đẻ đất đẻ nước bám theo lời mo, tiếng Mường, nhịp điệu lễ tang và đời sống cộng đồng.",
      storytellingRhythm: "Giọng kể trang trọng, khoan thai và giàu hình ảnh cho trẻ 9–10 tuổi.",
      ageMetaphor: "Hành trình về nguồn cội đất, nước, nòi giống, mùa vụ và nếp sống cộng đồng Mường.",
    },
  },
  {
    id: GENESIS_STORY_ID,
    repoKey: "genesis",
    repoOwner: "xuvivn",
    repoName: "from-genesis-to-nativity",
    branch: "main",
    seoSlug: "tu-sang-the-den-giang-sinh",
    audioSlug: "from-genesis-to-nativity",
    localDirRel: "../Stories/from-genesis-to-nativity",
    localDirFallbackRel: "../from-genesis-to-nativity",
    envLocalDirVar: "GENESIS_LOCAL_REPO_DIR",
    unitLabel: { vi: "Quyển", en: "Book", zh: "卷" },
    allowProceduralFallback: true,
    defaultLanguage: "vi",
    supportedLanguages: ["vi", "en", "zh"],
    ageRange: { min: 9, max: 10 },
    ageOrder: 4,
    enabled: true,
    fallbackMeta: {
      title: {
        vi: "Từ Sáng Thế Đến Giáng Sinh — Bộ Sử Thi Luyện Kể Chuyện 5 Cấp Độ",
        en: "From Genesis to Nativity — 5-Level Storytelling Practice Corpus",
        zh: "从创世到圣诞——五阶故事讲述练习语料库",
      },
      titleEn: "From Genesis to Nativity — Epic Storytelling Practice",
      targetAge: { vi: "9–10 tuổi", en: "9–10 years", zh: "9–10岁" },
      styleReference: { vi: "Jakob Streit", en: "Jakob Streit", zh: "Jakob Streit" },
      goal: {
        vi: "Đọc hiểu bối cảnh & luyện kể trọn vẹn 180 Chương theo 4 cấp độ từ toàn văn đến 28 tranh thuần hình ảnh.",
        en: "Explore background context and practice telling all 180 chapters across 4 levels—from full text to 28 wordless illustrations.",
        zh: "理解故事背景与精神，并循序练习讲述全180章——从完整全文到28幅纯视觉记忆插画。",
      },
      culturalSpirit:
        "Đại sử thi 5 Quyển (180 Chương · 28 Tranh minh họa) kết nối từ Khởi Nguyên Sáng Thế đến Đêm Giáng Sinh.",
      storytellingRhythm:
        "Giọng kể tự nhiên, ấm áp và giàu hình ảnh trực quan cho trẻ 9–10 tuổi theo tinh thần Jakob Streit.",
      ageMetaphor: "Hành trình tìm ánh sáng nội tâm, lòng kiên trung và tình thương trao đi không vụ lợi.",
    },
  },
  {
    id: SAINTS_STORY_ID,
    repoKey: "saints",
    repoOwner: "xuvivn",
    repoName: "thanh-tich-va-hiep-si",
    branch: "main",
    seoSlug: "thanh-tich-va-hiep-si",
    audioSlug: "thanh-tich-va-hiep-si",
    localDirRel: "../Stories/thanh-tich-va-hiep-si",
    localDirFallbackRel: "../thanh-tich-va-hiep-si",
    envLocalDirVar: "SAINTS_LOCAL_REPO_DIR",
    unitLabel: { vi: "Quyển", en: "Book", zh: "卷" },
    allowProceduralFallback: false,
    defaultLanguage: "vi",
    supportedLanguages: ["vi"],
    ageRange: { min: 8, max: 13 },
    ageOrder: 5,
    enabled: true,
    fallbackMeta: {
      title: {
        vi: "Thánh Tích Và Hiệp Sĩ — Hành Trình Ánh Sáng Thời Trung Cổ",
        en: "Saints and Knights — Medieval Journeys of Inner Light",
        zh: "圣徒与骑士——中世纪的心光旅程",
      },
      titleEn: "Saints and Knights — Medieval Journeys of Inner Light",
      targetAge: { vi: "8–13 tuổi", en: "8–13 years", zh: "8–13岁" },
      styleReference: {
        vi: "Sử liệu & huyền tích trung cổ châu Âu theo tinh thần Waldorf",
        en: "Medieval European historical legends in the Waldorf tradition",
        zh: "华德福精神下的欧洲中世纪圣徒与骑士传说",
      },
      goal: {
        vi: "Đọc hiểu bối cảnh trung cổ châu Âu & luyện kể trọn vẹn 107 Chương qua 5 Quyển về các thánh và hiệp sĩ.",
        en: "Explore medieval historical context and practice telling all 107 chapters across 5 books of saints and knights.",
        zh: "理解中世纪历史背景并按四阶练习讲述全107章圣徒与骑士故事。",
      },
      culturalSpirit:
        "Hành trình ánh sáng nội tâm của các vị thánh, người hành hương và hiệp sĩ trung cổ từ Assisi, Ái Nhĩ Lan đến vùng núi Alsace và sông Rhine.",
      storytellingRhythm: "Giọng kể trầm ấm, trang nghiêm, giàu khí chất sử thi trung cổ và lòng trắc ẩn.",
      ageMetaphor: "Lòng can đảm không bạo lực, đức khiêm nhường và ý chí giữ lời hứa giữa giông bão.",
    },
  },
] as const;

export function getEnabledStoriesRegistry(): StoryRegistryEntry[] {
  return STORY_REGISTRY.filter((entry) => entry.enabled).sort(
    (a, b) => a.ageOrder - b.ageOrder
  );
}

export function getStoryRegistryById(storyId?: string | null): StoryRegistryEntry | undefined {
  if (!storyId) return undefined;
  return STORY_REGISTRY.find((entry) => entry.id === storyId);
}

export function getStoryRegistryByRepoKey(repoKey?: string | null): StoryRegistryEntry | undefined {
  if (!repoKey) return undefined;
  return STORY_REGISTRY.find((entry) => entry.repoKey === repoKey || entry.repoName === repoKey);
}

export function getStoryRegistryBySeoSlug(seoSlug?: string | null): StoryRegistryEntry | undefined {
  if (!seoSlug) return undefined;
  return STORY_REGISTRY.find((entry) => entry.seoSlug === seoSlug);
}

export function getRepoKeyByStoryId(storyId?: string | null): StoryRepoKey {
  return getStoryRegistryById(storyId)?.repoKey || "genesis";
}

export function getStoryRepoUrls(entry: StoryRegistryEntry) {
  return {
    repoUrl: `https://github.com/${entry.repoOwner}/${entry.repoName}`,
    rawBaseUrl: `https://raw.githubusercontent.com/${entry.repoOwner}/${entry.repoName}/${entry.branch}`,
    jsdelivrBaseUrl: `https://cdn.jsdelivr.net/gh/${entry.repoOwner}/${entry.repoName}@${entry.branch}`,
    localApiBaseUrl:
      entry.repoKey === "genesis"
        ? "/api/local-repo"
        : `/api/local-repo?repo=${entry.repoKey}`,
  };
}
