import React, { useEffect, useRef, useState } from 'react';
import { Palette, Check, X } from 'lucide-react';
import { THEME_PALETTES, type ThemeId } from '../lib/theme';

interface ThemeSwitcherProps {
  theme: ThemeId;
  onChangeTheme: (theme: ThemeId) => void;
  offsetBottomClass?: string;
}

export const ThemeSwitcher: React.FC<ThemeSwitcherProps> = ({
  theme,
  onChangeTheme,
  offsetBottomClass = 'bottom-5 left-5',
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const activePalette =
    THEME_PALETTES.find(p => p.id === theme) ?? THEME_PALETTES[0];

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div
      ref={containerRef}
      className={`fixed ${offsetBottomClass} z-40 flex flex-col items-start gap-2`}
    >
      {open && (
        <div
          role="dialog"
          aria-label="Choose color palette"
          className="w-64 rounded-2xl border border-[#D7E2EA]/20 bg-[#0C0C0C]/95 backdrop-blur-md text-[#D7E2EA] p-3 shadow-2xl flex flex-col gap-1.5"
        >
          <div className="flex items-center justify-between px-1.5 pb-1.5 border-b border-[#D7E2EA]/12">
            <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#BBCCD7]">
              Color Palette
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close theme palette picker"
              className="p-1 rounded-md text-[#D7E2EA]/60 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex flex-col gap-1" role="radiogroup" aria-label="Color theme">
            {THEME_PALETTES.map(palette => {
              const isSelected = palette.id === theme;
              return (
                <button
                  key={palette.id}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => {
                    onChangeTheme(palette.id);
                    setOpen(false);
                  }}
                  className={`w-full rounded-xl px-2.5 py-2 flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#D7E2EA]/15 text-white border border-[#D7E2EA]/35'
                      : 'border border-transparent text-[#D7E2EA]/80 hover:bg-[#D7E2EA]/8 hover:text-white'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      aria-hidden="true"
                      className="flex items-center -space-x-1 shrink-0"
                    >
                      {palette.swatches.map((hex, idx) => (
                        <span
                          key={`${palette.id}-${idx}`}
                          className="w-3.5 h-3.5 rounded-full border border-white/30 shadow-xs"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold tracking-wide truncate">
                        {palette.label}
                      </p>
                      <p className="text-[10px] text-[#D7E2EA]/55 truncate">
                        {palette.tagline}
                      </p>
                    </div>
                  </div>
                  {isSelected && (
                    <Check className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen(prev => !prev)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`Theme: ${activePalette.label}. Click to switch color palette.`}
        className="group inline-flex items-center gap-2 rounded-full border border-black/15 bg-[#0C0C0C]/90 text-[#D7E2EA] backdrop-blur-md px-3.5 py-2 text-[11px] font-medium uppercase tracking-widest shadow-lg hover:bg-[#0C0C0C] transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7621B0]"
      >
        <Palette className="w-3.5 h-3.5 text-[#BBCCD7]" />
        <span className="hidden sm:inline">{activePalette.label}</span>
        <span aria-hidden="true" className="flex items-center -space-x-1">
          {activePalette.swatches.map((hex, idx) => (
            <span
              key={`active-${idx}`}
              className="w-2.5 h-2.5 rounded-full border border-white/40"
              style={{ backgroundColor: hex }}
            />
          ))}
        </span>
      </button>
    </div>
  );
};
