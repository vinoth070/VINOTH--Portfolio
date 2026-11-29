import { PORTRAIT_REQUIRED_KEYS } from '../data/defaultPortfolio';
import { sanitizeLayoutsMap } from './layoutRegistry';
import type {
  EducationItem,
  PortfolioPayload,
  ProfileData,
  ProjectImage,
  ProjectItem,
  ServiceItem,
  SkillItem,
  SocialLinkItem,
} from '../types/portfolio';

export function isSafeHttpUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isSafeAssetOrHttpUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (
    trimmed.startsWith('/assets/') ||
    trimmed.startsWith('/src/assets/') ||
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('idb://')
  ) {
    return true;
  }
  return isSafeHttpUrl(trimmed);
}

const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);
const ALLOWED_IMAGE_EXTS = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif']);
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

export function validateImageFile(
  file: File,
  allowGif = true
): string | null {
  if (file.size <= 0) return 'Selected file is empty.';
  if (file.size > MAX_UPLOAD_BYTES) {
    return `Image "${file.name}" exceeds the 10 MB size limit.`;
  }
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (!ALLOWED_IMAGE_MIMES.has(file.type) || !ALLOWED_IMAGE_EXTS.has(ext)) {
    return `"${file.name}" is not a supported image. Use JPEG, PNG, WebP, or GIF.`;
  }
  if (!allowGif && (file.type === 'image/gif' || ext === 'gif')) {
    return 'Portrait assets must be JPEG, PNG, or WebP images.';
  }
  return null;
}

export function validatePdfFile(file: File): string | null {
  if (file.size <= 0) return 'Selected PDF file is empty.';
  if (file.size > MAX_UPLOAD_BYTES) {
    return `PDF "${file.name}" exceeds the 10 MB size limit.`;
  }
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (file.type !== 'application/pdf' || ext !== 'pdf') {
    return 'Only valid .pdf files are supported for the resume.';
  }
  return null;
}

export function checkPortraitCompleteness(
  assets: Record<string, string> | null | undefined
): { isComplete: boolean; missingKeys: string[] } {
  if (!assets) {
    return {
      isComplete: false,
      missingKeys: PORTRAIT_REQUIRED_KEYS.map(k => k.key),
    };
  }
  const missingKeys = PORTRAIT_REQUIRED_KEYS.map(k => k.key).filter(key => {
    const val = assets[key];
    return typeof val !== 'string' || !isSafeAssetOrHttpUrl(val);
  });
  return {
    isComplete: missingKeys.length === 0,
    missingKeys,
  };
}

export interface ValidatedImportBundle {
  portfolio: PortfolioPayload;
  portraitMeta?: {
    label: string;
    referenceImageUrl: string;
    assets: Record<string, string>;
  };
  embeddedAssets?: Record<string, { name: string; mimeType: string; dataUrl: string }>;
}

