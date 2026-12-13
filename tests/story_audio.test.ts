import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { translations } from "../lib/i18n";
import { EARTH_STORY_ID, GENESIS_STORY_ID } from "../lib/repoStoryLoader";
import { resolveSafeLocalRepoFile } from "../lib/server/localRepo";
import {
  getSpeechLangTag,
  pickPreferredSpeechVoice,
  splitTextForSpeech,
} from "../lib/browserSpeech";
import {
  DEFAULT_PRODUCTION_AUDIO_BASE_URL,
  DEFAULT_PRODUCTION_AUDIO_PUBLISH_API_URL,
  DEFAULT_PRODUCTION_HUMAN_AUDIO_BASE_URL,
  getAudioManifestCandidates,
  getAudioPublishApiBaseUrl,
  getAudioSourcePriority,
  getHumanAudioBaseUrl,
  getNextPlaybackMode,
  getStoryAudioSlug,
  isStoryAudioPlaybackMode,
  resolveAudioEndAction,
  resolveEffectivePlaybackMode,
  resolveInitialPlaybackMode,
  resolveNextChapterTarget,
  resolvePreferredAudioSelection,
  resolveSceneAudioTrack,
  resolveSceneAudioTracks,
  sortAudioTracksByPriority,
} from "../lib/storyAudio";
import {
  getAudioPublisherEmails,
  getDefaultVoiceLabel,
  isAudioPublishConfigured,
  isAudioPublisherEmail,
  isValidPublishSceneId,
  normalizeAudioMimeType,
  signAudioPublishToken,
  verifyAudioPublishToken,
} from "../lib/server/audioPublishToken";

test("browserSpeech splits Vietnamese, English, and Chinese passages cleanly within chunk bounds", () => {
  assert.equal(getSpeechLangTag("vi"), "vi-VN");
  assert.equal(getSpeechLangTag("en"), "en-US");
  assert.equal(getSpeechLangTag("zh"), "zh-CN");

  const viText =
    "Ngày xưa đất còn lẫn với nước. Trời còn thấp lắm, người đi phải cúi đầu. Rồi cây chu đồng mọc lên giữa rừng sâu, cành vươn tới tận mây xanh, lá tỏa bóng mát xuống khắp bản Mường.";
  const viChunks = splitTextForSpeech(viText, "vi", 80);
  assert.ok(viChunks.length >= 2);
  for (const chunk of viChunks) {
    assert.ok(chunk.length <= 80, `Expected vi chunk <= 80, got ${chunk.length}`);
  }

  const zhText =
    "很久很久以前，天地还没有分开。大水漫过群山，风声在黑暗里低低吹过。后来光明渐渐升起，万物开始苏醒。";
  const zhChunks = splitTextForSpeech(zhText, "zh", 30);
  assert.ok(zhChunks.length >= 2);
  for (const chunk of zhChunks) {
    assert.ok(chunk.length <= 30, `Expected zh chunk <= 30, got ${chunk.length}`);
  }

  const pickedVi = pickPreferredSpeechVoice(
    [
      { name: "Default English", lang: "en-US", default: true },
      { name: "Linh", lang: "vi-VN", default: false },
      { name: "Microsoft HoaiMy Natural", lang: "vi-VN", default: false },
    ],
    "vi"
  );
  assert.equal(pickedVi?.name, "Microsoft HoaiMy Natural");

  const boundaryVi =
    "Lúc 10:30 sáng, có 1,000 người tụ họp dưới gốc cây đa cổ thụ; rồi họ cùng nhau hát vang bài ca mở đất, tiếng vọng qua núi cao.";
  const boundaryViChunks = splitTextForSpeech(boundaryVi, "vi", 75);
  assert.ok(boundaryViChunks.length >= 2);
  assert.ok(
    boundaryViChunks.some((chunk) => chunk.includes("10:30")),
    "Must not split time token 10:30 mid-token"
  );
  assert.ok(
    boundaryViChunks.some((chunk) => chunk.includes("1,000")),
    "Must not split numeric token 1,000 mid-token"
  );
  assert.ok(
    boundaryViChunks[0].endsWith(";") || boundaryViChunks[0].endsWith(","),
    `Expected punctuation preserved at boundary, got: ${boundaryViChunks[0]}`
  );

  const boundaryZh = "这是什么声音？！山谷里回荡着风声，然后一切又慢慢安静下来。";
  const boundaryZhChunks = splitTextForSpeech(boundaryZh, "zh", 16);
  assert.ok(boundaryZhChunks.length >= 2);
  assert.equal(boundaryZhChunks[0], "这是什么声音？！");
});

