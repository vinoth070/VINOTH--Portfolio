import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  X,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import {
  downloadResumePdf,
  resolveResumeToBlobUrl,
  type ResolvedResumeBlob,
} from '../lib/resumeService';
import { formatFileSize } from '../lib/validators';

interface ResumePreviewModalProps {
  isOpen: boolean;
  resumeUrl: string;
  fileName?: string;
  sizeBytes?: number | null;
  onClose: () => void;
}

export const ResumePreviewModal: React.FC<ResumePreviewModalProps> = ({
  isOpen,
  resumeUrl,
  fileName = 'resume.pdf',
  sizeBytes = null,
  onClose,
}) => {
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resolved, setResolved] = useState<ResolvedResumeBlob | null>(null);
  const resolvedRef = useRef<ResolvedResumeBlob | null>(null);

  const cleanupResolved = useCallback(() => {
    if (resolvedRef.current) {
      resolvedRef.current.revoke();
      resolvedRef.current = null;
    }
    setResolved(null);
  }, []);

  const loadResume = useCallback(async () => {
    if (!resumeUrl.trim()) {
      setError('No resume PDF is currently uploaded.');
      return;
    }
    cleanupResolved();
    setLoading(true);
    setError(null);
    try {
      const next = await resolveResumeToBlobUrl(resumeUrl, fileName);
      resolvedRef.current = next;
      setResolved(next);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not load the resume PDF. Please try downloading instead.'
      );
    } finally {
      setLoading(false);
    }
  }, [cleanupResolved, fileName, resumeUrl]);

  useEffect(() => {
    if (!isOpen) {
      cleanupResolved();
      setError(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);
    resolveResumeToBlobUrl(resumeUrl, fileName)
      .then(next => {
        if (cancelled) {
          next.revoke();
          return;
        }
        cleanupResolved();
        resolvedRef.current = next;
        setResolved(next);
      })
      .catch(err => {
        if (cancelled) return;
        setError(
          err instanceof Error
            ? err.message
            : 'Could not load the resume PDF.'
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      cleanupResolved();
    };
  }, [cleanupResolved, fileName, isOpen, resumeUrl]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const displayName = resolved?.fileName || fileName || 'resume.pdf';
  const displaySize = resolved?.sizeBytes ?? sizeBytes;

  const handleDownload = async () => {
    setDownloading(true);
    setError(null);
    try {
      await downloadResumePdf(resumeUrl, displayName);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not download resume PDF.'
      );
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="resume-preview-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl rounded-[28px] border border-[#D7E2EA]/25 bg-[#0C0C0C] text-[#D7E2EA] p-4 sm:p-6 flex flex-col gap-4 max-h-[92vh] shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#D7E2EA]/15">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl border border-[#D7E2EA]/20 bg-[#141414] flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5 text-[#BBCCD7]" />
            </div>
            <div className="min-w-0">
              <h3
                id="resume-preview-title"
                className="text-sm sm:text-base font-bold text-[#D7E2EA] truncate"
              >
                {displayName}
              </h3>
              <p className="text-xs text-[#D7E2EA]/60">
                PDF Resume
                {typeof displaySize === 'number' && displaySize > 0
                  ? ` · ${formatFileSize(displaySize)}`
                  : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {resolved?.blobUrl && (
              <a
                href={resolved.blobUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#D7E2EA]/25 text-xs uppercase tracking-wider text-[#D7E2EA] hover:bg-[#D7E2EA]/10 transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open in Tab</span>
              </a>
            )}

            <button
              type="button"
              disabled={downloading || loading}
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-medium uppercase tracking-widest text-white cursor-pointer disabled:opacity-50"
              style={{
                background:
                  'linear-gradient(123deg, #18011F 7%, #B600A8 37%, #7621B0 72%, #BE4C00 100%)',
                outline: '1.5px solid white',
                outlineOffset: '-2px',
              }}
            >
              {downloading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>{downloading ? 'Downloading...' : 'Download PDF'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close resume preview"
              className="p-2 rounded-full border border-[#D7E2EA]/20 hover:border-[#D7E2EA]/60 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Viewer Body */}
        <div className="relative w-full h-[65vh] sm:h-[72vh] rounded-2xl border border-[#D7E2EA]/15 bg-[#141414] overflow-hidden flex items-center justify-center">
          {loading && (
            <div className="flex flex-col items-center gap-3 text-xs uppercase tracking-widest text-[#D7E2EA]/70 p-6 text-center">
              <Loader2 className="w-6 h-6 animate-spin text-[#BBCCD7]" />
              <span>Loading resume PDF...</span>
            </div>
          )}

          {!loading && error && (
            <div className="flex flex-col items-center gap-4 max-w-md text-center p-6">
              <AlertCircle className="w-8 h-8 text-red-300" />
              <p className="text-sm text-red-200 leading-relaxed">{error}</p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={loadResume}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#D7E2EA]/30 text-xs uppercase tracking-wider hover:bg-[#D7E2EA]/10 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Retry</span>
                </button>
                <button
                  type="button"
                  disabled={downloading}
                  onClick={handleDownload}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#D7E2EA] text-[#0C0C0C] text-xs font-semibold uppercase tracking-wider cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download PDF</span>
                </button>
              </div>
            </div>
          )}

          {!loading && !error && resolved?.blobUrl && (
            <iframe
              src={resolved.blobUrl}
              title={`Resume preview: ${displayName}`}
              className="w-full h-full bg-white"
            />
          )}
        </div>

        <p className="text-[11px] text-[#D7E2EA]/50 text-center">
          On mobile browsers where inline PDF preview is limited, use{' '}
          <strong className="text-[#D7E2EA]/80">Open in Tab</strong> or{' '}
          <strong className="text-[#D7E2EA]/80">Download PDF</strong> above.
        </p>
      </div>
    </div>
  );
};
