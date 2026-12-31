// What the server and the page say to each other.
import type { LibraryKind } from "@pivot/core/library-fields";

export type Role = "visitor" | "user" | "owner";
export const WAYS = ["prompt", "command", "code", "zip"] as const;
export type Way = (typeof WAYS)[number];
export type Place = "site" | "claude";

/** What everyone may see of a design. */
export interface Card {
  slug: string;
  name: string;
  description: string;
  kind: LibraryKind;
  type: string;
  colour: string;
  styles: string[];
  version: number;
  /** ISO, when this version was published. */
  updated: string;
  copies: number;
  /** The version's id: its pictures and preview are kept under it. */
  media: string;
  withdrawn?: boolean;
}

export interface ItemDetail extends Card {
  areas: string[];
  files: number;
  swatches: string[];
  madeWith: string[];
  preview: string;
}

export interface Me {
  role: Role;
  name: string;
  email: string;
  provider: string;
  blocked: boolean;
  /** The owner: whether this session has shown a passkey, and whether there is one at all. */
  unlocked?: boolean;
  hasPasskey?: boolean;
  drafts?: number;
}

export interface MyCopy {
  slug: string;
  name: string;
  kind: LibraryKind;
  media: string;
  way: Way;
  place: Place;
  at: number;
  withdrawn: boolean;
}
export interface Connection {
  id: string;
  client: string;
  createdAt: number;
  usedAt: number | null;
}
export interface Account {
  connections: Connection[];
  copies: MyCopy[];
}

/** A copy, handed out: text for the clipboard, or an address to download. */
export interface Taken {
  way: Way;
  text?: string;
  url?: string;
  counted: boolean;
}

export type Fields = Pick<Card, "name" | "description" | "type" | "colour" | "styles">;

export interface DraftCard extends Fields {
  id: string;
  slug: string;
  kind: LibraryKind;
  /** The published version it would replace, or null for a first one. */
  replaces: number | null;
  errors: number;
  createdAt: number;
}
export interface DraftDetail extends DraftCard {
  prompt: string;
  preview: string;
  /** Its files differ from the published version's in these; null for a first version. */
  changed: { added: string[]; changed: string[]; removed: string[] } | null;
  /** A kit that has to be published before it. */
  waitsFor: string | null;
  report: {
    steps: { step: string; note: string; ms: number }[];
    check: { errors: number; warnings: number; open: string[] } | null;
  };
}

export interface Numbers {
  /** Day 0 is today where the owner is; 83 is eighty-three days ago. */
  rows: { item: string; way: Way; day: number; n: number }[];
  /** Different people, over 84 and 14 days, by item and in all ("" is all). */
  people: { item: string; weeks: number; days: number }[];
  joined: { weeks: number; days: number };
  /** Copies whose account was deleted since. */
  gone: { weeks: number; days: number };
  used: { weeks: number; days: number };
  items: { slug: string; name: string; media: string; kind: LibraryKind }[];
}

export interface Person {
  id: string;
  name: string;
  email: string;
  provider: string;
  joined: number;
  copies: number;
  lastCopy: number | null;
  blocked: boolean;
  /** The owner's own account, which can't be blocked. */
  owner: boolean;
}
export interface People {
  people: Person[];
  total: number;
  found: number;
  blocked: number;
}

export type LogWhat =
  | "draft"
  | "draft-deleted"
  | "published"
  | "withdrawn"
  | "restored"
  | "edited"
  | "blocked"
  | "unblocked"
  | "backup-failed";
export interface LogLine {
  id: number;
  at: number;
  what: LogWhat;
  name: string | null;
  note: string | null;
  slug: string | null;
  /** The draft, while it still waits. */
  draft: string | null;
}

/** An app asking to be connected (OAuth), as the page needs it. */
export interface ConnectAsk {
  handle: string;
  client: string;
  /** Where the answer goes; an app on this computer when `loopback`. */
  host: string;
  loopback: boolean;
}

export interface Boot {
  me: Me | null;
  items: Card[];
  /** The design whose page was asked for. */
  item?: ItemDetail;
  connect?: ConnectAsk;
  /** A page asked for that isn't there. */
  missing?: { name: string; withdrawn: boolean };
  previews: string;
  /** Whether everyone may come in. */
  open: boolean;
  /** It is closed to the one asking. */
  shut?: boolean;
  operator?: string;
  contact?: string;
}

export interface ApiError {
  error: string;
  code?: "signin" | "blocked" | "limit" | "passkey" | "origin" | "gone" | "closed";
  /** When copying works again, for `limit`. */
  again?: number;
}

/** What the owner's PIVOT sends: a list of allowed fields, never "everything except" (S2). */
export interface DraftUpload {
  source: string;
  slug: string;
  fields: Fields & { kind: LibraryKind };
  prompt: string;
  /** The kit it was built with, by its source. */
  kit: { source: string; name: string } | null;
  report: {
    steps: { step: string; note: string; ms: number }[];
    check: { errors: number; warnings: number; open: string[] } | null;
    areas: string[];
    swatches: string[];
    madeWith: string[];
  };
  manifest: {
    files: { path: string; sha256: string; bytes: number }[];
    parts: { name: string; type: string; sha256: string; bytes: number }[];
    seal: string;
  };
}