test("storyAudio resolves manifest candidates and tracks safely for both epics", () => {
  assert.equal(getStoryAudioSlug(EARTH_STORY_ID), "de-dat-de-nuoc");
  assert.equal(getStoryAudioSlug(GENESIS_STORY_ID), "from-genesis-to-nativity");
  assert.equal(getStoryAudioSlug("story-thanh-tich-va-hiep-si"), "thanh-tich-va-hiep-si");
  assert.equal(getStoryAudioSlug("story-doi-song-loai-ong"), "doi-song-loai-ong");
  assert.equal(getStoryAudioSlug("story-tinh-linh-re-cay"), "tinh-linh-re-cay");
  assert.equal(getStoryAudioSlug("story-vong-tay-que-nha"), "vong-tay-que-nha");
  assert.equal(getStoryAudioSlug("story-ngoi-sao-trong-trai-tao"), "ngoi-sao-trong-trai-tao");
  assert.equal(getStoryAudioSlug("story-dong-chay-dong-tien"), "dong-chay-dong-tien");

  const saintsLocal = getAudioManifestCandidates("story-thanh-tich-va-hiep-si", "vi", {
    isLocalhost: true,
    envBaseUrl: "",
  });
  assert.equal(
    saintsLocal[0].manifestUrl,
    "/api/local-repo/assets/audio/vi/audio-manifest.json?repo=saints"
  );
  assert.equal(
    saintsLocal[1].manifestUrl,
    `${DEFAULT_PRODUCTION_AUDIO_BASE_URL}/thanh-tich-va-hiep-si/vi/audio-manifest.json`
  );

  const localCandidates = getAudioManifestCandidates(EARTH_STORY_ID, "vi", {
    isLocalhost: true,
    envBaseUrl: "",
  });
  assert.equal(localCandidates.length, 2);
  assert.equal(
    localCandidates[0].manifestUrl,
    "/api/local-repo/assets/audio/vi/audio-manifest.json?repo=earth"
  );
  assert.equal(
    localCandidates[0].resolveTrackUrl("assets/audio/vi/chuong-01.mp3"),
    "/api/local-repo/assets/audio/vi/chuong-01.mp3?repo=earth"
  );
  assert.equal(
    localCandidates[1].manifestUrl,
    `${DEFAULT_PRODUCTION_AUDIO_BASE_URL}/de-dat-de-nuoc/vi/audio-manifest.json`
  );

  const prodCandidates = getAudioManifestCandidates(GENESIS_STORY_ID, "en", {
    isLocalhost: false,
    envBaseUrl: "https://cdn.example.com/audio/",
  });
  assert.equal(prodCandidates.length, 1);
  assert.equal(
    prodCandidates[0].manifestUrl,
    "https://cdn.example.com/audio/from-genesis-to-nativity/en/audio-manifest.json"
  );
  assert.equal(
    prodCandidates[0].resolveTrackUrl("chuong-01.mp3"),
    "https://cdn.example.com/audio/from-genesis-to-nativity/en/chuong-01.mp3"
  );

  const resolved = resolveSceneAudioTrack(
    {
      manifest: {
        version: 1,
        tracks: {
          "quyen-1-chuong-01": {
            path: "quyen-1-chuong-01.mp3",
            duration_seconds: 184,
            source_type: "cloned_voice",
            voice_label: "Giọng kể mẫu",
          },
        },
      },
      resolveTrackUrl: prodCandidates[0].resolveTrackUrl,
    },
    "quyen-1-chuong-01"
  );

  assert.deepEqual(resolved, {
    url: "https://cdn.example.com/audio/from-genesis-to-nativity/en/quyen-1-chuong-01.mp3",
    mimeType: "audio/mpeg",
    durationSeconds: 184,
    sourceType: "cloned_voice",
    voiceLabel: "Giọng kể mẫu",
  });
  assert.equal(resolveSceneAudioTrack(null, "quyen-1-chuong-01"), null);
});

