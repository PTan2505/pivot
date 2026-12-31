// The terms and the privacy page. What they say is what the server does: change one with the other. Drafts until the owner,
// and someone who knows the law, have read them (docs/hosted-library-review.md).
import type { ReactNode } from "react";
import { Lock } from "lucide-react";
import { PivotWordmark } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Middle, H1, PageFrame } from "./pages";
import { focus } from "./shell";
import Link from "./shim/link";
import { boot, useStore } from "./store";

const CHANGED = "31 December 2026";
const who = boot.operator ?? "PIVOT’s owner";

/** Where to write to, or nothing when no address is set. */
export function Contact({ children }: { children?: ReactNode }) {
  if (!boot.contact) return null;
  const web = boot.contact.startsWith("https://");
  return (
    <a
      href={web ? boot.contact : `mailto:${boot.contact}`}
      className={cn("rounded font-medium text-ink underline underline-offset-3 hover:no-underline", focus)}
    >
      {children ?? (web ? boot.contact.replace("https://", "") : boot.contact)}
    </a>
  );
}

const Paper = ({ title, parts }: { title: string; parts: [string, ReactNode[]][] }) => (
  <PageFrame title={title}>
    <p className="-mt-6 text-[14px] text-ink-muted">Last changed on {CHANGED}</p>
    {parts.map(([h, lines]) => (
      <section key={h} className="space-y-3">
        <h2 className="text-[18px] leading-7 font-medium tracking-[-0.01em]">{h}</h2>
        {lines.map((l, i) => (
          <p key={i} className="max-w-[65ch] text-[15px] leading-[1.6] text-ink-secondary">
            {l}
          </p>
        ))}
      </section>
    ))}
  </PageFrame>
);

const write = boot.contact
  ? [
      <>
        Write to <Contact />.
      </>,
    ]
  : [];

export const TermsPage = () => (
  <Paper
    title="Terms"
    parts={[
      [
        "What this is",
        [
          `A library of finished interface designs, run by ${who}. Looking at a design and trying it out needs no account. Copying one does, and it is free.`,
        ],
      ],
      [
        "Your account",
        [
          "You sign in with GitHub or Google. One account for each person. What is copied with it, here or in Claude Code, counts as yours.",
          "You can delete it at any time on the Account page.",
        ],
      ],
      [
        "What you may do with a design",
        [
          "Use it and change it in your own work and in your clients’, paid or not. You don’t have to name PIVOT.",
          "Don’t sell it, give it away or share it as a design, a template, a theme or a kit, changed or not, and don’t put it in a tool that offers it to others.",
          "Each copy comes with a LICENSE.md. When it and this page differ, LICENSE.md counts. Packages, icons and fonts inside a design keep their own licences, listed in its THIRD_PARTY.md.",
          "PIVOT’s name and mark aren’t part of any design. Put in your own.",
        ],
      ],
      [
        "Limits",
        [
          "An account can copy 30 times an hour. Don’t collect the library with a script, and don’t try to get around the sign-in or the limits. An account that does is blocked from copying.",
        ],
      ],
      [
        "No promises",
        [
          "The designs and this site come as they are, without a warranty. Check a design before you rely on it: its code, its accessibility and the packages it uses. As far as the law allows, we aren’t liable for what comes from using them.",
          "A design can change or be withdrawn, and the site can stop. What you have copied by then stays yours to use under its licence.",
        ],
      ],
      ["Changes", ["The date at the top says when this page last changed."]],
      ...(write.length ? ([["Questions, or a blocked account", write]] as [string, ReactNode[]][]) : []),
    ]}
  />
);

export const PrivacyPage = () => (
  <Paper
    title="Privacy"
    parts={[
      [
        "Without an account",
        [
          `Looking around keeps nothing about you in the library’s database. There are no ads, no analytics and no tracking by others. ${who} runs the site.`,
        ],
      ],
      [
        "With an account",
        [
          "From GitHub or Google we read your account’s number there, your name and your email, and nothing else. We never see your password.",
          "We keep those, the day you first signed in and the last time you did, and what you copied: which design, when, in which way, and whether its files were fetched.",
          "When you connect Claude Code or another app, we keep the app’s name, the day you connected it and when it was last used.",
          "It is used to let you copy, to count copies and to stop abuse. It isn’t sold or passed on.",
        ],
      ],
      [
        "Cookies",
        [
          "One cookie keeps you signed in, for 30 days. Another exists for ten minutes while you sign in, and a third while you connect an app. Your choice of light or dark stays in your browser.",
        ],
      ],
      [
        "Who else is involved",
        [
          "The site runs at Cloudflare, which handles every request, its address included, to deliver the pages and protect them. GitHub or Google knows that you signed in here. Each has a privacy policy of its own.",
        ],
      ],
      [
        "How long, and how to delete it",
        [
          "Delete your account on the Account page: your name, email, sign-ins and connected apps go at once, and your copies stay in the totals without you.",
          "Nightly backups can hold the old data for up to 14 days more, and then it is gone from those too.",
        ],
      ],
      [
        "Your rights",
        [
          <>
            You can ask what we keep about you, and have it corrected or deleted.{" "}
            {boot.contact && (
              <>
                Write to <Contact />.
              </>
            )}
          </>,
        ],
      ],
      ["Changes", ["The date at the top says when this page last changed."]],
    ]}
  />
);

/** All there is while the library is closed to the person looking. */
export function ClosedPage() {
  const { me } = useStore();
  return (
    <Middle>
      <PivotWordmark className="mx-auto h-9" />
      <div className="space-y-2.5 text-center text-balance">
        <H1>Not open yet</H1>
        <p className="text-[15px] text-ink-secondary">PIVOT’s library of finished designs opens here later.</p>
      </div>
      {!me && (
        <Button asChild variant="secondary" className="mx-auto max-lg:h-11">
          <Link href="/signin">
            <Lock /> Owner’s sign-in
          </Link>
        </Button>
      )}
    </Middle>
  );
}
