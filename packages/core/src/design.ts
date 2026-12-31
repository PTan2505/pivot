import crypto from "node:crypto";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { getDb, type DB } from "./db/client";
import { cachedRead } from "./db/read-cache";
import {
  designDecisions,
  designFeedback,
  designMockups,
  designProjects,
  designRounds,
  designSessions,
  designSnapshots,
} from "./db/schema";
import { adoptRemoteRepos, resolveDesignProject } from "./design-projects";
import { cleanRepos, mergeRepos } from "./design-repos";
import {
  mockupDigest,
  mockupHtml,
  mockupHtmlOrNull,
  MockupStoreError,
  storeMockupHtml,
  type StoredMockupHtml,
} from "./mockup-store";
import { normaliseTweaks, TweakError } from "./mockup-tweaks";
import { authorizeOwner } from "./owner-approval";
import {
  DESIGN_QA_DETECTOR,
  DESIGN_QA_LEVELS,
  SPECIALIST_PHASES,
  SPECIALIST_RUN_LABELS,
  type DesignDecisionDTO,
  type DesignDecisionKind,
  type DesignDecisionSource,
  type DesignQaInput,
  type DesignRecordKind,
  type DesignMilestone,
  type DesignMockupDTO,
  type DesignRoundDTO,
  type DesignSessionDetailDTO,
  type DesignSystemChange,
  type DesignSessionDTO,
  type DesignSnapshotDTO,
  type DesignStatus,
} from "./types";

export class DesignError extends Error {}

// a version's content identity; defined with the mockup storage that checks it (mockup-store.ts)
export { mockupDigest };

export const DESIGN_SYSTEM_LIMITS = { summary: 300, markdown: 100_000 } as const;

/**
 * A proposed DESIGN.md change's identity: an approval of a version from its round stores it, so the agent writes into
 * the project exactly the change the owner saw.
 */
export function designSystemDigest(change: DesignSystemChange) {
  return crypto
    .createHash("sha256")
    .update(`pivot-design-system:v1:${JSON.stringify([change.summary.trim(), change.markdown])}`)
    .digest("hex");
}

type SessionRow = typeof designSessions.$inferSelect;