test("resolveSafeLocalRepoFile permits assets/audio media and rejects traversal", () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "viwaldorf-audio-repo-"));
  try {
    const audioDir = path.join(tempRoot, "assets", "audio", "vi");
    fs.mkdirSync(audioDir, { recursive: true });
    fs.writeFileSync(path.join(audioDir, "chuong-01.mp3"), "MP3");
    fs.writeFileSync(path.join(audioDir, "audio-manifest.json"), "{}");

    const mp3Resolved = resolveSafeLocalRepoFile(
      ["assets", "audio", "vi", "chuong-01.mp3"],
      tempRoot
    );
    assert.equal(mp3Resolved?.contentType, "audio/mpeg");

    const jsonResolved = resolveSafeLocalRepoFile(
      ["assets", "audio", "vi", "audio-manifest.json"],
      tempRoot
    );
    assert.equal(jsonResolved?.contentType, "application/json; charset=utf-8");

    assert.equal(
      resolveSafeLocalRepoFile(["assets", "audio", "..", ".env"], tempRoot),
      null
    );
    assert.equal(
      resolveSafeLocalRepoFile(["private", "sample.mp3"], tempRoot),
      null
    );
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test("StoryAudioPlayer wiring keeps Zero-AI copy and DAO compliance across vi/en/zh", () => {
  const playerSrc = fs.readFileSync(
    path.join(process.cwd(), "components/StoryAudioPlayer.tsx"),
    "utf8"
  );
  assert.ok(playerSrc.includes("stopBubble"), "Player must isolate clicks/touches from tap-to-scroll");
  assert.ok(playerSrc.includes("isRecorderActive"), "Player must pause automatically while recording");

  for (const langCode of ["vi", "en", "zh"] as const) {
    const audioCopy = translations[langCode].story.audio;
    assert.ok(audioCopy.listenBtn.length > 0);
    assert.ok(audioCopy.sourceHuman.length > 0);
    assert.ok(audioCopy.sourceCloned.length > 0);
    assert.ok(audioCopy.sourceTts.length > 0);
    assert.ok(audioCopy.sourceBrowser.length > 0);
    assert.ok(
      !/\bai\b|trợ lý ai|人工智能/i.test(JSON.stringify(audioCopy)),
      `${langCode} audio copy must stay free of AI wording`
    );
  }
});

test("client source files avoid RegExp lookbehind assertions for Safari 15 / iOS 15 compatibility", () => {
  const roots = ["app", "components", "lib"];
  const lookbehindPattern = /\(\?<[=!]/;

  const collectSourceFiles = (dir: string): string[] => {
    const out: string[] = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        out.push(...collectSourceFiles(fullPath));
      } else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) {
        out.push(fullPath);
      }
    }
    return out;
  };

  for (const root of roots) {
    const absRoot = path.join(process.cwd(), root);
    for (const filePath of collectSourceFiles(absRoot)) {
      const src = fs.readFileSync(filePath, "utf8");
      assert.equal(
        lookbehindPattern.test(src),
        false,
        `Found Safari 15 incompatible lookbehind RegExp in ${path.relative(process.cwd(), filePath)}`
      );
    }
  }
});

