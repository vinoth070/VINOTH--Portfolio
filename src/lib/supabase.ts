import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import {
  DEFAULT_PORTFOLIO_PAYLOAD,
  DEFAULT_PROFILE,
  PORTRAIT_REQUIRED_KEYS,
} from '../data/defaultPortfolio';
import type {
  ContactInquiry,
  EducationItem,
  PortfolioPayload,
  PortraitVersion,
  ProfileData,
  ProjectImage,
  ProjectItem,
  ServiceItem,
  SkillItem,
  SocialLinkItem,
} from '../types/portfolio';

const rawSupabaseUrl = (import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const rawSupabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();
export const configuredOwnerId = (import.meta.env.VITE_OWNER_USER_ID ?? '').trim();

function isValidSupabaseUrl(value: string): boolean {
  if (!value) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const isSupabaseConfigured: boolean =
  isValidSupabaseUrl(rawSupabaseUrl) && rawSupabaseAnonKey.length > 0;

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(rawSupabaseUrl, rawSupabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    })
  : null;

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
  if (trimmed.startsWith('/assets/') || trimmed.startsWith('/src/assets/')) {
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
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

export function validateImageFile(
  file: File,
  allowGif = true
): string | null {
  if (file.size <= 0) return 'Selected file is empty.';
  if (file.size > MAX_UPLOAD_BYTES) {
    return 'Image exceeds the 10 MB size limit.';
  }
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (!ALLOWED_IMAGE_MIMES.has(file.type) || !ALLOWED_IMAGE_EXTS.has(ext)) {
    return 'Only JPEG, PNG, WebP, or GIF image files are supported.';
  }
  if (!allowGif && (file.type === 'image/gif' || ext === 'gif')) {
    return 'Portrait assets must be JPEG, PNG, or WebP images.';
  }
  return null;
}

export function validatePdfFile(file: File): string | null {
  if (file.size <= 0) return 'Selected PDF file is empty.';
  if (file.size > MAX_UPLOAD_BYTES) {
    return 'PDF exceeds the 10 MB size limit.';
  }
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (file.type !== 'application/pdf' || ext !== 'pdf') {
    return 'Only valid .pdf files are allowed for the resume.';
  }
  return null;
}

function sanitizeSocials(raw: unknown): SocialLinkItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (item): item is { label?: unknown; url?: unknown } =>
        Boolean(item) && typeof item === 'object'
    )
    .map(item => ({
      label: typeof item.label === 'string' ? item.label.trim().slice(0, 60) : '',
      url: typeof item.url === 'string' ? item.url.trim() : '',
    }))
    .filter(item => item.label.length > 0 && isSafeHttpUrl(item.url));
}

function sanitizeProjectImages(raw: unknown): ProjectImage[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item): ProjectImage | null => {
      if (typeof item === 'string' && isSafeAssetOrHttpUrl(item)) {
        return { url: item.trim(), alt: 'Project preview' };
      }
      if (item && typeof item === 'object') {
        const obj = item as { url?: unknown; alt?: unknown };
        if (typeof obj.url === 'string' && isSafeAssetOrHttpUrl(obj.url)) {
          return {
            url: obj.url.trim(),
            alt:
              typeof obj.alt === 'string' && obj.alt.trim()
                ? obj.alt.trim().slice(0, 140)
                : 'Project preview',
          };
        }
      }
      return null;
    })
    .filter((img): img is ProjectImage => img !== null);
}

