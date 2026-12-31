// The owner's side of the page: requests that need the passkey, and the dialog that asks for it.
import { startAuthentication, startRegistration } from "@simplewebauthn/browser";
import { Fingerprint } from "lucide-react";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Working } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { api, Failed, said } from "./api";
import { Empty } from "./library";
import { get, set, useStore } from "./store";

type Options = Parameters<typeof startAuthentication>[0]["optionsJSON"];
type NewOptions = Parameters<typeof startRegistration>[0]["optionsJSON"];
export type Action = "unlock" | "publish" | "withdraw" | "restore" | "block" | "unblock";

/** Asks the passkey about one action on one thing; the server takes the answer for that and nothing else. */
async function passkey(action: Action, target = "") {
  const optionsJSON = await api<Options>("/api/admin/passkey/ask", { body: { action, target } });
  return startAuthentication({ optionsJSON });
}
const open = () => set({ me: { ...get().me!, unlocked: true, hasPasskey: true } });

/** Opens the owner's side when it is closed. False when they closed the dialog instead. */
export const unlock = () =>
  new Promise<boolean>((done) => {
    get().lock?.done(false);
    set({
      lock: {
        done: (ok) => {
          set({ lock: null });
          done(ok);
        },
      },
    });
  });

/** A request of the owner's; when their session has closed meanwhile, the passkey is asked and it is sent again. */
export async function owner<T>(url: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  try {
    return await api<T>(url, init);
  } catch (e) {
    if (!(e instanceof Failed) || e.is.code !== "passkey") throw e;
    set({ me: { ...get().me!, unlocked: false } });
    if (!(await unlock())) throw e;
    return api<T>(url, init);
  }
}
/** An action that needs the passkey each time. Null when the person let it go. */
export async function confirmed<T>(action: Action, target: string, url: string, body: object = {}): Promise<T | null> {
  if (!get().me?.unlocked && !(await unlock())) return null;
  return api<T>(url, { body: { ...body, passkey: await passkey(action, target) } });
}
/** The browser's own words for "they closed it" say nothing to a person. */
export const passkeySaid = (e: unknown) =>
  e instanceof Error && ["NotAllowedError", "AbortError"].includes(e.name) ? "Your passkey wasn’t used." : said(e);

export interface Loaded<T> {
  data: T | null;
  error: string | null;
  again: () => void;
}
/** Reads one of the owner's lists, once their side is open. */
export function useOwner<T>(url: string): Loaded<T> {
  const { me } = useStore();
  const [run, setRun] = useState(0);
  const [got, setGot] = useState<{ url: string; data: T | null; error: string | null }>({
    url,
    data: null,
    error: null,
  });
  const ready = !!me?.unlocked;
  useEffect(() => {
    if (!ready) return;
    let on = true;
    api<T>(url).then(
      (data) => on && setGot({ url, data, error: null }),
      (e) => {
        if (!on) return;
        if (e instanceof Failed && e.is.code === "passkey") set({ me: { ...get().me!, unlocked: false } });
        else setGot({ url, data: null, error: said(e) });
      },
    );
    return () => {
      on = false;
    };
  }, [url, ready, run]);
  const again = useCallback(() => setRun((n) => n + 1), []);
  return { ...(got.url === url ? got : { data: null, error: null }), again };
}

/** What a page of the owner's shows until its data is there: the passkey first, then loading, or what went wrong. */
export function Locked<T>({
  of,
  loading,
  children,
}: {
  of: Loaded<T>;
  loading?: ReactNode;
  children: (data: T) => ReactNode;
}) {
  const { me } = useStore();
  if (me?.role !== "owner")
    return <Empty title="Only the owner sees this" body="The published designs are in the library." />;
  if (!me.unlocked)
    return (
      <Empty
        title="Open it with your passkey"
        body="Drafts, numbers and people are for you alone. It stays open for 12 hours."
      >
        <Button onClick={() => void unlock()} className="max-lg:h-11">
          <Fingerprint /> {me.hasPasskey ? "Use passkey" : "Add a passkey"}
        </Button>
      </Empty>
    );
  if (of.error)
    return (
      <Empty title="It didn’t load" body={of.error}>
        <Button variant="secondary" onClick={of.again} className="max-lg:h-11">
          Try again
        </Button>
      </Empty>
    );
  if (!of.data)
    return (
      loading ?? (
        <p className="grid place-items-center py-24 text-ink-muted">
          <Working className="size-6" label="Loading" />
        </p>
      )
    );
  return children(of.data);
}

/** Asked once for each 12 hours: the passkey, or the first one with the code from the server's settings. */
export function PasskeyDialog() {
  const { lock, me } = useStore();
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [was, setWas] = useState(lock);
  if (lock !== was) {
    setWas(lock);
    if (lock) {
      setWrong(null);
      setCode("");
    }
  }
  const first = !me?.hasPasskey;
  const go = async () => {
    setBusy(true);
    setWrong(null);
    try {
      if (first) {
        const optionsJSON = await api<NewOptions>("/api/admin/passkey/add/ask", { body: { code } });
        await api("/api/admin/passkey/add", { body: { code, passkey: await startRegistration({ optionsJSON }) } });
      } else await api("/api/admin/passkey/unlock", { body: { passkey: await passkey("unlock") } });
      open();
      get().lock?.done(true);
    } catch (e) {
      setWrong(passkeySaid(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={!!lock} onOpenChange={(o) => !o && !busy && lock?.done(false)}>
      <DialogContent className="sm:max-w-[400px]">
        <DialogHeader>
          <DialogTitle>{first ? "Add your passkey" : "Use your passkey"}</DialogTitle>
          <DialogDescription>
            {first
              ? "The owner’s side opens with a passkey only. The code is in the server’s settings."
              : "It opens the owner’s side for 12 hours."}
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void go();
          }}
        >
          {first && (
            <div className="grid gap-1.5">
              <label htmlFor="setup-code" className="text-[13px] text-ink-muted">
                Setup code
              </label>
              <Input
                id="setup-code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                autoComplete="off"
                spellCheck={false}
                className="h-11 font-mono"
              />
            </div>
          )}
          {wrong && (
            <p role="alert" className="text-[14px] text-danger">
              {wrong}
            </p>
          )}
          <Button type="submit" className="h-11" disabled={busy || (first && !code.trim())}>
            {busy ? <Working /> : <Fingerprint />}{" "}
            {busy ? "Waiting for your passkey" : first ? "Add passkey" : "Use passkey"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
