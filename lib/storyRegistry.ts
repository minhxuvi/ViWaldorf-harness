export type RepoLanguage = "vi" | "en" | "zh";

export type StoryRepoKey = "viet3" | "waldorf3" | "gnomes" | "bees" | "money" | "earth" | "genesis" | "linhnam" | "saints" | "viethuyensu";

export const VIET3_STORY_ID = "story-vong-tay-que-nha";
export const WALDORF3_STORY_ID = "story-ngoi-sao-trong-trai-tao";
export const MONEY_STORY_ID = "story-dong-chay-dong-tien";
export const EARTH_STORY_ID = "story-de-dat-de-nuoc";
export const GENESIS_STORY_ID = "story-from-genesis-to-nativity";
export const LINHNAM_STORY_ID = "story-linh-nam-chich-quai";
export const SAINTS_STORY_ID = "story-thanh-tich-va-hiep-si";
export const VIETHUYENSU_STORY_ID = "story-viet-huyen-su-ky";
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
  staticCorpusBaseUrl?: string;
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
 * 1. Vòng Tay Quê Nhà (3–4 tuổi — Chuyện bản địa đa vùng miền Việt Nam)
 * 2. Ngôi Sao Trong Trái Táo (3–4 tuổi — Truyện truyền thống mầm non Waldorf)
 * 3. Tinh Linh Rễ Cây (5–8 tuổi)
 * 4. Đời Sống Loài Ong (6–10 tuổi)
 * 5. Dòng Chảy Đồng Tiền (8–10 tuổi — Block Tiền tệ bên sông Thu Bồn)
 * 6. Đẻ Đất Đẻ Nước (9–10 tuổi — giữ làm mặc định khi vào trang chủ)
 * 7. Từ Sáng Thế Đến Giáng Sinh (9–10 tuổi)
 * 8. Lĩnh Nam Chích Quái (9–11 tuổi — Tuyển chọn truyền thuyết đất Việt)
 * 9. Thánh Tích & Hiệp Sĩ (8–13 tuổi)
 * 10. Việt Huyền Sử Ký (10–13 tuổi — Ấn bản kể cho thiếu niên 4 dòng cội nguồn)
 */