function mapProfileRow(row: Record<string, unknown>): ProfileData {
  return {
    displayName:
      typeof row.display_name === 'string' && row.display_name.trim()
        ? row.display_name.trim()
        : DEFAULT_PROFILE.displayName,
    heroTagline:
      typeof row.hero_tagline === 'string' && row.hero_tagline.trim()
        ? row.hero_tagline.trim()
        : DEFAULT_PROFILE.heroTagline,
    aboutHeading:
      typeof row.about_heading === 'string' && row.about_heading.trim()
        ? row.about_heading.trim()
        : DEFAULT_PROFILE.aboutHeading,
    aboutParagraph:
      typeof row.about_paragraph === 'string' && row.about_paragraph.trim()
        ? row.about_paragraph.trim()
        : DEFAULT_PROFILE.aboutParagraph,
    bioText: typeof row.bio_text === 'string' ? row.bio_text : '',
    profileImageUrl:
      typeof row.profile_image_url === 'string' &&
      isSafeAssetOrHttpUrl(row.profile_image_url)
        ? row.profile_image_url
        : DEFAULT_PROFILE.profileImageUrl,
    educationSummary:
      typeof row.education_summary === 'string'
        ? row.education_summary
        : DEFAULT_PROFILE.educationSummary,
    email:
      typeof row.email === 'string' && row.email.trim()
        ? row.email.trim()
        : DEFAULT_PROFILE.email,
    contactDestination:
      typeof row.contact_destination === 'string'
        ? row.contact_destination
        : DEFAULT_PROFILE.contactDestination,
    location:
      typeof row.location === 'string' && row.location.trim()
        ? row.location.trim()
        : DEFAULT_PROFILE.location,
    linkedinUrl:
      typeof row.linkedin_url === 'string' && isSafeHttpUrl(row.linkedin_url)
        ? row.linkedin_url.trim()
        : '',
    githubUrl:
      typeof row.github_url === 'string' && isSafeHttpUrl(row.github_url)
        ? row.github_url.trim()
        : '',
    extraSocials: sanitizeSocials(row.extra_socials),
    resumeUrl:
      typeof row.resume_url === 'string' && isSafeHttpUrl(row.resume_url)
        ? row.resume_url.trim()
        : '',
    resumeFileName:
      typeof row.resume_file_name === 'string' ? row.resume_file_name : '',
    resumeUploadedAt:
      typeof row.resume_uploaded_at === 'string' ? row.resume_uploaded_at : null,
  };
}

function mapSkillRow(row: Record<string, unknown>, idx: number): SkillItem {
  return {
    id: String(row.id ?? `skill-${idx}`),
    name: typeof row.name === 'string' ? row.name : '',
    category: typeof row.category === 'string' ? row.category : 'General',
    levelDescription:
      typeof row.level_description === 'string' ? row.level_description : '',
    icon: typeof row.icon === 'string' ? row.icon : '',
    sortOrder: typeof row.sort_order === 'number' ? row.sort_order : idx,
  };
}

function mapEducationRow(
  row: Record<string, unknown>,
  idx: number
): EducationItem {
  return {
    id: String(row.id ?? `edu-${idx}`),
    course: typeof row.course === 'string' ? row.course : '',
    institution: typeof row.institution === 'string' ? row.institution : '',
    dates: typeof row.dates === 'string' ? row.dates : '',
    description: typeof row.description === 'string' ? row.description : '',
    sortOrder: typeof row.sort_order === 'number' ? row.sort_order : idx,
  };
}

function mapProjectRow(row: Record<string, unknown>, idx: number): ProjectItem {
  const numStr =
    typeof row.number === 'string' && row.number.trim()
      ? row.number.trim()
      : String(idx + 1).padStart(2, '0');
  return {
    id: String(row.id ?? `project-${idx}`),
    number: numStr,
    title: typeof row.title === 'string' ? row.title : 'Untitled Project',
    category: typeof row.category === 'string' ? row.category : 'Client',
    projectType:
      typeof row.project_type === 'string' ? row.project_type : 'Web / 3D',
    description: typeof row.description === 'string' ? row.description : '',
    githubUrl:
      typeof row.github_url === 'string' && isSafeHttpUrl(row.github_url)
        ? row.github_url.trim()
        : '',
    liveUrl:
      typeof row.live_url === 'string' && isSafeHttpUrl(row.live_url)
        ? row.live_url.trim()
        : '',
    tags: Array.isArray(row.tags)
      ? row.tags.filter((t): t is string => typeof t === 'string')
      : [],
    images: sanitizeProjectImages(row.images),
    sortOrder: typeof row.sort_order === 'number' ? row.sort_order : idx,
  };
}

