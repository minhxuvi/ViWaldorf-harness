# Cycle 31 — Minimalist Icon-First Story Audio Player & Gear Settings Popover (`waldorf.xuvi.vn`)

- **Date**: 2026-12-08
- **Gates**:
  - **G1 (DAO & Life Safety)**: `PASS` — `git diff DAO.md` is empty (0 diff). Simplifies the reading surface by reducing visual clutter to a calm single-row Warm Paper bar while continuing to pause immediately whenever voice recording (`isRecorderActive`) starts.
  - **G2 (Truth in Evidence)**: `PASS` — Enforces deterministic voice source priority (`human` → `cloned_voice` / `tts` → `browser_tts`) via `resolvePreferredAudioSelection` and preserves honest provenance labels across `vi`/`en`/`zh` with zero AI wording.
  - **G3 (Privacy & Secrets)**: `PASS` — 100% client-side playback, local voice selection, and `localStorage` playback-mode persistence; zero network leakage or secrets touched.
- **Changes**:
  - Added `StoryAudioSourcePreference`, `getAudioSourcePriority`, `sortAudioTracksByPriority`, `resolvePreferredAudioSelection`, and `getNextPlaybackMode` in `lib/storyAudio.ts`, and ensured `resolveSceneAudioTracks` always returns priority-sorted tracks (`human` → `cloned_voice` → `tts`).
  - Redesigned `components/StoryAudioPlayer.tsx` into a compact single-row Warm Paper icon-first bar (15s rewind / Play-Pause / 15s forward or Prev/Play-Pause/Next chunk; center progress capsule with `0:00 / 3:43` and short source label on `>= 640px`; dedicated 1-tap `Repeat` / `Repeat1` playback-mode cycle icon with transient status pill directly beside Gear `Settings`) while keeping the single persistent `<audio>` element, native `<audio loop>`, Media Session, and tap-to-scroll isolation intact.
  - Added a viewport-aware Gear Settings popover (`>= 640px`, auto-flipping upward near bottom edge) and dismissible mobile bottom sheet (`< 640px`) housing voice source options (`Human → TTS → Browser`), browser speech voice `<select>`, 1-tap speed pills (`0.85×`–`1.5×`), and publisher unpublish confirmation (keeping playback-mode cycling strictly on the main bar).
  - Added concise Zero-AI labels in `lib/i18n.ts` (`vi`/`en`/`zh`), updated `plugins/waldorf/specs/00_master_prompt.md` and `plugins/waldorf/specs/04_ui_ux_design_system.md`, and expanded tests in `tests/story_audio.test.ts` and `tests/storytelling_practice.test.ts`.
- **Verification**:
  - `npx tsc --noEmit` — pass
  - `npm test` — pass (37 pass, 0 fail, 2 skipped MariaDB-only tests)
  - `npm run build` — pass (506/506 static pages)
- **Verdict**: `KEEP`
