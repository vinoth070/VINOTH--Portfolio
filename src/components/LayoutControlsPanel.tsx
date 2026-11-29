import React from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Layers,
  Minus,
  Move,
  Plus,
  RotateCcw,
} from 'lucide-react';
import {
  clampLayoutBox,
  getLayoutCapability,
  isLayoutBoxEmpty,
} from '../lib/layoutRegistry';
import type { ElementLayoutBox, LayoutBreakpoint } from '../types/portfolio';

interface LayoutControlsPanelProps {
  elementId: string;
  breakpoint: LayoutBreakpoint;
  box: ElementLayoutBox;
  onChange: (nextBox: ElementLayoutBox) => void;
  onResetElement: () => void;
  onResetSection: () => void;
}

export const LayoutControlsPanel: React.FC<LayoutControlsPanelProps> = ({
  elementId,
  breakpoint,
  box,
  onChange,
  onResetElement,
  onResetSection,
}) => {
  const cap = getLayoutCapability(elementId);
  const hasAnyOverride = !isLayoutBoxEmpty(box);

  const patch = (updates: Partial<ElementLayoutBox>) => {
    const next = clampLayoutBox(elementId, { ...box, ...updates });
    onChange(next);
  };

  const clearField = (key: keyof ElementLayoutBox) => {
    const copy = { ...box };
    delete copy[key];
    onChange(clampLayoutBox(elementId, copy));
  };

  const bpLabel =
    breakpoint === 'desktop'
      ? 'Desktop (1024+)'
      : breakpoint === 'tablet'
        ? 'Tablet (640–1023)'
        : 'Mobile (<640)';

  return (
    <div className="rounded-2xl border border-[#BBCCD7]/25 bg-[#141414] p-3.5 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#D7E2EA]/10">
        <div className="flex items-center gap-1.5 min-w-0">
          <Move className="w-3.5 h-3.5 text-[#B600A8] shrink-0" />
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#D7E2EA] truncate">
            Position &amp; Size
          </span>
        </div>
        <span className="px-2 py-0.5 rounded-full bg-[#0C0C0C] border border-[#D7E2EA]/15 text-[10px] uppercase tracking-wider text-[#BBCCD7] shrink-0">
          {bpLabel}
        </span>
      </div>

      {/* X & Y Offset */}
      {cap.canDrag && (
        <div className="grid grid-cols-2 gap-2.5">
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-[#D7E2EA]/65">
              <span>X Offset (px)</span>
              <span className="tabular-nums text-[#D7E2EA]">
                {box.x ?? 0}px
              </span>
            </div>
            <input
              type="range"
              min={cap.bounds.minX}
              max={cap.bounds.maxX}
              step={1}
              value={box.x ?? 0}
              onChange={e => patch({ x: Number(e.target.value) })}
              className="w-full accent-[#B600A8]"
            />
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => patch({ x: (box.x ?? 0) - 4 })}
                aria-label="Nudge left"
                className="p-1 rounded border border-[#D7E2EA]/20 hover:bg-[#D7E2EA]/10 cursor-pointer"
              >
                <Minus className="w-3 h-3" />
              </button>
              <input
                type="number"
                min={cap.bounds.minX}
                max={cap.bounds.maxX}
                value={box.x ?? 0}
                onChange={e =>
                  patch({ x: Number(e.target.value) || 0 })
                }
                className="w-full rounded border border-[#D7E2EA]/20 bg-[#0C0C0C] px-2 py-1 text-xs text-center tabular-nums text-[#D7E2EA]"
              />
              <button
                type="button"
                onClick={() => patch({ x: (box.x ?? 0) + 4 })}
                aria-label="Nudge right"
                className="p-1 rounded border border-[#D7E2EA]/20 hover:bg-[#D7E2EA]/10 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-[#D7E2EA]/65">
              <span>Y Offset (px)</span>
              <span className="tabular-nums text-[#D7E2EA]">
                {box.y ?? 0}px
              </span>
            </div>
            <input
              type="range"
              min={cap.bounds.minY}
              max={cap.bounds.maxY}
              step={1}
              value={box.y ?? 0}
              onChange={e => patch({ y: Number(e.target.value) })}
              className="w-full accent-[#B600A8]"
            />
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => patch({ y: (box.y ?? 0) - 4 })}
                aria-label="Nudge up"
                className="p-1 rounded border border-[#D7E2EA]/20 hover:bg-[#D7E2EA]/10 cursor-pointer"
              >
                <Minus className="w-3 h-3" />
              </button>
              <input
                type="number"
                min={cap.bounds.minY}
                max={cap.bounds.maxY}
                value={box.y ?? 0}
                onChange={e =>
                  patch({ y: Number(e.target.value) || 0 })
                }
                className="w-full rounded border border-[#D7E2EA]/20 bg-[#0C0C0C] px-2 py-1 text-xs text-center tabular-nums text-[#D7E2EA]"
              />
              <button
                type="button"
                onClick={() => patch({ y: (box.y ?? 0) + 4 })}
                aria-label="Nudge down"
                className="p-1 rounded border border-[#D7E2EA]/20 hover:bg-[#D7E2EA]/10 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Width % & Aspect-Locked Scale */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {cap.widthRange && (
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-[#D7E2EA]/65">
              <span>Width (%)</span>
              <span className="tabular-nums text-[#D7E2EA]">
                {box.widthPct ?? 100}%
              </span>
            </div>
            <input
              type="range"
              min={cap.widthRange.min}
              max={cap.widthRange.max}
              step={1}
              value={box.widthPct ?? 100}
              onChange={e => patch({ widthPct: Number(e.target.value) })}
              className="w-full accent-[#B600A8]"
            />
          </div>
        )}

        {cap.scaleRange && (
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-[#D7E2EA]/65">
              <span>
                Scale{cap.preserveAspect ? ' (Aspect Lock)' : ''}
              </span>
              <span className="tabular-nums text-[#D7E2EA]">
                {(box.scale ?? 1).toFixed(2)}×
              </span>
            </div>
            <input
              type="range"
              min={cap.scaleRange.min}
              max={cap.scaleRange.max}
              step={0.02}
              value={box.scale ?? 1}
              onChange={e => patch({ scale: Number(e.target.value) })}
              className="w-full accent-[#B600A8]"
            />
          </div>
        )}
      </div>

      {/* Text Sizing, Spacing & Alignment */}
      {(cap.fontSizeRange || cap.canTypography || cap.canAlign) && (
        <div className="pt-2 border-t border-[#D7E2EA]/10 flex flex-col gap-2.5">
          {cap.fontSizeRange && (
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-[#D7E2EA]/65">
                <span>Font Size (px)</span>
                <div className="flex items-center gap-2">
                  <span className="tabular-nums text-[#D7E2EA]">
                    {typeof box.fontSizePx === 'number'
                      ? `${box.fontSizePx}px`
                      : 'Auto'}
                  </span>
                  {typeof box.fontSizePx === 'number' && (
                    <button
                      type="button"
                      onClick={() => clearField('fontSizePx')}
                      className="text-[10px] text-[#BBCCD7] hover:underline cursor-pointer"
                    >
                      Auto
                    </button>
                  )}
                </div>
              </div>
              <input
                type="range"
                min={cap.fontSizeRange.min}
                max={cap.fontSizeRange.max}
                step={1}
                value={
                  box.fontSizePx ??
                  Math.round(
                    (cap.fontSizeRange.min + cap.fontSizeRange.max) * 0.32
                  )
                }
                onChange={e => patch({ fontSizePx: Number(e.target.value) })}
                className="w-full accent-[#B600A8]"
              />
            </div>
          )}

          {cap.canTypography && (
            <div className="grid grid-cols-2 gap-2.5">
              <label className="flex flex-col gap-1 text-[10px] uppercase tracking-wider text-[#D7E2EA]/65">
                <div className="flex justify-between">
                  <span>Line Height</span>
                  <span className="tabular-nums text-[#D7E2EA]">
                    {typeof box.lineHeight === 'number'
                      ? box.lineHeight.toFixed(2)
                      : 'Auto'}
                  </span>
                </div>
                <input
                  type="range"
                  min={0.85}
                  max={2.2}
                  step={0.05}
                  value={box.lineHeight ?? 1.2}
                  onChange={e => patch({ lineHeight: Number(e.target.value) })}
                  className="w-full accent-[#B600A8]"
                />
              </label>

              <label className="flex flex-col gap-1 text-[10px] uppercase tracking-wider text-[#D7E2EA]/65">
                <div className="flex justify-between">
                  <span>Letter Spacing</span>
                  <span className="tabular-nums text-[#D7E2EA]">
                    {typeof box.letterSpacingEm === 'number'
                      ? `${box.letterSpacingEm.toFixed(2)}em`
                      : 'Auto'}
                  </span>
                </div>
                <input
                  type="range"
                  min={-0.06}
                  max={0.3}
                  step={0.01}
                  value={box.letterSpacingEm ?? 0}
                  onChange={e =>
                    patch({ letterSpacingEm: Number(e.target.value) })
                  }
                  className="w-full accent-[#B600A8]"
                />
              </label>
            </div>
          )}

          {cap.canAlign && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] uppercase tracking-wider text-[#D7E2EA]/65">
                Text Align
              </span>
              <div className="inline-flex rounded-lg border border-[#D7E2EA]/20 bg-[#0C0C0C] p-0.5">
                {(
                  [
                    { val: 'left', icon: AlignLeft, label: 'Align left' },
                    { val: 'center', icon: AlignCenter, label: 'Align center' },
                    { val: 'right', icon: AlignRight, label: 'Align right' },
                  ] as const
                ).map(opt => {
                  const Icon = opt.icon;
                  const active = box.textAlign === opt.val;
                  return (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={() =>
                        active
                          ? clearField('textAlign')
                          : patch({ textAlign: opt.val })
                      }
                      aria-label={opt.label}
                      className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#B600A8] text-white'
                          : 'text-[#D7E2EA]/70 hover:text-white'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Layer Order (only for overlap-capable elements) */}
      {cap.canLayer && (
        <div className="pt-2 border-t border-[#D7E2EA]/10 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wider text-[#D7E2EA]/65">
            <Layers className="w-3 h-3" />
            <span>Layer ({box.zIndex ?? 'Auto'})</span>
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => patch({ zIndex: Math.max(0, (box.zIndex ?? 10) - 2) })}
              className="px-2.5 py-1 rounded-full border border-[#D7E2EA]/20 text-[10px] uppercase tracking-wider hover:bg-[#D7E2EA]/10 cursor-pointer"
            >
              Send Back
            </button>
            <button
              type="button"
              onClick={() => patch({ zIndex: Math.min(40, (box.zIndex ?? 10) + 2) })}
              className="px-2.5 py-1 rounded-full border border-[#D7E2EA]/20 text-[10px] uppercase tracking-wider hover:bg-[#D7E2EA]/10 cursor-pointer"
            >
              Bring Front
            </button>
          </div>
        </div>
      )}

      {/* Element & Section Layout Reset */}
      <div className="pt-2 border-t border-[#D7E2EA]/10 flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          disabled={!hasAnyOverride}
          onClick={onResetElement}
          className="inline-flex items-center gap-1 text-[11px] uppercase tracking-wider text-[#BBCCD7] hover:underline disabled:opacity-35 cursor-pointer disabled:cursor-default"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Reset Element Size &amp; Pos</span>
        </button>

        <button
          type="button"
          onClick={onResetSection}
          className="text-[11px] uppercase tracking-wider text-[#D7E2EA]/60 hover:text-white cursor-pointer"
        >
          Reset Section Layout
        </button>
      </div>
    </div>
  );
};