function mapServiceRow(row: Record<string, unknown>, idx: number): ServiceItem {
  const numStr =
    typeof row.number === 'string' && row.number.trim()
      ? row.number.trim()
      : String(idx + 1).padStart(2, '0');
  return {
    id: String(row.id ?? `service-${idx}`),
    number: numStr,
    name: typeof row.name === 'string' ? row.name : '',
    description: typeof row.description === 'string' ? row.description : '',
    sortOrder: typeof row.sort_order === 'number' ? row.sort_order : idx,
  };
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

function mapPortraitVersionRow(row: Record<string, unknown>): PortraitVersion {
  const rawAssets =
    row.assets && typeof row.assets === 'object'
      ? (row.assets as Record<string, unknown>)
      : {};
  const assets: Record<string, string> = {};
  for (const [k, v] of Object.entries(rawAssets)) {
    if (typeof v === 'string' && isSafeAssetOrHttpUrl(v)) {
      assets[k] = v.trim();
    }
  }
  const completeness = checkPortraitCompleteness(assets);
  const statusRaw = row.status;
  const status: PortraitVersion['status'] =
    statusRaw === 'active' || statusRaw === 'archived' ? statusRaw : 'draft';
  return {
    id: String(row.id),
    versionLabel:
      typeof row.version_label === 'string' ? row.version_label : 'Untitled',
    status,
    referenceImageUrl:
      typeof row.reference_image_url === 'string' &&
      isSafeAssetOrHttpUrl(row.reference_image_url)
        ? row.reference_image_url
        : '',
    assets,
    isComplete: Boolean(row.is_complete) && completeness.isComplete,
    createdAt: typeof row.created_at === 'string' ? row.created_at : '',
    publishedAt:
      typeof row.published_at === 'string' ? row.published_at : null,
  };
}

export async function fetchPublicPortfolio(): Promise<PortfolioPayload> {
  if (!supabase) {
    return DEFAULT_PORTFOLIO_PAYLOAD;
  }

  try {
    const [
      profileRes,
      skillsRes,
      eduRes,
      projectsRes,
      servicesRes,
      portraitRes,
    ] = await Promise.all([
      supabase.from('portfolio_profile').select('*').eq('id', 1).maybeSingle(),
      supabase
        .from('portfolio_skills')
        .select('*')
        .order('sort_order', { ascending: true }),
      supabase
        .from('portfolio_education')
        .select('*')
        .order('sort_order', { ascending: true }),
      supabase
        .from('portfolio_projects')
        .select('*')
        .order('sort_order', { ascending: true }),
      supabase
        .from('portfolio_services')
        .select('*')
        .order('sort_order', { ascending: true }),
      supabase
        .from('portfolio_portrait_versions')
        .select('*')
        .eq('status', 'active')
        .eq('is_complete', true)
        .order('published_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    const profile =
      profileRes.data && typeof profileRes.data === 'object'
        ? mapProfileRow(profileRes.data as Record<string, unknown>)
        : DEFAULT_PORTFOLIO_PAYLOAD.profile;

    const skills =
      Array.isArray(skillsRes.data) && skillsRes.data.length > 0
        ? skillsRes.data.map((r, i) =>
            mapSkillRow(r as Record<string, unknown>, i)
          )
        : DEFAULT_PORTFOLIO_PAYLOAD.skills;

    const education =
      Array.isArray(eduRes.data) && eduRes.data.length > 0
        ? eduRes.data.map((r, i) =>
            mapEducationRow(r as Record<string, unknown>, i)
          )
        : DEFAULT_PORTFOLIO_PAYLOAD.education;

    const projects =
      Array.isArray(projectsRes.data) && projectsRes.data.length > 0
        ? projectsRes.data.map((r, i) =>
            mapProjectRow(r as Record<string, unknown>, i)
          )
        : DEFAULT_PORTFOLIO_PAYLOAD.projects;

    const services =
      Array.isArray(servicesRes.data) && servicesRes.data.length > 0
        ? servicesRes.data.map((r, i) =>
            mapServiceRow(r as Record<string, unknown>, i)
          )
        : DEFAULT_PORTFOLIO_PAYLOAD.services;

    let activePortraitAssets: Record<string, string> | null = null;
    if (portraitRes.data && typeof portraitRes.data === 'object') {
      const mapped = mapPortraitVersionRow(
        portraitRes.data as Record<string, unknown>
      );
      if (mapped.isComplete) {
        activePortraitAssets = mapped.assets;
      }
    }

    return {
      profile,
      skills,
      education,
      projects,
      services,
      activePortraitAssets,
    };
  } catch {
    return DEFAULT_PORTFOLIO_PAYLOAD;
  }
}

export async function verifyOwnerSession(
  user: User | null
): Promise<{ isOwner: boolean; error?: string }> {
  if (!supabase || !user) {
    return { isOwner: false, error: 'Not authenticated.' };
  }

  if (configuredOwnerId && user.id !== configuredOwnerId) {
    await supabase.auth.signOut();
    return {
      isOwner: false,
      error: 'Access denied. This account is not authorized as the portfolio owner.',
    };
  }

  const { data, error } = await supabase
    .from('portfolio_owner_config')
    .select('owner_user_id')
    .eq('id', 1)
    .maybeSingle();

  if (error || !data || data.owner_user_id !== user.id) {
    await supabase.auth.signOut();
    return {
      isOwner: false,
      error:
        'Access denied. Your account UUID is not registered in portfolio_owner_config.',
    };
  }

  return { isOwner: true };
}

export async function uploadToBucket(
  bucket: 'portfolio-media' | 'portfolio-resumes' | 'portrait-assets',
  folder: string,
  file: File
): Promise<string> {
  if (!supabase) {
    throw new Error('Supabase is not configured.');
  }
  const safeExt =
    file.name
      .split('.')
      .pop()
      ?.toLowerCase()
      .replace(/[^a-z0-9]/g, '') || 'bin';
  const cleanFolder = folder.replace(/[^a-zA-Z0-9/_-]/g, '');
  const uniqueName = `${Date.now()}_${crypto.randomUUID().slice(0, 8)}.${safeExt}`;
  const path = cleanFolder ? `${cleanFolder}/${uniqueName}` : uniqueName;

  const { error } = await supabase.storage.from(bucket).upload(path, file, {
    cacheControl: '3600',
    upsert: false,
    contentType: file.type,
  });

  if (error) {
    throw new Error(error.message);
  }

  const { data } = supabase.storage.from(bucket).getPublicUrl(path);
  return data.publicUrl;
}

export async function saveProfile(profile: ProfileData): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.');

  const payload = {
    id: 1,
    display_name: profile.displayName.trim().slice(0, 80) || 'Vinoth',
    hero_tagline: profile.heroTagline.trim().slice(0, 300),
    about_heading: profile.aboutHeading.trim().slice(0, 100) || 'About me',
    about_paragraph: profile.aboutParagraph.trim().slice(0, 1200),
    bio_text: profile.bioText.trim().slice(0, 2000),
    profile_image_url: isSafeAssetOrHttpUrl(profile.profileImageUrl)
      ? profile.profileImageUrl.trim()
      : DEFAULT_PROFILE.profileImageUrl,
    education_summary: profile.educationSummary.trim().slice(0, 300),
    email: profile.email.trim().slice(0, 254),
    contact_destination: profile.contactDestination.trim().slice(0, 300),
    location: profile.location.trim().slice(0, 140),
    linkedin_url: isSafeHttpUrl(profile.linkedinUrl)
      ? profile.linkedinUrl.trim()
      : '',
    github_url: isSafeHttpUrl(profile.githubUrl)
      ? profile.githubUrl.trim()
      : '',
    extra_socials: sanitizeSocials(profile.extraSocials),
    resume_url: isSafeHttpUrl(profile.resumeUrl)
      ? profile.resumeUrl.trim()
      : '',
    resume_file_name: profile.resumeFileName.trim().slice(0, 160),
    resume_uploaded_at: profile.resumeUploadedAt,
    updated_at: new Date().toISOString(),
  };

  const { error } = await supabase
    .from('portfolio_profile')
    .upsert(payload, { onConflict: 'id' });
  if (error) throw new Error(error.message);
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function upsertSkill(skill: SkillItem): Promise<SkillItem> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const payload: Record<string, unknown> = {
    name: skill.name.trim().slice(0, 80),
    category: skill.category.trim().slice(0, 60) || 'General',
    level_description: skill.levelDescription.trim().slice(0, 160),
    icon: skill.icon.trim().slice(0, 60),
    sort_order: skill.sortOrder,
  };
  if (UUID_REGEX.test(skill.id)) {
    payload.id = skill.id;
  }
  const { data, error } = await supabase
    .from('portfolio_skills')
    .upsert(payload)
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return mapSkillRow(data as Record<string, unknown>, skill.sortOrder);
}

export async function deleteSkill(id: string): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.');
  if (!UUID_REGEX.test(id)) return;
  const { error } = await supabase.from('portfolio_skills').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

export async function reorderSkills(items: SkillItem[]): Promise<SkillItem[]> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const updated: SkillItem[] = [];
  for (let i = 0; i < items.length; i++) {
    const saved = await upsertSkill({ ...items[i], sortOrder: i });
    updated.push(saved);
  }
  return updated;
}

export async function upsertEducation(
  item: EducationItem
): Promise<EducationItem> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const payload: Record<string, unknown> = {
    course: item.course.trim().slice(0, 180),
    institution: item.institution.trim().slice(0, 180),
    dates: item.dates.trim().slice(0, 80),
    description: item.description.trim().slice(0, 500),
    sort_order: item.sortOrder,
  };
  if (UUID_REGEX.test(item.id)) {
    payload.id = item.id;
  }
  const { data, error } = await supabase
    .from('portfolio_education')
    .upsert(payload)
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return mapEducationRow(data as Record<string, unknown>, item.sortOrder);
}

export async function deleteEducation(id: string): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.');
  if (!UUID_REGEX.test(id)) return;
  const { error } = await supabase
    .from('portfolio_education')
    .delete()
    .eq('id', id);
  if (error) throw new Error(error.message);
}

