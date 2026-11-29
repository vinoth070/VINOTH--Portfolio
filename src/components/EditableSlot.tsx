import React, { useEffect, useRef, useState } from 'react';
import { GripHorizontal, Maximize2 } from 'lucide-react';
import {
  clampLayoutBox,
  computeSlotWrapperStyle,
  getLayoutCapability,
  isLayoutBoxEmpty,
} from '../lib/layoutRegistry';
import type { ElementLayoutBox } from '../types/portfolio';

interface EditableSlotProps {
  active: boolean;
  selected?: boolean;
  elementId?: string;
  layoutBox?: ElementLayoutBox;
  label: string;
  onSelect: () => void;
  onCommitLayout?: (elementId: string, nextBox: ElementLayoutBox) => void;
  onLivePreviewBox?: (
    elementId: string,
    liveBox: ElementLayoutBox | null
  ) => void;
  className?: string;
  badgePosition?: 'top-left' | 'top-right' | 'center';
  children: React.ReactNode;
}

export const EditableSlot: React.FC<EditableSlotProps> = ({
  active,
  selected = false,
  elementId,
  layoutBox,
  label,
  onSelect,
  onCommitLayout,
  onLivePreviewBox,
  className = '',
  badgePosition = 'top-left',
  children,
}) => {
  const slotRef = useRef<HTMLDivElement | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);
  const [liveBox, setLiveBox] = useState<ElementLayoutBox | null>(null);
  const [dragState, setDragState] = useState<{
    mode: 'drag' | 'scale' | 'width';
    snapX: boolean;
    snapY: boolean;
  } | null>(null);

  const effectiveBox = liveBox ?? layoutBox;
  const cap = elementId ? getLayoutCapability(elementId) : null;

  // Cleanup any stray pointer interaction on unmount or deactivation
  useEffect(() => {
    if (!active) {
      cleanupRef.current?.();
      cleanupRef.current = null;
      setLiveBox(null);
      setDragState(null);
    }
    return () => {
      cleanupRef.current?.();
      cleanupRef.current = null;
    };
  }, [active]);

  // Visitor / Preview Mode: apply saved visual layout without any edit UI
  if (!active) {
    if (!elementId || isLayoutBoxEmpty(layoutBox)) {
      return <>{children}</>;
    }
    const visitorStyle = computeSlotWrapperStyle(elementId, layoutBox);
    return (
      <div className={className} style={visitorStyle}>
        {children}
      </div>
    );
  }

  const handleClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('[data-edit-control="true"]')) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    onSelect();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLTextAreaElement ||
      e.target instanceof HTMLSelectElement
    ) {
      return;
    }

    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      e.stopPropagation();
      onSelect();
      return;
    }

    if (!selected || !elementId || !cap || !onCommitLayout) return;

    const step = e.shiftKey ? 16 : 4;
    const base = layoutBox ?? {};
    let next: ElementLayoutBox | null = null;

    if (cap.canDrag) {
      if (e.key === 'ArrowLeft') next = { ...base, x: (base.x ?? 0) - step };
      else if (e.key === 'ArrowRight')
        next = { ...base, x: (base.x ?? 0) + step };
      else if (e.key === 'ArrowUp') next = { ...base, y: (base.y ?? 0) - step };
      else if (e.key === 'ArrowDown')
        next = { ...base, y: (base.y ?? 0) + step };
    }

    if (!next && cap.scaleRange) {
      if (e.key === ']') {
        next = {
          ...base,
          scale: Math.round(((base.scale ?? 1) + 0.04) * 100) / 100,
        };
      } else if (e.key === '[') {
        next = {
          ...base,
          scale: Math.round(((base.scale ?? 1) - 0.04) * 100) / 100,
        };
      }
    }

    if (next) {
      e.preventDefault();
      e.stopPropagation();
      onCommitLayout(elementId, clampLayoutBox(elementId, next));
    }
  };

  const startPointerGesture = (
    mode: 'drag' | 'scale' | 'width',
    e: React.PointerEvent<HTMLElement>
  ) => {
    if (!elementId || !cap || !onCommitLayout) return;
    if (mode === 'drag' && !cap.canDrag) return;
    if (mode === 'scale' && !cap.scaleRange) return;
    if (mode === 'width' && !cap.widthRange) return;

    e.preventDefault();
    e.stopPropagation();

    const startX = e.clientX;
    const startY = e.clientY;
    const baseBox = clampLayoutBox(elementId, layoutBox);
    const rect = slotRef.current?.getBoundingClientRect();
    const parentRect =
      slotRef.current?.parentElement?.getBoundingClientRect();
    const baseScale = baseBox.scale ?? 1;
    const baseWidthPct = baseBox.widthPct ?? 100;
    const baseElemWidthPx = rect ? rect.width / Math.max(baseScale, 0.25) : 320;
    const parentWidthPx = parentRect?.width || baseElemWidthPx || 320;

    let latestBox: ElementLayoutBox = baseBox;
    setDragState({ mode, snapX: false, snapY: false });
    setLiveBox(baseBox);

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;

      if (mode === 'drag') {
        let rawX = (baseBox.x ?? 0) + dx;
        let rawY = (baseBox.y ?? 0) + dy;
        let snapX = false;
        let snapY = false;

        if (!ev.altKey) {
          if (Math.abs(rawX) <= 6) {
            rawX = 0;
            snapX = true;
          } else if (ev.shiftKey) {
            rawX = Math.round(rawX / 8) * 8;
          }
          if (Math.abs(rawY) <= 6) {
            rawY = 0;
            snapY = true;
          } else if (ev.shiftKey) {
            rawY = Math.round(rawY / 8) * 8;
          }
        }

        latestBox = clampLayoutBox(elementId, {
          ...baseBox,
          x: Math.round(rawX),
          y: Math.round(rawY),
        });
        setDragState({ mode: 'drag', snapX, snapY });
      } else if (mode === 'scale' && cap.scaleRange) {
        const deltaRatio = (dx + dy) / Math.max(baseElemWidthPx * 1.35, 160);
        const nextScale = Math.round((baseScale + deltaRatio) * 100) / 100;
        latestBox = clampLayoutBox(elementId, {
          ...baseBox,
          scale: nextScale,
        });
      } else if (mode === 'width' && cap.widthRange) {
        const deltaPct = (dx / Math.max(parentWidthPx, 180)) * 100;
        const nextWidth = Math.round(baseWidthPct + deltaPct);
        latestBox = clampLayoutBox(elementId, {
          ...baseBox,
          widthPct: nextWidth,
        });
      }

      setLiveBox(latestBox);
      onLivePreviewBox?.(elementId, latestBox);
    };

    const cleanupListeners = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
    };

    const finish = () => {
      cleanupListeners();
      cleanupRef.current = null;
      setDragState(null);
      setLiveBox(null);
      onLivePreviewBox?.(elementId, null);
      onCommitLayout(elementId, latestBox);
    };

    cleanupRef.current?.();
    cleanupRef.current = cleanupListeners;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
  };

  // Mouse-only quick drag on selected outer frame after >4px move threshold
  const handleFramePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!selected || !elementId || !cap?.canDrag || !onCommitLayout) return;
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('[data-edit-control="true"]')) return;

    const startX = e.clientX;
    const startY = e.clientY;
    let started = false;

    const onThresholdMove = (ev: PointerEvent) => {
      if (started) return;
      if (Math.hypot(ev.clientX - startX, ev.clientY - startY) > 4) {
        started = true;
        cleanupThreshold();
        startPointerGesture('drag', {
          ...e,
          clientX: startX,
          clientY: startY,
          preventDefault: () => {},
          stopPropagation: () => {},
        } as React.PointerEvent<HTMLElement>);
      }
    };

    const cleanupThreshold = () => {
      window.removeEventListener('pointermove', onThresholdMove);
      window.removeEventListener('pointerup', cleanupThreshold);
      window.removeEventListener('pointercancel', cleanupThreshold);
      if (cleanupRef.current === cleanupThreshold) {
        cleanupRef.current = null;
      }
    };

    cleanupRef.current?.();
    cleanupRef.current = cleanupThreshold;
    window.addEventListener('pointermove', onThresholdMove);
    window.addEventListener('pointerup', cleanupThreshold);
    window.addEventListener('pointercancel', cleanupThreshold);
  };

  const badgePosClass =
    badgePosition === 'top-right'
      ? 'top-1.5 right-1.5'
      : badgePosition === 'center'
        ? 'top-2 left-1/2 -translate-x-1/2'
        : 'top-1.5 left-1.5';

  const slotStyle = elementId
    ? computeSlotWrapperStyle(elementId, effectiveBox)
    : undefined;

  return (
    <div
      ref={slotRef}
      role="button"
      tabIndex={0}
      data-edit-active="true"
      aria-label={`Edit ${label}`}
      aria-pressed={selected}
      onClickCapture={handleClickCapture}
      onPointerDown={handleFramePointerDown}
      onKeyDown={handleKeyDown}
      style={slotStyle}
      className={`group/edit relative rounded-xl transition-shadow duration-150 focus-visible:outline-2 focus-visible:outline-[#7621B0] focus-visible:outline-offset-2 ${
        selected
          ? 'outline-2 outline-solid outline-[#B600A8] ring-4 ring-[#B600A8]/15 cursor-grab active:cursor-grabbing'
          : 'outline-1 outline-dashed outline-[#0C0C0C]/35 hover:outline-2 hover:outline-[#7621B0] cursor-pointer'
      } ${className}`}
    >
      {/* Alignment guide lines when dragging near 0-axis */}
      {dragState?.mode === 'drag' && dragState.snapX && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-[-20px] left-1/2 w-px bg-[#B600A8]/70 z-40"
        />
      )}
      {dragState?.mode === 'drag' && dragState.snapY && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-[-20px] top-1/2 h-px bg-[#B600A8]/70 z-40"
        />
      )}

      {/* Selection / Hover Label Badge */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute ${badgePosClass} z-30 rounded-full px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-wider shadow-sm transition-opacity ${
          selected
            ? 'bg-[#B600A8] text-white opacity-100'
            : 'bg-[#0C0C0C]/90 text-[#D7E2EA] opacity-0 group-hover/edit:opacity-100 group-focus-visible/edit:opacity-100'
        }`}
      >
        {selected && cap ? `${cap.scope} · ${label}` : `Edit · ${label}`}
      </span>

      {/* Selected Direct Drag & Resize Handles (hidden when unselected or previewing) */}
      {selected && cap && onCommitLayout && (
        <>
          {cap.canDrag && (
            <button
              type="button"
              data-edit-control="true"
              onPointerDown={e => startPointerGesture('drag', e)}
              onClick={e => {
                e.preventDefault();
                e.stopPropagation();
              }}
              aria-label={`Drag to move ${label}`}
              title="Drag to reposition (Alt disables 0-snap; Arrow keys nudge)"
              style={{ touchAction: 'none' }}
              className="absolute -top-3.5 left-1/2 -translate-x-1/2 z-40 inline-flex items-center gap-1 rounded-full bg-[#0C0C0C] text-[#D7E2EA] border border-[#B600A8] px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-wider shadow-lg cursor-grab active:cursor-grabbing select-none"
            >
              <GripHorizontal className="w-3 h-3 text-[#B600A8]" />
              <span>
                {dragState?.mode === 'drag'
                  ? `${effectiveBox?.x ?? 0}, ${effectiveBox?.y ?? 0}`
                  : 'Move'}
              </span>
            </button>
          )}

          {cap.widthRange && (
            <button
              type="button"
              data-edit-control="true"
              onPointerDown={e => startPointerGesture('width', e)}
              onClick={e => {
                e.preventDefault();
                e.stopPropagation();
              }}
              aria-label={`Resize width of ${label}`}
              title="Drag horizontally to resize container width"
              style={{ touchAction: 'none' }}
              className="absolute top-1/2 -right-2 -translate-y-1/2 z-40 w-3.5 h-8 rounded-full bg-[#0C0C0C] border-2 border-[#B600A8] shadow-md cursor-ew-resize flex items-center justify-center"
            >
              <span className="w-0.5 h-3.5 rounded-full bg-[#D7E2EA]/80" />
            </button>
          )}

          {cap.scaleRange && (
            <button
              type="button"
              data-edit-control="true"
              onPointerDown={e => startPointerGesture('scale', e)}
              onClick={e => {
                e.preventDefault();
                e.stopPropagation();
              }}
              aria-label={`Resize scale of ${label}`}
              title="Drag corner to scale larger or smaller"
              style={{ touchAction: 'none' }}
              className="absolute -bottom-2 -right-2 z-40 w-6 h-6 rounded-full bg-[#B600A8] text-white border-2 border-white shadow-md cursor-nwse-resize flex items-center justify-center"
            >
              <Maximize2 className="w-3 h-3" />
            </button>
          )}

          {dragState && dragState.mode !== 'drag' && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-7 right-0 z-40 rounded-full bg-[#0C0C0C] text-[#D7E2EA] border border-[#D7E2EA]/25 px-2 py-0.5 text-[10px] tabular-nums shadow"
            >
              {dragState.mode === 'scale'
                ? `Scale ${(effectiveBox?.scale ?? 1).toFixed(2)}×`
                : `Width ${effectiveBox?.widthPct ?? 100}%`}
            </span>
          )}
        </>
      )}

      {children}
    </div>
  );
};
