import type React from 'react';
import type {
  EditTarget,
  ElementLayoutBox,
  LayoutBreakpoint,
  PortfolioPayload,
  ResponsiveElementLayout,
} from '../types/portfolio';

export interface ElementLayoutCapability {
  label: string;
  scope: string;
  section: 'hero' | 'about' | 'services' | 'projects' | 'footer';
  canDrag: boolean;
  bounds: { minX: number; maxX: number; minY: number; maxY: number };
  widthRange: { min: number; max: number } | null;
  scaleRange: { min: number; max: number } | null;
  fontSizeRange: { min: number; max: number } | null;
  canTypography: boolean;
  canAlign: boolean;
  canLayer: boolean;
  preserveAspect: boolean;
}

const DEFAULT_CAPABILITY: ElementLayoutCapability = {
  label: 'Element',
  scope: 'Section Element',
  section: 'hero',
  canDrag: true,
  bounds: { minX: -140, maxX: 140, minY: -100, maxY: 100 },
  widthRange: { min: 45, max: 100 },
  scaleRange: { min: 0.75, max: 1.35 },
  fontSizeRange: null,
  canTypography: false,
  canAlign: false,
  canLayer: false,
  preserveAspect: false,
};

const STATIC_CAPABILITIES: Record<string, ElementLayoutCapability> = {
  'hero-nav': {
    label: 'Hero Navigation',
    scope: 'Header Bar',
    section: 'hero',
    canDrag: true,
    bounds: { minX: -120, maxX: 120, minY: -24, maxY: 60 },
    widthRange: { min: 55, max: 100 },
    scaleRange: { min: 0.85, max: 1.2 },
    fontSizeRange: { min: 12, max: 34 },
    canTypography: true,
    canAlign: false,
    canLayer: true,
    preserveAspect: false,
  },
  'hero-heading': {
    label: 'Hero Heading',
    scope: 'Display Headline',
    section: 'hero',
    canDrag: true,
    bounds: { minX: -140, maxX: 140, minY: -40, maxY: 110 },
    widthRange: { min: 60, max: 100 },
    scaleRange: { min: 0.72, max: 1.25 },
    fontSizeRange: { min: 28, max: 190 },
    canTypography: true,
    canAlign: true,
    canLayer: true,
    preserveAspect: false,
  },
  'hero-left': {
    label: 'Hero Left Module',
    scope: 'Hero Side Module',
    section: 'hero',
    canDrag: true,
    bounds: { minX: -120, maxX: 120, minY: -140, maxY: 140 },
    widthRange: { min: 60, max: 125 },
    scaleRange: { min: 0.8, max: 1.3 },
    fontSizeRange: { min: 11, max: 24 },
    canTypography: true,
    canAlign: true,
    canLayer: true,
    preserveAspect: false,
  },
  'hero-right': {
    label: 'Hero Right Module',
    scope: 'Hero Side Module',
    section: 'hero',
    canDrag: true,
    bounds: { minX: -120, maxX: 120, minY: -140, maxY: 140 },
    widthRange: { min: 60, max: 125 },
    scaleRange: { min: 0.8, max: 1.3 },
    fontSizeRange: { min: 11, max: 24 },
    canTypography: true,
    canAlign: true,
    canLayer: true,
    preserveAspect: false,
  },
  'hero-portrait': {
    label: 'Living Portrait',
    scope: 'Aspect-Locked Portrait',
    section: 'hero',
    canDrag: true,
    bounds: { minX: -150, maxX: 150, minY: -90, maxY: 90 },
    widthRange: null,
    scaleRange: { min: 0.72, max: 1.28 },
    fontSizeRange: null,
    canTypography: false,
    canAlign: false,
    canLayer: true,
    preserveAspect: true,
  },
  'hero-cta': {
    label: 'Hero CTA & Intro',
    scope: 'CTA & Tagline Block',
    section: 'hero',
    canDrag: true,
    bounds: { minX: -160, maxX: 160, minY: -100, maxY: 60 },
    widthRange: { min: 50, max: 100 },
    scaleRange: { min: 0.8, max: 1.35 },
    fontSizeRange: { min: 11, max: 24 },
    canTypography: true,
    canAlign: true,
    canLayer: true,
    preserveAspect: false,
  },
  'about-heading': {
    label: 'About Heading',
    scope: 'Section Headline',
    section: 'about',
    canDrag: true,
    bounds: { minX: -150, maxX: 150, minY: -70, maxY: 70 },
    widthRange: { min: 60, max: 100 },
    scaleRange: { min: 0.72, max: 1.25 },
    fontSizeRange: { min: 32, max: 180 },
    canTypography: true,
    canAlign: true,
    canLayer: false,
    preserveAspect: false,
  },
  'about-copy': {
    label: 'About Copy & Bio',
    scope: 'Text Block',
    section: 'about',
    canDrag: true,
    bounds: { minX: -160, maxX: 160, minY: -80, maxY: 80 },
    widthRange: { min: 55, max: 125 },
    scaleRange: { min: 0.85, max: 1.25 },
    fontSizeRange: { min: 13, max: 32 },
    canTypography: true,
    canAlign: true,
    canLayer: false,
    preserveAspect: false,
  },
  'about-education': {
    label: 'Education Block',
    scope: 'About Sub-Block',
    section: 'about',
    canDrag: true,
    bounds: { minX: -140, maxX: 140, minY: -60, maxY: 60 },
    widthRange: { min: 55, max: 115 },
    scaleRange: { min: 0.85, max: 1.25 },
    fontSizeRange: { min: 12, max: 24 },
    canTypography: true,
    canAlign: true,
    canLayer: false,
    preserveAspect: false,
  },
  'about-skills': {
    label: 'Skills List',
    scope: 'Skill Chips Row',
    section: 'about',
    canDrag: true,
    bounds: { minX: -140, maxX: 140, minY: -60, maxY: 60 },
    widthRange: { min: 55, max: 115 },
    scaleRange: { min: 0.85, max: 1.25 },
    fontSizeRange: { min: 11, max: 22 },
    canTypography: true,
    canAlign: true,
    canLayer: false,
    preserveAspect: false,
  },
  'about-socials': {
    label: 'Socials & Resume',
    scope: 'Links Row',
    section: 'about',
    canDrag: true,
    bounds: { minX: -140, maxX: 140, minY: -60, maxY: 60 },
    widthRange: { min: 55, max: 115 },
    scaleRange: { min: 0.85, max: 1.25 },
    fontSizeRange: { min: 11, max: 22 },
    canTypography: true,
    canAlign: true,
    canLayer: false,
    preserveAspect: false,
  },
  'about-cta': {
    label: 'About CTA Button',
    scope: 'Action Button',
    section: 'about',
    canDrag: true,
    bounds: { minX: -160, maxX: 160, minY: -80, maxY: 60 },
    widthRange: null,
    scaleRange: { min: 0.8, max: 1.35 },
    fontSizeRange: null,
    canTypography: false,
    canAlign: false,
    canLayer: false,
    preserveAspect: true,
  },
  'services-heading': {
    label: 'Services Heading',
    scope: 'Section Headline',
    section: 'services',
    canDrag: true,
    bounds: { minX: -150, maxX: 150, minY: -70, maxY: 70 },
    widthRange: { min: 60, max: 100 },
    scaleRange: { min: 0.72, max: 1.25 },
    fontSizeRange: { min: 32, max: 180 },
    canTypography: true,
    canAlign: true,
    canLayer: false,
    preserveAspect: false,
  },
  'projects-heading': {
    label: 'Projects Heading',
    scope: 'Section Headline',
    section: 'projects',
    canDrag: true,
    bounds: { minX: -150, maxX: 150, minY: -70, maxY: 70 },
    widthRange: { min: 60, max: 100 },
    scaleRange: { min: 0.72, max: 1.25 },
    fontSizeRange: { min: 32, max: 180 },
    canTypography: true,
    canAlign: true,
    canLayer: false,
    preserveAspect: false,
  },
  footer: {
    label: 'Footer Signature',
    scope: 'Footer Text',
    section: 'footer',
    canDrag: true,
    bounds: { minX: -120, maxX: 120, minY: -18, maxY: 18 },
    widthRange: { min: 35, max: 100 },
    scaleRange: { min: 0.85, max: 1.25 },
    fontSizeRange: { min: 10, max: 22 },
    canTypography: true,
    canAlign: true,
    canLayer: false,
    preserveAspect: false,
  },
};

