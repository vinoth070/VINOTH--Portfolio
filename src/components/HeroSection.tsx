import React, { useEffect, useMemo } from 'react';
import { ArrowDownRight } from 'lucide-react';
import { FadeIn } from './FadeIn';
import { ContactButton } from './ContactButton';
import { EditableSlot } from './EditableSlot';
import { initLivingPortrait, VINOTH_FALLBACK_URL } from '../lib/livingPortrait';
import { computeTypographyStyle, resolveLayoutBox } from '../lib/layoutRegistry';
import type {
  EditTarget,
  ElementLayoutBox,
  LayoutBreakpoint,
  ProfileData,
  ResponsiveElementLayout,
} from '../types/portfolio';

interface HeroSectionProps {
  profile: ProfileData;
  projectsCount: number;
  activePortraitAssets?: Record<string, string> | null;
  onOpenContact: () => void;
  layouts?: Record<string, ResponsiveElementLayout>;
  activeBreakpoint: LayoutBreakpoint;
  editMode?: boolean;
  selectedTarget?: EditTarget | null;
  onSelectTarget?: (target: EditTarget) => void;
  onCommitLayout?: (elementId: string, nextBox: ElementLayoutBox) => void;
  onLivePreviewBox?: (
    elementId: string,
    liveBox: ElementLayoutBox | null
  ) => void;
}

