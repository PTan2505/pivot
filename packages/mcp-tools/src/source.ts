import type {
  UiSettings,
  DesignFeedbackDTO,
  DesignCandidateDTO,
  CollectionDTO,
  DesignDecisionKind,
  DesignMilestone,
  DesignSessionDetailDTO,
  DesignQaInput,
  DesignStatus,
  DesignRepo,
  DesignSessionDTO,
  DirectProviderId,
  ExternalSearchPage,
  SuggestionDTO,
  SuggestionKind,
  TagKind,
  ResourceDetailDTO,
  ResourceType,
  SearchPage,
  SearchRequest,
  SourceCategory,
  TagDTO,
  DesignSkillDTO,
  ResolvedStackDTO,
  SessionStackDTO,
  SkillLabel,
  StackRoles,
} from "@pivot/core/types";
import type { MotionTrack } from "@pivot/core/motion-track";
import type { ImagePart, PageSlices } from "./images";

/**
 * Where the tools get their data. The stdio server implements it over the running app's HTTP API; a remote server
 * could implement it over `@pivot/core` directly. The tools never know which.
 */
export interface PivotSource {
  search(req: SearchRequest): Promise<SearchPage>;
  /** Null when there is no such resource (trashed ones count as gone). */
  getResource(id: string): Promise<ResourceDetailDTO | null>;
  /** Every tag and facet with how many live resources carry it. */
  listTags(): Promise<TagDTO[]>;
  listCollections(): Promise<CollectionDTO[]>;
  /** Live resources per type. */
  counts(): Promise<Partial<Record<ResourceType, number>>>;
  /** Every saved source (to count them by category); a library has tens, not thousands. */
  listSources(): Promise<{ id: string; title: string; sourceUrl: string | null; meta: Record<string, unknown> }[]>;
  /** A screenshot shrunk to fit the edge Claude reads at (1568px), prepared by the app. */
  agentImage(assetId: string): Promise<ImagePart>;
  /** `count` slices of a full-page screenshot from slice `from`, 960px wide, prepared by the app. */
  agentSlices(assetId: string, from: number, count: number): Promise<PageSlices>;
  /**
   * A reference's motion track (the `motion-track` asset's JSON), or null when it can't be read. Optional: a source
   * without it serves the motion evidence alone.
   */
  motionTrack?(assetId: string): Promise<MotionTrack | null>;
  /**
   * Hybrid search, external side: free public catalogs searched by the app, plus search links for other sites.
   * Optional, so an older app (or a source without it) makes `search_external` say so instead of failing.
   */
  externalSearch?(req: {
    query: string;
    providers?: DirectProviderId[];
    limit?: number;
    /** Only catalogs and search links of this kind. */
    category?: SourceCategory;
  }): Promise<ExternalSearchPage | null>;
  /**
   * App-wide display settings: whether the types outside design (Knowledge, Skills) are shown. Optional; a source
   * without it (or an app that predates the setting) shows everything.
   */
  uiSettings?(): Promise<UiSettings>;
  /**
   * A component saved with its code, by its 21st id, its 21st page or its PIVOT id; null when PIVOT doesn't hold it.
   * Optional: an app from before the component store has none, and the tool then says nothing is saved.
   */
  findComponent?(q: {
    provider: "21st";
    providerId?: number;
    pageUrl?: string;
    resourceId?: string;
  }): Promise<ResourceDetailDTO | null>;
  /**
   * One of the owner's saved designs, by its PIVOT id or its name (exact, any case); null when PIVOT doesn't hold it.
   * Optional: an app from before My designs makes `get_my_design` say it needs an update.
   */
  findMyDesign?(q: { id?: string; name?: string }): Promise<ResourceDetailDTO | null>;
  /** A stored file's bytes, exactly as saved (a design's SVG, font or model); null when it is gone. */
  assetData?(assetId: string): Promise<Buffer | null>;
  /**
   * The skill that fills each specialist role for a project (and a session). Optional: an app from before skill stacks
   * makes `get_design_stack` say it needs an update.
   */
  designStack?(q: { targetProject?: string; sessionId?: string }): Promise<ResolvedStackDTO>;
}

/** What a skill sync changed, and the skills that need a label (docs/skill-stack-plan.md). */
export interface SkillSyncResult {
  added: number;
  updated: number;
  missing: number;
  needsLabel: DesignSkillDTO[];
  syncedAt: string;
}