export function getLayoutCapability(elementId: string): ElementLayoutCapability {
  if (STATIC_CAPABILITIES[elementId]) {
    return STATIC_CAPABILITIES[elementId];
  }
  if (elementId.startsWith('service:')) {
    return {
      label: 'Service Row',
      scope: 'Service Item',
      section: 'services',
      canDrag: true,
      bounds: { minX: -120, maxX: 120, minY: -45, maxY: 45 },
      widthRange: { min: 65, max: 100 },
      scaleRange: { min: 0.85, max: 1.15 },
      fontSizeRange: { min: 13, max: 32 },
      canTypography: true,
      canAlign: true,
      canLayer: false,
      preserveAspect: false,
    };
  }
  if (elementId.startsWith('project-text:')) {
    return {
      label: 'Project Card Header',
      scope: 'Inner Project Text',
      section: 'projects',
      canDrag: true,
      bounds: { minX: -80, maxX: 80, minY: -36, maxY: 36 },
      widthRange: { min: 55, max: 100 },
      scaleRange: { min: 0.85, max: 1.2 },
      fontSizeRange: { min: 14, max: 48 },
      canTypography: true,
      canAlign: true,
      canLayer: false,
      preserveAspect: false,
    };
  }
  if (elementId.startsWith('project-media:')) {
    return {
      label: 'Project Screenshots',
      scope: 'Aspect-Locked Gallery',
      section: 'projects',
      canDrag: true,
      bounds: { minX: -60, maxX: 60, minY: -32, maxY: 32 },
      widthRange: { min: 65, max: 100 },
      scaleRange: { min: 0.82, max: 1.12 },
      fontSizeRange: null,
      canTypography: false,
      canAlign: false,
      canLayer: false,
      preserveAspect: true,
    };
  }
  if (elementId.startsWith('project:')) {
    return {
      label: 'Project Card',
      scope: 'Whole Project Card',
      section: 'projects',
      canDrag: true,
      bounds: { minX: -100, maxX: 100, minY: -50, maxY: 50 },
      widthRange: { min: 68, max: 100 },
      scaleRange: { min: 0.82, max: 1.12 },
      fontSizeRange: null,
      canTypography: false,
      canAlign: false,
      canLayer: true,
      preserveAspect: true,
    };
  }
  return DEFAULT_CAPABILITY;
}