function isObject(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

export function validateImportedPortfolioJson(
  raw: unknown
): { valid: true; data: ValidatedImportBundle } | { valid: false; error: string } {
  if (!isObject(raw)) {
    return { valid: false, error: 'JSON root must be an object.' };
  }

  const candidate = isObject(raw.portfolio) ? raw.portfolio : raw;
  if (!isObject(candidate.profile)) {
    return { valid: false, error: 'Missing required "profile" section.' };
  }

  const p = candidate.profile;
  if (typeof p.displayName !== 'string' || !p.displayName.trim()) {
    return { valid: false, error: 'Profile must include a valid "displayName".' };
  }
  if (!Array.isArray(candidate.projects)) {
    return { valid: false, error: 'Missing required "projects" array.' };
  }
  if (!Array.isArray(candidate.skills)) {
    return { valid: false, error: 'Missing required "skills" array.' };
  }

  const sanitizeSocials = (arr: unknown): SocialLinkItem[] => {
    if (!Array.isArray(arr)) return [];
    return arr
      .filter(isObject)
      .map(s => ({
        label: typeof s.label === 'string' ? s.label.trim().slice(0, 60) : '',
        url: typeof s.url === 'string' ? s.url.trim() : '',
      }))
      .filter(s => s.label && isSafeHttpUrl(s.url));
  };

  const sanitizeTagList = (val: unknown, fallback: string[]): string[] => {
    if (!Array.isArray(val)) return fallback;
    return val
      .filter((t): t is string => typeof t === 'string')
      .map(t => t.trim().slice(0, 40))
      .filter(Boolean)
      .slice(0, 8);
  };

  const displayName = String(p.displayName).trim().slice(0, 80);
  const profile: ProfileData = {
    displayName,
    heroHeading:
      typeof p.heroHeading === 'string' && p.heroHeading.trim()
        ? p.heroHeading.trim().slice(0, 120)
        : `Hi, I am ${displayName}`,
    heroTagline: typeof p.heroTagline === 'string' ? p.heroTagline.slice(0, 300) : '',
    contactCtaLabel:
      typeof p.contactCtaLabel === 'string' && p.contactCtaLabel.trim()
        ? p.contactCtaLabel.trim().slice(0, 50)
        : 'Contact Me',
    navAboutLabel:
      typeof p.navAboutLabel === 'string' && p.navAboutLabel.trim()
        ? p.navAboutLabel.trim().slice(0, 30)
        : 'About',
    navPriceLabel:
      typeof p.navPriceLabel === 'string' && p.navPriceLabel.trim()
        ? p.navPriceLabel.trim().slice(0, 30)
        : 'Price',
    navProjectsLabel:
      typeof p.navProjectsLabel === 'string' && p.navProjectsLabel.trim()
        ? p.navProjectsLabel.trim().slice(0, 30)
        : 'Projects',
    navContactLabel:
      typeof p.navContactLabel === 'string' && p.navContactLabel.trim()
        ? p.navContactLabel.trim().slice(0, 30)
        : 'Contact',
    showHeroSideModules:
      typeof p.showHeroSideModules === 'boolean' ? p.showHeroSideModules : true,
    heroLeftLabel:
      typeof p.heroLeftLabel === 'string' && p.heroLeftLabel.trim()
        ? p.heroLeftLabel.trim().slice(0, 60)
        : 'Academic // Focus',
    heroLeftTitle:
      typeof p.heroLeftTitle === 'string'
        ? p.heroLeftTitle.trim().slice(0, 100)
        : 'Integrated M.Tech · CSE',
    heroLeftSubtitle:
      typeof p.heroLeftSubtitle === 'string'
        ? p.heroLeftSubtitle.trim().slice(0, 120)
        : 'VIT-AP University',
    heroLeftTags: sanitizeTagList(p.heroLeftTags, [
      '3D Modeling',
      'Rendering',
      'Motion Design',
    ]),
    heroRightLabel:
      typeof p.heroRightLabel === 'string' && p.heroRightLabel.trim()
        ? p.heroRightLabel.trim().slice(0, 60)
        : 'Creator // Disciplines',
    heroRightTitle:
      typeof p.heroRightTitle === 'string'
        ? p.heroRightTitle.trim().slice(0, 100)
        : 'Web & 3D Creator',
    heroRightSubtitle:
      typeof p.heroRightSubtitle === 'string'
        ? p.heroRightSubtitle.trim().slice(0, 220)
        : 'Focusing on branding, web design, user experience, and creative digital builds.',
    heroRightTags: sanitizeTagList(p.heroRightTags, [
      'Branding',
      'Web Design',
      '3D Projects',
    ]),
    heroInteractionHint:
      typeof p.heroInteractionHint === 'string'
        ? p.heroInteractionHint.trim().slice(0, 80)
        : 'Interactive Portrait · Move cursor or drag',
    aboutHeading:
      typeof p.aboutHeading === 'string' && p.aboutHeading.trim()
        ? p.aboutHeading.trim().slice(0, 100)
        : 'About me',
    aboutParagraph:
      typeof p.aboutParagraph === 'string' ? p.aboutParagraph.slice(0, 1200) : '',
    bioText: typeof p.bioText === 'string' ? p.bioText.slice(0, 2000) : '',
    servicesHeading:
      typeof p.servicesHeading === 'string' && p.servicesHeading.trim()
        ? p.servicesHeading.trim().slice(0, 80)
        : 'Services',
    projectsHeading:
      typeof p.projectsHeading === 'string' && p.projectsHeading.trim()
        ? p.projectsHeading.trim().slice(0, 80)
        : 'Project',
    footerText:
      typeof p.footerText === 'string' && p.footerText.trim()
        ? p.footerText.trim().slice(0, 120)
        : `${displayName} · Portfolio`,
    profileImageUrl:
      typeof p.profileImageUrl === 'string' && isSafeAssetOrHttpUrl(p.profileImageUrl)
        ? p.profileImageUrl.trim()
        : '/assets/aistudio/WhatsApp_Image_2026-11-29_at_9.55.23_PM_cf01a7c4.jpeg',
    educationSummary:
      typeof p.educationSummary === 'string' ? p.educationSummary.slice(0, 300) : '',
    email: typeof p.email === 'string' ? p.email.trim().slice(0, 254) : '',
    contactDestination:
      typeof p.contactDestination === 'string'
        ? p.contactDestination.trim().slice(0, 300)
        : '',
    location: typeof p.location === 'string' ? p.location.slice(0, 140) : '',
    linkedinUrl:
      typeof p.linkedinUrl === 'string' && isSafeHttpUrl(p.linkedinUrl)
        ? p.linkedinUrl.trim()
        : '',
    githubUrl:
      typeof p.githubUrl === 'string' && isSafeHttpUrl(p.githubUrl)
        ? p.githubUrl.trim()
        : '',
    extraSocials: sanitizeSocials(p.extraSocials),
    resumeUrl:
      typeof p.resumeUrl === 'string' && isSafeAssetOrHttpUrl(p.resumeUrl)
        ? p.resumeUrl.trim()
        : '',
    resumeFileName:
      typeof p.resumeFileName === 'string' ? p.resumeFileName.slice(0, 160) : '',
    resumeUploadedAt:
      typeof p.resumeUploadedAt === 'string' ? p.resumeUploadedAt : null,
  };

  const skills: SkillItem[] = candidate.skills
    .filter(isObject)
    .map((s, idx) => ({
      id: typeof s.id === 'string' && s.id ? s.id : `skill-${idx}`,
      name: typeof s.name === 'string' ? s.name.slice(0, 80) : '',
      category: typeof s.category === 'string' ? s.category.slice(0, 60) : 'Core',
      levelDescription:
        typeof s.levelDescription === 'string' ? s.levelDescription.slice(0, 160) : '',
      icon: typeof s.icon === 'string' ? s.icon.slice(0, 60) : '',
      sortOrder: typeof s.sortOrder === 'number' ? s.sortOrder : idx,
    }))
    .filter(s => s.name.trim().length > 0);

  const education: EducationItem[] = Array.isArray(candidate.education)
    ? candidate.education.filter(isObject).map((e, idx) => ({
        id: typeof e.id === 'string' && e.id ? e.id : `edu-${idx}`,
        course: typeof e.course === 'string' ? e.course.slice(0, 180) : '',
        institution:
          typeof e.institution === 'string' ? e.institution.slice(0, 180) : '',
        dates: typeof e.dates === 'string' ? e.dates.slice(0, 80) : '',
        description:
          typeof e.description === 'string' ? e.description.slice(0, 500) : '',
        sortOrder: typeof e.sortOrder === 'number' ? e.sortOrder : idx,
      }))
    : [];

  const projects: ProjectItem[] = candidate.projects.filter(isObject).map((proj, idx) => {
    const imgs: ProjectImage[] = Array.isArray(proj.images)
      ? proj.images
          .map((img): ProjectImage | null => {
            if (typeof img === 'string' && isSafeAssetOrHttpUrl(img)) {
              return { url: img.trim(), alt: 'Project preview' };
            }
            if (isObject(img) && typeof img.url === 'string' && isSafeAssetOrHttpUrl(img.url)) {
              return {
                url: img.url.trim(),
                alt: typeof img.alt === 'string' ? img.alt.slice(0, 140) : 'Project preview',
              };
            }
            return null;
          })
          .filter((x): x is ProjectImage => x !== null)
      : [];

    return {
      id: typeof proj.id === 'string' && proj.id ? proj.id : `project-${idx}`,
      number:
        typeof proj.number === 'string' && proj.number.trim()
          ? proj.number.trim().slice(0, 8)
          : String(idx + 1).padStart(2, '0'),
      title: typeof proj.title === 'string' ? proj.title.slice(0, 120) : 'Untitled',
      category: typeof proj.category === 'string' ? proj.category.slice(0, 60) : 'Client',
      projectType:
        typeof proj.projectType === 'string' ? proj.projectType.slice(0, 60) : 'Web / 3D',
      description:
        typeof proj.description === 'string' ? proj.description.slice(0, 1000) : '',
      liveUrl:
        typeof proj.liveUrl === 'string' && isSafeHttpUrl(proj.liveUrl)
          ? proj.liveUrl.trim()
          : '',
      githubUrl:
        typeof proj.githubUrl === 'string' && isSafeHttpUrl(proj.githubUrl)
          ? proj.githubUrl.trim()
          : '',
      tags: Array.isArray(proj.tags)
        ? proj.tags.filter((t): t is string => typeof t === 'string').slice(0, 12)
        : [],
      images: imgs,
      sortOrder: typeof proj.sortOrder === 'number' ? proj.sortOrder : idx,
    };
  });

  const services: ServiceItem[] = Array.isArray(candidate.services)
    ? candidate.services.filter(isObject).map((svc, idx) => ({
        id: typeof svc.id === 'string' && svc.id ? svc.id : `service-${idx}`,
        number:
          typeof svc.number === 'string' && svc.number.trim()
            ? svc.number.trim().slice(0, 8)
            : String(idx + 1).padStart(2, '0'),
        name: typeof svc.name === 'string' ? svc.name.slice(0, 100) : '',
        description:
          typeof svc.description === 'string' ? svc.description.slice(0, 600) : '',
        sortOrder: typeof svc.sortOrder === 'number' ? svc.sortOrder : idx,
      }))
    : [];

  let activePortraitAssets: Record<string, string> | null = null;
  if (isObject(candidate.activePortraitAssets)) {
    const clean: Record<string, string> = {};
    for (const [k, v] of Object.entries(candidate.activePortraitAssets)) {
      if (typeof v === 'string' && isSafeAssetOrHttpUrl(v)) clean[k] = v;
    }
    if (checkPortraitCompleteness(clean).isComplete) {
      activePortraitAssets = clean;
    }
  }

  let portraitMeta: ValidatedImportBundle['portraitMeta'];
  if (isObject(raw.portraitMeta) && isObject(raw.portraitMeta.assets)) {
    const clean: Record<string, string> = {};
    for (const [k, v] of Object.entries(raw.portraitMeta.assets)) {
      if (typeof v === 'string' && isSafeAssetOrHttpUrl(v)) clean[k] = v;
    }
    portraitMeta = {
      label:
        typeof raw.portraitMeta.label === 'string'
          ? raw.portraitMeta.label.slice(0, 80)
          : 'Imported Set',
      referenceImageUrl:
        typeof raw.portraitMeta.referenceImageUrl === 'string' &&
        isSafeAssetOrHttpUrl(raw.portraitMeta.referenceImageUrl)
          ? raw.portraitMeta.referenceImageUrl
          : '',
      assets: clean,
    };
  }

  let embeddedAssets: ValidatedImportBundle['embeddedAssets'];
  if (isObject(raw.embeddedAssets)) {
    const cleanEmb: NonNullable<ValidatedImportBundle['embeddedAssets']> = {};
    for (const [id, entry] of Object.entries(raw.embeddedAssets)) {
      if (
        isObject(entry) &&
        typeof entry.dataUrl === 'string' &&
        entry.dataUrl.startsWith('data:') &&
        typeof entry.mimeType === 'string'
      ) {
        cleanEmb[id] = {
          name: typeof entry.name === 'string' ? entry.name : 'asset',
          mimeType: entry.mimeType,
          dataUrl: entry.dataUrl,
        };
      }
    }
    embeddedAssets = cleanEmb;
  }

  const layouts = sanitizeLayoutsMap(candidate.layouts);

  return {
    valid: true,
    data: {
      portfolio: {
        profile,
        skills,
        education,
        projects,
        services,
        activePortraitAssets,
        layouts,
      },
      portraitMeta,
      embeddedAssets,
    },
  };
}