test("Human audio URL derivation and human-first multi-track resolution work for chapters and ancient texts", () => {
  assert.equal(getHumanAudioBaseUrl({ envHumanBaseUrl: "", envBaseUrl: "" }), DEFAULT_PRODUCTION_HUMAN_AUDIO_BASE_URL);
  assert.equal(
    getHumanAudioBaseUrl({ envHumanBaseUrl: "", envBaseUrl: "http://localhost:8000/media/waldorf/" }),
    "http://localhost:8000/media/waldorf-human"
  );
  assert.equal(
    getHumanAudioBaseUrl({ envHumanBaseUrl: "https://cdn.example.com/human/", envBaseUrl: "https://xuvi.vn/media/waldorf" }),
    "https://cdn.example.com/human"
  );

  assert.equal(getAudioPublishApiBaseUrl({ envPublishApiUrl: "", envBaseUrl: "" }), DEFAULT_PRODUCTION_AUDIO_PUBLISH_API_URL);
  assert.equal(
    getAudioPublishApiBaseUrl({ envPublishApiUrl: "", envBaseUrl: "http://localhost:8000/media/waldorf" }),
    "http://localhost:8000/api/waldorf-audio"
  );

  const staticLoaded = {
    manifest: {
      version: 1,
      tracks: {
        "hoi-1-chuong-01": {
          path: "hoi-1-chuong-01.mp3",
          mime_type: "audio/mpeg",
          duration_seconds: 120,
          source_type: "tts" as const,
          voice_label: "Chirp 3 HD",
        },
      },
    },
    resolveTrackUrl: (rel: string) => `https://xuvi.vn/media/waldorf/de-dat-de-nuoc/vi/${rel}`,
  };

  const humanLoaded = {
    manifest: {
      version: 1,
      tracks: {
        "hoi-1-chuong-01": {
          path: "hoi-1-chuong-01-1700000000.m4a",
          mime_type: "audio/mp4",
          duration_seconds: 145,
          source_type: "human" as const,
          voice_label: "Giọng Minh",
          published_at: "2026-12-06T07:00:00Z",
        },
        "ancient:sang-the-ky-01": {
          path: "ancient__sang-the-ky-01-1700000001.m4a",
          mime_type: "audio/mp4",
          duration_seconds: 210,
          source_type: "human" as const,
          voice_label: "Giọng Minh",
          published_at: "2026-12-06T07:05:00Z",
        },
      },
    },
    resolveTrackUrl: (rel: string) => `https://xuvi.vn/media/waldorf-human/de-dat-de-nuoc/vi/${rel}`,
  };

  const chapterTracks = resolveSceneAudioTracks(staticLoaded, humanLoaded, "hoi-1-chuong-01");
  assert.equal(chapterTracks.length, 2);
  assert.equal(chapterTracks[0].sourceType, "human");
  assert.equal(chapterTracks[0].isPublishedHuman, true);
  assert.equal(chapterTracks[0].voiceLabel, "Giọng Minh");
  assert.equal(chapterTracks[1].sourceType, "tts");
  assert.equal(chapterTracks[1].isPublishedHuman, false);

  const ancientTracks = resolveSceneAudioTracks(staticLoaded, humanLoaded, "ancient:sang-the-ky-01");
  assert.equal(ancientTracks.length, 1);
  assert.equal(ancientTracks[0].sourceType, "human");
  assert.equal(ancientTracks[0].isPublishedHuman, true);
});

