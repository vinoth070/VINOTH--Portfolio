import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  Save,
  Upload,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  FileText,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  Download,
  RotateCcw,
  Eye,
  Lock,
  CloudUpload,
  LogOut,
  Loader2,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';
import {
  createDefaultDraftRecord,
  exportDraftJsonBundle,
  resolveAssetRef,
  resolvePortfolioAssetRefs,
  restoreImportedBundle,
  type StoredDraftRecord,
} from '../lib/localStore';
import {
  publishPortfolioToCloud,
  PublishConflictError,
  savePrivateCloudDraft,
  validatePortfolioForPublish,
} from '../lib/firebasePortfolio';
import {
  uploadPortfolioImage,
  uploadPortfolioResume,
} from '../lib/storageService';
import { firebaseConfigMeta } from '../lib/firebase';
import {
  checkPortraitCompleteness,
  isSafeAssetOrHttpUrl,
  validateImageFile,
  validateImportedPortfolioJson,
  validatePdfFile,
  type ValidatedImportBundle,
} from '../lib/validators';
import { VINOTH_REFERENCE_PHOTO_URL } from '../data/defaultPortfolio';
import type {
  EducationItem,
  PortfolioPayload,
  ProfileData,
  ProjectItem,
  ResponsiveElementLayout,
  ServiceItem,
  SkillItem,
} from '../types/portfolio';
import { ProjectsManagerTab } from '../components/admin/ProjectsManagerTab';
import {
  PortraitManagerTab,
  type PortraitMetaDraft,
} from '../components/admin/PortraitManagerTab';
import { ResolvedAssetImg } from '../components/admin/ResolvedAssetImg';

interface AdminPageProps {
  initialRecord: StoredDraftRecord;
  publishedRevision: number;
  cloudSource: 'firestore' | 'default';
  ownerUser: User | null;
  isVerifiedOwner: boolean;
  authLoading: boolean;
  initialDraftError?: string | null;
  onRequestSignIn: () => void;
  onSignOut: () => Promise<void>;
  onNavigateHome: () => void;
  onPublished: (
    resolved: PortfolioPayload,
    record: StoredDraftRecord,
    revision: number
  ) => void;
  onCloudDraftSaved: (record: StoredDraftRecord) => void;
  onPreviewDraft: (resolvedDraft: PortfolioPayload) => void;
}

type AdminTab =
  | 'profile'
  | 'skills'
  | 'education'
  | 'projects'
  | 'socials'
  | 'resume'
  | 'services'
  | 'portrait'
  | 'backup';

