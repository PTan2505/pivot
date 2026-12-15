// Pure, isomorphic definitions shared by the server and the browser.

import type { CssVars } from "./css-vars";

export const RESOURCE_TYPES = [
  "reference",
  "library",
  "component",
  "media",
  "icon",
  "animation",
  "typography",
  "prompt",
  "skill",
  "snippet",
  "rule",
  "checklist",
  "mcp",
  "source",
  "my_design",
] as const;

export type ResourceType = (typeof RESOURCE_TYPES)[number];

export const TAG_KINDS = ["tag", "pageType", "domain", "visualStyle", "uiPattern", "technology"] as const;
export type TagKind = (typeof TAG_KINDS)[number];

export const TAG_KIND_LABELS: Record<TagKind, string> = {
  tag: "Tags",
  pageType: "Page type",
  domain: "Domain",
  visualStyle: "Style",
  uiPattern: "Pattern",
  technology: "Technology",
};

/** Suggested facet values, seeded on first run. Users can add their own. */
export const FACET_SUGGESTIONS: Record<Exclude<TagKind, "tag">, string[]> = {
  pageType: [
    "Landing page",
    "Dashboard",
    "Admin",
    "Settings",
    "Pricing",
    "Onboarding",
    "Auth",
    "Docs",
    "Blog",
    "Portfolio",
    "Checkout",
    "Profile",
  ],
  domain: [
    "SaaS",
    "CRM",
    "E-commerce",
    "Fintech",
    "Developer tool",
    "AI",
    "Health",
    "Education",
    "Social",
    "Media",
    "Productivity",
  ],
  visualStyle: [
    "Minimal",
    "Dark",
    "Brutalist",
    "Glassmorphism",
    "Editorial",
    "Playful",
    "Futuristic",
    "Pixel art",
    "Corporate",
    "Retro",
    "Bento",
  ],
  uiPattern: [
    "Sidebar",
    "Data table",
    "Modal",
    "Command palette",
    "Kanban",
    "Charts",
    "Form",
    "Empty state",
    "Navigation",
    "Cards",
    "Hero",
    "Pricing table",
  ],
  technology: [
    "React",
    "Next.js",
    "Tailwind CSS",
    "shadcn/ui",
    "Framer Motion",
    "GSAP",
    "Three.js",
    "Radix UI",
    "Vue",
    "Svelte",
    "Lottie",
    "CSS",
  ],
};

export type ContentKind = "none" | "markdown" | "code" | "json";

export interface ResourceTypeDef {
  type: ResourceType;
  label: string;
  plural: string;
  /** One line on what this type holds, shown in the navbar menu. */
  blurb: string;
  group: "visual" | "knowledge";
  /** Lucide icon name, resolved in the web app. */
  icon: string;
  /** Card leads with an image (cover asset) rather than text. */
  visual: boolean;
  url: "primary" | "optional";
  content: ContentKind;
  facets: Exclude<TagKind, "tag">[];
  /** Type-specific meta fields rendered in the detail form. */
  fields: MetaField[];
  /** Folder used inside an export bundle. */
  exportDir: string;
}

export type MetaField =
  | { key: string; label: string; kind: "text"; placeholder?: string }
  | { key: string; label: string; kind: "textarea"; placeholder?: string }
  | { key: string; label: string; kind: "list"; placeholder?: string }
  | { key: string; label: string; kind: "select"; options: readonly { value: string; label: string }[]; hint?: string }
  | { key: string; label: string; kind: "colors" };

/** What you go to a source site to find. Sources are grouped by these on their tab. */
export const SOURCE_CATEGORIES = [
  { value: "inspiration", label: "Inspiration", hint: "Whole sites, landing pages and visual direction" },
  { value: "product-ui", label: "Product UI", hint: "Screens and flows from real apps" },
  {
    value: "styles-systems",
    label: "Styles & Systems",
    hint: "Visual styles, design systems and how others build components",
  },
  { value: "components", label: "Components", hint: "Components with code you can copy" },
  { value: "motion", label: "Motion", hint: "Animation, effects and micro-interactions" },
  { value: "type-color", label: "Type & Color", hint: "Fonts, pairings and palettes" },
  { value: "assets", label: "Assets", hint: "Icons and illustrations" },
] as const;
export type SourceCategory = (typeof SOURCE_CATEGORIES)[number]["value"];

export const SOURCE_PRICING = [
  { value: "free", label: "Free" },
  { value: "freemium", label: "Freemium" },
  { value: "paid", label: "Paid" },
] as const;

/** `searchUrl` holds a template where `{q}` stands for the URL-encoded query. */
export function sourceSearchUrl(template: string, query: string) {
  return template.replaceAll("{q}", encodeURIComponent(query.trim()));
}

const purpose: MetaField = { key: "purpose", label: "Purpose", kind: "text", placeholder: "What is this for?" };

