"use client";

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { BookOpen, CheckCircle2, ChevronDown, ChevronUp, X } from "lucide-react";
import type { Language, translations } from "@/lib/i18n";
import { getStoryRegistryById } from "@/lib/storyRegistry";
import {
  AGE_FILTER_OPTIONS,
  type AgeFilterId,
  filterStoriesByAge,
  splitStoryTitle,
} from "@/lib/storyAgeFilter";
import type { WaldorfStory } from "@/lib/types";

export type StoryPickerCopy = (typeof translations)["vi"]["story"]["picker"];

interface StoryPickerPopoverProps {
  stories: WaldorfStory[];
  activeStoryId: string;
  activeAgeFilter: AgeFilterId;
  onAgeFilterChange: (next: AgeFilterId) => void;
  onSelectStory: (storyId: string) => void;
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
  lang: Language;
  selectStoryLabel: string;
  chaptersCountSuffix: string;
  copy: StoryPickerCopy;
  containerRef: React.RefObject<HTMLDivElement | null>;
}

function getLocalizedFullTitle(story: WaldorfStory, lang: Language): string {
  if (lang === "en" && story.titleEn) {
    return story.titleEn;
  }
  return story.title;
}

function formatUnitCount(
  story: WaldorfStory,
  lang: Language
): string {
  const count = story.books?.length || 0;
  if (count <= 0) return "";
  const registryEntry = getStoryRegistryById(story.id);
  const unit = registryEntry?.unitLabel[lang] || (lang === "en" ? "Book" : lang === "zh" ? "卷" : "Quyển");
  if (lang === "en") {
    const plural = count === 1 ? unit : `${unit}s`;
    return `${count} ${plural}`;
  }
  if (lang === "zh") {
    return `${count}${unit}`;
  }
  return `${count} ${unit}`;
}

