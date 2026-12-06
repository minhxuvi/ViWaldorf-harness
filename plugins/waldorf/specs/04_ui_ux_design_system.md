# 04 — UI/UX Design System: The Warm Paper Palette

> Governed by [DAO.md](../../../DAO.md).

## 1. Color Palette

The interface reproduces the warmth, texture, and organic serenity of hand-crafted paper, botanical ink, and deep forest foliage:

| Token | Hex | Role |
|---|---|---|
| `--paper` | `#FDF8EE` | Primary warm paper page background |
| `--paper2` | `#F7ECD8` | Deepened parchment for headers and highlighted notes |
| `--card` | `#FFFDF7` | Elevated card surface |
| `--ink` | `#2B3A2E` | Deep charcoal-green ink for readable text |
| `--muted` | `#6B7A6E` | Softened ink for secondary notes and metadata |
| `--forest` | `#2F5D3A` | Living forest green for primary actions and accents |
| `--forest2` | `#1E4028` | Deep night forest for headings and active states |
| `--terra` | `#C45C4A` | Warm terracotta earth for highlights and recording actions |
| `--line` | `#E7DCC4` | Soft tactile border line |
| `--leaf-soft` | `#E3EFE0` | Gentle green fill for vocal/rhythm badges |
| `--sand-soft` | `#FDF0E6` | Warm sand fill for cultural context highlights |

## 2. Typography & Form

- **Headings**: Georgia, serif with `text-wrap: balance` and `clamp()` / `rem` sizing — evoking classic printed storybooks while honoring OS text scaling.
- **Body**: Clean system sans-serif with unitless `line-height: 1.6` and `text-wrap: pretty` on narrative blocks — high legibility across desktop and mobile without orphaned lines.
- **Accessibility & Tactile Feedback**: Clear `:focus-visible` forest outline rings (≥3:1 contrast) and gentle press scaling (`scale: 0.98`) on interactive controls.
- **Cards**: Rounded 14px–16px corners on desktop (`garden-card`), and single-frame edge-to-edge reading surfaces (`.reading-surface`) on mobile viewports (`-mx-4 px-4 rounded-none border-x-0 sm:mx-0 sm:p-6 sm:rounded-2xl sm:border`) without nested bordered text boxes, maximizing horizontal text width on phones.
- **Navigation**: Minimal top header bar (brand title, Community Feedback toggle, Sign-In / Member account chip with Google SSO support, and `VI · EN · 中文` language selector) that auto-hides smoothly (`-translate-y-full`) when scrolling down past 64px to read and reappears (`translate-y-0`) when scrolling up or near the top of the page.

## 3. Single-Story Storytelling Studio, Progress Continuity, Auth & Community Feedback

