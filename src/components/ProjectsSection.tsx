import React, { useEffect, useRef, useState } from 'react';
import { motion, MotionValue, useScroll, useTransform } from 'motion/react';
import { Github } from 'lucide-react';
import { FadeIn } from './FadeIn';
import { LiveProjectButton } from './LiveProjectButton';
import { EditableSlot } from './EditableSlot';
import { isSafeHttpUrl } from '../lib/validators';
import { computeTypographyStyle, resolveLayoutBox } from '../lib/layoutRegistry';
import type {
  EditTarget,
  ElementLayoutBox,
  LayoutBreakpoint,
  ProjectImage,
  ProjectItem,
  ResponsiveElementLayout,
} from '../types/portfolio';

interface ProjectImageSlotProps {
  image?: ProjectImage;
  fallbackAlt: string;
  className?: string;
  style?: React.CSSProperties;
}

const ProjectImageSlot: React.FC<ProjectImageSlotProps> = ({
  image,
  fallbackAlt,
  className = '',
  style,
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [image?.url]);

  return (
    <div
      className={`group relative overflow-hidden rounded-[40px] sm:rounded-[50px] md:rounded-[60px] bg-[var(--theme-card-slot)] ${className}`}
      style={style}
    >
      {image && !failed ? (
        <img
          src={image.url}
          alt={image.alt || fallbackAlt}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
        />
      ) : (
        <div className="w-full h-full flex items-center justify-center text-xs uppercase tracking-widest text-[#D7E2EA]/40 px-4 text-center">
          {image?.alt || fallbackAlt}
        </div>
      )}
    </div>
  );
};