export const STORY_REGISTRY: readonly StoryRegistryEntry[] = [
  {
    id: VIET3_STORY_ID,
    repoKey: "viet3",
    repoOwner: "xuvivn",
    repoName: "vong-tay-que-nha",
    branch: "main",
    seoSlug: "vong-tay-que-nha",
    audioSlug: "vong-tay-que-nha",
    localDirRel: "../Stories/vong-tay-que-nha",
    localDirFallbackRel: "../vong-tay-que-nha",
    envLocalDirVar: "VIET3_LOCAL_REPO_DIR",
    unitLabel: { vi: "Quyển", en: "Book", zh: "卷" },
    allowProceduralFallback: false,
    defaultLanguage: "vi",
    supportedLanguages: ["vi"],
    ageRange: { min: 3, max: 4 },
    ageOrder: 1,
    enabled: true,
    fallbackMeta: {
      title: {
        vi: "Vòng Tay Quê Nhà — Chuyện Bản Địa Việt Nam Cho Bé Tuổi Lên Ba",
        en: "Warm Embrace of Home — Vietnamese Indigenous Tales for Age Three",
        zh: "故乡的怀抱——献给三岁幼儿的越南本土故事集",
      },
      titleEn: "Warm Embrace of Home — Vietnamese Indigenous Tales for Age Three",
      targetAge: { vi: "3–4 tuổi", en: "3–4 years", zh: "3–4岁" },
      styleReference: {
        vi: "Truyện bản địa & đồng dao đa vùng miền Việt Nam cho trẻ 3–4 tuổi",
        en: "Vietnamese regional folklore & nursery rhymes for ages 3–4",
        zh: "适合3–4岁幼儿的越南各民族民间与童谣故事",
      },
      goal: {
        vi: "Kể lặp 20 câu chuyện dịu lành qua bốn miền Bắc – Trung – Tây Nguyên – Nam theo 4 cấp độ từ toàn văn đến khung hình gợi nhớ.",
        en: "Practice 20 gentle Vietnamese regional stories across 4 levels with rhythmic refrains and simple hand gestures.",
        zh: "按四阶循序练习讲述贯穿越南北中南及西原的20个温暖童谣与自然故事。",
      },
      culturalSpirit:
        "Hơi ấm sân gạch Bắc Bộ, nhà sàn núi rừng phía Bắc, bếp lửa nhà rông Tây Nguyên và bến nước sông Cửu Long chắt lọc dịu lành cho bé 3–4 tuổi.",
      storytellingRhythm:
        "Giọng kể chậm ấm, giàu điệp khúc có vần, âm thanh tự nhiên và cử chỉ bàn tay nhẹ nhàng; khuyến khích kể lặp 5–7 tối mỗi truyện.",
      ageMetaphor:
        "Thế giới quanh bé là một vòng tay thiện lành: mọi sinh linh đều giúp đỡ nhau và luôn có đường trở về mái nhà ấm.",
    },
  },
  {
    id: WALDORF3_STORY_ID,
    repoKey: "waldorf3",
    repoOwner: "xuvivn",
    repoName: "ngoi-sao-trong-trai-tao",
    branch: "main",
    seoSlug: "ngoi-sao-trong-trai-tao",
    audioSlug: "ngoi-sao-trong-trai-tao",
    localDirRel: "../Stories/ngoi-sao-trong-trai-tao",
    localDirFallbackRel: "../ngoi-sao-trong-trai-tao",
    envLocalDirVar: "WALDORF3_LOCAL_REPO_DIR",
    unitLabel: { vi: "Quyển", en: "Book", zh: "卷" },
    allowProceduralFallback: false,
    defaultLanguage: "vi",
    supportedLanguages: ["vi"],
    ageRange: { min: 3, max: 4 },
    ageOrder: 2,
    enabled: true,
    fallbackMeta: {
      title: {
        vi: "Ngôi Sao Trong Trái Táo — Truyện Truyền Thống Waldorf Cho Bé Tuổi Lên Ba",
        en: "The Apple Star — Classic Waldorf Tales for Age Three",
        zh: "苹果里的星星——华德福三岁幼儿经典故事集",
      },
      titleEn: "The Apple Star — Classic Waldorf Tales for Age Three",
      targetAge: { vi: "3–4 tuổi", en: "3–4 years", zh: "3–4岁" },
      styleReference: {
        vi: "Truyện truyền thống mầm non Waldorf (WECAN · Joan Almon)",
        en: "Classic Waldorf early childhood storytelling (WECAN · Joan Almon)",
        zh: "华德福幼教经典故事传承（WECAN · Joan Almon）",
      },
      goal: {
        vi: "Luyện kể 16 câu chuyện chuỗi xích, thiên nhiên bốn mùa và ru ngủ kinh điển của lớp mẫu giáo Waldorf dành cho trẻ 3–4 tuổi.",
        en: "Practice 16 classic Waldorf cumulative, seasonal nature, and bedtime tales crafted for 3–4 year olds.",
        zh: "按四阶练习讲述16个经典华德福循环链式、四季自然与睡前故事。",
      },
      culturalSpirit:
        "Tuyển tập những truyện chuỗi xích kinh điển (Củ Cải Khổng Lồ, Chiếc Găng Tay, Nồi Cháo Ngọt), thiên nhiên bốn mùa (Ngôi Sao Trái Táo, Bầy Con Của Mẹ Đất) và nhịp ru ngủ Waldorf.",
      storytellingRhythm:
        "Nhịp kể an toàn, lặp đi lặp lại có trật tự (3–5 nhịp), giọng đọc sống ấm áp và khuyến khích kể lặp lại nhiều tối liên tiếp.",
      ageMetaphor:
        "Niềm tin vào thế giới thiện lành, trật tự tự nhiên theo bốn mùa và cảm giác bình an khi đi ra khám phá rồi trở về vòng tay ấm.",
    },
  },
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
    ageOrder: 3,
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
    ageOrder: 4,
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
    id: MONEY_STORY_ID,
    repoKey: "money",
    repoOwner: "xuvivn",
    repoName: "dong-chay-dong-tien",
    branch: "main",
    seoSlug: "dong-chay-dong-tien",
    audioSlug: "dong-chay-dong-tien",
    localDirRel: "../Stories/dong-chay-dong-tien",
    localDirFallbackRel: "../dong-chay-dong-tien",
    envLocalDirVar: "MONEY_LOCAL_REPO_DIR",
    unitLabel: { vi: "Quyển", en: "Book", zh: "卷" },
    allowProceduralFallback: false,
    defaultLanguage: "vi",
    supportedLanguages: ["vi"],
    ageRange: { min: 8, max: 10 },
    ageOrder: 5,
    enabled: true,
    fallbackMeta: {
      title: {
        vi: "Dòng Chảy Đồng Tiền — Hành Trình Bên Bến Sông Thu",
        en: "The Flow of Money — A Journey Along the Thu Bon River",
        zh: "货币之流——秋盆河畔的旅程",
      },
      titleEn: "The Flow of Money — A Journey Along the Thu Bon River",
      targetAge: { vi: "8–10 tuổi", en: "8–10 years", zh: "8–10岁" },
      styleReference: {
        vi: "Truyện Bài học chính Block Tiền tệ Waldorf Việt Nam (sông Thu Bồn – Hội An)",
        en: "Vietnamese Waldorf Money Block main-lesson stories (Thu Bon River – Hoi An)",
        zh: "越南华德福货币主课故事集（秋盆河——会安）",
      },
      goal: {
        vi: "Kể và lắng nghe trọn vẹn 15 chương (3 Quyển) cho 3 tuần Bài học chính Block Tiền tệ từ đôi bàn tay lao động đến phiên chợ Thu Bồn.",
        en: "Tell and listen to all 15 chapters across 3 books for the 3-week Money Block main lesson, from handcraft to the Thu Bon community market.",
        zh: "按四阶练习讲述及聆听全3卷15章货币主课故事，从双手劳动走向秋盆河集市。",
      },
      culturalSpirit:
        "Xưởng mộc Kim Bồng, xóm gốm Thanh Hà, bến cảng Faifo và dòng sông Thu Bồn đưa trẻ đi từ lao động, vật đổi vật, hạt muối đại ngàn, đồng xu, chữ Tín đến chánh niệm và sẻ chia.",
      storytellingRhythm:
        "Giọng kể nam trầm ấm, khoan thai như người thợ mộc già trò chuyện cùng học trò; dài 8–10 phút mỗi ngày kèm gợi ý thực hành Bài học chính.",
      ageMetaphor:
        "Của cải bắt nguồn từ đôi bàn tay cần cù, đồng tiền vận hành nhờ chữ Tín và chảy thông như nước sông Thu để nuôi sống cộng đồng.",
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
    ageOrder: 6,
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
    ageOrder: 7,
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
    id: LINHNAM_STORY_ID,
    repoKey: "linhnam",
    repoOwner: "xuvivn",
    repoName: "linh-nam-chich-quai",
    branch: "main",
    seoSlug: "linh-nam-chich-quai",
    audioSlug: "linh-nam-chich-quai",
    staticCorpusBaseUrl: "/corpora/linh-nam-chich-quai",
    localDirRel: "../Stories/linh-nam-chich-quai",
    localDirFallbackRel: "../linh-nam-chich-quai",
    envLocalDirVar: "LINHNAM_LOCAL_REPO_DIR",
    unitLabel: { vi: "Quyển", en: "Book", zh: "卷" },
    allowProceduralFallback: false,
    defaultLanguage: "vi",
    supportedLanguages: ["vi"],
    ageRange: { min: 9, max: 11 },
    ageOrder: 8,
    enabled: true,
    fallbackMeta: {
      title: {
        vi: "Lĩnh Nam Chích Quái — Truyền Thuyết Cội Nguồn Đất Việt",
        en: "Wonders of Linh Nam — Foundational Vietnamese Legends",
        zh: "岭南摭怪——越南源头传说精选集",
      },
      titleEn: "Wonders of Linh Nam — Foundational Vietnamese Legends",
      targetAge: { vi: "9–11 tuổi", en: "9–11 years", zh: "9–11岁" },
      styleReference: {
        vi: "Truyền thuyết cổ Việt Nam chọn lọc cho lớp học Waldorf",
        en: "Classic Vietnamese legends curated for Waldorf storytelling",
        zh: "为华德福课堂精选的越南古老传说",
      },
      goal: {
        vi: "Đọc hiểu bối cảnh truyền thuyết dựng nước & luyện kể trọn vẹn 9 Chương qua 3 Quyển theo 5 cấp độ.",
        en: "Explore early Vietnamese legend context and practice all 9 chapters across 3 books and 5 levels.",
        zh: "理解越南建国传说背景，按五阶练习讲述全3卷9章故事。",
      },
      culturalSpirit:
        "Bọc trăm trứng Âu Cơ, miếng trầu cau, bánh chưng bánh dày, Mai An Tiêm, Chử Đồng Tử, Sơn Tinh, Phù Đổng và Rùa Vàng Cổ Loa chắt lọc trong sáng cho trẻ 9–11 tuổi.",
      storytellingRhythm:
        "Giọng kể trầm ấm, mộc mạc mà hào sảng đúng nhịp truyền thuyết sông Hồng và núi Tản Viên.",
      ageMetaphor:
        "Tình nghĩa đồng bào, lòng biết ơn hạt gạo, sức tự lực và sự tỉnh thức khi gìn giữ điều lành.",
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
    ageOrder: 9,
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
  {
    id: VIETHUYENSU_STORY_ID,
    repoKey: "viethuyensu",
    repoOwner: "xuvivn",
    repoName: "viet-huyen-su-ky",
    branch: "main",
    seoSlug: "viet-huyen-su-ky",
    audioSlug: "viet-huyen-su-ky",
    staticCorpusBaseUrl: "/corpora/viet-huyen-su-ky",
    localDirRel: "../Stories/viet-huyen-su-ky",
    localDirFallbackRel: "../viet-huyen-su-ky",
    envLocalDirVar: "VIETHUYENSU_LOCAL_REPO_DIR",
    unitLabel: { vi: "Quyển", en: "Book", zh: "卷" },
    allowProceduralFallback: false,
    defaultLanguage: "vi",
    supportedLanguages: ["vi"],
    ageRange: { min: 10, max: 13 },
    ageOrder: 10,
    enabled: true,
    fallbackMeta: {
      title: {
        vi: "Việt Huyền Sử Ký — Bốn Dòng Cây Thần Và Hạt Mầm Phương Nam",
        en: "Viet Mythic Chronicle — Four Rivers and the Southern Seed",
        zh: "越玄史记——四脉神树与南方之种",
      },
      titleEn: "Viet Mythic Chronicle — Four Rivers and the Southern Seed",
      targetAge: { vi: "10–13 tuổi", en: "10–13 years", zh: "10–13岁" },
      styleReference: {
        vi: "Huyền sử Việt Nam chọn lọc cho thiếu niên (4 dòng cội nguồn)",
        en: "Curated Vietnamese mythic chronicle across four traditions for youth",
        zh: "面向少年的越南四大源头神话精选",
      },
      goal: {
        vi: "Nối liền 4 dòng truyền thống Mường, Lạc Việt, Champa và Tây Nguyên qua 3 Quyển · 9 Chương · 5 cấp độ.",
        en: "Connect Muong, Lac Viet, Champa, and Central Highlands traditions across 3 books and 9 chapters.",
        zh: "串联芒族、骆越、占婆与西原四大传统，共3卷9章五阶练习。",
      },
      culturalSpirit:
        "Bốn nhánh sông văn hóa — xứ Mường, Phong Châu – Cổ Loa – Mê Linh, Thu Bồn – Champa và đại ngàn Tây Nguyên — cùng chảy về một biển lớn bao dung.",
      storytellingRhythm:
        "Khí chất sử thi trầm ấm, thoáng đạt và mở rộng tầm nhìn địa lý văn hóa cho lứa tuổi 10–13.",
      ageMetaphor:
        "Hiểu sâu nguồn cội đa sắc của quê hương để giữ gìn hạt mầm hiếu nghĩa, tự lực và tỉnh thức.",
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