export async function upsertProject(
  project: ProjectItem
): Promise<ProjectItem> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const cleanImages = project.images
    .filter(img => isSafeAssetOrHttpUrl(img.url))
    .map(img => ({
      url: img.url.trim(),
      alt: img.alt.trim().slice(0, 140) || `${project.title} preview`,
    }));

  const payload: Record<string, unknown> = {
    number: project.number.trim().slice(0, 8) || '01',
    title: project.title.trim().slice(0, 120),
    category: project.category.trim().slice(0, 60) || 'Client',
    project_type: project.projectType.trim().slice(0, 60) || 'Web / 3D',
    description: project.description.trim().slice(0, 1000),
    github_url: isSafeHttpUrl(project.githubUrl)
      ? project.githubUrl.trim()
      : '',
    live_url: isSafeHttpUrl(project.liveUrl) ? project.liveUrl.trim() : '',
    tags: project.tags
      .map(t => t.trim().slice(0, 40))
      .filter(Boolean)
      .slice(0, 12),
    images: cleanImages,
    sort_order: project.sortOrder,
  };
  if (UUID_REGEX.test(project.id)) {
    payload.id = project.id;
  }

  const { data, error } = await supabase
    .from('portfolio_projects')
    .upsert(payload)
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return mapProjectRow(data as Record<string, unknown>, project.sortOrder);
}

