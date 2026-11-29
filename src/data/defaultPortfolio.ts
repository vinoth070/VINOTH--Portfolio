import type {
  EducationItem,
  PortfolioPayload,
  ProfileData,
  ProjectItem,
  ServiceItem,
  SkillItem,
} from '../types/portfolio';

export const VINOTH_REFERENCE_PHOTO_URL =
  `${import.meta.env.BASE_URL}assets/aistudio/WhatsApp_Image_2026-11-29_at_9.55.23_PM_cf01a7c4.jpeg`;

export const MARQUEE_IMAGES_ROW_1: string[] = [
  'https://motionsites.ai/assets/hero-space-voyage-preview-eECLH3Yc.gif',
  'https://motionsites.ai/assets/hero-codenest-preview-Cgppc2qV.gif',
  'https://motionsites.ai/assets/hero-vex-ventures-preview-BczMFIiw.gif',
  'https://motionsites.ai/assets/hero-stellar-ai-v2-preview-DjvxjG3C.gif',
  'https://motionsites.ai/assets/hero-asme-preview-B_nGDnTP.gif',
  'https://motionsites.ai/assets/hero-transform-data-preview-Cx5OU29N.gif',
  'https://motionsites.ai/assets/hero-vitara-preview-Cjz2QYyU.gif',
  'https://motionsites.ai/assets/hero-terra-preview-BFjrCr7T.gif',
  'https://motionsites.ai/assets/hero-skyelite-preview-DHaZIgUv.gif',
  'https://motionsites.ai/assets/hero-aethera-preview-DknSlcTa.gif',
  'https://motionsites.ai/assets/hero-designpro-preview-D8c5_een.gif',
];

export const MARQUEE_IMAGES_ROW_2: string[] = [
  'https://motionsites.ai/assets/hero-stellar-ai-preview-D3HL6bw1.gif',
  'https://motionsites.ai/assets/hero-xportfolio-preview-D4A8maiC.gif',
  'https://motionsites.ai/assets/hero-orbit-web3-preview-BXt4OttD.gif',
  'https://motionsites.ai/assets/hero-nexora-preview-cx5HmUgo.gif',
  'https://motionsites.ai/assets/hero-evr-ventures-preview-DZxeVFEX.gif',
  'https://motionsites.ai/assets/hero-planet-orbit-preview-DWAP8Z1P.gif',
  'https://motionsites.ai/assets/hero-new-era-preview-CocuDUm9.gif',
  'https://motionsites.ai/assets/hero-wealth-preview-B70idl_u.gif',
  'https://motionsites.ai/assets/hero-luminex-preview-CxOP7ce6.gif',
  'https://motionsites.ai/assets/hero-celestia-preview-0yO3jXO8.gif',
];

export const ABOUT_3D_ASSETS = {
  moon: 'https://shrug-person-78902957.figma.site/_components/v2/ebb2b8f25d8e24d5f0a5ca8af4c950de81aa2fd7/moon_icon.11395d36.png',
  objectBottomLeft:
    'https://shrug-person-78902957.figma.site/_components/v2/ebb2b8f25d8e24d5f0a5ca8af4c950de81aa2fd7/p59_1.4659672e.png',
  lego: 'https://shrug-person-78902957.figma.site/_components/v2/ebb2b8f25d8e24d5f0a5ca8af4c950de81aa2fd7/lego_icon-1.703bb594.png',
  groupBottomRight:
    'https://shrug-person-78902957.figma.site/_components/v2/ebb2b8f25d8e24d5f0a5ca8af4c950de81aa2fd7/Group_134-1.2e04f3ce.png',
};

export const DEFAULT_SERVICES: ServiceItem[] = [
  {
    id: 'service-01',
    number: '01',
    name: '3D Modeling',
    description:
      'Creation of detailed objects, characters, or environments tailored to specific client needs, ideal for games, products, and visualizations.',
    sortOrder: 0,
  },
  {
    id: 'service-02',
    number: '02',
    name: 'Rendering',
    description:
      'High-quality, photorealistic renders that showcase designs with custom lighting, textures, and materials to bring concepts to life.',
    sortOrder: 1,
  },
  {
    id: 'service-03',
    number: '03',
    name: 'Motion Design',
    description:
      'Dynamic animations and motion graphics that add energy and storytelling to brands, products, and digital experiences.',
    sortOrder: 2,
  },
  {
    id: 'service-04',
    number: '04',
    name: 'Branding',
    description:
      'Crafting cohesive visual identities -- from logos to full brand systems -- that communicate a clear and memorable presence.',
    sortOrder: 3,
  },
  {
    id: 'service-05',
    number: '05',
    name: 'Web Design',
    description:
      'Designing clean, modern, and conversion-focused websites with attention to layout, typography, and user experience.',
    sortOrder: 4,
  },
];