/** One file going to a saved design: a non-code file with its path, a screenshot or a video. */
export interface MyDesignUploadInput {
  data: Buffer;
  fileName: string;
  mimeType: string;
  role: "design-asset" | "design-shot" | "design-video";
  /** design-asset: where it goes, relative to the design's files. */
  path?: string;
  /** design-shot: desktop or mobile. */
  viewport?: "desktop" | "mobile";
}

/**
 * Writes, kept apart from reads: briefs and decisions of a design session, suggestions, notes and new references.
 * None of them overwrites what the user confirmed. A source without them makes the write tools say so.
 */
/** A tweak as an agent declares it (the app checks it in full: packages/core/src/mockup-tweaks.ts). */
export interface DesignMockupTweakInput {
  name: string;
  label: string;
  kind: "length" | "number" | "color";
  min?: number;
  max?: number;
  step?: number;
  unit?: "px" | "rem" | "em" | "%" | "vw" | "vh" | "ch";
  default: number | string;
}

export interface PivotWriter {
  saveDesignBrief(input: {
    sessionId?: string;
    title: string;
    targetProject?: string;
    /** The Claude Code session's folder: the session's project (an app from before projects ignores it). */
    workspace?: string;
    /** The repos the design is for, by normalised remote or folder name. */
    repos?: DesignRepo[];
    surface?: string;
    milestone: DesignMilestone;
    markdown: string;
    referenceIds?: string[];
    note?: string;
  }): Promise<{
    sessionId: string;
    snapshotId: string;
    created: boolean;
    duplicate: boolean;
    /** Where the session is filed; absent from an app before projects. */
    project?: { id: string; name: string } | null;
    repos?: DesignRepo[];
  }>;
  /** The user's approval given in the chat, recorded with their words (source "chat"). Optional: an older app says so. */
  approveInChat?(
    sessionId: string,
    input: { userWords: string; mockupId?: string; mockupDigest?: string; note?: string },
  ): Promise<{ id: string; sessionId: string }>;
  recordDesignDecision(
    sessionId: string,
    input: {
      kind: DesignDecisionKind;
      summary: string;
      direction?: string;
      details?: string;
      mockupId?: string;
      mockupDigest?: string;
    },
  ): Promise<{ id: string }>;
  /**
   * Stores a round of self-contained mockup versions; the app refuses it unless the session is exploring. The round may
   * name the owner's feedback it answers and propose a change to the project's DESIGN.md (an app before mockup feedback
   * refuses those fields).
   */
  saveDesignMockups(
    sessionId: string,
    input: {
      snapshotId?: string;
      mockups: { title: string; html: string; interactive?: boolean; tweaks?: DesignMockupTweakInput[] }[];
      addressesFeedback?: string[];
      designSystemChange?: { summary: string; markdown: string };
    },
  ): Promise<{ round: number; ids: string[]; created: boolean }>;
  /**
   * The area around one of the owner's feedback pins on the version's render, its number drawn on the spot, prepared by
   * the app. Null when there is no such pin. Optional: an app before mockup feedback makes the tool say so.
   */
  feedbackPinImage?(
    feedbackId: string,
    index: number,
  ): Promise<(ImagePart & { region: { left: number; top: number; width: number; height: number } }) | null>;
  /** One piece of the owner's feedback. Optional, like feedbackPinImage. */
  getFeedback?(id: string): Promise<DesignFeedbackDTO | null>;
  /**
   * Gate 1: proposes references for a session (library ones by id, external pages by URL; PIVOT captures a preview of
   * each external page in the background). Optional, so an older app makes the tool say so.
   */
  proposeReferences?(
    sessionId: string,
    candidates: {
      resourceId?: string;
      url?: string;
      title?: string;
      source?: string;
      category?: DesignCandidateDTO["category"];
      why: string;
      take?: string;
      avoid?: string;
    }[],
  ): Promise<{ candidates: DesignCandidateDTO[] }>;
  listCandidates?(sessionId: string): Promise<DesignCandidateDTO[]>;
  /** Records the user's pick, with their own words. */
  selectReferences?(
    sessionId: string,
    input: { numbers: number[]; userWords: string },
  ): Promise<{ selected: DesignCandidateDTO[] }>;
  /** PIVOT's capture of an external candidate. */
  getCandidatePreview?(candidateId: string): Promise<{ data: Buffer; mimeType: string } | null>;
  /** Where the user opens PIVOT, for links to a session page. */
  readonly appUrl?: string;
  /**
   * Records a session's QA report while it is building; the app refuses "done" from an agent without one. Optional, so
   * an older app makes the tool say so.
   */
  recordDesignQa?(sessionId: string, input: DesignQaInput): Promise<{ id: string }>;
  /** Sets a session's status by hand (PATCH); the app refuses "approved" without an approval record. */
  setDesignStatus(sessionId: string, status: DesignStatus): Promise<DesignSessionDetailDTO>;
  getDesignSession(id: string): Promise<DesignSessionDetailDTO | null>;
  listDesignSessions(filter?: {
    targetProject?: string;
    projectId?: string;
    repo?: string;
    limit?: number;
  }): Promise<DesignSessionDTO[]>;
  /**
   * The project a folder belongs to (null: none has it yet), without making one. Undefined from an app before projects,
   * and a source without it lists sessions as before.
   */
  findDesignProject?(folder: string): Promise<{ id: string; name: string } | null | undefined>;
  addSuggestions(
    resourceId: string,
    suggestions: { kind: SuggestionKind; value: Record<string, unknown>; reason?: string }[],
  ): Promise<{ added: SuggestionDTO[]; skipped: { kind: string; value: Record<string, unknown>; why: string }[] }>;
  annotate(resourceId: string, note: string): Promise<{ line: string }>;
  /**
   * Saves a component with its code (upsert by 21st id): right after the fetch, and again once it is built. Optional:
   * an app from before the component store makes the tool say so.
   */
  saveComponent?(
    input: Record<string, unknown>,
  ): Promise<{ outcome: "created" | "updated" | "unchanged"; resource: ResourceDetailDTO }>;
  /**
   * Saves one of the owner's designs with its exact code (or updates the one with `id`; different code needs
   * `replaceCode`, else a `conflict`). Optional: an app from before My designs makes the tool say so.
   */
  saveMyDesign?(
    input: Record<string, unknown>,
  ): Promise<{ outcome: "created" | "updated" | "unchanged"; resource: ResourceDetailDTO }>;
  /** Adds a file, screenshot or video to a saved design. */
  addMyDesignAsset?(id: string, upload: MyDesignUploadInput): Promise<ResourceDetailDTO>;
  /** Rescans the global and plugin skills, plus one project's own skills when given. Optional, like designStack. */
  syncSkills?(input: {
    projectSkills?: {
      project: string;
      skills: { name: string; description: string; path: string; hash: string }[];
    };
  }): Promise<SkillSyncResult>;
  /** Labels from Claude Code (/pivot:skills); never over the owner's. */
  classifySkills?(items: { name: string; project?: string; label: SkillLabel; reason: string }[]): Promise<{
    labelled: { name: string; project: string; label: SkillLabel }[];
    skipped: { name: string; why: string }[];
  }>;
  /** Records the stack the user chose for a session at the options checkpoint, with their words. */
  setSessionStack?(sessionId: string, input: { roles: StackRoles; userWords: string }): Promise<SessionStackDTO>;
  saveReference(input: {
    url: string;
    type?: string;
    title?: string;
    notes?: string;
    tags?: { kind: TagKind; name: string }[];
    collectionIds?: string[];
  }): Promise<{ id: string; path: string; existing?: boolean; title?: string }>;
}

export function canWrite(source: PivotSource): source is PivotSource & PivotWriter {
  return typeof (source as Partial<PivotWriter>).saveDesignBrief === "function";
}

export type ToolErrorCode =
  | "not_found"
  | "invalid_input"
  | "invalid_cursor"
  | "app_unreachable"
  /** The app answers but is older than this MCP server: it lacks a feature the tools need. */
  | "app_outdated"
  | "no_images"
  | "read_only"
  | "unauthorized"
  | "not_supported"
  /** The request is valid but the item's current state doesn't allow it (a status out of order). */
  | "conflict";

/** An error the agent can act on: the code says what kind, the message says what to do. */
export class ToolError extends Error {
  constructor(
    public code: ToolErrorCode,
    message: string,
  ) {
    super(message);
  }
}
