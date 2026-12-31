import { Check, CircleAlert, Laptop, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { PivotWordmark, Working } from "@/components/brand";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { Account, Connection } from "../shared/api";
import { api, said } from "./api";
import { CopyLine, Empty } from "./library";
import { Contact } from "./papers";
import { go, useHref } from "./router";
import { focus } from "./shell";
import github from "./shim/github.svg?raw";
import google from "./shim/google.svg?raw";
import Link from "./shim/link";
import { boot, set, signIn, take, useStore } from "./store";
import { INSTALL, picture, time, VIA, WAYS, when } from "./words";

const LOGO: Record<string, string> = { github, google };
const Mark = ({ of }: { of: string }) =>
  LOGO[of] ? (
    <span
      aria-hidden
      className="grid size-4 place-items-center [&_svg]:size-4 [&_svg]:fill-current"
      dangerouslySetInnerHTML={{ __html: LOGO[of].replace(/<title>.*?<\/title>/, "") }}
    />
  ) : null;

function Providers({ onPick }: { onPick: (provider: string) => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  // coming back with the browser's Back shows the page as it was left
  useEffect(() => {
    const free = () => setBusy(null);
    addEventListener("pageshow", free);
    return () => removeEventListener("pageshow", free);
  }, []);
  return (
    <div className="grid gap-2.5">
      {(["github", "google"] as const).map((p, i) => (
        <Button
          key={p}
          size="lg"
          variant={i ? "secondary" : "default"}
          className="h-11 w-full text-[15px]"
          disabled={!!busy}
          onClick={() => {
            setBusy(p);
            onPick(p);
          }}
        >
          {busy === p ? <Working /> : <Mark of={p} />}Continue with {VIA[p]}
        </Button>
      ))}
    </div>
  );
}
const Small = () => (
  <p className="text-[13px] leading-[1.5] text-ink-muted">
    PIVOT keeps your name, your email and what you copied.{" "}
    <Link href="/privacy" className={cn("rounded underline underline-offset-3 hover:text-ink", focus)}>
      Privacy
    </Link>
  </p>
);

/** Asked at the first Copy, over the design; the copy then goes on by itself. */
export function SignInDialog() {
  const { ask } = useStore();
  const href = useHref();
  const [last, setLast] = useState(ask);
  if (ask && ask !== last) setLast(ask);
  return (
    <Dialog open={!!ask} onOpenChange={(o) => !o && set({ ask: null })}>
      <DialogContent className="sm:max-w-[400px]">
        <DialogHeader>
          <DialogTitle>Sign in to copy</DialogTitle>
          <DialogDescription>{last?.item.name} is copied as soon as you are in. It’s free.</DialogDescription>
        </DialogHeader>
        <Providers onPick={(p) => signIn(p, href, last)} />
        <Small />
      </DialogContent>
    </Dialog>
  );
}

export const Middle = ({ children }: { children: ReactNode }) => (
  <div className="grid flex-1 place-items-center px-4 py-12">
    <div className="edge-light grid w-full max-w-[480px] gap-7 rounded-3xl plate px-6 py-9 sm:gap-8 sm:p-12">
      {children}
    </div>
  </div>
);
export const H1 = ({ children }: { children: ReactNode }) => (
  <h1 className="text-[24px] leading-8 font-medium tracking-[-0.025em] text-ink">{children}</h1>
);

function whyNot(error: string | null) {
  if (!error) return null;
  if (error === "closed") return "That account isn’t the owner’s. Nothing was kept of it.";
  if (error === "cancelled") return "You weren’t signed in. Pick an account to try again.";
  const other = error === "google" ? "GitHub" : "Google";
  if (VIA[error]) return `${VIA[error]} didn’t answer. Try again, or use ${other}.`;
  return "That sign-in was too old. Try again.";
}
export function SignInPage() {
  const { me } = useStore();
  const q = new URLSearchParams(useHref().split("?")[1]);
  const next = q.get("next") || "/";
  const wrong = whyNot(q.get("error"));
  useEffect(() => {
    if (me) go("/", { replace: true });
  }, [me]);
  if (me) return null;
  return (
    <Middle>
      <PivotWordmark className="mx-auto h-9" />
      <div className="space-y-2.5 text-center text-balance">
        <H1>Sign in to PIVOT</H1>
        <p className="text-[15px] text-ink-secondary">
          {boot.shut
            ? "The library is closed for now. Only its owner can sign in."
            : "Looking is free. An account is for copying, here and in Claude Code."}
        </p>
      </div>
      {wrong && (
        <p role="alert" className="flex gap-2.5 text-[14px] text-danger">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          {wrong}
        </p>
      )}
      <Providers onPick={(p) => signIn(p, next)} />
      <div className="text-center text-balance">
        <Small />
      </div>
    </Middle>
  );
}

/** Claude Code, or another app, asks to use the library in the person's name. The question came with the page. */
export function ConnectPage() {
  const ask = boot.connect;
  const [busy, setBusy] = useState<"yes" | "no" | null>(null);
  const [wrong, setWrong] = useState<string | null>(null);
  const [sent, setSent] = useState<"yes" | "no" | null>(null);
  if (!ask)
    return (
      <Empty
        className="flex-1"
        title="This question is too old"
        body="Go back to Claude Code and connect again. It opens a fresh page."
      >
        <Button variant="secondary" className="max-lg:h-11" onClick={() => go("/claude")}>
          How to connect
        </Button>
      </Empty>
    );
  const answer = async (agree: boolean) => {
    const word = agree ? "yes" : "no";
    setBusy(word);
    setWrong(null);
    try {
      const { redirectTo } = await api<{ redirectTo: string }>("/api/connect", { body: { handle: ask.handle, agree } });
      setSent(word);
      location.assign(redirectTo);
    } catch (e) {
      setWrong(said(e));
      setBusy(null);
    }
  };
  if (sent)
    return (
      <Middle>
        <span className="mx-auto grid size-11 place-items-center rounded-full bg-selected satin">
          {sent === "yes" ? <Check className="size-5" aria-hidden /> : <X className="size-5" aria-hidden />}
        </span>
        <div className="space-y-2.5 text-center text-balance">
          <H1>{sent === "yes" ? "Connected" : "Not connected"}</H1>
          <p className="text-[15px] text-ink-secondary">
            {sent === "yes"
              ? `Go back to ${ask.client}. It carries on by itself.`
              : `${ask.client} can still design with you. It can’t copy from the library.`}
          </p>
        </div>
      </Middle>
    );
  return (
    <Middle>
      <PivotWordmark className="mx-auto h-9" />
      <div className="space-y-2.5 text-center text-balance">
        <H1>Connect {ask.client}?</H1>
        <p className="text-[15px] text-ink-secondary">
          {ask.loopback
            ? "An app on this computer is asking. Go on only if you just started this."
            : `The answer goes to ${ask.host}. Go on only if you just started this.`}
        </p>
      </div>
      <ul className="grid gap-3 text-[14px] text-ink-secondary">
        {["Copies designs in your name", "Counts toward your 30 copies an hour"].map((x) => (
          <li key={x} className="flex items-center gap-2.5">
            <Check className="size-4 shrink-0 text-ink-muted" aria-hidden />
            {x}
          </li>
        ))}
        <li className="flex items-center gap-2.5">
          <X className="size-4 shrink-0 text-ink-muted" aria-hidden />
          Can’t see, change or delete your account
        </li>
      </ul>
      {wrong && (
        <p role="alert" className="text-[14px] text-danger">
          {wrong}
        </p>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Button variant="secondary" className="h-11" disabled={!!busy} onClick={() => void answer(false)}>
          Cancel
        </Button>
        <Button className="h-11" disabled={!!busy} onClick={() => void answer(true)}>
          {busy === "yes" && <Working />} Connect
        </Button>
      </div>
    </Middle>
  );
}

export const Panel = ({ title, note, children }: { title: string; note?: string; children: ReactNode }) => (
  <section aria-label={title}>
    <div className="mb-3">
      <h2 className="text-[18px] leading-6 font-medium text-ink">{title}</h2>
      {note && <p className="mt-1 text-[14px] text-ink-muted">{note}</p>}
    </div>
    {children}
  </section>
);
export const plate = "edge-light rounded-2xl plate px-4 md:px-5";
export const PageFrame = ({
  title,
  children,
  wide,
  action,
}: {
  title: string;
  children: ReactNode;
  wide?: boolean;
  action?: ReactNode;
}) => (
  <div className={cn("mx-auto w-full px-4 pt-6 pb-20 md:px-5", wide ? "max-w-[1240px] lg:px-7" : "max-w-[760px]")}>
    <div className="mb-7 flex flex-wrap items-center gap-3">
      <H1>{title}</H1>
      {action && <div className="ml-auto">{action}</div>}
    </div>
    <div className="grid grid-cols-[minmax(0,1fr)] gap-9">{children}</div>
  </div>
);

function useAccount() {
  const { me } = useStore();
  const [got, setGot] = useState<{ data: Account | null; error: string | null }>({ data: null, error: null });
  const [run, setRun] = useState(0);
  useEffect(() => {
    if (!me) return;
    let on = true;
    api<Account>("/api/account").then(
      (data) => on && setGot({ data, error: null }),
      (e) => on && setGot({ data: null, error: said(e) }),
    );
    return () => {
      on = false;
    };
  }, [me, run]);
  return { ...got, again: () => setRun((n) => n + 1), put: (data: Account) => setGot({ data, error: null }) };
}

const LOCAL = location.hostname === "localhost";
export function ClaudePage() {
  const { data } = useAccount();
  const on = data?.connections[0];
  const step =
    "grid grid-cols-[32px_minmax(0,1fr)] gap-x-3.5 border-b border-divider py-6 first:pt-1 last:border-0 sm:gap-x-6";
  const N = ({ n }: { n: number }) => (
    <span
      aria-hidden
      className="grid size-8 place-items-center rounded-full bg-selected satin text-[14px] font-medium tabular-nums"
    >
      {n}
    </span>
  );
  const h2 = "text-[18px] leading-8 font-medium";
  return (
    <PageFrame title="Use it in Claude Code">
      <ol>
        <li className={step}>
          <N n={1} />
          <div className="min-w-0 space-y-3">
            <h2 className={h2}>Install the plugin</h2>
            <CopyLine primary text={INSTALL} label="Copy the install command" />
          </div>
        </li>
        <li className={step}>
          <N n={2} />
          <div className="min-w-0 space-y-3">
            <h2 className={h2}>Say what you need</h2>
            <CopyLine
              wrap
              text="Design a console for our repair shop. Show me PIVOT’s designs first."
              label="Copy the example"
            />
            <p className="text-[14px] text-ink-muted">Claude Code shows the designs that fit, and you pick one.</p>
          </div>
        </li>
        <li className={step}>
          <N n={3} />
          <div className="min-w-0 space-y-3">
            <h2 className={h2}>Connect it once</h2>
            {on ? (
              <p className="flex flex-wrap items-center gap-x-2 text-[15px] text-ink-secondary">
                <Check className="size-4" aria-hidden />
                {on.client} is connected
                <Button variant="ghost" size="sm" className="max-lg:h-11" onClick={() => go("/account")}>
                  Manage
                </Button>
              </p>
            ) : (
              <p className="text-[15px] text-ink-secondary">
                The first time you pick a design, this site opens and asks you to agree.
              </p>
            )}
            {LOCAL && (
              <CopyLine
                text={`claude mcp add --transport http pivot-library ${location.origin}/mcp`}
                label="Copy the command for this computer"
              />
            )}
            <p className="text-[14px] text-ink-muted">
              The design skills work without an account. Only the library needs one.
            </p>
          </div>
        </li>
      </ol>
    </PageFrame>
  );
}

export function AccountPage() {
  const { me } = useStore();
  const { data, error, again, put } = useAccount();
  const [ask, setAsk] = useState<Connection | "delete" | null>(null);
  const [last, setLast] = useState(ask);
  if (ask && ask !== last) setLast(ask);
  if (!me)
    return (
      <Empty
        className="flex-1"
        title="You’re signed out"
        body="Your account shows what you copied and what is connected."
      >
        <Button className="max-lg:h-11" onClick={() => go("/signin?next=%2Faccount")}>
          Sign in
        </Button>
      </Empty>
    );
  const row =
    "grid items-center gap-1.5 border-b border-divider py-3.5 text-[14px] last:border-0 sm:grid-cols-[160px_1fr] sm:gap-4";
  const away = last === "delete";
  const yes = async () => {
    try {
      if (away) {
        await api("/api/account", { method: "DELETE" });
        location.assign("/");
        return;
      }
      const c = last as Connection;
      await api(`/api/connections/${c.id}`, { method: "DELETE" });
      put({ ...data!, connections: data!.connections.filter((x) => x.id !== c.id) });
      toast.success(`${c.client} is disconnected`);
    } catch (e) {
      toast.error(away ? "Your account is still here" : "It’s still connected", { description: said(e) });
    }
  };
  const waiting = (n: number) => (
    <div className={cn(plate, "grid gap-3 py-4")} role="status" aria-label="Loading">
      {Array.from({ length: n }, (_, i) => (
        <Skeleton key={i} className="h-9 rounded-lg" />
      ))}
    </div>
  );
  return (
    <PageFrame title="Account">
      {me.blocked && (
        <p role="status" className="flex gap-2.5 text-[15px] text-ink-secondary">
          <CircleAlert className="mt-1 size-4 shrink-0 text-warning" aria-hidden />
          <span>
            This account can look, but not copy. PIVOT’s owner turned that off.{" "}
            {boot.contact && (
              <>
                Is that wrong? Write to <Contact />.
              </>
            )}
          </span>
        </p>
      )}
      <Panel title="You">
        <dl className={plate}>
          <div className={row}>
            <dt className="text-ink-muted">Name</dt>
            <dd className="break-words">{me.name}</dd>
          </div>
          <div className={row}>
            <dt className="text-ink-muted">Email</dt>
            <dd className="break-words">{me.email || "Not shared"}</dd>
          </div>
          <div className={row}>
            <dt className="text-ink-muted">Signed in with</dt>
            <dd className="flex items-center gap-2">
              <Mark of={me.provider} />
              {VIA[me.provider] ?? me.provider}
              {me.hasPasskey && ", and a passkey"}
            </dd>
          </div>
        </dl>
      </Panel>
      {error ? (
        <Empty className="py-10" title="The rest didn’t load" body={error}>
          <Button variant="secondary" className="max-lg:h-11" onClick={again}>
            Try again
          </Button>
        </Empty>
      ) : (
        <>
          <Panel title="Connected apps">
            {!data ? (
              waiting(1)
            ) : (
              <ul className={plate}>
                {data.connections.map((c) => (
                  <li
                    key={c.id}
                    className="flex flex-wrap items-center gap-3 border-b border-divider py-3.5 text-[14px] last:border-0"
                  >
                    <Laptop className="size-4 text-ink-muted" aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{c.client}</p>
                      <p className="text-[13px] text-ink-muted">
                        {`Connected ${when(c.createdAt).toLowerCase()}. `}
                        {c.usedAt ? `Last used ${when(c.usedAt).toLowerCase()}` : "Not used yet"}
                      </p>
                    </div>
                    <Button size="sm" variant="secondary" className="max-lg:h-11" onClick={() => setAsk(c)}>
                      Disconnect
                    </Button>
                  </li>
                ))}
                {!data.connections.length && (
                  <li className="flex flex-wrap items-center gap-3 py-3.5 text-[14px] text-ink-muted">
                    <p className="flex-1">No app is connected.</p>
                    <Button size="sm" variant="secondary" className="max-lg:h-11" onClick={() => go("/claude")}>
                      How to connect
                    </Button>
                  </li>
                )}
              </ul>
            )}
          </Panel>
          <Panel title="Your copies" note="Copying one again gives you its newest version.">
            {!data ? (
              waiting(3)
            ) : data.copies.length ? (
              <ul className={cn(plate, "px-2 md:px-2")}>
                {data.copies.map((c) => (
                  <li
                    key={c.slug + c.way + c.place}
                    className="flex items-center gap-3 border-b border-divider px-2 py-2.5 text-[14px] last:border-0"
                  >
                    {c.withdrawn ? (
                      <span className="h-10 w-16 shrink-0 rounded-lg bg-canvas" />
                    ) : (
                      <img src={picture(c)} alt="" className="h-10 w-16 shrink-0 rounded-lg object-cover object-top" />
                    )}
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/d/${c.slug}`}
                        className={cn("block max-w-full truncate rounded py-1 font-medium hover:underline", focus)}
                      >
                        {c.name}
                      </Link>
                      <p className="text-[13px] text-ink-muted">
                        {WAYS[c.way]}, {c.place === "claude" ? "Claude Code" : "Website"}
                        <span className="block sm:hidden">{when(c.at)}</span>
                      </p>
                    </div>
                    <span className="shrink-0 text-[13px] text-ink-muted max-sm:hidden">{when(c.at)}</span>
                    {c.withdrawn ? (
                      <span className="shrink-0 px-2 text-[13px] text-ink-muted">Withdrawn</span>
                    ) : (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="max-lg:h-11"
                        aria-label={`Copy again: ${c.name}`}
                        onClick={() => void take(c, c.way)}
                      >
                        Copy again
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className={cn(plate, "py-4 text-[14px] text-ink-muted")}>Nothing yet. What you copy is listed here.</p>
            )}
          </Panel>
        </>
      )}
      {me.role !== "owner" && (
        <Panel title="Delete account">
          <div className={cn(plate, "flex flex-wrap items-center gap-3 py-3.5 text-[14px]")}>
            <p className="min-w-0 flex-1 text-ink-secondary">
              Your name, email and list of copies are deleted. What you copied stays yours.
            </p>
            <Button size="sm" variant="destructive" className="max-lg:h-11" onClick={() => setAsk("delete")}>
              Delete account
            </Button>
          </div>
        </Panel>
      )}
      <AlertDialog open={!!ask} onOpenChange={(o) => !o && setAsk(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {away ? "Delete your account?" : `Disconnect ${(last as Connection | null)?.client}?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {away
                ? "This can’t be undone. Claude Code is disconnected too."
                : `Connected ${when((last as Connection | null)?.createdAt ?? 0).toLowerCase()}. It stops at once, and you can connect it again.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => void yes()}>
              {away ? "Delete account" : "Disconnect"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageFrame>
  );
}

/** What stopped a copy, or one that waits for a press because the browser wanted one. */
export function NoticeDialog() {
  const { notice } = useStore();
  const [last, setLast] = useState(notice);
  if (notice && notice !== last) setLast(notice);
  const [done, setDone] = useState(false);
  const close = () => {
    set({ notice: null });
    setDone(false);
  };
  const [title, body] = !last
    ? ["", ""]
    : last.is === "limit"
      ? [
          "That’s 30 copies this hour",
          `You can copy again at ${time(last.again)}. Looking and running designs still works.`,
        ]
      : last.is === "blocked"
        ? ["This account can’t copy", "PIVOT’s owner turned that off. You can still look at every design."]
        : [
            `${last.name} is ready`,
            `Your browser wants one more press before it copies the ${WAYS[last.way].toLowerCase()}.`,
          ];
  return (
    <Dialog open={!!notice} onOpenChange={(o) => !o && close()}>
      <DialogContent className="sm:max-w-[400px]">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {body}
            {last?.is === "blocked" && boot.contact && (
              <>
                {" "}
                Is that wrong? Write to <Contact />.
              </>
            )}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          {last?.is === "ready" ? (
            <Button
              className="h-11 w-full"
              onClick={() =>
                void navigator.clipboard.writeText(last.text).then(
                  () => {
                    setDone(true);
                    setTimeout(close, 700);
                  },
                  () => toast.error("The browser blocked the clipboard."),
                )
              }
            >
              {done && <Check />} {done ? "Copied" : `Copy the ${WAYS[last.way].toLowerCase()}`}
            </Button>
          ) : (
            <Button variant="secondary" className="max-sm:h-11" onClick={close}>
              Close
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