export const TYPE_DEFS: Record<ResourceType, ResourceTypeDef> = {
  reference: {
    type: "reference",
    label: "Reference",
    plural: "References",
    blurb: "Pages and screens worth studying",
    group: "visual",
    icon: "globe",
    visual: true,
    url: "primary",
    content: "none",
    facets: ["pageType", "domain", "visualStyle", "uiPattern"],
    fields: [],
    exportDir: "references",
  },
  library: {
    type: "library",
    label: "UI Library",
    plural: "UI Libraries",
    blurb: "Component kits and design-system docs",
    group: "visual",
    icon: "library",
    visual: true,
    url: "primary",
    content: "none",
    facets: ["technology", "visualStyle"],
    fields: [],
    exportDir: "libraries",
  },
  component: {
    type: "component",
    label: "Component",
    plural: "Components",
    blurb: "Components with code you built with",
    group: "visual",
    icon: "blocks",
    visual: true,
    url: "primary",
    content: "code",
    facets: ["technology", "uiPattern", "visualStyle"],
    fields: [],
    exportDir: "components",
  },
  media: {
    type: "media",
    label: "Image & Video",
    plural: "Images & Videos",
    blurb: "Screenshots, mood images and clips",
    group: "visual",
    icon: "image",
    visual: true,
    url: "optional",
    content: "none",
    facets: ["pageType", "visualStyle", "uiPattern"],
    fields: [],
    exportDir: "media",
  },
  icon: {
    type: "icon",
    label: "Icon & SVG",
    plural: "Icons & SVGs",
    blurb: "Icon sets, logos and SVG art",
    group: "visual",
    icon: "shapes",
    visual: true,
    url: "optional",
    content: "none",
    facets: ["visualStyle"],
    fields: [],
    exportDir: "icons",
  },
  animation: {
    type: "animation",
    label: "Animation",
    plural: "Animations",
    blurb: "Lottie files, motion code and recordings",
    group: "visual",
    icon: "sparkles",
    visual: true,
    url: "optional",
    content: "code",
    facets: ["technology", "uiPattern"],
    fields: [{ key: "language", label: "Code language", kind: "text", placeholder: "css, tsx…" }],
    exportDir: "animations",
  },
  typography: {
    type: "typography",
    label: "Font & Palette",
    plural: "Fonts & Palettes",
    blurb: "Typefaces, pairings and color palettes",
    group: "visual",
    icon: "palette",
    visual: true,
    url: "optional",
    content: "none",
    facets: ["visualStyle", "domain"],
    fields: [
      { key: "colors", label: "Colors", kind: "colors" },
      { key: "fonts", label: "Fonts", kind: "list", placeholder: "Inter, Geist Mono…" },
    ],
    exportDir: "typography",
  },
  prompt: {
    type: "prompt",
    label: "Prompt",
    plural: "Prompts & Briefs",
    blurb: "Briefs with {{variables}} to reuse",
    group: "knowledge",
    icon: "message-square-text",
    visual: false,
    url: "optional",
    content: "markdown",
    facets: ["technology", "pageType"],
    fields: [purpose],
    exportDir: "prompts",
  },
  skill: {
    type: "skill",
    label: "Skill",
    plural: "Skills",
    blurb: "Claude Code skills, grouped by pack",
    group: "knowledge",
    icon: "wand",
    visual: false,
    url: "optional",
    content: "markdown",
    facets: ["technology"],
    fields: [
      {
        key: "whenToUse",
        label: "When to use",
        kind: "textarea",
        placeholder: "Which tasks or projects is this skill good for?",
      },
    ],
    exportDir: "skills",
  },
  snippet: {
    type: "snippet",
    label: "Snippet",
    plural: "Code Snippets",
    blurb: "Code to copy into your projects",
    group: "knowledge",
    icon: "code",
    visual: false,
    url: "optional",
    content: "code",
    facets: ["technology", "uiPattern"],
    fields: [{ key: "language", label: "Language", kind: "text", placeholder: "tsx" }],
    exportDir: "snippets",
  },
  rule: {
    type: "rule",
    label: "Coding Rule",
    plural: "Coding Rules",
    blurb: "Conventions to hand to an AI agent",
    group: "knowledge",
    icon: "scroll-text",
    visual: false,
    url: "optional",
    content: "markdown",
    facets: ["technology"],
    fields: [purpose],
    exportDir: "rules",
  },
  checklist: {
    type: "checklist",
    label: "Checklist",
    plural: "Checklists & SOPs",
    blurb: "Steps to run before you ship",
    group: "knowledge",
    icon: "list-checks",
    visual: false,
    url: "optional",
    content: "markdown",
    facets: ["technology"],
    fields: [purpose],
    exportDir: "checklists",
  },
  mcp: {
    type: "mcp",
    label: "MCP Config",
    plural: "MCP Configs",
    blurb: "Server configs for Claude Code",
    group: "knowledge",
    icon: "plug",
    visual: false,
    url: "optional",
    content: "json",
    facets: ["technology"],
    fields: [{ key: "serverName", label: "Server name", kind: "text", placeholder: "figma" }],
    exportDir: "mcp",
  },
  source: {
    type: "source",
    label: "Source",
    plural: "Sources",
    blurb: "Sites to browse for references",
    group: "visual",
    icon: "compass",
    visual: true,
    url: "primary",
    content: "none",
    facets: [],
    fields: [
      { key: "category", label: "Category", kind: "select", options: SOURCE_CATEGORIES },
      { key: "searchUrl", label: "Search URL", kind: "text", placeholder: "https://dribbble.com/search/{q}" },
      { key: "pricing", label: "Pricing", kind: "select", options: SOURCE_PRICING },
      { key: "platforms", label: "Covers", kind: "list", placeholder: "web, ios, android" },
      { key: "whenToUse", label: "When to use", kind: "textarea", placeholder: "What do you come here for?" },
    ],
    exportDir: "sources",
  },
  my_design: {
    type: "my_design",
    label: "My design",
    plural: "My designs",
    blurb: "Designs you or Claude made, kept to rebuild exactly",
    group: "visual",
    icon: "gem",
    visual: true,
    url: "optional",
    content: "code",
    facets: ["pageType", "uiPattern", "visualStyle", "technology"],
    fields: [],
    exportDir: "my-designs",
  },
};

/** The app's top-level sections, shown in the navbar. Every type belongs to exactly one. */
export const SECTIONS = [
  {
    id: "library",
    label: "Library",
    types: ["reference", "library", "component", "media", "icon", "animation", "typography"],
  },
  { id: "my-designs", label: "My designs", types: ["my_design"] },
  { id: "knowledge", label: "Knowledge", types: ["prompt", "snippet", "rule", "checklist", "mcp"] },
  { id: "sources", label: "Sources", types: ["source"] },
  { id: "skills", label: "Skills", types: ["skill"] },
] as const satisfies readonly { id: string; label: string; types: readonly ResourceType[] }[];

export type SectionId = (typeof SECTIONS)[number]["id"];
export type Section = { id: SectionId; label: string; types: readonly ResourceType[] };

export function sectionOf(type: ResourceType): Section {
  return SECTIONS.find((s) => (s.types as readonly ResourceType[]).includes(type))!;
}

export function isSectionId(v: unknown): v is SectionId {
  return SECTIONS.some((s) => s.id === v);
}

/**
 * Everything outside PIVOT's design job: the Knowledge and Skills sections and their types. They are hidden from the
 * navigation, Add, ⌘K, the extension and MCP unless the "Other resource types" setting is on; their items stay in the
 * library and keep opening by link.
 */
export const OTHER_SECTION_IDS = ["knowledge", "skills"] as const satisfies readonly SectionId[];
export const OTHER_TYPES = [
  "prompt",
  "skill",
  "snippet",
  "rule",
  "checklist",
  "mcp",
] as const satisfies readonly ResourceType[];

export function isOtherType(type: ResourceType): boolean {
  return (OTHER_TYPES as readonly ResourceType[]).includes(type);
}

export function isOtherSection(id: SectionId): boolean {
  return (OTHER_SECTION_IDS as readonly SectionId[]).includes(id);
}

/** The sections shown in the navigation for this setting. */
export function visibleSections(showOther: boolean): readonly Section[] {
  return showOther ? SECTIONS : SECTIONS.filter((s) => !isOtherSection(s.id));
}

/** The types offered for adding, picking and searching for this setting. */
export function visibleTypes(showOther: boolean): ResourceType[] {
  return showOther ? [...RESOURCE_TYPES] : RESOURCE_TYPES.filter((t) => !isOtherType(t));
}

