"use client";

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import {
  ArrowRightToLine,
  Check,
  Pause,
  Play,
  Repeat1,
  RotateCcw,
  RotateCw,
  Settings,
  SkipBack,
  SkipForward,
  Square,
  Trash2,
  Volume2,
  X,
} from "lucide-react";
import { RepoLanguage } from "@/lib/repoStoryLoader";
import {
  getNextPlaybackMode,
  LEGACY_AUDIO_AUTO_NEXT_STORAGE_KEY,
  resolveAudioEndAction,
  resolveEffectivePlaybackMode,
  resolveInitialPlaybackMode,
  resolvePreferredAudioSelection,
  ResolvedSceneAudio,
  sortAudioTracksByPriority,
  STORY_AUDIO_PLAYBACK_MODE_STORAGE_KEY,
  StoryAudioPlaybackMode,
  StoryAudioSourcePreference,
} from "@/lib/storyAudio";
import {
  getSpeechLangTag,
  pickPreferredSpeechVoice,
  splitTextForSpeech,
} from "@/lib/browserSpeech";

export interface StoryAudioLabels {
  listenBtn: string;
  pauseBtn: string;
  resumeBtn: string;
  stopBtn: string;
  rewind15: string;
  forward15: string;
  speedLabel: string;
  autoNextLabel: string;
  playbackModeLabel: string;
  autoNextShortLabel: string;
  autoNextTitle: string;
  loopOneLabel: string;
  loopOneSingleLabel: string;
  loopOneTitle: string;
  playOnceLabel: string;
  playOnceTitle: string;
  modeFileBtn: string;
  modeBrowserBtn: string;
  sourceSwitchHuman: string;
  sourceSwitchPrepared: string;
  unpublishBtn: string;
  unpublishConfirmBtn: string;
  unpublishCancelBtn: string;
  unpublishingBtn: string;
  browserFallbackNotice: string;
  browserUnsupportedNotice: string;
  voiceLabel: string;
  prevChunkBtn: string;
  nextChunkBtn: string;
  sourceHuman: string;
  sourceCloned: string;
  sourceTts: string;
  sourceBrowser: string;
  recorderBusyTitle: string;
  chunkProgressTemplate: string;
  settingsBtn: string;
  closeSettingsBtn: string;
  sourceSectionLabel: string;
  sourceShortHuman: string;
  sourceShortTts: string;
  sourceShortBrowser: string;
  browserUnsupportedShort: string;
}

interface StoryAudioPlayerProps {
  storyId: string;
  storyTitle: string;
  sceneId: string;
  sceneTitle: string;
  text: string;
  lang: RepoLanguage;
  track?: ResolvedSceneAudio | null;
  tracks?: ResolvedSceneAudio[];
  nextTracks?: ResolvedSceneAudio[];
  canUnpublishHuman?: boolean;
  isUnpublishing?: boolean;
  onUnpublishHuman?: () => void;
  isRecorderActive: boolean;
  onAutoNext?: () => void;
  hasNext?: boolean;
  labels: StoryAudioLabels;
}

function formatClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

function readLocalJson<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeLocalJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or disabled storage errors.
  }
}

function canBrowserPlayTrack(candidate: ResolvedSceneAudio): boolean {
  if (typeof document === "undefined") return true;
  try {
    const probe = document.createElement("audio");
    if (typeof probe.canPlayType !== "function") return true;
    const baseMime = (candidate.mimeType || "audio/mpeg").split(";")[0].trim().toLowerCase();
    if (!baseMime) return true;
    if (probe.canPlayType(candidate.mimeType) !== "") return true;
    if (probe.canPlayType(baseMime) !== "") return true;
    return false;
  } catch {
    return true;
  }
}