export function getElementIdForTarget(
  target: EditTarget | null,
  fallbackProjectId?: string,
  fallbackServiceId?: string
): string | null {
  if (!target) return null;
  switch (target.kind) {
    case 'hero-nav':
      return 'hero-nav';
    case 'hero-heading':
      return 'hero-heading';
    case 'hero-left':
      return 'hero-left';
    case 'hero-right':
      return 'hero-right';
    case 'hero-portrait':
      return 'hero-portrait';
    case 'hero-cta':
      return 'hero-cta';
    case 'about-heading':
      return 'about-heading';
    case 'about-copy':
      return 'about-copy';
    case 'about-cta':
      return 'about-cta';
    case 'education':
      return 'about-education';
    case 'skills':
      return 'about-skills';
    case 'socials-resume':
      return 'about-socials';
    case 'services-heading':
      return 'services-heading';
    case 'service': {
      const id = target.itemId || fallbackServiceId;
      return id ? `service:${id}` : null;
    }
    case 'projects-heading':
      return 'projects-heading';
    case 'project': {
      const id = target.itemId || fallbackProjectId;
      return id ? `project:${id}` : null;
    }
    case 'project-text':
      return `project-text:${target.itemId}`;
    case 'project-media':
      return `project-media:${target.itemId}`;
    case 'footer':
      return 'footer';
    default:
      return null;
  }
}

export function getViewportBreakpoint(width: number): LayoutBreakpoint {
  if (width >= 1024) return 'desktop';
  if (width >= 640) return 'tablet';
  return 'mobile';
}

function clampNum(val: unknown, min: number, max: number, digits = 0): number | undefined {
  if (typeof val !== 'number' || !Number.isFinite(val)) return undefined;
  const clamped = Math.max(min, Math.min(max, val));
  const factor = Math.pow(10, digits);
  return Math.round(clamped * factor) / factor;
}

export function clampLayoutBox(
  elementId: string,
  rawBox: ElementLayoutBox | undefined | null
): ElementLayoutBox {
  if (!rawBox || typeof rawBox !== 'object') return {};
  const cap = getLayoutCapability(elementId);
  const out: ElementLayoutBox = {};

  if (cap.canDrag) {
    const x = clampNum(rawBox.x, cap.bounds.minX, cap.bounds.maxX, 0);
    const y = clampNum(rawBox.y, cap.bounds.minY, cap.bounds.maxY, 0);
    if (x !== undefined && x !== 0) out.x = x;
    if (y !== undefined && y !== 0) out.y = y;
  }

  if (cap.widthRange) {
    const w = clampNum(rawBox.widthPct, cap.widthRange.min, cap.widthRange.max, 0);
    if (w !== undefined && w !== 100) out.widthPct = w;
  }

  if (cap.scaleRange) {
    const s = clampNum(rawBox.scale, cap.scaleRange.min, cap.scaleRange.max, 2);
    if (s !== undefined && Math.abs(s - 1) > 0.005) out.scale = s;
  }

  if (cap.fontSizeRange) {
    const fs = clampNum(rawBox.fontSizePx, cap.fontSizeRange.min, cap.fontSizeRange.max, 0);
    if (fs !== undefined) out.fontSizePx = fs;
  }

  if (cap.canTypography) {
    const lh = clampNum(rawBox.lineHeight, 0.85, 2.2, 2);
    const ls = clampNum(rawBox.letterSpacingEm, -0.06, 0.35, 3);
    if (lh !== undefined) out.lineHeight = lh;
    if (ls !== undefined) out.letterSpacingEm = ls;
  }

  if (
    cap.canAlign &&
    (rawBox.textAlign === 'left' ||
      rawBox.textAlign === 'center' ||
      rawBox.textAlign === 'right')
  ) {
    out.textAlign = rawBox.textAlign;
  }

  if (cap.canLayer) {
    const z = clampNum(rawBox.zIndex, 0, 40, 0);
    if (z !== undefined) out.zIndex = z;
  }

  return out;
}