export const DEFAULT_PROJECTS: ProjectItem[] = [
  {
    id: 'project-01',
    number: '01',
    title: 'Nextlevel Studio',
    category: 'Client',
    projectType: 'Web / 3D',
    description:
      'Creative digital studio showcase featuring bold visual hierarchy and interactive presentation.',
    liveUrl: '',
    githubUrl: '',
    tags: ['3D', 'Web Design'],
    images: [
      {
        url: 'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20260412_055344_5eff02e0-87a5-41ce-b64f-eb08da8f33db.png&w=1280&q=85',
        alt: 'Nextlevel Studio preview 1',
      },
      {
        url: 'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20260412_055431_11d841fd-8b41-46a5-82e4-b04f2407a7d8.png&w=1280&q=85',
        alt: 'Nextlevel Studio preview 2',
      },
      {
        url: 'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20260412_055451_e317bf2d-28d4-48cc-86b0-6f72f25b6327.png&w=1280&q=85',
        alt: 'Nextlevel Studio preview 3',
      },
    ],
    sortOrder: 0,
  },
  {
    id: 'project-02',
    number: '02',
    title: 'Aura Brand Identity',
    category: 'Personal',
    projectType: 'Branding',
    description:
      'Visual identity exploration combining minimal typography, tactile renders, and cohesive brand language.',
    liveUrl: '',
    githubUrl: '',
    tags: ['Branding', 'Rendering'],
    images: [
      {
        url: 'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20260412_055654_911201c5-36d9-4bc6-bac7-331adfce159f.png&w=1280&q=85',
        alt: 'Aura Brand Identity preview 1',
      },
      {
        url: 'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20260412_055723_5ceda0b8-d9c2-4665-b2e3-83ba19ba76d1.png&w=1280&q=85',
        alt: 'Aura Brand Identity preview 2',
      },
      {
        url: 'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20260412_055753_adc5dcbd-a8e6-49c0-b43a-9b030d835cea.png&w=1280&q=85',
        alt: 'Aura Brand Identity preview 3',
      },
    ],
    sortOrder: 1,
  },
  {
    id: 'project-03',
    number: '03',
    title: 'Solaris Digital',
    category: 'Client',
    projectType: 'Web Design',
    description:
      'Modern web experience crafted with responsive motion, high-contrast framing, and conversion focus.',
    liveUrl: '',
    githubUrl: '',
    tags: ['Web Design', 'Motion'],
    images: [
      {
        url: 'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20260412_055759_963cfb0b-4bd1-4b0f-9d0a-09bd6cf95b2f.png&w=1280&q=85',
        alt: 'Solaris Digital preview 1',
      },
      {
        url: 'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20260412_060108_438f781a-9846-4dcc-89ab-c4e6cb830f5b.png&w=1280&q=85',
        alt: 'Solaris Digital preview 2',
      },
      {
        url: 'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20260412_055818_9d062121-ad7e-46b9-999a-1a6a692ef1ee.png&w=1280&q=85',
        alt: 'Solaris Digital preview 3',
      },
    ],
    sortOrder: 2,
  },
];

export const DEFAULT_SKILLS: SkillItem[] = [
  {
    id: 'skill-01',
    name: 'Skill 01 (Starter Placeholder)',
    category: 'Core',
    levelDescription: '',
    icon: '',
    sortOrder: 0,
  },
  {
    id: 'skill-02',
    name: 'Skill 02 (Starter Placeholder)',
    category: 'Design',
    levelDescription: '',
    icon: '',
    sortOrder: 1,
  },
  {
    id: 'skill-03',
    name: 'Skill 03 (Starter Placeholder)',
    category: 'Engineering',
    levelDescription: '',
    icon: '',
    sortOrder: 2,
  },
  {
    id: 'skill-04',
    name: 'Skill 04 (Starter Placeholder)',
    category: '3D & Motion',
    levelDescription: '',
    icon: '',
    sortOrder: 3,
  },
];

