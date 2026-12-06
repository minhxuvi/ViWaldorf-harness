# Cycle 29 — Continuous Chapter Audio Playback (`waldorf.xuvi.vn`)

- **Date**: 2026-12-06
- **Gates**:
  - **G1 (DAO & Life Safety)**: `PASS` — `git diff DAO.md` is empty (0 diff). Auto-continue honors an unhurried, hands-free listening rhythm while immediately pausing and cancelling pending auto-advance whenever voice recording (`isRecorderActive`) begins.
  - **G2 (Truth in Evidence)**: `PASS` — Preserves honest provenance badges (`human` / `cloned_voice` / `tts` / `browser_tts`) across `vi`/`en`/`zh` with zero AI wording; exposes the auto-continue toggle in both file audio and browser speech modes.
  - **G3 (Privacy & Secrets)**: `PASS` — 100% client-side playback and `localStorage` preference (`viwaldorf_audio_auto_next_v1`); zero network leakage or secrets touched.
- **Changes**:
  - Added pure helper `resolveNextChapterTarget` in `lib/storyAudio.ts` so auto-continue advances across chapters and crosses book/act boundaries cleanly (including when landing directly on a chapter URL that scopes `selectedBookId`).
  - Refactored `components/StoryAudioPlayer.tsx` to keep a single persistent `<audio>` element mounted across chapters (removing `key={activeTrack.url}`), perform synchronous next-track `src` + `load()` + `play()` handoff inside `onEnded` for desktop/mobile/background/lock-screen continuity, retry on `canplay`, skip stale saved-position jumps on auto-continued chapters, register MediaSession `nexttrack` + `playbackState`, derive `file`/`browser` mode synchronously, and harden `speechSynthesis` continuation (`activeUtteranceRef`, live refs, cancel settle delay, and browser-mode auto-next checkbox).
  - Wired `nextAutoChapterTarget`, `nextSceneAudioTracks`, and `handleAutoNextScene` in `app/page.tsx`.
  - Updated `harness/specs/01-architecture-overview.md`, `plugins/waldorf/specs/00_master_prompt.md`, and added unit tests in `tests/story_audio.test.ts`.
- **Verification**:
  - `npx tsc --noEmit` — pass
  - `npm test` — pass (34 pass, 0 fail, 2 skipped MariaDB-only tests)
  - `npm run build` — pass (506/506 static pages)
- **Verdict**: `KEEP`
