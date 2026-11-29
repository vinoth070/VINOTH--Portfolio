import React, { useState } from 'react';
import { FileText, ExternalLink, Download, Loader2 } from 'lucide-react';
import { FadeIn } from './FadeIn';
import { AnimatedText } from './AnimatedText';
import { ContactButton } from './ContactButton';
import { EditableSlot } from './EditableSlot';
import { ABOUT_3D_ASSETS } from '../data/defaultPortfolio';
import { downloadResumePdf } from '../lib/resumeService';
import { isSafeAssetOrHttpUrl, isSafeHttpUrl } from '../lib/validators';
import { computeTypographyStyle, resolveLayoutBox } from '../lib/layoutRegistry';
import type {
  EditTarget,
  EducationItem,
  ElementLayoutBox,
  LayoutBreakpoint,
  ProfileData,
  ResponsiveElementLayout,
  SkillItem,
} from '../types/portfolio';

interface AboutSectionProps {
  profile: ProfileData;
  skills: SkillItem[];
  education: EducationItem[];
  onOpenContact: () => void;
  onPreviewResume?: (
    url: string,
    fileName: string,
    sizeBytes?: number | null
  ) => void;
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

const Decorative3DImage: React.FC<{
  src: string;
  alt: string;
  className?: string;
}> = ({ src, alt, className = '' }) => {
  const [hidden, setHidden] = useState(false);
  if (hidden) return null;
  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setHidden(true)}
      className={className}
    />
  );
};

