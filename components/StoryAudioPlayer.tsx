"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRightToLine,
  Pause,
  Play,
  Repeat1,
  RotateCcw,
  RotateCw,
  SkipForward,
  Square,
  Trash2,
  Volume2,
} from "lucide-react";
import { RepoLanguage } from "@/lib/repoStoryLoader";
import {
  LEGACY_AUDIO_AUTO_NEXT_STORAGE_KEY,
  resolveAudioEndAction,
  resolveEffectivePlaybackMode,
  resolveInitialPlaybackMode,
  ResolvedSceneAudio,
  STORY_AUDIO_PLAYBACK_MODE_STORAGE_KEY,
  StoryAudioPlaybackMode,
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

  const availableTracks = useMemo(() => {
    const raw = tracks && tracks.length > 0 ? tracks : track ? [track] : [];
    const playable = raw.filter(canBrowserPlayTrack);
    return playable.length > 0 ? playable : raw;
  }, [tracks, track]);

  const nextPlayableTrack = useMemo(() => {
    if (!nextTracks || nextTracks.length === 0) return null;
    const playable = nextTracks.filter(canBrowserPlayTrack);
    return playable[0] || nextTracks[0] || null;
  }, [nextTracks]);

  const tracksSignature = useMemo(
    () => availableTracks.map((item) => item.url).join("|"),
    [availableTracks]
  );

  const trackSelectionKey = `${sceneId}:${lang}:${tracksSignature}`;
  const [trackSelection, setTrackSelection] = useState<{
    key: string;
    index: number;
  }>({ key: "", index: 0 });
  const selectedTrackIndex =
    trackSelection.key === trackSelectionKey ? trackSelection.index : 0;

  // Derive mode synchronously (zero 1-render lag when crossing between file & browser chapters)
  const [preferBrowserMode, setPreferBrowserMode] = useState(false);
  const mode: "file" | "browser" =
    availableTracks.length > 0 && !preferBrowserMode ? "file" : "browser";

  const [isPlayingFile, setIsPlayingFile] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(availableTracks[0]?.durationSeconds || 0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [playbackMode, setPlaybackMode] = useState<StoryAudioPlaybackMode>("auto-next");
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

  const activeTrack =
    availableTracks[selectedTrackIndex] || availableTracks[0] || null;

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
  const preferBrowserModeRef = useRef(preferBrowserMode);
  preferBrowserModeRef.current = preferBrowserMode;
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
      const nextTrack = !preferBrowserModeRef.current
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

  const handleSelectTrack = (index: number) => {
    if (index < 0 || index >= availableTracks.length) return;
    retryPlayOnCanPlayUrlRef.current = null;
    pendingAutoPlayRef.current = null;
    stopBrowserSpeech(true);
    if (audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
    }
    setPreferBrowserMode(false);
    setTrackSelection({ key: trackSelectionKey, index });
  };

  const handleSwitchMode = () => {
    if (!activeTrack) return;
    retryPlayOnCanPlayUrlRef.current = null;
    pendingAutoPlayRef.current = null;
    if (mode === "file") {
      if (audioRef.current && !audioRef.current.paused) audioRef.current.pause();
      setPreferBrowserMode(true);
    } else {
      stopBrowserSpeech(true);
      setPreferBrowserMode(false);
    }
  };

  const sourceBadgeText = useMemo(() => {
    if (mode === "browser" || !activeTrack) {
      return labels.sourceBrowser;
    }
    const base =
      activeTrack.sourceType === "human"
        ? labels.sourceHuman
        : activeTrack.sourceType === "cloned_voice"
        ? labels.sourceCloned
        : labels.sourceTts;
    return activeTrack.voiceLabel ? `${base} · ${activeTrack.voiceLabel}` : base;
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

  const renderPlaybackModeControl = () => (
    <div
      role="group"
      aria-label={labels.playbackModeLabel}
      className="inline-flex flex-wrap items-center gap-0.5 rounded-lg border border-line bg-white/85 p-0.5 max-w-full"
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
            className={`inline-flex items-center gap-1 min-h-[32px] sm:min-h-[28px] px-2 sm:px-2.5 py-1 rounded-md text-[11px] font-semibold transition ${
              active
                ? "bg-forest text-white shadow-sm"
                : "text-forestDark hover:bg-[#F7ECD8]/75"
            }`}
          >
            <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );

  return (
    <div
      onClick={stopBubble}
      onTouchStart={stopBubble}
      onTouchEnd={stopBubble}
      className="rounded-xl border border-line bg-[#F7ECD8]/65 px-3.5 py-3 space-y-2.5 cursor-default"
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

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0 max-w-full">
          <button
            type="button"
            disabled={isRecorderActive || (mode === "browser" && !speechSupported)}
            onClick={handleTogglePlay}
            title={isRecorderActive ? labels.recorderBusyTitle : undefined}
            className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1.5 rounded-lg bg-forest hover:bg-forestDark disabled:opacity-50 text-white text-xs font-semibold transition flex-shrink-0"
          >
            {isActivePlaying ? (
              <>
                <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{labels.pauseBtn}</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isActivePaused ? labels.resumeBtn : labels.listenBtn}</span>
              </>
            )}
          </button>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1 text-[11px] font-medium text-forestDark min-w-0">
              <Volume2 className="w-3.5 h-3.5 text-forest flex-shrink-0" aria-hidden="true" />
              <span className="truncate">{sourceBadgeText}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {availableTracks.length > 1 ? (
            <div className="inline-flex flex-wrap items-center gap-1">
              {availableTracks.map((candidate, idx) => {
                const isSelected = mode === "file" && selectedTrackIndex === idx;
                const buttonText =
                  candidate.sourceType === "human"
                    ? labels.sourceSwitchHuman
                    : labels.sourceSwitchPrepared;
                return (
                  <button
                    key={candidate.url}
                    type="button"
                    onClick={() => handleSelectTrack(idx)}
                    aria-pressed={isSelected}
                    className={`min-h-[28px] text-[11px] font-medium px-2 py-1 rounded-md border transition ${
                      isSelected
                        ? "bg-forest text-white border-forest"
                        : "bg-white/80 text-forestDark border-line hover:bg-white"
                    }`}
                  >
                    {buttonText}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  retryPlayOnCanPlayUrlRef.current = null;
                  pendingAutoPlayRef.current = null;
                  if (audioRef.current && !audioRef.current.paused) audioRef.current.pause();
                  setPreferBrowserMode(true);
                }}
                aria-pressed={mode === "browser"}
                className={`min-h-[28px] text-[11px] font-medium px-2 py-1 rounded-md border transition ${
                  mode === "browser"
                    ? "bg-forest text-white border-forest"
                    : "bg-white/80 text-forestDark border-line hover:bg-white"
                }`}
              >
                {labels.modeBrowserBtn}
              </button>
            </div>
          ) : (
            activeTrack && (
              <button
                type="button"
                onClick={handleSwitchMode}
                className="min-h-[28px] text-[11px] font-medium text-forest hover:underline px-1.5 py-1"
              >
                {mode === "file" ? labels.modeBrowserBtn : labels.modeFileBtn}
              </button>
            )
          )}

          {canUnpublishHuman &&
            mode === "file" &&
            activeTrack?.isPublishedHuman &&
            onUnpublishHuman && (
              confirmUnpublish ? (
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    disabled={isUnpublishing}
                    onClick={() => {
                      setConfirmUnpublish(false);
                      onUnpublishHuman();
                    }}
                    className="min-h-[28px] text-[11px] font-semibold px-2 py-1 rounded-md bg-terra text-white hover:opacity-90 disabled:opacity-50"
                  >
                    {isUnpublishing ? labels.unpublishingBtn : labels.unpublishConfirmBtn}
                  </button>
                  <button
                    type="button"
                    disabled={isUnpublishing}
                    onClick={() => setConfirmUnpublish(false)}
                    className="min-h-[28px] text-[11px] font-medium px-2 py-1 rounded-md border border-line bg-white text-inkSoft hover:text-ink"
                  >
                    {labels.unpublishCancelBtn}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={isUnpublishing}
                  onClick={() => setConfirmUnpublish(true)}
                  className="inline-flex items-center gap-1 min-h-[28px] text-[11px] font-medium text-terra hover:underline px-1.5 py-1 disabled:opacity-50"
                >
                  <Trash2 className="w-3 h-3" aria-hidden="true" />
                  <span>{isUnpublishing ? labels.unpublishingBtn : labels.unpublishBtn}</span>
                </button>
              )
            )}
        </div>
      </div>

      {mode === "file" && activeTrack ? (
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => handleSeekDelta(-15)}
              aria-label={labels.rewind15}
              title={labels.rewind15}
              className="min-h-[32px] sm:min-h-[28px] px-1.5 sm:px-2 py-1 rounded-md border border-line bg-white/80 hover:bg-white text-forestDark text-[11px] font-semibold inline-flex items-center gap-0.5 shrink-0"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              <span>15s</span>
            </button>

            <span className="text-[11px] tabular-nums text-inkSoft min-w-[2.5rem] text-center shrink-0">
              {formatClock(currentTime)}
            </span>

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
              className="flex-1 min-w-0 h-5 accent-forest cursor-pointer"
            />

            <span className="text-[11px] tabular-nums text-inkSoft min-w-[2.5rem] text-center shrink-0">
              {formatClock(duration)}
            </span>

            <button
              type="button"
              onClick={() => handleSeekDelta(15)}
              aria-label={labels.forward15}
              title={labels.forward15}
              className="min-h-[32px] sm:min-h-[28px] px-1.5 sm:px-2 py-1 rounded-md border border-line bg-white/80 hover:bg-white text-forestDark text-[11px] font-semibold inline-flex items-center gap-0.5 shrink-0"
            >
              <span>15s</span>
              <RotateCw className="w-3 h-3" aria-hidden="true" />
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px] text-inkSoft">
            {renderPlaybackModeControl()}

            <label className="inline-flex items-center gap-1.5 shrink-0">
              <span>{labels.speedLabel}</span>
              <select
                value={playbackRate}
                onChange={(e) => handleRateChange(Number(e.target.value) || 1)}
                className="min-h-[32px] sm:min-h-[28px] rounded-md border border-line bg-white px-2 py-1 text-[11px] font-medium text-forestDark"
              >
                <option value={0.85}>0.85×</option>
                <option value={1}>1×</option>
                <option value={1.15}>1.15×</option>
                <option value={1.25}>1.25×</option>
                <option value={1.5}>1.5×</option>
              </select>
            </label>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <p className="text-[11px] text-inkSoft leading-relaxed">
            {speechSupported ? labels.browserFallbackNotice : labels.browserUnsupportedNotice}
          </p>

          {speechSupported && (
            <div className="space-y-2 text-[11px] text-inkSoft">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={chunkIndex <= 0}
                  onClick={() => {
                    const target = Math.max(0, chunkIndex - 1);
                    setChunkIndex(target);
                    if (speechState === "playing") speakFromChunk(target, playbackRate);
                  }}
                  className="min-h-[32px] sm:min-h-[28px] px-2.5 py-1 rounded-md border border-line bg-white/80 hover:bg-white disabled:opacity-40 text-forestDark font-medium"
                >
                  {labels.prevChunkBtn}
                </button>

                <button
                  type="button"
                  disabled={chunkIndex >= chunks.length - 1}
                  onClick={() => {
                    const target = Math.min(chunks.length - 1, chunkIndex + 1);
                    setChunkIndex(target);
                    if (speechState === "playing") speakFromChunk(target, playbackRate);
                  }}
                  className="min-h-[32px] sm:min-h-[28px] px-2.5 py-1 rounded-md border border-line bg-white/80 hover:bg-white disabled:opacity-40 text-forestDark font-medium"
                >
                  {labels.nextChunkBtn}
                </button>

                {speechState !== "idle" && (
                  <button
                    type="button"
                    onClick={() => stopBrowserSpeech(true)}
                    className="inline-flex items-center gap-1 min-h-[32px] sm:min-h-[28px] px-2.5 py-1 rounded-md border border-line bg-white/80 hover:bg-white text-terra font-medium"
                  >
                    <Square className="w-2.5 h-2.5" aria-hidden="true" />
                    <span>{labels.stopBtn}</span>
                  </button>
                )}

                {chunks.length > 0 && (
                  <span className="tabular-nums px-1">
                    {labels.chunkProgressTemplate
                      .replace("{current}", String(chunkIndex + 1))
                      .replace("{total}", String(chunks.length))}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                {renderPlaybackModeControl()}

                <div className="flex flex-wrap items-center gap-2 max-w-full">
                  <label className="inline-flex items-center gap-1.5 shrink-0">
                    <span>{labels.speedLabel}</span>
                    <select
                      value={playbackRate}
                      onChange={(e) => handleRateChange(Number(e.target.value) || 1)}
                      className="min-h-[32px] sm:min-h-[28px] rounded-md border border-line bg-white px-2 py-1 text-[11px] font-medium text-forestDark"
                    >
                      <option value={0.85}>0.85×</option>
                      <option value={1}>1×</option>
                      <option value={1.15}>1.15×</option>
                      <option value={1.25}>1.25×</option>
                    </select>
                  </label>

                  {matchingVoices.length > 0 && (
                    <label className="inline-flex items-center gap-1.5 max-w-full min-w-0">
                      <span className="shrink-0">{labels.voiceLabel}</span>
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
                        className="min-h-[32px] sm:min-h-[28px] rounded-md border border-line bg-white px-2 py-1 text-[11px] text-forestDark min-w-0 max-w-[170px]"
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
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
