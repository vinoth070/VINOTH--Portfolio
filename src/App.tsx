import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { HeroSection } from './components/HeroSection';
import { MarqueeSection } from './components/MarqueeSection';
import { AboutSection } from './components/AboutSection';
import { ServicesSection } from './components/ServicesSection';
import { ProjectsSection } from './components/ProjectsSection';
import { ContactModal } from './components/ContactModal';
import { ProjectPreviewModal } from './components/ProjectPreviewModal';
import { ResumePreviewModal } from './components/ResumePreviewModal';
import type {
  CommittedResumeMeta,
  PreviousResumeCleanup,
} from './components/ResumeUploadCard';
import { EditableSlot } from './components/EditableSlot';
import {
  OwnerEditOverlay,
  type BreakpointPreviewMode,
} from './components/OwnerEditOverlay';
import { OwnerAuthModal } from './components/OwnerAuthModal';
import { ThemeSwitcher } from './components/ThemeSwitcher';
import { AdminPage } from './pages/AdminPage';
import { DEFAULT_PORTFOLIO_PAYLOAD } from './data/defaultPortfolio';
import {
  createDefaultDraftRecord,
  resolvePortfolioAssetRefs,
  type StoredDraftRecord,
} from './lib/localStore';
import { auth, isFirebaseConfigured } from './lib/firebase';
import {
  fetchOwnerPrivateDraft,
  persistResumeMetadataToCloud,
  publishPortfolioToCloud,
  PublishConflictError,
  savePrivateCloudDraft,
  subscribePublishedPortfolio,
  validatePortfolioForPublish,
  verifyOwnerAccess,
} from './lib/firebasePortfolio';
import { deleteCloudResume } from './lib/resumeService';
import { applyTheme, getSavedTheme, type ThemeId } from './lib/theme';
import {
  clampLayoutBox,
  computeTypographyStyle,
  getSectionElementIds,
  getViewportBreakpoint,
  isLayoutBoxEmpty,
  resolveLayoutBox,
  sanitizeLayoutsMap,
} from './lib/layoutRegistry';
import type {
  EditTarget,
  ElementLayoutBox,
  LayoutBreakpoint,
  PortfolioPayload,
  ProjectItem,
} from './types/portfolio';

function isAdminPath(pathname: string): boolean {
  return pathname === '/admin' || pathname.startsWith('/admin/');
}