export const AboutSection: React.FC<AboutSectionProps> = ({
  profile,
  skills,
  education,
  onOpenContact,
  onPreviewResume,
  layouts,
  activeBreakpoint,
  editMode = false,
  selectedTarget = null,
  onSelectTarget,
  onCommitLayout,
  onLivePreviewBox,
}) => {
  const [downloadingResume, setDownloadingResume] = useState(false);
  const hasLinkedin = isSafeHttpUrl(profile.linkedinUrl);
  const hasGithub = isSafeHttpUrl(profile.githubUrl);
  const hasResume = isSafeAssetOrHttpUrl(profile.resumeUrl);
  const extraSocials = profile.extraSocials.filter(s => isSafeHttpUrl(s.url));
  const select = (target: EditTarget) => onSelectTarget?.(target);

  const handleDownloadResume = async (
    e: React.MouseEvent<HTMLButtonElement>
  ) => {
    e.stopPropagation();
    if (!hasResume || downloadingResume) return;
    setDownloadingResume(true);
    try {
      await downloadResumePdf(
        profile.resumeUrl,
        profile.resumeFileName || 'resume.pdf'
      );
    } catch {
      // Fall back to opening the preview modal which displays a clear retry/error notice
      onPreviewResume?.(
        profile.resumeUrl,
        profile.resumeFileName || 'resume.pdf',
        profile.resumeSizeBytes ?? null
      );
    } finally {
      setDownloadingResume(false);
    }
  };

  const headingBox = resolveLayoutBox(layouts, 'about-heading', activeBreakpoint);
  const copyBox = resolveLayoutBox(layouts, 'about-copy', activeBreakpoint);
  const eduBox = resolveLayoutBox(layouts, 'about-education', activeBreakpoint);
  const skillsBox = resolveLayoutBox(layouts, 'about-skills', activeBreakpoint);
  const socialsBox = resolveLayoutBox(layouts, 'about-socials', activeBreakpoint);
  const ctaBox = resolveLayoutBox(layouts, 'about-cta', activeBreakpoint);

  return (
    <section
      id="about"
      className="relative min-h-screen flex flex-col items-center justify-center px-5 sm:px-8 md:px-10 py-20 bg-[var(--theme-bg)] transition-colors duration-250"
      style={{ overflowX: 'clip' }}
    >
      {/* Top-left Moon icon */}
      <FadeIn
        delay={0.1}
        x={-80}
        y={0}
        duration={0.9}
        className="pointer-events-none absolute top-[4%] left-[1%] sm:left-[2%] md:left-[4%] z-10"
      >
        <Decorative3DImage
          src={ABOUT_3D_ASSETS.moon}
          alt="3D Moon decorative element"
          className="w-[120px] sm:w-[160px] md:w-[210px] h-auto object-contain select-none"
        />
      </FadeIn>

      {/* Bottom-left 3D object */}
      <FadeIn
        delay={0.25}
        x={-80}
        y={0}
        duration={0.9}
        className="pointer-events-none absolute bottom-[8%] left-[3%] sm:left-[6%] md:left-[10%] z-10"
      >
        <Decorative3DImage
          src={ABOUT_3D_ASSETS.objectBottomLeft}
          alt="3D geometric decorative element"
          className="w-[100px] sm:w-[140px] md:w-[180px] h-auto object-contain select-none"
        />
      </FadeIn>

      {/* Top-right Lego icon */}
      <FadeIn
        delay={0.15}
        x={80}
        y={0}
        duration={0.9}
        className="pointer-events-none absolute top-[4%] right-[1%] sm:right-[2%] md:right-[4%] z-10"
      >
        <Decorative3DImage
          src={ABOUT_3D_ASSETS.lego}
          alt="3D Lego brick decorative element"
          className="w-[120px] sm:w-[160px] md:w-[210px] h-auto object-contain select-none"
        />
      </FadeIn>

      {/* Bottom-right 3D group */}
      <FadeIn
        delay={0.3}
        x={80}
        y={0}
        duration={0.9}
        className="pointer-events-none absolute bottom-[8%] right-[3%] sm:right-[6%] md:right-[10%] z-10"
      >
        <Decorative3DImage
          src={ABOUT_3D_ASSETS.groupBottomRight}
          alt="3D object group decorative element"
          className="w-[130px] sm:w-[170px] md:w-[220px] h-auto object-contain select-none"
        />
      </FadeIn>

      {/* Centered Content */}
      <div className="relative z-20 flex flex-col items-center text-center w-full">
        <div className="flex flex-col items-center gap-10 sm:gap-14 md:gap-16 w-full">
          <FadeIn delay={0} y={40}>
            <EditableSlot
              active={editMode}
              selected={selectedTarget?.kind === 'about-heading'}
              elementId="about-heading"
              layoutBox={headingBox}
              label="About Heading"
              onSelect={() => select({ kind: 'about-heading' })}
              onCommitLayout={onCommitLayout}
              onLivePreviewBox={onLivePreviewBox}
            >
              <h2
                className="hero-heading font-black uppercase leading-none tracking-tight text-center"
                style={{
                  fontSize: headingBox.fontSizePx
                    ? `${headingBox.fontSizePx}px`
                    : 'clamp(3rem, 12vw, 160px)',
                  ...computeTypographyStyle(headingBox),
                }}
              >
                {profile.aboutHeading || 'About me'}
              </h2>
            </EditableSlot>
          </FadeIn>

          <div className="flex flex-col items-center gap-6 w-full">
            <EditableSlot
              active={editMode}
              selected={selectedTarget?.kind === 'about-copy'}
              elementId="about-copy"
              layoutBox={copyBox}
              label="About Copy & Bio"
              onSelect={() => select({ kind: 'about-copy' })}
              onCommitLayout={onCommitLayout}
              onLivePreviewBox={onLivePreviewBox}
            >
              <div
                className="flex flex-col items-center gap-6"
                style={computeTypographyStyle(copyBox)}
              >
                <AnimatedText
                  text={profile.aboutParagraph}
                  className="text-[var(--theme-ink)] font-medium text-center leading-relaxed max-w-[560px]"
                  style={{
                    fontSize: copyBox.fontSizePx
                      ? `${copyBox.fontSizePx}px`
                      : 'clamp(1rem, 2vw, 1.35rem)',
                    lineHeight: copyBox.lineHeight,
                    letterSpacing:
                      typeof copyBox.letterSpacingEm === 'number'
                        ? `${copyBox.letterSpacingEm}em`
                        : undefined,
                    textAlign: copyBox.textAlign,
                  }}
                />

                {profile.bioText.trim().length > 0 && (
                  <p className="text-sm sm:text-base font-light text-[var(--theme-muted)] max-w-[560px] leading-relaxed">
                    {profile.bioText}
                  </p>
                )}
              </div>
            </EditableSlot>

            {/* Education, Skills, Socials & Resume summary */}
            <div className="max-w-[560px] w-full pt-4 border-t border-[var(--theme-border)] flex flex-col items-center gap-4 text-[var(--theme-ink)]">
              <EditableSlot
                active={editMode}
                selected={selectedTarget?.kind === 'education'}
                elementId="about-education"
                layoutBox={eduBox}
                label="Education"
                onSelect={() => select({ kind: 'education' })}
                onCommitLayout={onCommitLayout}
                onLivePreviewBox={onLivePreviewBox}
                className="w-full py-1"
              >
                <div style={computeTypographyStyle(eduBox)}>
                  {education.length > 0 ? (
                    <div className="flex flex-col gap-1.5">
                      {education.map(edu => (
                        <div key={edu.id}>
                          <p className="font-normal text-[var(--theme-ink)] opacity-90 tracking-wide text-sm sm:text-base">
                            {edu.course}
                            {edu.institution ? `, ${edu.institution}` : ''}
                          </p>
                          {(edu.dates || edu.description) && (
                            <p className="text-xs text-[var(--theme-muted)]">
                              {[edu.dates, edu.description]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="font-normal text-[var(--theme-ink)] opacity-85 tracking-wide text-sm sm:text-base">
                      {profile.educationSummary}
                    </p>
                  )}
                </div>
              </EditableSlot>

              {/* Skills list */}
              {(skills.length > 0 || editMode) && (
                <EditableSlot
                  active={editMode}
                  selected={selectedTarget?.kind === 'skills'}
                  elementId="about-skills"
                  layoutBox={skillsBox}
                  label="Skills"
                  onSelect={() => select({ kind: 'skills' })}
                  onCommitLayout={onCommitLayout}
                  onLivePreviewBox={onLivePreviewBox}
                  className="w-full py-1"
                >
                  {skills.length > 0 ? (
                    <div
                      className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs sm:text-sm text-[var(--theme-muted)]"
                      style={computeTypographyStyle(skillsBox)}
                    >
                      {skills.map((skill, idx) => (
                        <React.Fragment key={skill.id}>
                          <span
                            className="font-light tracking-wide"
                            title={skill.levelDescription || skill.category}
                          >
                            {skill.name}
                          </span>
                          {idx < skills.length - 1 && (
                            <span aria-hidden="true" className="text-[var(--theme-subtle)]">
                              ·
                            </span>
                          )}
                        </React.Fragment>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs uppercase tracking-wider text-[var(--theme-subtle)]">
                      Click to add skills
                    </p>
                  )}
                </EditableSlot>
              )}

              {/* Social Links & Resume */}
              <EditableSlot
                active={editMode}
                selected={selectedTarget?.kind === 'socials-resume'}
                elementId="about-socials"
                layoutBox={socialsBox}
                label="Socials & Resume"
                onSelect={() => select({ kind: 'socials-resume' })}
                onCommitLayout={onCommitLayout}
                onLivePreviewBox={onLivePreviewBox}
                className="w-full py-1"
              >
                <div
                  className="flex flex-wrap items-center justify-center gap-4 pt-1 text-xs sm:text-sm uppercase tracking-wider"
                  style={computeTypographyStyle(socialsBox)}
                >
                  {hasLinkedin ? (
                    <a
                      href={profile.linkedinUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-[var(--theme-ink)] hover:opacity-65 transition-opacity"
                    >
                      <span>LinkedIn</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  ) : (
                    <span className="text-[var(--theme-subtle)]">LinkedIn (Pending)</span>
                  )}

                  <span aria-hidden="true" className="text-[var(--theme-subtle)]">
                    /
                  </span>

                  {hasGithub ? (
                    <a
                      href={profile.githubUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-[var(--theme-ink)] hover:opacity-65 transition-opacity"
                    >
                      <span>GitHub</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  ) : (
                    <span className="text-[var(--theme-subtle)]">GitHub (Pending)</span>
                  )}

                  {extraSocials.map((social, idx) => (
                    <React.Fragment key={`${social.label}-${idx}`}>
                      <span aria-hidden="true" className="text-[var(--theme-subtle)]">
                        /
                      </span>
                      <a
                        href={social.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-[var(--theme-ink)] hover:opacity-65 transition-opacity"
                      >
                        <span>{social.label}</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </React.Fragment>
                  ))}

                  <span aria-hidden="true" className="text-[var(--theme-subtle)]">
                    /
                  </span>

                  {hasResume ? (
                    <span className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onPreviewResume?.(
                            profile.resumeUrl,
                            profile.resumeFileName || 'resume.pdf',
                            profile.resumeSizeBytes ?? null
                          )
                        }
                        title="Preview Resume PDF"
                        className="inline-flex items-center gap-1.5 text-[var(--theme-ink)] hover:opacity-65 transition-opacity uppercase tracking-wider cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>{profile.resumeFileName || 'Resume / CV'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadResume}
                        disabled={downloadingResume}
                        aria-label="Download Resume PDF"
                        title="Download Resume PDF"
                        className="inline-flex items-center justify-center text-[var(--theme-muted)] hover:text-[var(--theme-ink)] transition-colors cursor-pointer disabled:opacity-45"
                      >
                        {downloadingResume ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Download className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-[var(--theme-subtle)]">
                      <FileText className="w-3.5 h-3.5" />
                      <span>Resume (Pending)</span>
                    </span>
                  )}
                </div>
              </EditableSlot>
            </div>
          </div>
        </div>

        <div className="mt-16 sm:mt-20 md:mt-24">
          <EditableSlot
            active={editMode}
            selected={selectedTarget?.kind === 'about-cta'}
            elementId="about-cta"
            layoutBox={ctaBox}
            label="About CTA Button"
            onSelect={() => select({ kind: 'about-cta' })}
            onCommitLayout={onCommitLayout}
            onLivePreviewBox={onLivePreviewBox}
          >
            <ContactButton
              label={profile.contactCtaLabel}
              onClick={onOpenContact}
            />
          </EditableSlot>
        </div>
      </div>
    </section>
  );
};
