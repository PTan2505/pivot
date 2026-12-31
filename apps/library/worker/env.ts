import type { OAuthHelpers } from "@cloudflare/workers-oauth-provider";
import type { ApiError } from "../shared/api";

export interface Env {
  DB: D1Database;
  /** Code, prompts' files. Nothing here has an address. */
  FILES: R2Bucket;
  /** Previews and pictures. */
  MEDIA: R2Bucket;
  OAUTH_KV: KVNamespace;
  ASSETS: Fetcher;
  /** Put in by the OAuth provider. */
  OAUTH_PROVIDER: OAuthHelpers;

  /** https://… , without a slash at the end. */
  SITE_URL: string;
  /** Another host: previews are code, and run away from the site and its sign-in (S4). */
  PREVIEW_URL: string;
  /** The one owner: "github:<id>" or "google:<id>" (A3). No page and no request changes it. */
  OWNER: string;
  /** Lets the owner's PIVOT send drafts, and nothing else. */
  UPLOAD_KEY: string;
  /** Asked for when the owner adds a passkey, so an open session alone can't add one. */
  OWNER_SETUP_CODE: string;
  GITHUB_CLIENT_ID?: string;
  GITHUB_CLIENT_SECRET?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  /** What "Copy command" starts with; the personal link follows. */
  TAKE_COMMAND: string;
  /** "1" lets everyone in. Anything else keeps the library closed: only the owner gets past the sign-in. */
  OPEN?: string;
  /** Who runs the library, and an email or https address to write to: on the Terms and Privacy pages. */
  OPERATOR?: string;
  CONTACT?: string;
  /** "1" on this computer only: a page stands in for GitHub and Google. */
  LOCAL?: string;
}

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

/** A "no" with the words the person reads. */
export class Refused extends Error {
  constructor(
    readonly status: 400 | 401 | 403 | 404 | 409 | 410 | 413 | 429,
    message: string,
    readonly more: Omit<ApiError, "error"> = {},
  ) {
    super(message);
  }
}

/** The stand-ins for sign-in work on this computer and nowhere else, whatever the settings say (U4). */
export const isLocal = (env: Env) =>
  env.LOCAL === "1" && ["localhost", "127.0.0.1"].includes(new URL(env.SITE_URL).hostname);

export const isOpen = (env: Env) => env.OPEN === "1";

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
export const sha256 = async (data: string | ArrayBuffer | Uint8Array) =>
  hex(
    await crypto.subtle.digest(
      "SHA-256",
      (typeof data === "string" ? new TextEncoder().encode(data) : data) as BufferSource,
    ),
  );

/** 32 random bytes, for a link or a session. */
export function randomToken(): string {
  const b = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...b))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}

/** Compares without telling, by its time, how much was right. */
export async function same(a: string, b: string): Promise<boolean> {
  const [x, y] = await Promise.all([sha256(a), sha256(b)]);
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return d === 0 && b.length > 0;
}

/** A path on this site to go back to, never another site's address. */
export function pathOnly(next: string | null | undefined, site: string): string {
  if (!next?.startsWith("/")) return "/";
  try {
    const u = new URL(next, site);
    return u.origin === new URL(site).origin ? u.pathname + u.search + u.hash : "/";
  } catch {
    return "/";
  }
}
