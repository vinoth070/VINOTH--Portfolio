import React, { useEffect, useState } from 'react';
import {
  Save,
  Eye,
  EyeOff,
  RotateCcw,
  Undo2,
  X,
  Upload,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  SlidersHorizontal,
  Check,
  AlertCircle,
  CheckCircle2,
  FileText,
  Monitor,
  Smartphone,
  Tablet,
  CloudUpload,
  LogOut,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import {
  uploadPortfolioImage,
  uploadPortfolioResume,
} from '../lib/storageService';
import {
  isSafeAssetOrHttpUrl,
  isSafeHttpUrl,
  validateImageFile,
  validatePdfFile,
} from '../lib/validators';
import {
  getElementIdForTarget,
  getLayoutCapability,
  resolveLayoutBox,
} from '../lib/layoutRegistry';
import { VINOTH_REFERENCE_PHOTO_URL } from '../data/defaultPortfolio';
import { ResolvedAssetImg } from './admin/ResolvedAssetImg';
import { LayoutControlsPanel } from './LayoutControlsPanel';
import type {
  EditTarget,
  EducationItem,
  ElementLayoutBox,
  LayoutBreakpoint,
  PortfolioPayload,
  ProfileData,
  ProjectItem,
  ServiceItem,
  SkillItem,
} from '../types/portfolio';

export type BreakpointPreviewMode = 'auto' | LayoutBreakpoint;

interface OwnerEditOverlayProps {
  draft: PortfolioPayload;
  target: EditTarget | null;
  previewMode: boolean;
  activeBreakpoint: LayoutBreakpoint;
  breakpointMode: BreakpointPreviewMode;
  livePreviewBox: { elementId: string; box: ElementLayoutBox } | null;
  hasUnsavedChanges: boolean;
  canUndo: boolean;
  lastSavedAt: string;
  publishedRevision: number;
  ownerEmail: string;
  publishing: boolean;
  savingDraft: boolean;
  publishConflict: { serverRevision: number; expectedRevision: number } | null;
  status: { text: string; isError: boolean } | null;
  onDismissStatus: () => void;
  onSelectTarget: (target: EditTarget | null) => void;
  onChangeBreakpointMode: (mode: BreakpointPreviewMode) => void;
  onTogglePreview: () => void;
  onApplyDraft: (next: PortfolioPayload) => void;
  onUpdateLayoutBox: (elementId: string, nextBox: ElementLayoutBox) => void;
  onResetElementLayout: (elementId: string) => void;
  onResetSectionLayout: (
    section: 'hero' | 'about' | 'services' | 'projects' | 'footer'
  ) => void;
  onUndo: () => void;
  onDiscardUnsaved: () => void;
  onSaveDraft: () => Promise<void>;
  onPublish: (forceOverwrite?: boolean) => Promise<void>;
  onReloadLatest: () => void;
  onRestoreDefaults: () => Promise<void>;
  onExit: () => void;
  onSignOut: () => Promise<void>;
  onOpenFullStudio: () => void;
  onStatus: (text: string, isError?: boolean) => void;
}

export const OwnerEditOverlay: React.FC<OwnerEditOverlayProps> = ({
  draft,
  target,
  previewMode,
  activeBreakpoint,
  breakpointMode,
  livePreviewBox,
  hasUnsavedChanges,
  canUndo,
  lastSavedAt,
  publishedRevision,
  ownerEmail,
  publishing,
  savingDraft,
  publishConflict,
  status,
  onDismissStatus,
  onSelectTarget,
  onChangeBreakpointMode,
  onTogglePreview,
  onApplyDraft,
  onUpdateLayoutBox,
  onResetElementLayout,
  onResetSectionLayout,
  onUndo,
  onDiscardUnsaved,
  onSaveDraft,
  onPublish,
  onReloadLatest,
  onRestoreDefaults,
  onExit,
  onSignOut,
  onOpenFullStudio,
  onStatus,
}) => {
  const [localProfile, setLocalProfile] = useState<ProfileData>(() =>
    structuredClone(draft.profile)
  );
  const [localSkills, setLocalSkills] = useState<SkillItem[]>(() =>
    structuredClone(draft.skills)
  );
  const [localEducation, setLocalEducation] = useState<EducationItem[]>(() =>
    structuredClone(draft.education)
  );
  const [localServices, setLocalServices] = useState<ServiceItem[]>(() =>
    structuredClone(draft.services)
  );
  const [localProjects, setLocalProjects] = useState<ProjectItem[]>(() =>
    structuredClone(draft.projects)
  );

  const [leftTagsInput, setLeftTagsInput] = useState('');
  const [rightTagsInput, setRightTagsInput] = useState('');
  const [activeProjectId, setActiveProjectId] = useState<string>('');
  const [projectTagsInput, setProjectTagsInput] = useState('');
  const [pendingPhotoPreview, setPendingPhotoPreview] = useState<{
    ref: string;
    previewUrl: string;
    fileName: string;
  } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);

  // Sync local working copy whenever target or external draft changes
  useEffect(() => {
    setLocalProfile(structuredClone(draft.profile));
    setLocalSkills(structuredClone(draft.skills));
    setLocalEducation(structuredClone(draft.education));
    setLocalServices(structuredClone(draft.services));
    setLocalProjects(structuredClone(draft.projects));
    setLeftTagsInput((draft.profile.heroLeftTags ?? []).join(', '));
    setRightTagsInput((draft.profile.heroRightTags ?? []).join(', '));
    setPendingPhotoPreview(null);

    if (
      target?.kind === 'project' ||
      target?.kind === 'project-text' ||
      target?.kind === 'project-media'
    ) {
      const chosen =
        draft.projects.find(p => p.id === target.itemId) ?? draft.projects[0];
      setActiveProjectId(chosen?.id ?? '');
      setProjectTagsInput(chosen ? chosen.tags.join(', ') : '');
    }
  }, [draft, target]);

  // Escape closes active contextual inspector
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && target) {
        e.preventDefault();
        onSelectTarget(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onSelectTarget, target]);

  const currentProject =
    localProjects.find(p => p.id === activeProjectId) ?? localProjects[0];

  const handleSelectProjectInPanel = (id: string) => {
    const found = localProjects.find(p => p.id === id);
    setActiveProjectId(id);
    setProjectTagsInput(found ? found.tags.join(', ') : '');
  };

  const handleProfilePhotoFile = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const err = validateImageFile(file, false);
    if (err) {
      onStatus(err, true);
      return;
    }
    setBusy(true);
    setUploadProgress(0);
    try {
      const uploaded = await uploadPortfolioImage(
        'profile',
        file,
        undefined,
        pct => setUploadProgress(pct)
      );
      setPendingPhotoPreview({
        ref: uploaded.downloadUrl,
        previewUrl: uploaded.downloadUrl,
        fileName: file.name,
      });
      setLocalProfile(prev => ({
        ...prev,
        profileImageUrl: uploaded.downloadUrl,
      }));
      onStatus(
        `Uploaded "${file.name}" to Firebase Storage. Click Apply Photo, then Publish Live.`
      );
    } catch (uploadErr) {
      onStatus(
        uploadErr instanceof Error ? uploadErr.message : 'Cloud upload failed.',
        true
      );
    } finally {
      setBusy(false);
      setUploadProgress(null);
    }
  };

  const handleResumeUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const err = validatePdfFile(file);
    if (err) {
      onStatus(err, true);
      return;
    }
    setBusy(true);
    setUploadProgress(0);
    try {
      const uploaded = await uploadPortfolioResume(file, pct =>
        setUploadProgress(pct)
      );
      setLocalProfile(prev => ({
        ...prev,
        resumeUrl: uploaded.downloadUrl,
        resumeFileName: file.name,
        resumeUploadedAt: new Date().toISOString(),
      }));
      onStatus(
        `Uploaded "${file.name}" to Firebase Storage. Click Apply, then Publish Live.`
      );
    } catch (uploadErr) {
      onStatus(
        uploadErr instanceof Error ? uploadErr.message : 'PDF upload failed.',
        true
      );
    } finally {
      setBusy(false);
      setUploadProgress(null);
    }
  };

  const handleProjectImagesUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (!currentProject || files.length === 0) return;

    for (const file of files) {
      const err = validateImageFile(file, true);
      if (err) {
        onStatus(`${file.name}: ${err}`, true);
        return;
      }
    }

    setBusy(true);
    setUploadProgress(0);
    try {
      const added: Array<{ url: string; alt: string }> = [];
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const uploaded = await uploadPortfolioImage(
          'project',
          file,
          currentProject.id,
          pct =>
            setUploadProgress(
              Math.round(((i + pct / 100) / files.length) * 100)
            )
        );
        added.push({
          url: uploaded.downloadUrl,
          alt: `${currentProject.title || 'Project'} preview`,
        });
      }
      setLocalProjects(prev =>
        prev.map(p =>
          p.id === currentProject.id
            ? { ...p, images: [...p.images, ...added] }
            : p
        )
      );
      onStatus(
        `Uploaded ${added.length} image(s) to Firebase Storage. Apply & Publish Live to share globally.`
      );
    } catch (uploadErr) {
      onStatus(
        uploadErr instanceof Error ? uploadErr.message : 'Cloud upload failed.',
        true
      );
    } finally {
      setBusy(false);
      setUploadProgress(null);
    }
  };

  const handleReplaceProjectImage = async (
    imgIdx: number,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!currentProject || !file) return;
    const err = validateImageFile(file, true);
    if (err) {
      onStatus(err, true);
      return;
    }
    setBusy(true);
    setUploadProgress(0);
    try {
      const uploaded = await uploadPortfolioImage(
        'project',
        file,
        currentProject.id,
        pct => setUploadProgress(pct)
      );
      setLocalProjects(prev =>
        prev.map(p => {
          if (p.id !== currentProject.id) return p;
          const imgs = [...p.images];
          imgs[imgIdx] = {
            ...imgs[imgIdx],
            url: uploaded.downloadUrl,
            alt: imgs[imgIdx].alt || `${p.title || 'Project'} preview`,
          };
          return { ...p, images: imgs };
        })
      );
      onStatus(
        'Project screenshot uploaded to Firebase Storage. Apply & Publish Live.'
      );
    } catch (uploadErr) {
      onStatus(
        uploadErr instanceof Error ? uploadErr.message : 'Replace failed.',
        true
      );
    } finally {
      setBusy(false);
      setUploadProgress(null);
    }
  };

  const handleApplyCurrentTarget = (e: React.FormEvent) => {
    e.preventDefault();
    if (!target) return;

    const nextProfile = { ...localProfile };
    if (target.kind === 'hero-heading' && !nextProfile.displayName.trim()) {
      onStatus('Display name is required.', true);
      return;
    }

    if (target.kind === 'hero-cta' || target.kind === 'about-cta') {
      const dest = nextProfile.contactDestination.trim();
      if (
        dest &&
        !dest.startsWith('mailto:') &&
        !isSafeHttpUrl(dest)
      ) {
        onStatus(
          'Contact destination must be a mailto: address or http(s) URL.',
          true
        );
        return;
      }
    }

    if (target.kind === 'hero-left') {
      nextProfile.heroLeftTags = leftTagsInput
        .split(',')
        .map(s => s.trim())
        .filter(Boolean)
        .slice(0, 8);
    }

    if (target.kind === 'hero-right') {
      nextProfile.heroRightTags = rightTagsInput
        .split(',')
        .map(s => s.trim())
        .filter(Boolean)
        .slice(0, 8);
    }

    if (target.kind === 'socials-resume') {
      if (
        nextProfile.linkedinUrl.trim() &&
        !isSafeHttpUrl(nextProfile.linkedinUrl)
      ) {
        onStatus('LinkedIn URL must start with https:// or http://.', true);
        return;
      }
      if (
        nextProfile.githubUrl.trim() &&
        !isSafeHttpUrl(nextProfile.githubUrl)
      ) {
        onStatus('GitHub URL must start with https:// or http://.', true);
        return;
      }
      for (const s of nextProfile.extraSocials) {
        if ((s.label.trim() || s.url.trim()) && !isSafeHttpUrl(s.url)) {
          onStatus(
            `Social link "${s.label || 'Extra'}" must start with https:// or http://.`,
            true
          );
          return;
        }
      }
      nextProfile.extraSocials = nextProfile.extraSocials.filter(
        s => s.label.trim() && isSafeHttpUrl(s.url)
      );
    }

    let nextProjects = localProjects;
    if (target.kind === 'project') {
      const parsedTags = projectTagsInput
        .split(',')
        .map(s => s.trim())
        .filter(Boolean)
        .slice(0, 12);

      nextProjects = localProjects.map((p, idx) => {
        const updated =
          p.id === currentProject?.id ? { ...p, tags: parsedTags } : p;
        return { ...updated, sortOrder: idx };
      });

      for (const p of nextProjects) {
        if (!p.title.trim()) {
          onStatus('Every project must have a title.', true);
          return;
        }
        if (p.liveUrl.trim() && !isSafeHttpUrl(p.liveUrl)) {
          onStatus(
            `Project "${p.title}" live URL must start with https:// or http://.`,
            true
          );
          return;
        }
        if (p.githubUrl.trim() && !isSafeHttpUrl(p.githubUrl)) {
          onStatus(
            `Project "${p.title}" GitHub URL must start with https:// or http://.`,
            true
          );
          return;
        }
        for (const img of p.images) {
          if (img.url.trim() && !isSafeAssetOrHttpUrl(img.url)) {
            onStatus(
              `Invalid image URL in "${p.title}". Use an upload or http(s) URL.`,
              true
            );
            return;
          }
        }
      }
    }

    onApplyDraft({
      ...draft,
      profile: nextProfile,
      skills: localSkills
        .filter(s => s.name.trim().length > 0)
        .map((s, idx) => ({ ...s, sortOrder: idx })),
      education: localEducation.map((ed, idx) => ({ ...ed, sortOrder: idx })),
      services: localServices.map((sv, idx) => ({ ...sv, sortOrder: idx })),
      projects: nextProjects.map((pr, idx) => ({
        ...pr,
        images: pr.images.filter(i => i.url.trim().length > 0),
        sortOrder: idx,
      })),
    });

    onSelectTarget(null);
    onStatus('Applied to draft. Click "Publish Live" to update all visitors globally.');
  };

  const targetTitleMap: Record<EditTarget['kind'], string> = {
    'hero-nav': 'Navigation Labels',
    'hero-heading': 'Hero Heading & Name',
    'hero-left': 'Hero Left Module',
    'hero-right': 'Hero Right Module',
    'hero-portrait': 'Profile / Living Portrait Photo',
    'hero-cta': 'Hero CTA Button & Intro Tagline',
    'about-heading': 'About Heading',
    'about-copy': 'About Narrative & Bio',
    'about-cta': 'About CTA Button',
    education: 'Education Entries',
    skills: 'Skills & Categories',
    'socials-resume': 'Contact, Socials & Resume PDF',
    'services-heading': 'Services Section Heading',
    service: 'Services List',
    'projects-heading': 'Projects Section Heading',
    project: 'Project Card & Screenshots',
    'project-text': 'Project Card Inner Text',
    'project-media': 'Project Card Screenshots',
    footer: 'Footer Signature',
  };

  const activeElementId = getElementIdForTarget(
    target,
    currentProject?.id,
    localServices[0]?.id
  );
  const activeCapability = activeElementId
    ? getLayoutCapability(activeElementId)
    : null;
  const activeLayoutBox = activeElementId
    ? livePreviewBox && livePreviewBox.elementId === activeElementId
      ? livePreviewBox.box
      : resolveLayoutBox(draft.layouts, activeElementId, activeBreakpoint)
    : {};

  const isVisualFirstTarget =
    target?.kind === 'hero-portrait' ||
    target?.kind === 'about-cta' ||
    target?.kind === 'project-text' ||
    target?.kind === 'project-media';

  const layoutPanelEl =
    activeElementId && activeCapability ? (
      <LayoutControlsPanel
        elementId={activeElementId}
        breakpoint={activeBreakpoint}
        box={activeLayoutBox}
        onChange={nextBox => onUpdateLayoutBox(activeElementId, nextBox)}
        onResetElement={() => onResetElementLayout(activeElementId)}
        onResetSection={() => onResetSectionLayout(activeCapability.section)}
      />
    ) : null;

  return (
    <>
      {/* Floating Top Owner Edit Bar */}
      <div className="fixed top-3 left-1/2 -translate-x-1/2 z-50 w-[min(97vw,1260px)] rounded-2xl border border-[#D7E2EA]/25 bg-[#0C0C0C]/95 backdrop-blur-md text-[#D7E2EA] px-3 sm:px-4 py-2.5 shadow-2xl flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-widest text-[#BBCCD7]">
            Owner Edit · Firebase
          </span>
          {ownerEmail && (
            <span className="hidden xl:inline text-[10px] text-[#D7E2EA]/55 max-w-[160px] truncate">
              {ownerEmail}
            </span>
          )}
          <span className="px-2 py-0.5 rounded-full text-[10px] uppercase tracking-wider bg-[#D7E2EA]/10 text-[#D7E2EA]/75 tabular-nums">
            Rev #{publishedRevision}
          </span>
          {hasUnsavedChanges ? (
            <span className="px-2 py-0.5 rounded-full text-[10px] uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-500/35">
              Unpublished
            </span>
          ) : lastSavedAt ? (
            <span className="px-2 py-0.5 rounded-full text-[10px] uppercase tracking-wider bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
              Live
            </span>
          ) : null}

          {/* Responsive Breakpoint Selector & Viewport Preview */}
          <div
            role="group"
            aria-label="Layout breakpoint selector"
            className="inline-flex items-center rounded-full border border-[#D7E2EA]/20 bg-[#141414] p-0.5 text-[10px] uppercase tracking-wider"
          >
            {(
              [
                { id: 'auto', label: 'Auto', icon: null },
                { id: 'desktop', label: 'Desktop', icon: Monitor },
                { id: 'tablet', label: 'Tablet', icon: Tablet },
                { id: 'mobile', label: 'Mobile', icon: Smartphone },
              ] as const
            ).map(bp => {
              const Icon = bp.icon;
              const isSelected = breakpointMode === bp.id;
              return (
                <button
                  key={bp.id}
                  type="button"
                  onClick={() => onChangeBreakpointMode(bp.id)}
                  title={
                    bp.id === 'auto'
                      ? `Auto-detect viewport (${activeBreakpoint})`
                      : `Preview & edit ${bp.label} layout`
                  }
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-full cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-[#D7E2EA] text-[#0C0C0C] font-semibold'
                      : 'text-[#D7E2EA]/70 hover:text-white'
                  }`}
                >
                  {Icon && <Icon className="w-3 h-3" />}
                  <span>{bp.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {canUndo && (
            <button
              type="button"
              disabled={publishing || savingDraft}
              onClick={onUndo}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border border-[#D7E2EA]/25 text-[11px] uppercase tracking-wider hover:bg-[#D7E2EA]/10 cursor-pointer disabled:opacity-40"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>Undo</span>
            </button>
          )}

          {hasUnsavedChanges && (
            <button
              type="button"
              disabled={publishing || savingDraft}
              onClick={onDiscardUnsaved}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border border-amber-400/35 text-[11px] uppercase tracking-wider text-amber-200 hover:bg-amber-500/15 cursor-pointer disabled:opacity-40"
              title="Discard unsaved edits and restore last published state"
            >
              <span>Cancel</span>
            </button>
          )}

          <button
            type="button"
            onClick={onTogglePreview}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border border-[#BBCCD7]/40 text-[11px] uppercase tracking-wider text-[#BBCCD7] hover:bg-[#BBCCD7]/10 cursor-pointer"
          >
            {previewMode ? (
              <>
                <EyeOff className="w-3.5 h-3.5" />
                <span>Resume</span>
              </>
            ) : (
              <>
                <Eye className="w-3.5 h-3.5" />
                <span>Preview</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={publishing || savingDraft}
            onClick={onSaveDraft}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[#D7E2EA]/30 text-[11px] uppercase tracking-wider hover:bg-[#D7E2EA]/10 cursor-pointer disabled:opacity-45"
            title="Save private cloud draft (not visible to public visitors until published)"
          >
            {savingDraft ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">Save Draft</span>
          </button>

          <button
            type="button"
            disabled={publishing || savingDraft}
            onClick={() => onPublish(false)}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-[11px] font-medium uppercase tracking-widest text-white cursor-pointer disabled:opacity-50"
            style={{
              background:
                'linear-gradient(123deg, #18011F 7%, #B600A8 37%, #7621B0 72%, #BE4C00 100%)',
              outline: '1.5px solid white',
              outlineOffset: '-2px',
            }}
          >
            {publishing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <CloudUpload className="w-3.5 h-3.5" />
            )}
            <span>{publishing ? 'Publishing...' : 'Publish Live'}</span>
          </button>

          <button
            type="button"
            disabled={publishing || savingDraft}
            onClick={() => setConfirmReset(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border border-red-400/35 text-[11px] uppercase tracking-wider text-red-200 hover:bg-red-950/35 cursor-pointer disabled:opacity-40"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Defaults</span>
          </button>

          <button
            type="button"
            onClick={onOpenFullStudio}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border border-[#D7E2EA]/25 text-[11px] uppercase tracking-wider hover:bg-[#D7E2EA]/10 cursor-pointer"
            title="Open Full /admin Studio (JSON backup & 59-frame Living Portrait)"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Studio</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (hasUnsavedChanges) setConfirmExit(true);
              else onExit();
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#D7E2EA] text-[#0C0C0C] text-[11px] font-semibold uppercase tracking-wider cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>Exit</span>
          </button>

          <button
            type="button"
            onClick={onSignOut}
            title="Sign out of owner session and return to visitor read-only view"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border border-[#D7E2EA]/25 text-[11px] uppercase tracking-wider text-[#D7E2EA]/80 hover:text-white hover:bg-[#D7E2EA]/10 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sign Out</span>
          </button>
        </div>
      </div>

      {/* Concurrency Conflict Resolution Banner */}
      {publishConflict && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 w-[min(94vw,680px)] rounded-2xl border border-amber-400/50 bg-[#1a1204]/95 backdrop-blur-md text-amber-100 px-4 py-3 shadow-2xl flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-start gap-2 flex-1 min-w-[220px]">
            <AlertCircle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
            <span>
              Another session published <strong>Rev #{publishConflict.serverRevision}</strong>{' '}
              while you were editing <strong>Rev #{publishConflict.expectedRevision}</strong>.
              Your unsaved draft is intact.
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onReloadLatest}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-amber-300/40 text-[11px] uppercase tracking-wider hover:bg-amber-400/15 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Reload Latest</span>
            </button>
            <button
              type="button"
              disabled={publishing}
              onClick={() => onPublish(true)}
              className="px-3.5 py-1.5 rounded-full bg-amber-400 text-[#0C0C0C] text-[11px] font-semibold uppercase tracking-wider cursor-pointer disabled:opacity-50"
            >
              Publish Mine Anyway
            </button>
          </div>
        </div>
      )}

      {/* Toast Status */}
      {status && (
        <div
          className={`fixed bottom-4 left-4 z-50 max-w-md rounded-2xl border px-4 py-3 text-xs flex items-center gap-2.5 shadow-xl ${
            status.isError
              ? 'border-red-400/50 bg-[#1a0a0a]/95 text-red-200'
              : 'border-emerald-400/40 bg-[#0C0C0C]/95 text-emerald-200'
          }`}
        >
          {status.isError ? (
            <AlertCircle className="w-4 h-4 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          )}
          <span className="flex-1">{status.text}</span>
          <button
            type="button"
            onClick={onDismissStatus}
            className="opacity-70 hover:opacity-100 cursor-pointer"
            aria-label="Dismiss status"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Contextual Click-to-Edit Inspector Panel */}
      {target && !previewMode && (
        <aside
          aria-label={targetTitleMap[target.kind]}
          className="fixed bottom-4 right-4 z-50 w-[min(94vw,470px)] max-h-[80vh] overflow-y-auto rounded-[28px] border border-[#D7E2EA]/25 bg-[#0C0C0C]/98 backdrop-blur-md text-[#D7E2EA] p-5 shadow-2xl flex flex-col gap-4"
        >
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#D7E2EA]/15">
            <div>
              <p className="text-[10px] uppercase tracking-widest text-[#BBCCD7]">
                {activeCapability?.scope || 'Editing Selection'}
              </p>
              <h3 className="text-base font-bold uppercase tracking-tight">
                {targetTitleMap[target.kind]}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onSelectTarget(null)}
              aria-label="Close inspector"
              className="p-2 rounded-full border border-[#D7E2EA]/20 hover:border-[#D7E2EA]/50 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Card vs Inner Element Layer Switcher for Projects */}
          {(target.kind === 'project' ||
            target.kind === 'project-text' ||
            target.kind === 'project-media') &&
            currentProject && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] uppercase tracking-wider text-[#D7E2EA]/55 mr-1">
                  Target:
                </span>
                {(
                  [
                    { kind: 'project', label: 'Whole Card' },
                    { kind: 'project-text', label: 'Inner Text' },
                    { kind: 'project-media', label: 'Screenshots' },
                  ] as const
                ).map(opt => (
                  <button
                    key={opt.kind}
                    type="button"
                    onClick={() =>
                      onSelectTarget({
                        kind: opt.kind,
                        itemId: currentProject.id,
                      })
                    }
                    className={`px-2.5 py-1 rounded-full text-[10px] uppercase tracking-wider cursor-pointer ${
                      target.kind === opt.kind
                        ? 'bg-[#B600A8] text-white font-semibold'
                        : 'border border-[#D7E2EA]/20 text-[#D7E2EA]/75 hover:border-[#D7E2EA]/50'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

          {isVisualFirstTarget && layoutPanelEl}

          <form onSubmit={handleApplyCurrentTarget} className="flex flex-col gap-3.5">
            {target.kind === 'hero-nav' && (
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1 text-[11px] uppercase tracking-wider text-[#D7E2EA]/70">
                  <span>Nav Link 1</span>
                  <input
                    type="text"
                    maxLength={30}
                    value={localProfile.navAboutLabel ?? 'About'}
                    onChange={e =>
                      setLocalProfile({
                        ...localProfile,
                        navAboutLabel: e.target.value,
                      })
                    }
                    className="rounded-xl border border-[#D7E2EA]/20 bg-[#141414] px-3 py-2 text-sm text-[#D7E2EA]"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] uppercase tracking-wider text-[#D7E2EA]/70">
                  <span>Nav Link 2</span>
                  <input
                    type="text"
                    maxLength={30}
                    value={localProfile.navPriceLabel ?? 'Price'}
                    onChange={e =>
                      setLocalProfile({
                        ...localProfile,
                        navPriceLabel: e.target.value,
                      })
                    }
                    className="rounded-xl border border-[#D7E2EA]/20 bg-[#141414] px-3 py-2 text-sm text-[#D7E2EA]"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] uppercase tracking-wider text-[#D7E2EA]/70">
                  <span>Nav Link 3</span>
                  <input
                    type="text"
                    maxLength={30}
                    value={localProfile.navProjectsLabel ?? 'Projects'}
                    onChange={e =>
                      setLocalProfile({
                        ...localProfile,
                        navProjectsLabel: e.target.value,
                      })
                    }
                    className="rounded-xl border border-[#D7E2EA]/20 bg-[#141414] px-3 py-2 text-sm text-[#D7E2EA]"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] uppercase tracking-wider text-[#D7E2EA]/70">
                  <span>Nav Link 4</span>
                  <input
                    type="text"
                    maxLength={30}
                    value={localProfile.navContactLabel ?? 'Contact'}
                    onChange={e =>
                      setLocalProfile({
                        ...localProfile,
                        navContactLabel: e.target.value,
                      })
                    }
                    className="rounded-xl border border-[#D7E2EA]/20 bg-[#141414] px-3 py-2 text-sm text-[#D7E2EA]"
                  />
                </label>
              </div>
            )}

            {target.kind === 'hero-heading' && (
              <>
                <label className="flex flex-col gap-1 text-[11px] uppercase tracking-wider text-[#D7E2EA]/70">
                  <span>Hero Display Heading</span>
                  <input
                    type="text"
                    maxLength={120}
                    value={
                      localProfile.heroHeading ??
                      `Hi, I am ${localProfile.displayName || 'Vinoth'}`
                    }
                    onChange={e =>
                      setLocalProfile({
                        ...localProfile,
                        heroHeading: e.target.value,
                      })
                    }
                    className="rounded-xl border border-[#D7E2EA]/20 bg-[#141414] px-3 py-2 text-sm text-[#D7E2EA]"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] uppercase tracking-wider text-[#D7E2EA]/70">
                  <span>Owner Display Name</span>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={localProfile.displayName}
                    onChange={e =>
                      setLocalProfile({
                        ...localProfile,
                        displayName: e.target.value,
                      })
                    }
                    className="rounded-xl border border-[#D7E2EA]/20 bg-[#141414] px-3 py-2 text-sm text-[#D7E2EA]"
                  />
                </label>
              </>
            )}

            {target.kind === 'hero-left' && (
              <>
                <label className="flex items-center justify-between gap-3 rounded-xl border border-[#D7E2EA]/15 bg-[#141414] px-3 py-2 text-xs">
                  <span>Show Left &amp; Right Hero Side Modules</span>
                  <input
                    type="checkbox"
                    checked={localProfile.showHeroSideModules !== false}
                    onChange={e =>
                      setLocalProfile({
                        ...localProfile,
                        showHeroSideModules: e.target.checked,
                      })
                    }
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] uppercase tracking-wider text-[#D7E2EA]/70">
                  <span>Eyebrow Label</span>
                  <input
                    type="text"
                    maxLength={60}
                    value={localProfile.heroLeftLabel ?? ''}
                    onChange={e =>
                      setLocalProfile({
                        ...localProfile,
                        heroLeftLabel: e.target.value,
                      })
                    }
                    className="rounded-xl border border-[#D7E2EA]/20 bg-[#141414] px-3 py-2 text-sm text-[#D7E2EA]"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] uppercase tracking-wider text-[#D7E2EA]/70">
                  <span>Left Headline</span>
                  <input
                    type="text"
                    maxLength={100}
                    value={localProfile.heroLeftTitle ?? ''}
                    onChange={e =>
                      setLocalProfile({
                        ...localProfile,
                        heroLeftTitle: e.target.value,
                      })
                    }
                    className="rounded-xl border border-[#D7E2EA]/20 bg-[#141414] px-3 py-2 text-sm text-[#D7E2EA]"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] uppercase tracking-wider text-[#D7E2EA]/70">
                  <span>Left Subtitle</span>
                  <input
                    type="text"
                    maxLength={120}
                    value={localProfile.heroLeftSubtitle ?? ''}
                    onChange={e =>
                      setLocalProfile({
                        ...localProfile,
                        heroLeftSubtitle: e.target.value,
                      })
                    }
                    className="rounded-xl border border-[#D7E2EA]/20 bg-[#141414] px-3 py-2 text-sm text-[#D7E2EA]"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] uppercase tracking-wider text-[#D7E2EA]/70">
                  <span>Discipline Chips (comma-separated)</span>
                  <input
                    type="text"
                    value={leftTagsInput}
                    onChange={e => setLeftTagsInput(e.target.value)}
                    placeholder="3D Modeling, Rendering, Motion Design"
                    className="rounded-xl border border-[#D7E2EA]/20 bg-[#141414] px-3 py-2 text-sm text-[#D7E2EA]"
                  />
                </label>
              </>
            )}

            {target.kind === 'hero-right' && (
              <>
                <label className="flex items-center justify-between gap-3 rounded-xl border border-[#D7E2EA]/15 bg-[#141414] px-3 py-2 text-xs">
                  <span>Show Left &amp; Right Hero Side Modules</span>
                  <input
                    type="checkbox"
                    checked={localProfile.showHeroSideModules !== false}
                    onChange={e =>
                      setLocalProfile({
                        ...localProfile,
                        showHeroSideModules: e.target.checked,
                      })
                    }
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] uppercase tracking-wider text-[#D7E2EA]/70">
                  <span>Eyebrow Label</span>
                  <input
                    type="text"
                    maxLength={60}
                    value={localProfile.heroRightLabel ?? ''}
                    onChange={e =>
                      setLocalProfile({
                        ...localProfile,
                        heroRightLabel: e.target.value,
                      })
                    }
                    className="rounded-xl border border-[#D7E2EA]/20 bg-[#141414] px-3 py-2 text-sm text-[#D7E2EA]"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] uppercase tracking-wider text-[#D7E2EA]/70">
                  <span>Right Headline</span>
                  <input
                    type="text"
                    maxLength={100}
                    value={localProfile.heroRightTitle ?? ''}
                    onChange={e =>
                      setLocalProfile({
                        ...localProfile,
                        heroRightTitle: e.target.value,
                      })
                    }
                    className="rounded-xl border border-[#D7E2EA]/20 bg-[#141414] px-3 py-2 text-sm text-[#D7E2EA]"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] uppercase tracking-wider text-[#D7E2EA]/70">
                  <span>Right Description</span>
                  <textarea
                    rows={2}
                    maxLength={220}
                    value={localProfile.heroRightSubtitle ?? ''}
                    onChange={e =>
                      setLocalProfile({
                        ...localProfile,
                        heroRightSubtitle: e.target.value,
                      })
                    }
                    className="rounded-xl border border-[#D7E2EA]/20 bg-[#141414] px-3 py-2 text-sm text-[#D7E2EA] resize-none"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] uppercase tracking-wider text-[#D7E2EA]/70">
                  <span>Focus Tags (comma-separated)</span>
                  <input
                    type="text"
                    value={rightTagsInput}
                    onChange={e => setRightTagsInput(e.target.value)}
                    placeholder="Branding, Web Design, 3D Projects"
                    className="rounded-xl border border-[#D7E2EA]/20 bg-[#141414] px-3 py-2 text-sm text-[#D7E2EA]"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] uppercase tracking-wider text-[#D7E2EA]/70">
                  <span>Portrait Interaction Hint</span>
                  <input
                    type="text"
                    maxLength={80}
                    value={localProfile.heroInteractionHint ?? ''}
                    onChange={e =>
                      setLocalProfile({
                        ...localProfile,
                        heroInteractionHint: e.target.value,
                      })
                    }
                    className="rounded-xl border border-[#D7E2EA]/20 bg-[#141414] px-3 py-2 text-sm text-[#D7E2EA]"
                  />
                </label>
              </>
            )}

            {target.kind === 'hero-portrait' && (
              <div className="flex flex-col gap-3">
                <div className="flex items-center gap-4 rounded-2xl border border-[#D7E2EA]/15 bg-[#141414] p-3">
                  {pendingPhotoPreview ? (
                    <img
                      src={pendingPhotoPreview.previewUrl}
                      alt="Selected replacement preview"
                      className="w-16 h-20 rounded-xl object-cover bg-white border border-[#D7E2EA]/25"
                    />
                  ) : (
                    <ResolvedAssetImg
                      srcRef={localProfile.profileImageUrl}
                      alt="Current portrait"
                      className="w-16 h-20 rounded-xl object-cover bg-white border border-[#D7E2EA]/25"
                    />
                  )}
                  <div className="text-xs text-[#D7E2EA]/75 flex-1">
                    <p className="font-semibold text-[#D7E2EA]">
                      {pendingPhotoPreview
                        ? `Preview: ${pendingPhotoPreview.fileName}`
                        : 'Current Reference Portrait'}
                    </p>
                    <p className="mt-1 text-[11px] text-[#D7E2EA]/55">
                      PNG, JPEG, or WebP up to 10 MB. Uploaded to Firebase
                      Storage for global visibility across all visitor devices.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#D7E2EA]/30 text-xs uppercase tracking-wider hover:bg-[#D7E2EA]/10 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>
                      {busy
                        ? uploadProgress !== null
                          ? `Uploading ${uploadProgress}%`
                          : 'Uploading...'
                        : 'Upload New Photo'}
                    </span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleProfilePhotoFile}
                      className="sr-only"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setPendingPhotoPreview(null);
                      setLocalProfile(prev => ({
                        ...prev,
                        profileImageUrl: VINOTH_REFERENCE_PHOTO_URL,
                      }));
                    }}
                    className="px-4 py-2 rounded-full border border-[#D7E2EA]/20 text-xs uppercase tracking-wider hover:bg-[#D7E2EA]/10 cursor-pointer"
                  >
                    Restore Original Photo
                  </button>
                </div>

                <button
                  type="button"
                  onClick={onOpenFullStudio}
                  className="text-left text-xs text-[#BBCCD7] hover:underline cursor-pointer"
                >
                  Need to replace all 59 Living Portrait frames? Open Full Studio →
                </button>
              </div>
            )}

            {(target.kind === 'hero-cta' || target.kind === 'about-cta') && (
              <>
                <label className="flex flex-col gap-1 text-[11px] uppercase tracking-wider text-[#D7E2EA]/70">
                  <span>CTA Button Label</span>
                  <input
                    type="text"
                    maxLength={50}
                    value={localProfile.contactCtaLabel ?? 'Contact Me'}
                    onChange={e =>
                      setLocalProfile({
                        ...localProfile,
                        contactCtaLabel: e.target.value,
                      })
                    }
                    className="rounded-xl border border-[#D7E2EA]/20 bg-[#141414] px-3 py-2 text-sm text-[#D7E2EA]"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] uppercase tracking-wider text-[#D7E2EA]/70">
                  <span>Contact Destination (mailto:... or https://...)</span>
                  <input
                    type="text"
                    maxLength={300}
                    value={localProfile.contactDestination}
                    onChange={e =>
                      setLocalProfile({
                        ...localProfile,
                        contactDestination: e.target.value,
                      })
                    }
                    className="rounded-xl border border-[#D7E2EA]/20 bg-[#141414] px-3 py-2 text-sm text-[#D7E2EA]"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] uppercase tracking-wider text-[#D7E2EA]/70">
                  <span>Hero Tagline</span>
                  <textarea
                    rows={2}
                    maxLength={300}
                    value={localProfile.heroTagline}
                    onChange={e =>
                      setLocalProfile({
                        ...localProfile,
                        heroTagline: e.target.value,
                      })
                    }
                    className="rounded-xl border border-[#D7E2EA]/20 bg-[#141414] px-3 py-2 text-sm text-[#D7E2EA] resize-none"
                  />
                </label>
              </>
            )}

            {target.kind === 'about-heading' && (
              <label className="flex flex-col gap-1 text-[11px] uppercase tracking-wider text-[#D7E2EA]/70">
                <span>About Heading</span>
                <input
                  type="text"
                  maxLength={100}
                  value={localProfile.aboutHeading}
                  onChange={e =>
                    setLocalProfile({
                      ...localProfile,
                      aboutHeading: e.target.value,
                    })
                  }
                  className="rounded-xl border border-[#D7E2EA]/20 bg-[#141414] px-3 py-2 text-sm text-[#D7E2EA]"
                />
              </label>
            )}

            {target.kind === 'about-copy' && (
              <>
                <label className="flex flex-col gap-1 text-[11px] uppercase tracking-wider text-[#D7E2EA]/70">
                  <span>About Main Paragraph</span>
                  <textarea
                    rows={4}
                    maxLength={1200}
                    value={localProfile.aboutParagraph}
                    onChange={e =>
                      setLocalProfile({
                        ...localProfile,
                        aboutParagraph: e.target.value,
                      })
                    }
                    className="rounded-xl border border-[#D7E2EA]/20 bg-[#141414] px-3 py-2 text-sm text-[#D7E2EA] resize-none"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] uppercase tracking-wider text-[#D7E2EA]/70">
                  <span>Extended Bio (Optional)</span>
                  <textarea
                    rows={2}
                    maxLength={2000}
                    value={localProfile.bioText}
                    onChange={e =>
                      setLocalProfile({
                        ...localProfile,
                        bioText: e.target.value,
                      })
                    }
                    className="rounded-xl border border-[#D7E2EA]/20 bg-[#141414] px-3 py-2 text-sm text-[#D7E2EA] resize-none"
                  />
                </label>
              </>
            )}

            {target.kind === 'education' && (
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-[#D7E2EA]/70">
                    Education ({localEducation.length})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setLocalEducation(prev => [
                        ...prev,
                        {
                          id: `edu-${Date.now()}`,
                          course: '',
                          institution: '',
                          dates: '',
                          description: '',
                          sortOrder: prev.length,
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1 text-xs uppercase tracking-wider text-[#BBCCD7] hover:underline cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Entry</span>
                  </button>
                </div>
                {localEducation.map((edu, idx) => (
                  <div
                    key={edu.id}
                    className="rounded-xl border border-[#D7E2EA]/15 bg-[#141414] p-3 flex flex-col gap-2"
                  >
                    <input
                      type="text"
                      placeholder="Course / Degree"
                      value={edu.course}
                      onChange={e =>
                        setLocalEducation(prev =>
                          prev.map(x =>
                            x.id === edu.id
                              ? { ...x, course: e.target.value }
                              : x
                          )
                        )
                      }
                      className="rounded-lg border border-[#D7E2EA]/15 bg-[#0C0C0C] px-2.5 py-1.5 text-xs text-[#D7E2EA]"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        placeholder="Institution"
                        value={edu.institution}
                        onChange={e =>
                          setLocalEducation(prev =>
                            prev.map(x =>
                              x.id === edu.id
                                ? { ...x, institution: e.target.value }
                                : x
                            )
                          )
                        }
                        className="rounded-lg border border-[#D7E2EA]/15 bg-[#0C0C0C] px-2.5 py-1.5 text-xs text-[#D7E2EA]"
                      />
                      <input
                        type="text"
                        placeholder="Dates"
                        value={edu.dates}
                        onChange={e =>
                          setLocalEducation(prev =>
                            prev.map(x =>
                              x.id === edu.id
                                ? { ...x, dates: e.target.value }
                                : x
                            )
                          )
                        }
                        className="rounded-lg border border-[#D7E2EA]/15 bg-[#0C0C0C] px-2.5 py-1.5 text-xs text-[#D7E2EA]"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <input
                        type="text"
                        placeholder="Notes"
                        value={edu.description}
                        onChange={e =>
                          setLocalEducation(prev =>
                            prev.map(x =>
                              x.id === edu.id
                                ? { ...x, description: e.target.value }
                                : x
                            )
                          )
                        }
                        className="flex-1 rounded-lg border border-[#D7E2EA]/15 bg-[#0C0C0C] px-2.5 py-1.5 text-xs text-[#D7E2EA]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setLocalEducation(prev =>
                            prev.filter((_, i) => i !== idx)
                          )
                        }
                        aria-label="Remove education"
                        className="p-1.5 rounded-full border border-red-400/30 text-red-300 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
                <label className="flex flex-col gap-1 text-[11px] uppercase tracking-wider text-[#D7E2EA]/70">
                  <span>Contact Dialog Header Summary</span>
                  <input
                    type="text"
                    maxLength={300}
                    value={localProfile.educationSummary}
                    onChange={e =>
                      setLocalProfile({
                        ...localProfile,
                        educationSummary: e.target.value,
                      })
                    }
                    className="rounded-xl border border-[#D7E2EA]/20 bg-[#141414] px-3 py-2 text-xs text-[#D7E2EA]"
                  />
                </label>
              </div>
            )}

            {target.kind === 'skills' && (
              <div className="flex flex-col gap-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-[#D7E2EA]/70">
                    Skills ({localSkills.length})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setLocalSkills(prev => [
                        ...prev,
                        {
                          id: `skill-${Date.now()}`,
                          name: '',
                          category: 'Core',
                          levelDescription: '',
                          icon: '',
                          sortOrder: prev.length,
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1 text-xs uppercase tracking-wider text-[#BBCCD7] hover:underline cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Skill</span>
                  </button>
                </div>
                {localSkills.map((sk, idx) => (
                  <div
                    key={sk.id}
                    className="rounded-xl border border-[#D7E2EA]/15 bg-[#141414] p-2.5 flex flex-col gap-2"
                  >
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        placeholder="Skill label"
                        value={sk.name}
                        onChange={e =>
                          setLocalSkills(prev =>
                            prev.map(x =>
                              x.id === sk.id
                                ? { ...x, name: e.target.value }
                                : x
                            )
                          )
                        }
                        className="rounded-lg border border-[#D7E2EA]/15 bg-[#0C0C0C] px-2.5 py-1.5 text-xs text-[#D7E2EA]"
                      />
                      <input
                        type="text"
                        placeholder="Category"
                        value={sk.category}
                        onChange={e =>
                          setLocalSkills(prev =>
                            prev.map(x =>
                              x.id === sk.id
                                ? { ...x, category: e.target.value }
                                : x
                            )
                          )
                        }
                        className="rounded-lg border border-[#D7E2EA]/15 bg-[#0C0C0C] px-2.5 py-1.5 text-xs text-[#D7E2EA]"
                      />
                    </div>
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => {
                          const next = [...localSkills];
                          const [m] = next.splice(idx, 1);
                          next.splice(idx - 1, 0, m);
                          setLocalSkills(next);
                        }}
                        aria-label="Move skill up"
                        className="p-1.5 rounded-full border border-[#D7E2EA]/20 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === localSkills.length - 1}
                        onClick={() => {
                          const next = [...localSkills];
                          const [m] = next.splice(idx, 1);
                          next.splice(idx + 1, 0, m);
                          setLocalSkills(next);
                        }}
                        aria-label="Move skill down"
                        className="p-1.5 rounded-full border border-[#D7E2EA]/20 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setLocalSkills(prev =>
                            prev.filter((_, i) => i !== idx)
                          )
                        }
                        aria-label="Delete skill"
                        className="p-1.5 rounded-full border border-red-400/30 text-red-300 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {target.kind === 'socials-resume' && (
              <div className="flex flex-col gap-3">
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="flex flex-col gap-1 text-[11px] uppercase tracking-wider text-[#D7E2EA]/70">
                    <span>Email</span>
                    <input
                      type="email"
                      maxLength={254}
                      value={localProfile.email}
                      onChange={e =>
                        setLocalProfile({
                          ...localProfile,
                          email: e.target.value,
                        })
                      }
                      className="rounded-xl border border-[#D7E2EA]/20 bg-[#141414] px-3 py-2 text-xs text-[#D7E2EA]"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-[11px] uppercase tracking-wider text-[#D7E2EA]/70">
                    <span>Location</span>
                    <input
                      type="text"
                      maxLength={140}
                      value={localProfile.location}
                      onChange={e =>
                        setLocalProfile({
                          ...localProfile,
                          location: e.target.value,
                        })
                      }
                      className="rounded-xl border border-[#D7E2EA]/20 bg-[#141414] px-3 py-2 text-xs text-[#D7E2EA]"
                    />
                  </label>
                </div>

                <label className="flex flex-col gap-1 text-[11px] uppercase tracking-wider text-[#D7E2EA]/70">
                  <span>LinkedIn URL</span>
                  <input
                    type="url"
                    value={localProfile.linkedinUrl}
                    onChange={e =>
                      setLocalProfile({
                        ...localProfile,
                        linkedinUrl: e.target.value,
                      })
                    }
                    placeholder="https://linkedin.com/in/..."
                    className="rounded-xl border border-[#D7E2EA]/20 bg-[#141414] px-3 py-2 text-xs text-[#D7E2EA]"
                  />
                </label>

                <label className="flex flex-col gap-1 text-[11px] uppercase tracking-wider text-[#D7E2EA]/70">
                  <span>GitHub URL</span>
                  <input
                    type="url"
                    value={localProfile.githubUrl}
                    onChange={e =>
                      setLocalProfile({
                        ...localProfile,
                        githubUrl: e.target.value,
                      })
                    }
                    placeholder="https://github.com/..."
                    className="rounded-xl border border-[#D7E2EA]/20 bg-[#141414] px-3 py-2 text-xs text-[#D7E2EA]"
                  />
                </label>

                <div className="rounded-xl border border-[#D7E2EA]/15 bg-[#141414] p-3 flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] uppercase tracking-wider text-[#BBCCD7]">
                      Extra Socials
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setLocalProfile({
                          ...localProfile,
                          extraSocials: [
                            ...localProfile.extraSocials,
                            { label: '', url: '' },
                          ],
                        })
                      }
                      className="text-xs text-[#D7E2EA] hover:underline cursor-pointer"
                    >
                      + Add Link
                    </button>
                  </div>
                  {localProfile.extraSocials.map((soc, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="text"
                        placeholder="Label"
                        value={soc.label}
                        onChange={e => {
                          const next = [...localProfile.extraSocials];
                          next[idx] = { ...next[idx], label: e.target.value };
                          setLocalProfile({
                            ...localProfile,
                            extraSocials: next,
                          });
                        }}
                        className="w-24 rounded border border-[#D7E2EA]/15 bg-[#0C0C0C] px-2 py-1 text-xs text-[#D7E2EA]"
                      />
                      <input
                        type="url"
                        placeholder="https://..."
                        value={soc.url}
                        onChange={e => {
                          const next = [...localProfile.extraSocials];
                          next[idx] = { ...next[idx], url: e.target.value };
                          setLocalProfile({
                            ...localProfile,
                            extraSocials: next,
                          });
                        }}
                        className="flex-1 rounded border border-[#D7E2EA]/15 bg-[#0C0C0C] px-2 py-1 text-xs text-[#D7E2EA]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setLocalProfile({
                            ...localProfile,
                            extraSocials: localProfile.extraSocials.filter(
                              (_, i) => i !== idx
                            ),
                          })
                        }
                        className="p-1 text-red-300 cursor-pointer"
                        aria-label="Remove social"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="rounded-xl border border-[#D7E2EA]/15 bg-[#141414] p-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="w-4 h-4 text-[#BBCCD7] shrink-0" />
                    <span className="text-xs truncate">
                      {localProfile.resumeFileName || 'No PDF uploaded'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <label className="px-3 py-1 rounded-full border border-[#D7E2EA]/25 text-[11px] uppercase tracking-wider hover:bg-[#D7E2EA]/10 cursor-pointer">
                      {localProfile.resumeUrl ? 'Replace PDF' : 'Upload PDF'}
                      <input
                        type="file"
                        accept="application/pdf,.pdf"
                        onChange={handleResumeUpload}
                        className="sr-only"
                      />
                    </label>
                    {localProfile.resumeUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setLocalProfile({
                            ...localProfile,
                            resumeUrl: '',
                            resumeFileName: '',
                            resumeUploadedAt: null,
                          })
                        }
                        className="p-1 text-red-300 cursor-pointer"
                        aria-label="Clear PDF"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {target.kind === 'services-heading' && (
              <label className="flex flex-col gap-1 text-[11px] uppercase tracking-wider text-[#D7E2EA]/70">
                <span>Services Section Heading</span>
                <input
                  type="text"
                  maxLength={80}
                  value={localProfile.servicesHeading ?? 'Services'}
                  onChange={e =>
                    setLocalProfile({
                      ...localProfile,
                      servicesHeading: e.target.value,
                    })
                  }
                  className="rounded-xl border border-[#D7E2EA]/20 bg-[#141414] px-3 py-2 text-sm text-[#D7E2EA]"
                />
              </label>
            )}

            {target.kind === 'service' && (
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-[#D7E2EA]/70">
                    Services ({localServices.length})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setLocalServices(prev => [
                        ...prev,
                        {
                          id: `service-${Date.now()}`,
                          number: String(prev.length + 1).padStart(2, '0'),
                          name: '',
                          description: '',
                          sortOrder: prev.length,
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1 text-xs uppercase tracking-wider text-[#BBCCD7] hover:underline cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Service</span>
                  </button>
                </div>
                {localServices.map((svc, idx) => (
                  <div
                    key={svc.id}
                    className={`rounded-xl border p-3 flex flex-col gap-2 ${
                      svc.id === target.itemId
                        ? 'border-[#B600A8] bg-[#18121a]'
                        : 'border-[#D7E2EA]/15 bg-[#141414]'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={svc.number}
                        onChange={e =>
                          setLocalServices(prev =>
                            prev.map(x =>
                              x.id === svc.id
                                ? { ...x, number: e.target.value }
                                : x
                            )
                          )
                        }
                        className="w-14 rounded-lg border border-[#D7E2EA]/15 bg-[#0C0C0C] px-2 py-1 text-xs text-[#D7E2EA]"
                      />
                      <input
                        type="text"
                        placeholder="Service name"
                        value={svc.name}
                        onChange={e =>
                          setLocalServices(prev =>
                            prev.map(x =>
                              x.id === svc.id
                                ? { ...x, name: e.target.value }
                                : x
                            )
                          )
                        }
                        className="flex-1 rounded-lg border border-[#D7E2EA]/15 bg-[#0C0C0C] px-2.5 py-1 text-xs text-[#D7E2EA]"
                      />
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => {
                          const next = [...localServices];
                          const [m] = next.splice(idx, 1);
                          next.splice(idx - 1, 0, m);
                          setLocalServices(next);
                        }}
                        aria-label="Move service up"
                        className="p-1 text-[#D7E2EA]/75 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === localServices.length - 1}
                        onClick={() => {
                          const next = [...localServices];
                          const [m] = next.splice(idx, 1);
                          next.splice(idx + 1, 0, m);
                          setLocalServices(next);
                        }}
                        aria-label="Move service down"
                        className="p-1 text-[#D7E2EA]/75 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setLocalServices(prev =>
                            prev.filter((_, i) => i !== idx)
                          )
                        }
                        aria-label="Delete service"
                        className="p-1 text-red-300 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      placeholder="Description"
                      value={svc.description}
                      onChange={e =>
                        setLocalServices(prev =>
                          prev.map(x =>
                            x.id === svc.id
                              ? { ...x, description: e.target.value }
                              : x
                          )
                        )
                      }
                      className="rounded-lg border border-[#D7E2EA]/15 bg-[#0C0C0C] px-2.5 py-1.5 text-xs text-[#D7E2EA] resize-none"
                    />
                  </div>
                ))}
              </div>
            )}

            {target.kind === 'projects-heading' && (
              <label className="flex flex-col gap-1 text-[11px] uppercase tracking-wider text-[#D7E2EA]/70">
                <span>Projects Section Heading</span>
                <input
                  type="text"
                  maxLength={80}
                  value={localProfile.projectsHeading ?? 'Project'}
                  onChange={e =>
                    setLocalProfile({
                      ...localProfile,
                      projectsHeading: e.target.value,
                    })
                  }
                  className="rounded-xl border border-[#D7E2EA]/20 bg-[#141414] px-3 py-2 text-sm text-[#D7E2EA]"
                />
              </label>
            )}

            {target.kind === 'project' && (
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {localProjects.map(p => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handleSelectProjectInPanel(p.id)}
                        className={`px-2.5 py-1 rounded-full text-[11px] uppercase tracking-wider cursor-pointer ${
                          p.id === currentProject?.id
                            ? 'bg-[#D7E2EA] text-[#0C0C0C] font-semibold'
                            : 'border border-[#D7E2EA]/20 text-[#D7E2EA]/70'
                        }`}
                      >
                        {p.number} · {p.title.slice(0, 12) || 'New'}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const newProj: ProjectItem = {
                        id: `proj-${Date.now()}`,
                        number: String(localProjects.length + 1).padStart(2, '0'),
                        title: 'New Project',
                        category: 'Personal',
                        projectType: 'Web / 3D',
                        description: '',
                        liveUrl: '',
                        githubUrl: '',
                        tags: [],
                        images: [],
                        sortOrder: localProjects.length,
                      };
                      setLocalProjects(prev => [...prev, newProj]);
                      setActiveProjectId(newProj.id);
                      setProjectTagsInput('');
                    }}
                    className="inline-flex items-center gap-1 text-xs text-[#BBCCD7] hover:underline cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                </div>

                {currentProject && (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        {(() => {
                          const idx = localProjects.findIndex(
                            p => p.id === currentProject.id
                          );
                          return (
                            <>
                              <button
                                type="button"
                                disabled={idx <= 0}
                                onClick={() => {
                                  const next = [...localProjects];
                                  const [m] = next.splice(idx, 1);
                                  next.splice(idx - 1, 0, m);
                                  setLocalProjects(next);
                                }}
                                className="px-2.5 py-1 rounded-full border border-[#D7E2EA]/20 text-[11px] disabled:opacity-30 cursor-pointer"
                              >
                                Move Up
                              </button>
                              <button
                                type="button"
                                disabled={idx >= localProjects.length - 1}
                                onClick={() => {
                                  const next = [...localProjects];
                                  const [m] = next.splice(idx, 1);
                                  next.splice(idx + 1, 0, m);
                                  setLocalProjects(next);
                                }}
                                className="px-2.5 py-1 rounded-full border border-[#D7E2EA]/20 text-[11px] disabled:opacity-30 cursor-pointer"
                              >
                                Move Down
                              </button>
                            </>
                          );
                        })()}
                      </div>
                      {localProjects.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            const remaining = localProjects.filter(
                              p => p.id !== currentProject.id
                            );
                            setLocalProjects(remaining);
                            if (remaining[0]) {
                              setActiveProjectId(remaining[0].id);
                              setProjectTagsInput(remaining[0].tags.join(', '));
                            }
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-red-400/30 text-[11px] text-red-300 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Remove</span>
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-[70px_1fr] gap-2">
                      <input
                        type="text"
                        placeholder="01"
                        maxLength={8}
                        value={currentProject.number}
                        onChange={e =>
                          setLocalProjects(prev =>
                            prev.map(p =>
                              p.id === currentProject.id
                                ? { ...p, number: e.target.value }
                                : p
                            )
                          )
                        }
                        className="rounded-xl border border-[#D7E2EA]/20 bg-[#141414] px-3 py-2 text-xs text-[#D7E2EA]"
                      />
                      <input
                        type="text"
                        required
                        placeholder="Project Title"
                        maxLength={120}
                        value={currentProject.title}
                        onChange={e =>
                          setLocalProjects(prev =>
                            prev.map(p =>
                              p.id === currentProject.id
                                ? { ...p, title: e.target.value }
                                : p
                            )
                          )
                        }
                        className="rounded-xl border border-[#D7E2EA]/20 bg-[#141414] px-3 py-2 text-xs text-[#D7E2EA]"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        placeholder="Category"
                        value={currentProject.category}
                        onChange={e =>
                          setLocalProjects(prev =>
                            prev.map(p =>
                              p.id === currentProject.id
                                ? { ...p, category: e.target.value }
                                : p
                            )
                          )
                        }
                        className="rounded-xl border border-[#D7E2EA]/20 bg-[#141414] px-3 py-2 text-xs text-[#D7E2EA]"
                      />
                      <input
                        type="text"
                        placeholder="Project Type"
                        value={currentProject.projectType}
                        onChange={e =>
                          setLocalProjects(prev =>
                            prev.map(p =>
                              p.id === currentProject.id
                                ? { ...p, projectType: e.target.value }
                                : p
                            )
                          )
                        }
                        className="rounded-xl border border-[#D7E2EA]/20 bg-[#141414] px-3 py-2 text-xs text-[#D7E2EA]"
                      />
                    </div>

                    <textarea
                      rows={2}
                      placeholder="Description"
                      value={currentProject.description}
                      onChange={e =>
                        setLocalProjects(prev =>
                          prev.map(p =>
                            p.id === currentProject.id
                              ? { ...p, description: e.target.value }
                              : p
                          )
                        )
                      }
                      className="rounded-xl border border-[#D7E2EA]/20 bg-[#141414] px-3 py-2 text-xs text-[#D7E2EA] resize-none"
                    />

                    <input
                      type="text"
                      placeholder="Tags (comma-separated)"
                      value={projectTagsInput}
                      onChange={e => setProjectTagsInput(e.target.value)}
                      className="rounded-xl border border-[#D7E2EA]/20 bg-[#141414] px-3 py-2 text-xs text-[#D7E2EA]"
                    />

                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="url"
                        placeholder="Live URL (https://...)"
                        value={currentProject.liveUrl}
                        onChange={e =>
                          setLocalProjects(prev =>
                            prev.map(p =>
                              p.id === currentProject.id
                                ? { ...p, liveUrl: e.target.value }
                                : p
                            )
                          )
                        }
                        className="rounded-xl border border-[#D7E2EA]/20 bg-[#141414] px-3 py-2 text-xs text-[#D7E2EA]"
                      />
                      <input
                        type="url"
                        placeholder="GitHub URL (https://...)"
                        value={currentProject.githubUrl}
                        onChange={e =>
                          setLocalProjects(prev =>
                            prev.map(p =>
                              p.id === currentProject.id
                                ? { ...p, githubUrl: e.target.value }
                                : p
                            )
                          )
                        }
                        className="rounded-xl border border-[#D7E2EA]/20 bg-[#141414] px-3 py-2 text-xs text-[#D7E2EA]"
                      />
                    </div>

                    <div className="rounded-xl border border-[#D7E2EA]/15 bg-[#141414] p-3 flex flex-col gap-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] uppercase tracking-wider text-[#BBCCD7]">
                          Screenshots ({currentProject.images.length})
                        </span>
                        <label className="inline-flex items-center gap-1 text-[11px] uppercase tracking-wider text-[#D7E2EA] hover:underline cursor-pointer">
                          <Upload className="w-3 h-3" />
                          <span>Add Image(s)</span>
                          <input
                            type="file"
                            multiple
                            accept="image/jpeg,image/png,image/webp,image/gif"
                            onChange={handleProjectImagesUpload}
                            className="sr-only"
                          />
                        </label>
                      </div>
                      {currentProject.images.map((img, i) => (
                        <div key={i} className="flex items-center gap-2">
                          <ResolvedAssetImg
                            srcRef={img.url}
                            alt={img.alt || 'Preview'}
                            className="w-12 h-9 rounded object-cover shrink-0 bg-[#0C0C0C]"
                          />
                          <input
                            type="text"
                            value={img.url}
                            onChange={e =>
                              setLocalProjects(prev =>
                                prev.map(p => {
                                  if (p.id !== currentProject.id) return p;
                                  const nextImgs = [...p.images];
                                  nextImgs[i] = {
                                    ...nextImgs[i],
                                    url: e.target.value,
                                  };
                                  return { ...p, images: nextImgs };
                                })
                              )
                            }
                            className="flex-1 rounded border border-[#D7E2EA]/15 bg-[#0C0C0C] px-2 py-1 text-[11px] text-[#D7E2EA]"
                          />
                          <label className="px-2 py-1 rounded border border-[#D7E2EA]/20 text-[10px] uppercase cursor-pointer">
                            File
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp,image/gif"
                              onChange={e => handleReplaceProjectImage(i, e)}
                              className="sr-only"
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              setLocalProjects(prev =>
                                prev.map(p =>
                                  p.id === currentProject.id
                                    ? {
                                        ...p,
                                        images: p.images.filter(
                                          (_, idx2) => idx2 !== i
                                        ),
                                      }
                                    : p
                                )
                              )
                            }
                            aria-label="Remove screenshot"
                            className="p-1 text-red-300 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}

            {target.kind === 'footer' && (
              <label className="flex flex-col gap-1 text-[11px] uppercase tracking-wider text-[#D7E2EA]/70">
                <span>Footer Text</span>
                <input
                  type="text"
                  maxLength={120}
                  value={
                    localProfile.footerText ??
                    `${localProfile.displayName || 'Vinoth'} · Portfolio`
                  }
                  onChange={e =>
                    setLocalProfile({
                      ...localProfile,
                      footerText: e.target.value,
                    })
                  }
                  className="rounded-xl border border-[#D7E2EA]/20 bg-[#141414] px-3 py-2 text-sm text-[#D7E2EA]"
                />
              </label>
            )}

            {!isVisualFirstTarget && layoutPanelEl}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#D7E2EA]/15">
              <button
                type="button"
                onClick={() => onSelectTarget(null)}
                className="px-4 py-2 rounded-full border border-[#D7E2EA]/25 text-xs uppercase tracking-wider cursor-pointer"
              >
                Close
              </button>
              {target.kind !== 'hero-portrait' &&
                target.kind !== 'project-text' &&
                target.kind !== 'project-media' && (
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[#D7E2EA] text-[#0C0C0C] text-xs font-semibold uppercase tracking-wider cursor-pointer disabled:opacity-50"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Apply Text</span>
                  </button>
                )}
              {target.kind === 'hero-portrait' && (
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[#D7E2EA] text-[#0C0C0C] text-xs font-semibold uppercase tracking-wider cursor-pointer disabled:opacity-50"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Apply Photo</span>
                </button>
              )}
            </div>
          </form>
        </aside>
      )}

      {/* Restore Defaults Confirmation Modal */}
      {confirmReset && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setConfirmReset(false)}
        >
          <div
            className="rounded-3xl border border-[#D7E2EA]/25 bg-[#0C0C0C] text-[#D7E2EA] p-6 max-w-md w-full flex flex-col gap-4"
            onClick={e => e.stopPropagation()}
          >
            <h4 className="text-lg font-bold uppercase">
              Restore Default Content?
            </h4>
            <p className="text-sm text-[#D7E2EA]/75 leading-relaxed">
              This resets your current draft to the original built-in Vinoth
              portfolio defaults and layouts. Click Publish Live afterward if
              you want visitors to see the default reset.
            </p>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-5 py-2 rounded-full border border-[#D7E2EA]/25 text-xs uppercase tracking-widest cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  setConfirmReset(false);
                  await onRestoreDefaults();
                }}
                className="px-5 py-2 rounded-full bg-red-600 text-white text-xs font-medium uppercase tracking-widest cursor-pointer"
              >
                Restore Defaults
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Exit Unsaved Changes Confirmation Modal */}
      {confirmExit && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setConfirmExit(false)}
        >
          <div
            className="rounded-3xl border border-[#D7E2EA]/25 bg-[#0C0C0C] text-[#D7E2EA] p-6 max-w-md w-full flex flex-col gap-4"
            onClick={e => e.stopPropagation()}
          >
            <h4 className="text-lg font-bold uppercase">
              Discard Unpublished Edits?
            </h4>
            <p className="text-sm text-[#D7E2EA]/75 leading-relaxed">
              You have unpublished changes in your editor session. Publish Live
              or Save Draft first, or discard them to return to visitor view.
            </p>
            <div className="flex flex-wrap justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmExit(false)}
                className="px-4 py-2 rounded-full border border-[#D7E2EA]/25 text-xs uppercase tracking-widest cursor-pointer"
              >
                Keep Editing
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmExit(false);
                  onExit();
                }}
                className="px-4 py-2 rounded-full bg-red-600 text-white text-xs font-medium uppercase tracking-widest cursor-pointer"
              >
                Discard &amp; Exit
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