export function sanitizeLayoutsMap(
  raw: unknown
): Record<string, ResponsiveElementLayout> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: Record<string, ResponsiveElementLayout> = {};

  for (const [elId, bpMap] of Object.entries(raw as Record<string, unknown>)) {
    if (!elId || typeof elId !== 'string' || elId.length > 100) continue;
    if (!bpMap || typeof bpMap !== 'object' || Array.isArray(bpMap)) continue;
    const cleanResp: ResponsiveElementLayout = {};
    for (const bp of ['desktop', 'tablet', 'mobile'] as const) {
      const box = (bpMap as Record<string, unknown>)[bp];
      if (box && typeof box === 'object' && !Array.isArray(box)) {
        const clamped = clampLayoutBox(elId, box as ElementLayoutBox);
        if (Object.keys(clamped).length > 0) {
          cleanResp[bp] = clamped;
        }
      }
    }
    if (Object.keys(cleanResp).length > 0) {
      result[elId] = cleanResp;
    }
  }

  return result;
}

export function resolveLayoutBox(
  layouts: Record<string, ResponsiveElementLayout> | undefined,
  elementId: string,
  breakpoint: LayoutBreakpoint
): ElementLayoutBox {
  const entry = layouts?.[elementId];
  if (!entry) return {};
  return clampLayoutBox(elementId, entry[breakpoint]);
}

export function isLayoutBoxEmpty(box: ElementLayoutBox | undefined): boolean {
  if (!box) return true;
  return Object.keys(box).length === 0;
}

export function computeSlotWrapperStyle(
  elementId: string,
  box: ElementLayoutBox | undefined
): React.CSSProperties {
  if (!box || isLayoutBoxEmpty(box)) return {};
  const cap = getLayoutCapability(elementId);
  const style: React.CSSProperties = {};

  const tx = box.x ?? 0;
  const ty = box.y ?? 0;
  const sc = box.scale ?? 1;

  if (tx !== 0 || ty !== 0 || Math.abs(sc - 1) > 0.005) {
    style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${sc})`;
    style.transformOrigin = 'center center';
    style.willChange = 'transform';
  }

  if (cap.widthRange && typeof box.widthPct === 'number' && box.widthPct !== 100) {
    style.width = `${box.widthPct}%`;
    style.maxWidth = '100%';
    style.marginLeft = 'auto';
    style.marginRight = 'auto';
  }

  if (cap.canLayer && typeof box.zIndex === 'number') {
    style.position = 'relative';
    style.zIndex = box.zIndex;
  }

  if (cap.canAlign && box.textAlign) {
    style.textAlign = box.textAlign;
  }

  return style;
}

export function computeTypographyStyle(
  box: ElementLayoutBox | undefined
): React.CSSProperties {
  if (!box) return {};
  const style: React.CSSProperties = {};
  if (typeof box.fontSizePx === 'number') {
    style.fontSize = `${box.fontSizePx}px`;
  }
  if (typeof box.lineHeight === 'number') {
    style.lineHeight = box.lineHeight;
  }
  if (typeof box.letterSpacingEm === 'number') {
    style.letterSpacing = `${box.letterSpacingEm}em`;
  }
  if (box.textAlign) {
    style.textAlign = box.textAlign;
  }
  return style;
}

export function getSectionElementIds(
  section: ElementLayoutCapability['section'],
  portfolio: PortfolioPayload
): string[] {
  switch (section) {
    case 'hero':
      return [
        'hero-nav',
        'hero-heading',
        'hero-left',
        'hero-portrait',
        'hero-right',
        'hero-cta',
      ];
    case 'about':
      return [
        'about-heading',
        'about-copy',
        'about-education',
        'about-skills',
        'about-socials',
        'about-cta',
      ];
    case 'services':
      return [
        'services-heading',
        ...portfolio.services.map(s => `service:${s.id}`),
      ];
    case 'projects':
      return [
        'projects-heading',
        ...portfolio.projects.flatMap(p => [
          `project:${p.id}`,
          `project-text:${p.id}`,
          `project-media:${p.id}`,
        ]),
      ];
    case 'footer':
      return ['footer'];
  }
}