export async function deleteProject(id: string): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.');
  if (!UUID_REGEX.test(id)) return;
  const { error } = await supabase
    .from('portfolio_projects')
    .delete()
    .eq('id', id);
  if (error) throw new Error(error.message);
}

export async function reorderProjects(
  items: ProjectItem[]
): Promise<ProjectItem[]> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const updated: ProjectItem[] = [];
  for (let i = 0; i < items.length; i++) {
    const saved = await upsertProject({
      ...items[i],
      number: String(i + 1).padStart(2, '0'),
      sortOrder: i,
    });
    updated.push(saved);
  }
  return updated;
}

export async function upsertService(
  service: ServiceItem
): Promise<ServiceItem> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const payload: Record<string, unknown> = {
    number: service.number.trim().slice(0, 8) || '01',
    name: service.name.trim().slice(0, 100),
    description: service.description.trim().slice(0, 600),
    sort_order: service.sortOrder,
  };
  if (UUID_REGEX.test(service.id)) {
    payload.id = service.id;
  }
  const { data, error } = await supabase
    .from('portfolio_services')
    .upsert(payload)
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return mapServiceRow(data as Record<string, unknown>, service.sortOrder);
}

export async function deleteService(id: string): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.');
  if (!UUID_REGEX.test(id)) return;
  const { error } = await supabase
    .from('portfolio_services')
    .delete()
    .eq('id', id);
  if (error) throw new Error(error.message);
}