export default function App() {
  const [routeIsAdmin, setRouteIsAdmin] = useState<boolean>(() =>
    isAdminPath(window.location.pathname)
  );

  // Theme switcher state (persisted in localStorage)
  const [theme, setTheme] = useState<ThemeId>(() => getSavedTheme());
  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  // Published portfolio state (Firestore real-time source of truth + safe default fallback)
  const [portfolio, setPortfolio] = useState<PortfolioPayload>(
    DEFAULT_PORTFOLIO_PAYLOAD
  );
  const [publishedRecord, setPublishedRecord] = useState<StoredDraftRecord>(() =>
    createDefaultDraftRecord()
  );
  const [publishedRevision, setPublishedRevision] = useState<number>(0);
  const [cloudSource, setCloudSource] = useState<'firestore' | 'default'>(
    'default'
  );
  const [cloudLoaded, setCloudLoaded] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [previewDraft, setPreviewDraft] = useState<PortfolioPayload | null>(
    null
  );

  // Firebase Auth & Owner Authorization state (never trusts client flags)
  const [authLoading, setAuthLoading] = useState<boolean>(
    () => isFirebaseConfigured && Boolean(auth)
  );
  const [ownerUser, setOwnerUser] = useState<User | null>(null);
  const [isVerifiedOwner, setIsVerifiedOwner] = useState<boolean>(false);
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const pendingEditActionRef = useRef<'inline' | 'admin' | null>(null);

  // Viewport breakpoint detection
  const [viewportBreakpoint, setViewportBreakpoint] =
    useState<LayoutBreakpoint>(() =>
      typeof window !== 'undefined'
        ? getViewportBreakpoint(window.innerWidth)
        : 'desktop'
    );

  // On-Page Click-to-Edit & Visual Layout Owner Mode state
  const [editMode, setEditMode] = useState(false);
  const [previewInEdit, setPreviewInEdit] = useState(false);
  const [breakpointMode, setBreakpointMode] =
    useState<BreakpointPreviewMode>('auto');
  const [selectedTarget, setSelectedTarget] = useState<EditTarget | null>(null);
  const [editRawDraft, setEditRawDraft] = useState<PortfolioPayload | null>(
    null
  );
  const [editResolvedDraft, setEditResolvedDraft] =
    useState<PortfolioPayload | null>(null);
  const [editBaseRevision, setEditBaseRevision] = useState<number>(0);
  const [livePreviewBox, setLivePreviewBox] = useState<{
    elementId: string;
    box: ElementLayoutBox;
  } | null>(null);
  const [undoStack, setUndoStack] = useState<PortfolioPayload[]>([]);
  const [hasUnsavedEditChanges, setHasUnsavedEditChanges] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [publishConflict, setPublishConflict] = useState<{
    serverRevision: number;
    expectedRevision: number;
  } | null>(null);
  const [editStatus, setEditStatus] = useState<{
    text: string;
    isError: boolean;
  } | null>(null);

  const [contactOpen, setContactOpen] = useState(false);
  const [previewProject, setPreviewProject] = useState<ProjectItem | null>(
    null
  );
  const [resumePreview, setResumePreview] = useState<{
    url: string;
    fileName: string;
    sizeBytes?: number | null;
  } | null>(null);

  const handleOpenResumePreview = useCallback(
    (url: string, fileName: string, sizeBytes?: number | null) => {
      if (!url.trim()) return;
      setResumePreview({ url, fileName, sizeBytes });
    },
    []
  );

  useEffect(() => {
    const onResize = () => {
      setViewportBreakpoint(getViewportBreakpoint(window.innerWidth));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Subscribe to published portfolio in Cloud Firestore for all visitors (real-time)
  useEffect(() => {
    let active = true;
    const unsubscribe = subscribePublishedPortfolio(
      snapshot => {
        if (!active) return;
        setPublishedRecord(snapshot.record);
        setPublishedRevision(snapshot.revision);
        setCloudSource(snapshot.source);
        setCloudError(null);
        setCloudLoaded(true);

        resolvePortfolioAssetRefs(snapshot.record.portfolio).then(resolved => {
          if (active) setPortfolio(resolved);
        });
      },
      friendlyErr => {
        if (!active) return;
        setCloudError(friendlyErr);
        setCloudLoaded(true);
      }
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const clearEditSession = useCallback(() => {
    setEditMode(false);
    setPreviewInEdit(false);
    setBreakpointMode('auto');
    setSelectedTarget(null);
    setEditRawDraft(null);
    setEditResolvedDraft(null);
    setLivePreviewBox(null);
    setUndoStack([]);
    setHasUnsavedEditChanges(false);
    setPublishConflict(null);
    setEditStatus(null);
  }, []);

  // Firebase Auth listener + server-side Firestore owner verification
  useEffect(() => {
    if (!auth || !isFirebaseConfigured) {
      setAuthLoading(false);
      setOwnerUser(null);
      setIsVerifiedOwner(false);
      return;
    }

    let cancelled = false;
    const unsubscribe = onAuthStateChanged(auth, async user => {
      if (cancelled) return;
      if (!user) {
        setOwnerUser(null);
        setIsVerifiedOwner(false);
        setAuthLoading(false);
        clearEditSession();
        return;
      }

      setAuthLoading(true);
      const verdict = await verifyOwnerAccess(user);
      if (cancelled) return;

      if (verdict.isOwner) {
        setOwnerUser(user);
        setIsVerifiedOwner(true);
      } else {
        setOwnerUser(null);
        setIsVerifiedOwner(false);
        clearEditSession();
      }
      setAuthLoading(false);
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [clearEditSession]);

  const enterEditMode = useCallback(async () => {
    let baseRecord = publishedRecord;
    let baseRev = publishedRevision;
    let loadedPrivateDraft = false;

    try {
      const privateDraft = await fetchOwnerPrivateDraft();
      if (
        privateDraft &&
        privateDraft.updatedAtIso &&
        (!publishedRecord.savedAt ||
          privateDraft.updatedAtIso > publishedRecord.savedAt)
      ) {
        baseRecord = privateDraft.record;
        loadedPrivateDraft = true;
      }
    } catch {
      // Fallback safely to current published record if draft does not exist yet
    }

    const initialRaw = structuredClone(baseRecord.portfolio);
    const initialResolved = await resolvePortfolioAssetRefs(initialRaw);

    setEditRawDraft(initialRaw);
    setEditResolvedDraft(initialResolved);
    setEditBaseRevision(baseRev);
    setUndoStack([]);
    setSelectedTarget(null);
    setPreviewInEdit(false);
    setBreakpointMode('auto');
    setLivePreviewBox(null);
    setPublishConflict(null);
    setHasUnsavedEditChanges(loadedPrivateDraft);
    setEditStatus(
      loadedPrivateDraft
        ? {
            text: 'Loaded your saved private cloud draft. Click "Publish Live" when ready to share globally.',
            isError: false,
          }
        : null
    );
    setEditMode(true);
  }, [publishedRecord, publishedRevision]);

  const handleRequestOwnerEdit = useCallback(() => {
    if (authLoading) return;
    if (editMode) {
      setPreviewInEdit(false);
      return;
    }
    if (!isVerifiedOwner || !ownerUser) {
      pendingEditActionRef.current = 'inline';
      setAuthModalOpen(true);
      return;
    }
    void enterEditMode();
  }, [authLoading, editMode, enterEditMode, isVerifiedOwner, ownerUser]);

  const handleOwnerAuthenticated = useCallback(() => {
    setAuthModalOpen(false);
    if (auth?.currentUser) {
      setOwnerUser(auth.currentUser);
      setIsVerifiedOwner(true);
    }
    const pending = pendingEditActionRef.current;
    pendingEditActionRef.current = null;
    if (pending === 'inline' && !routeIsAdmin) {
      void enterEditMode();
    }
  }, [enterEditMode, routeIsAdmin]);

  const handleSignOut = useCallback(async () => {
    clearEditSession();
    setPreviewDraft(null);
    if (auth) {
      await signOut(auth).catch(() => {});
    }
    setOwnerUser(null);
    setIsVerifiedOwner(false);
  }, [clearEditSession]);

  const activeBreakpoint: LayoutBreakpoint =
    editMode && breakpointMode !== 'auto'
      ? breakpointMode
      : viewportBreakpoint;

  const handleApplyEditDraft = useCallback(
    (nextRaw: PortfolioPayload) => {
      if (editRawDraft) {
        setUndoStack(prev => [...prev.slice(-19), structuredClone(editRawDraft)]);
      }
      setEditRawDraft(nextRaw);
      setHasUnsavedEditChanges(true);
      resolvePortfolioAssetRefs(nextRaw).then(resolved => {
        setEditResolvedDraft(resolved);
      });
    },
    [editRawDraft]
  );

  const handleCommitLayout = useCallback(
    (elementId: string, nextBox: ElementLayoutBox) => {
      if (!editRawDraft) return;
      const clamped = clampLayoutBox(elementId, nextBox);
      const nextLayouts = structuredClone(editRawDraft.layouts ?? {});
      const entry = { ...(nextLayouts[elementId] ?? {}) };

      if (isLayoutBoxEmpty(clamped)) {
        delete entry[activeBreakpoint];
      } else {
        entry[activeBreakpoint] = clamped;
      }

      if (Object.keys(entry).length === 0) {
        delete nextLayouts[elementId];
      } else {
        nextLayouts[elementId] = entry;
      }

      const sanitized = sanitizeLayoutsMap(nextLayouts);
      setUndoStack(prev => [...prev.slice(-19), structuredClone(editRawDraft)]);
      setEditRawDraft({ ...editRawDraft, layouts: sanitized });
      setEditResolvedDraft(prev =>
        prev ? { ...prev, layouts: sanitized } : prev
      );
      setHasUnsavedEditChanges(true);
    },
    [activeBreakpoint, editRawDraft]
  );

  const handleResetElementLayout = useCallback(
    (elementId: string) => {
      handleCommitLayout(elementId, {});
      setEditStatus({
        text: `Reset ${elementId} layout for ${activeBreakpoint}.`,
        isError: false,
      });
    },
    [activeBreakpoint, handleCommitLayout]
  );

  const handleResetSectionLayout = useCallback(
    (section: 'hero' | 'about' | 'services' | 'projects' | 'footer') => {
      if (!editRawDraft) return;
      const ids = getSectionElementIds(section, editRawDraft);
      const nextLayouts = structuredClone(editRawDraft.layouts ?? {});
      let changed = false;
      for (const id of ids) {
        const entry = nextLayouts[id];
        if (!entry?.[activeBreakpoint]) continue;
        delete entry[activeBreakpoint];
        changed = true;
        if (Object.keys(entry).length === 0) {
          delete nextLayouts[id];
        }
      }
      if (!changed) {
        setEditStatus({
          text: `No custom ${activeBreakpoint} layout overrides in ${section}.`,
          isError: false,
        });
        return;
      }
      const sanitized = sanitizeLayoutsMap(nextLayouts);
      setUndoStack(prev => [...prev.slice(-19), structuredClone(editRawDraft)]);
      setEditRawDraft({ ...editRawDraft, layouts: sanitized });
      setEditResolvedDraft(prev =>
        prev ? { ...prev, layouts: sanitized } : prev
      );
      setHasUnsavedEditChanges(true);
      setEditStatus({
        text: `Reset ${section} layout for ${activeBreakpoint}.`,
        isError: false,
      });
    },
    [activeBreakpoint, editRawDraft]
  );

  const handleLivePreviewBox = useCallback(
    (elementId: string, liveBox: ElementLayoutBox | null) => {
      if (!liveBox) {
        setLivePreviewBox(null);
      } else {
        setLivePreviewBox({ elementId, box: liveBox });
      }
    },
    []
  );

  const handleUndoEdit = useCallback(() => {
    if (undoStack.length === 0) return;
    const prevRaw = undoStack[undoStack.length - 1];
    setUndoStack(prev => prev.slice(0, -1));
    setEditRawDraft(prevRaw);
    setHasUnsavedEditChanges(true);
    resolvePortfolioAssetRefs(prevRaw).then(resolved => {
      setEditResolvedDraft(resolved);
    });
    setEditStatus({ text: 'Reverted last applied change.', isError: false });
  }, [undoStack]);

  const handleDiscardUnsaved = useCallback(() => {
    setEditRawDraft(structuredClone(publishedRecord.portfolio));
    setEditResolvedDraft(structuredClone(portfolio));
    setEditBaseRevision(publishedRevision);
    setUndoStack([]);
    setSelectedTarget(null);
    setLivePreviewBox(null);
    setPublishConflict(null);
    setHasUnsavedEditChanges(false);
    setEditStatus({
      text: 'Discarded unsaved edits and restored latest published version.',
      isError: false,
    });
  }, [portfolio, publishedRecord.portfolio, publishedRevision]);

  const buildEditCloudPayload = useCallback(() => {
    if (!editRawDraft) return null;
    return {
      portfolio: {
        ...editRawDraft,
        layouts: sanitizeLayoutsMap(editRawDraft.layouts),
        activePortraitAssets: publishedRecord.customPortraitEnabled
          ? publishedRecord.portraitMeta.assets
          : null,
      },
      customPortraitEnabled: publishedRecord.customPortraitEnabled,
      portraitMeta: publishedRecord.portraitMeta,
    };
  }, [
    editRawDraft,
    publishedRecord.customPortraitEnabled,
    publishedRecord.portraitMeta,
  ]);

  const handleSaveCloudDraft = useCallback(async () => {
    if (!ownerUser || !isVerifiedOwner) {
      setEditStatus({
        text: 'Your owner session is no longer active. Sign in again to save.',
        isError: true,
      });
      return;
    }
    const payload = buildEditCloudPayload();
    if (!payload) return;
    const validationErr = validatePortfolioForPublish(payload.portfolio);
    if (validationErr) {
      setEditStatus({ text: validationErr, isError: true });
      return;
    }

    setSavingDraft(true);
    try {
      const result = await savePrivateCloudDraft({
        record: payload,
        uid: ownerUser.uid,
        revision: Math.max(1, editBaseRevision || publishedRevision || 1),
        onStatus: msg => setEditStatus({ text: msg, isError: false }),
      });
      setEditRawDraft(structuredClone(result.record.portfolio));
      const resolved = await resolvePortfolioAssetRefs(result.record.portfolio);
      setEditResolvedDraft(resolved);
      setEditStatus({
        text: 'Saved private cloud draft in Firestore (not yet public until you click Publish Live).',
        isError: false,
      });
    } catch (err) {
      setEditStatus({
        text:
          err instanceof Error
            ? err.message
            : 'Could not save private cloud draft.',
        isError: true,
      });
    } finally {
      setSavingDraft(false);
    }
  }, [
    buildEditCloudPayload,
    editBaseRevision,
    isVerifiedOwner,
    ownerUser,
    publishedRevision,
  ]);

  const handlePublishLive = useCallback(
    async (forceOverwrite = false) => {
      if (!ownerUser || !isVerifiedOwner) {
        setEditStatus({
          text: 'Your owner session expired. Sign in again to publish.',
          isError: true,
        });
        return;
      }
      const payload = buildEditCloudPayload();
      if (!payload) return;
      const validationErr = validatePortfolioForPublish(payload.portfolio);
      if (validationErr) {
        setEditStatus({ text: validationErr, isError: true });
        return;
      }

      setPublishing(true);
      setPublishConflict(null);
      try {
        const result = await publishPortfolioToCloud({
          record: payload,
          expectedRevision: editBaseRevision,
          forceOverwrite,
          uid: ownerUser.uid,
          onStatus: msg => setEditStatus({ text: msg, isError: false }),
        });

        const resolved = await resolvePortfolioAssetRefs(
          result.record.portfolio
        );
        setPublishedRecord(result.record);
        setPublishedRevision(result.revision);
        setCloudSource('firestore');
        setPortfolio(resolved);
        setEditRawDraft(structuredClone(result.record.portfolio));
        setEditResolvedDraft(resolved);
        setEditBaseRevision(result.revision);
        setHasUnsavedEditChanges(false);
        setEditStatus({
          text: `Published Revision #${result.revision} globally to Firebase. Visitors on every device now see your latest portfolio.`,
          isError: false,
        });
      } catch (err) {
        if (err instanceof PublishConflictError) {
          setPublishConflict({
            serverRevision: err.serverRevision,
            expectedRevision: err.expectedRevision,
          });
          setEditStatus({ text: err.message, isError: true });
        } else {
          setEditStatus({
            text:
              err instanceof Error
                ? err.message
                : 'Publishing to Firebase failed.',
            isError: true,
          });
        }
      } finally {
        setPublishing(false);
      }
    },
    [buildEditCloudPayload, editBaseRevision, isVerifiedOwner, ownerUser]
  );

  const handleCommitResumeFromOverlay = useCallback(
    async (
      nextResume: CommittedResumeMeta,
      previousToCleanup?: PreviousResumeCleanup
    ) => {
      if (!ownerUser || !isVerifiedOwner) {
        throw new Error(
          'Your owner session is no longer active. Sign in again to save your resume.'
        );
      }
      const fallbackRecord = buildEditCloudPayload() ?? {
        portfolio: publishedRecord.portfolio,
        customPortraitEnabled: publishedRecord.customPortraitEnabled,
        portraitMeta: publishedRecord.portraitMeta,
      };
      const result = await persistResumeMetadataToCloud({
        resume: nextResume,
        fallbackRecord,
        uid: ownerUser.uid,
      });
      const resolved = await resolvePortfolioAssetRefs(result.record.portfolio);
      setPublishedRecord(result.record);
      setPublishedRevision(result.revision);
      setCloudSource('firestore');
      setPortfolio(resolved);
      setEditBaseRevision(result.revision);
      setEditRawDraft(prev =>
        prev
          ? {
              ...prev,
              profile: {
                ...prev.profile,
                resumeUrl: nextResume.resumeUrl,
                resumeFileName: nextResume.resumeFileName,
                resumeSizeBytes: nextResume.resumeSizeBytes,
                resumePublicId: nextResume.resumePublicId ?? null,
                resumeUploadedAt: nextResume.resumeUploadedAt,
              },
            }
          : prev
      );
      setEditResolvedDraft(prev =>
        prev
          ? {
              ...prev,
              profile: {
                ...prev.profile,
                resumeUrl: nextResume.resumeUrl,
                resumeFileName: nextResume.resumeFileName,
                resumeSizeBytes: nextResume.resumeSizeBytes,
                resumePublicId: nextResume.resumePublicId ?? null,
                resumeUploadedAt: nextResume.resumeUploadedAt,
              },
            }
          : prev
      );

      // Delete previous cloud resume ONLY AFTER Firestore commit succeeds
      if (
        previousToCleanup?.url &&
        previousToCleanup.url !== nextResume.resumeUrl
      ) {
        void deleteCloudResume(previousToCleanup.url, previousToCleanup.publicId);
      }
    },
    [
      buildEditCloudPayload,
      isVerifiedOwner,
      ownerUser,
      publishedRecord.customPortraitEnabled,
      publishedRecord.portfolio,
      publishedRecord.portraitMeta,
    ]
  );

  const handleRestoreEditDefaults = useCallback(async () => {
    const def = createDefaultDraftRecord();
    setUndoStack(prev =>
      editRawDraft ? [...prev.slice(-19), structuredClone(editRawDraft)] : prev
    );
    setEditRawDraft(structuredClone(def.portfolio));
    setEditResolvedDraft(structuredClone(DEFAULT_PORTFOLIO_PAYLOAD));
    setSelectedTarget(null);
    setLivePreviewBox(null);
    setHasUnsavedEditChanges(true);
    setEditStatus({
      text: 'Loaded built-in defaults into your draft. Click "Publish Live" to update all visitors.',
      isError: false,
    });
  }, [editRawDraft]);

  const navigateTo = useCallback(
    (path: '/' | '/admin') => {
      if (window.location.pathname !== path) {
        window.history.pushState({}, '', path);
      }
      setPreviewDraft(null);
      clearEditSession();
      setRouteIsAdmin(isAdminPath(path));
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    [clearEditSession]
  );

  const handleOpenFullStudio = useCallback(() => {
    if (hasUnsavedEditChanges) {
      setEditStatus({
        text: 'Please Publish Live, Save Draft, or Cancel edits before switching to Full Studio.',
        isError: true,
      });
      return;
    }
    navigateTo('/admin');
  }, [hasUnsavedEditChanges, navigateTo]);

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (editMode && hasUnsavedEditChanges) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [editMode, hasUnsavedEditChanges]);

  useEffect(() => {
    const onPopState = () => {
      setPreviewDraft(null);
      clearEditSession();
      setRouteIsAdmin(isAdminPath(window.location.pathname));
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && e.shiftKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        navigateTo(routeIsAdmin ? '/' : '/admin');
      } else if (
        e.altKey &&
        e.shiftKey &&
        e.key.toLowerCase() === 'e' &&
        !routeIsAdmin
      ) {
        e.preventDefault();
        if (editMode && !hasUnsavedEditChanges) {
          clearEditSession();
        } else if (!editMode) {
          handleRequestOwnerEdit();
        }
      }
    };
    window.addEventListener('popstate', onPopState);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [
    clearEditSession,
    editMode,
    handleRequestOwnerEdit,
    hasUnsavedEditChanges,
    navigateTo,
    routeIsAdmin,
  ]);

  if (routeIsAdmin && !previewDraft) {
    if (!cloudLoaded) {
      return (
        <div className="min-h-screen bg-[#0C0C0C] text-[#D7E2EA] flex items-center justify-center text-xs uppercase tracking-widest">
          Loading published portfolio...
        </div>
      );
    }
    return (
      <>
        <AdminPage
          initialRecord={publishedRecord}
          publishedRevision={publishedRevision}
          cloudSource={cloudSource}
          ownerUser={ownerUser}
          isVerifiedOwner={isVerifiedOwner}
          authLoading={authLoading}
          initialDraftError={cloudError}
          onRequestSignIn={() => {
            pendingEditActionRef.current = 'admin';
            setAuthModalOpen(true);
          }}
          onSignOut={handleSignOut}
          onNavigateHome={() => navigateTo('/')}
          onPublished={(resolved, record, revision) => {
            setPortfolio(resolved);
            setPublishedRecord(record);
            setPublishedRevision(revision);
            setCloudSource('firestore');
            setCloudError(null);
          }}
          onCloudDraftSaved={() => {
            // Private cloud draft saved in Firestore without modifying public visitors
          }}
          onPreviewDraft={resolvedDraft => {
            setPreviewDraft(resolvedDraft);
            window.scrollTo({ top: 0, behavior: 'auto' });
          }}
          onPreviewResume={handleOpenResumePreview}
        />
        <OwnerAuthModal
          isOpen={authModalOpen}
          onClose={() => setAuthModalOpen(false)}
          onAuthenticated={handleOwnerAuthenticated}
        />
        <ResumePreviewModal
          isOpen={Boolean(resumePreview)}
          resumeUrl={resumePreview?.url ?? ''}
          fileName={resumePreview?.fileName}
          sizeBytes={resumePreview?.sizeBytes}
          onClose={() => setResumePreview(null)}
        />
      </>
    );
  }

  // Strictly require verified Firebase owner session for any edit controls
  const canEdit = isVerifiedOwner && Boolean(ownerUser) && !authLoading;
  const activeEditMode = editMode && canEdit;
  const activePortfolio =
    (activeEditMode ? editResolvedDraft : null) ?? previewDraft ?? portfolio;
  const activeEditingSlots = activeEditMode && !previewInEdit;

  const previewFrameClass =
    activeEditMode && breakpointMode === 'mobile'
      ? 'max-w-[390px] mx-auto shadow-2xl border-x border-[var(--theme-border)]'
      : activeEditMode && breakpointMode === 'tablet'
        ? 'max-w-[768px] mx-auto shadow-2xl border-x border-[var(--theme-border)]'
        : '';

  const footerBox = resolveLayoutBox(
    activePortfolio.layouts,
    'footer',
    activeBreakpoint
  );

  return (
    <main
      className={`min-h-screen bg-[var(--theme-bg)] text-[var(--theme-text)] transition-colors duration-300 ${activeEditMode ? 'pt-14 sm:pt-12' : ''} ${previewFrameClass}`}
      style={{ overflowX: 'clip' }}
    >
      {previewDraft && (
        <div className="fixed top-4 right-4 z-50 flex flex-wrap items-center gap-2 rounded-full border border-[#BBCCD7]/40 bg-[#0C0C0C]/95 backdrop-blur-md px-4 py-2 text-xs text-[#D7E2EA] shadow-lg">
          <span className="uppercase tracking-wider text-[#BBCCD7]">
            Unpublished Draft Preview
          </span>
          <button
            type="button"
            onClick={() => setPreviewDraft(null)}
            className="px-3 py-1 rounded-full bg-[#D7E2EA] text-[#0C0C0C] font-semibold uppercase tracking-wider cursor-pointer"
          >
            Back to Studio
          </button>
          <button
            type="button"
            onClick={() => navigateTo('/')}
            className="px-3 py-1 rounded-full border border-[#D7E2EA]/25 uppercase tracking-wider hover:bg-[#D7E2EA]/10 cursor-pointer"
          >
            Exit Preview
          </button>
        </div>
      )}

      <HeroSection
        profile={activePortfolio.profile}
        projectsCount={activePortfolio.projects.length}
        activePortraitAssets={activePortfolio.activePortraitAssets}
        onOpenContact={() => setContactOpen(true)}
        layouts={activePortfolio.layouts}
        activeBreakpoint={activeBreakpoint}
        editMode={activeEditingSlots}
        selectedTarget={selectedTarget}
        onSelectTarget={target => setSelectedTarget(target)}
        onCommitLayout={handleCommitLayout}
        onLivePreviewBox={handleLivePreviewBox}
      />
      <MarqueeSection />
      <AboutSection
        profile={activePortfolio.profile}
        skills={activePortfolio.skills}
        education={activePortfolio.education}
        onOpenContact={() => setContactOpen(true)}
        onPreviewResume={handleOpenResumePreview}
        layouts={activePortfolio.layouts}
        activeBreakpoint={activeBreakpoint}
        editMode={activeEditingSlots}
        selectedTarget={selectedTarget}
        onSelectTarget={target => setSelectedTarget(target)}
        onCommitLayout={handleCommitLayout}
        onLivePreviewBox={handleLivePreviewBox}
      />
      <ServicesSection
        services={activePortfolio.services}
        heading={activePortfolio.profile.servicesHeading}
        layouts={activePortfolio.layouts}
        activeBreakpoint={activeBreakpoint}
        editMode={activeEditingSlots}
        selectedTarget={selectedTarget}
        onSelectTarget={target => setSelectedTarget(target)}
        onCommitLayout={handleCommitLayout}
        onLivePreviewBox={handleLivePreviewBox}
      />
      <ProjectsSection
        projects={activePortfolio.projects}
        heading={activePortfolio.profile.projectsHeading}
        onPreviewProject={project => setPreviewProject(project)}
        layouts={activePortfolio.layouts}
        activeBreakpoint={activeBreakpoint}
        editMode={activeEditingSlots}
        selectedTarget={selectedTarget}
        onSelectTarget={target => setSelectedTarget(target)}
        onCommitLayout={handleCommitLayout}
        onLivePreviewBox={handleLivePreviewBox}
      />

      {/* Dedicated normal-flow row AFTER the complete Projects section with subtle divider above Owner Edit */}
      <div className="bg-[var(--theme-bg)] px-6 md:px-10 pt-8 pb-6 flex flex-col items-center gap-4">
        <div
          aria-hidden="true"
          className="w-20 h-px bg-[var(--theme-border)]"
        />
        <button
          type="button"
          disabled={authLoading}
          onClick={handleRequestOwnerEdit}
          className="text-xs uppercase tracking-widest text-[var(--theme-subtle)] hover:text-[var(--theme-heading)] transition-colors cursor-pointer disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-[var(--theme-heading)] focus-visible:outline-offset-4"
        >
          {activeEditMode ? 'Editing Active' : 'Owner Edit'}
        </button>
      </div>

      {/* Footer signature below the divider + edit entry row */}
      <footer className="bg-[var(--theme-bg)] border-t border-[var(--theme-border)] px-6 md:px-10 py-6 flex items-center justify-center text-xs text-[var(--theme-subtle)]">
        <EditableSlot
          active={activeEditingSlots}
          selected={selectedTarget?.kind === 'footer'}
          elementId="footer"
          layoutBox={footerBox}
          label="Footer Text"
          onSelect={() => setSelectedTarget({ kind: 'footer' })}
          onCommitLayout={handleCommitLayout}
          onLivePreviewBox={handleLivePreviewBox}
        >
          <span
            className="uppercase tracking-widest inline-block"
            style={computeTypographyStyle(footerBox)}
          >
            {activePortfolio.profile.footerText?.trim() ||
              `${activePortfolio.profile.displayName || 'Vinoth'} · Portfolio`}
          </span>
        </EditableSlot>
      </footer>

      {/* Persistent Color Palette Switcher (localStorage) */}
      <ThemeSwitcher
        theme={theme}
        onChangeTheme={setTheme}
        offsetBottomClass={activeEditMode ? 'bottom-16 left-5' : 'bottom-5 left-5'}
      />

      {/* On-Page Click-to-Edit & Visual Drag/Resize Owner Overlay (Verified Owner Only) */}
      {activeEditMode && editRawDraft && ownerUser && (
        <OwnerEditOverlay
          draft={editRawDraft}
          target={selectedTarget}
          previewMode={previewInEdit}
          activeBreakpoint={activeBreakpoint}
          breakpointMode={breakpointMode}
          livePreviewBox={livePreviewBox}
          hasUnsavedChanges={hasUnsavedEditChanges}
          canUndo={undoStack.length > 0}
          lastSavedAt={
            cloudSource === 'firestore' ? publishedRecord.savedAt : ''
          }
          publishedRevision={publishedRevision}
          ownerEmail={ownerUser.email || ''}
          publishing={publishing}
          savingDraft={savingDraft}
          publishConflict={publishConflict}
          status={editStatus}
          onDismissStatus={() => setEditStatus(null)}
          onSelectTarget={setSelectedTarget}
          onChangeBreakpointMode={setBreakpointMode}
          onTogglePreview={() => setPreviewInEdit(prev => !prev)}
          onApplyDraft={handleApplyEditDraft}
          onUpdateLayoutBox={handleCommitLayout}
          onResetElementLayout={handleResetElementLayout}
          onResetSectionLayout={handleResetSectionLayout}
          onUndo={handleUndoEdit}
          onDiscardUnsaved={handleDiscardUnsaved}
          onSaveDraft={handleSaveCloudDraft}
          onPublish={handlePublishLive}
          onReloadLatest={handleDiscardUnsaved}
          onRestoreDefaults={handleRestoreEditDefaults}
          onExit={clearEditSession}
          onSignOut={handleSignOut}
          onOpenFullStudio={handleOpenFullStudio}
          onStatus={(text, isError = false) =>
            setEditStatus({ text, isError })
          }
          onCommitResume={handleCommitResumeFromOverlay}
          onPreviewResume={handleOpenResumePreview}
        />
      )}

      {/* Firebase Owner Authentication Modal */}
      <OwnerAuthModal
        isOpen={authModalOpen}
        onClose={() => {
          pendingEditActionRef.current = null;
          setAuthModalOpen(false);
        }}
        onAuthenticated={handleOwnerAuthenticated}
      />

      <ContactModal
        isOpen={contactOpen}
        profile={activePortfolio.profile}
        onClose={() => setContactOpen(false)}
        onPreviewResume={handleOpenResumePreview}
      />

      <ProjectPreviewModal
        project={previewProject}
        onClose={() => setPreviewProject(null)}
      />

      <ResumePreviewModal
        isOpen={Boolean(resumePreview)}
        resumeUrl={resumePreview?.url ?? ''}
        fileName={resumePreview?.fileName}
        sizeBytes={resumePreview?.sizeBytes}
        onClose={() => setResumePreview(null)}
      />
    </main>
  );
}
