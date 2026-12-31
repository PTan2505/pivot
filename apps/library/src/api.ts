import type { ApiError } from "../shared/api";

export class Failed extends Error {
  constructor(
    readonly status: number,
    readonly is: ApiError,
  ) {
    super(is.error);
  }
}

export async function api<T>(url: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: init.method ?? (init.body === undefined ? "GET" : "POST"),
      headers: init.body === undefined ? undefined : { "content-type": "application/json" },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
  } catch {
    throw new Failed(0, { error: "The library didn’t answer. Check your connection and try again." });
  }
  const body = (await res.json().catch(() => null)) as unknown;
  if (!res.ok) throw new Failed(res.status, (body as ApiError | null) ?? { error: "Something went wrong. Try again." });
  return body as T;
}

export const said = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");
