import React, { useRef, useState } from 'react';
import {
  FileText,
  Upload,
  Eye,
  Download,
  Trash2,
  RefreshCw,
  X,
  CheckCircle2,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import {
  deleteCloudResume,
  downloadResumePdf,
  uploadResumePdf,
  type ResumeUploadStage,
} from '../lib/resumeService';
import {
  formatFileSize,
  isSafeAssetOrHttpUrl,
  validatePdfFile,
} from '../lib/validators';

export interface CommittedResumeMeta {
  resumeUrl: string;
  resumeFileName: string;
  resumeSizeBytes: number | null;
  resumePublicId?: string | null;
  resumeUploadedAt: string | null;
}

export interface PreviousResumeCleanup {
  url: string;
  publicId?: string | null;
}

interface ResumeUploadCardProps {
  resumeUrl: string;
  resumeFileName: string;
  resumeSizeBytes?: number | null;
  resumePublicId?: string | null;
  resumeUploadedAt: string | null;
  compact?: boolean;
  disabled?: boolean;
  onCommitResume: (
    next: CommittedResumeMeta,
    previousToCleanup?: PreviousResumeCleanup
  ) => Promise<void>;
  onPreviewResume: (
    url: string,
    fileName: string,
    sizeBytes?: number | null
  ) => void;
  onStatus?: (text: string, isError?: boolean) => void;
}

const STAGE_LABELS: Record<ResumeUploadStage, string> = {
  idle: 'Select PDF',
  selected: 'Ready to upload',
  preparing: 'Preparing upload...',
  uploading: 'Uploading PDF...',
  saving: 'Saving to portfolio...',
  success: 'Upload successful',
  error: 'Upload failed',
};

export const ResumeUploadCard: React.FC<ResumeUploadCardProps> = ({
  resumeUrl,
  resumeFileName,
  resumeSizeBytes = null,
  resumePublicId = null,
  resumeUploadedAt,
  compact = false,
  disabled = false,
  onCommitResume,
  onPreviewResume,
  onStatus,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [stage, setStage] = useState<ResumeUploadStage>('idle');
  const [progress, setProgress] = useState<number>(0);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackSuccess, setFeedbackSuccess] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const isBusy =
    stage === 'preparing' ||
    stage === 'uploading' ||
    stage === 'saving' ||
    deleting;
  const hasActiveResume = isSafeAssetOrHttpUrl(resumeUrl);

  const handleSelectFile = (file: File | null | undefined) => {
    if (!file || isBusy) return;
    setFeedbackError(null);
    setFeedbackSuccess(null);
    setConfirmDelete(false);

    const validationError = validatePdfFile(file);
    if (validationError) {
      setSelectedFile(null);
      setStage('error');
      setFeedbackError(validationError);
      onStatus?.(validationError, true);
      return;
    }

    setSelectedFile(file);
    setStage('selected');
    setProgress(0);
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset input value so re-selecting the same file still fires onChange
    e.target.value = '';
    handleSelectFile(file);
  };

  const openFilePicker = () => {
    if (isBusy || disabled) return;
    fileInputRef.current?.click();
  };

  const handleCancelSelection = () => {
    if (stage === 'preparing' || stage === 'uploading') {
      abortRef.current?.abort();
      return;
    }
    setSelectedFile(null);
    setStage('idle');
    setProgress(0);
    setFeedbackError(null);
  };

  const handleStartUpload = async () => {
    if (!selectedFile || isBusy || disabled) return;

    const controller = new AbortController();
    abortRef.current = controller;
    setFeedbackError(null);
    setFeedbackSuccess(null);
    setStage('preparing');
    setProgress(0);

    const previousUrl = resumeUrl;
    const previousPublicId = resumePublicId ?? null;
    let newlyUploadedUrl: string | null = null;
    let newlyUploadedPublicId: string | null = null;

    try {
      const uploaded = await uploadResumePdf({
        file: selectedFile,
        previousResumeUrl: previousUrl,
        onStage: nextStage => setStage(nextStage),
        onProgress: pct => setProgress(pct),
        signal: controller.signal,
      });

      newlyUploadedUrl = uploaded.resumeUrl;
      newlyUploadedPublicId = uploaded.publicId;
      setStage('saving');
      setProgress(100);

      // Persist metadata immediately to Firestore so it survives refresh & is live globally.
      // Only mark success AFTER Firestore commit succeeds.
      await onCommitResume(
        {
          resumeUrl: uploaded.resumeUrl,
          resumeFileName: uploaded.fileName,
          resumeSizeBytes: uploaded.sizeBytes,
          resumePublicId: uploaded.publicId,
          resumeUploadedAt: uploaded.uploadedAt,
        },
        previousUrl && previousUrl !== uploaded.resumeUrl
          ? { url: previousUrl, publicId: previousPublicId }
          : undefined
      );

      setStage('success');
      setSelectedFile(null);
      const msg = `Uploaded "${uploaded.fileName}" (${formatFileSize(
        uploaded.sizeBytes
      )}) to Cloudinary and saved live to your portfolio.`;
      setFeedbackSuccess(msg);
      onStatus?.(msg, false);
    } catch (err) {
      // If Cloudinary upload succeeded but Firestore metadata commit failed, clean up the orphan asset
      // so the previous working resume remains completely intact.
      if (newlyUploadedUrl) {
        await deleteCloudResume(newlyUploadedUrl, newlyUploadedPublicId).catch(
          () => {}
        );
      }

      const message =
        err instanceof Error ? err.message : 'Resume PDF upload failed.';
      if (message === 'Upload cancelled.') {
        setStage('selected');
        setProgress(0);
        setFeedbackError('Upload cancelled. You can retry or pick another PDF.');
        onStatus?.('Resume upload cancelled.', false);
      } else {
        setStage('error');
        setFeedbackError(message);
        onStatus?.(message, true);
      }
    } finally {
      abortRef.current = null;
    }
  };

  const handleDownloadActive = async () => {
    if (!hasActiveResume || downloading) return;
    setDownloading(true);
    setFeedbackError(null);
    try {
      await downloadResumePdf(resumeUrl, resumeFileName || 'resume.pdf');
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to download resume PDF.';
      setFeedbackError(msg);
      onStatus?.(msg, true);
    } finally {
      setDownloading(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!hasActiveResume || isBusy || disabled) return;
    setDeleting(true);
    setFeedbackError(null);
    setFeedbackSuccess(null);
    const oldUrl = resumeUrl;
    const oldPublicId = resumePublicId ?? null;
    try {
      await onCommitResume(
        {
          resumeUrl: '',
          resumeFileName: '',
          resumeSizeBytes: null,
          resumePublicId: null,
          resumeUploadedAt: null,
        },
        { url: oldUrl, publicId: oldPublicId }
      );
      setConfirmDelete(false);
      setStage('idle');
      setSelectedFile(null);
      const msg = 'Resume PDF removed from your live portfolio.';
      setFeedbackSuccess(msg);
      onStatus?.(msg, false);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Could not delete resume PDF.';
      setFeedbackError(msg);
      onStatus?.(msg, true);
    } finally {
      setDeleting(false);
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isBusy && !disabled) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (isBusy || disabled) return;
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) {
      handleSelectFile(dropped);
    }
  };

  return (
    <div
      className={`rounded-2xl border border-[#D7E2EA]/15 bg-[#0C0C0C] flex flex-col gap-3 ${
        compact ? 'p-3.5' : 'p-5'
      }`}
    >
      {/* Hidden native PDF file input (works cleanly on iOS, Android, macOS, Windows) */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,application/pdf"
        onChange={handleFileInputChange}
        disabled={isBusy || disabled}
        className="sr-only"
        aria-label="Select resume PDF file"
      />

      {/* Active Uploaded Resume Summary */}
      <div
        className={`rounded-xl border border-[#D7E2EA]/15 bg-[#141414] flex flex-col gap-3 ${
          compact ? 'p-3' : 'p-4'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg border border-[#D7E2EA]/20 bg-[#0C0C0C] flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4 text-[#BBCCD7]" />
            </div>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-medium text-[#D7E2EA] truncate">
                {hasActiveResume
                  ? resumeFileName || 'resume.pdf'
                  : 'No resume PDF uploaded yet'}
              </p>
              <p className="text-[11px] text-[#D7E2EA]/55">
                {hasActiveResume ? (
                  <>
                    {typeof resumeSizeBytes === 'number' && resumeSizeBytes > 0
                      ? `${formatFileSize(resumeSizeBytes)} · `
                      : ''}
                    {resumeUploadedAt
                      ? `Saved ${new Date(resumeUploadedAt).toLocaleString()}`
                      : 'Active on portfolio'}
                  </>
                ) : (
                  'Visitors see "Resume (Pending)" until you upload a PDF.'
                )}
              </p>
            </div>
          </div>

          {hasActiveResume && (
            <span className="px-2 py-0.5 rounded-full text-[10px] uppercase tracking-wider bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 shrink-0">
              Active
            </span>
          )}
        </div>

        {/* Active Resume Actions: Preview, Download, Replace, Delete */}
        {hasActiveResume && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isBusy}
              onClick={() =>
                onPreviewResume(
                  resumeUrl,
                  resumeFileName || 'resume.pdf',
                  resumeSizeBytes
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#BBCCD7]/40 text-[11px] uppercase tracking-wider text-[#BBCCD7] hover:bg-[#BBCCD7]/10 cursor-pointer disabled:opacity-45"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Preview</span>
            </button>

            <button
              type="button"
              disabled={isBusy || downloading}
              onClick={handleDownloadActive}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#D7E2EA]/25 text-[11px] uppercase tracking-wider text-[#D7E2EA] hover:bg-[#D7E2EA]/10 cursor-pointer disabled:opacity-45"
            >
              {downloading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>{downloading ? 'Downloading...' : 'Download'}</span>
            </button>

            <button
              type="button"
              disabled={isBusy || disabled}
              onClick={openFilePicker}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#D7E2EA]/25 text-[11px] uppercase tracking-wider text-[#D7E2EA] hover:bg-[#D7E2EA]/10 cursor-pointer disabled:opacity-45"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Replace</span>
            </button>

            {!confirmDelete ? (
              <button
                type="button"
                disabled={isBusy || disabled}
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-red-400/30 text-[11px] uppercase tracking-wider text-red-300 hover:bg-red-950/35 cursor-pointer disabled:opacity-45"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>
            ) : (
              <div className="inline-flex items-center gap-1.5 rounded-full border border-red-400/45 bg-red-950/40 px-2.5 py-1">
                <span className="text-[11px] text-red-200">Remove PDF?</span>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleConfirmDelete}
                  className="px-2 py-0.5 rounded-full bg-red-500 text-white text-[10px] font-semibold uppercase tracking-wider cursor-pointer disabled:opacity-50"
                >
                  {deleting ? 'Removing...' : 'Confirm'}
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setConfirmDelete(false)}
                  className="px-2 py-0.5 rounded-full border border-[#D7E2EA]/25 text-[10px] uppercase tracking-wider text-[#D7E2EA] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Dropzone & File Picker */}
      {!selectedFile && !isBusy && (
        <div
          role="button"
          tabIndex={disabled ? -1 : 0}
          onClick={openFilePicker}
          onKeyDown={e => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              openFilePicker();
            }
          }}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`rounded-xl border border-dashed transition-colors text-center flex flex-col items-center justify-center gap-2 cursor-pointer ${
            compact ? 'px-3 py-4' : 'px-5 py-6'
          } ${
            isDragging
              ? 'border-[#B600A8] bg-[#B600A8]/10'
              : 'border-[#D7E2EA]/25 bg-[#121212] hover:border-[#D7E2EA]/50'
          }`}
        >
          <Upload className="w-5 h-5 text-[#BBCCD7]" />
          <div className="flex flex-col gap-0.5">
            <span className="text-xs font-medium text-[#D7E2EA]">
              {hasActiveResume
                ? 'Drop a new PDF here or click to replace resume'
                : 'Drop your resume PDF here or click to select'}
            </span>
            <span className="text-[11px] text-[#D7E2EA]/55">
              PDF files only (.pdf) · Max 10 MB · Verified before saving
            </span>
          </div>
        </div>
      )}

      {/* Selected File Staging & Upload Progress Area */}
      {selectedFile && (
        <div className="rounded-xl border border-[#BBCCD7]/35 bg-[#141414] p-3.5 flex flex-col gap-3">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <FileText className="w-5 h-5 text-[#BBCCD7] shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#D7E2EA] truncate">
                  {selectedFile.name}
                </p>
                <p className="text-[11px] text-[#D7E2EA]/60 tabular-nums">
                  {formatFileSize(selectedFile.size)} · {STAGE_LABELS[stage]}
                  {stage === 'uploading' ? ` (${progress}%)` : ''}
                </p>
              </div>
            </div>

            {!isBusy && (
              <button
                type="button"
                onClick={handleCancelSelection}
                aria-label="Clear selected PDF"
                className="p-1 text-[#D7E2EA]/60 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Progress Bar */}
          {(stage === 'preparing' ||
            stage === 'uploading' ||
            stage === 'saving') && (
            <div className="flex flex-col gap-1.5">
              <div className="w-full h-2 rounded-full bg-[#0C0C0C] overflow-hidden border border-[#D7E2EA]/15">
                <div
                  className="h-full transition-all duration-200 rounded-full"
                  style={{
                    width: `${Math.max(4, progress)}%`,
                    background:
                      'linear-gradient(90deg, #B600A8 0%, #7621B0 60%, #BE4C00 100%)',
                  }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-[#D7E2EA]/65 tabular-nums">
                <span className="inline-flex items-center gap-1.5">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  <span>{STAGE_LABELS[stage]}</span>
                </span>
                <span>{progress}%</span>
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            {stage === 'selected' && (
              <>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={handleStartUpload}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-medium uppercase tracking-widest text-white cursor-pointer disabled:opacity-50"
                  style={{
                    background:
                      'linear-gradient(123deg, #18011F 7%, #B600A8 37%, #7621B0 72%, #BE4C00 100%)',
                    outline: '1.5px solid white',
                    outlineOffset: '-2px',
                  }}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>
                    {hasActiveResume ? 'Replace & Save PDF' : 'Upload & Save PDF'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={openFilePicker}
                  className="px-3 py-1.5 rounded-full border border-[#D7E2EA]/25 text-[11px] uppercase tracking-wider text-[#D7E2EA]/80 hover:bg-[#D7E2EA]/10 cursor-pointer"
                >
                  Choose Another
                </button>
                <button
                  type="button"
                  onClick={handleCancelSelection}
                  className="px-3 py-1.5 rounded-full border border-[#D7E2EA]/20 text-[11px] uppercase tracking-wider text-[#D7E2EA]/70 hover:bg-[#D7E2EA]/10 cursor-pointer"
                >
                  Cancel
                </button>
              </>
            )}

            {(stage === 'preparing' || stage === 'uploading') && (
              <button
                type="button"
                onClick={handleCancelSelection}
                className="px-3 py-1.5 rounded-full border border-red-400/35 text-[11px] uppercase tracking-wider text-red-200 hover:bg-red-950/35 cursor-pointer"
              >
                Cancel Upload
              </button>
            )}

            {stage === 'error' && (
              <>
                <button
                  type="button"
                  onClick={handleStartUpload}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#D7E2EA] text-[#0C0C0C] text-[11px] font-semibold uppercase tracking-wider cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Retry Upload</span>
                </button>
                <button
                  type="button"
                  onClick={openFilePicker}
                  className="px-3 py-1.5 rounded-full border border-[#D7E2EA]/25 text-[11px] uppercase tracking-wider text-[#D7E2EA] hover:bg-[#D7E2EA]/10 cursor-pointer"
                >
                  Choose Another
                </button>
                <button
                  type="button"
                  onClick={handleCancelSelection}
                  className="px-3 py-1.5 rounded-full border border-[#D7E2EA]/20 text-[11px] uppercase tracking-wider text-[#D7E2EA]/70 cursor-pointer"
                >
                  Cancel
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Inline Status Feedback */}
      {feedbackError && (
        <div className="rounded-xl border border-red-400/40 bg-red-950/30 px-3 py-2.5 text-xs text-red-200 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span className="flex-1 leading-relaxed">{feedbackError}</span>
          <button
            type="button"
            onClick={() => setFeedbackError(null)}
            aria-label="Dismiss error"
            className="opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {feedbackSuccess && (
        <div className="rounded-xl border border-emerald-400/35 bg-emerald-950/25 px-3 py-2.5 text-xs text-emerald-200 flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span className="flex-1 leading-relaxed">{feedbackSuccess}</span>
          <button
            type="button"
            onClick={() => setFeedbackSuccess(null)}
            aria-label="Dismiss success notice"
            className="opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
