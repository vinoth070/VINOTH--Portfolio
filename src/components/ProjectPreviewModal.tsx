import React from 'react';
import { X, Github, ExternalLink } from 'lucide-react';
import type { ProjectItem } from '../types/portfolio';
import { isSafeHttpUrl } from '../lib/validators';

interface ProjectPreviewModalProps {
  project: ProjectItem | null;
  onClose: () => void;
}

export const ProjectPreviewModal: React.FC<ProjectPreviewModalProps> = ({
  project,
  onClose,
}) => {
  if (!project) return null;

  const hasLiveUrl = isSafeHttpUrl(project.liveUrl);
  const hasGithubUrl = isSafeHttpUrl(project.githubUrl);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-preview-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl rounded-[32px] border border-[#D7E2EA]/25 bg-[#0C0C0C] text-[#D7E2EA] p-6 sm:p-8 max-h-[90vh] overflow-y-auto"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 mb-6">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs uppercase tracking-widest text-[#D7E2EA]/60 mb-1">
              <span>{project.number}</span>
              <span aria-hidden="true">·</span>
              <span>{project.category}</span>
              {project.projectType && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{project.projectType}</span>
                </>
              )}
            </div>
            <h3
              id="project-preview-title"
              className="bg-gradient-to-b from-[#D7E2EA] to-[#7D8996] bg-clip-text text-transparent text-3xl sm:text-4xl font-black uppercase tracking-tight"
            >
              {project.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close project preview"
            className="p-2 rounded-full border border-[#D7E2EA]/20 hover:border-[#D7E2EA]/60 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-sm sm:text-base font-light text-[#D7E2EA]/85 leading-relaxed mb-5">
          {project.description}
        </p>

        {project.tags.length > 0 && (
          <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs uppercase tracking-wider text-[#D7E2EA]/65 mb-6">
            {project.tags.map((tag, idx) => (
              <React.Fragment key={`${tag}-${idx}`}>
                <span>{tag}</span>
                {idx < project.tags.length - 1 && (
                  <span aria-hidden="true" className="text-[#D7E2EA]/25">
                    ·
                  </span>
                )}
              </React.Fragment>
            ))}
          </div>
        )}

        {project.images.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
            {project.images.map((img, idx) => (
              <div
                key={`${img.url}-${idx}`}
                className={`overflow-hidden rounded-[24px] bg-[#16181c] border border-[#D7E2EA]/10 ${
                  idx === 0 && project.images.length % 2 === 1
                    ? 'sm:col-span-2 aspect-video'
                    : 'aspect-[4/3]'
                }`}
              >
                <img
                  src={img.url}
                  alt={img.alt || `${project.title} preview ${idx + 1}`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-[#D7E2EA]/15">
          <div className="flex flex-wrap items-center gap-4 text-xs uppercase tracking-wider">
            {hasGithubUrl && (
              <a
                href={project.githubUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-[#D7E2EA] hover:opacity-75 transition-opacity"
              >
                <Github className="w-4 h-4" />
                <span>View Repository</span>
              </a>
            )}
            {hasLiveUrl ? (
              <a
                href={project.liveUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-[#BBCCD7] hover:opacity-75 transition-opacity"
              >
                <span>Open Live Link</span>
                <ExternalLink className="w-4 h-4" />
              </a>
            ) : (
              <span className="text-[#D7E2EA]/45">
                Live deployment link not added yet
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2 rounded-full border border-[#D7E2EA]/25 text-xs uppercase tracking-widest hover:bg-[#D7E2EA]/10 transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