/**
 * Types PIVOT creates itself: a component (`save_component`) and one of the owner's designs (`save_my_design`) are
 * saved with their code by the agent, never added or changed into by hand. They show and filter like the others, but
 * aren't offered to add.
 */
export const AGENT_TYPES = ["component", "my_design"] as const satisfies readonly ResourceType[];

export function isAgentType(type: ResourceType): boolean {
  return (AGENT_TYPES as readonly ResourceType[]).includes(type);
}

/** The types offered for adding by hand (Add, the URL dialog, the extension) for this setting. */
export function addableTypes(showOther: boolean): ResourceType[] {
  return visibleTypes(showOther).filter((t) => !isAgentType(t));
}

/** App-wide display settings (`app_settings` key `ui`). */
export interface UiSettings {
  /** Show the Knowledge and Skills sections, their types, Export and Share package. Off by default. */
  showOtherTypes: boolean;
}

export const DEFAULT_UI_SETTINGS: UiSettings = { showOtherTypes: false };

export function isResourceType(v: unknown): v is ResourceType {
  return typeof v === "string" && (RESOURCE_TYPES as readonly string[]).includes(v);
}

export type AssetKind = "image" | "svg" | "video" | "lottie" | "font" | "text" | "other";
/**
 * `screenshot` / `screenshot-full` are the Latest server capture. `-original` keeps the first successful capture once
 * a retake replaces it, and `-variant` holds the other colour scheme when both were captured.
 */
export type AssetRole =
  | "screenshot"
  | "screenshot-full"
  | "screenshot-original"
  | "screenshot-full-original"
  | "screenshot-variant"
  | "screenshot-full-variant"
  /** Tablet or mobile captures, taken on request; `meta.viewportName` says which. */
  | "screenshot-responsive"
  | "screenshot-full-responsive"
  /** A recording of the page scrolling, and still frames from it, taken on request. */
  | "motion-video"
  | "motion-keyframe"
  /** The recording's motion as numbers (JSON, `MotionTrack` in motion-track.ts): what moved, when, how and how long. */
  | "motion-track"
  /** A filmstrip of one motion-track item, cut from the recording's video; `meta.item` is the item's id. */
  | "motion-strip"
  /** An interaction state (hover, open menu, error…) captured from the tab; `meta.state` names it. */
  | "state"
  /**
   * A component's preview: one self-contained HTML file, served only by the preview origin (preview-server.ts), never
   * as a page on PIVOT's own origin (its file is stored as text/plain).
   */
  | "component-preview"
  /**
   * PIVOT's own screenshot of a built preview, desktop or phone (`meta.component.preview.recording` says which), taken
   * by the cloud builder (record-page.ts). The desktop one is the card's cover unless the owner chose another.
   */
  | "preview-shot"
  /** PIVOT's own short video of a built preview (WebM), taken with the screenshots. */
  | "preview-video"
  /**
   * (added 2026-12-09) PIVOT's screenshot of a component's preview as the fidelity check saw it: light theme, at the
   * size of 21st's image (`meta.component.preview.fidelity.images.pivot`).
   */
  | "preview-check"
  /** (added 2026-12-09) 21st's own preview image of a component, kept to compare with (`fidelity.images.reference`). */
  | "preview-reference"
  /** One of a saved design's own files that isn't code (SVG, font, model, image); its path is in `meta.myDesign.assets`. */
  | "design-asset"
  /** A screenshot of a saved design as it looked when saved (`meta.viewport` on the link's asset: desktop or mobile). */
  | "design-shot"
  /** A short recording of a saved design that moves. */
  | "design-video"
  | "attachment";
/** `partial`: the first screen was saved but the full page wasn't. `cancelled`: stopped by the user. */
export type CaptureStatus = "pending" | "done" | "partial" | "failed" | "cancelled";
/** Separate from the status: a completed capture can still look wrong (blank, a sign-in wall, broken images). */
export type CaptureQuality = "looks_good" | "needs_review" | "unavailable";
export type CaptureTheme = "light" | "dark" | "both";

/** What one capture is asked to do. Unset fields fall back to the capture settings. */
export interface CaptureOptions {
  /** Click "Load more"-style buttons while walking the page. Off unless asked for. */
  expandContent?: boolean;
  theme?: CaptureTheme;
  /** Extra real viewports to capture in the same reference, on request. */
  viewports?: ResponsiveViewport[];
  /** Record the page scrolling (video + keyframes), on request. */
  motion?: boolean;
}

export type ResponsiveViewport = "tablet" | "mobile";

/** Real browser sizes for responsive captures (not a scaled-down desktop). */
export const RESPONSIVE_VIEWPORTS: Record<ResponsiveViewport, { width: number; height: number; mobile: boolean }> = {
  tablet: { width: 820, height: 1180, mobile: true },
  mobile: { width: 390, height: 844, mobile: true },
};

export interface CaptureSettings {
  expandContent: boolean;
  theme: CaptureTheme;
}

export const DEFAULT_CAPTURE_SETTINGS: CaptureSettings = { expandContent: false, theme: "dark" };

/** `deferred`: a "capture later" request; it runs only when you start it. */
export type CaptureAttemptStatus =
  "deferred" | "queued" | "capturing" | "completed" | "partial" | "failed" | "cancelled";

export interface CaptureAttemptDTO {
  id: string;
  resourceId: string;
  method: "server" | "extension";
  status: CaptureAttemptStatus;
  quality: CaptureQuality | null;
  qualityReasons: string[];
  error: string | null;
  context: Record<string, unknown>;
  viewportAssetId: string | null;
  fullAssetId: string | null;
  requestedAt: string;
  startedAt: string | null;
  finishedAt: string | null;
}
export type SkillSyncState = "synced" | "app-changed" | "disk-changed" | "conflict" | "missing";

export interface TagDTO {
  id: string;
  kind: TagKind;
  name: string;
  count?: number;
}

export interface AssetDTO {
  id: string;
  kind: AssetKind;
  role: AssetRole;
  fileName: string;
  mimeType: string;
  size: number;
  width: number | null;
  height: number | null;
  sourceUrl: string | null;
  notes: string;
  /** For screenshots: colorScheme, viewport, capturedAt, finalUrl. */
  meta: Record<string, unknown>;
  createdAt: string;
  /** Present when the file no longer exists on disk. */
  missing?: boolean;
}