- **Single Opening Practice Surface**: Remove the legacy epic title banner, long introduction, fixed level-description card, and always-visible filters from the opening viewport. The top row contains a single compact row of controls: the **Story Library Picker** button (`StoryPickerPopover`, showing short title + current story's `targetAge` badge), the Practice Level dropdown (`1. Toàn văn` → `4. Tranh thuần hình ảnh`), **Bối cảnh & Cổ thư**, and **Hướng dẫn & Tiện ích**.
- **Compact Story Library Picker & Age Filter (`StoryPickerPopover`)**: Replaces the truncated native `<select>` with a disclosure trigger opening a viewport-aware Popover on desktop (`>= 640px`) and a dismissible Bottom Sheet on mobile (`< 640px`). Inside the picker, a pinned row of exact child-age filter chips (`Tất cả · 3 · 4 · 5 · 6 · 7 · 8 · 9 · 10 · 11–13`) narrows the list of rich story cards (full title, subtitle, age badge, book/chapter counts, goal summary) without interrupting the currently open story, audio playback, or active recording. The chosen age filter persists in `localStorage`, and all visible age labels inside the utility and context drawers update dynamically to reflect the selected story's `targetAge`.
- **Expandable Utility Drawer**: **Hướng dẫn & Tiện ích** contains the short epic introduction, four-level practice guide, touch/keyboard/recording tips, PDF export choices, Level 1 view mode, Level 4 artwork customization, offline sync status, repository sync, and GitHub source link. **Bối cảnh & Cổ thư** remains a separate expandable reading drawer that starts collapsed on every page load and never restores its open/close state from reading progress.
- **Compact Reading Toolbar**: Within `.reading-surface`, use a compact Book `<select>`, chapter or illustration navigation, Level 1 text size or Level 3 scope controls, and the Level 4 stage toggle (plus an honest local SVG badge only when falling back to procedural SVG art). PDF export, SVG-style selector, local image upload/reset, and repository sync controls live inside **Hướng dẫn & Tiện ích** so the reading and illustration canvas stays serene.
- **Automatic Reading Progress & Scroll Restoration**: Seamlessly persists active book, level, chapter (`1..180`), illustration (`1..28`), reading settings (`level1FlowMode`, `level1TextSize`, `level3Scope`), and scroll offset (`scrollY` / `scrollRatio`) to browser `localStorage` and restores the reader to that exact chapter and scroll position upon reopening. The Context & Story Soul drawer intentionally starts collapsed on every page load rather than restoring an open/close state. When signed in, progress merges with `/api/progress` by latest timestamp.
- **Live Address-Bar URL Synchronization**: Synchronizes the browser URL bar via the native History API (`replaceState` on initial hydration, `pushState` on navigation, plus `popstate` for Browser Back/Forward) to `/truyen/{story-slug}`, `/truyen/{story-slug}/{book-slug}`, and `/truyen/{story-slug}/chuong-{so}-{chapter-slug}` using canonical language-independent slugs, without unmounting the reading studio or interrupting active voice recordings.
- **Member Sign-In & Google SSO Modal (`AuthModal.tsx`)**: Warm paper modal supporting Email/Password sign-in, registration, and 1-click **Sign in with Google** (with standard 4-color Google mark) when OAuth is configured.
- **Zero-AI Community Feedback (`FeedbackSection.tsx`)**: Accessible from the top navigation bar without losing the reader's story position. Displays public feedback threads, status filters (`Tất cả`, `Mở`, `Đang triển khai`, `Đã phản hồi`, `Đã đóng`), thread creation with optional current-chapter context tag, thread details with development progress tracking, human **Ban biên tập** badges for official editorial replies, member replies, and author self-close—with zero mentions of AI.
- **Background & Story Soul Reading Drawer (`level-0-context`)**: Dedicated expandable reading section with collapsible epic overview (`00-epic-soul-overview.md`), book-level Soul cards, pronunciation guide, and categorized Ancient Reference Library (`ancient-texts/`).
- **Dedicated Ancient Text Reading Mode**: Selecting an ancient reference opens an edge-to-edge document-style reading surface with natural page scrolling on mobile and desktop, a single back action, title/category/source metadata, and no Level 1–4 label. The existing recorder remains in-browser-only and identifies its take by the ancient text instead of a practice level.
- **4-Level Tactile Switcher**: A compact dropdown button (`LevelSelectDropdown`, defaulting to **Level 1**) styled like the adjacent expandable panel buttons opens practice directly in **Level 1**, paired with bottom Previous/Next level progression bars. Fixed level description banners and inline tap/swipe hint lines no longer clutter the reading surface.
- **One-Click Tap-to-Scroll Page Navigation (10% Overlap)**: Tapping the right half of a reading surface (Level 1 chapter/continuous views, Level 2 detailed outline, Level 3 focused chapter, and the dedicated Ancient Text Reader) smoothly scrolls down by one visible reading page while preserving **10%** (`PAGE_SCROLL_OVERLAP_RATIO = 0.1`) of the old visible page for uninterrupted reading; tapping the left half scrolls up with the same 10% overlap. Scroll distance is calculated by `computePageScrollStep` (`lib/readingProgress.ts`) using the visible viewport height (`visualViewport.height` capped by `window.innerHeight`), accounting for the auto-hiding sticky header (`topObstruction`) and an expanded bottom voice recorder dock (`bottomObstruction`), while respecting `prefers-reduced-motion` and ignoring interactive controls, active text selection, and post-swipe taps.
- **Compact Bottom-Right Voice Recording & Playback Dock**: Anchored at `fixed bottom-4 right-4 z-40` as a minimized floating microphone button while reading so it never obstructs story text. Supports 3 states (`idle`, `recording`, `paused`): expanded controls offer Start (`Thu âm`), Pause (`Tạm dừng`), Resume (`Tiếp tục`), and Stop (`Dừng thu`) alongside a live status/elapsed-time strip, while the minimized floating pill shows the active/paused icon and elapsed time when minimized mid-take.