test("audioPublishToken validates allowlist, sceneId, MIME normalization, and HMAC-SHA256 tokens", () => {
  const prevEmails = process.env.AUDIO_PUBLISHER_EMAILS;
  const prevSecret = process.env.WALDORF_AUDIO_PUBLISH_SECRET;
  const prevLabel = process.env.WALDORF_AUDIO_DEFAULT_VOICE_LABEL;

  try {
    process.env.AUDIO_PUBLISHER_EMAILS = "minh@example.com,  CoLan@Example.com ";
    process.env.WALDORF_AUDIO_PUBLISH_SECRET = "0123456789abcdef0123456789abcdef";
    process.env.WALDORF_AUDIO_DEFAULT_VOICE_LABEL = "Giọng Minh";

    assert.deepEqual(getAudioPublisherEmails(), ["minh@example.com", "colan@example.com"]);
    assert.equal(isAudioPublisherEmail("MINH@example.com"), true);
    assert.equal(isAudioPublisherEmail("guest@example.com"), false);
    assert.equal(isAudioPublisherEmail(""), false);
    assert.equal(isAudioPublishConfigured(), true);
    assert.equal(getDefaultVoiceLabel("Fallback Name"), "Giọng Minh");

    assert.equal(isValidPublishSceneId("hoi-1-chuong-01"), true);
    assert.equal(isValidPublishSceneId("ancient:sang-the-ky-01"), true);
    assert.equal(isValidPublishSceneId("../evil"), false);
    assert.equal(isValidPublishSceneId("UPPER"), false);

    assert.equal(normalizeAudioMimeType("audio/mp4;codecs=mp4a.40.2"), "audio/mp4");
    assert.equal(normalizeAudioMimeType("audio/x-m4a"), "audio/mp4");
    assert.equal(normalizeAudioMimeType("audio/webm;codecs=opus"), "audio/webm");

    const nowSec = 1_800_000_000;
    const { token } = signAudioPublishToken(
      {
        action: "publish",
        repo: "de-dat-de-nuoc",
        lang: "vi",
        sceneId: "hoi-1-chuong-01",
        voiceLabel: "Giọng Minh",
        durationSeconds: 120,
        publisherEmail: "minh@example.com",
      },
      { ttlSeconds: 300, nowSeconds: nowSec }
    );

    const verified = verifyAudioPublishToken(token, "publish", { nowSeconds: nowSec + 60 });
    assert.ok(verified);
    assert.equal(verified.repo, "de-dat-de-nuoc");
    assert.equal(verified.sceneId, "hoi-1-chuong-01");
    assert.equal(verified.voiceLabel, "Giọng Minh");

    // Reject wrong action, tampered payload, expired token, or wrong secret
    assert.equal(verifyAudioPublishToken(token, "unpublish", { nowSeconds: nowSec + 60 }), null);
    assert.equal(verifyAudioPublishToken(token, "publish", { nowSeconds: nowSec + 301 }), null);
    assert.equal(
      verifyAudioPublishToken(token, "publish", {
        nowSeconds: nowSec + 60,
        secretOverride: "wrong-secret-0123456789abcdef",
      }),
      null
    );
    const tampered = token.slice(0, -1) + (token.endsWith("a") ? "b" : "a");
    assert.equal(verifyAudioPublishToken(tampered, "publish", { nowSeconds: nowSec + 60 }), null);
  } finally {
    if (prevEmails === undefined) delete process.env.AUDIO_PUBLISHER_EMAILS;
    else process.env.AUDIO_PUBLISHER_EMAILS = prevEmails;

    if (prevSecret === undefined) delete process.env.WALDORF_AUDIO_PUBLISH_SECRET;
    else process.env.WALDORF_AUDIO_PUBLISH_SECRET = prevSecret;

    if (prevLabel === undefined) delete process.env.WALDORF_AUDIO_DEFAULT_VOICE_LABEL;
    else process.env.WALDORF_AUDIO_DEFAULT_VOICE_LABEL = prevLabel;
  }
});

test("Recorder & StoryAudioPlayer publishing copy keeps Zero-AI purity across vi/en/zh", () => {
  const playerSrc = fs.readFileSync(
    path.join(process.cwd(), "components/StoryAudioPlayer.tsx"),
    "utf8"
  );
  assert.ok(playerSrc.includes("canUnpublishHuman"));
  assert.ok(playerSrc.includes("canBrowserPlayTrack"));

  for (const langCode of ["vi", "en", "zh"] as const) {
    const recorderCopy = translations[langCode].story.recorder;
    const audioCopy = translations[langCode].story.audio;
    assert.ok(recorderCopy.publishBtn.length > 0);
    assert.ok(recorderCopy.publishConsentNotice.length > 0);
    assert.ok(audioCopy.sourceSwitchHuman.length > 0);
    assert.ok(audioCopy.sourceSwitchPrepared.length > 0);
    assert.ok(audioCopy.unpublishBtn.length > 0);
    assert.ok(
      !/\bai\b|trợ lý ai|人工智能|assistant/i.test(
        JSON.stringify({ recorderCopy, audioCopy })
      ),
      `${langCode} publishing copy must stay free of AI wording`
    );
  }
});