function sessionDTO(r: SessionRow, project: { id: string; name: string } | null): DesignSessionDTO {
  return {
    id: r.id,
    title: r.title,
    targetProject: r.targetProject,
    project: project && r.projectId ? project : null,
    repos: r.repos ?? [],
    surface: r.surface,
    status: r.status as DesignStatus,
    approvalResetAt: r.approvalResetAt?.toISOString() ?? null,
    stack: r.stack ?? null,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

function snapshotDTO(r: typeof designSnapshots.$inferSelect): DesignSnapshotDTO {
  return {
    id: r.id,
    sessionId: r.sessionId,
    milestone: r.milestone as DesignMilestone,
    markdown: r.markdown,
    referenceIds: r.referenceIds ?? [],
    note: r.note,
    createdAt: r.createdAt.toISOString(),
  };
}

function decisionDTO(
  r: typeof designDecisions.$inferSelect,
  digests: Map<string, string> = new Map(),
): DesignDecisionDTO {
  const current = r.mockupId ? digests.get(r.mockupId) : undefined;
  return {
    id: r.id,
    sessionId: r.sessionId,
    kind: r.kind as DesignRecordKind,
    summary: r.summary,
    direction: r.direction,
    details: r.details,
    source: r.source as DesignDecisionSource,
    binding:
      r.mockupId && r.mockupDigest
        ? {
            mockupId: r.mockupId,
            digest: r.mockupDigest,
            status: current === undefined ? "missing" : current === r.mockupDigest ? "bound" : "changed",
            ...(r.designSystemDigest ? { designSystemDigest: r.designSystemDigest } : {}),
          }
        : null,
    createdAt: r.createdAt.toISOString(),
  };
}

const MOCKUP_COLUMNS = {
  id: designMockups.id,
  sessionId: designMockups.sessionId,
  snapshotId: designMockups.snapshotId,
  round: designMockups.round,
  n: designMockups.n,
  title: designMockups.title,
  interactive: designMockups.interactive,
  tweaks: designMockups.tweaks,
  digest: designMockups.digest,
  createdAt: designMockups.createdAt,
};

/** What reading a version's HTML needs: the column for a version in the database, the rest for a stored one. */
export const MOCKUP_CONTENT_COLUMNS = {
  html: designMockups.html,
  htmlKey: designMockups.htmlKey,
  htmlStorage: designMockups.htmlStorage,
  htmlParts: designMockups.htmlParts,
  interactive: designMockups.interactive,
  digest: designMockups.digest,
};

function mockupDTO(r: Omit<DesignMockupDTO, "createdAt"> & { createdAt: Date }): DesignMockupDTO {
  return { ...r, createdAt: r.createdAt.toISOString() };
}

/** An approval as the rules compare it: `at` is its database time in microseconds, never rounded to a JS Date. */
type ApprovalRow = { id: string; at: bigint; mockupId: string | null; mockupDigest: string | null };

/**
 * The approval that counts now, from a session's approvals: the newest one recorded after the session last went back
 * to exploring. That moment is the latest of `resetAt` and the latest major-change brief, so a missing reset can't
 * revive an approval the brief superseded; an approval at that very moment doesn't count. A session that is exploring
 * has none (every way back to exploring after an approval resets it). Approvals recorded at the same moment count only
 * if they name the same version and digest; otherwise none does, rather than picking one. Older approvals never count
 * instead of a newer one. All times come from the database's clock, compared in microseconds as it stores them (a JS
 * Date would round two different moments to the same millisecond).
 */
export function pickCurrentApproval<T extends ApprovalRow>(
  approvals: T[],
  resetAt: bigint | null,
  { status, majorChangeAt = null }: { status?: DesignStatus; majorChangeAt?: bigint | null } = {},
) {
  const sorted = [...approvals].sort((a, b) => (a.at === b.at ? (a.id < b.id ? 1 : -1) : a.at > b.at ? -1 : 1));
  const newest = sorted[0];
  if (!newest) return { approval: null, reason: "This session has no recorded approval yet." };
  if (status === "exploring")
    return { approval: null, reason: "The session is exploring: the direction needs approving again." };
  const resets = [resetAt, majorChangeAt].filter((t): t is bigint => typeof t === "bigint");
  const reset = resets.length ? resets.reduce((a, b) => (a > b ? a : b)) : null;
  if (reset !== null && newest.at <= reset)
    return {
      approval: null,
      reason: "The session went back to exploring after its last approval: the direction needs approving again.",
    };
  const tied = sorted.filter((a) => a.at === newest.at);
  if (tied.some((a) => a.mockupId !== newest.mockupId || a.mockupDigest !== newest.mockupDigest))
    return {
      approval: null,
      reason: "Approvals of different versions were recorded at the same moment, so none counts: approve again.",
    };
  return { approval: newest, reason: null };
}

/** A timestamp column in microseconds since the epoch, as text (exact in every driver), or null. */
const micros = (col: unknown) => sql<string | null>`(floor(extract(epoch from ${col}) * 1000000))::bigint::text`;
const big = (v: string | null | undefined) => (v == null ? null : BigInt(v));

/** What the approval rules read about a session, at the database's full precision. */
async function approvalState(sessionId: string) {
  const db = await getDb();
  const [s] = await db
    .select({ status: designSessions.status, resetAt: micros(designSessions.approvalResetAt) })
    .from(designSessions)
    .where(eq(designSessions.id, sessionId))
    .limit(1);
  if (!s) throw new DesignError(`No design session ${sessionId}.`);
  const [m] = await db
    .select({ at: micros(sql`max(${designSnapshots.createdAt})`) })
    .from(designSnapshots)
    .where(and(eq(designSnapshots.sessionId, sessionId), eq(designSnapshots.milestone, "major_change")));
  const approvals = (
    await db
      .select({
        id: designDecisions.id,
        at: micros(designDecisions.createdAt),
        mockupId: designDecisions.mockupId,
        mockupDigest: designDecisions.mockupDigest,
      })
      .from(designDecisions)
      // the user's approvals count: made in PIVOT with the owner passphrase, or in the chat (recorded with their words)
      .where(
        and(
          eq(designDecisions.sessionId, sessionId),
          eq(designDecisions.kind, "approval"),
          inArray(designDecisions.source, ["owner", "chat"]),
        ),
      )
  ).map((a) => ({ ...a, at: big(a.at)! }));
  return pickCurrentApproval(approvals, big(s.resetAt), {
    status: s.status as DesignStatus,
    majorChangeAt: big(m?.at),
  });
}

const currentApproval = approvalState;

/**
 * The QA report that counts now: the newest one recorded after the approval that counts (a report from before a new
 * approval doesn't cover what is built from it). A session without a counting approval (an older one, from before
 * owner approvals) takes any report. Compared in microseconds, like approvals.
 */
async function currentQa(sessionId: string, approvalId: string | null) {
  const db = await getDb();
  const rows = await db
    .select({ id: designDecisions.id, kind: designDecisions.kind, at: micros(designDecisions.createdAt) })
    .from(designDecisions)
    .where(and(eq(designDecisions.sessionId, sessionId), inArray(designDecisions.kind, ["qa", "approval"])));
  const approvedAt = approvalId ? big(rows.find((r) => r.id === approvalId)?.at) : null;
  const reports = rows
    .filter((r) => r.kind === "qa")
    .map((r) => ({ id: r.id, at: big(r.at)! }))
    .filter((r) => approvedAt === null || r.at > approvedAt)
    .sort((a, b) => (a.at === b.at ? (a.id < b.id ? 1 : -1) : a.at > b.at ? -1 : 1));
  return reports[0]?.id ?? null;
}

const latestApproval = (sessionId: string) =>
  sql`(select max(${designDecisions.createdAt}) from ${designDecisions} where ${designDecisions.sessionId} = ${sessionId} and ${designDecisions.kind} = 'approval')`;
/**
 * The database's time for a reset, and for an approval: strictly after the session's latest approval (a reset) or after
 * its reset and latest approval (an approval). A clock that ticks in whole milliseconds (PGlite's) would otherwise give
 * a reset and an approval made in the same millisecond the same time, and the order they happened in would be lost.
 */
const resetMoment = (sessionId: string) =>
  sql`greatest(now(), coalesce(${latestApproval(sessionId)}, '-infinity'::timestamptz) + interval '1 microsecond')`;
const approvalMoment = (sessionId: string) =>
  sql`greatest(now(), coalesce(${latestApproval(sessionId)}, '-infinity'::timestamptz) + interval '1 microsecond', coalesce((select ${designSessions.approvalResetAt} from ${designSessions} where ${designSessions.id} = ${sessionId}), '-infinity'::timestamptz) + interval '1 microsecond')`;

/** A QA report's time: strictly after the latest approval, so it never ties with the approval it follows. */
const qaMoment = (sessionId: string) =>
  sql`greatest(now(), coalesce(${latestApproval(sessionId)}, '-infinity'::timestamptz) + interval '1 microsecond')`;

/**
 * Updates a session. `resetApprovals` marks the moment it went back to exploring with the database's clock, the same
 * clock approvals are stamped with, so a skewed app clock can't place an older approval after the reset.
 */
async function touch(
  sessionId: string,
  set: Partial<typeof designSessions.$inferInsert> = {},
  { resetApprovals = false }: { resetApprovals?: boolean } = {},
) {
  const db = await getDb();
  await db
    .update(designSessions)
    .set({ ...set, ...(resetApprovals ? { approvalResetAt: resetMoment(sessionId) } : {}), updatedAt: new Date() })
    .where(eq(designSessions.id, sessionId));
}

/**
 * Stores a brief snapshot. The first complete brief (`initial`) opens a session when none is given; the other
 * milestones need the session. Saving the same Markdown at the same milestone again returns the same snapshot.
 * A major change after approval puts the session back to "exploring": it needs approving again.
 */
export async function saveDesignBrief(input: {
  sessionId?: string;
  title: string;
  targetProject?: string;
  /** The folder the Claude Code session was opened in: the session's project (docs/design-projects-plan.md). */
  workspace?: string;
  /** The repos the design is for; with a sessionId they are added to the session's. */
  repos?: { key?: string; name?: string; remote?: string }[];
  surface?: string;
  milestone: DesignMilestone;
  markdown: string;
  referenceIds?: string[];
  note?: string;
}) {
  const db = await getDb();
  let sessionId = input.sessionId;
  let created = false;
  let repos: ReturnType<typeof cleanRepos>;
  try {
    repos = cleanRepos(input.repos ?? []);
  } catch (err) {
    throw new DesignError((err as Error).message);
  }
  let projectId: string | null = null;
  if (sessionId) {
    const [s] = await db.select().from(designSessions).where(eq(designSessions.id, sessionId)).limit(1);
    if (!s) throw new DesignError(`No design session ${sessionId}.`);
    // a session from before projects, continued from a folder, joins that folder's project; a placed one stays put
    projectId = s.projectId ?? (input.workspace ? ((await resolveDesignProject(input.workspace))?.id ?? null) : null);
    const next = mergeRepos(s.repos ?? [], repos);
    if (projectId !== s.projectId || next.length !== (s.repos ?? []).length)
      await db.update(designSessions).set({ projectId, repos: next }).where(eq(designSessions.id, sessionId));
  } else {
    if (input.milestone !== "initial") {
      throw new DesignError("Only the first complete brief (milestone initial) starts a session; pass sessionId.");
    }
    projectId = input.workspace ? ((await resolveDesignProject(input.workspace))?.id ?? null) : null;
    const [s] = await db
      .insert(designSessions)
      .values({
        title: input.title.trim() || "Untitled design",
        targetProject: input.targetProject?.trim() ?? "",
        projectId,
        repos,
        surface: input.surface?.trim() ?? "",
      })
      .returning();
    sessionId = s.id;
    created = true;
  }
  if (projectId && repos.some((r) => r.remote)) await adoptRemoteRepos(projectId);
  const digest = crypto.createHash("sha256").update(input.markdown).digest("hex");
  const [same] = await db
    .select()
    .from(designSnapshots)
    .where(
      and(
        eq(designSnapshots.sessionId, sessionId),
        eq(designSnapshots.milestone, input.milestone),
        eq(designSnapshots.digest, digest),
      ),
    )
    .limit(1);
  const filed = async () => {
    const [row] = await db
      .select({ repos: designSessions.repos, projectId: designSessions.projectId })
      .from(designSessions)
      .where(eq(designSessions.id, sessionId))
      .limit(1);
    return { project: await sessionProject(row?.projectId ?? null), repos: row?.repos ?? [] };
  };
  if (same) return { sessionId, snapshotId: same.id, created: false, duplicate: true, ...(await filed()) };
  const [snap] = await db
    .insert(designSnapshots)
    .values({
      sessionId,
      milestone: input.milestone,
      markdown: input.markdown,
      referenceIds: input.referenceIds ?? [],
      note: input.note ?? "",
      digest,
    })
    .returning({ id: designSnapshots.id });
  // a major change needs approving again: approvals recorded before it stop counting
  await touch(sessionId, input.milestone === "major_change" ? { status: "exploring" } : {}, {
    resetApprovals: input.milestone === "major_change",
  });
  return { sessionId, snapshotId: snap.id, created, duplicate: false, ...(await filed()) };
}

/**
 * Checks a version of this session against its stored digest (recomputed from its HTML) and, when given, the digest
 * the caller saw (the full digest, or at least its first 12 characters). Returns the version's digest.
 */
async function verifiedDigest(sessionId: string, mockupId: string, seen?: string) {
  const db = await getDb();
  const [m] = await db
    .select({ sessionId: designMockups.sessionId, ...MOCKUP_CONTENT_COLUMNS })
    .from(designMockups)
    .where(eq(designMockups.id, mockupId))
    .limit(1);
  if (!m || m.sessionId !== sessionId) throw new DesignError(`No mockup version ${mockupId} in this session.`);
  const html = await mockupHtmlOrNull(m);
  if (html === null) throw new DesignError(`Mockup version ${mockupId}'s stored files are missing.`);
  if (mockupDigest(html, m.interactive) !== m.digest)
    throw new DesignError(`Mockup version ${mockupId} no longer matches the content it was saved with.`);
  const want = seen?.trim().toLowerCase();
  if (want !== undefined && (want.length < 12 || !m.digest.startsWith(want)))
    throw new DesignError(
      `The version shown (digest ${want.slice(0, 12) || "none"}) isn't the stored one (digest ${m.digest.slice(0, 12)}): reload it before approving.`,
    );
  return m.digest;
}

/**
 * Records a decision. An approval marks the session approved; a change or a deviation is kept as history. With a
 * `mockupId`, the decision is bound to that version's content digest (checked against `mockupDigest` when given).
 */
export async function recordDesignDecision(input: {
  sessionId: string;
  kind: DesignDecisionKind;
  summary: string;
  direction?: string;
  details?: string;
  /** "owner" when the user approved in PIVOT, "chat" when they approved in the chat; the agent's other records "agent". */
  source?: DesignDecisionSource;
  mockupId?: string;
  mockupDigest?: string;
}) {
  const db = await getDb();
  const [s] = await db.select().from(designSessions).where(eq(designSessions.id, input.sessionId)).limit(1);
  if (!s) throw new DesignError(`No design session ${input.sessionId}.`);
  if (input.mockupDigest && !input.mockupId) throw new DesignError("mockupDigest needs the mockupId it belongs to.");
  // An approval is the user's: in PIVOT (approveDesignMockup, after the owner passphrase) or in the chat (approveInChat,
  // with their words). An agent's own record is never one.
  if (input.kind === "approval" && input.source !== "owner" && input.source !== "chat")
    throw new DesignError(
      "Approvals are the user's: they approve in PIVOT (Approve this version) or in the chat (record_chat_approval, with their words).",
    );
  if (input.kind === "approval" && !input.mockupId) {
    // Once a session has mockups in PIVOT, an approval names the version approved (a mix names the version it starts
    // from, the rest goes in details). Only a session without any mockup can be approved without one.
    const [any] = await db
      .select({ id: designMockups.id })
      .from(designMockups)
      .where(eq(designMockups.sessionId, input.sessionId))
      .limit(1);
    if (any)
      throw new DesignError(
        "This session has mockups in PIVOT: pass the mockupId of the version the user approved (for a mix, the version it starts from).",
      );
  }
  const bound = input.mockupId ? await verifiedDigest(input.sessionId, input.mockupId, input.mockupDigest) : null;
  // an approved version brings its round's proposed DESIGN.md change with it: keep the digest of the one approved
  let designSystem: string | null = null;
  if (input.kind === "approval" && input.mockupId) {
    const [r] = await db
      .select({ digest: designRounds.designSystemDigest })
      .from(designRounds)
      .innerJoin(
        designMockups,
        and(eq(designMockups.sessionId, designRounds.sessionId), eq(designMockups.round, designRounds.round)),
      )
      .where(eq(designMockups.id, input.mockupId))
      .limit(1);
    designSystem = r?.digest ?? null;
  }
  const [row] = await db
    .insert(designDecisions)
    .values({
      sessionId: input.sessionId,
      kind: input.kind,
      summary: input.summary,
      direction: input.direction ?? "",
      details: input.details ?? "",
      source: input.source ?? "agent",
      mockupId: input.mockupId ?? null,
      mockupDigest: bound,
      designSystemDigest: designSystem,
      ...(input.kind === "approval" ? { createdAt: approvalMoment(input.sessionId) } : {}),
    })
    .returning({ id: designDecisions.id });
  await touch(input.sessionId, input.kind === "approval" ? { status: "approved" } : {});
  return row.id;
}

export const QA_LIMITS = { text: 4000, summary: 300, item: 300, specialists: 12, unverified: 30 } as const;

const qaText = (v: unknown, max: number = QA_LIMITS.text) =>
  String(v ?? "")
    .trim()
    .slice(0, max);
const LEVEL_LABEL = { new: "New design", minor: "Minor redesign", major: "Major redesign" } as const;

/**
 * Records the QA report of a session that is building: the slop check (detector, checklist, and the critique for a new
 * design or a Major redesign), the specialist ledger, and what stayed unverified. An agent marks the session done only
 * after one (setDesignSessionStatus with requireQa). The report is the agent's account, kept as it was given: PIVOT
 * checks that every part is there, not that the checks were run.
 */
export async function recordDesignQa(sessionId: string, input: DesignQaInput) {
  const db = await getDb();
  const [s] = await db.select().from(designSessions).where(eq(designSessions.id, sessionId)).limit(1);
  if (!s) throw new DesignError(`No design session ${sessionId}.`);
  if (s.status !== "building")
    throw new DesignError(
      `The session is ${s.status}: QA is recorded while it is building, after set_design_status building.`,
    );
  if (!DESIGN_QA_LEVELS.includes(input.level)) throw new DesignError(`Unknown level "${input.level}".`);
  const summary = qaText(input.summary, QA_LIMITS.summary);
  if (!summary) throw new DesignError("Say in one line what QA found (summary).");
  const det = input.slopCheck?.detector;
  if (!det || !DESIGN_QA_DETECTOR.includes(det.status))
    throw new DesignError("Say whether impeccable's detector ran (slopCheck.detector.status).");
  const detResult = qaText(det.result);
  if (!detResult)
    throw new DesignError(
      "Give the detector's result, or why it didn't run (slopCheck.detector.result): a check not run is unverified.",
    );
  const checklist = qaText(input.slopCheck.checklist);
  if (!checklist) throw new DesignError("Give what the checklist against DESIGN.md found (slopCheck.checklist).");
  const critique = qaText(input.slopCheck.critique);
  const heavy = input.level === "new" || input.level === "major";
  if (heavy && !critique)
    throw new DesignError("A new design or a Major redesign needs the text critique (slopCheck.critique).");
  const specialists = (input.specialists ?? []).slice(0, QA_LIMITS.specialists).map((x) => ({
    name: qaText(x.name, 80),
    phase: x.phase,
    run: x.run,
    outcome: qaText(x.outcome, QA_LIMITS.item),
  }));
  for (const x of specialists) {
    if (!x.name || !x.outcome) throw new DesignError("Each specialist needs its name and outcome.");
    if (!SPECIALIST_PHASES.includes(x.phase)) throw new DesignError(`Unknown phase "${x.phase}" for ${x.name}.`);
    if (!SPECIALIST_RUN_LABELS.includes(x.run)) throw new DesignError(`Unknown run label "${x.run}" for ${x.name}.`);
  }
  const designStage = specialists.some((x) => x.phase === "brief" || x.phase === "mockups");
  if (!designStage)
    throw new DesignError(
      "List the design-stage specialist (phase brief or mockups) with its run label, or `none` with the user's words.",
    );
  if (heavy && !specialists.some((x) => x.phase === "qa"))
    throw new DesignError(
      "A new design or a Major redesign lists its QA audit (impeccable, phase qa) with its run label, or `none` with the user's words.",
    );
  const unverified = (input.unverified ?? [])
    .slice(0, QA_LIMITS.unverified)
    .map((u) => qaText(u, QA_LIMITS.item))
    .filter(Boolean);
  const details = [
    `**Level:** ${LEVEL_LABEL[input.level]}`,
    "",
    "**Slop check**",
    `- Detector (${det.status.replace("_", " ")}): ${detResult}`,
    `- Checklist: ${checklist}`,
    ...(critique ? [`- Critique: ${critique}`] : []),
    "",
    "**Specialists**",
    ...specialists.map((x) => `- ${x.name} — ${x.phase} — ${x.run} — ${x.outcome}`),
    "",
    "**Unverified**",
    ...(unverified.length ? unverified.map((u) => `- ${u}`) : ["- nothing"]),
  ].join("\n");
  const [row] = await db
    .insert(designDecisions)
    .values({ sessionId, kind: "qa", summary, details, source: "agent", createdAt: qaMoment(sessionId) })
    .returning({ id: designDecisions.id });
  await touch(sessionId);
  return row.id;
}

/**
 * Changes a session's status by hand. "approved" and "building" need an approval that counts now (pickCurrentApproval):
 * an approval is the owner's decision, made in PIVOT with the owner passphrase, never a status flipped in the UI or a
 * decision an agent recorded. Building also checks that the approved version is still the content approved. Going back to exploring (Reopen)
 * means the direction needs approving again: approvals recorded before it stop counting.
 */
export async function setDesignSessionStatus(
  sessionId: string,
  status: DesignStatus,
  { requireQa = false }: { requireQa?: boolean } = {},
) {
  if (status === "done" && requireQa) {
    const { approval } = await currentApproval(sessionId);
    if (!(await currentQa(sessionId, approval?.id ?? null)))
      throw new DesignError(
        "Record the QA first (record_design_qa: the slop check, the specialist ledger and what stayed unverified), then mark the session done.",
      );
  }
  if (status === "approved" || status === "building") {
    const { approval, reason } = await currentApproval(sessionId);
    if (!approval) throw new DesignError(`${reason} Approve a direction first.`);
    if (status === "building" && (approval.mockupId || approval.mockupDigest)) {
      if (!approval.mockupId || !approval.mockupDigest)
        throw new DesignError("The approval's binding is incomplete. Ask for approval again.");
      const now = await verifiedDigest(sessionId, approval.mockupId).catch((err: Error) => {
        throw new DesignError(`The approved version can't be checked: ${err.message} Ask for approval again.`);
      });
      if (now !== approval.mockupDigest)
        throw new DesignError("The approved version's content changed since it was approved. Ask for approval again.");
    }
  }
  await touch(sessionId, { status }, { resetApprovals: status === "exploring" });
}

/**
 * Sessions, most recently changed first. `targetProject` is the old free text; `projectId` one project, `unsorted` the
 * sessions with none; `repo` those that list a repo of that name (case ignored).
 */
export async function listDesignSessions({
  targetProject,
  projectId,
  unsorted = false,
  repo,
  limit = 50,
}: { targetProject?: string; projectId?: string; unsorted?: boolean; repo?: string; limit?: number } = {}) {
  const db = await getDb();
  const rows = await db
    .select({ s: designSessions, p: { id: designProjects.id, name: designProjects.name } })
    .from(designSessions)
    .leftJoin(designProjects, eq(designProjects.id, designSessions.projectId))
    .where(
      and(
        targetProject ? eq(designSessions.targetProject, targetProject) : undefined,
        projectId ? eq(designSessions.projectId, projectId) : undefined,
        unsorted ? isNull(designSessions.projectId) : undefined,
        repo
          ? sql`exists (select 1 from jsonb_array_elements(${designSessions.repos}) r where lower(r->>'name') = lower(${repo.trim()}))`
          : undefined,
      ),
    )
    .orderBy(desc(designSessions.updatedAt))
    .limit(limit);
  const shown = await sessionMockups(rows.map((r) => r.s));
  return rows.map((r) => ({ ...sessionDTO(r.s, r.p), ...shown.get(r.s.id)! }));
}

/** What a list shows of each session's mockups: its latest round, the version to picture, and whose turn it is. */
async function sessionMockups(sessions: SessionRow[]) {
  const out = new Map<string, Required<Pick<DesignSessionDTO, "latest" | "waiting">>>();
  for (const s of sessions) out.set(s.id, { latest: null, waiting: false });
  if (!sessions.length) return out;
  const db = await getDb();
  const ids = sessions.map((s) => s.id);
  const [versions, approvals, open] = await Promise.all([
    db
      .select({
        id: designMockups.id,
        sessionId: designMockups.sessionId,
        round: designMockups.round,
        n: designMockups.n,
      })
      .from(designMockups)
      .where(inArray(designMockups.sessionId, ids))
      .orderBy(asc(designMockups.round), asc(designMockups.n)),
    db
      .select({ sessionId: designDecisions.sessionId, mockupId: designDecisions.mockupId })
      .from(designDecisions)
      .where(and(inArray(designDecisions.sessionId, ids), eq(designDecisions.kind, "approval")))
      .orderBy(asc(designDecisions.createdAt), asc(designDecisions.id)),
    db
      .selectDistinct({ sessionId: designFeedback.sessionId })
      .from(designFeedback)
      .where(and(inArray(designFeedback.sessionId, ids), eq(designFeedback.status, "open"))),
  ]);
  const answering = new Set(open.map((f) => f.sessionId));
  for (const s of sessions) {
    const all = versions.filter((v) => v.sessionId === s.id);
    const round = all.at(-1)?.round;
    if (round === undefined) continue;
    const latest = all.filter((v) => v.round === round);
    // while exploring, an earlier approval no longer counts
    const approved =
      s.status === "exploring" ? undefined : approvals.filter((a) => a.sessionId === s.id && a.mockupId).at(-1);
    const cover = all.find((v) => v.id === approved?.mockupId) ?? latest[0];
    out.set(s.id, {
      latest: { round, versions: latest.length, coverId: cover.id },
      waiting: s.status === "exploring" && !answering.has(s.id),
    });
  }
  return out;
}

/** How many sessions wait for the owner: exploring, with mockups, and no feedback the agent still has to answer. */
export async function countSessionsWaiting() {
  const db = await getDb();
  const [r] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(designSessions)
    .where(
      and(
        eq(designSessions.status, "exploring"),
        sql`exists (select 1 from ${designMockups} where ${designMockups.sessionId} = ${designSessions.id})`,
        sql`not exists (select 1 from ${designFeedback} where ${designFeedback.sessionId} = ${designSessions.id} and ${designFeedback.status} = 'open')`,
      ),
    );
  return Number(r?.count ?? 0);
}

/** A session's project, for its DTO. */
async function sessionProject(projectId: string | null) {
  if (!projectId) return null;
  const db = await getDb();
  const [p] = await db
    .select({ id: designProjects.id, name: designProjects.name })
    .from(designProjects)
    .where(eq(designProjects.id, projectId))
    .limit(1);
  return p ?? null;
}

export async function getDesignSession(id: string): Promise<DesignSessionDetailDTO | null> {
  const db = await getDb();
  const [s] = await db.select().from(designSessions).where(eq(designSessions.id, id)).limit(1);
  if (!s) return null;
  const snapshots = await db
    .select()
    .from(designSnapshots)
    .where(eq(designSnapshots.sessionId, id))
    .orderBy(asc(designSnapshots.createdAt));
  const decisions = await db
    .select()
    .from(designDecisions)
    .where(eq(designDecisions.sessionId, id))
    .orderBy(asc(designDecisions.createdAt), asc(designDecisions.id));
  const mockups = await db
    .select(MOCKUP_COLUMNS)
    .from(designMockups)
    .where(eq(designMockups.sessionId, id))
    .orderBy(asc(designMockups.round), asc(designMockups.n));
  // A bound version counts as unchanged only if its HTML still hashes to its digest: recompute it for those versions.
  const boundIds = [...new Set(decisions.flatMap((d) => (d.mockupId ? [d.mockupId] : [])))];
  const checked = boundIds.length
    ? await db
        .select({ id: designMockups.id, ...MOCKUP_CONTENT_COLUMNS })
        .from(designMockups)
        // only this session's versions: an approval can't be confirmed by another session's mockup
        .where(and(eq(designMockups.sessionId, id), inArray(designMockups.id, boundIds)))
    : [];
  const digests = new Map(mockups.map((m) => [m.id, m.digest]));
  for (const c of checked) {
    // a version whose stored files are gone can't be confirmed: it shows as changed
    const html = await mockupHtmlOrNull(c).catch(() => null);
    digests.set(c.id, html === null ? "missing" : mockupDigest(html, c.interactive));
  }
  const current = await approvalState(id);
  return {
    ...sessionDTO(s, await sessionProject(s.projectId)),
    currentApprovalId: current.approval?.id ?? null,
    currentQaId: await currentQa(id, current.approval?.id ?? null),
    snapshots: snapshots.map(snapshotDTO),
    decisions: decisions.map((d) => decisionDTO(d, digests)),
    mockups: mockups.map(mockupDTO),
    // loaded lazily: design-candidates and design-feedback import this module
    candidates: await (await import("./design-candidates")).listCandidates(id),
    feedback: await (await import("./design-feedback")).listFeedback(id),
    rounds: (
      await db.select().from(designRounds).where(eq(designRounds.sessionId, id)).orderBy(asc(designRounds.round))
    ).map(roundDTO),
  };
}

/**
 * `getDesignSession` for what asks again every few seconds (the session's page, the agent's watcher): answered from
 * memory until PIVOT writes to its database, so waiting for the owner doesn't keep a serverless Postgres awake. An
 * approval that shows as changed is read again each time: its stored files may only have been out of reach.
 */
export const watchDesignSession = (id: string) =>
  cachedRead(
    `design-session:${id}`,
    () => getDesignSession(id),
    (s) => s.decisions.every((d) => d.binding?.status !== "changed"),
  );

function roundDTO(r: typeof designRounds.$inferSelect): DesignRoundDTO {
  return {
    round: r.round,
    addressesFeedback: r.addressesFeedback ?? [],
    designSystemChange:
      r.designSystemMarkdown != null && r.designSystemDigest
        ? { summary: r.designSystemSummary ?? "", markdown: r.designSystemMarkdown, digest: r.designSystemDigest }
        : null,
    createdAt: r.createdAt.toISOString(),
  };
}

export const MOCKUP_LIMITS = { versions: 9, bytes: 2 * 1024 * 1024, title: 120 } as const;

/**
 * Saves a round of mockup versions while the session is exploring (a new direction or a major change). Each call is a
 * new round; the same titles and HTML again return the round already saved, also while the first save is still running.
 * The HTML must be self-contained: it is
 * served sandboxed, without scripts or other hosts.
 */
export async function saveDesignMockups(input: {
  sessionId: string;
  snapshotId?: string;
  /** `interactive` marks a prototype that runs its own scripts, only ever in the separate preview browser. */
  mockups: { title: string; html: string; interactive?: boolean; tweaks?: unknown }[];
  /** The owner's feedback this round answers: marked addressed once the round is saved. */
  addressesFeedback?: string[];
  /** A change to the target project's DESIGN.md the round proposes, written only after the owner approves a version. */
  designSystemChange?: DesignSystemChange | null;
}): Promise<{ round: number; ids: string[]; created: boolean }> {
  const { mockups } = input;
  const addresses = [...(input.addressesFeedback ?? [])];
  const change = input.designSystemChange
    ? {
        summary: String(input.designSystemChange.summary ?? "").trim(),
        markdown: String(input.designSystemChange.markdown ?? ""),
      }
    : null;
  if (change) {
    if (!change.summary || change.summary.length > DESIGN_SYSTEM_LIMITS.summary)
      throw new DesignError(`designSystemChange needs a summary of 1 to ${DESIGN_SYSTEM_LIMITS.summary} characters.`);
    if (!change.markdown.trim() || change.markdown.length > DESIGN_SYSTEM_LIMITS.markdown)
      throw new DesignError(`designSystemChange needs Markdown of 1 to ${DESIGN_SYSTEM_LIMITS.markdown} characters.`);
  }
  if (mockups.length < 1 || mockups.length > MOCKUP_LIMITS.versions)
    throw new DesignError(`Save 1 to ${MOCKUP_LIMITS.versions} mockup versions at a time.`);
  for (const [i, m] of mockups.entries()) {
    if (!m.title.trim() || m.title.length > MOCKUP_LIMITS.title)
      throw new DesignError(`Version ${i + 1} needs a title of 1 to ${MOCKUP_LIMITS.title} characters.`);
    if (Buffer.byteLength(m.html) > MOCKUP_LIMITS.bytes)
      throw new DesignError(`Version ${i + 1} is over ${MOCKUP_LIMITS.bytes / 1024 / 1024} MB.`);
  }
  const tweaks = mockups.map((m, i) => {
    try {
      return normaliseTweaks(m.tweaks, `Version ${i + 1}`);
    } catch (err) {
      throw err instanceof TweakError ? new DesignError(err.message) : err;
    }
  });
  const db = await getDb();
  const [s] = await db.select().from(designSessions).where(eq(designSessions.id, input.sessionId)).limit(1);
  if (!s) throw new DesignError(`No design session ${input.sessionId}.`);
  const changeDigest = change ? designSystemDigest(change) : null;
  const digest = crypto
    .createHash("sha256")
    // static versions hash as before, so re-saving an existing static round still finds it
    .update(
      JSON.stringify(mockups.map((m) => (m.interactive ? [m.title.trim(), m.html, true] : [m.title.trim(), m.html]))),
    )
    // what the round answers and proposes is part of it too, only when there is any (older rounds hash as before)
    .update(addresses.length || changeDigest ? JSON.stringify({ addresses: [...addresses].sort(), changeDigest }) : "")
    // and the versions' tweaks, only when one has any
    .update(tweaks.some((t) => t.length) ? JSON.stringify({ tweaks }) : "")
    .digest("hex");
  const same = await savedRound(db, input.sessionId, digest);
  if (same) return same;
  if (s.status !== "exploring")
    throw new DesignError(
      `The session is ${s.status}. Mockups are saved while a direction is explored: a new brief, or a major change after approval.`,
    );
  const feedback = await import("./design-feedback");
  await feedback.checkFeedbackIds(input.sessionId, addresses);
  let snapshotId = input.snapshotId ?? null;
  if (!snapshotId) {
    const [snap] = await db
      .select({ id: designSnapshots.id })
      .from(designSnapshots)
      .where(eq(designSnapshots.sessionId, input.sessionId))
      .orderBy(desc(designSnapshots.createdAt))
      .limit(1);
    snapshotId = snap?.id ?? null;
  }
  // each version's HTML goes to the blob store; if that fails, it is kept in the database as before
  const stored: (StoredMockupHtml | null)[] = [];
  for (const m of mockups) {
    stored.push(
      await storeMockupHtml(m.html).catch((err) => {
        console.warn(`[pivot] a mockup stays in the database: ${err instanceof Error ? err.message : err}`);
        return null;
      }),
    );
  }
  // The uploads above can take a minute, and an agent that stopped waiting may have sent the same set again meanwhile.
  // Rounds of a session are therefore added one save at a time, and each looks again for its set once it is its turn.
  return db.transaction(async (tx) => {
    await lockRounds(tx, input.sessionId);
    const saved = await savedRound(tx, input.sessionId, digest);
    if (saved) return saved;
    const [last] = await tx
      .select({ round: designMockups.round })
      .from(designMockups)
      .where(eq(designMockups.sessionId, input.sessionId))
      .orderBy(desc(designMockups.round))
      .limit(1);
    const round = (last?.round ?? 0) + 1;
    const rows = await tx
      .insert(designMockups)
      .values(
        mockups.map((m, i) => ({
          sessionId: input.sessionId,
          snapshotId,
          round,
          n: i + 1,
          title: m.title.trim(),
          html: stored[i] ? null : m.html,
          ...(stored[i] ?? {}),
          interactive: m.interactive === true,
          tweaks: tweaks[i],
          digest: mockupDigest(m.html, m.interactive === true),
          roundDigest: digest,
        })),
      )
      .returning({ id: designMockups.id });
    if (addresses.length || change) {
      await tx.insert(designRounds).values({
        sessionId: input.sessionId,
        round,
        addressesFeedback: addresses,
        designSystemSummary: change?.summary ?? null,
        designSystemMarkdown: change?.markdown ?? null,
        designSystemDigest: changeDigest,
      });
      await feedback.markFeedbackAddressed(tx, input.sessionId, addresses, round);
    }
    await tx.update(designSessions).set({ updatedAt: new Date() }).where(eq(designSessions.id, input.sessionId));
    return { round, ids: rows.map((r) => r.id), created: true };
  });
}

/** The round a session already has for this set of mockups, by its round digest. */
async function savedRound(db: DB, sessionId: string, roundDigest: string) {
  const rows = await db
    .select({ id: designMockups.id, round: designMockups.round })
    .from(designMockups)
    .where(and(eq(designMockups.sessionId, sessionId), eq(designMockups.roundDigest, roundDigest)))
    .orderBy(asc(designMockups.n));
  return rows.length ? { round: rows[0].round, ids: rows.map((r) => r.id), created: false } : null;
}

/**
 * Makes the session's other mockup saves wait until this transaction ends; nothing else is blocked. If the connection
 * dies on the way, the server ends the transaction after a minute, so the lock can't outlive it for long.
 */
async function lockRounds(tx: DB, sessionId: string) {
  await tx.execute(sql`select set_config('idle_in_transaction_session_timeout', '60000', true)`);
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`pivot:mockup-rounds:${sessionId}`}, 0))`);
}

/**
 * What approving a version covers, written into the approval by PIVOT so nobody has to: all of it as shown, its motion
 * included, and the brief whose Motion block names each item. The owner's note stays only what they typed.
 */
const approvedAsShown = (m: { interactive: boolean; snapshotId: string | null }) =>
  `exactly as shown, its motion included (${m.interactive ? "interactive version" : "static version"}${m.snapshotId ? `, brief ${m.snapshotId}` : ""})`;

/** One mockup's HTML, for the sandboxed route. */
export async function getDesignMockupHtml(id: string) {
  const db = await getDb();
  const [m] = await db
    .select({ title: designMockups.title, ...MOCKUP_CONTENT_COLUMNS })
    .from(designMockups)
    .where(eq(designMockups.id, id))
    .limit(1);
  if (!m) return null;
  try {
    return { title: m.title, html: await mockupHtml(m) };
  } catch (err) {
    throw err instanceof MockupStoreError ? new DesignError(err.message) : err;
  }
}

/**
 * The owner approves one mockup version in PIVOT: an `approval` decision with source "owner", the version as the
 * direction and the owner's note, verbatim, as the details, bound to the version's digest. `seenDigest` is the digest
 * of the copy the page showed: a stale page can't approve content it didn't show. Only while the session is exploring.
 */
export async function approveDesignMockup(
  mockupId: string,
  note = "",
  seenDigest?: string,
  { sessionId }: { sessionId?: string } = {},
) {
  const db = await getDb();
  const [m] = await db.select(MOCKUP_COLUMNS).from(designMockups).where(eq(designMockups.id, mockupId)).limit(1);
  if (!m) return null;
  if (sessionId !== undefined && m.sessionId !== sessionId)
    throw new DesignError("This version belongs to another design session.");
  const [s] = await db.select().from(designSessions).where(eq(designSessions.id, m.sessionId)).limit(1);
  if (s?.status !== "exploring")
    throw new DesignError(`The session is ${s?.status}. A version can be approved while the session is exploring.`);
  const id = await recordDesignDecision({
    sessionId: m.sessionId,
    kind: "approval",
    summary: `The owner approved version ${m.n}, "${m.title}" (round ${m.round}), in PIVOT, ${approvedAsShown(m)}.`,
    direction: `Version ${m.n}: ${m.title} (round ${m.round})`,
    details: note.trim(),
    source: "owner",
    mockupId,
    mockupDigest: seenDigest,
  });
  return { id, sessionId: m.sessionId };
}

/**
 * The owner approves a version from PIVOT's page: the owner check (no API token, the owner passphrase, a single-use
 * challenge for this session, version and digest) and then the approval, bound to that digest. The only way an approval
 * is recorded. Throws OwnerAuthError when the check fails, DesignError when the version can't be approved.
 */
export async function approveAsOwner(input: {
  mockupId: string;
  sessionId: string;
  digest: string;
  note?: string;
  challenge?: string | null;
  passphrase?: string | null;
  bearer?: string | null;
}) {
  authorizeOwner({
    bearer: input.bearer,
    passphrase: input.passphrase,
    approval: {
      challenge: input.challenge,
      sessionId: input.sessionId,
      mockupId: input.mockupId,
      digest: input.digest,
    },
  });
  return approveDesignMockup(input.mockupId, input.note ?? "", input.digest, { sessionId: input.sessionId });
}

export const CHAT_APPROVAL_LIMITS = { words: 2000, note: 10_000 } as const;

/**
 * The user approved a version in the chat, and the agent records it: an `approval` with source "chat", the user's words
 * quoted as given, bound to the version's digest when the session has mockups. It counts like an approval made in
 * PIVOT. PIVOT can't check that the words are the user's: the owner chose this (2026-11-15) knowing the gate then rests
 * on the agent's honesty. Only while the session is exploring.
 */
export async function approveInChat(input: {
  sessionId: string;
  userWords: string;
  mockupId?: string;
  mockupDigest?: string;
  note?: string;
}) {
  const words = String(input.userWords ?? "").trim();
  if (!words) throw new DesignError("Quote the user's own words that approve the version (userWords).");
  if (words.length > CHAT_APPROVAL_LIMITS.words)
    throw new DesignError(`Quote at most ${CHAT_APPROVAL_LIMITS.words} characters of the user's words.`);
  const note = String(input.note ?? "")
    .trim()
    .slice(0, CHAT_APPROVAL_LIMITS.note);
  const db = await getDb();
  const [s] = await db.select().from(designSessions).where(eq(designSessions.id, input.sessionId)).limit(1);
  if (!s) throw new DesignError(`No design session ${input.sessionId}.`);
  if (s.status !== "exploring")
    throw new DesignError(`The session is ${s.status}. A version can be approved while the session is exploring.`);
  let direction = "the direction in the latest brief";
  let covers = "";
  if (input.mockupId) {
    const [m] = await db
      .select(MOCKUP_COLUMNS)
      .from(designMockups)
      .where(eq(designMockups.id, input.mockupId))
      .limit(1);
    if (!m || m.sessionId !== input.sessionId)
      throw new DesignError("That version isn't one of this session's mockups.");
    if (!input.mockupDigest) throw new DesignError("Pass the version's digest (mockupDigest) the user approved.");
    direction = `Version ${m.n}: ${m.title} (round ${m.round})`;
    covers = `, ${approvedAsShown(m)}`;
  }
  const id = await recordDesignDecision({
    sessionId: input.sessionId,
    kind: "approval",
    summary: `The user approved ${input.mockupId ? direction.replace(/^Version/, "version") : direction} in the chat (recorded by the agent with their words)${covers}.`,
    direction,
    details: `The user's words: "${words}"${note ? `\n\n${note}` : ""}`,
    source: "chat",
    mockupId: input.mockupId,
    mockupDigest: input.mockupDigest,
  });
  return { id, sessionId: input.sessionId };
}