export function StoryPickerPopover({
  stories,
  activeStoryId,
  activeAgeFilter,
  onAgeFilterChange,
  onSelectStory,
  isOpen,
  onToggle,
  onClose,
  lang,
  selectStoryLabel,
  chaptersCountSuffix,
  copy,
  containerRef,
}: StoryPickerPopoverProps) {
  const panelId = useId();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const [alignRight, setAlignRight] = useState(false);

  const activeStory = useMemo(
    () => stories.find((s) => s.id === activeStoryId) || stories[0],
    [stories, activeStoryId]
  );

  const activeFullTitle = activeStory ? getLocalizedFullTitle(activeStory, lang) : selectStoryLabel;
  const { mainTitle: shortActiveTitle } = useMemo(
    () => splitStoryTitle(activeFullTitle),
    [activeFullTitle]
  );

  const filteredStories = useMemo(
    () => filterStoriesByAge(stories, activeAgeFilter),
    [stories, activeAgeFilter]
  );

  const ageCounts = useMemo(() => {
    const counts = new Map<AgeFilterId, number>();
    for (const opt of AGE_FILTER_OPTIONS) {
      counts.set(opt.id, filterStoriesByAge(stories, opt.id).length);
    }
    return counts;
  }, [stories]);

  const activeStoryVisibleInFilter = useMemo(
    () => Boolean(activeStory && filteredStories.some((s) => s.id === activeStory.id)),
    [activeStory, filteredStories]
  );

  const handleCloseWithFocus = useCallback(() => {
    onClose();
    window.requestAnimationFrame(() => {
      triggerRef.current?.focus();
    });
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        handleCloseWithFocus();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, handleCloseWithFocus]);

  const handleTriggerClick = () => {
    if (!isOpen && containerRef.current && typeof window !== "undefined") {
      const rect = containerRef.current.getBoundingClientRect();
      const panelWidth = 432;
      const fitsLeftAligned = rect.left + panelWidth <= window.innerWidth - 16;
      const fitsRightAligned = rect.right - panelWidth >= 16;
      setAlignRight(!fitsLeftAligned && fitsRightAligned);
    }
    onToggle();
  };

  const statusText = useMemo(() => {
    const baseCount = copy.matchingCountTemplate
      .replace("{shown}", String(filteredStories.length))
      .replace("{total}", String(stories.length));
    if (activeAgeFilter === "all") return baseCount;
    const ageHint = copy.matchingAgeHintTemplate.replace("{age}", activeAgeFilter);
    return `${baseCount} · ${ageHint}`;
  }, [activeAgeFilter, copy.matchingAgeHintTemplate, copy.matchingCountTemplate, filteredStories.length, stories.length]);

  const triggerAriaLabel = activeStory?.targetAge
    ? `${selectStoryLabel}: ${shortActiveTitle} (${activeStory.targetAge})`
    : `${selectStoryLabel}: ${shortActiveTitle}`;

  return (
    <div ref={containerRef} className="relative inline-block max-w-full">
      <button
        ref={triggerRef}
        type="button"
        onClick={handleTriggerClick}
        aria-expanded={isOpen}
        aria-controls={panelId}
        aria-label={triggerAriaLabel}
        className={`btn-ghost text-xs py-2 px-2.5 sm:px-3 max-w-full ${
          isOpen ? "bg-[#E3EFE0] border-forest" : ""
        }`}
      >
        <BookOpen className="w-3.5 h-3.5 text-forest shrink-0" aria-hidden="true" />
        <span className="truncate max-w-[9.5rem] sm:max-w-[14rem]">{shortActiveTitle}</span>
        {activeStory?.targetAge ? (
          <span className="text-[11px] font-medium text-forestDark bg-[#F7ECD8] px-1.5 py-0.5 rounded-md shrink-0 whitespace-nowrap">
            {activeStory.targetAge}
          </span>
        ) : null}
        {isOpen ? (
          <ChevronUp className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        ) : (
          <ChevronDown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        )}
      </button>

      {isOpen && (
        <>
          <div
            aria-hidden="true"
            onClick={onClose}
            className="fixed inset-0 z-40 bg-[#1E4028]/25 sm:hidden"
          />

          <div
            id={panelId}
            role="region"
            aria-label={copy.panelTitle}
            className={`fixed inset-x-0 bottom-0 z-50 max-h-[82vh] rounded-t-2xl border-t border-line bg-[#FFFDF7] shadow-2xl flex flex-col overflow-hidden sm:absolute sm:inset-auto sm:top-full sm:mt-1.5 sm:z-40 sm:w-[27rem] sm:max-w-[calc(100vw-2rem)] sm:max-h-[75vh] sm:rounded-2xl sm:border sm:border-line sm:shadow-xl ${
              alignRight ? "sm:right-0" : "sm:left-0"
            }`}
          >
            <div className="sm:hidden flex justify-center pt-2 pb-1 bg-[#FCF9F2]">
              <span className="w-9 h-1 rounded-full bg-line" aria-hidden="true" />
            </div>

            <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-line bg-[#FCF9F2]">
              <h2 className="font-serif text-sm font-bold text-forestDark flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-forest shrink-0" aria-hidden="true" />
                <span>{copy.panelTitle}</span>
              </h2>
              <button
                type="button"
                onClick={handleCloseWithFocus}
                aria-label={copy.closeBtn}
                className="inline-flex items-center justify-center min-h-[32px] min-w-[32px] rounded-lg text-inkSoft hover:text-forestDark hover:bg-[#F7ECD8]/60 transition"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="border-b border-line bg-[#FCF9F2] px-3.5 py-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-inkSoft">
                  {copy.ageFilterLabel}
                </span>
                {activeAgeFilter !== "all" && (
                  <button
                    type="button"
                    onClick={() => onAgeFilterChange("all")}
                    className="text-[11px] font-semibold text-forest hover:underline shrink-0"
                  >
                    {copy.resetFilterBtn}
                  </button>
                )}
              </div>

              <div
                role="group"
                aria-label={copy.ageFilterLabel}
                className="flex flex-wrap gap-1.5"
              >
                {AGE_FILTER_OPTIONS.map((opt) => {
                  const isSelected = activeAgeFilter === opt.id;
                  const count = ageCounts.get(opt.id) ?? 0;
                  const visibleLabel = opt.id === "all" ? copy.allAgesLabel : opt.id;
                  const chipAriaLabel =
                    opt.id === "all"
                      ? copy.allChipAriaTemplate.replace("{count}", String(count))
                      : copy.ageChipAriaTemplate
                          .replace("{age}", opt.id)
                          .replace("{count}", String(count));

                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={isSelected}
                      aria-label={chipAriaLabel}
                      onClick={() => onAgeFilterChange(opt.id)}
                      className={`min-h-[34px] min-w-[34px] px-2.5 py-1 rounded-full text-xs font-semibold border transition ${
                        isSelected
                          ? "bg-forest text-white border-forest shadow-sm"
                          : "bg-white text-forestDark border-line hover:bg-[#FAF3E3] hover:border-forest/40"
                      }`}
                    >
                      {visibleLabel}
                    </button>
                  );
                })}
              </div>

              <p
                aria-live="polite"
                aria-atomic="true"
                className="text-[11px] text-inkSoft"
              >
                {statusText}
              </p>
            </div>

            <div className="overflow-y-auto p-2.5 space-y-2 flex-1">
              {filteredStories.length === 0 ? (
                <div className="rounded-xl border border-line bg-white px-4 py-6 text-center space-y-2">
                  <p className="text-xs text-inkSoft">{copy.emptyNotice}</p>
                  <button
                    type="button"
                    onClick={() => onAgeFilterChange("all")}
                    className="btn-ghost text-xs py-1.5 px-3"
                  >
                    {copy.resetFilterBtn}
                  </button>
                </div>
              ) : (
                <ul role="list" className="space-y-2">
                  {filteredStories.map((story) => {
                    const isActive = story.id === activeStoryId;
                    const fullTitle = getLocalizedFullTitle(story, lang);
                    const { mainTitle, subtitle } = splitStoryTitle(fullTitle);
                    const unitText = formatUnitCount(story, lang);
                    const chapterText = `${story.scenes.length} ${chaptersCountSuffix}`;
                    const metaLine = [unitText, chapterText, story.styleReference]
                      .filter(Boolean)
                      .join(" · ");

                    return (
                      <li key={story.id}>
                        <button
                          type="button"
                          aria-current={isActive ? "true" : undefined}
                          onClick={() => {
                            onSelectStory(story.id);
                            onClose();
                          }}
                          className={`w-full text-left rounded-xl border px-3 py-2.5 transition ${
                            isActive
                              ? "bg-[#E3EFE0]/70 border-forest/50 shadow-sm"
                              : "bg-white border-line hover:bg-[#FCF9F2] hover:border-forest/40"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-serif font-bold text-sm text-forestDark leading-snug">
                              {mainTitle}
                            </span>
                            <span className="flex items-center gap-1 shrink-0">
                              {isActive && (
                                <span className="badge-leaf text-[10px] py-0.5 px-2">
                                  <CheckCircle2
                                    className="w-3 h-3 mr-1"
                                    aria-hidden="true"
                                  />
                                  {copy.activeBadge}
                                </span>
                              )}
                              {story.targetAge && (
                                <span
                                  className={`badge-sand text-[10px] py-0.5 px-2 whitespace-nowrap ${
                                    activeAgeFilter !== "all"
                                      ? "border border-terra/25 font-semibold"
                                      : ""
                                  }`}
                                >
                                  {story.targetAge}
                                </span>
                              )}
                            </span>
                          </div>

                          {subtitle && (
                            <p className="text-[11px] font-medium text-inkSoft mt-0.5 leading-snug">
                              {subtitle}
                            </p>
                          )}

                          {metaLine && (
                            <p className="text-[11px] text-inkSoft mt-1 leading-snug">
                              {metaLine}
                            </p>
                          )}

                          {story.goal && (
                            <p className="text-xs text-ink/90 mt-1.5 line-clamp-2 leading-relaxed">
                              {story.goal}
                            </p>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {activeStory && !activeStoryVisibleInFilter && (
              <div className="border-t border-line bg-[#FCF9F2] px-3.5 py-2 text-[11px] text-inkSoft flex items-center justify-between gap-2">
                <span className="truncate">
                  {copy.currentlyReadingPrefix}:{" "}
                  <strong className="text-forestDark font-semibold">
                    {shortActiveTitle}
                  </strong>
                  {activeStory.targetAge ? ` (${activeStory.targetAge})` : ""}
                </span>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