test("resolveNextChapterTarget continues seamlessly within and across books until story end", () => {
  const allScenes = [
    { id: "hoi-1-chuong-01", bookId: "hoi-1" },
    { id: "hoi-1-chuong-02", bookId: "hoi-1" },
    { id: "hoi-2-chuong-03", bookId: "hoi-2" },
    { id: "hoi-2-chuong-04", bookId: "hoi-2" },
  ];

  // Within "all" filter
  assert.deepEqual(
    resolveNextChapterTarget({
      allScenes,
      visibleScenes: allScenes,
      currentScene: allScenes[0],
      selectedBookId: "all",
    }),
    {
      scene: allScenes[1],
      bookId: "all",
      sceneIndexInBook: 1,
    }
  );

  // Within book filter (still inside hoi-1)
  const hoi1Scenes = allScenes.filter((s) => s.bookId === "hoi-1");
  assert.deepEqual(
    resolveNextChapterTarget({
      allScenes,
      visibleScenes: hoi1Scenes,
      currentScene: hoi1Scenes[0],
      selectedBookId: "hoi-1",
    }),
    {
      scene: allScenes[1],
      bookId: "hoi-1",
      sceneIndexInBook: 1,
    }
  );

  // Crossing book boundary from last chapter of hoi-1 into first chapter of hoi-2
  assert.deepEqual(
    resolveNextChapterTarget({
      allScenes,
      visibleScenes: hoi1Scenes,
      currentScene: hoi1Scenes[1],
      selectedBookId: "hoi-1",
    }),
    {
      scene: allScenes[2],
      bookId: "hoi-2",
      sceneIndexInBook: 0,
    }
  );

  // End of entire story returns null
  const hoi2Scenes = allScenes.filter((s) => s.bookId === "hoi-2");
  assert.equal(
    resolveNextChapterTarget({
      allScenes,
      visibleScenes: hoi2Scenes,
      currentScene: hoi2Scenes[1],
      selectedBookId: "hoi-2",
    }),
    null
  );
  assert.equal(
    resolveNextChapterTarget({
      allScenes,
      visibleScenes: allScenes,
      currentScene: null,
      selectedBookId: "all",
    }),
    null
  );
});

test("StoryAudioPlayer keeps a persistent audio element and continuous chapter auto-play wiring", () => {
  const playerSrc = fs.readFileSync(
    path.join(process.cwd(), "components/StoryAudioPlayer.tsx"),
    "utf8"
  );
  const pageSrc = fs.readFileSync(
    path.join(process.cwd(), "app/page.tsx"),
    "utf8"
  );

  assert.equal(
    playerSrc.includes("key={activeTrack.url}"),
    false,
    "Must not remount <audio> with key={activeTrack.url}, which breaks mobile/background auto-continue"
  );
  assert.ok(playerSrc.includes("nextTracks"), "Player must accept nextTracks for synchronous handoff");
  assert.ok(playerSrc.includes("onCanPlay"), "Player must retry playback on canplay when needed");
  assert.ok(playerSrc.includes("skipSavedPositionForUrlRef"), "Auto-continued chapters must start at 0:00");
  assert.ok(playerSrc.includes("activeUtteranceRef"), "Browser speech must retain utterance ref against GC");
  assert.ok(playerSrc.includes('"nexttrack"'), "MediaSession must register nexttrack handler");
  assert.ok(playerSrc.includes("loop={isLoopOne}"), "Persistent <audio> must sync native loop attribute for single-chapter repeat");
  assert.ok(playerSrc.includes("resolveAudioEndAction"), "Player must route end-of-chapter behavior through resolveAudioEndAction");
  assert.ok(playerSrc.includes("Settings"), "Player must render gear settings trigger icon");
  assert.ok(
    playerSrc.includes("aria-expanded={isSettingsOpen}") &&
      playerSrc.includes("aria-controls={settingsPanelId}"),
    "Gear settings trigger must expose accessible disclosure attributes"
  );
  assert.ok(
    playerSrc.includes("getNextPlaybackMode"),
    "Main bar must include 1-tap playback mode cycle icon button"
  );
  assert.ok(
    playerSrc.includes("Repeat") && playerSrc.includes("Repeat1"),
    "Main bar quick-toggle must render recognizable Repeat/Repeat1 icons beside Gear Settings"
  );
  assert.ok(
    !playerSrc.includes("grid grid-cols-1 gap-1"),
    "Playback mode options should stay on the main bar rather than duplicated inside the Gear popover"
  );
  assert.ok(
    playerSrc.includes("resolvePreferredAudioSelection"),
    "Player must use automatic human -> TTS -> browser priority selection"
  );
  assert.ok(
    playerSrc.includes('role="group"') && playerSrc.includes("aria-pressed="),
    "Settings popover controls must use accessible button group semantics with aria-pressed"
  );
  assert.ok(pageSrc.includes("nextTracks={nextSceneAudioTracks}"));
  assert.ok(pageSrc.includes("onAutoNext={handleAutoNextScene}"));
});