export const HeroSection: React.FC<HeroSectionProps> = ({
  profile,
  projectsCount,
  activePortraitAssets = null,
  onOpenContact,
  layouts,
  activeBreakpoint,
  editMode = false,
  selectedTarget = null,
  onSelectTarget,
  onCommitLayout,
  onLivePreviewBox,
}) => {
  const customRestUrl = profile.profileImageUrl?.trim() || null;

  const portraitKey = useMemo(
    () =>
      `${activePortraitAssets ? JSON.stringify(activePortraitAssets) : 'default'}::${customRestUrl ?? 'default'}`,
    [activePortraitAssets, customRestUrl]
  );

  useEffect(() => {
    const cleanup = initLivingPortrait(activePortraitAssets, customRestUrl);
    return cleanup;
  }, [portraitKey, activePortraitAssets, customRestUrl]);

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const fallbackImg =
    activePortraitAssets?.rest || profile.profileImageUrl || VINOTH_FALLBACK_URL;

  const headingText =
    profile.heroHeading?.trim() ||
    `Hi, I am ${profile.displayName || 'Vinoth'}`;

  const showSides = profile.showHeroSideModules !== false;
  const leftTags = profile.heroLeftTags ?? [];
  const rightTags = profile.heroRightTags ?? [];
  const select = (target: EditTarget) => onSelectTarget?.(target);

  const navBox = resolveLayoutBox(layouts, 'hero-nav', activeBreakpoint);
  const headingBox = resolveLayoutBox(layouts, 'hero-heading', activeBreakpoint);
  const portraitBox = resolveLayoutBox(layouts, 'hero-portrait', activeBreakpoint);
  const leftBox = resolveLayoutBox(layouts, 'hero-left', activeBreakpoint);
  const rightBox = resolveLayoutBox(layouts, 'hero-right', activeBreakpoint);
  const ctaBox = resolveLayoutBox(layouts, 'hero-cta', activeBreakpoint);

  return (
    <section
      className="relative min-h-screen flex flex-col justify-between bg-[var(--theme-bg)] transition-colors duration-250"
      style={{ overflowX: 'clip' }}
    >
      {/* Top Navbar & Heading */}
      <div className="relative z-20 pointer-events-none">
        <FadeIn
          as="nav"
          delay={0}
          y={-20}
          className="px-6 md:px-10 pt-5 md:pt-7 pointer-events-auto"
        >
          <EditableSlot
            active={editMode}
            selected={selectedTarget?.kind === 'hero-nav'}
            elementId="hero-nav"
            layoutBox={navBox}
            label="Navigation"
            onSelect={() => select({ kind: 'hero-nav' })}
            onCommitLayout={onCommitLayout}
            onLivePreviewBox={onLivePreviewBox}
          >
            <div
              className="flex items-center justify-between text-[var(--theme-ink-strong)] font-medium uppercase tracking-wider text-sm md:text-lg lg:text-[1.4rem]"
              style={computeTypographyStyle(navBox)}
            >
              <button
                type="button"
                onClick={() => scrollToSection('about')}
                className="text-[var(--theme-ink-strong)] hover:opacity-60 transition-opacity duration-200 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--theme-ink-strong)] focus-visible:outline-offset-4"
              >
                {profile.navAboutLabel?.trim() || 'About'}
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('services')}
                className="text-[var(--theme-ink-strong)] hover:opacity-60 transition-opacity duration-200 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--theme-ink-strong)] focus-visible:outline-offset-4"
              >
                {profile.navPriceLabel?.trim() || 'Price'}
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('projects')}
                className="text-[var(--theme-ink-strong)] hover:opacity-60 transition-opacity duration-200 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--theme-ink-strong)] focus-visible:outline-offset-4"
              >
                {profile.navProjectsLabel?.trim() || 'Projects'}
              </button>
              <button
                type="button"
                onClick={onOpenContact}
                className="text-[var(--theme-ink-strong)] hover:opacity-60 transition-opacity duration-200 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--theme-ink-strong)] focus-visible:outline-offset-4"
              >
                {profile.navContactLabel?.trim() || 'Contact'}
              </button>
            </div>
          </EditableSlot>
        </FadeIn>

        <div className="px-4 sm:px-6 md:px-8 pointer-events-auto">
          <FadeIn as="div" delay={0.15} y={40}>
            <EditableSlot
              active={editMode}
              selected={selectedTarget?.kind === 'hero-heading'}
              elementId="hero-heading"
              layoutBox={headingBox}
              label="Hero Heading"
              badgePosition="top-right"
              onSelect={() => select({ kind: 'hero-heading' })}
              onCommitLayout={onCommitLayout}
              onLivePreviewBox={onLivePreviewBox}
            >
              <h1
                className="hero-heading font-black uppercase tracking-tight leading-none whitespace-nowrap w-full text-center mt-2 sm:mt-3 md:mt-2 text-[clamp(1.8rem,9.4vw,10.2rem)]"
                style={computeTypographyStyle(headingBox)}
              >
                {headingText}
              </h1>
            </EditableSlot>
          </FadeIn>
        </div>
      </div>

      {/* Center Stage: Left Balance + Full-Scale Living Portrait + Right Balance */}
      <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 sm:px-6 lg:px-6 xl:px-10 -mt-3 sm:-mt-[clamp(44px,7vw,116px)] lg:-mt-[clamp(76px,7.8vw,120px)] lg:grid lg:grid-cols-[minmax(145px,1fr)_auto_minmax(145px,1fr)] lg:items-center lg:gap-4 xl:gap-10">
        {/* Central Interactive Living Portrait — Aspect Ratio Preserved */}
        <div className="order-1 lg:order-2 flex justify-center">
          <EditableSlot
            active={editMode}
            selected={selectedTarget?.kind === 'hero-portrait'}
            elementId="hero-portrait"
            layoutBox={portraitBox}
            label="Portrait Photo"
            badgePosition="center"
            onSelect={() => select({ kind: 'hero-portrait' })}
            onCommitLayout={onCommitLayout}
            onLivePreviewBox={onLivePreviewBox}
          >
            <div className="hero-portrait-wrap" id="magnetWrap">
              <FadeIn
                delay={0.6}
                y={30}
                className="hero-portrait-inner"
                style={{ '--fade-y': '30px' } as React.CSSProperties}
              >
                <div id="magnetInner" className="relative">
                  <img
                    id="faceFallback"
                    src={fallbackImg}
                    alt={`${profile.displayName || 'Vinoth'} interactive portrait`}
                    style={{ visibility: 'hidden' }}
                  />
                  <canvas id="faceGl" aria-hidden="true" />
                  <div id="faceProps" aria-hidden="true">
                    <svg id="faceFly" viewBox="0 0 32 32">
                      <path
                        className="wing"
                        d="M15 15C12 9.500 4.500 8.500 2 13c2.500 4.500 10 4.500 13 2z"
                      />
                      <path
                        className="wing r"
                        d="M17 15c3-5.500 10.500-6.500 13-2-2.500 4.500-10 4.500-13 2z"
                      />
                      <ellipse cx="16" cy="19.500" rx="4" ry="6.500" />
                      <circle cx="16" cy="11.500" r="3.300" />
                    </svg>
                    <svg id="faceHand" viewBox="0 0 32 32">
                      <path
                        className="open"
                        d="M10.500 16.500V8.200a1.800 1.800 0 0 1 3.600 0V14v-8a1.800 1.800 0 0 1 3.600 0V14 7a1.800 1.800 0 0 1 3.600 0v8-5a1.800 1.800 0 0 1 3.600 0v10.500c0 5-3.400 8.500-8.400 8.500-3.600 0-5.700-1.600-7.600-4.600l-3.500-5.600c-.6-1 .1-2.200 1.200-2.400 1-.2 1.900.2 2.600 1z"
                      />
                      <path
                        className="grab"
                        d="M10.500 17v-3.300a1.800 1.800 0 0 1 3.600 0V14v-1.800a1.800 1.800 0 0 1 3.600 0V14v-1.300a1.800 1.800 0 0 1 3.600 0V14v-.3a1.800 1.800 0 0 1 3.600 0v6.800c0 5-3.400 8.500-8.400 8.500-3.600 0-5.700-1.600-7.600-4.600l-2.300-3.700c-.6-1 .1-2.200 1.200-2.400 1-.2 1.900.2 2.700 1z"
                      />
                    </svg>
                  </div>
                </div>
              </FadeIn>
            </div>
          </EditableSlot>
        </div>

        {/* Left & Right Side Composition Modules */}
        {(showSides || editMode) && (
          <div className="order-2 w-full max-w-2xl mt-2 mb-4 grid grid-cols-1 sm:grid-cols-2 gap-4 lg:contents">
            {/* Left Side Module */}
            <div className="lg:order-1 lg:justify-self-end lg:w-full lg:max-w-[235px] lg:pt-16">
              <FadeIn delay={0.35} x={-20} y={0}>
                <EditableSlot
                  active={editMode}
                  selected={selectedTarget?.kind === 'hero-left'}
                  elementId="hero-left"
                  layoutBox={leftBox}
                  label="Left Hero Info"
                  onSelect={() => select({ kind: 'hero-left' })}
                  onCommitLayout={onCommitLayout}
                  onLivePreviewBox={onLivePreviewBox}
                >
                  {showSides ? (
                    <aside
                      aria-label="Academic background and focus"
                      className="rounded-2xl lg:rounded-none border border-[var(--theme-border)] lg:border-0 lg:border-t lg:border-[var(--theme-border)] p-3.5 sm:p-4 lg:p-0 lg:pt-4 text-left flex flex-col gap-2"
                      style={computeTypographyStyle(leftBox)}
                    >
                      <div className="flex items-center gap-2 text-[10px] font-medium uppercase tracking-[0.2em] text-[var(--theme-subtle)]">
                        <span className="tabular-nums text-[var(--theme-muted)]">
                          01
                        </span>
                        <span
                          aria-hidden="true"
                          className="h-px w-4 bg-[var(--theme-border)]"
                        />
                        <span>
                          {profile.heroLeftLabel?.trim() || 'Academic // Focus'}
                        </span>
                      </div>

                      <div>
                        <p className="font-bold uppercase tracking-tight text-[var(--theme-ink)] leading-snug text-sm xl:text-base">
                          {profile.heroLeftTitle?.trim() ||
                            'Integrated M.Tech · CSE'}
                        </p>
                        {profile.heroLeftSubtitle?.trim() && (
                          <p className="text-xs xl:text-[13px] font-light text-[var(--theme-muted)] mt-0.5">
                            {profile.heroLeftSubtitle}
                          </p>
                        )}
                      </div>

                      {leftTags.length > 0 && (
                        <ul className="flex flex-col gap-1 pt-1.5 border-t border-[var(--theme-border)] text-[11px] uppercase tracking-wider text-[var(--theme-muted)]">
                          {leftTags.map((tag, idx) => (
                            <li
                              key={`${tag}-${idx}`}
                              className="flex items-center gap-1.5"
                            >
                              <span
                                aria-hidden="true"
                                className="w-1 h-1 rounded-full bg-[var(--theme-subtle)] shrink-0"
                              />
                              <span className="truncate">{tag}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </aside>
                  ) : (
                    <div className="rounded-xl border border-dashed border-[var(--theme-border)] px-3 py-2 text-[11px] uppercase tracking-wider text-[var(--theme-muted)]">
                      Left Hero Module Hidden · Click to Enable
                    </div>
                  )}
                </EditableSlot>
              </FadeIn>
            </div>

            {/* Right Side Module */}
            <div className="lg:order-3 lg:justify-self-start lg:w-full lg:max-w-[235px] lg:pt-16">
              <FadeIn delay={0.4} x={20} y={0}>
                <EditableSlot
                  active={editMode}
                  selected={selectedTarget?.kind === 'hero-right'}
                  elementId="hero-right"
                  layoutBox={rightBox}
                  label="Right Hero Info"
                  badgePosition="top-right"
                  onSelect={() => select({ kind: 'hero-right' })}
                  onCommitLayout={onCommitLayout}
                  onLivePreviewBox={onLivePreviewBox}
                >
                  {showSides ? (
                    <aside
                      aria-label="Creative practice and interactive portrait hint"
                      className="rounded-2xl lg:rounded-none border border-[var(--theme-border)] lg:border-0 lg:border-t lg:border-[var(--theme-border)] p-3.5 sm:p-4 lg:p-0 lg:pt-4 text-left lg:text-right flex flex-col gap-2"
                      style={computeTypographyStyle(rightBox)}
                    >
                      <div className="flex items-center lg:justify-end gap-2 text-[10px] font-medium uppercase tracking-[0.2em] text-[var(--theme-subtle)]">
                        <span>
                          {profile.heroRightLabel?.trim() ||
                            'Creator // Practice'}
                        </span>
                        <span
                          aria-hidden="true"
                          className="h-px w-4 bg-[var(--theme-border)]"
                        />
                        <span className="tabular-nums text-[var(--theme-muted)]">
                          02
                        </span>
                      </div>

                      <div>
                        <p className="font-bold uppercase tracking-tight text-[var(--theme-ink)] leading-snug text-sm xl:text-base">
                          {profile.heroRightTitle?.trim() ||
                            'Web & 3D Creator'}
                        </p>
                        {profile.heroRightSubtitle?.trim() && (
                          <p className="text-xs xl:text-[13px] font-light text-[var(--theme-muted)] mt-0.5 leading-snug">
                            {profile.heroRightSubtitle}
                          </p>
                        )}
                      </div>

                      {rightTags.length > 0 && (
                        <div className="flex flex-wrap lg:justify-end gap-x-2.5 gap-y-1 pt-1.5 border-t border-[var(--theme-border)] text-[11px] uppercase tracking-wider text-[var(--theme-muted)]">
                          {rightTags.map((tag, idx) => (
                            <React.Fragment key={`${tag}-${idx}`}>
                              <span>{tag}</span>
                              {idx < rightTags.length - 1 && (
                                <span
                                  aria-hidden="true"
                                  className="text-[var(--theme-subtle)]"
                                >
                                  /
                                </span>
                              )}
                            </React.Fragment>
                          ))}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center lg:justify-end gap-x-3 gap-y-1 pt-1 text-[10px] uppercase tracking-[0.16em] text-[var(--theme-muted)]">
                        <button
                          type="button"
                          onClick={() => scrollToSection('projects')}
                          className="inline-flex items-center gap-1 font-medium text-[var(--theme-ink)] opacity-80 hover:opacity-100 transition-opacity cursor-pointer"
                        >
                          <span className="tabular-nums">
                            {String(projectsCount).padStart(2, '0')} Selected
                            Works
                          </span>
                          <ArrowDownRight className="w-3 h-3" />
                        </button>
                      </div>

                      {profile.heroInteractionHint?.trim() && (
                        <p className="inline-flex items-center lg:justify-end gap-1.5 text-[10px] font-normal uppercase tracking-[0.14em] text-[var(--theme-subtle)]">
                          <span
                            aria-hidden="true"
                            className="w-1.5 h-1.5 rounded-full bg-[var(--theme-subtle)] shrink-0"
                          />
                          <span>{profile.heroInteractionHint}</span>
                        </p>
                      )}
                    </aside>
                  ) : (
                    <div className="rounded-xl border border-dashed border-[var(--theme-border)] px-3 py-2 text-[11px] uppercase tracking-wider text-[var(--theme-muted)]">
                      Right Hero Module Hidden · Click to Enable
                    </div>
                  )}
                </EditableSlot>
              </FadeIn>
            </div>
          </div>
        )}
      </div>

      {/* Contact Me CTA & Hero Subtitle centered cleanly below the portrait */}
      <div className="relative z-20 flex flex-col items-center text-center gap-2.5 sm:gap-3 px-6 md:px-10 pb-6 sm:pb-8 -mt-2 sm:-mt-4">
        <EditableSlot
          active={editMode}
          selected={selectedTarget?.kind === 'hero-cta'}
          elementId="hero-cta"
          layoutBox={ctaBox}
          label="CTA & Intro"
          badgePosition="top-right"
          onSelect={() => select({ kind: 'hero-cta' })}
          onCommitLayout={onCommitLayout}
          onLivePreviewBox={onLivePreviewBox}
        >
          <div
            className="flex flex-col items-center gap-2.5 sm:gap-3"
            style={computeTypographyStyle(ctaBox)}
          >
            <FadeIn delay={0.35} y={20}>
              <ContactButton
                label={profile.contactCtaLabel}
                onClick={onOpenContact}
              />
            </FadeIn>

            {profile.heroTagline?.trim() && (
              <FadeIn delay={0.45} y={16}>
                <p
                  className="text-[var(--theme-ink)] opacity-80 font-light uppercase tracking-wide leading-snug max-w-xl"
                  style={{
                    fontSize: ctaBox.fontSizePx
                      ? `${ctaBox.fontSizePx}px`
                      : 'clamp(0.72rem, 1.05vw, 1rem)',
                  }}
                >
                  {profile.heroTagline}
                </p>
              </FadeIn>
            )}
          </div>
        </EditableSlot>
      </div>
    </section>
  );
};