interface StickyProjectCardProps {
  project: ProjectItem;
  index: number;
  totalCards: number;
  progress: MotionValue<number>;
  onPreviewProject: (project: ProjectItem) => void;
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

const StickyProjectCard: React.FC<StickyProjectCardProps> = ({
  project,
  index,
  totalCards,
  progress,
  onPreviewProject,
  layouts,
  activeBreakpoint,
  editMode = false,
  selectedTarget = null,
  onSelectTarget,
  onCommitLayout,
  onLivePreviewBox,
}) => {
  const targetScale = 1 - (totalCards - 1 - index) * 0.03;
  const rangeStart = index * (1 / Math.max(totalCards, 1));
  const scale = useTransform(progress, [rangeStart, 1], [1, targetScale]);

  const safeLiveUrl = isSafeHttpUrl(project.liveUrl) ? project.liveUrl : '';
  const safeGithubUrl = isSafeHttpUrl(project.githubUrl) ? project.githubUrl : '';

  const img0 = project.images[0];
  const img1 = project.images[1];
  const img2 = project.images[2];

  const isLastCard = index === totalCards - 1;
  const cardId = `project:${project.id}`;
  const textId = `project-text:${project.id}`;
  const mediaId = `project-media:${project.id}`;

  const cardBox = resolveLayoutBox(layouts, cardId, activeBreakpoint);
  const textBox = resolveLayoutBox(layouts, textId, activeBreakpoint);
  const mediaBox = resolveLayoutBox(layouts, mediaId, activeBreakpoint);

  const isCardSelected =
    selectedTarget?.kind === 'project' &&
    (selectedTarget.itemId === project.id || !selectedTarget.itemId);
  const isTextSelected =
    selectedTarget?.kind === 'project-text' &&
    selectedTarget.itemId === project.id;
  const isMediaSelected =
    selectedTarget?.kind === 'project-media' &&
    selectedTarget.itemId === project.id;

  return (
    <div
      className={
        editMode
          ? 'py-6 flex items-start justify-center'
          : isLastCard
            ? 'relative flex items-start justify-center pt-4 pb-6'
            : 'min-h-[85vh] pb-14 flex items-start justify-center sticky top-24 md:top-32'
      }
    >
      <EditableSlot
        active={editMode}
        selected={isCardSelected}
        elementId={cardId}
        layoutBox={cardBox}
        label={`Project ${project.number} Card`}
        badgePosition="top-right"
        onSelect={() =>
          onSelectTarget?.({ kind: 'project', itemId: project.id })
        }
        onCommitLayout={onCommitLayout}
        onLivePreviewBox={onLivePreviewBox}
        className="w-full max-w-6xl rounded-[40px] sm:rounded-[50px] md:rounded-[60px]"
      >
        <motion.article
          style={{
            scale: editMode || isLastCard ? 1 : scale,
            top: editMode || isLastCard ? undefined : `${index * 28}px`,
          }}
          className="relative w-full max-w-6xl rounded-[40px] sm:rounded-[50px] md:rounded-[60px] border-2 border-[var(--theme-card-border)] bg-[var(--theme-card-bg)] p-4 sm:p-6 md:p-8 flex flex-col gap-5 sm:gap-6 transition-colors duration-250"
        >
          {/* Top Row */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <EditableSlot
              active={editMode}
              selected={isTextSelected}
              elementId={textId}
              layoutBox={textBox}
              label={`Project ${project.number} Text`}
              onSelect={() =>
                onSelectTarget?.({ kind: 'project-text', itemId: project.id })
              }
              onCommitLayout={onCommitLayout}
              onLivePreviewBox={onLivePreviewBox}
              className="flex-1 min-w-0"
            >
              <div className="flex items-center gap-4 sm:gap-6 min-w-0">
                <span
                  className="font-black leading-none text-[#D7E2EA] tabular-nums shrink-0"
                  style={{ fontSize: 'clamp(3rem, 10vw, 140px)' }}
                >
                  {project.number}
                </span>

                <div
                  className="flex flex-col gap-1 min-w-0 flex-1"
                  style={computeTypographyStyle(textBox)}
                >
                  <div className="flex items-center flex-wrap gap-2 text-xs sm:text-sm uppercase tracking-widest text-[#D7E2EA]/65">
                    <span>{project.category}</span>
                    {project.projectType && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{project.projectType}</span>
                      </>
                    )}
                    {safeGithubUrl && (
                      <>
                        <span aria-hidden="true">·</span>
                        <a
                          href={safeGithubUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#D7E2EA]/80 hover:text-white transition-colors"
                        >
                          <Github className="w-3.5 h-3.5" />
                          <span>Repo</span>
                        </a>
                      </>
                    )}
                  </div>
                  <h3
                    className="font-medium uppercase text-[#D7E2EA] leading-tight tracking-tight truncate"
                    style={{
                      fontSize: textBox.fontSizePx
                        ? `${textBox.fontSizePx}px`
                        : 'clamp(1.25rem, 2.8vw, 2.5rem)',
                      lineHeight: textBox.lineHeight,
                      letterSpacing:
                        typeof textBox.letterSpacingEm === 'number'
                          ? `${textBox.letterSpacingEm}em`
                          : undefined,
                      textAlign: textBox.textAlign,
                    }}
                  >
                    {project.title}
                  </h3>
                  <p className="text-xs sm:text-sm font-light text-[#D7E2EA]/60 line-clamp-2 max-w-lg">
                    {project.description}
                  </p>
                </div>
              </div>
            </EditableSlot>

            <div className="flex items-center gap-3 self-start md:self-center shrink-0">
              <LiveProjectButton
                href={safeLiveUrl}
                onClick={() => onPreviewProject(project)}
              />
            </div>
          </div>

          {/* Bottom Row: Two-Column Image Grid (aspect-preserved media container) */}
          <EditableSlot
            active={editMode}
            selected={isMediaSelected}
            elementId={mediaId}
            layoutBox={mediaBox}
            label={`Project ${project.number} Media`}
            badgePosition="top-right"
            onSelect={() =>
              onSelectTarget?.({ kind: 'project-media', itemId: project.id })
            }
            onCommitLayout={onCommitLayout}
            onLivePreviewBox={onLivePreviewBox}
            className="w-full"
          >
            <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 items-stretch">
              <div className="w-full sm:w-[40%] flex flex-col gap-3 sm:gap-4">
                <ProjectImageSlot
                  image={img0}
                  fallbackAlt={`${project.title} preview 1`}
                  style={{ height: 'clamp(130px, 16vw, 230px)' }}
                />
                <ProjectImageSlot
                  image={img1}
                  fallbackAlt={`${project.title} preview 2`}
                  style={{ height: 'clamp(160px, 22vw, 340px)' }}
                />
              </div>

              <div className="w-full sm:w-[60%] flex">
                <ProjectImageSlot
                  image={img2 || img0}
                  fallbackAlt={`${project.title} preview 3`}
                  className="w-full h-[220px] sm:h-auto sm:flex-1"
                />
              </div>
            </div>
          </EditableSlot>
        </motion.article>
      </EditableSlot>
    </div>
  );
};

interface ProjectsSectionProps {
  projects: ProjectItem[];
  heading?: string;
  onPreviewProject: (project: ProjectItem) => void;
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

export const ProjectsSection: React.FC<ProjectsSectionProps> = ({
  projects,
  heading,
  onPreviewProject,
  layouts,
  activeBreakpoint,
  editMode = false,
  selectedTarget = null,
  onSelectTarget,
  onCommitLayout,
  onLivePreviewBox,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start start', 'end end'],
  });
  const select = (target: EditTarget) => onSelectTarget?.(target);
  const headingBox = resolveLayoutBox(
    layouts,
    'projects-heading',
    activeBreakpoint
  );

  return (
    <section
      id="projects"
      className="bg-[var(--theme-bg)] rounded-t-[40px] sm:rounded-t-[50px] md:rounded-t-[60px] -mt-10 sm:-mt-12 md:-mt-14 relative z-10 px-5 sm:px-8 md:px-10 pt-20 sm:pt-24 md:pt-32 pb-16 sm:pb-24 transition-colors duration-250"
      style={{ overflowX: 'clip' }}
    >
      <FadeIn delay={0} y={40}>
        <EditableSlot
          active={editMode}
          selected={selectedTarget?.kind === 'projects-heading'}
          elementId="projects-heading"
          layoutBox={headingBox}
          label="Projects Heading"
          onSelect={() => select({ kind: 'projects-heading' })}
          onCommitLayout={onCommitLayout}
          onLivePreviewBox={onLivePreviewBox}
          className="max-w-4xl mx-auto mb-14 sm:mb-20 md:mb-24"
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
            {heading?.trim() || 'Project'}
          </h2>
        </EditableSlot>
      </FadeIn>

      <div ref={containerRef} className="relative">
        {projects.map((project, index) => (
          <StickyProjectCard
            key={project.id}
            project={project}
            index={index}
            totalCards={projects.length}
            progress={scrollYProgress}
            onPreviewProject={onPreviewProject}
            layouts={layouts}
            activeBreakpoint={activeBreakpoint}
            editMode={editMode}
            selectedTarget={selectedTarget}
            onSelectTarget={onSelectTarget}
            onCommitLayout={onCommitLayout}
            onLivePreviewBox={onLivePreviewBox}
          />
        ))}
      </div>
    </section>
  );
};