export const DEFAULT_EDUCATION: EducationItem[] = [
  {
    id: 'edu-01',
    course: 'Integrated M.Tech, Computer Science and Engineering',
    institution: 'VIT-AP University',
    dates: '',
    description: '',
    sortOrder: 0,
  },
];

export const DEFAULT_PROFILE: ProfileData = {
  displayName: 'Vinoth',
  heroHeading: 'Hi, I am Vinoth',
  heroTagline:
    'an aspiring technology creator exploring computer science, coding and creative digital projects',
  contactCtaLabel: 'Contact Me',
  navAboutLabel: 'About',
  navPriceLabel: 'Price',
  navProjectsLabel: 'Projects',
  navContactLabel: 'Contact',
  showHeroSideModules: true,
  heroLeftLabel: 'Academic // Focus',
  heroLeftTitle: 'Integrated M.Tech · CSE',
  heroLeftSubtitle: 'VIT-AP University',
  heroLeftTags: ['3D Modeling', 'Rendering', 'Motion Design'],
  heroRightLabel: 'Creator // Disciplines',
  heroRightTitle: 'Web & 3D Creator',
  heroRightSubtitle:
    'Focusing on branding, web design, user experience, and creative digital builds.',
  heroRightTags: ['Branding', 'Web Design', '3D Projects'],
  heroInteractionHint: 'Interactive Portrait · Move cursor or drag',
  aboutHeading: 'About me',
  aboutParagraph:
    "With more than five years of experience in design, i focus on branding, web design, and user experience, i truly enjoy working with businesses that aim to stand out and present their best image. Let's build something incredible together!",
  bioText: '',
  servicesHeading: 'Services',
  projectsHeading: 'Project',
  footerText: 'Vinoth · Portfolio',
  profileImageUrl: VINOTH_REFERENCE_PHOTO_URL,
  educationSummary: 'Integrated M.Tech, Computer Science and Engineering, VIT-AP University',
  email: 'vinoth.contact@example.com',
  contactDestination: 'mailto:vinoth.contact@example.com',
  location: 'VIT-AP University (Editable)',
  linkedinUrl: '',
  githubUrl: '',
  extraSocials: [],
  resumeUrl: '',
  resumeFileName: '',
  resumeUploadedAt: null,
};

export const DEFAULT_PORTFOLIO_PAYLOAD: PortfolioPayload = {
  profile: DEFAULT_PROFILE,
  skills: DEFAULT_SKILLS,
  education: DEFAULT_EDUCATION,
  projects: DEFAULT_PROJECTS,
  services: DEFAULT_SERVICES,
  activePortraitAssets: null,
  layouts: {},
};

