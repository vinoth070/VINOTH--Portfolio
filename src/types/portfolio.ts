export interface SocialLinkItem {
  label: string;
  url: string;
}

export interface ProfileData {
  displayName: string;
  heroHeading?: string;
  heroTagline: string;
  contactCtaLabel?: string;
  navAboutLabel?: string;
  navPriceLabel?: string;
  navProjectsLabel?: string;
  navContactLabel?: string;
  showHeroSideModules?: boolean;
  heroLeftLabel?: string;
  heroLeftTitle?: string;
  heroLeftSubtitle?: string;
  heroLeftTags?: string[];
  heroRightLabel?: string;
  heroRightTitle?: string;
  heroRightSubtitle?: string;
  heroRightTags?: string[];
  heroInteractionHint?: string;
  aboutHeading: string;
  aboutParagraph: string;
  bioText: string;
  servicesHeading?: string;
  projectsHeading?: string;
  footerText?: string;
  profileImageUrl: string;
  educationSummary: string;
  email: string;
  contactDestination: string;
  location: string;
  linkedinUrl: string;
  githubUrl: string;
  extraSocials: SocialLinkItem[];
  resumeUrl: string;
  resumeFileName: string;
  resumeSizeBytes?: number | null;
  resumePublicId?: string | null;
  resumeUploadedAt: string | null;
}

export type LayoutBreakpoint = 'desktop' | 'tablet' | 'mobile';

export interface ElementLayoutBox {
  x?: number;
  y?: number;
  widthPct?: number;
  scale?: number;
  fontSizePx?: number;
  lineHeight?: number;
  letterSpacingEm?: number;
  textAlign?: 'left' | 'center' | 'right';
  zIndex?: number;
}

export type ResponsiveElementLayout = Partial<
  Record<LayoutBreakpoint, ElementLayoutBox>
>;

export type EditTarget =
  | { kind: 'hero-nav' }
  | { kind: 'hero-heading' }
  | { kind: 'hero-left' }
  | { kind: 'hero-right' }
  | { kind: 'hero-portrait' }
  | { kind: 'hero-cta' }
  | { kind: 'about-heading' }
  | { kind: 'about-copy' }
  | { kind: 'about-cta' }
  | { kind: 'education'; itemId?: string }
  | { kind: 'skills'; itemId?: string }
  | { kind: 'socials-resume' }
  | { kind: 'services-heading' }
  | { kind: 'service'; itemId?: string }
  | { kind: 'projects-heading' }
  | { kind: 'project'; itemId?: string }
  | { kind: 'project-text'; itemId: string }
  | { kind: 'project-media'; itemId: string }
  | { kind: 'footer' };

export interface SkillItem {
  id: string;
  name: string;
  category: string;
  levelDescription: string;
  icon: string;
  sortOrder: number;
}

export interface EducationItem {
  id: string;
  course: string;
  institution: string;
  dates: string;
  description: string;
  sortOrder: number;
}

export interface ProjectImage {
  url: string;
  alt: string;
}

export interface ProjectItem {
  id: string;
  number: string;
  title: string;
  category: string;
  projectType: string;
  description: string;
  liveUrl: string;
  githubUrl: string;
  tags: string[];
  images: ProjectImage[];
  sortOrder: number;
}

export interface ServiceItem {
  id: string;
  number: string;
  name: string;
  description: string;
  sortOrder: number;
}

export interface PortraitVersion {
  id: string;
  versionLabel: string;
  status: 'draft' | 'active' | 'archived';
  referenceImageUrl: string;
  assets: Record<string, string>;
  isComplete: boolean;
  createdAt: string;
  publishedAt: string | null;
}

export interface ContactInquiry {
  id: string;
  senderName: string;
  senderEmail: string;
  message: string;
  createdAt: string;
}

export interface PortfolioPayload {
  profile: ProfileData;
  skills: SkillItem[];
  education: EducationItem[];
  projects: ProjectItem[];
  services: ServiceItem[];
  activePortraitAssets: Record<string, string> | null;
  layouts?: Record<string, ResponsiveElementLayout>;
}
