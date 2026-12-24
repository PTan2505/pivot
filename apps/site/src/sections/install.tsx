import { Button } from "@/components/ui/button";
import { CommandLine } from "@/components/ui/copy-command";
import { COMMAND } from "@/copy";
import { startOver, usePage } from "@/page-state";

const SETUP = [
  { text: "Start PIVOT.", command: COMMAND },
  {
    text: "In a second terminal, set the passphrase yourself. PIVOT asks for it when you approve a design there.",
    command: "npx pivot-studio passphrase",
  },
  {
    text: "Add the Claude Code plugin, start a new Claude Code session, then type /pivot:design and what you need.",
    command: "claude plugin install pivot --marketplace PTan2505/pivot",
  },
];

export function Install() {
  const { changes } = usePage();
  return (
    <section id="install" data-install className="gutter bg-bg relative z-2 pt-[140px] pb-[60px]">
      {changes.length > 0 && (
        <p className="text-ink mb-14 flex flex-wrap items-center gap-x-3.5 gap-y-2">
          <span>You changed this page: {changes.join(", ")}.</span>
          <Button
            onClick={() => {
              startOver();
              document.querySelector<HTMLElement>("h1")?.focus({ preventScroll: true }); // this button is gone now
            }}
          >
            Start over
          </Button>
        </p>
      )}
      <h2 className="display h2">Set up in three commands.</h2>
      <p className="lead text-ink2 mt-5 max-w-[38ch]">
        PIVOT runs on your machine, next to Claude Code. You need Node.js 22 or newer and Claude Code 2.1.292 or newer.
      </p>
      <ol className="mt-11 grid max-w-[760px] gap-[22px]">
        {SETUP.map((s) => (
          <li key={s.command}>
            <p className="text-ink2 mb-2 text-base">{s.text}</p>
            <CommandLine command={s.command} />
          </li>
        ))}
      </ol>
      <footer className="text-muted mt-[110px] flex flex-wrap justify-between gap-5 text-sm">
        <span>MIT licence</span>
        <a href="https://github.com/PTan2505/pivot" className="hover:text-ink">
          GitHub
        </a>
        <span>Sample pages are fictional brands</span>
        <span>Designed with PIVOT</span>
      </footer>
    </section>
  );
}
