# Cycle 28 — Public Human Voice Publishing (`waldorf.xuvi.vn` → `xuvi.vn`)

- **Date**: 2026-12-06
- **Gates**:
  - **G1 (DAO & Life Safety)**: `PASS` — `git diff DAO.md` is empty (0 diff). Regular visitors remain 100% local-first in browser; allowlisted author publishing requires explicit confirmation and supports one-click revocation (`DAO.md §4`).
  - **G2 (Truth in Evidence)**: `PASS` — Published author takes are labeled honestly as `human` (*"Giọng người kể thu âm"*) and take default playback priority over `tts` while preserving a listener switcher to prepared audio or local browser `speechSynthesis` with zero AI wording.
  - **G3 (Privacy & Secrets)**: `PASS` — `WALDORF_AUDIO_PUBLISH_SECRET` and `AUDIO_PUBLISHER_EMAILS` stay strictly server-side; browser receives only short-lived (5-minute) scoped HMAC-SHA256 bearer tokens from `/api/audio/publish-token` to upload directly to `xuvi.vn/api/waldorf-audio/{publish,unpublish}`.
- **Changes**:
  - Added server-side HMAC-SHA256 token issuance (`lib/server/audioPublishToken.ts`, `app/api/audio/publish-token/route.ts`) and allowlist gating on `AuthUser` (`lib/server/auth.ts`, `lib/server/db.ts`).
  - Upgraded `lib/voiceRecorder.ts` to prefer cross-browser `audio/mp4` (AAC) first for Safari/iOS 15+ compatibility.
  - Upgraded `lib/storyAudio.ts` with `human-manifest.json` loading, human-first `resolveSceneAudioTracks`, and direct publish/unpublish helpers.
  - Upgraded `components/StoryAudioPlayer.tsx` and `app/page.tsx` for multi-source playback (Level 1 + Ancient Texts), author publish confirmation & unpublish controls, and `vi`/`en`/`zh` Zero-AI copy in `lib/i18n.ts`.
  - Updated `harness/specs/01-architecture-overview.md`, `plugins/waldorf/specs/00_master_prompt.md`, and `tests/story_audio.test.ts`.
- **Verification**:
  - `npx tsc --noEmit` — pass
  - `npm test` — pass
  - `npm run build` — pass
- **Verdict**: `KEEP`
