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
  getAudioManifestCandidates,
  getStoryAudioSlug,
  resolveSceneAudioTrack,
} from "../lib/storyAudio";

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