export const PORTRAIT_REQUIRED_KEYS: {
  key: string;
  group: 'Base & Blink' | 'Gaze (16 Directions)' | 'Hair Colors' | 'Expressions & Acts';
  label: string;
}[] = [
  { key: 'rest', group: 'Base & Blink', label: 'Neutral / Rest' },
  { key: 'half', group: 'Base & Blink', label: 'Half Blink' },
  { key: 'closed', group: 'Base & Blink', label: 'Eyes Closed' },
  { key: 'right', group: 'Gaze (16 Directions)', label: 'Look East (Right)' },
  { key: 'ene', group: 'Gaze (16 Directions)', label: 'Look ENE' },
  { key: 'upright', group: 'Gaze (16 Directions)', label: 'Look NE (Up-Right)' },
  { key: 'nne', group: 'Gaze (16 Directions)', label: 'Look NNE' },
  { key: 'up', group: 'Gaze (16 Directions)', label: 'Look North (Up)' },
  { key: 'nnw', group: 'Gaze (16 Directions)', label: 'Look NNW' },
  { key: 'wnw', group: 'Gaze (16 Directions)', label: 'Look NW / WNW' },
  { key: 'left', group: 'Gaze (16 Directions)', label: 'Look West (Left)' },
  { key: 'wsw', group: 'Gaze (16 Directions)', label: 'Look WSW' },
  { key: 'downleft', group: 'Gaze (16 Directions)', label: 'Look SW (Down-Left)' },
  { key: 'ssw', group: 'Gaze (16 Directions)', label: 'Look SSW' },
  { key: 'down', group: 'Gaze (16 Directions)', label: 'Look South (Down)' },
  { key: 'sse', group: 'Gaze (16 Directions)', label: 'Look SSE' },
  { key: 'downright', group: 'Gaze (16 Directions)', label: 'Look SE (Down-Right)' },
  { key: 'ese', group: 'Gaze (16 Directions)', label: 'Look ESE' },
  { key: 'pink', group: 'Hair Colors', label: 'Pink Hair' },
  { key: 'blue', group: 'Hair Colors', label: 'Blue Hair' },
  { key: 'blonde', group: 'Hair Colors', label: 'Blonde Hair' },
  { key: 'winkl', group: 'Expressions & Acts', label: 'Wink Left' },
  { key: 'winkr', group: 'Expressions & Acts', label: 'Wink Right' },
  { key: 'cross', group: 'Expressions & Acts', label: 'Cross-Eyed' },
  { key: 'shock', group: 'Expressions & Acts', label: 'Shock' },
  { key: 'ouch', group: 'Expressions & Acts', label: 'Ouch' },
  { key: 'scared', group: 'Expressions & Acts', label: 'Scared' },
  { key: 'angry', group: 'Expressions & Acts', label: 'Angry' },
  { key: 'cry', group: 'Expressions & Acts', label: 'Cry' },
  { key: 'grin', group: 'Expressions & Acts', label: 'Grin' },
  { key: 'laugh', group: 'Expressions & Acts', label: 'Laugh' },
  { key: 'tongue', group: 'Expressions & Acts', label: 'Tongue Out' },
  { key: 'kiss', group: 'Expressions & Acts', label: 'Kiss' },
  { key: 'smug', group: 'Expressions & Acts', label: 'Smug' },
  { key: 'shy', group: 'Expressions & Acts', label: 'Shy' },
  { key: 'hearts', group: 'Expressions & Acts', label: 'Heart Eyes' },
  { key: 'stars', group: 'Expressions & Acts', label: 'Starry Eyes' },
  { key: 'puff', group: 'Expressions & Acts', label: 'Puffed Cheeks' },
  { key: 'fish', group: 'Expressions & Acts', label: 'Fish Face' },
  { key: 'scrunch', group: 'Expressions & Acts', label: 'Scrunch' },
  { key: 'dizzy', group: 'Expressions & Acts', label: 'Dizzy' },
  { key: 'deadpan', group: 'Expressions & Acts', label: 'Deadpan' },
  { key: 'raised', group: 'Expressions & Acts', label: 'Raised Eyebrow' },
  { key: 'wind', group: 'Expressions & Acts', label: 'Windblown Hair' },
  { key: 'sick', group: 'Expressions & Acts', label: 'Sick / Dizzy' },
  { key: 'snore', group: 'Expressions & Acts', label: 'Snore' },
  { key: 'yawn1', group: 'Expressions & Acts', label: 'Yawn Step 1' },
  { key: 'yawn2', group: 'Expressions & Acts', label: 'Yawn Step 2' },
  { key: 'yawn', group: 'Expressions & Acts', label: 'Yawn Peak' },
  { key: 'yawn4', group: 'Expressions & Acts', label: 'Yawn Finish' },
  { key: 'whistle1', group: 'Expressions & Acts', label: 'Whistle 1' },
  { key: 'whistle2', group: 'Expressions & Acts', label: 'Whistle 2' },
  { key: 'sneeze1', group: 'Expressions & Acts', label: 'Sneeze Windup' },
  { key: 'sneeze2', group: 'Expressions & Acts', label: 'Sneeze Blast' },
  { key: 'gum1', group: 'Expressions & Acts', label: 'Gum Bubble Small' },
  { key: 'gum2', group: 'Expressions & Acts', label: 'Gum Bubble Medium' },
  { key: 'gum3', group: 'Expressions & Acts', label: 'Gum Bubble Large' },
  { key: 'gumpop', group: 'Expressions & Acts', label: 'Gum Pop' },
];