export async function fetchPortraitVersions(): Promise<PortraitVersion[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('portfolio_portrait_versions')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map(r =>
    mapPortraitVersionRow(r as Record<string, unknown>)
  );
}

export async function savePortraitDraft(params: {
  id?: string;
  versionLabel: string;
  referenceImageUrl: string;
  assets: Record<string, string>;
}): Promise<PortraitVersion> {
  if (!supabase) throw new Error('Supabase is not configured.');

  const cleanAssets: Record<string, string> = {};
  for (const [k, v] of Object.entries(params.assets)) {
    if (typeof v === 'string' && isSafeAssetOrHttpUrl(v)) {
      cleanAssets[k] = v.trim();
    }
  }
  const { isComplete } = checkPortraitCompleteness(cleanAssets);

  const payload: Record<string, unknown> = {
    version_label: params.versionLabel.trim().slice(0, 80) || 'Portrait Draft',
    status: 'draft',
    reference_image_url: isSafeAssetOrHttpUrl(params.referenceImageUrl)
      ? params.referenceImageUrl.trim()
      : '',
    assets: cleanAssets,
    is_complete: isComplete,
  };
  if (params.id && UUID_REGEX.test(params.id)) {
    payload.id = params.id;
  }

  const { data, error } = await supabase
    .from('portfolio_portrait_versions')
    .upsert(payload)
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return mapPortraitVersionRow(data as Record<string, unknown>);
}

export async function publishPortraitVersion(
  versionId: string
): Promise<PortraitVersion> {
  if (!supabase) throw new Error('Supabase is not configured.');

  const { data: targetRow, error: fetchErr } = await supabase
    .from('portfolio_portrait_versions')
    .select('*')
    .eq('id', versionId)
    .single();
  if (fetchErr || !targetRow) {
    throw new Error(fetchErr?.message || 'Portrait version not found.');
  }

  const mapped = mapPortraitVersionRow(targetRow as Record<string, unknown>);
  const { isComplete, missingKeys } = checkPortraitCompleteness(mapped.assets);
  if (!isComplete) {
    throw new Error(
      `Cannot publish incomplete portrait set. Missing ${missingKeys.length} state(s): ${missingKeys.slice(0, 6).join(', ')}${missingKeys.length > 6 ? '...' : ''}`
    );
  }

  const { error: archiveErr } = await supabase
    .from('portfolio_portrait_versions')
    .update({ status: 'archived' })
    .eq('status', 'active')
    .neq('id', versionId);
  if (archiveErr) throw new Error(archiveErr.message);

  const { data: published, error: pubErr } = await supabase
    .from('portfolio_portrait_versions')
    .update({
      status: 'active',
      is_complete: true,
      published_at: new Date().toISOString(),
    })
    .eq('id', versionId)
    .select('*')
    .single();
  if (pubErr) throw new Error(pubErr.message);

  return mapPortraitVersionRow(published as Record<string, unknown>);
}

export async function submitContactInquiry(input: {
  senderName: string;
  senderEmail: string;
  message: string;
}): Promise<void> {
  if (!supabase) {
    throw new Error(
      'Backend contact storage is not configured yet. Please email directly.'
    );
  }
  const senderName = input.senderName.trim();
  const senderEmail = input.senderEmail.trim();
  const message = input.message.trim();
  if (!senderName || senderName.length > 120) {
    throw new Error('Please enter a valid name (max 120 characters).');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(senderEmail) || senderEmail.length > 254) {
    throw new Error('Please enter a valid email address.');
  }
  if (!message || message.length > 4000) {
    throw new Error('Please enter a message (max 4000 characters).');
  }

  const { error } = await supabase.from('contact_inquiries').insert({
    sender_name: senderName,
    sender_email: senderEmail,
    message,
  });
  if (error) throw new Error(error.message);
}

export async function fetchInquiries(): Promise<ContactInquiry[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('contact_inquiries')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map(row => ({
    id: String(row.id),
    senderName: String(row.sender_name ?? ''),
    senderEmail: String(row.sender_email ?? ''),
    message: String(row.message ?? ''),
    createdAt: String(row.created_at ?? ''),
  }));
}

export async function deleteInquiry(id: string): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { error } = await supabase
    .from('contact_inquiries')
    .delete()
    .eq('id', id);
  if (error) throw new Error(error.message);
}
