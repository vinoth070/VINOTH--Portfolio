import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  Upload,
  Eye,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  PORTRAIT_REQUIRED_KEYS,
  VINOTH_REFERENCE_PHOTO_URL,
} from '../../data/defaultPortfolio';
import { uploadPortfolioImage } from '../../lib/storageService';
import {
  checkPortraitCompleteness,
  validateImageFile,
} from '../../lib/validators';
import { ResolvedAssetImg } from './ResolvedAssetImg';

export interface PortraitMetaDraft {
  label: string;
  referenceImageUrl: string;
  assets: Record<string, string>;
}

interface PortraitManagerTabProps {
  customPortraitEnabled: boolean;
  portraitMeta: PortraitMetaDraft;
  onUpdatePortrait: (
    nextEnabled: boolean,
    nextMeta: PortraitMetaDraft
  ) => void;
  onStatus: (msg: string, isError?: boolean) => void;
}

const GROUPS: Array<
  'Base & Blink' | 'Gaze (16 Directions)' | 'Hair Colors' | 'Expressions & Acts'
> = ['Base & Blink', 'Gaze (16 Directions)', 'Hair Colors', 'Expressions & Acts'];

export const PortraitManagerTab: React.FC<PortraitManagerTabProps> = ({
  customPortraitEnabled,
  portraitMeta,
  onUpdatePortrait,
  onStatus,
}) => {
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [batchProgress, setBatchProgress] = useState<string | null>(null);
  const [previewItem, setPreviewItem] = useState<{
    label: string;
    ref: string;
  } | null>(null);
  const [confirmRevert, setConfirmRevert] = useState(false);

  const completeness = useMemo(
    () => checkPortraitCompleteness(portraitMeta.assets),
    [portraitMeta.assets]
  );
  const filledCount =
    PORTRAIT_REQUIRED_KEYS.length - completeness.missingKeys.length;

  const handleUploadReference = async (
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
    setUploadingKey('__reference__');
    try {
      const uploaded = await uploadPortfolioImage(
        'portrait',
        file,
        'reference'
      );
      onUpdatePortrait(customPortraitEnabled, {
        ...portraitMeta,
        referenceImageUrl: uploaded.downloadUrl,
      });
      onStatus(
        'Uploaded reference photo to Firebase Storage. Click "Publish Live" to update visitors.'
      );
    } catch (uploadErr) {
      onStatus(
        uploadErr instanceof Error ? uploadErr.message : 'Cloud upload failed.',
        true
      );
    } finally {
      setUploadingKey(null);
    }
  };

  const handleUploadState = async (
    key: string,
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
    setUploadingKey(key);
    try {
      const uploaded = await uploadPortfolioImage('portrait', file, key);
      const nextAssets = { ...portraitMeta.assets, [key]: uploaded.downloadUrl };
      onUpdatePortrait(customPortraitEnabled, {
        ...portraitMeta,
        assets: nextAssets,
      });
      onStatus(`Uploaded portrait state "${key}" to Firebase Storage.`);
    } catch (uploadErr) {
      onStatus(
        uploadErr instanceof Error ? uploadErr.message : 'Cloud upload failed.',
        true
      );
    } finally {
      setUploadingKey(null);
    }
  };

  const handleBatchUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;

    const validKeys = new Set(PORTRAIT_REQUIRED_KEYS.map(k => k.key));
    const matched: Array<{ key: string; file: File }> = [];
    const unmatched: string[] = [];

    for (const file of files) {
      const err = validateImageFile(file, false);
      if (err) {
        onStatus(`${file.name}: ${err}`, true);
        return;
      }
      const base = file.name
        .replace(/\.[^.]+$/, '')
        .toLowerCase()
        .replace(/^vinoth_/, '')
        .trim();
      if (validKeys.has(base)) {
        matched.push({ key: base, file });
      } else {
        unmatched.push(file.name);
      }
    }

    if (matched.length === 0) {
      onStatus(
        'No filenames matched any of the 58 required keys (e.g. rest.jpg, closed.jpg, winkl.png).',
        true
      );
      return;
    }

    const nextAssets: Record<string, string> = { ...portraitMeta.assets };
    try {
      for (let i = 0; i < matched.length; i++) {
        const { key, file } = matched[i];
        setBatchProgress(`Uploading ${i + 1} / ${matched.length} (${key})...`);
        const uploaded = await uploadPortfolioImage('portrait', file, key);
        nextAssets[key] = uploaded.downloadUrl;
      }
      onUpdatePortrait(customPortraitEnabled, {
        ...portraitMeta,
        assets: nextAssets,
      });
      onStatus(
        `Uploaded ${matched.length} state image(s) to Firebase Storage.${
          unmatched.length > 0
            ? ` Ignored ${unmatched.length} unmatched filename(s).`
            : ''
        } Click "Publish Live" to update visitors.`
      );
    } catch (uploadErr) {
      onStatus(
        uploadErr instanceof Error ? uploadErr.message : 'Batch upload failed.',
        true
      );
    } finally {
      setBatchProgress(null);
    }
  };

  const handleToggleCustomSet = () => {
    if (!customPortraitEnabled && !completeness.isComplete) {
      onStatus(
        `Cannot activate a partial portrait set (${filledCount}/58 filled). Upload all 58 states first so the living portrait stays coherent.`,
        true
      );
      return;
    }
    const nextEnabled = !customPortraitEnabled;
    onUpdatePortrait(nextEnabled, portraitMeta);
    onStatus(
      nextEnabled
        ? 'Custom 59-asset portrait enabled in local draft. Save Draft & Preview to inspect.'
        : 'Switched back to built-in Vinoth Living Portrait in local draft.'
    );
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Status Banner */}
      <div className="rounded-2xl border border-[#D7E2EA]/20 bg-[#141414] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2 text-xs uppercase tracking-widest text-[#BBCCD7]">
            <Sparkles className="w-4 h-4" />
            <span>59-Asset Living Portrait Manager (Firebase Storage)</span>
          </div>
          <p className="text-sm text-[#D7E2EA]/85">
            Active mode:{' '}
            <strong className="text-white">
              {customPortraitEnabled && completeness.isComplete
                ? `Custom Set Active (${portraitMeta.label})`
                : 'Built-In Vinoth Default Set (Neutral + Half + Closed + Smile + Gaze + Hair)'}
            </strong>
          </p>
          <p className="text-xs text-[#D7E2EA]/55 leading-relaxed max-w-2xl">
            For safety, partial or mismatched custom sets are never activated.
            All 58 expression/gaze state keys must be uploaded before toggling
            the custom portrait set on.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <label className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-[#D7E2EA]/35 text-xs uppercase tracking-widest text-[#D7E2EA] hover:bg-[#D7E2EA]/10 transition-colors cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            <span>Batch Upload</span>
            <input
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              onChange={handleBatchUpload}
              className="sr-only"
            />
          </label>

          {customPortraitEnabled && (
            <button
              type="button"
              onClick={() => setConfirmRevert(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-amber-400/40 text-xs uppercase tracking-wider text-amber-200 hover:bg-amber-950/30 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Use Built-In Set</span>
            </button>
          )}
        </div>
      </div>

      {batchProgress && (
        <div className="rounded-xl border border-[#BBCCD7]/30 bg-[#141414] px-4 py-3 text-xs text-[#BBCCD7]">
          {batchProgress}
        </div>
      )}

      {/* Builder Controls & Completeness Gate */}
      <div className="rounded-2xl border border-[#D7E2EA]/20 bg-[#121212] p-5 flex flex-col gap-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-end">
          <label className="flex flex-col gap-1.5 text-xs uppercase tracking-wider text-[#D7E2EA]/70">
            <span>Custom Set Label</span>
            <input
              type="text"
              value={portraitMeta.label}
              onChange={e =>
                onUpdatePortrait(customPortraitEnabled, {
                  ...portraitMeta,
                  label: e.target.value,
                })
              }
              maxLength={80}
              className="rounded-xl border border-[#D7E2EA]/20 bg-[#0C0C0C] px-4 py-2.5 text-sm text-[#D7E2EA] focus:outline-none focus:border-[#D7E2EA]"
            />
          </label>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs">
              {completeness.isComplete ? (
                <span className="inline-flex items-center gap-1.5 text-emerald-300">
                  <CheckCircle2 className="w-4 h-4" />
                  58 / 58 states filled (+ Reference = 59)
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-amber-300">
                  <AlertTriangle className="w-4 h-4" />
                  {filledCount} / 58 states filled (
                  {completeness.missingKeys.length} missing)
                </span>
              )}
            </div>

            <button
              type="button"
              disabled={!customPortraitEnabled && !completeness.isComplete}
              onClick={handleToggleCustomSet}
              className="px-5 py-2.5 rounded-full text-xs font-medium uppercase tracking-widest text-white cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              style={{
                background: customPortraitEnabled
                  ? '#1f2937'
                  : 'linear-gradient(123deg, #18011F 7%, #B600A8 37%, #7621B0 72%, #BE4C00 100%)',
                outline: '1.5px solid white',
                outlineOffset: '-2px',
              }}
            >
              {customPortraitEnabled
                ? 'Disable Custom Set'
                : 'Activate 59-State Set'}
            </button>
          </div>
        </div>

        {/* Asset #1: Reference Portrait Photo */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-[#D7E2EA]/15 bg-[#0C0C0C] p-4">
          <div className="flex items-center gap-4">
            <ResolvedAssetImg
              srcRef={
                portraitMeta.referenceImageUrl || VINOTH_REFERENCE_PHOTO_URL
              }
              alt="Reference identity portrait"
              className="w-16 h-20 rounded-lg object-cover border border-[#D7E2EA]/20 bg-white"
            />
            <div>
              <p className="text-xs uppercase tracking-widest text-[#BBCCD7]">
                Asset 01 / 59 · Reference Photo
              </p>
              <p className="text-sm font-medium text-[#D7E2EA]">
                Primary Identity Reference Image
              </p>
              <p className="text-xs text-[#D7E2EA]/55">
                3:4 studio portrait, clean background, centered framing.
              </p>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-[#D7E2EA]/30 text-xs uppercase tracking-wider hover:bg-[#D7E2EA]/10 cursor-pointer shrink-0">
            <Upload className="w-3.5 h-3.5" />
            <span>
              {uploadingKey === '__reference__'
                ? 'Saving...'
                : 'Upload Reference'}
            </span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleUploadReference}
              className="sr-only"
            />
          </label>
        </div>
      </div>

      {/* All 58 Portrait States Grouped */}
      {GROUPS.map(groupName => {
        const items = PORTRAIT_REQUIRED_KEYS.filter(k => k.group === groupName);
        return (
          <div key={groupName} className="flex flex-col gap-3">
            <h4 className="text-xs uppercase tracking-widest text-[#BBCCD7] px-1">
              {groupName} (
              {items.filter(i => Boolean(portraitMeta.assets[i.key])).length} /{' '}
              {items.length})
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {items.map(item => {
                const ref = portraitMeta.assets[item.key];
                const isUploading = uploadingKey === item.key;
                return (
                  <div
                    key={item.key}
                    className="rounded-xl border border-[#D7E2EA]/15 bg-[#121212] p-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-14 rounded-lg border border-[#D7E2EA]/20 bg-[#0C0C0C] overflow-hidden shrink-0 flex items-center justify-center">
                        {ref ? (
                          <ResolvedAssetImg
                            srcRef={ref}
                            alt={item.label}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="text-[10px] text-[#D7E2EA]/30">
                            Empty
                          </span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-[#D7E2EA] truncate">
                          {item.label}
                        </p>
                        <p className="text-[11px] font-mono text-[#D7E2EA]/50">
                          {item.key}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {ref && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewItem({ label: item.label, ref })
                            }
                            aria-label={`Preview ${item.label}`}
                            className="p-1.5 rounded-full border border-[#D7E2EA]/20 hover:border-[#D7E2EA]/60 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const next = { ...portraitMeta.assets };
                              delete next[item.key];
                              onUpdatePortrait(false, {
                                ...portraitMeta,
                                assets: next,
                              });
                              onStatus(
                                `Removed "${item.key}". Custom portrait deactivated until all 58 states are present.`
                              );
                            }}
                            aria-label={`Remove ${item.label}`}
                            className="p-1.5 rounded-full border border-red-400/25 text-red-300 hover:bg-red-950/30 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </>
                      )}
                      <label className="px-3 py-1.5 rounded-full border border-[#D7E2EA]/30 text-[11px] uppercase tracking-wider hover:bg-[#D7E2EA]/10 cursor-pointer">
                        {isUploading ? '...' : ref ? 'Replace' : 'Upload'}
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={e => handleUploadState(item.key, e)}
                          className="sr-only"
                        />
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}

      {/* Image Preview Modal */}
      {previewItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setPreviewItem(null)}
        >
          <div
            className="rounded-3xl border border-[#D7E2EA]/25 bg-[#0C0C0C] p-5 max-w-sm w-full"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <p className="text-sm font-medium text-[#D7E2EA]">
                {previewItem.label}
              </p>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                aria-label="Close preview"
                className="p-1.5 rounded-full border border-[#D7E2EA]/20 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ResolvedAssetImg
              srcRef={previewItem.ref}
              alt={previewItem.label}
              className="w-full aspect-[3/4] object-cover rounded-2xl bg-white"
            />
          </div>
        </div>
      )}

      {/* Revert Confirmation Modal */}
      {confirmRevert && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setConfirmRevert(false)}
        >
          <div
            className="rounded-3xl border border-[#D7E2EA]/25 bg-[#0C0C0C] p-6 max-w-md w-full flex flex-col gap-4"
            onClick={e => e.stopPropagation()}
          >
            <h4 className="text-lg font-bold uppercase tracking-tight text-[#D7E2EA]">
              Revert to Built-In Portrait?
            </h4>
            <p className="text-sm text-[#D7E2EA]/75 leading-relaxed">
              Your custom uploads stay in your draft for later, while the site
              switches back to the built-in Vinoth Living Portrait.
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmRevert(false)}
                className="px-5 py-2 rounded-full border border-[#D7E2EA]/25 text-xs uppercase tracking-widest cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onUpdatePortrait(false, portraitMeta);
                  setConfirmRevert(false);
                  onStatus('Reverted to Built-In Vinoth Portrait in draft.');
                }}
                className="px-5 py-2 rounded-full bg-[#D7E2EA] text-[#0C0C0C] text-xs font-semibold uppercase tracking-widest cursor-pointer"
              >
                Confirm Revert
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
