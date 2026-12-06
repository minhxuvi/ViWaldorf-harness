"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play, RotateCcw, RotateCw, Square, Trash2, Volume2 } from "lucide-react";
import { RepoLanguage } from "@/lib/repoStoryLoader";
import { ResolvedSceneAudio } from "@/lib/storyAudio";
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
  canUnpublishHuman = false,
  isUnpublishing = false,
  onUnpublishHuman,
  isRecorderActive,
  onAutoNext,
  hasNext = false,
  labels,
}: StoryAudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const autoPlayNextRef = useRef<boolean>(false);
  const lastSavedAtRef = useRef<number>(0);

  const availableTracks = useMemo(() => {
    const raw = tracks && tracks.length > 0 ? tracks : track ? [track] : [];
    const playable = raw.filter(canBrowserPlayTrack);
    return playable.length > 0 ? playable : raw;
  }, [tracks, track]);

  const tracksSignature = useMemo(
    () => availableTracks.map((item) => item.url).join("|"),
    [availableTracks]
  );

  const [selectedTrackIndex, setSelectedTrackIndex] = useState(0);
  const [mode, setMode] = useState<"file" | "browser">(
    availableTracks.length > 0 ? "file" : "browser"
  );
  const [isPlayingFile, setIsPlayingFile] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(availableTracks[0]?.durationSeconds || 0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [autoNext, setAutoNext] = useState(true);
  const [confirmUnpublish, setConfirmUnpublish] = useState(false);

  // Browser Web Speech fallback state
  const [speechSupported, setSpeechSupported] = useState(false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceName, setSelectedVoiceName] = useState<string>("");
  const [speechState, setSpeechState] = useState<"idle" | "playing" | "paused">("idle");
  const [chunkIndex, setChunkIndex] = useState(0);
  const speechTokenRef = useRef(0);

  const activeTrack =
    availableTracks[selectedTrackIndex] || availableTracks[0] || null;

  const posStorageKey = `viwaldorf_audio_pos_v1:${storyId}:${lang}:${sceneId}:${activeTrack?.sourceType || "none"}`;
  const chunks = useMemo(() => splitTextForSpeech(text, lang), [text, lang]);

  // Reset to default (human-first) track when available tracks or scene change
  useEffect(() => {
    setSelectedTrackIndex(0);
    setMode(availableTracks.length > 0 ? "file" : "browser");
    setCurrentTime(0);
    setDuration(availableTracks[0]?.durationSeconds || 0);
    setIsPlayingFile(false);
    setConfirmUnpublish(false);
  }, [tracksSignature, sceneId, lang, availableTracks]);

  // Update duration & reset playback position when switching between human and prepared tracks
  useEffect(() => {
    setCurrentTime(0);
    setDuration(activeTrack?.durationSeconds || 0);
    setIsPlayingFile(false);
    setConfirmUnpublish(false);
  }, [activeTrack?.url, activeTrack?.durationSeconds]);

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

  const stopBrowserSpeech = useCallback(() => {
    speechTokenRef.current += 1;
    setSpeechState("idle");
    if (
      typeof window !== "undefined" &&
      "speechSynthesis" in window &&
      window.speechSynthesis &&
      typeof window.speechSynthesis.cancel === "function"
    ) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore.
      }
    }
  }, []);

  // Stop speech when scene or language changes
  useEffect(() => {
    stopBrowserSpeech();
    setChunkIndex(0);
    return () => {
      stopBrowserSpeech();
    };
  }, [sceneId, lang, stopBrowserSpeech]);

  // Pause story playback immediately whenever the user starts voice recording
  useEffect(() => {
    if (!isRecorderActive) return;
    if (audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
    }
    if (speechState !== "idle") {
      stopBrowserSpeech();
    }
  }, [isRecorderActive, speechState, stopBrowserSpeech]);

  const speakFromChunk = useCallback(
    (startIdx: number, rate: number) => {
      if (!speechSupported || chunks.length === 0) return;

      speechTokenRef.current += 1;
      const token = speechTokenRef.current;

      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore.
      }

      setSpeechState("playing");

      const runNext = (idx: number) => {
        if (token !== speechTokenRef.current) return;
        if (idx >= chunks.length) {
          setSpeechState("idle");
          setChunkIndex(0);
          if (autoNext && hasNext && onAutoNext) {
            autoPlayNextRef.current = true;
            onAutoNext();
          }
          return;
        }

        setChunkIndex(idx);
        const utter = new SpeechSynthesisUtterance(chunks[idx]);
        const chosenVoice =
          voices.find((v) => v.name === selectedVoiceName) ||
          pickPreferredSpeechVoice(voices, lang);
        utter.lang = chosenVoice?.lang || getSpeechLangTag(lang);
        if (chosenVoice) utter.voice = chosenVoice;
        utter.rate = rate;

        utter.onend = () => {
          if (token !== speechTokenRef.current) return;
          runNext(idx + 1);
        };
        utter.onerror = () => {
          if (token !== speechTokenRef.current) return;
          setSpeechState("idle");
        };

        try {
          window.speechSynthesis.speak(utter);
        } catch {
          setSpeechState("idle");
        }
      };

      runNext(Math.max(0, startIdx));
    },
    [speechSupported, chunks, autoNext, hasNext, onAutoNext, voices, selectedVoiceName, lang]
  );

  // Auto-start next chapter if triggered by autoNext
  useEffect(() => {
    if (!autoPlayNextRef.current || isRecorderActive) return;
    autoPlayNextRef.current = false;
    if (activeTrack && mode === "file" && audioRef.current) {
      audioRef.current.play().catch(() => {
        // Ignore autoplay restriction.
      });
    } else if (speechSupported && chunks.length > 0) {
      speakFromChunk(0, playbackRate);
    }
  }, [
    sceneId,
    activeTrack,
    mode,
    isRecorderActive,
    speechSupported,
    chunks.length,
    playbackRate,
    speakFromChunk,
  ]);

  // Update Media Session metadata for file audio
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
        if (!isRecorderActive) void audioRef.current?.play();
      });
      navigator.mediaSession.setActionHandler("pause", () => {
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
    } catch {
      // Ignore unsupported MediaSession actions.
    }
  }, [sceneTitle, storyTitle, activeTrack?.voiceLabel, isRecorderActive]);

  const handleTogglePlay = () => {
    if (isRecorderActive) return;

    if (mode === "file" && activeTrack && audioRef.current) {
      if (audioRef.current.paused) {
        audioRef.current.playbackRate = playbackRate;
        void audioRef.current.play().catch(() => {});
      } else {
        audioRef.current.pause();
      }
      return;
    }

    if (!speechSupported || chunks.length === 0) return;

    if (speechState === "playing") {
      try {
        window.speechSynthesis.pause();
        setSpeechState("paused");
      } catch {
        stopBrowserSpeech();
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
    setCurrentTime(next);
  };

  const handleRateChange = (nextRate: number) => {
    setPlaybackRate(nextRate);
    if (audioRef.current) {
      audioRef.current.playbackRate = nextRate;
    }
    if (mode === "browser" && speechState === "playing") {
      speakFromChunk(chunkIndex, nextRate);
    }
  };

  const handleSelectTrack = (index: number) => {
    if (index < 0 || index >= availableTracks.length) return;
    stopBrowserSpeech();
    if (audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
    }
    setSelectedTrackIndex(index);
    setMode("file");
  };

  const handleSwitchMode = () => {
    if (!activeTrack) return;
    if (mode === "file") {
      if (audioRef.current && !audioRef.current.paused) audioRef.current.pause();
      setMode("browser");
    } else {
      stopBrowserSpeech();
      setMode("file");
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

  return (
    <div
      onClick={stopBubble}
      onTouchStart={stopBubble}
      onTouchEnd={stopBubble}
      className="rounded-xl border border-line bg-[#F7ECD8]/65 px-3.5 py-2.5 space-y-2 cursor-default"
      data-story-audio-player
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            disabled={isRecorderActive || (mode === "browser" && !speechSupported)}
            onClick={handleTogglePlay}
            title={isRecorderActive ? labels.recorderBusyTitle : undefined}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-forest hover:bg-forestDark disabled:opacity-50 text-white text-xs font-semibold transition flex-shrink-0"
          >
            {isActivePlaying ? (
              <>
                <Pause className="w-3.5 h-3.5" />
                <span>{labels.pauseBtn}</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" />
                <span>{isActivePaused ? labels.resumeBtn : labels.listenBtn}</span>
              </>
            )}
          </button>

          <div className="min-w-0">
            <div className="inline-flex items-center gap-1 text-[11px] font-medium text-forestDark truncate">
              <Volume2 className="w-3.5 h-3.5 text-forest flex-shrink-0" />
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
                    className={`text-[11px] font-medium px-2 py-0.5 rounded-md border transition ${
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
                  if (audioRef.current && !audioRef.current.paused) audioRef.current.pause();
                  setMode("browser");
                }}
                aria-pressed={mode === "browser"}
                className={`text-[11px] font-medium px-2 py-0.5 rounded-md border transition ${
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
                className="text-[11px] font-medium text-forest hover:underline px-1.5 py-0.5"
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
                    className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-terra text-white hover:opacity-90 disabled:opacity-50"
                  >
                    {isUnpublishing ? labels.unpublishingBtn : labels.unpublishConfirmBtn}
                  </button>
                  <button
                    type="button"
                    disabled={isUnpublishing}
                    onClick={() => setConfirmUnpublish(false)}
                    className="text-[11px] font-medium px-1.5 py-0.5 rounded-md border border-line bg-white text-inkSoft hover:text-ink"
                  >
                    {labels.unpublishCancelBtn}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={isUnpublishing}
                  onClick={() => setConfirmUnpublish(true)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-terra hover:underline px-1.5 py-0.5 disabled:opacity-50"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>{isUnpublishing ? labels.unpublishingBtn : labels.unpublishBtn}</span>
                </button>
              )
            )}
        </div>
      </div>

      {mode === "file" && activeTrack ? (
        <div className="space-y-1.5">
          <audio
            key={activeTrack.url}
            ref={audioRef}
            preload="metadata"
            src={activeTrack.url}
            onLoadedMetadata={() => {
              const audio = audioRef.current;
              if (!audio) return;
              if (Number.isFinite(audio.duration) && audio.duration > 0) {
                setDuration(audio.duration);
              }
              const saved = readLocalJson<{ time?: number }>(posStorageKey);
              if (
                saved &&
                typeof saved.time === "number" &&
                saved.time > 2 &&
                saved.time < (audio.duration || Infinity) - 3
              ) {
                audio.currentTime = saved.time;
                setCurrentTime(saved.time);
              }
              audio.playbackRate = playbackRate;
            }}
            onTimeUpdate={() => {
              const audio = audioRef.current;
              if (!audio) return;
              setCurrentTime(audio.currentTime || 0);
              const now = Date.now();
              if (now - lastSavedAtRef.current > 2000 && audio.currentTime >= 2) {
                lastSavedAtRef.current = now;
                writeLocalJson(posStorageKey, { time: Math.floor(audio.currentTime) });
              }
            }}
            onPlay={() => {
              setIsPlayingFile(true);
              syncMediaSession();
            }}
            onPause={() => {
              setIsPlayingFile(false);
              if (audioRef.current && audioRef.current.currentTime >= 2) {
                writeLocalJson(posStorageKey, {
                  time: Math.floor(audioRef.current.currentTime),
                });
              }
            }}
            onEnded={() => {
              setIsPlayingFile(false);
              setCurrentTime(0);
              try {
                window.localStorage.removeItem(posStorageKey);
              } catch {
                // Ignore.
              }
              if (autoNext && hasNext && onAutoNext) {
                autoPlayNextRef.current = true;
                onAutoNext();
              }
            }}
          />

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleSeekDelta(-15)}
              aria-label={labels.rewind15}
              title={labels.rewind15}
              className="p-1 rounded-md border border-line bg-white/80 hover:bg-white text-forestDark text-[11px] font-semibold inline-flex items-center gap-0.5"
            >
              <RotateCcw className="w-3 h-3" />
              <span>15s</span>
            </button>

            <span className="text-[11px] tabular-nums text-inkSoft w-10 text-center">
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
                  setCurrentTime(target);
                }
              }}
              className="flex-1 min-w-0 accent-forest cursor-pointer"
            />

            <span className="text-[11px] tabular-nums text-inkSoft w-10 text-center">
              {formatClock(duration)}
            </span>

            <button
              type="button"
              onClick={() => handleSeekDelta(15)}
              aria-label={labels.forward15}
              title={labels.forward15}
              className="p-1 rounded-md border border-line bg-white/80 hover:bg-white text-forestDark text-[11px] font-semibold inline-flex items-center gap-0.5"
            >
              <span>15s</span>
              <RotateCw className="w-3 h-3" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-inkSoft">
            <label className="inline-flex items-center gap-1.5">
              <span>{labels.speedLabel}</span>
              <select
                value={playbackRate}
                onChange={(e) => handleRateChange(Number(e.target.value) || 1)}
                className="rounded border border-line bg-white px-1.5 py-0.5 text-[11px] text-forestDark"
              >
                <option value={0.85}>0.85×</option>
                <option value={1}>1×</option>
                <option value={1.15}>1.15×</option>
                <option value={1.25}>1.25×</option>
                <option value={1.5}>1.5×</option>
              </select>
            </label>

            {hasNext && onAutoNext && (
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoNext}
                  onChange={(e) => setAutoNext(e.target.checked)}
                  className="accent-forest"
                />
                <span>{labels.autoNextLabel}</span>
              </label>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-1.5">
          <p className="text-[11px] text-inkSoft leading-relaxed">
            {speechSupported ? labels.browserFallbackNotice : labels.browserUnsupportedNotice}
          </p>

          {speechSupported && (
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-inkSoft">
              <button
                type="button"
                disabled={chunkIndex <= 0}
                onClick={() => {
                  const target = Math.max(0, chunkIndex - 1);
                  setChunkIndex(target);
                  if (speechState === "playing") speakFromChunk(target, playbackRate);
                }}
                className="px-2 py-0.5 rounded border border-line bg-white/80 hover:bg-white disabled:opacity-40 text-forestDark"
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
                className="px-2 py-0.5 rounded border border-line bg-white/80 hover:bg-white disabled:opacity-40 text-forestDark"
              >
                {labels.nextChunkBtn}
              </button>

              {speechState !== "idle" && (
                <button
                  type="button"
                  onClick={stopBrowserSpeech}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-line bg-white/80 hover:bg-white text-terra"
                >
                  <Square className="w-2.5 h-2.5" />
                  <span>{labels.stopBtn}</span>
                </button>
              )}

              {chunks.length > 0 && (
                <span className="tabular-nums">
                  {labels.chunkProgressTemplate
                    .replace("{current}", String(chunkIndex + 1))
                    .replace("{total}", String(chunks.length))}
                </span>
              )}

              <label className="inline-flex items-center gap-1">
                <span>{labels.speedLabel}</span>
                <select
                  value={playbackRate}
                  onChange={(e) => handleRateChange(Number(e.target.value) || 1)}
                  className="rounded border border-line bg-white px-1.5 py-0.5 text-[11px] text-forestDark"
                >
                  <option value={0.85}>0.85×</option>
                  <option value={1}>1×</option>
                  <option value={1.15}>1.15×</option>
                  <option value={1.25}>1.25×</option>
                </select>
              </label>

              {matchingVoices.length > 0 && (
                <label className="inline-flex items-center gap-1 max-w-full">
                  <span>{labels.voiceLabel}</span>
                  <select
                    value={selectedVoiceName}
                    onChange={(e) => {
                      setSelectedVoiceName(e.target.value);
                      if (speechState === "playing") {
                        setTimeout(() => speakFromChunk(chunkIndex, playbackRate), 0);
                      }
                    }}
                    className="rounded border border-line bg-white px-1.5 py-0.5 text-[11px] text-forestDark max-w-[170px]"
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
          )}
        </div>
      )}
    </div>
  );
}