test("StoryAudio priority sorting, preferred source resolution, and mode cycling work deterministically", () => {
  assert.ok(getAudioSourcePriority("human") < getAudioSourcePriority("cloned_voice"));
  assert.ok(getAudioSourcePriority("cloned_voice") < getAudioSourcePriority("tts"));
  assert.ok(getAudioSourcePriority("tts") < getAudioSourcePriority("browser_tts"));

  const ttsTrack = {
    url: "https://xuvi.vn/media/waldorf/de-dat-de-nuoc/vi/hoi-1-chuong-01.mp3",
    mimeType: "audio/mpeg",
    durationSeconds: 120,
    sourceType: "tts" as const,
    voiceLabel: "Chirp 3 HD",
    isPublishedHuman: false,
  };
  const clonedTrack = {
    url: "https://xuvi.vn/media/waldorf/de-dat-de-nuoc/vi/hoi-1-chuong-01-cloned.mp3",
    mimeType: "audio/mpeg",
    durationSeconds: 125,
    sourceType: "cloned_voice" as const,
    voiceLabel: "Giọng mẫu",
    isPublishedHuman: false,
  };
  const humanTrack = {
    url: "https://xuvi.vn/media/waldorf-human/de-dat-de-nuoc/vi/hoi-1-chuong-01.m4a",
    mimeType: "audio/mp4",
    durationSeconds: 145,
    sourceType: "human" as const,
    voiceLabel: "Giọng Minh",
    isPublishedHuman: true,
  };

  const sorted = sortAudioTracksByPriority([ttsTrack, clonedTrack, humanTrack]);
  assert.deepEqual(
    sorted.map((t) => t.sourceType),
    ["human", "cloned_voice", "tts"]
  );

  // Default "auto" follows Human -> TTS -> Browser strictly
  assert.deepEqual(resolvePreferredAudioSelection([ttsTrack, humanTrack], "auto"), {
    mode: "file",
    track: humanTrack,
    trackIndex: 0,
  });
  assert.deepEqual(resolvePreferredAudioSelection([ttsTrack], "auto"), {
    mode: "file",
    track: ttsTrack,
    trackIndex: 0,
  });
  assert.deepEqual(resolvePreferredAudioSelection([], "auto"), {
    mode: "browser",
    track: null,
    trackIndex: -1,
  });

  // Explicit "tts" picks TTS when available, and gracefully falls back if absent
  assert.deepEqual(resolvePreferredAudioSelection([humanTrack, ttsTrack], "tts"), {
    mode: "file",
    track: ttsTrack,
    trackIndex: 1,
  });
  assert.deepEqual(resolvePreferredAudioSelection([humanTrack], "tts"), {
    mode: "file",
    track: humanTrack,
    trackIndex: 0,
  });

  // Explicit "browser_tts" always stays in browser speech mode
  assert.deepEqual(resolvePreferredAudioSelection([humanTrack, ttsTrack], "browser_tts"), {
    mode: "browser",
    track: null,
    trackIndex: -1,
  });

  // 1-tap playback mode cycling
  assert.equal(getNextPlaybackMode("auto-next", true), "loop-one");
  assert.equal(getNextPlaybackMode("loop-one", true), "once");
  assert.equal(getNextPlaybackMode("once", true), "auto-next");
  assert.equal(getNextPlaybackMode("once", false), "loop-one");
  assert.equal(getNextPlaybackMode("loop-one", false), "once");
});