export interface ResourceDTO {
  id: string;
  type: ResourceType;
  title: string;
  description: string;
  sourceUrl: string | null;
  notes: string;
  content: string;
  meta: Record<string, unknown>;
  coverAssetId: string | null;
  captureStatus: CaptureStatus | null;
  captureError: string | null;
  captureQuality: CaptureQuality | null;
  /** "needs_review": a quick save waiting in the Inbox. Separate from the capture status. */
  reviewStatus: "needs_review" | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  tags: TagDTO[];
  /** The server's full-page screenshot, if any: reference cards scroll through it on hover. */
  fullShot: { id: string; width: number | null; height: number | null } | null;
}

export interface ResourceDetailDTO extends ResourceDTO {
  assets: AssetDTO[];
  collections: { id: string; name: string }[];
  /** Notes pinned to places on its screenshots (a separate layer; pixels unchanged). */
  annotations?: AnnotationDTO[];
}

export interface CollectionDTO {
  id: string;
  name: string;
  description: string;
  count: number;
  createdAt: string;
  updatedAt: string;
}

export interface SkillStatusDTO {
  resourceId: string | null;
  skillName: string;
  state: SkillSyncState | "untracked";
  dirPath: string;
  isSymlink: boolean;
  /** Plugin skills are read-only in the app. */
  readonly: boolean;
}

export interface SkillPackDTO {
  id: string;
  name: string;
  author: string | null;
  kind: "repo" | "plugin" | "author" | "local";
  repoUrl: string | null;
  homepage: string | null;
  description: string;
  count: number;
}

// ---- Search for agents (MCP) and paged API callers ----

export const SEARCH_SORTS = ["relevance", "updated", "created", "oldest", "title"] as const;
export type SearchSort = (typeof SEARCH_SORTS)[number];

export interface SearchRequest {
  query?: string;
  /** Types to search; defaults to references. Ignored when `section` is set. */
  types?: ResourceType[];
  section?: SectionId;
  /** Facets or tags by name, all required (AND), matched case-insensitively. */
  facets?: { kind: TagKind; name: string }[];
  collectionId?: string;
  /** Only resources saved from this source (a source resource id). */
  sourceId?: string;
  /** `relevance` (the default with a query) ranks title, then tag, then description matches; otherwise recently edited. */
  sort?: SearchSort;
  /** 1–50, default 20. */
  limit?: number;
  /** From the previous page's `nextCursor`. */
  cursor?: string | null;
}

/** One result, small enough for an agent's context: no storage paths, no asset ids, no notes or content. */
export interface SearchHit {
  id: string;
  type: ResourceType;
  title: string;
  /** "attio.com", never the full tracking URL. */
  host: string | null;
  /** http(s) only. */
  sourceUrl: string | null;
  /** Up to 280 characters. */
  description: string;
  /** Facets first, then plain tags; at most 8. */
  facets: { kind: TagKind; name: string }[];
  hasScreenshot: boolean;
  /** One of the owner's designs: its kind (never its code). */
  myDesign?: { kind: MyDesignKind };
  createdAt: string;
  updatedAt: string;
}

export interface SearchPage {
  results: SearchHit[];
  total: number;
  nextCursor: string | null;
  sort: SearchSort;
  /** Requested facets that don't exist in the library; the result is then empty. */
  unknownFacets?: { kind: TagKind; name: string }[];
}

// ---- Hybrid search: external providers (docs/hybrid-search-plan.md) ----

/** One search box, three scopes. `all` is the default. */
export const SEARCH_SCOPES = ["all", "library", "external"] as const;
export type SearchScope = (typeof SEARCH_SCOPES)[number];

/** Providers PIVOT searches directly. Free, keyless public catalogs only (Free-First). */
export const DIRECT_PROVIDER_IDS = ["magicui", "reactbits", "shadcn", "canvasui"] as const;
export type DirectProviderId = (typeof DIRECT_PROVIDER_IDS)[number];

/** A real result from a direct provider's catalog: a component page, never a search page. */
export interface ExternalResult {
  kind: "external";
  provider: DirectProviderId;
  providerName: string;
  /** The provider's own id for the item (its registry name). */
  externalId: string;
  title: string;
  /** Plain text, at most 280 characters; empty when the catalog has none. */
  description: string;
  /** The item's page on the provider's site (http/https). */
  url: string;
  /** False when the catalog had no confirmed page for this item, so `url` is the provider's catalog page instead. */
  linkVerified: boolean;
  categories: string[];
  licence: { name: string; url: string };
  /** `metadataAndLink`: the licence restricts the code, so only the title, description and link are shown. */
  licenceMode: "full" | "metadataAndLink";
  attribution: string;
  /** Always true: it came from the provider's own catalog, not from a search URL. */
  verified: true;
  /** When the catalog behind this result was synced. */
  retrievedAt: string;
  /** Already in the library (same URL): open that instead of saving again. */
  saved: { resourceId: string } | null;
}

/** A search page on a site PIVOT doesn't search directly: opens there, never shown as a reference. */
export interface LinkOutResult {
  kind: "linkOut";
  name: string;
  host: string;
  category: string;
  searchUrl: string;
  /** One of the user's saved sources. */
  saved: boolean;
  /** Search pages are never verified references. */
  verified: false;
}

export type ProviderSearchStatus = "ok" | "stale" | "unavailable" | "disabled";

export interface ProviderResults {
  id: DirectProviderId;
  name: string;
  host: string;
  homepage: string;
  licence: { name: string; url: string };
  /** `stale`: the last sync failed and an older copy of the catalog answered. */
  status: ProviderSearchStatus;
  message?: string;
  syncedAt: string | null;
  /** All matches in the catalog; `results` holds the first `limit`. */
  total: number;
  results: ExternalResult[];
}

export interface ExternalSearchPage {
  query: string;
  providers: ProviderResults[];
  linkOuts: LinkOutResult[];
}

/**
 * The page only when it answers this query. While a new query loads, the previous page may still be at hand; it must
 * never be shown as if it were the new query's results.
 */
export function externalPageFor(page: ExternalSearchPage | undefined | null, query: string) {
  return page && page.query === query.trim() ? page : null;
}

/** Per-provider switches and catalog state, for Settings › Search. */
export interface DirectProviderInfo {
  id: DirectProviderId;
  name: string;
  host: string;
  homepage: string;
  licence: { name: string; url: string };
  /** What PIVOT may show: everything in the catalog (`full`) or only titles, descriptions and links. */
  licenceMode: "full" | "metadataAndLink";
  enabled: boolean;
  syncedAt: string | null;
  items: number | null;
  /** Why the catalog storage (R2) couldn't be read, or that it isn't configured. */
  storageError?: string;
}

/** How two references relate. Theme, viewport, Original/Latest and states are assets of one reference, not links. */
export const LINK_KINDS = ["same_source_page", "part_of", "related_to", "variant_of", "newer_version_of"] as const;
export type LinkKind = (typeof LINK_KINDS)[number];

