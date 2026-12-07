# Cycle 30 — Single-Chapter Audio Loop & Refined Player UI/UX (`waldorf.xuvi.vn`)

- **Date**: 2026-12-07
- **Gates**:
  - **G1 (DAO & Life Safety)**: `PASS` — `git diff DAO.md` is empty (0 diff). Supports unhurried single-chapter repetition for parents, teachers, and young children while still pausing immediately whenever voice recording (`isRecorderActive`) begins.
  - **G2 (Truth in Evidence)**: `PASS` — Preserves honest voice provenance badges across `vi`/`en`/`zh` with zero AI wording; works consistently in both recorded audio mode and local browser speech mode, as well as standalone Ancient Texts.
  - **G3 (Privacy & Secrets)**: `PASS` — 100% client-side playback and `localStorage` preference (`viwaldorf_audio_playback_mode_v1`, with seamless migration from `viwaldorf_audio_auto_next_v1`); zero network leakage or secrets touched.
- **Changes**:
  - Added pure playback mode state and decision helpers (`StoryAudioPlaybackMode`, `isStoryAudioPlaybackMode`, `resolveInitialPlaybackMode`, `resolveEffectivePlaybackMode`, `resolveAudioEndAction`) in `lib/storyAudio.ts`.
  - Replaced the single auto-next checkbox in `components/StoryAudioPlayer.tsx` with a Warm-Paper accessible segmented control (`role="group"` + `aria-pressed`) offering mutually exclusive modes (**Chuyển chương / Auto-next**, **Lặp 1 chương / Loop chapter**, **Nghe 1 lần / Play once** in Level 1 chapters; **Nghe 1 lần / Play once** and **Lặp lại / Loop** in standalone Ancient Texts) across both recorded-audio and browser-speech modes.
  - Synced native HTML `<audio loop={isLoopOne}>` for gapless desktop/mobile/lock-screen chapter looping, cleared stale saved resume timestamps on loop wrap, added JS `onEnded` safety repeat, and added 500ms-breath speech-chunk looping in browser speech mode.
  - Refined touch target heights (`min-h-[32px]` mobile / `sm:min-h-[28px]` desktop), icon accessibility (`aria-hidden="true"`), and narrow-viewport wrapping (`min-w-0 max-w-full`, `flex-wrap`) with zero horizontal overflow.
  - Added localized copy in `lib/i18n.ts` (`vi`/`en`/`zh`), updated `harness/specs/01-architecture-overview.md`, `plugins/waldorf/specs/00_master_prompt.md`, and `plugins/waldorf/specs/04_ui_ux_design_system.md`, and expanded unit tests in `tests/story_audio.test.ts`.
- **Verification**:
  - `npx tsc --noEmit` — pass
  - `npm test` — pass (36 pass, 0 fail, 2 skipped MariaDB-only tests)
  - `npm run build` — pass (506/506 static pages)
- **Verdict**: `KEEP`