export function StoryAudioPlayer({
  storyId,
  storyTitle,
  sceneId,
  sceneTitle,
  text,
  lang,
  track,
  tracks,
  nextTracks,
  canUnpublishHuman = false,
  isUnpublishing = false,
  onUnpublishHuman,
  isRecorderActive,
  onAutoNext,
  hasNext = false,
  labels,
}: StoryAudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const loadedAudioUrlRef = useRef<string>("");
  const pendingAutoPlayRef = useRef<{
    fromSceneId: string;
    startedUrl: string | null;
  } | null>(null);
  const skipSavedPositionForUrlRef = useRef<string | null>(null);
  const retryPlayOnCanPlayUrlRef = useRef<string | null>(null);
  const lastSavedAtRef = useRef<number>(0);
  const lastObservedTimeRef = useRef<number>(0);

  const settingsPanelId = useId();
  const settingsContainerRef = useRef<HTMLDivElement | null>(null);
  const settingsTriggerRef = useRef<HTMLButtonElement | null>(null);

  const availableTracks = useMemo(() => {
    const raw = tracks && tracks.length > 0 ? tracks : track ? [track] : [];
    const playable = raw.filter(canBrowserPlayTrack);
    return sortAudioTracksByPriority(playable.length > 0 ? playable : raw);
  }, [tracks, track]);

  // Default priority is always automatic: Human -> TTS -> Browser speech
  const [sourcePreference, setSourcePreference] = useState<StoryAudioSourcePreference>("auto");
  const selection = useMemo(
    () => resolvePreferredAudioSelection(availableTracks, sourcePreference),
    [availableTracks, sourcePreference]
  );
  const mode = selection.mode;
  const activeTrack = selection.track;

  const nextPlayableTrack = useMemo(() => {
    if (!nextTracks || nextTracks.length === 0) return null;
    const playable = nextTracks.filter(canBrowserPlayTrack);
    const sorted = sortAudioTracksByPriority(playable.length > 0 ? playable : nextTracks);
    return resolvePreferredAudioSelection(sorted, sourcePreference).track;
  }, [nextTracks, sourcePreference]);

  const [isPlayingFile, setIsPlayingFile] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(activeTrack?.durationSeconds || 0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [playbackMode, setPlaybackMode] = useState<StoryAudioPlaybackMode>("auto-next");
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [openUpward, setOpenUpward] = useState(false);
  const [confirmUnpublish, setConfirmUnpublish] = useState(false);

  const supportsAutoNext = Boolean(onAutoNext);
  const effectivePlaybackMode = resolveEffectivePlaybackMode(playbackMode, supportsAutoNext);
  const isLoopOne = effectivePlaybackMode === "loop-one";

  // Browser Web Speech fallback state
  const [speechSupported, setSpeechSupported] = useState(false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceName, setSelectedVoiceName] = useState<string>("");
  const [speechState, setSpeechState] = useState<"idle" | "playing" | "paused">("idle");
  const [chunkIndex, setChunkIndex] = useState(0);
  const speechTokenRef = useRef(0);
  const speechStartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  const posStorageKey = `viwaldorf_audio_pos_v1:${storyId}:${lang}:${sceneId}:${activeTrack?.sourceType || "none"}`;
  const chunks = useMemo(() => splitTextForSpeech(text, lang), [text, lang]);

  // Keep live refs so async media/speech callbacks never read stale closures
  const effectivePlaybackModeRef = useRef<StoryAudioPlaybackMode>(effectivePlaybackMode);
  effectivePlaybackModeRef.current = effectivePlaybackMode;
  const hasNextRef = useRef(hasNext);
  hasNextRef.current = hasNext;
  const onAutoNextRef = useRef(onAutoNext);
  onAutoNextRef.current = onAutoNext;
  const playbackRateRef = useRef(playbackRate);
  playbackRateRef.current = playbackRate;
  const isRecorderActiveRef = useRef(isRecorderActive);
  isRecorderActiveRef.current = isRecorderActive;
  const nextPlayableTrackRef = useRef(nextPlayableTrack);
  nextPlayableTrackRef.current = nextPlayableTrack;
  const sourcePreferenceRef = useRef(sourcePreference);
  sourcePreferenceRef.current = sourcePreference;
  const activeTrackUrlRef = useRef(activeTrack?.url || "");
  activeTrackUrlRef.current = activeTrack?.url || "";
  const posStorageKeyRef = useRef(posStorageKey);
  posStorageKeyRef.current = posStorageKey;
  const voicesRef = useRef(voices);
  voicesRef.current = voices;
  const selectedVoiceNameRef = useRef(selectedVoiceName);
  selectedVoiceNameRef.current = selectedVoiceName;
  const sceneIdRef = useRef(sceneId);
  sceneIdRef.current = sceneId;

  // Hydrate persisted playback mode (with seamless migration from legacy auto-next boolean)
  useEffect(() => {
    const savedMode = readLocalJson<unknown>(STORY_AUDIO_PLAYBACK_MODE_STORAGE_KEY);
    const legacyAutoNext = readLocalJson<unknown>(LEGACY_AUDIO_AUTO_NEXT_STORAGE_KEY);
    setPlaybackMode(resolveInitialPlaybackMode(savedMode, legacyAutoNext));
  }, []);

  // Keep native HTMLAudioElement.loop synced for gapless desktop/mobile/lock-screen repeat
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.loop = isLoopOne;
    }
  }, [isLoopOne]);

  const handlePlaybackModeChange = useCallback(
    (nextMode: StoryAudioPlaybackMode) => {
      setPlaybackMode(nextMode);
      writeLocalJson(STORY_AUDIO_PLAYBACK_MODE_STORAGE_KEY, nextMode);
      writeLocalJson(LEGACY_AUDIO_AUTO_NEXT_STORAGE_KEY, nextMode === "auto-next");
      const resolvedNext = resolveEffectivePlaybackMode(nextMode, supportsAutoNext);
      effectivePlaybackModeRef.current = resolvedNext;
      if (audioRef.current) {
        audioRef.current.loop = resolvedNext === "loop-one";
      }
    },
    [supportsAutoNext]
  );

  const updateMediaSessionPlaybackState = useCallback(
    (state: "none" | "paused" | "playing") => {
      if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
      try {
        navigator.mediaSession.playbackState = state;
      } catch {
        // Ignore unsupported playbackState assignment.
      }
    },
    []
  );

  // Advance to the next chapter, performing a synchronous <audio> src handoff when possible
  // so iOS Safari, Android Chrome, and locked-screen/background audio sessions never stop.
  const triggerAdvanceToNextChapter = useCallback(
    (source: "file" | "browser" | "mediaSession") => {
      if (isRecorderActiveRef.current) return;
      if (!hasNextRef.current || !onAutoNextRef.current) return;

      const currentSceneId = sceneIdRef.current;
      const nextTrack =
        sourcePreferenceRef.current !== "browser_tts"
          ? nextPlayableTrackRef.current
          : null;
      const audio = audioRef.current;

      if (nextTrack && audio && source !== "browser") {
        skipSavedPositionForUrlRef.current = nextTrack.url;
        loadedAudioUrlRef.current = nextTrack.url;
        retryPlayOnCanPlayUrlRef.current = nextTrack.url;
        pendingAutoPlayRef.current = {
          fromSceneId: currentSceneId,
          startedUrl: nextTrack.url,
        };

        try {
          audio.defaultPlaybackRate = playbackRateRef.current;
          audio.src = nextTrack.url;
          audio.load();
          audio.playbackRate = playbackRateRef.current;
          const playPromise = audio.play();
          if (playPromise && typeof playPromise.then === "function") {
            playPromise
              .then(() => {
                if (retryPlayOnCanPlayUrlRef.current === nextTrack.url) {
                  retryPlayOnCanPlayUrlRef.current = null;
                }
              })
              .catch(() => {
                // Keep retryPlayOnCanPlayUrlRef armed so onCanPlay can retry once ready.
              });
          }
        } catch {
          // Fallback to effect-driven auto-play after chapter switches.
        }
      } else {
        pendingAutoPlayRef.current = {
          fromSceneId: currentSceneId,
          startedUrl: null,
        };
      }

      onAutoNextRef.current();
    },
    []
  );

  // Update Media Session metadata and lock-screen/headphone action handlers
  const syncMediaSession = useCallback(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator) || !audioRef.current) {
      return;
    }
    try {
      if (typeof MediaMetadata !== "undefined") {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: sceneTitle,
          artist: activeTrack?.voiceLabel ? `${storyTitle} · ${activeTrack.voiceLabel}` : storyTitle,
          album: "ViWaldorf",
        });
      }
      navigator.mediaSession.setActionHandler("play", () => {
        if (!isRecorderActiveRef.current) void audioRef.current?.play();
      });
      navigator.mediaSession.setActionHandler("pause", () => {
        retryPlayOnCanPlayUrlRef.current = null;
        pendingAutoPlayRef.current = null;
        audioRef.current?.pause();
      });
      navigator.mediaSession.setActionHandler("seekbackward", (details) => {
        if (!audioRef.current) return;
        audioRef.current.currentTime = Math.max(
          0,
          audioRef.current.currentTime - (details.seekOffset || 15)
        );
      });
      navigator.mediaSession.setActionHandler("seekforward", (details) => {
        if (!audioRef.current) return;
        const max = Number.isFinite(audioRef.current.duration)
          ? audioRef.current.duration
          : audioRef.current.currentTime + 15;
        audioRef.current.currentTime = Math.min(
          max,
          audioRef.current.currentTime + (details.seekOffset || 15)
        );
      });
      navigator.mediaSession.setActionHandler(
        "nexttrack",
        hasNext && onAutoNext
          ? () => {
              triggerAdvanceToNextChapter("mediaSession");
            }
          : null
      );
    } catch {
      // Ignore unsupported MediaSession actions.
    }
  }, [
    sceneTitle,
    storyTitle,
    activeTrack?.voiceLabel,
    hasNext,
    onAutoNext,
    triggerAdvanceToNextChapter,
  ]);

  // Keep lock-screen Media Session metadata synchronized when chapter changes mid-playback
  useEffect(() => {
    if (mode === "file" && isPlayingFile) {
      syncMediaSession();
    }
  }, [mode, isPlayingFile, syncMediaSession]);

  // Sync the single persistent <audio> element whenever mode or activeTrack changes.
  // Never remount <audio> (preserves mobile user-gesture unlock & background playback session).
  useEffect(() => {
    const audio = audioRef.current;
    setConfirmUnpublish(false);

    if (mode !== "file" || !activeTrack?.url) {
      if (audio && !audio.paused) {
        audio.pause();
      }
      loadedAudioUrlRef.current = "";
      retryPlayOnCanPlayUrlRef.current = null;
      setIsPlayingFile(false);
      setCurrentTime(0);
      setDuration(0);
      return;
    }

    // If onEnded already loaded & started playing activeTrack.url synchronously,
    // preserve live playback without reloading or flashing paused UI.
    if (loadedAudioUrlRef.current === activeTrack.url) {
      if (audio) {
        audio.playbackRate = playbackRateRef.current;
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          setDuration(audio.duration);
        } else {
          setDuration(activeTrack.durationSeconds || 0);
        }
        setCurrentTime(audio.currentTime || 0);
        setIsPlayingFile(!audio.paused && !audio.ended);
      }
      return;
    }

    loadedAudioUrlRef.current = activeTrack.url;
    retryPlayOnCanPlayUrlRef.current = null;
    lastObservedTimeRef.current = 0;
    setCurrentTime(0);
    setDuration(activeTrack.durationSeconds || 0);
    setIsPlayingFile(false);

    if (audio) {
      audio.pause();
      audio.loop = effectivePlaybackModeRef.current === "loop-one";
      audio.defaultPlaybackRate = playbackRateRef.current;
      audio.src = activeTrack.url;
      audio.load();
      audio.playbackRate = playbackRateRef.current;
    }
  }, [mode, activeTrack?.url, activeTrack?.durationSeconds]);

  // Load speech voices
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      !("speechSynthesis" in window) ||
      !window.speechSynthesis ||
      typeof window.speechSynthesis.getVoices !== "function" ||
      typeof SpeechSynthesisUtterance === "undefined"
    ) {
      setSpeechSupported(false);
      return;
    }

    setSpeechSupported(true);
    const updateVoices = () => {
      try {
        const all = window.speechSynthesis.getVoices() || [];
        setVoices(all);
        const prefix = lang === "en" ? "en" : lang === "zh" ? "zh" : "vi";
        const matching = all.filter((v) => (v.lang || "").toLowerCase().startsWith(prefix));
        const best = pickPreferredSpeechVoice(all, lang);
        setSelectedVoiceName((prev) => {
          if (prev && matching.some((v) => v.name === prev)) return prev;
          return best?.name || matching[0]?.name || "";
        });
      } catch {
        setVoices([]);
      }
    };

    updateVoices();
    try {
      window.speechSynthesis.addEventListener?.("voiceschanged", updateVoices);
    } catch {
      // Ignore older WebKit implementations without addEventListener on speechSynthesis.
    }
    return () => {
      try {
        window.speechSynthesis.removeEventListener?.("voiceschanged", updateVoices);
      } catch {
        // Ignore.
      }
    };
  }, [lang]);

  const clearSpeechStartTimer = useCallback(() => {
    if (speechStartTimerRef.current) {
      clearTimeout(speechStartTimerRef.current);
      speechStartTimerRef.current = null;
    }
  }, []);

  const stopBrowserSpeech = useCallback(
    (forceCancel = true) => {
      speechTokenRef.current += 1;
      clearSpeechStartTimer();
      activeUtteranceRef.current = null;
      setSpeechState("idle");
      if (
        typeof window !== "undefined" &&
        "speechSynthesis" in window &&
        window.speechSynthesis &&
        typeof window.speechSynthesis.cancel === "function"
      ) {
        try {
          if (
            forceCancel ||
            window.speechSynthesis.speaking ||
            window.speechSynthesis.pending
          ) {
            window.speechSynthesis.cancel();
          }
        } catch {
          // Ignore.
        }
      }
    },
    [clearSpeechStartTimer]
  );

  // Stop speech when scene or language changes
  useEffect(() => {
    stopBrowserSpeech(false);
    setChunkIndex(0);
    return () => {
      stopBrowserSpeech(false);
    };
  }, [sceneId, lang, stopBrowserSpeech]);

  // Pause audio & clear pending auto-play on unmount
  useEffect(() => {
    const audio = audioRef.current;
    return () => {
      pendingAutoPlayRef.current = null;
      retryPlayOnCanPlayUrlRef.current = null;
      if (audio && !audio.paused) {
        audio.pause();
      }
    };
  }, []);

  // Pause story playback immediately whenever the user starts voice recording
  useEffect(() => {
    if (!isRecorderActive) return;
    pendingAutoPlayRef.current = null;
    retryPlayOnCanPlayUrlRef.current = null;
    if (audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
    }
    if (speechState !== "idle") {
      stopBrowserSpeech(true);
    }
  }, [isRecorderActive, speechState, stopBrowserSpeech]);

  const speakFromChunk = useCallback(
    (startIdx: number, rate: number) => {
      if (!speechSupported || chunks.length === 0) return;

      speechTokenRef.current += 1;
      const token = speechTokenRef.current;
      clearSpeechStartTimer();
      activeUtteranceRef.current = null;

      let didCancel = false;
      try {
        if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
          window.speechSynthesis.cancel();
          didCancel = true;
        }
      } catch {
        // Ignore.
      }

      setSpeechState("playing");

      const runNext = (idx: number) => {
        if (token !== speechTokenRef.current) return;
        if (idx >= chunks.length) {
          activeUtteranceRef.current = null;
          const endAction = resolveAudioEndAction({
            playbackMode: effectivePlaybackModeRef.current,
            hasNext: hasNextRef.current,
            isRecorderActive: isRecorderActiveRef.current,
          });
          if (endAction === "repeat") {
            setChunkIndex(0);
            speechStartTimerRef.current = setTimeout(() => {
              speechStartTimerRef.current = null;
              if (
                token !== speechTokenRef.current ||
                isRecorderActiveRef.current ||
                effectivePlaybackModeRef.current !== "loop-one"
              ) {
                if (token === speechTokenRef.current) {
                  setSpeechState("idle");
                  setChunkIndex(0);
                }
                return;
              }
              runNext(0);
            }, 500);
            return;
          }
          setSpeechState("idle");
          setChunkIndex(0);
          if (endAction === "advance") {
            triggerAdvanceToNextChapter("browser");
          }
          return;
        }

        setChunkIndex(idx);
        const utter = new SpeechSynthesisUtterance(chunks[idx]);
        const currentVoices = voicesRef.current;
        const chosenVoice =
          currentVoices.find((v) => v.name === selectedVoiceNameRef.current) ||
          pickPreferredSpeechVoice(currentVoices, lang);
        utter.lang = chosenVoice?.lang || getSpeechLangTag(lang);
        if (chosenVoice) utter.voice = chosenVoice;
        utter.rate = rate;

        // Retain reference to prevent Chrome GC from silently dropping onend callbacks
        activeUtteranceRef.current = utter;

        utter.onend = () => {
          if (token !== speechTokenRef.current) return;
          activeUtteranceRef.current = null;
          runNext(idx + 1);
        };
        utter.onerror = () => {
          if (token !== speechTokenRef.current) return;
          activeUtteranceRef.current = null;
          setSpeechState("idle");
        };

        try {
          window.speechSynthesis.speak(utter);
        } catch {
          activeUtteranceRef.current = null;
          setSpeechState("idle");
        }
      };

      const start = Math.max(0, startIdx);
      // Small settle delay prevents Chromium/WebKit from canceling a freshly queued
      // utterance right after speechSynthesis.cancel() or chapter boundary transitions.
      const delayMs = didCancel ? 80 : 40;
      speechStartTimerRef.current = setTimeout(() => {
        speechStartTimerRef.current = null;
        runNext(start);
      }, delayMs);
    },
    [speechSupported, chunks, lang, clearSpeechStartTimer, triggerAdvanceToNextChapter]
  );

  // Auto-start next chapter once sceneId has actually advanced
  useEffect(() => {
    const pending = pendingAutoPlayRef.current;
    if (!pending) return;

    if (isRecorderActive) {
      pendingAutoPlayRef.current = null;
      retryPlayOnCanPlayUrlRef.current = null;
      return;
    }

    // Wait until parent state has advanced to the new chapter
    if (pending.fromSceneId === sceneId) return;

    pendingAutoPlayRef.current = null;

    if (mode === "file" && activeTrack && audioRef.current) {
      const audio = audioRef.current;
      skipSavedPositionForUrlRef.current = activeTrack.url;
      try {
        window.localStorage.removeItem(posStorageKey);
      } catch {
        // Ignore.
      }

      if (
        pending.startedUrl === activeTrack.url &&
        loadedAudioUrlRef.current === activeTrack.url
      ) {
        audio.playbackRate = playbackRateRef.current;
        if (audio.paused) {
          retryPlayOnCanPlayUrlRef.current = activeTrack.url;
          const playPromise = audio.play();
          if (playPromise && typeof playPromise.then === "function") {
            playPromise
              .then(() => {
                if (retryPlayOnCanPlayUrlRef.current === activeTrack.url) {
                  retryPlayOnCanPlayUrlRef.current = null;
                }
              })
              .catch(() => {
                // Retry once onCanPlay fires.
              });
          }
        }
        return;
      }

      loadedAudioUrlRef.current = activeTrack.url;
      retryPlayOnCanPlayUrlRef.current = activeTrack.url;
      audio.defaultPlaybackRate = playbackRateRef.current;
      audio.src = activeTrack.url;
      audio.load();
      audio.playbackRate = playbackRateRef.current;
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.then === "function") {
        playPromise
          .then(() => {
            if (retryPlayOnCanPlayUrlRef.current === activeTrack.url) {
              retryPlayOnCanPlayUrlRef.current = null;
            }
          })
          .catch(() => {
            // Retry once onCanPlay fires.
          });
      }
      return;
    }

    if (mode === "browser" && speechSupported && chunks.length > 0) {
      speakFromChunk(0, playbackRateRef.current);
    }
  }, [
    sceneId,
    mode,
    activeTrack,
    posStorageKey,
    isRecorderActive,
    speechSupported,
    chunks.length,
    speakFromChunk,
  ]);

  const handleAudioLoadedMetadata = () => {
    const audio = audioRef.current;
    if (!audio) return;
    const currentLoadedUrl = loadedAudioUrlRef.current;

    if (Number.isFinite(audio.duration) && audio.duration > 0) {
      setDuration(audio.duration);
    }

    if (skipSavedPositionForUrlRef.current === currentLoadedUrl) {
      skipSavedPositionForUrlRef.current = null;
      audio.currentTime = 0;
      lastObservedTimeRef.current = 0;
      setCurrentTime(0);
    } else if (currentLoadedUrl === activeTrackUrlRef.current) {
      const saved = readLocalJson<{ time?: number }>(posStorageKeyRef.current);
      if (
        saved &&
        typeof saved.time === "number" &&
        saved.time > 2 &&
        saved.time < (audio.duration || Infinity) - 3
      ) {
        audio.currentTime = saved.time;
        lastObservedTimeRef.current = saved.time;
        setCurrentTime(saved.time);
      }
    }

    audio.loop = effectivePlaybackModeRef.current === "loop-one";
    audio.playbackRate = playbackRateRef.current;
  };

  const handleAudioCanPlay = () => {
    const audio = audioRef.current;
    if (!audio || isRecorderActiveRef.current) return;
    const pendingUrl = retryPlayOnCanPlayUrlRef.current;
    if (!pendingUrl || pendingUrl !== loadedAudioUrlRef.current) return;

    retryPlayOnCanPlayUrlRef.current = null;
    audio.playbackRate = playbackRateRef.current;
    if (audio.paused) {
      void audio.play().catch(() => {
        // Ignore if browser blocks autoplay.
      });
    }
  };

  const handleAudioTimeUpdate = () => {
    const audio = audioRef.current;
    if (!audio) return;
    const nowTime = audio.currentTime || 0;
    const prevTime = lastObservedTimeRef.current;
    lastObservedTimeRef.current = nowTime;
    setCurrentTime(nowTime);
    if (loadedAudioUrlRef.current !== activeTrackUrlRef.current) return;

    // Clear saved resume position when native <audio loop> wraps seamlessly back to 0:00
    if (prevTime > 5 && nowTime < 2) {
      try {
        window.localStorage.removeItem(posStorageKeyRef.current);
      } catch {
        // Ignore.
      }
      return;
    }

    const now = Date.now();
    if (now - lastSavedAtRef.current > 2000 && nowTime >= 2) {
      lastSavedAtRef.current = now;
      writeLocalJson(posStorageKeyRef.current, { time: Math.floor(nowTime) });
    }
  };

  const handleAudioPlay = () => {
    setIsPlayingFile(true);
    updateMediaSessionPlaybackState("playing");
    syncMediaSession();
  };

  const handleAudioPause = () => {
    setIsPlayingFile(false);
    updateMediaSessionPlaybackState("paused");
    if (
      audioRef.current &&
      loadedAudioUrlRef.current === activeTrackUrlRef.current &&
      audioRef.current.currentTime >= 2 &&
      !audioRef.current.ended
    ) {
      writeLocalJson(posStorageKeyRef.current, {
        time: Math.floor(audioRef.current.currentTime),
      });
    }
  };

  const handleAudioEnded = () => {
    try {
      window.localStorage.removeItem(posStorageKeyRef.current);
    } catch {
      // Ignore.
    }
    lastObservedTimeRef.current = 0;
    setCurrentTime(0);

    const endAction = resolveAudioEndAction({
      playbackMode: effectivePlaybackModeRef.current,
      hasNext: hasNextRef.current,
      isRecorderActive: isRecorderActiveRef.current,
    });

    if (endAction === "repeat") {
      const audio = audioRef.current;
      if (audio) {
        audio.currentTime = 0;
        audio.playbackRate = playbackRateRef.current;
        const playPromise = audio.play();
        if (playPromise && typeof playPromise.catch === "function") {
          playPromise.catch(() => {
            setIsPlayingFile(false);
            updateMediaSessionPlaybackState("paused");
          });
        }
      }
      return;
    }

    if (endAction === "advance") {
      triggerAdvanceToNextChapter("file");
      return;
    }

    setIsPlayingFile(false);
    updateMediaSessionPlaybackState("paused");
  };

  const handleAudioError = () => {
    retryPlayOnCanPlayUrlRef.current = null;
    setIsPlayingFile(false);
  };

  const handleTogglePlay = () => {
    if (isRecorderActive) return;

    if (mode === "file" && activeTrack && audioRef.current) {
      const audio = audioRef.current;
      if (audio.paused) {
        if (loadedAudioUrlRef.current !== activeTrack.url) {
          loadedAudioUrlRef.current = activeTrack.url;
          audio.src = activeTrack.url;
          audio.load();
        }
        audio.loop = effectivePlaybackModeRef.current === "loop-one";
        audio.playbackRate = playbackRate;
        void audio.play().catch(() => {});
      } else {
        retryPlayOnCanPlayUrlRef.current = null;
        pendingAutoPlayRef.current = null;
        audio.pause();
      }
      return;
    }

    if (!speechSupported || chunks.length === 0) return;

    if (speechState === "playing") {
      try {
        window.speechSynthesis.pause();
        setSpeechState("paused");
      } catch {
        stopBrowserSpeech(true);
      }
      return;
    }

    if (speechState === "paused") {
      try {
        window.speechSynthesis.resume();
        setSpeechState("playing");
      } catch {
        speakFromChunk(chunkIndex, playbackRate);
      }
      return;
    }

    speakFromChunk(chunkIndex, playbackRate);
  };

  const handleSeekDelta = (deltaSeconds: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    const max = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : duration;
    const next = Math.max(
      0,
      Math.min(max || audio.currentTime + deltaSeconds, audio.currentTime + deltaSeconds)
    );
    audio.currentTime = next;
    lastObservedTimeRef.current = next;
    setCurrentTime(next);
  };

  const handleRateChange = (nextRate: number) => {
    setPlaybackRate(nextRate);
    if (audioRef.current) {
      audioRef.current.defaultPlaybackRate = nextRate;
      audioRef.current.playbackRate = nextRate;
    }
    if (mode === "browser" && speechState === "playing") {
      speakFromChunk(chunkIndex, nextRate);
    }
  };

  const closeSettings = useCallback((restoreFocus = false) => {
    setIsSettingsOpen(false);
    setConfirmUnpublish(false);
    if (restoreFocus && typeof window !== "undefined") {
      window.requestAnimationFrame(() => {
        settingsTriggerRef.current?.focus();
      });
    }
  }, []);

  useEffect(() => {
    if (!isSettingsOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeSettings(true);
      }
    };

    const handlePointerDown = (e: MouseEvent | PointerEvent) => {
      if (
        settingsContainerRef.current &&
        !settingsContainerRef.current.contains(e.target as Node)
      ) {
        closeSettings(false);
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("pointerdown", handlePointerDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [isSettingsOpen, closeSettings]);

  const handleToggleSettings = () => {
    if (!isSettingsOpen && settingsTriggerRef.current && typeof window !== "undefined") {
      const rect = settingsTriggerRef.current.getBoundingClientRect();
      setOpenUpward(window.innerHeight - rect.bottom < 320 && rect.top > 260);
    }
    setConfirmUnpublish(false);
    setIsSettingsOpen((prev) => !prev);
  };

  const handleSelectSourcePreference = (nextPref: StoryAudioSourcePreference) => {
    retryPlayOnCanPlayUrlRef.current = null;
    pendingAutoPlayRef.current = null;
    stopBrowserSpeech(true);
    if (audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
    }
    setConfirmUnpublish(false);
    setSourcePreference(nextPref);
  };

  const shortSourceLabel = useMemo(() => {
    if (mode === "browser" || !activeTrack) {
      return labels.sourceShortBrowser;
    }
    if (activeTrack.sourceType === "human") {
      return labels.sourceShortHuman;
    }
    return labels.sourceShortTts;
  }, [mode, activeTrack, labels]);

  const langPrefix = lang === "en" ? "en" : lang === "zh" ? "zh" : "vi";
  const matchingVoices = useMemo(() => {
    const filtered = voices.filter((v) => (v.lang || "").toLowerCase().startsWith(langPrefix));
    return filtered.length > 0 ? filtered : voices;
  }, [voices, langPrefix]);

  const isActivePlaying = mode === "file" ? isPlayingFile : speechState === "playing";
  const isActivePaused = mode === "file" ? !isPlayingFile && currentTime > 0 : speechState === "paused";

  const stopBubble = (e: React.SyntheticEvent) => {
    e.stopPropagation();
  };

  const playbackModeOptions: Array<{
    id: StoryAudioPlaybackMode;
    label: string;
    title: string;
    Icon: typeof Repeat1;
  }> = supportsAutoNext
    ? [
        {
          id: "auto-next",
          label: labels.autoNextShortLabel,
          title: labels.autoNextTitle,
          Icon: SkipForward,
        },
        {
          id: "loop-one",
          label: labels.loopOneLabel,
          title: labels.loopOneTitle,
          Icon: Repeat1,
        },
        {
          id: "once",
          label: labels.playOnceLabel,
          title: labels.playOnceTitle,
          Icon: ArrowRightToLine,
        },
      ]
    : [
        {
          id: "once",
          label: labels.playOnceLabel,
          title: labels.playOnceTitle,
          Icon: ArrowRightToLine,
        },
        {
          id: "loop-one",
          label: labels.loopOneSingleLabel,
          title: labels.loopOneTitle,
          Icon: Repeat1,
        },
      ];

  const currentModeOption =
    playbackModeOptions.find((opt) => opt.id === effectivePlaybackMode) ||
    playbackModeOptions[0];
  const CurrentModeIcon = currentModeOption.Icon;

  const speedOptions = mode === "file" ? [0.85, 1, 1.15, 1.25, 1.5] : [0.85, 1, 1.15, 1.25];
  const browserProgressPercent =
    chunks.length > 0 ? Math.min(100, Math.round(((chunkIndex + 1) / chunks.length) * 100)) : 0;

  return (
    <div
      onClick={stopBubble}
      onTouchStart={stopBubble}
      onTouchEnd={stopBubble}
      className="relative rounded-2xl sm:rounded-full border border-line bg-[#F7ECD8]/75 px-2 py-1.5 sm:px-3 sm:py-2 cursor-default"
      data-story-audio-player
    >
      {/* Single persistent <audio> element kept mounted across chapter transitions */}
      <audio
        ref={audioRef}
        preload="metadata"
        playsInline
        loop={isLoopOne}
        className="hidden"
        onLoadedMetadata={handleAudioLoadedMetadata}
        onCanPlay={handleAudioCanPlay}
        onTimeUpdate={handleAudioTimeUpdate}
        onPlay={handleAudioPlay}
        onPause={handleAudioPause}
        onEnded={handleAudioEnded}
        onError={handleAudioError}
      />

      <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 max-w-full">
        {/* Transport controls */}
        <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
          {mode === "file" ? (
            <button
              type="button"
              onClick={() => handleSeekDelta(-15)}
              aria-label={labels.rewind15}
              title={labels.rewind15}
              className="w-8 h-8 rounded-full inline-flex items-center justify-center text-forestDark hover:bg-white/80 transition"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              disabled={!speechSupported || chunkIndex <= 0}
              onClick={() => {
                const target = Math.max(0, chunkIndex - 1);
                setChunkIndex(target);
                if (speechState === "playing") speakFromChunk(target, playbackRate);
              }}
              aria-label={labels.prevChunkBtn}
              title={labels.prevChunkBtn}
              className="w-8 h-8 rounded-full inline-flex items-center justify-center text-forestDark hover:bg-white/80 disabled:opacity-35 transition"
            >
              <SkipBack className="w-4 h-4" aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            disabled={isRecorderActive || (mode === "browser" && !speechSupported)}
            onClick={handleTogglePlay}
            aria-label={
              isActivePlaying
                ? labels.pauseBtn
                : isActivePaused
                ? labels.resumeBtn
                : labels.listenBtn
            }
            title={
              isRecorderActive
                ? labels.recorderBusyTitle
                : isActivePlaying
                ? labels.pauseBtn
                : isActivePaused
                ? labels.resumeBtn
                : labels.listenBtn
            }
            className="w-9 h-9 rounded-full bg-forest hover:bg-forestDark disabled:opacity-50 text-white inline-flex items-center justify-center shrink-0 shadow-sm transition"
          >
            {isActivePlaying ? (
              <Pause className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Play className="w-4 h-4 ml-0.5" aria-hidden="true" />
            )}
          </button>

          {mode === "file" ? (
            <button
              type="button"
              onClick={() => handleSeekDelta(15)}
              aria-label={labels.forward15}
              title={labels.forward15}
              className="w-8 h-8 rounded-full inline-flex items-center justify-center text-forestDark hover:bg-white/80 transition"
            >
              <RotateCw className="w-4 h-4" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              disabled={!speechSupported || chunkIndex >= chunks.length - 1}
              onClick={() => {
                const target = Math.min(chunks.length - 1, chunkIndex + 1);
                setChunkIndex(target);
                if (speechState === "playing") speakFromChunk(target, playbackRate);
              }}
              aria-label={labels.nextChunkBtn}
              title={labels.nextChunkBtn}
              className="w-8 h-8 rounded-full inline-flex items-center justify-center text-forestDark hover:bg-white/80 disabled:opacity-35 transition"
            >
              <SkipForward className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Center Warm-Paper progress capsule */}
        <div className="flex-1 min-w-0 rounded-xl sm:rounded-full bg-[#FFFDF7]/90 border border-line/80 px-2.5 sm:px-3.5 py-1.5">
          <div className="flex items-center justify-between gap-2 text-[10px] sm:text-[11px] leading-none">
            <span className="hidden sm:inline-flex items-center gap-1 text-forestDark font-medium min-w-0">
              <Volume2 className="w-3 h-3 text-forest shrink-0" aria-hidden="true" />
              <span className="truncate">{shortSourceLabel}</span>
            </span>

            {mode === "file" && activeTrack ? (
              <span className="tabular-nums text-inkSoft shrink-0 ml-auto">
                {formatClock(currentTime)} / {formatClock(duration)}
              </span>
            ) : speechSupported ? (
              <div className="inline-flex items-center gap-1.5 shrink-0 ml-auto">
                <span className="tabular-nums text-inkSoft">
                  {chunks.length > 0 ? `${chunkIndex + 1}/${chunks.length}` : "0/0"}
                </span>
                {speechState !== "idle" && (
                  <button
                    type="button"
                    onClick={() => stopBrowserSpeech(true)}
                    aria-label={labels.stopBtn}
                    title={labels.stopBtn}
                    className="w-4 h-4 rounded-full inline-flex items-center justify-center text-terra hover:bg-terraSoft/60 transition"
                  >
                    <Square className="w-2.5 h-2.5 fill-current" aria-hidden="true" />
                  </button>
                )}
              </div>
            ) : (
              <span className="text-inkSoft truncate ml-auto">
                {labels.browserUnsupportedShort}
              </span>
            )}
          </div>

          <div className="mt-1 flex items-center">
            {mode === "file" && activeTrack ? (
              <input
                type="range"
                min={0}
                max={Math.max(1, Math.floor(duration))}
                value={Math.floor(currentTime)}
                step={1}
                aria-label={labels.listenBtn}
                onChange={(e) => {
                  const target = Number(e.target.value);
                  if (audioRef.current && Number.isFinite(target)) {
                    audioRef.current.currentTime = target;
                    lastObservedTimeRef.current = target;
                    setCurrentTime(target);
                  }
                }}
                className="w-full h-3.5 accent-forest cursor-pointer"
              />
            ) : (
              <div
                aria-hidden="true"
                className="w-full h-1.5 rounded-full bg-line/70 overflow-hidden my-1"
              >
                <div
                  className="h-full rounded-full bg-forest transition-all duration-200"
                  style={{ width: `${speechSupported ? browserProgressPercent : 0}%` }}
                />
              </div>
            )}
          </div>
        </div>

        {/* Quick 1-tap playback mode cycle + Gear Settings */}
        <div ref={settingsContainerRef} className="relative flex items-center gap-0.5 sm:gap-1 shrink-0">
          <button
            type="button"
            onClick={() =>
              handlePlaybackModeChange(
                getNextPlaybackMode(effectivePlaybackMode, supportsAutoNext)
              )
            }
            aria-label={`${labels.playbackModeLabel}: ${currentModeOption.label}`}
            title={currentModeOption.title}
            className={`w-8 h-8 rounded-full inline-flex items-center justify-center transition ${
              effectivePlaybackMode === "loop-one"
                ? "bg-forest text-white shadow-sm"
                : effectivePlaybackMode === "auto-next"
                ? "bg-leafSoft text-forestDark hover:bg-leafSoft/80"
                : "text-inkSoft hover:bg-white/80 hover:text-forestDark"
            }`}
          >
            <CurrentModeIcon className="w-4 h-4" aria-hidden="true" />
          </button>

          <button
            ref={settingsTriggerRef}
            type="button"
            onClick={handleToggleSettings}
            aria-expanded={isSettingsOpen}
            aria-controls={settingsPanelId}
            aria-label={labels.settingsBtn}
            title={labels.settingsBtn}
            className={`w-8 h-8 rounded-full inline-flex items-center justify-center transition ${
              isSettingsOpen
                ? "bg-leafSoft text-forestDark"
                : "text-forestDark hover:bg-white/80"
            }`}
          >
            <Settings className="w-4 h-4" aria-hidden="true" />
          </button>

          {isSettingsOpen && (
            <>
              <div
                aria-hidden="true"
                onClick={(e) => {
                  stopBubble(e);
                  closeSettings(false);
                }}
                onTouchStart={stopBubble}
                onTouchEnd={stopBubble}
                className="fixed inset-0 z-40 bg-[#1E4028]/20 sm:hidden"
              />

              <div
                id={settingsPanelId}
                role="region"
                aria-label={labels.settingsBtn}
                onClick={stopBubble}
                onTouchStart={stopBubble}
                onTouchEnd={stopBubble}
                className={`fixed inset-x-0 bottom-0 z-50 rounded-t-2xl border-t border-line bg-[#FFFDF7] shadow-2xl p-4 space-y-3.5 max-h-[80vh] overflow-y-auto sm:absolute sm:inset-auto sm:right-0 sm:z-40 sm:w-72 sm:max-w-[calc(100vw-2rem)] sm:rounded-2xl sm:border sm:border-line sm:shadow-xl sm:p-3.5 ${
                  openUpward ? "sm:bottom-full sm:mb-2" : "sm:top-full sm:mt-2"
                }`}
              >
                <div className="sm:hidden flex justify-center -mt-1 pb-1">
                  <span className="w-9 h-1 rounded-full bg-line" aria-hidden="true" />
                </div>

                <div className="flex items-center justify-between gap-2 pb-2 border-b border-line/70">
                  <span className="text-xs font-semibold text-forestDark">
                    {labels.settingsBtn}
                  </span>
                  <button
                    type="button"
                    onClick={() => closeSettings(true)}
                    aria-label={labels.closeSettingsBtn}
                    className="inline-flex items-center justify-center w-7 h-7 rounded-lg text-inkSoft hover:text-forestDark hover:bg-[#F7ECD8]/60 transition"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>

                {/* 1. Voice source selection (priority order: Human -> TTS -> Browser) */}
                <div className="space-y-1.5">
                  <span className="block text-[11px] font-semibold text-inkSoft">
                    {labels.sourceSectionLabel}
                  </span>
                  <div
                    role="group"
                    aria-label={labels.sourceSectionLabel}
                    className="space-y-1"
                  >
                    {availableTracks.map((candidate) => {
                      const isSelected = mode === "file" && activeTrack?.url === candidate.url;
                      const primaryText =
                        candidate.sourceType === "human"
                          ? labels.sourceSwitchHuman
                          : labels.sourceSwitchPrepared;
                      const secondaryText =
                        candidate.voiceLabel ||
                        (candidate.sourceType === "human"
                          ? labels.sourceHuman
                          : candidate.sourceType === "cloned_voice"
                          ? labels.sourceCloned
                          : labels.sourceTts);
                      const nextPref: StoryAudioSourcePreference =
                        candidate.sourceType === "human" ? "auto" : "tts";

                      return (
                        <button
                          key={candidate.url}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => handleSelectSourcePreference(nextPref)}
                          className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border text-left text-xs transition ${
                            isSelected
                              ? "border-forest bg-leafSoft/60 text-forestDark font-semibold"
                              : "border-line bg-white text-ink hover:bg-[#F7ECD8]/50"
                          }`}
                        >
                          <span className="min-w-0">
                            <span className="block truncate">{primaryText}</span>
                            {secondaryText && secondaryText !== primaryText ? (
                              <span className="block text-[10px] text-inkSoft font-normal truncate">
                                {secondaryText}
                              </span>
                            ) : null}
                          </span>
                          {isSelected && (
                            <Check className="w-3.5 h-3.5 text-forest shrink-0" aria-hidden="true" />
                          )}
                        </button>
                      );
                    })}

                    <button
                      type="button"
                      disabled={!speechSupported}
                      aria-pressed={mode === "browser"}
                      onClick={() => handleSelectSourcePreference("browser_tts")}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border text-left text-xs transition disabled:opacity-50 ${
                        mode === "browser"
                          ? "border-forest bg-leafSoft/60 text-forestDark font-semibold"
                          : "border-line bg-white text-ink hover:bg-[#F7ECD8]/50"
                      }`}
                    >
                      <span className="min-w-0">
                        <span className="block truncate">{labels.modeBrowserBtn}</span>
                        <span className="block text-[10px] text-inkSoft font-normal truncate">
                          {speechSupported ? labels.sourceBrowser : labels.browserUnsupportedNotice}
                        </span>
                      </span>
                      {mode === "browser" && (
                        <Check className="w-3.5 h-3.5 text-forest shrink-0" aria-hidden="true" />
                      )}
                    </button>
                  </div>

                  {mode === "browser" && speechSupported && matchingVoices.length > 0 && (
                    <label className="block pt-1 space-y-1">
                      <span className="block text-[10px] font-medium text-inkSoft">
                        {labels.voiceLabel}
                      </span>
                      <select
                        value={selectedVoiceName}
                        onChange={(e) => {
                          const nextVoice = e.target.value;
                          selectedVoiceNameRef.current = nextVoice;
                          setSelectedVoiceName(nextVoice);
                          if (speechState === "playing") {
                            setTimeout(() => speakFromChunk(chunkIndex, playbackRate), 0);
                          }
                        }}
                        className="w-full min-h-[32px] rounded-lg border border-line bg-white px-2 py-1 text-[11px] text-forestDark"
                      >
                        {matchingVoices.map((v) => (
                          <option key={`${v.name}-${v.lang}`} value={v.name}>
                            {v.name} ({v.lang})
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>

                {/* 2. Playback speed */}
                <div className="space-y-1.5">
                  <span className="block text-[11px] font-semibold text-inkSoft">
                    {labels.speedLabel}
                  </span>
                  <div
                    role="group"
                    aria-label={labels.speedLabel}
                    className="flex flex-wrap gap-1"
                  >
                    {speedOptions.map((rate) => {
                      const active = playbackRate === rate;
                      return (
                        <button
                          key={rate}
                          type="button"
                          aria-pressed={active}
                          onClick={() => handleRateChange(rate)}
                          className={`min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
                            active
                              ? "bg-forest text-white border-forest shadow-sm"
                              : "bg-white text-forestDark border-line hover:bg-[#F7ECD8]/60"
                          }`}
                        >
                          {rate}×
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 3. End-of-chapter playback mode */}
                <div className="space-y-1.5">
                  <span className="block text-[11px] font-semibold text-inkSoft">
                    {labels.playbackModeLabel}
                  </span>
                  <div
                    role="group"
                    aria-label={labels.playbackModeLabel}
                    className="grid grid-cols-1 gap-1"
                  >
                    {playbackModeOptions.map(({ id, label, title, Icon }) => {
                      const active = effectivePlaybackMode === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          aria-pressed={active}
                          title={title}
                          onClick={() => handlePlaybackModeChange(id)}
                          className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-xs transition ${
                            active
                              ? "bg-forest text-white border-forest font-semibold shadow-sm"
                              : "bg-white text-forestDark border-line hover:bg-[#F7ECD8]/60 font-medium"
                          }`}
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>{label}</span>
                          </span>
                          {active && <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 4. Publisher unpublish action (only for allowlisted publishers on human tracks) */}
                {canUnpublishHuman &&
                  mode === "file" &&
                  activeTrack?.isPublishedHuman &&
                  onUnpublishHuman && (
                    <div className="pt-2 border-t border-line/70">
                      {confirmUnpublish ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isUnpublishing}
                            onClick={() => {
                              setConfirmUnpublish(false);
                              closeSettings(false);
                              onUnpublishHuman();
                            }}
                            className="flex-1 min-h-[32px] text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-terra text-white hover:opacity-90 disabled:opacity-50"
                          >
                            {isUnpublishing ? labels.unpublishingBtn : labels.unpublishConfirmBtn}
                          </button>
                          <button
                            type="button"
                            disabled={isUnpublishing}
                            onClick={() => setConfirmUnpublish(false)}
                            className="min-h-[32px] text-[11px] font-medium px-2.5 py-1 rounded-lg border border-line bg-white text-inkSoft hover:text-ink"
                          >
                            {labels.unpublishCancelBtn}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={isUnpublishing}
                          onClick={() => setConfirmUnpublish(true)}
                          className="w-full inline-flex items-center justify-center gap-1.5 min-h-[32px] text-[11px] font-semibold text-terra border border-terra/30 rounded-lg hover:bg-terraSoft/40 px-2.5 py-1 disabled:opacity-50 transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{isUnpublishing ? labels.unpublishingBtn : labels.unpublishBtn}</span>
                        </button>
                      )}
                    </div>
                  )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