export const LINK_LABELS: Record<LinkKind, { out: string; in: string }> = {
  same_source_page: { out: "Same page as", in: "Same page as" },
  part_of: { out: "Part of", in: "Has section" },
  related_to: { out: "Related to", in: "Related to" },
  variant_of: { out: "Variant of", in: "Has variant" },
  newer_version_of: { out: "Newer version of", in: "Older version of" },
};

export interface ResourceLinkDTO {
  id: string;
  kind: LinkKind;
  /** "out": this reference is the link's `from`. */
  direction: "out" | "in";
  /** False for a suggestion waiting to be accepted. */
  confirmed: boolean;
  origin: "auto" | "user" | "agent";
  other: { id: string; title: string; type: string; coverAssetId: string | null };
  createdAt: string;
}

export const DESIGN_MILESTONES = ["initial", "approved", "major_change"] as const;
export type DesignMilestone = (typeof DESIGN_MILESTONES)[number];
/** The decisions recorded through record_design_decision (approvals are the user's: in PIVOT, or in the chat via record_chat_approval). */
export const DESIGN_DECISION_KINDS = ["approval", "change", "deviation"] as const;
export type DesignDecisionKind = (typeof DESIGN_DECISION_KINDS)[number];
/** What a session's history holds: those decisions, and the QA reports recorded through record_design_qa. */
export type DesignRecordKind = DesignDecisionKind | "qa";

/** How big the work QA checked was: a new design (pivot:design), or a Minor or Major redesign (pivot:redesign). */
export const DESIGN_QA_LEVELS = ["new", "minor", "major"] as const;
export type DesignQaLevel = (typeof DESIGN_QA_LEVELS)[number];
/** Whether impeccable's detector ran in the slop check. */
export const DESIGN_QA_DETECTOR = ["ran", "not_installed", "failed"] as const;
/** A specialist's run label (specialists.md §1), or none with the user's words. */
export const SPECIALIST_RUN_LABELS = ["ran (skill)", "ran (script)", "consulted", "unavailable", "none"] as const;
export const SPECIALIST_PHASES = ["brief", "mockups", "build", "qa"] as const;

// ---- Skill stack (docs/skill-stack-plan.md) ----------------------------------------------------------------------

/** The jobs a design specialist does; a stack holds at most one skill per role. */
export const STACK_ROLES = ["ux", "visual", "motion", "qa", "copy"] as const;
export type StackRole = (typeof STACK_ROLES)[number];
/** A skill's one label: a role, or reference (library docs), other (not design) or unclassified. */
export const SKILL_LABELS = [...STACK_ROLES, "reference", "other", "unclassified"] as const;
export type SkillLabel = (typeof SKILL_LABELS)[number];
/** Who set a label: PIVOT's rules, Claude Code through /pivot:skills, or the owner in PIVOT. */
export const SKILL_LABEL_SOURCES = ["rule", "claude", "owner"] as const;
export type SkillLabelSource = (typeof SKILL_LABEL_SOURCES)[number];
export const SKILL_ORIGINS = ["global", "plugin", "project"] as const;
export type SkillOrigin = (typeof SKILL_ORIGINS)[number];
/** Where a resolved role's skill came from, nearest first. */
export const STACK_LEVELS = ["session", "project", "default", "built-in"] as const;
export type StackLevel = (typeof STACK_LEVELS)[number];

/** The skill the workflow used before stacks existed, for each role (specialists.md §2). */
export const BUILT_IN_STACK: Record<StackRole, string> = {
  ux: "ui-ux-pro-max",
  visual: "design-taste-frontend",
  motion: "animate",
  qa: "impeccable",
  // added 2026-12-13 (design-quality-plan.md Phase 4): copy rules on the brief, a copy review at QA
  copy: "copywriting",
};

/** One level's choices: a skill name, "none" (the role is skipped), or absent (the level below decides). */
export type StackRoles = Partial<Record<StackRole, string>>;

export interface DesignSkillDTO {
  id: string;
  name: string;
  origin: SkillOrigin;
  /** The project a project skill belongs to; empty for global and plugin skills. */
  project: string;
  description: string;
  path: string;
  label: SkillLabel;
  labelSource: SkillLabelSource;
  labelReason: string;
  /** Labelled by Claude Code for an older SKILL.md: it is offered to /pivot:skills again. */
  stale: boolean;
  /** Gone from disk at the last sync; kept so a stack naming it can say so. */
  missing: boolean;
  updatedAt: string;
}

export interface DesignStackDTO {
  scope: "default" | "project";
  /** The project name, or empty for the default stack. */
  key: string;
  roles: StackRoles;
  updatedAt: string | null;
}

export interface SessionStackDTO {
  roles: StackRoles;
  /** The user's answer at the options checkpoint, word for word. */
  userWords: string;
  at: string;
}

export interface ResolvedRoleDTO {
  role: StackRole;
  /** The skill that fills the role, or null when the stack says none. */
  skill: string | null;
  from: StackLevel;
  /** False when PIVOT doesn't know the skill or it was missing at the last sync. */
  installed: boolean;
  origin: SkillOrigin | null;
  description: string;
}

export interface ResolvedStackDTO {
  targetProject: string;
  sessionId: string | null;
  roles: ResolvedRoleDTO[];
  /** When the skills were last synced from disk; null before the first sync. */
  syncedAt: string | null;
}

/** The QA report an agent records before marking a session done (record_design_qa). */
export interface DesignQaInput {
  level: DesignQaLevel;
  /** One line: the outcome of QA. */
  summary: string;
  slopCheck: {
    detector: { status: (typeof DESIGN_QA_DETECTOR)[number]; result: string };
    /** What the checklist against DESIGN.md found, or that it found nothing. */
    checklist: string;
    /** The text critique: required for a new design and a Major redesign. */
    critique?: string;
  };
  /** The specialist ledger: who ran at which phase, with its run label and outcome. */
  specialists: {
    name: string;
    phase: (typeof SPECIALIST_PHASES)[number];
    run: (typeof SPECIALIST_RUN_LABELS)[number];
    outcome: string;
  }[];
  /** Checks that were blocked or not run: unverified, never passed. */
  unverified: string[];
}
export const DESIGN_STATUSES = ["exploring", "approved", "building", "done", "abandoned"] as const;
export type DesignStatus = (typeof DESIGN_STATUSES)[number];

/**
 * A repo a design session is for. `key` is the normalised git remote (`github.com/viliha/website`), or `local:<folder>`
 * for a repo without one; `name` is what PIVOT shows ("website"). Two clones of one remote are one repo.
 */