export const AdminPage: React.FC<AdminPageProps> = ({
  initialRecord,
  publishedRevision,
  cloudSource,
  ownerUser,
  isVerifiedOwner,
  authLoading,
  initialDraftError = null,
  onRequestSignIn,
  onSignOut,
  onNavigateHome,
  onPublished,
  onCloudDraftSaved,
  onPreviewDraft,
}) => {
  // Editable draft state
  const [profile, setProfile] = useState<ProfileData>(() =>
    structuredClone(initialRecord.portfolio.profile)
  );
  const [skills, setSkills] = useState<SkillItem[]>(() =>
    structuredClone(initialRecord.portfolio.skills)
  );
  const [education, setEducation] = useState<EducationItem[]>(() =>
    structuredClone(initialRecord.portfolio.education)
  );
  const [projects, setProjects] = useState<ProjectItem[]>(() =>
    structuredClone(initialRecord.portfolio.projects)
  );
  const [services, setServices] = useState<ServiceItem[]>(() =>
    structuredClone(initialRecord.portfolio.services)
  );
  const [layouts, setLayouts] = useState<Record<string, ResponsiveElementLayout>>(
    () => structuredClone(initialRecord.portfolio.layouts ?? {})
  );
  const [customPortraitEnabled, setCustomPortraitEnabled] = useState<boolean>(
    initialRecord.customPortraitEnabled
  );
  const [portraitMeta, setPortraitMeta] = useState<PortraitMetaDraft>(() =>
    structuredClone(initialRecord.portraitMeta)
  );

  const [baseRevision, setBaseRevision] = useState<number>(publishedRevision);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<string>(
    initialRecord.savedAt || ''
  );
  const [publishing, setPublishing] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [publishConflict, setPublishConflict] = useState<{
    serverRevision: number;
    expectedRevision: number;
  } | null>(null);
  const [activeTab, setActiveTab] = useState<AdminTab>('profile');
  const [status, setStatus] = useState<{ text: string; isError: boolean } | null>(
    () => (initialDraftError ? { text: initialDraftError, isError: true } : null)
  );
  const [resolvedResumeUrl, setResolvedResumeUrl] = useState<string>('');

  // Modals
  const [confirmModal, setConfirmModal] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    danger?: boolean;
    onConfirm: () => Promise<void> | void;
  } | null>(null);

  const [pendingImport, setPendingImport] = useState<{
    fileName: string;
    bundle: ValidatedImportBundle;
    customPortraitFlag: boolean;
  } | null>(null);

  const importInputRef = useRef<HTMLInputElement | null>(null);

  const showStatus = useCallback((text: string, isError = false) => {
    setStatus({ text, isError });
  }, []);

  const syncFromRecord = useCallback(
    (rec: StoredDraftRecord, rev: number) => {
      setProfile(structuredClone(rec.portfolio.profile));
      setSkills(structuredClone(rec.portfolio.skills));
      setEducation(structuredClone(rec.portfolio.education));
      setProjects(structuredClone(rec.portfolio.projects));
      setServices(structuredClone(rec.portfolio.services));
      setLayouts(structuredClone(rec.portfolio.layouts ?? {}));
      setCustomPortraitEnabled(rec.customPortraitEnabled);
      setPortraitMeta(structuredClone(rec.portraitMeta));
      setBaseRevision(rev);
      setLastSavedAt(rec.savedAt || '');
      setHasUnsavedChanges(false);
      setPublishConflict(null);
    },
    []
  );

  // Warn on tab close/refresh if there are unsaved changes
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasUnsavedChanges) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [hasUnsavedChanges]);

  // Resolve resume ref for preview download link
  useEffect(() => {
    let active = true;
    if (!profile.resumeUrl) {
      setResolvedResumeUrl('');
      return;
    }
    resolveAssetRef(profile.resumeUrl).then(url => {
      if (active) setResolvedResumeUrl(url);
    });
    return () => {
      active = false;
    };
  }, [profile.resumeUrl]);

  const buildCurrentRecordPayload = useCallback((): Omit<
    StoredDraftRecord,
    'version' | 'savedAt'
  > => {
    const isPortraitComplete = checkPortraitCompleteness(
      portraitMeta.assets
    ).isComplete;
    const effectiveCustom = customPortraitEnabled && isPortraitComplete;

    return {
      portfolio: {
        profile,
        skills: skills.map((s, idx) => ({ ...s, sortOrder: idx })),
        education: education.map((e, idx) => ({ ...e, sortOrder: idx })),
        projects: projects.map((p, idx) => ({ ...p, sortOrder: idx })),
        services: services.map((s, idx) => ({ ...s, sortOrder: idx })),
        layouts,
        activePortraitAssets: effectiveCustom ? portraitMeta.assets : null,
      },
      customPortraitEnabled: effectiveCustom,
      portraitMeta,
    };
  }, [
    customPortraitEnabled,
    education,
    layouts,
    portraitMeta,
    profile,
    projects,
    services,
    skills,
  ]);

  const handleSaveCloudDraft = async (): Promise<boolean> => {
    if (!ownerUser) {
      showStatus('Sign in as the portfolio owner to save a cloud draft.', true);
      return false;
    }
    const payload = buildCurrentRecordPayload();
    const validationErr = validatePortfolioForPublish(payload.portfolio);
    if (validationErr) {
      showStatus(validationErr, true);
      return false;
    }

    setSavingDraft(true);
    try {
      const result = await savePrivateCloudDraft({
        record: payload,
        uid: ownerUser.uid,
        revision: Math.max(1, baseRevision || publishedRevision || 1),
        onStatus: msg => showStatus(msg, false),
      });
      setProfile(structuredClone(result.record.portfolio.profile));
      setProjects(structuredClone(result.record.portfolio.projects));
      setPortraitMeta(structuredClone(result.record.portraitMeta));
      setLastSavedAt(result.savedAt);
      setHasUnsavedChanges(false);
      onCloudDraftSaved(result.record);
      showStatus(
        'Saved private cloud draft in Firestore (not yet visible to public visitors until you click Publish Live).'
      );
      return true;
    } catch (err) {
      showStatus(
        err instanceof Error ? err.message : 'Failed to save cloud draft.',
        true
      );
      return false;
    } finally {
      setSavingDraft(false);
    }
  };

  const handlePublishLive = async (forceOverwrite = false): Promise<boolean> => {
    if (!ownerUser) {
      showStatus('Sign in as the portfolio owner before publishing.', true);
      return false;
    }
    const payload = buildCurrentRecordPayload();
    const validationErr = validatePortfolioForPublish(payload.portfolio);
    if (validationErr) {
      showStatus(validationErr, true);
      return false;
    }

    setPublishing(true);
    setPublishConflict(null);
    try {
      const result = await publishPortfolioToCloud({
        record: payload,
        expectedRevision: baseRevision,
        forceOverwrite,
        uid: ownerUser.uid,
        onStatus: msg => showStatus(msg, false),
      });
      const resolved = await resolvePortfolioAssetRefs(result.record.portfolio);
      setProfile(structuredClone(result.record.portfolio.profile));
      setProjects(structuredClone(result.record.portfolio.projects));
      setPortraitMeta(structuredClone(result.record.portraitMeta));
      setBaseRevision(result.revision);
      setLastSavedAt(result.publishedAt);
      setHasUnsavedChanges(false);
      onPublished(resolved, result.record, result.revision);
      showStatus(
        `Published Revision #${result.revision} globally to Firebase. All visitors now see this update live.`
      );
      return true;
    } catch (err) {
      if (err instanceof PublishConflictError) {
        setPublishConflict({
          serverRevision: err.serverRevision,
          expectedRevision: err.expectedRevision,
        });
        showStatus(err.message, true);
        return false;
      }
      showStatus(
        err instanceof Error ? err.message : 'Cloud publish failed.',
        true
      );
      return false;
    } finally {
      setPublishing(false);
    }
  };

  const handlePreviewOnSite = async () => {
    const payload = buildCurrentRecordPayload();
    const resolved = await resolvePortfolioAssetRefs(payload.portfolio);
    onPreviewDraft(resolved);
  };

  const handleExportJson = async () => {
    try {
      const payload = buildCurrentRecordPayload();
      const recordForExport: StoredDraftRecord = {
        version: 2,
        savedAt: lastSavedAt || new Date().toISOString(),
        ...payload,
      };
      const { jsonString, skippedLargeAssets } =
        await exportDraftJsonBundle(recordForExport);

      const blob = new Blob([jsonString], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `vinoth-portfolio-backup-${new Date()
        .toISOString()
        .slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      showStatus(
        skippedLargeAssets.length > 0
          ? `Exported JSON backup. Note: ${skippedLargeAssets.length} file(s) over 3 MB were excluded from JSON embedding.`
          : 'Exported portfolio JSON backup.'
      );
    } catch (err) {
      showStatus(
        err instanceof Error ? err.message : 'Export failed.',
        true
      );
    }
  };

  const handlePickImportFile = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const result = validateImportedPortfolioJson(parsed);
      if (!result.valid) {
        showStatus(`Import rejected: ${result.error}`, true);
        return;
      }
      setPendingImport({
        fileName: file.name,
        bundle: result.data,
        customPortraitFlag: Boolean(parsed?.customPortraitEnabled),
      });
    } catch (err) {
      showStatus(
        err instanceof Error
          ? `Could not parse JSON: ${err.message}`
          : 'Invalid JSON file.',
        true
      );
    }
  };

  const handleConfirmImport = async () => {
    if (!pendingImport) return;
    try {
      const restored = await restoreImportedBundle(
        pendingImport.bundle,
        pendingImport.customPortraitFlag
      );
      setProfile(restored.portfolio.profile);
      setSkills(restored.portfolio.skills);
      setEducation(restored.portfolio.education);
      setProjects(restored.portfolio.projects);
      setServices(restored.portfolio.services);
      setLayouts(restored.portfolio.layouts ?? {});
      setCustomPortraitEnabled(restored.customPortraitEnabled);
      setPortraitMeta(restored.portraitMeta);
      setHasUnsavedChanges(true);

      showStatus(
        `Loaded "${pendingImport.fileName}" into your editor draft. Review and click "Publish Live" to push globally to Firebase.`
      );
      setPendingImport(null);
    } catch (err) {
      showStatus(
        err instanceof Error ? err.message : 'Failed to apply imported JSON.',
        true
      );
    }
  };

  const handleRequestResetDraft = () => {
    setConfirmModal({
      title: 'Load Built-In Defaults?',
      message:
        'This loads the original default portfolio into your editor draft. Live visitors will not see the reset until you click "Publish Live".',
      confirmLabel: 'Load Defaults',
      danger: true,
      onConfirm: () => {
        const def = createDefaultDraftRecord();
        setProfile(def.portfolio.profile);
        setSkills(def.portfolio.skills);
        setEducation(def.portfolio.education);
        setProjects(def.portfolio.projects);
        setServices(def.portfolio.services);
        setLayouts({});
        setCustomPortraitEnabled(false);
        setPortraitMeta(def.portraitMeta);
        setHasUnsavedChanges(true);
        setConfirmModal(null);
        showStatus(
          'Loaded built-in default portfolio into draft. Click "Publish Live" to update visitors.'
        );
      },
    });
  };

  const handleNavigateBack = () => {
    if (!hasUnsavedChanges) {
      onNavigateHome();
      return;
    }
    setConfirmModal({
      title: 'Leave With Unsaved Changes?',
      message:
        'You have edits in the Owner Editor that have not been saved to this device yet.',
      confirmLabel: 'Discard & Leave',
      danger: true,
      onConfirm: () => {
        setConfirmModal(null);
        onNavigateHome();
      },
    });
  };

  const handleUploadProfilePhoto = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const err = validateImageFile(file, false);
    if (err) {
      showStatus(err, true);
      return;
    }
    setUploadProgress(0);
    try {
      const uploaded = await uploadPortfolioImage(
        'profile',
        file,
        undefined,
        pct => setUploadProgress(pct)
      );
      setProfile(prev => ({ ...prev, profileImageUrl: uploaded.downloadUrl }));
      setHasUnsavedChanges(true);
      showStatus(
        'Uploaded new profile photo to Firebase Storage. Click "Publish Live" to update all visitors.'
      );
    } catch (uploadErr) {
      showStatus(
        uploadErr instanceof Error ? uploadErr.message : 'Cloud upload failed.',
        true
      );
    } finally {
      setUploadProgress(null);
    }
  };

  const handleUploadResume = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const err = validatePdfFile(file);
    if (err) {
      showStatus(err, true);
      return;
    }
    setUploadProgress(0);
    try {
      const uploaded = await uploadPortfolioResume(file, pct =>
        setUploadProgress(pct)
      );
      setProfile(prev => ({
        ...prev,
        resumeUrl: uploaded.downloadUrl,
        resumeFileName: file.name,
        resumeUploadedAt: new Date().toISOString(),
      }));
      setHasUnsavedChanges(true);
      showStatus(
        `Uploaded "${file.name}" to Firebase Storage. Click "Publish Live" to make it downloadable globally.`
      );
    } catch (uploadErr) {
      showStatus(
        uploadErr instanceof Error ? uploadErr.message : 'PDF upload failed.',
        true
      );
    } finally {
      setUploadProgress(null);
    }
  };

  // Never expose owner controls while Firebase Auth state is still loading
  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#0C0C0C] text-[#D7E2EA] px-6 py-12 flex items-center justify-center">
        <div className="flex items-center gap-3 text-xs uppercase tracking-widest text-[#D7E2EA]/75">
          <Loader2 className="w-4 h-4 animate-spin text-[#BBCCD7]" />
          <span>Verifying Firebase owner session...</span>
        </div>
      </div>
    );
  }

  // Firebase Auth Gate View (server-verified owner access only)
  if (!isVerifiedOwner || !ownerUser) {
    return (
      <div className="min-h-screen bg-[#0C0C0C] text-[#D7E2EA] px-6 py-12 flex items-center justify-center">
        <div className="w-full max-w-md rounded-[32px] border border-[#D7E2EA]/25 bg-[#121212] p-8 flex flex-col gap-6">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <Lock className="w-5 h-5 text-[#BBCCD7]" />
              <h1 className="text-xl font-black uppercase tracking-tight">
                Owner Studio
              </h1>
            </div>
            <button
              type="button"
              onClick={onNavigateHome}
              className="inline-flex items-center gap-1.5 text-xs uppercase tracking-wider text-[#D7E2EA]/70 hover:text-white cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Public Site</span>
            </button>
          </div>

          <div className="rounded-2xl border border-[#D7E2EA]/15 bg-[#0C0C0C] p-4 text-xs text-[#D7E2EA]/75 leading-relaxed flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-[#BBCCD7] shrink-0 mt-0.5" />
            <span>
              Owner editing is protected by{' '}
              <strong className="text-white">Firebase Authentication</strong>{' '}
              and server-enforced Firestore &amp; Storage security rules. Sign in
              with your configured owner account to edit and publish globally.
            </span>
          </div>

          <button
            type="button"
            onClick={onRequestSignIn}
            className="py-3 rounded-full text-xs font-medium uppercase tracking-widest text-white cursor-pointer"
            style={{
              background:
                'linear-gradient(123deg, #18011F 7%, #B600A8 37%, #7621B0 72%, #BE4C00 100%)',
              outline: '1.5px solid white',
              outlineOffset: '-2px',
            }}
          >
            Sign In as Portfolio Owner
          </button>
        </div>
      </div>
    );
  }

  const TABS: Array<{ id: AdminTab; label: string }> = [
    { id: 'profile', label: 'Profile & Photo' },
    { id: 'skills', label: `Skills (${skills.length})` },
    { id: 'education', label: `Education (${education.length})` },
    { id: 'projects', label: `Projects (${projects.length})` },
    { id: 'socials', label: 'Socials & Contact' },
    { id: 'resume', label: 'Resume (PDF)' },
    { id: 'services', label: `Services (${services.length})` },
    { id: 'portrait', label: 'Living Portrait (59)' },
    { id: 'backup', label: 'Backup & Session' },
  ];

  return (
    <div className="min-h-screen bg-[#0C0C0C] text-[#D7E2EA] px-5 sm:px-8 md:px-10 py-8">
      <div className="max-w-6xl mx-auto flex flex-col gap-6">
        {/* Top Bar */}
        <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-[#D7E2EA]/15">
          <div>
            <div className="flex flex-wrap items-center gap-2.5 mb-1">
              <span className="text-xs uppercase tracking-widest text-[#BBCCD7]">
                Firebase Owner Studio
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] bg-[#D7E2EA]/10 text-[#D7E2EA]/80 tabular-nums">
                Rev #{publishedRevision}
              </span>
              {hasUnsavedChanges ? (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] bg-amber-500/20 text-amber-300 border border-amber-500/35">
                  Unpublished changes
                </span>
              ) : cloudSource === 'firestore' && lastSavedAt ? (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                  Live in Firebase · {new Date(lastSavedAt).toLocaleString()}
                </span>
              ) : (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] bg-[#D7E2EA]/10 text-[#D7E2EA]/65">
                  Not yet published to Firestore
                </span>
              )}
              {uploadProgress !== null && (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] bg-sky-500/20 text-sky-200 border border-sky-400/35 tabular-nums">
                  Uploading {uploadProgress}%
                </span>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-black uppercase tracking-tight">
              Vinoth Portfolio Studio
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={publishing || savingDraft}
              onClick={() => handlePublishLive(false)}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full text-xs font-medium uppercase tracking-widest text-white cursor-pointer disabled:opacity-50"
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
              onClick={handleSaveCloudDraft}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#D7E2EA]/30 text-xs uppercase tracking-wider hover:bg-[#D7E2EA]/10 cursor-pointer disabled:opacity-45"
              title="Save private owner-only draft in Firestore without updating visitors yet"
            >
              {savingDraft ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>Save Draft</span>
            </button>

            <button
              type="button"
              onClick={handlePreviewOnSite}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#BBCCD7]/45 text-xs uppercase tracking-wider text-[#BBCCD7] hover:bg-[#BBCCD7]/10 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Preview</span>
            </button>

            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#D7E2EA]/25 text-xs uppercase tracking-wider hover:bg-[#D7E2EA]/10 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export</span>
            </button>

            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#D7E2EA]/25 text-xs uppercase tracking-wider hover:bg-[#D7E2EA]/10 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Import</span>
            </button>
            <input
              ref={importInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handlePickImportFile}
              className="sr-only"
            />

            <button
              type="button"
              onClick={handleNavigateBack}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#D7E2EA]/25 text-xs uppercase tracking-wider hover:bg-[#D7E2EA]/10 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Public Site</span>
            </button>

            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-red-400/30 text-xs uppercase tracking-wider text-red-200 hover:bg-red-950/35 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </header>

        {/* Cloud Backend Status Notice */}
        <div className="rounded-2xl border border-[#D7E2EA]/15 bg-[#121212] px-4 py-3 text-xs text-[#D7E2EA]/75 leading-relaxed">
          <strong className="text-[#BBCCD7]">Global Firebase Publishing:</strong>{' '}
          Signed in as <code className="text-white">{ownerUser.email}</code>.
          Clicking <strong className="text-white">Publish Live</strong> commits
          to Cloud Firestore so every visitor on every device sees updates
          immediately without redeploying Vercel.
        </div>

        {/* Concurrency Conflict Banner */}
        {publishConflict && (
          <div className="rounded-2xl border border-amber-400/50 bg-[#1a1204] px-4 py-3 text-xs text-amber-100 flex flex-wrap items-center justify-between gap-3">
            <span>
              Another session published{' '}
              <strong>Rev #{publishConflict.serverRevision}</strong> while you
              were editing{' '}
              <strong>Rev #{publishConflict.expectedRevision}</strong>.
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => syncFromRecord(initialRecord, publishedRevision)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-amber-300/40 text-[11px] uppercase tracking-wider hover:bg-amber-400/15 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Reload Latest</span>
              </button>
              <button
                type="button"
                disabled={publishing}
                onClick={() => handlePublishLive(true)}
                className="px-3.5 py-1.5 rounded-full bg-amber-400 text-[#0C0C0C] text-[11px] font-semibold uppercase tracking-wider cursor-pointer disabled:opacity-50"
              >
                Publish Mine Anyway
              </button>
            </div>
          </div>
        )}

        {/* Status Banner */}
        {status && (
          <div
            className={`rounded-2xl border px-4 py-3 text-xs sm:text-sm flex items-center justify-between gap-3 ${
              status.isError
                ? 'border-red-400/40 bg-red-950/30 text-red-200'
                : 'border-emerald-400/35 bg-emerald-950/25 text-emerald-200'
            }`}
          >
            <div className="flex items-center gap-2.5">
              {status.isError ? (
                <AlertCircle className="w-4 h-4 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              )}
              <span>{status.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setStatus(null)}
              className="text-xs uppercase tracking-wider opacity-70 hover:opacity-100 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Section Tabs */}
        <nav className="flex flex-wrap gap-2">
          {TABS.map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2 rounded-full text-xs uppercase tracking-wider transition-colors cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-[#D7E2EA] text-[#0C0C0C] font-semibold'
                  : 'border border-[#D7E2EA]/20 text-[#D7E2EA]/75 hover:border-[#D7E2EA]/50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        <div className="pb-16">
          {/* 1. PROFILE & PHOTO */}
          {activeTab === 'profile' && (
            <div className="rounded-3xl border border-[#D7E2EA]/20 bg-[#121212] p-6 flex flex-col gap-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#D7E2EA]/10">
                <div className="flex items-center gap-4">
                  <ResolvedAssetImg
                    srcRef={profile.profileImageUrl}
                    alt="Profile avatar"
                    className="w-16 h-20 rounded-xl object-cover bg-white border border-[#D7E2EA]/20"
                  />
                  <div>
                    <p className="text-sm font-semibold uppercase">
                      Profile Image
                    </p>
                    <p className="text-xs text-[#D7E2EA]/60">
                      Uploaded to Firebase Storage (JPG, PNG, WebP · max 10 MB).
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <label className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-[#D7E2EA]/30 text-xs uppercase tracking-wider hover:bg-[#D7E2EA]/10 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload Photo</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleUploadProfilePhoto}
                      className="sr-only"
                    />
                  </label>
                  {profile.profileImageUrl !== VINOTH_REFERENCE_PHOTO_URL && (
                    <button
                      type="button"
                      onClick={() => {
                        setProfile(prev => ({
                          ...prev,
                          profileImageUrl: VINOTH_REFERENCE_PHOTO_URL,
                        }));
                        setHasUnsavedChanges(true);
                        showStatus('Restored default reference photo in draft.');
                      }}
                      className="px-3.5 py-2 rounded-full border border-[#D7E2EA]/20 text-xs uppercase tracking-wider hover:bg-[#D7E2EA]/10 cursor-pointer"
                    >
                      Reset Photo
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="flex flex-col gap-1.5 text-xs uppercase tracking-wider text-[#D7E2EA]/70">
                  <span>Display Name</span>
                  <input
                    type="text"
                    maxLength={80}
                    value={profile.displayName}
                    onChange={e => {
                      setProfile({ ...profile, displayName: e.target.value });
                      setHasUnsavedChanges(true);
                    }}
                    className="rounded-xl border border-[#D7E2EA]/20 bg-[#0C0C0C] px-4 py-2.5 text-sm text-[#D7E2EA]"
                  />
                </label>

                <label className="flex flex-col gap-1.5 text-xs uppercase tracking-wider text-[#D7E2EA]/70">
                  <span>Hero Display Heading</span>
                  <input
                    type="text"
                    maxLength={120}
                    value={profile.heroHeading ?? `Hi, I am ${profile.displayName || 'Vinoth'}`}
                    onChange={e => {
                      setProfile({ ...profile, heroHeading: e.target.value });
                      setHasUnsavedChanges(true);
                    }}
                    placeholder="Hi, I am Vinoth"
                    className="rounded-xl border border-[#D7E2EA]/20 bg-[#0C0C0C] px-4 py-2.5 text-sm text-[#D7E2EA]"
                  />
                </label>

                <label className="flex flex-col gap-1.5 text-xs uppercase tracking-wider text-[#D7E2EA]/70">
                  <span>Hero CTA Button Label</span>
                  <input
                    type="text"
                    maxLength={50}
                    value={profile.contactCtaLabel ?? 'Contact Me'}
                    onChange={e => {
                      setProfile({
                        ...profile,
                        contactCtaLabel: e.target.value,
                      });
                      setHasUnsavedChanges(true);
                    }}
                    placeholder="Contact Me"
                    className="rounded-xl border border-[#D7E2EA]/20 bg-[#0C0C0C] px-4 py-2.5 text-sm text-[#D7E2EA]"
                  />
                </label>

                <label className="flex flex-col gap-1.5 text-xs uppercase tracking-wider text-[#D7E2EA]/70">
                  <span>About Section Heading</span>
                  <input
                    type="text"
                    maxLength={100}
                    value={profile.aboutHeading}
                    onChange={e => {
                      setProfile({ ...profile, aboutHeading: e.target.value });
                      setHasUnsavedChanges(true);
                    }}
                    className="rounded-xl border border-[#D7E2EA]/20 bg-[#0C0C0C] px-4 py-2.5 text-sm text-[#D7E2EA]"
                  />
                </label>

                <label className="flex flex-col gap-1.5 text-xs uppercase tracking-wider text-[#D7E2EA]/70">
                  <span>Services Section Heading</span>
                  <input
                    type="text"
                    maxLength={80}
                    value={profile.servicesHeading ?? 'Services'}
                    onChange={e => {
                      setProfile({
                        ...profile,
                        servicesHeading: e.target.value,
                      });
                      setHasUnsavedChanges(true);
                    }}
                    placeholder="Services"
                    className="rounded-xl border border-[#D7E2EA]/20 bg-[#0C0C0C] px-4 py-2.5 text-sm text-[#D7E2EA]"
                  />
                </label>

                <label className="flex flex-col gap-1.5 text-xs uppercase tracking-wider text-[#D7E2EA]/70">
                  <span>Projects Section Heading</span>
                  <input
                    type="text"
                    maxLength={80}
                    value={profile.projectsHeading ?? 'Project'}
                    onChange={e => {
                      setProfile({
                        ...profile,
                        projectsHeading: e.target.value,
                      });
                      setHasUnsavedChanges(true);
                    }}
                    placeholder="Project"
                    className="rounded-xl border border-[#D7E2EA]/20 bg-[#0C0C0C] px-4 py-2.5 text-sm text-[#D7E2EA]"
                  />
                </label>
              </div>

              <label className="flex flex-col gap-1.5 text-xs uppercase tracking-wider text-[#D7E2EA]/70">
                <span>Hero Subtitle / Tagline</span>
                <input
                  type="text"
                  maxLength={300}
                  value={profile.heroTagline}
                  onChange={e => {
                    setProfile({ ...profile, heroTagline: e.target.value });
                    setHasUnsavedChanges(true);
                  }}
                  className="rounded-xl border border-[#D7E2EA]/20 bg-[#0C0C0C] px-4 py-2.5 text-sm text-[#D7E2EA]"
                />
              </label>

              <label className="flex flex-col gap-1.5 text-xs uppercase tracking-wider text-[#D7E2EA]/70">
                <span>About Main Paragraph</span>
                <textarea
                  rows={3}
                  maxLength={1200}
                  value={profile.aboutParagraph}
                  onChange={e => {
                    setProfile({ ...profile, aboutParagraph: e.target.value });
                    setHasUnsavedChanges(true);
                  }}
                  className="rounded-xl border border-[#D7E2EA]/20 bg-[#0C0C0C] px-4 py-2.5 text-sm text-[#D7E2EA] resize-none"
                />
              </label>

              <label className="flex flex-col gap-1.5 text-xs uppercase tracking-wider text-[#D7E2EA]/70">
                <span>Extended Bio (Optional)</span>
                <textarea
                  rows={2}
                  maxLength={2000}
                  value={profile.bioText}
                  onChange={e => {
                    setProfile({ ...profile, bioText: e.target.value });
                    setHasUnsavedChanges(true);
                  }}
                  placeholder="Optional bio shown below main About paragraph..."
                  className="rounded-xl border border-[#D7E2EA]/20 bg-[#0C0C0C] px-4 py-2.5 text-sm text-[#D7E2EA] resize-none"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="flex flex-col gap-1.5 text-xs uppercase tracking-wider text-[#D7E2EA]/70">
                  <span>Location</span>
                  <input
                    type="text"
                    maxLength={140}
                    value={profile.location}
                    onChange={e => {
                      setProfile({ ...profile, location: e.target.value });
                      setHasUnsavedChanges(true);
                    }}
                    className="rounded-xl border border-[#D7E2EA]/20 bg-[#0C0C0C] px-4 py-2.5 text-sm text-[#D7E2EA]"
                  />
                </label>

                <label className="flex flex-col gap-1.5 text-xs uppercase tracking-wider text-[#D7E2EA]/70">
                  <span>Footer Text</span>
                  <input
                    type="text"
                    maxLength={120}
                    value={profile.footerText ?? `${profile.displayName || 'Vinoth'} · Portfolio`}
                    onChange={e => {
                      setProfile({ ...profile, footerText: e.target.value });
                      setHasUnsavedChanges(true);
                    }}
                    placeholder="Vinoth · Portfolio"
                    className="rounded-xl border border-[#D7E2EA]/20 bg-[#0C0C0C] px-4 py-2.5 text-sm text-[#D7E2EA]"
                  />
                </label>
              </div>

              {/* Hero Left & Right Side Modules + Navigation Labels */}
              <div className="pt-4 border-t border-[#D7E2EA]/10 flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold uppercase tracking-tight">
                      Hero Side Modules &amp; Nav Labels
                    </p>
                    <p className="text-xs text-[#D7E2EA]/60">
                      Balanced left &amp; right framing beside the central living portrait.
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs uppercase tracking-wider text-[#D7E2EA]/80 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={profile.showHeroSideModules !== false}
                      onChange={e => {
                        setProfile({
                          ...profile,
                          showHeroSideModules: e.target.checked,
                        });
                        setHasUnsavedChanges(true);
                      }}
                    />
                    <span>Show Side Modules</span>
                  </label>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <label className="flex flex-col gap-1 text-[11px] uppercase tracking-wider text-[#D7E2EA]/70">
                    <span>Nav 1</span>
                    <input
                      type="text"
                      maxLength={30}
                      value={profile.navAboutLabel ?? 'About'}
                      onChange={e => {
                        setProfile({ ...profile, navAboutLabel: e.target.value });
                        setHasUnsavedChanges(true);
                      }}
                      className="rounded-xl border border-[#D7E2EA]/20 bg-[#0C0C0C] px-3 py-2 text-xs text-[#D7E2EA]"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-[11px] uppercase tracking-wider text-[#D7E2EA]/70">
                    <span>Nav 2</span>
                    <input
                      type="text"
                      maxLength={30}
                      value={profile.navPriceLabel ?? 'Price'}
                      onChange={e => {
                        setProfile({ ...profile, navPriceLabel: e.target.value });
                        setHasUnsavedChanges(true);
                      }}
                      className="rounded-xl border border-[#D7E2EA]/20 bg-[#0C0C0C] px-3 py-2 text-xs text-[#D7E2EA]"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-[11px] uppercase tracking-wider text-[#D7E2EA]/70">
                    <span>Nav 3</span>
                    <input
                      type="text"
                      maxLength={30}
                      value={profile.navProjectsLabel ?? 'Projects'}
                      onChange={e => {
                        setProfile({ ...profile, navProjectsLabel: e.target.value });
                        setHasUnsavedChanges(true);
                      }}
                      className="rounded-xl border border-[#D7E2EA]/20 bg-[#0C0C0C] px-3 py-2 text-xs text-[#D7E2EA]"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-[11px] uppercase tracking-wider text-[#D7E2EA]/70">
                    <span>Nav 4</span>
                    <input
                      type="text"
                      maxLength={30}
                      value={profile.navContactLabel ?? 'Contact'}
                      onChange={e => {
                        setProfile({ ...profile, navContactLabel: e.target.value });
                        setHasUnsavedChanges(true);
                      }}
                      className="rounded-xl border border-[#D7E2EA]/20 bg-[#0C0C0C] px-3 py-2 text-xs text-[#D7E2EA]"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-2xl border border-[#D7E2EA]/15 bg-[#0C0C0C] p-4 flex flex-col gap-3">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#BBCCD7]">
                      01 · Left Hero Module
                    </p>
                    <input
                      type="text"
                      maxLength={60}
                      placeholder="Eyebrow (e.g. Academic // Focus)"
                      value={profile.heroLeftLabel ?? ''}
                      onChange={e => {
                        setProfile({ ...profile, heroLeftLabel: e.target.value });
                        setHasUnsavedChanges(true);
                      }}
                      className="rounded-lg border border-[#D7E2EA]/15 bg-[#141414] px-3 py-2 text-xs text-[#D7E2EA]"
                    />
                    <input
                      type="text"
                      maxLength={100}
                      placeholder="Headline (e.g. Integrated M.Tech · CSE)"
                      value={profile.heroLeftTitle ?? ''}
                      onChange={e => {
                        setProfile({ ...profile, heroLeftTitle: e.target.value });
                        setHasUnsavedChanges(true);
                      }}
                      className="rounded-lg border border-[#D7E2EA]/15 bg-[#141414] px-3 py-2 text-xs text-[#D7E2EA]"
                    />
                    <input
                      type="text"
                      maxLength={120}
                      placeholder="Subtitle (e.g. VIT-AP University)"
                      value={profile.heroLeftSubtitle ?? ''}
                      onChange={e => {
                        setProfile({ ...profile, heroLeftSubtitle: e.target.value });
                        setHasUnsavedChanges(true);
                      }}
                      className="rounded-lg border border-[#D7E2EA]/15 bg-[#141414] px-3 py-2 text-xs text-[#D7E2EA]"
                    />
                    <input
                      type="text"
                      placeholder="Left items (comma-separated)"
                      value={(profile.heroLeftTags ?? []).join(', ')}
                      onChange={e => {
                        setProfile({
                          ...profile,
                          heroLeftTags: e.target.value
                            .split(',')
                            .map(s => s.trim())
                            .filter(Boolean)
                            .slice(0, 8),
                        });
                        setHasUnsavedChanges(true);
                      }}
                      className="rounded-lg border border-[#D7E2EA]/15 bg-[#141414] px-3 py-2 text-xs text-[#D7E2EA]"
                    />
                  </div>

                  <div className="rounded-2xl border border-[#D7E2EA]/15 bg-[#0C0C0C] p-4 flex flex-col gap-3">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#BBCCD7]">
                      02 · Right Hero Module
                    </p>
                    <input
                      type="text"
                      maxLength={60}
                      placeholder="Eyebrow (e.g. Creator // Practice)"
                      value={profile.heroRightLabel ?? ''}
                      onChange={e => {
                        setProfile({ ...profile, heroRightLabel: e.target.value });
                        setHasUnsavedChanges(true);
                      }}
                      className="rounded-lg border border-[#D7E2EA]/15 bg-[#141414] px-3 py-2 text-xs text-[#D7E2EA]"
                    />
                    <input
                      type="text"
                      maxLength={100}
                      placeholder="Headline (e.g. Web & 3D Creator)"
                      value={profile.heroRightTitle ?? ''}
                      onChange={e => {
                        setProfile({ ...profile, heroRightTitle: e.target.value });
                        setHasUnsavedChanges(true);
                      }}
                      className="rounded-lg border border-[#D7E2EA]/15 bg-[#141414] px-3 py-2 text-xs text-[#D7E2EA]"
                    />
                    <input
                      type="text"
                      maxLength={220}
                      placeholder="Subtitle"
                      value={profile.heroRightSubtitle ?? ''}
                      onChange={e => {
                        setProfile({ ...profile, heroRightSubtitle: e.target.value });
                        setHasUnsavedChanges(true);
                      }}
                      className="rounded-lg border border-[#D7E2EA]/15 bg-[#141414] px-3 py-2 text-xs text-[#D7E2EA]"
                    />
                    <input
                      type="text"
                      placeholder="Right focus tags (comma-separated)"
                      value={(profile.heroRightTags ?? []).join(', ')}
                      onChange={e => {
                        setProfile({
                          ...profile,
                          heroRightTags: e.target.value
                            .split(',')
                            .map(s => s.trim())
                            .filter(Boolean)
                            .slice(0, 8),
                        });
                        setHasUnsavedChanges(true);
                      }}
                      className="rounded-lg border border-[#D7E2EA]/15 bg-[#141414] px-3 py-2 text-xs text-[#D7E2EA]"
                    />
                    <input
                      type="text"
                      maxLength={80}
                      placeholder="Interaction hint"
                      value={profile.heroInteractionHint ?? ''}
                      onChange={e => {
                        setProfile({ ...profile, heroInteractionHint: e.target.value });
                        setHasUnsavedChanges(true);
                      }}
                      className="rounded-lg border border-[#D7E2EA]/15 bg-[#141414] px-3 py-2 text-xs text-[#D7E2EA]"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 2. SKILLS */}
          {activeTab === 'skills' && (
            <div className="rounded-3xl border border-[#D7E2EA]/20 bg-[#121212] p-6 flex flex-col gap-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h3 className="text-lg font-bold uppercase tracking-tight">
                    Skills ({skills.length})
                  </h3>
                  <p className="text-xs text-[#D7E2EA]/60">
                    Add, edit, reorder, or remove skills shown in your About
                    section.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSkills(prev => [
                      ...prev,
                      {
                        id: `skill-${Date.now()}`,
                        name: '',
                        category: 'Core',
                        levelDescription: '',
                        icon: '',
                        sortOrder: prev.length,
                      },
                    ]);
                    setHasUnsavedChanges(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#D7E2EA]/30 text-xs uppercase tracking-wider hover:bg-[#D7E2EA]/10 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Skill</span>
                </button>
              </div>

              {skills.map((skill, idx) => (
                <div
                  key={skill.id}
                  className="rounded-2xl border border-[#D7E2EA]/15 bg-[#0C0C0C] p-4 grid grid-cols-1 md:grid-cols-[1.4fr_1fr_1.4fr_0.9fr_auto] gap-3 items-center"
                >
                  <input
                    type="text"
                    placeholder="Skill Name"
                    value={skill.name}
                    onChange={e => {
                      setSkills(prev =>
                        prev.map(s =>
                          s.id === skill.id ? { ...s, name: e.target.value } : s
                        )
                      );
                      setHasUnsavedChanges(true);
                    }}
                    className="rounded-lg border border-[#D7E2EA]/15 bg-[#141414] px-3 py-2 text-sm text-[#D7E2EA]"
                  />
                  <input
                    type="text"
                    placeholder="Category"
                    value={skill.category}
                    onChange={e => {
                      setSkills(prev =>
                        prev.map(s =>
                          s.id === skill.id
                            ? { ...s, category: e.target.value }
                            : s
                        )
                      );
                      setHasUnsavedChanges(true);
                    }}
                    className="rounded-lg border border-[#D7E2EA]/15 bg-[#141414] px-3 py-2 text-sm text-[#D7E2EA]"
                  />
                  <input
                    type="text"
                    placeholder="Level / Notes"
                    value={skill.levelDescription}
                    onChange={e => {
                      setSkills(prev =>
                        prev.map(s =>
                          s.id === skill.id
                            ? { ...s, levelDescription: e.target.value }
                            : s
                        )
                      );
                      setHasUnsavedChanges(true);
                    }}
                    className="rounded-lg border border-[#D7E2EA]/15 bg-[#141414] px-3 py-2 text-sm text-[#D7E2EA]"
                  />
                  <input
                    type="text"
                    placeholder="Icon key (opt)"
                    value={skill.icon}
                    onChange={e => {
                      setSkills(prev =>
                        prev.map(s =>
                          s.id === skill.id ? { ...s, icon: e.target.value } : s
                        )
                      );
                      setHasUnsavedChanges(true);
                    }}
                    className="rounded-lg border border-[#D7E2EA]/15 bg-[#141414] px-3 py-2 text-xs text-[#D7E2EA]"
                  />
                  <div className="flex items-center gap-1.5 justify-end">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => {
                        const next = [...skills];
                        const [m] = next.splice(idx, 1);
                        next.splice(idx - 1, 0, m);
                        setSkills(next);
                        setHasUnsavedChanges(true);
                      }}
                      aria-label="Move skill up"
                      className="p-2 rounded-full border border-[#D7E2EA]/20 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === skills.length - 1}
                      onClick={() => {
                        const next = [...skills];
                        const [m] = next.splice(idx, 1);
                        next.splice(idx + 1, 0, m);
                        setSkills(next);
                        setHasUnsavedChanges(true);
                      }}
                      aria-label="Move skill down"
                      className="p-2 rounded-full border border-[#D7E2EA]/20 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmModal({
                          title: 'Delete Skill?',
                          message: `Remove "${skill.name || 'this skill'}" from your draft?`,
                          confirmLabel: 'Remove',
                          danger: true,
                          onConfirm: () => {
                            setSkills(prev =>
                              prev.filter(s => s.id !== skill.id)
                            );
                            setHasUnsavedChanges(true);
                            setConfirmModal(null);
                          },
                        })
                      }
                      aria-label="Delete skill"
                      className="p-2 rounded-full border border-red-400/30 text-red-300 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* 3. EDUCATION */}
          {activeTab === 'education' && (
            <div className="rounded-3xl border border-[#D7E2EA]/20 bg-[#121212] p-6 flex flex-col gap-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h3 className="text-lg font-bold uppercase tracking-tight">
                    Education ({education.length})
                  </h3>
                  <p className="text-xs text-[#D7E2EA]/60">
                    Manage degree, university (e.g. Integrated M.Tech CSE,
                    VIT-AP), dates, and notes.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEducation(prev => [
                      ...prev,
                      {
                        id: `edu-${Date.now()}`,
                        course: '',
                        institution: '',
                        dates: '',
                        description: '',
                        sortOrder: prev.length,
                      },
                    ]);
                    setHasUnsavedChanges(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#D7E2EA]/30 text-xs uppercase tracking-wider hover:bg-[#D7E2EA]/10 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Education</span>
                </button>
              </div>

              <label className="flex flex-col gap-1.5 text-xs uppercase tracking-wider text-[#D7E2EA]/70">
                <span>Short Education Summary (used in Contact Modal header)</span>
                <input
                  type="text"
                  maxLength={300}
                  value={profile.educationSummary}
                  onChange={e => {
                    setProfile({
                      ...profile,
                      educationSummary: e.target.value,
                    });
                    setHasUnsavedChanges(true);
                  }}
                  className="rounded-xl border border-[#D7E2EA]/20 bg-[#0C0C0C] px-4 py-2.5 text-sm text-[#D7E2EA]"
                />
              </label>

              {education.map((edu, idx) => (
                <div
                  key={edu.id}
                  className="rounded-2xl border border-[#D7E2EA]/15 bg-[#0C0C0C] p-4 flex flex-col gap-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      type="text"
                      placeholder="Degree / Course"
                      value={edu.course}
                      onChange={e => {
                        setEducation(prev =>
                          prev.map(item =>
                            item.id === edu.id
                              ? { ...item, course: e.target.value }
                              : item
                          )
                        );
                        setHasUnsavedChanges(true);
                      }}
                      className="rounded-lg border border-[#D7E2EA]/15 bg-[#141414] px-3 py-2 text-sm text-[#D7E2EA]"
                    />
                    <input
                      type="text"
                      placeholder="Institution"
                      value={edu.institution}
                      onChange={e => {
                        setEducation(prev =>
                          prev.map(item =>
                            item.id === edu.id
                              ? { ...item, institution: e.target.value }
                              : item
                          )
                        );
                        setHasUnsavedChanges(true);
                      }}
                      className="rounded-lg border border-[#D7E2EA]/15 bg-[#141414] px-3 py-2 text-sm text-[#D7E2EA]"
                    />
                    <input
                      type="text"
                      placeholder="Dates (e.g. 2024 – 2029)"
                      value={edu.dates}
                      onChange={e => {
                        setEducation(prev =>
                          prev.map(item =>
                            item.id === edu.id
                              ? { ...item, dates: e.target.value }
                              : item
                          )
                        );
                        setHasUnsavedChanges(true);
                      }}
                      className="rounded-lg border border-[#D7E2EA]/15 bg-[#141414] px-3 py-2 text-sm text-[#D7E2EA]"
                    />
                  </div>
                  <div className="flex flex-col sm:flex-row gap-3 items-center">
                    <input
                      type="text"
                      placeholder="Description / Highlights"
                      value={edu.description}
                      onChange={e => {
                        setEducation(prev =>
                          prev.map(item =>
                            item.id === edu.id
                              ? { ...item, description: e.target.value }
                              : item
                          )
                        );
                        setHasUnsavedChanges(true);
                      }}
                      className="w-full rounded-lg border border-[#D7E2EA]/15 bg-[#141414] px-3 py-2 text-sm text-[#D7E2EA]"
                    />
                    <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => {
                          const next = [...education];
                          const [m] = next.splice(idx, 1);
                          next.splice(idx - 1, 0, m);
                          setEducation(next);
                          setHasUnsavedChanges(true);
                        }}
                        aria-label="Move education up"
                        className="p-2 rounded-full border border-[#D7E2EA]/20 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === education.length - 1}
                        onClick={() => {
                          const next = [...education];
                          const [m] = next.splice(idx, 1);
                          next.splice(idx + 1, 0, m);
                          setEducation(next);
                          setHasUnsavedChanges(true);
                        }}
                        aria-label="Move education down"
                        className="p-2 rounded-full border border-[#D7E2EA]/20 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmModal({
                            title: 'Delete Education Entry?',
                            message: `Remove "${edu.course || 'this entry'}"?`,
                            confirmLabel: 'Remove',
                            danger: true,
                            onConfirm: () => {
                              setEducation(prev =>
                                prev.filter(item => item.id !== edu.id)
                              );
                              setHasUnsavedChanges(true);
                              setConfirmModal(null);
                            },
                          })
                        }
                        aria-label="Delete education"
                        className="p-2 rounded-full border border-red-400/30 text-red-300 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* 4. PROJECTS */}
          {activeTab === 'projects' && (
            <ProjectsManagerTab
              projects={projects}
              onChangeProjects={next => {
                setProjects(next);
                setHasUnsavedChanges(true);
              }}
              onStatus={showStatus}
            />
          )}

          {/* 5. SOCIALS & CONTACT */}
          {activeTab === 'socials' && (
            <div className="rounded-3xl border border-[#D7E2EA]/20 bg-[#121212] p-6 flex flex-col gap-5">
              <div>
                <h3 className="text-lg font-bold uppercase tracking-tight">
                  Social Links &amp; Contact Settings
                </h3>
                <p className="text-xs text-[#D7E2EA]/60 mt-1">
                  Leave social URLs blank to display "Pending" placeholders
                  until ready. Contact form opens the visitor&apos;s mail client
                  because no email backend is configured in this local phase.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="flex flex-col gap-1.5 text-xs uppercase tracking-wider text-[#D7E2EA]/70">
                  <span>Contact Email</span>
                  <input
                    type="email"
                    maxLength={254}
                    value={profile.email}
                    onChange={e => {
                      setProfile({ ...profile, email: e.target.value });
                      setHasUnsavedChanges(true);
                    }}
                    className="rounded-xl border border-[#D7E2EA]/20 bg-[#0C0C0C] px-4 py-2.5 text-sm text-[#D7E2EA]"
                  />
                </label>

                <label className="flex flex-col gap-1.5 text-xs uppercase tracking-wider text-[#D7E2EA]/70">
                  <span>Contact Destination (mailto:...)</span>
                  <input
                    type="text"
                    maxLength={300}
                    value={profile.contactDestination}
                    onChange={e => {
                      setProfile({
                        ...profile,
                        contactDestination: e.target.value,
                      });
                      setHasUnsavedChanges(true);
                    }}
                    placeholder="mailto:vinoth@example.com"
                    className="rounded-xl border border-[#D7E2EA]/20 bg-[#0C0C0C] px-4 py-2.5 text-sm text-[#D7E2EA]"
                  />
                </label>

                <label className="flex flex-col gap-1.5 text-xs uppercase tracking-wider text-[#D7E2EA]/70">
                  <span>LinkedIn URL</span>
                  <input
                    type="url"
                    value={profile.linkedinUrl}
                    onChange={e => {
                      setProfile({ ...profile, linkedinUrl: e.target.value });
                      setHasUnsavedChanges(true);
                    }}
                    placeholder="https://linkedin.com/in/..."
                    className="rounded-xl border border-[#D7E2EA]/20 bg-[#0C0C0C] px-4 py-2.5 text-sm text-[#D7E2EA]"
                  />
                </label>

                <label className="flex flex-col gap-1.5 text-xs uppercase tracking-wider text-[#D7E2EA]/70">
                  <span>GitHub URL</span>
                  <input
                    type="url"
                    value={profile.githubUrl}
                    onChange={e => {
                      setProfile({ ...profile, githubUrl: e.target.value });
                      setHasUnsavedChanges(true);
                    }}
                    placeholder="https://github.com/..."
                    className="rounded-xl border border-[#D7E2EA]/20 bg-[#0C0C0C] px-4 py-2.5 text-sm text-[#D7E2EA]"
                  />
                </label>
              </div>

              <div className="rounded-2xl border border-[#D7E2EA]/15 bg-[#0C0C0C] p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs uppercase tracking-wider text-[#BBCCD7]">
                    Additional Social Links ({profile.extraSocials.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setProfile({
                        ...profile,
                        extraSocials: [
                          ...profile.extraSocials,
                          { label: '', url: '' },
                        ],
                      });
                      setHasUnsavedChanges(true);
                    }}
                    className="inline-flex items-center gap-1 text-xs uppercase tracking-wider text-[#D7E2EA] hover:underline cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Social Link</span>
                  </button>
                </div>

                {profile.extraSocials.map((soc, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-1 sm:grid-cols-[1fr_2fr_auto] gap-2 items-center"
                  >
                    <input
                      type="text"
                      placeholder="Platform (e.g. X / Behance)"
                      value={soc.label}
                      onChange={e => {
                        const next = [...profile.extraSocials];
                        next[idx] = { ...next[idx], label: e.target.value };
                        setProfile({ ...profile, extraSocials: next });
                        setHasUnsavedChanges(true);
                      }}
                      className="rounded-lg border border-[#D7E2EA]/15 bg-[#141414] px-3 py-2 text-xs text-[#D7E2EA]"
                    />
                    <input
                      type="url"
                      placeholder="https://..."
                      value={soc.url}
                      onChange={e => {
                        const next = [...profile.extraSocials];
                        next[idx] = { ...next[idx], url: e.target.value };
                        setProfile({ ...profile, extraSocials: next });
                        setHasUnsavedChanges(true);
                      }}
                      className="rounded-lg border border-[#D7E2EA]/15 bg-[#141414] px-3 py-2 text-xs text-[#D7E2EA]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setProfile({
                          ...profile,
                          extraSocials: profile.extraSocials.filter(
                            (_, i) => i !== idx
                          ),
                        });
                        setHasUnsavedChanges(true);
                      }}
                      aria-label="Remove social link"
                      className="p-2 rounded-full border border-red-400/30 text-red-300 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 6. RESUME PDF */}
          {activeTab === 'resume' && (
            <div className="rounded-3xl border border-[#D7E2EA]/20 bg-[#121212] p-6 flex flex-col gap-5">
              <div>
                <h3 className="text-lg font-bold uppercase tracking-tight">
                  Resume PDF Manager
                </h3>
                <p className="text-xs text-[#D7E2EA]/60 mt-1">
                  Upload a .pdf up to 10 MB to Firebase Storage. After clicking
                  Publish Live, visitors can download it from any device.
                </p>
              </div>

              <div className="rounded-2xl border border-[#D7E2EA]/15 bg-[#0C0C0C] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <FileText className="w-8 h-8 text-[#BBCCD7] shrink-0" />
                  <div>
                    <p className="text-sm font-medium text-[#D7E2EA]">
                      {profile.resumeFileName || 'No resume PDF uploaded yet'}
                    </p>
                    <p className="text-xs text-[#D7E2EA]/55">
                      {profile.resumeUploadedAt
                        ? `Uploaded on ${new Date(
                            profile.resumeUploadedAt
                          ).toLocaleString()}`
                        : 'Visitors see "Resume (Pending)" until uploaded.'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  {isSafeAssetOrHttpUrl(profile.resumeUrl) &&
                    resolvedResumeUrl && (
                      <a
                        href={resolvedResumeUrl}
                        download={profile.resumeFileName || 'resume.pdf'}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#D7E2EA]/30 text-xs uppercase tracking-wider hover:bg-[#D7E2EA]/10"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Preview / Download</span>
                      </a>
                    )}

                  <label className="inline-flex items-center gap-2 px-5 py-2 rounded-full text-xs font-medium uppercase tracking-widest text-white cursor-pointer"
                    style={{
                      background:
                        'linear-gradient(123deg, #18011F 7%, #B600A8 37%, #7621B0 72%, #BE4C00 100%)',
                      outline: '1.5px solid white',
                      outlineOffset: '-2px',
                    }}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>
                      {profile.resumeUrl ? 'Replace PDF' : 'Upload PDF'}
                    </span>
                    <input
                      type="file"
                      accept="application/pdf,.pdf"
                      onChange={handleUploadResume}
                      className="sr-only"
                    />
                  </label>

                  {profile.resumeUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmModal({
                          title: 'Remove Resume PDF?',
                          message:
                            'Clear the locally stored resume PDF from your draft?',
                          confirmLabel: 'Remove',
                          danger: true,
                          onConfirm: () => {
                            setProfile(prev => ({
                              ...prev,
                              resumeUrl: '',
                              resumeFileName: '',
                              resumeUploadedAt: null,
                            }));
                            setHasUnsavedChanges(true);
                            setConfirmModal(null);
                            showStatus('Resume cleared from draft.');
                          },
                        })
                      }
                      className="p-2 rounded-full border border-red-400/30 text-red-300 hover:bg-red-950/35 cursor-pointer"
                      aria-label="Remove resume"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 7. SERVICES */}
          {activeTab === 'services' && (
            <div className="rounded-3xl border border-[#D7E2EA]/20 bg-[#121212] p-6 flex flex-col gap-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h3 className="text-lg font-bold uppercase tracking-tight">
                    Services ({services.length})
                  </h3>
                  <p className="text-xs text-[#D7E2EA]/60">
                    Edit your services headings and descriptions.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setServices(prev => [
                      ...prev,
                      {
                        id: `service-${Date.now()}`,
                        number: String(prev.length + 1).padStart(2, '0'),
                        name: '',
                        description: '',
                        sortOrder: prev.length,
                      },
                    ]);
                    setHasUnsavedChanges(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#D7E2EA]/30 text-xs uppercase tracking-wider hover:bg-[#D7E2EA]/10 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Service</span>
                </button>
              </div>

              {services.map((svc, idx) => (
                <div
                  key={svc.id}
                  className="rounded-2xl border border-[#D7E2EA]/15 bg-[#0C0C0C] p-4 flex flex-col gap-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-[90px_1fr_auto] gap-3 items-center">
                    <input
                      type="text"
                      placeholder="01"
                      value={svc.number}
                      onChange={e => {
                        setServices(prev =>
                          prev.map(item =>
                            item.id === svc.id
                              ? { ...item, number: e.target.value }
                              : item
                          )
                        );
                        setHasUnsavedChanges(true);
                      }}
                      className="rounded-lg border border-[#D7E2EA]/15 bg-[#141414] px-3 py-2 text-sm text-[#D7E2EA]"
                    />
                    <input
                      type="text"
                      placeholder="Service Name"
                      value={svc.name}
                      onChange={e => {
                        setServices(prev =>
                          prev.map(item =>
                            item.id === svc.id
                              ? { ...item, name: e.target.value }
                              : item
                          )
                        );
                        setHasUnsavedChanges(true);
                      }}
                      className="rounded-lg border border-[#D7E2EA]/15 bg-[#141414] px-3 py-2 text-sm text-[#D7E2EA]"
                    />
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => {
                          const next = [...services];
                          const [m] = next.splice(idx, 1);
                          next.splice(idx - 1, 0, m);
                          setServices(next);
                          setHasUnsavedChanges(true);
                        }}
                        aria-label="Move service up"
                        className="p-2 rounded-full border border-[#D7E2EA]/20 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === services.length - 1}
                        onClick={() => {
                          const next = [...services];
                          const [m] = next.splice(idx, 1);
                          next.splice(idx + 1, 0, m);
                          setServices(next);
                          setHasUnsavedChanges(true);
                        }}
                        aria-label="Move service down"
                        className="p-2 rounded-full border border-[#D7E2EA]/20 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmModal({
                            title: 'Delete Service?',
                            message: `Remove "${svc.name || 'this service'}"?`,
                            confirmLabel: 'Remove',
                            danger: true,
                            onConfirm: () => {
                              setServices(prev =>
                                prev.filter(item => item.id !== svc.id)
                              );
                              setHasUnsavedChanges(true);
                              setConfirmModal(null);
                            },
                          })
                        }
                        aria-label="Delete service"
                        className="p-2 rounded-full border border-red-400/30 text-red-300 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <textarea
                    rows={2}
                    placeholder="Service description"
                    value={svc.description}
                    onChange={e => {
                      setServices(prev =>
                        prev.map(item =>
                          item.id === svc.id
                            ? { ...item, description: e.target.value }
                            : item
                        )
                      );
                      setHasUnsavedChanges(true);
                    }}
                    className="rounded-lg border border-[#D7E2EA]/15 bg-[#141414] px-3 py-2 text-sm text-[#D7E2EA] resize-none"
                  />
                </div>
              ))}
            </div>
          )}

          {/* 8. LIVING PORTRAIT (59) */}
          {activeTab === 'portrait' && (
            <PortraitManagerTab
              customPortraitEnabled={customPortraitEnabled}
              portraitMeta={portraitMeta}
              onUpdatePortrait={(nextEnabled, nextMeta) => {
                setCustomPortraitEnabled(nextEnabled);
                setPortraitMeta(nextMeta);
                setHasUnsavedChanges(true);
              }}
              onStatus={showStatus}
            />
          )}

          {/* 9. BACKUP, EXPORT / IMPORT & OWNER SESSION */}
          {activeTab === 'backup' && (
            <div className="flex flex-col gap-6">
              <div className="rounded-3xl border border-[#D7E2EA]/20 bg-[#121212] p-6 flex flex-col gap-4">
                <h3 className="text-lg font-bold uppercase tracking-tight">
                  Export &amp; Import Portfolio JSON
                </h3>
                <p className="text-xs text-[#D7E2EA]/70 leading-relaxed max-w-2xl">
                  Export a full JSON snapshot of your portfolio content and
                  responsive visual layouts, or import a validated JSON backup
                  into your editor draft before publishing to Firebase.
                </p>

                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={handleExportJson}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-[#D7E2EA]/35 text-xs uppercase tracking-wider hover:bg-[#D7E2EA]/10 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>Export Portfolio Data (JSON)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => importInputRef.current?.click()}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-[#BBCCD7]/45 text-xs uppercase tracking-wider text-[#BBCCD7] hover:bg-[#BBCCD7]/10 cursor-pointer"
                  >
                    <Upload className="w-4 h-4" />
                    <span>Import Portfolio Data (JSON)</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleRequestResetDraft}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-red-400/35 text-xs uppercase tracking-wider text-red-200 hover:bg-red-950/35 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Load Built-In Defaults</span>
                  </button>
                </div>
              </div>

              <div className="rounded-3xl border border-[#D7E2EA]/20 bg-[#121212] p-6 flex flex-col gap-4">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#BBCCD7]" />
                  <h3 className="text-lg font-bold uppercase tracking-tight">
                    Owner Session &amp; Firebase Backend
                  </h3>
                </div>
                <p className="text-xs text-[#D7E2EA]/70 leading-relaxed max-w-2xl">
                  Write access to Cloud Firestore and Firebase Storage is
                  enforced server-side by security rules tied to your verified
                  Firebase owner identity. No password or secret is stored in
                  the browser bundle.
                </p>

                <div className="rounded-2xl border border-[#D7E2EA]/15 bg-[#0C0C0C] p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-[#D7E2EA]/50 uppercase tracking-wider text-[10px] block">
                      Owner Email
                    </span>
                    <span className="text-white font-medium break-all">
                      {ownerUser.email || 'Verified Owner'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#D7E2EA]/50 uppercase tracking-wider text-[10px] block">
                      Firebase Auth UID
                    </span>
                    <code className="text-[#BBCCD7] text-[11px] break-all">
                      {ownerUser.uid}
                    </code>
                  </div>
                  <div>
                    <span className="text-[#D7E2EA]/50 uppercase tracking-wider text-[10px] block">
                      Firebase Project
                    </span>
                    <code className="text-[#D7E2EA]/85 text-[11px]">
                      {firebaseConfigMeta.projectId || 'Unconfigured'}
                    </code>
                  </div>
                  <div>
                    <span className="text-[#D7E2EA]/50 uppercase tracking-wider text-[10px] block">
                      Live Revision
                    </span>
                    <span className="text-[#D7E2EA]/85">
                      Revision #{publishedRevision} ({cloudSource})
                    </span>
                  </div>
                </div>

                <div>
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-red-400/35 text-xs uppercase tracking-wider text-red-200 hover:bg-red-950/35 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Sign Out &amp; Exit Owner Mode</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Generic Confirmation Modal */}
      {confirmModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setConfirmModal(null)}
        >
          <div
            className="rounded-3xl border border-[#D7E2EA]/25 bg-[#0C0C0C] p-6 max-w-md w-full flex flex-col gap-4"
            onClick={e => e.stopPropagation()}
          >
            <h4 className="text-lg font-bold uppercase text-[#D7E2EA]">
              {confirmModal.title}
            </h4>
            <p className="text-sm text-[#D7E2EA]/75 leading-relaxed">
              {confirmModal.message}
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmModal(null)}
                className="px-5 py-2 rounded-full border border-[#D7E2EA]/25 text-xs uppercase tracking-widest cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmModal.onConfirm}
                className={`px-5 py-2 rounded-full text-xs font-medium uppercase tracking-widest cursor-pointer ${
                  confirmModal.danger
                    ? 'bg-red-600 text-white'
                    : 'bg-[#D7E2EA] text-[#0C0C0C]'
                }`}
              >
                {confirmModal.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Import Preview & Confirmation Modal */}
      {pendingImport && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setPendingImport(null)}
        >
          <div
            className="rounded-3xl border border-[#D7E2EA]/25 bg-[#0C0C0C] p-6 max-w-lg w-full flex flex-col gap-4"
            onClick={e => e.stopPropagation()}
          >
            <h4 className="text-lg font-bold uppercase text-[#D7E2EA]">
              Confirm JSON Import
            </h4>
            <p className="text-xs text-[#D7E2EA]/70">
              Review the validated summary from{' '}
              <strong className="text-white">{pendingImport.fileName}</strong>{' '}
              before replacing your current local draft:
            </p>

            <ul className="rounded-2xl border border-[#D7E2EA]/15 bg-[#121212] p-4 text-xs text-[#D7E2EA]/85 flex flex-col gap-1.5">
              <li>
                Display Name:{' '}
                <strong>{pendingImport.bundle.portfolio.profile.displayName}</strong>
              </li>
              <li>
                Skills: <strong>{pendingImport.bundle.portfolio.skills.length}</strong>
              </li>
              <li>
                Education entries:{' '}
                <strong>{pendingImport.bundle.portfolio.education.length}</strong>
              </li>
              <li>
                Projects:{' '}
                <strong>{pendingImport.bundle.portfolio.projects.length}</strong>
              </li>
              <li>
                Services:{' '}
                <strong>{pendingImport.bundle.portfolio.services.length}</strong>
              </li>
              <li>
                Embedded local assets:{' '}
                <strong>
                  {pendingImport.bundle.embeddedAssets
                    ? Object.keys(pendingImport.bundle.embeddedAssets).length
                    : 0}
                </strong>
              </li>
            </ul>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setPendingImport(null)}
                className="px-5 py-2 rounded-full border border-[#D7E2EA]/25 text-xs uppercase tracking-widest cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmImport}
                className="px-5 py-2 rounded-full text-xs font-medium uppercase tracking-widest text-white cursor-pointer"
                style={{
                  background:
                    'linear-gradient(123deg, #18011F 7%, #B600A8 37%, #7621B0 72%, #BE4C00 100%)',
                  outline: '1.5px solid white',
                  outlineOffset: '-2px',
                }}
              >
                Overwrite Editor Draft
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