test("StoryAudio playback mode helpers resolve single-chapter loop, auto-next, once, and legacy migration cleanly", () => {
  assert.equal(isStoryAudioPlaybackMode("auto-next"), true);
  assert.equal(isStoryAudioPlaybackMode("loop-one"), true);
  assert.equal(isStoryAudioPlaybackMode("once"), true);
  assert.equal(isStoryAudioPlaybackMode("invalid"), false);
  assert.equal(isStoryAudioPlaybackMode(null), false);

  // Initial mode hydration & backward-compatible migration from legacy boolean
  assert.equal(resolveInitialPlaybackMode("loop-one", true), "loop-one");
  assert.equal(resolveInitialPlaybackMode("once", true), "once");
  assert.equal(resolveInitialPlaybackMode("auto-next", false), "auto-next");
  assert.equal(resolveInitialPlaybackMode(null, false), "once");
  assert.equal(resolveInitialPlaybackMode(null, true), "auto-next");
  assert.equal(resolveInitialPlaybackMode(null, null), "auto-next");

  // Effective mode normalization (standalone ancient texts have no next chapter)
  assert.equal(resolveEffectivePlaybackMode("auto-next", true), "auto-next");
  assert.equal(resolveEffectivePlaybackMode("auto-next", false), "once");
  assert.equal(resolveEffectivePlaybackMode("loop-one", false), "loop-one");
  assert.equal(resolveEffectivePlaybackMode("once", false), "once");

  // End-of-chapter actions across all modes and recording safety
  assert.equal(
    resolveAudioEndAction({ playbackMode: "loop-one", hasNext: true, isRecorderActive: false }),
    "repeat"
  );
  assert.equal(
    resolveAudioEndAction({ playbackMode: "loop-one", hasNext: false, isRecorderActive: false }),
    "repeat"
  );
  assert.equal(
    resolveAudioEndAction({ playbackMode: "auto-next", hasNext: true, isRecorderActive: false }),
    "advance"
  );
  assert.equal(
    resolveAudioEndAction({ playbackMode: "auto-next", hasNext: false, isRecorderActive: false }),
    "stop"
  );
  assert.equal(
    resolveAudioEndAction({ playbackMode: "once", hasNext: true, isRecorderActive: false }),
    "stop"
  );
  // Active voice recording always stops audio playback (DAO Life First)
  assert.equal(
    resolveAudioEndAction({ playbackMode: "loop-one", hasNext: true, isRecorderActive: true }),
    "stop"
  );
  assert.equal(
    resolveAudioEndAction({ playbackMode: "auto-next", hasNext: true, isRecorderActive: true }),
    "stop"
  );

  // Localized copy for loop-one and gear settings controls across vi/en/zh stays present and Zero-AI
  for (const langCode of ["vi", "en", "zh"] as const) {
    const audioCopy = translations[langCode].story.audio;
    assert.ok(audioCopy.playbackModeLabel.length > 0);
    assert.ok(audioCopy.autoNextShortLabel.length > 0);
    assert.ok(audioCopy.loopOneLabel.length > 0);
    assert.ok(audioCopy.loopOneSingleLabel.length > 0);
    assert.ok(audioCopy.playOnceLabel.length > 0);
    assert.ok(audioCopy.settingsBtn.length > 0);
    assert.ok(audioCopy.closeSettingsBtn.length > 0);
    assert.ok(audioCopy.sourceSectionLabel.length > 0);
    assert.ok(audioCopy.sourceShortHuman.length > 0);
    assert.ok(audioCopy.sourceShortTts.length > 0);
    assert.ok(audioCopy.sourceShortBrowser.length > 0);
    assert.ok(audioCopy.browserUnsupportedShort.length > 0);
  }
});