export interface DesignRepo {
  key: string;
  name: string;
  /** The normalised remote (host/owner/name), when the repo has one. */
  remote?: string;
}

/** A project design sessions are grouped by: the folder a Claude Code session was opened in, named by the owner. */
export interface DesignProjectDTO {
  id: string;
  name: string;
  /** Its folders (canonical paths); empty for a project made from old sessions. */
  paths: string[];
  /** Every repo its sessions are for, by name. */
  repos: DesignRepo[];
  sessionCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface DesignSessionDTO {
  id: string;
  title: string;
  targetProject: string;
  /** The project it is grouped in, or null: not sorted yet. */
  project: { id: string; name: string } | null;
  repos: DesignRepo[];
  surface: string;
  status: DesignStatus;
  /** When the session last went back to exploring; approvals recorded before it no longer count. */
  approvalResetAt: string | null;
  /** The skill stack the user chose for this session, or null (the project's or the default applies). */
  stack?: SessionStackDTO | null;
  createdAt: string;
  updatedAt: string;
}

export interface DesignSnapshotDTO {
  id: string;
  sessionId: string;
  milestone: DesignMilestone;
  markdown: string;
  referenceIds: string[];
  note: string;
  createdAt: string;
}

/** Who recorded a decision: the agent through MCP, or the owner by pressing Approve on a mockup in PIVOT. */
/**
 * agent: recorded by the agent; owner: the user approved in PIVOT with the owner passphrase; chat: the user approved in
 * the chat and the agent recorded it with their words (owner's choice, 2026-11-15: PIVOT can't check those words).
 */
export const DESIGN_DECISION_SOURCES = ["agent", "owner", "chat"] as const;
export type DesignDecisionSource = (typeof DESIGN_DECISION_SOURCES)[number];

/**
 * What an approval is bound to: one mockup version and its content digest when it was approved. `status` compares
 * that digest with the version as stored now: bound, changed (the content differs) or missing (the version is gone).
 */
export interface DesignApprovalBindingDTO {
  mockupId: string;
  digest: string;
  status: "bound" | "changed" | "missing";
  /** The digest of the DESIGN.md change the version's round proposed, when it proposed one: what was approved with it. */
  designSystemDigest?: string | null;
}

/** A change to the target project's DESIGN.md that a round proposes, written only after the owner approves the round. */
export interface DesignSystemChange {
  /** One line: what changes in the project's style. */
  summary: string;
  /** The change as Markdown: the new text of the sections it touches, or a diff. */
  markdown: string;
}

/** What an agent said about a round when it saved it. */
export interface DesignRoundDTO {
  round: number;
  /** The owner's feedback this round answers. */
  addressesFeedback: string[];
  designSystemChange: (DesignSystemChange & { digest: string }) | null;
  createdAt: string;
}

export interface DesignFeedbackPin {
  /** Where on the version's full-page render at the feedback's `width`, in its pixels. */
  x: number;
  y: number;
  text: string;
  /**
   * The pin's number as the owner saw it (stable in a draft, gaps allowed, so "pin 3" in the text still names it).
   * Missing on older feedback: the pin's position in the list, from 1.
   */
  n?: number;
  /**
   * The element the owner selected for this note (the Select tool): measured by PIVOT on the same render, or, for a
   * live note, as the interactive preview saw it.
   */
  element?: DesignFeedbackElement;
  /**
   * Seen in the interactive preview with the version's scripts running: the element and the crop are what the preview
   * captured (scripts may have made them), not PIVOT's render.
   */
  live?: boolean;
  /** The viewport height of the frame the note was made in, when it wasn't 900 (`100vh` depends on it). */
  vh?: number;
  /** A live note's crop, kept in the blob store by its sha256 (JPEG), and the part of the page it shows. */
  capture?: { sha256: string; region: { left: number; top: number; width: number; height: number } };
}

/**
 * An element of a mockup version the owner selected: found by `selector` in the version's HTML, described from PIVOT's
 * own element map of the render at the feedback's `width` (never from what the page sent), with its HTML trimmed.
 */
export interface DesignFeedbackElement {
  selector: string;
  tag: string;
  id?: string;
  classes?: string[];
  /** Its own text, up to 80 characters. */
  text?: string;
  /** aria-label, alt, placeholder or title. */
  label?: string;
  /** Where it is on the render, in its pixels. */
  box: { x: number; y: number; w: number; h: number };
  /** Its HTML, trimmed (long attributes and data: URIs shortened, svg insides left out, 2,000 characters). */
  html?: string;
}

/** What a tweak changes: a length (a number and its unit), a plain number, or a colour. */
export const MOCKUP_TWEAK_KINDS = ["length", "number", "color"] as const;
export type MockupTweakKind = (typeof MOCKUP_TWEAK_KINDS)[number];
/** The units a length tweak can use. */
export const MOCKUP_TWEAK_UNITS = ["px", "rem", "em", "%", "vw", "vh", "ch"] as const;
export type MockupTweakUnit = (typeof MOCKUP_TWEAK_UNITS)[number];

/**
 * A value the agent lets the owner adjust on a version: a CSS custom property its stylesheet reads (`var(--card-radius)`),
 * declared on `:root`. PIVOT's full-screen view shows a slider or a colour field for it and sets the property on the
 * page's root as the owner moves it; nothing stored changes until they send it as feedback.
 */
export interface DesignMockupTweak {
  /** The custom property, `--card-radius`. */
  name: string;
  /** What the owner reads, "Card radius". */
  label: string;
  kind: MockupTweakKind;
  /** length and number: the range and the step of the slider. */
  min?: number;
  max?: number;
  step?: number;
  /** length only: the unit the value is written with. */
  unit?: MockupTweakUnit;
  /** The value in the version's CSS: a number for length and number, `#rrggbb` for color. */
  default: number | string;
}

/** A tweak the owner sent as feedback: the value they chose, as CSS (`20px`, `1.1`, `#7c5cff`), and the version's own. */
export interface DesignFeedbackTweak {
  name: string;
  label: string;
  from: string;
  to: string;
}

/** The owner's feedback on a round, sent from PIVOT; the agent answers it with a new round. Never an approval. */
export interface DesignFeedbackDTO {
  id: string;
  sessionId: string;
  round: number;
  /** The version it is about (and its digest when sent), or null for the whole round. */
  mockupId: string | null;
  mockupDigest: string | null;
  text: string;
  /** The render width the pins sit on, or null without pins. */
  width: number | null;
  pins: DesignFeedbackPin[];
  /** Values the owner set with the version's tweaks, to bake into the next round. */
  tweaks: DesignFeedbackTweak[];
  status: "open" | "addressed";
  /** The round that answered it. */
  addressedRound: number | null;
  createdAt: string;
}

export interface DesignDecisionDTO {
  id: string;
  sessionId: string;
  kind: DesignRecordKind;
  summary: string;
  direction: string;
  details: string;
  source: DesignDecisionSource;
  /** The PIVOT mockup version it names, for decisions recorded with one; null otherwise (and for older approvals). */
  binding: DesignApprovalBindingDTO | null;
  createdAt: string;
}

/** One mockup version (without its HTML, which is served sandboxed from /api/design/mockups/[id]). */
export interface DesignMockupDTO {
  id: string;
  sessionId: string;
  snapshotId: string | null;
  round: number;
  n: number;
  title: string;
  /** Whether the version runs its own scripts; static versions never do. */
  interactive: boolean;
  /** The values the owner can adjust in the full-screen view (none for most versions). */
  tweaks: DesignMockupTweak[];
  /** The version's content identity (sha256 of its HTML and whether it is interactive); approvals are bound to it. */
  digest: string;
  createdAt: string;
}

/** A reference proposed for a design session; see `design_candidates`. */
/** What a proposed reference shows: a whole page or design (a layout), or a single component (React Bits, shadcn…). */
export const DESIGN_REFERENCE_CATEGORIES = ["layout", "component"] as const;
export type DesignReferenceCategory = (typeof DESIGN_REFERENCE_CATEGORIES)[number];

export interface DesignCandidateDTO {
  id: string;
  n: number;
  kind: "library" | "external";
  /** A whole page or design (layout), or a single component; the agent's, or inferred from the resource type or host. */
  category: DesignReferenceCategory;
  resourceId: string | null;
  title: string;
  url: string | null;
  source: string;
  why: string;
  take: string;
  avoid: string;
  /** Where the page shows a preview: the library reference's cover, or PIVOT's capture of the external page. */
  previewUrl: string | null;
  previewError: string | null;
  /** "pending" while PIVOT is still capturing an external page. */
  previewStatus: "ready" | "pending" | "failed" | "none";
  selected: boolean;
  selectedWords: string | null;
  createdAt: string;
}

export interface DesignSessionDetailDTO extends DesignSessionDTO {
  /** The approval that counts now (newest after the last return to exploring, unambiguous), or null: build only from it. */
  currentApprovalId: string | null;
  /** The QA report recorded after that approval (the newest), or null: an agent marks the session done only with one. */
  currentQaId: string | null;
  snapshots: DesignSnapshotDTO[];
  decisions: DesignDecisionDTO[];
  /** Every saved version, oldest round first. */
  mockups: DesignMockupDTO[];
  /** The references proposed for the user to pick from (gate 1), by number. */
  candidates: DesignCandidateDTO[];
  /** The owner's feedback, oldest first: `open` until a round answers it. */
  feedback: DesignFeedbackDTO[];
  /** What the agent said about each round it saved with feedback answered or a DESIGN.md change; oldest first. */
  rounds: DesignRoundDTO[];
}

export const SUGGESTION_KINDS = ["facet", "collection", "title", "description"] as const;
export type SuggestionKind = (typeof SUGGESTION_KINDS)[number];

export interface SuggestionDTO {
  id: string;
  resourceId: string;
  kind: SuggestionKind;
  value: Record<string, unknown>;
  reason: string;
  source: string;
  status: "pending" | "accepted" | "rejected";
  createdAt: string;
  /** For lists across resources (the Inbox). */
  resourceTitle?: string;
}

export interface AnnotationDTO {
  id: string;
  resourceId: string;
  assetId: string;
  kind: "pin" | "region";
  /** Fractions of the image (0–1), from its top-left corner. */
  x: number;
  y: number;
  width: number;
  height: number;
  note: string;
  author: "user" | "agent";
  createdAt: string;
}

// ---- Components (added 2026-11-23, docs/component-store-plan.md) ------------------------------------------------

export const COMPONENT_PROVIDERS = ["21st"] as const;
export type ComponentProvider = (typeof COMPONENT_PROVIDERS)[number];
export const COMPONENT_FILE_ROLES = ["component", "demo", "support"] as const;
export type ComponentFileRole = (typeof COMPONENT_FILE_ROLES)[number];
export const LICENCE_SOURCES = ["21st_result", "component_page", "user", "unknown"] as const;
export const COMPONENT_STATUSES = ["fetched", "built"] as const;
export type ComponentStatus = (typeof COMPONENT_STATUSES)[number];
export const REVIEW_VERDICTS = ["clean", "concerns_accepted", "rejected"] as const;
export type ReviewVerdict = (typeof REVIEW_VERDICTS)[number];

export interface ComponentFile {
  path: string;
  role: ComponentFileRole;
  language: string;
  code: string;
}

export interface ComponentScanFlag {
  /** network | host | dynamic-code | beyond-component | obfuscation | install-command | registry */
  kind: string;
  /** What was found, e.g. "fetch(", "eval(", "a base64 string of 412 characters". */
  what: string;
  /** The file's path, or "installCommand" / "registryDependencies". */
  file: string;
  /** 1-based; 0 when the flag isn't about a line. */
  line: number;
  excerpt: string;
}

export interface ComponentScan {
  version: number;
  /** The code hash the scan covers (component and demo files). */
  codeSha256: string;
  flags: ComponentScanFlag[];
  /** Every http(s) host named in the files. */
  hosts: string[];
}

export interface ComponentReview {
  verdict: ReviewVerdict;
  notes: string;
  /** The user's own words, kept verbatim; required for concerns_accepted. */
  userWords?: string;
  codeSha256: string;
  reviewedAt: string;
}

export interface ComponentOrigin {
  sessionId?: string;
  candidateId?: string;
  candidateN?: number;
  project?: string;
  status: ComponentStatus;
  savedAt: string;
}

/** `meta.component` of a `component` resource. Written only by PIVOT (`packages/core/src/components.ts`). */
export interface ComponentMeta {
  provider: ComponentProvider;
  /** The id 21st's get_component takes (a demo id). */
  providerId: number;
  /** "<author>/<component>/<demo>" when it can be read from the page or preview URL. */
  slug?: string;
  pageUrl: string;
  author: { username: string; name?: string; url?: string };
  licence: { spdx?: string; name?: string; source: (typeof LICENCE_SOURCES)[number] };
  files: ComponentFile[];
  npmDependencies: { name: string; version?: string }[];
  registryDependencies: string[];
  /** The registry item's CSS variables (`theme` and `light` on :root, `dark` on .dark), which the preview build puts on the page (added 2026-11-30). */
  cssVars?: CssVars;
  /** Any api_key value is replaced by the placeholder $API_KEY_21ST. */
  installCommand?: string;
  /** URLs only, never copied: 21st's media stays on 21st. */
  previewImageUrl?: string;
  videoUrl?: string;
  /** sha256 of the component and demo files (support files left out). */
  codeSha256: string;
  status: ComponentStatus;
  fetchedAt: string;
  origins: ComponentOrigin[];
  scan: ComponentScan;
  review?: ComponentReview;
  /** PIVOT's own preview (a single HTML file on the preview origin, by its sha256). */
  preview?: PreviewState;
}

/**
 * A live preview, built on this machine or on GitHub Actions (`preview-build.ts`, `cloud-build.ts`) and served by the
 * preview origin.
 */
export interface PreviewState {
  status: "none" | "building" | "ready" | "failed";
  assetId?: string;
  sha256?: string;
  /** The code it was built from (`codeSha256`), so a refresh of the code shows it is out of date. */
  builtFrom?: string;
  /** A hash of everything the build read (every file, support files too, and the dependencies), so a save that changes any of it builds again. */
  inputs?: string;
  builtAt?: string;
  error?: string;
  /** Where the latest build ran: "local" (this machine) or "cloud" (the owner's GitHub Actions builder). */
  runner?: "local" | "cloud";
  /** A cloud build's job id, so PIVOT picks the build up again after a restart. */
  job?: string;
  /** PIVOT's screenshots and video of this build (asset ids; a component's cloud build takes them). */
  recording?: { desktop: string; mobile: string; video: string };
  /** Why this build has no pictures, when taking them failed (the build itself is fine). */
  recordError?: string;
  /** (added 2026-12-09) How far this build may be from 21st's own preview (`fidelity.ts`); components only. */
  fidelity?: FidelityReport;
}

/** What a component's build tells about its look (`fidelity.ts`, docs/preview-fidelity-plan.md Phase 1). */
export interface FidelitySignals {
  /** Errors the page threw or logged while it loaded (the first few, trimmed). */
  errors: string[];
  /** Requests the preview's no-network rule refused, by host. */
  blocked: { host: string; count: number }[];
  /** Classes in the code's class strings that produced no CSS. */
  unstyled: string[];
  /** CSS variables the code reads (with no fallback) that nothing defines. */
  undefinedVars: string[];
  /** The page rendered almost nothing: its content covers under 5% of the frame. */
  empty: boolean;
}

export interface FidelityReport {
  /** `check`: at least one signal (see `reasons`); `clean`: none; `unknown`: the page couldn't be opened to check it. */
  verdict: "clean" | "check" | "unknown";
  /** Each signal in plain words. */
  reasons: string[];
  signals: FidelitySignals;
  /** Similarity to 21st's preview image (0 to 1), light theme at that image's size; it explains, it never decides. */
  score?: number;
  /** The size of 21st's preview image the score compared with. */
  reference?: { width: number; height: number };
  /** Why the page couldn't be checked, or why there is no score. */
  note?: string;
  /**
   * (added 2026-12-09) The two pictures behind it, as assets of the component: PIVOT's screenshot of the page as checked
   * (role `preview-check`) and 21st's preview image (role `preview-reference`), when each was there.
   */
  images?: { pivot?: string; reference?: string };
  checkedAt: string;
}

// ---- My designs (added 2026-11-24, docs/my-designs-plan.md) -----------------------------------------------------

export const MY_DESIGN_KINDS = [
  "component",
  "section",
  "page",
  "effect",
  "animation",
  "3d",
  "logo",
  "theme",
  "email",
] as const;
export type MyDesignKind = (typeof MY_DESIGN_KINDS)[number];
/** `component`: the design itself; `demo`: a page that shows it; `style`: CSS and tokens it needs; `support`: helpers. */
export const MY_DESIGN_FILE_ROLES = ["component", "demo", "style", "support"] as const;
export type MyDesignFileRole = (typeof MY_DESIGN_FILE_ROLES)[number];

export interface MyDesignFile {
  path: string;
  role: MyDesignFileRole;
  language: string;
  code: string;
}

/** A non-code file of the design, stored in the blob store and written back to `path` on reuse. */
export interface MyDesignAsset {
  path: string;
  assetId: string;
  sha256: string;
  size: number;
}

/** `meta.myDesign` of a `my_design` resource. Written only by PIVOT (`packages/core/src/my-designs.ts`). */
export interface MyDesignMeta {
  kind: MyDesignKind;
  files: MyDesignFile[];
  /** Exact versions, read from the source project. */
  dependencies: { name: string; version: string }[];
  /** Steps to install or set it up, in order. */
  install: string[];
  /** Markdown: where it mounts, the context it needs (DOM, CSS, fonts), props, and what to adapt in another project. */
  usage: string;
  /** The CSS custom properties it relies on, with their values in the source project. */
  tokens: { name: string; value: string }[];
  source: {
    project?: string;
    /** The source project's folder on the machine it was saved from (text only: PIVOT never reads it). */
    folder?: string;
    /** The files' original paths, relative to the project. */
    paths?: string[];
    sessionIds?: string[];
    mockupId?: string;
  };
  assets: MyDesignAsset[];
  /** sha256 of all its code files (path order). */
  codeSha256: string;
  scan: ComponentScan;
  savedAt: string;
  /** When the code was last replaced. */
  codeSavedAt: string;
  /** The live preview, built when the owner asks (Build preview on its page). */
  preview?: PreviewState;
}

// ---- A reference's style (docs/design-quality-plan.md Phase 3) ---------------------------------------------------

/** One font as the captured page renders it. */
export interface PageStyleFont {
  /** The family the page loaded as a web font, else the first named family of its stack. */
  family: string;
  webFont: boolean;
  /** CSS px. */
  size: number;
  weight: number;
  /** CSS px; 0 when the page uses `normal`. */
  lineHeight: number;
}

/** The fonts, colours, radii and surfaces a captured page really uses, stored in the resource's `meta.style`. */
export interface PageStyle {
  readAt: string;
  /** The colour scheme the page was captured in: its colours are that scheme's. */
  colorScheme?: "light" | "dark";
  fonts: { heading: PageStyleFont | null; body: PageStyleFont | null; ui: PageStyleFont | null };
  /** The distinct families above, comma-separated: what library search matches. */
  fontNames: string;
  /** The text sizes carrying the most text, largest first (px). */
  typeScale: number[];
  colors: { background: string; text: string | null; accents: string[] };
  /** The most used corner radii ("12px", or "pill" for fully rounded ends). */
  radii: string[];
  /** How cards stand off the page. */
  surfaces: "shadow" | "border" | "shadow and border" | "flat";
  /** The most common top padding of sections (px). */
  sectionPadding: number[];
}
