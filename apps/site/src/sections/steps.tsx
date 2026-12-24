import { Check, ChevronLeft, ChevronRight, Pin } from "lucide-react";
import { Lead, Live, Said, Scene, Still, Title } from "@/components/scene";
import { Button } from "@/components/ui/button";
import { CopyCommand } from "@/components/ui/copy-command";
import { COMMAND, PROMISE } from "@/copy";
import { cn } from "@/lib/utils";
import { approve, type Look, QUESTIONS, stage, usePage } from "@/page-state";
import { PICKS, REFS } from "@/refs";
import { FinishedPage } from "@/sections/finished-page";
import appDark from "@/assets/stills/app-dark.webp";
import appLight from "@/assets/stills/app-light.webp";
import askDark from "@/assets/stills/ask-dark.webp";
import askLight from "@/assets/stills/ask-light.webp";
import briefDark from "@/assets/stills/brief-dark.webp";
import briefLight from "@/assets/stills/brief-light.webp";
import fbDark from "@/assets/stills/fb-dark.webp";
import fbLight from "@/assets/stills/fb-light.webp";
import optDark from "@/assets/stills/opt-dark.webp";
import optLight from "@/assets/stills/opt-light.webp";
import verDark from "@/assets/stills/ver-dark.webp";
import verLight from "@/assets/stills/ver-light.webp";

/** The hero's parts as buttons over the objects, for the keyboard: the pointer reaches the objects themselves. */
const HERO_PARTS = [
  { hit: "sample", name: "Change the headline typeface", press: () => stage.current?.nextTypeface() },
  ...["Switch between light and dark", "Mint accent", "Coral accent", "Iris accent"].map((name, n) => ({
    hit: `chip-${n}`,
    name,
    press: () => stage.current?.pressChip(n),
  })),
];

export function Ask() {
  const { said } = usePage();
  return (
    <Scene
      id="ask"
      step="ask"
      height={150}
      className="hero flat:wide:grid-cols-[5fr_6fr] flat:pt-[130px]"
      wordsClassName="gl:wide:max-w-[46vw] gl:tall:h-full gl:tall:flex gl:tall:flex-col"
      words={
        <>
          <h1 className="display outline-none" tabIndex={-1}>
            <span>Design the UI</span> <span>before</span> <span>Claude Code</span>{" "}
            <span>
              builds it<i>.</i>
            </span>
          </h1>
          <p className="lead text-ink2 tall:mt-3 mt-[26px] max-w-[40ch]">{PROMISE}</p>
          <div className="tall:mt-[18px] tall:gap-3.5 mt-[30px] flex items-center gap-5">
            <CopyCommand command={COMMAND} main />
            <Live className="text-ink2 tall:max-w-[20ch] tall:text-[13px] flat:hidden max-w-[25ch] text-[15px] leading-[1.4]">
              {said.ask}
            </Live>
          </div>
        </>
      }
      still={
        <Still dark={askDark} light={askLight} alt="The page pulled apart: type, colours, pictures and a button" />
      }
    >
      {HERO_PARTS.map((p) => (
        <button
          key={p.hit}
          type="button"
          data-hit={p.hit}
          onClick={p.press}
          aria-label={p.name}
          className="hit pointer-events-none"
        />
      ))}
    </Scene>
  );
}

export function Options() {
  const { said, answers } = usePage();
  return (
    <Scene
      id="options"
      step="opt"
      height={190}
      words={
        <>
          <Title>It asks you back.</Title>
          <Lead>How it should move, how many versions, which screen comes first.</Lead>
          <Said>{said.opt}</Said>
        </>
      }
      still={<Still dark={optDark} light={optLight} alt="Three questions on a keypad, the chosen answers pressed in" />}
    >
      {QUESTIONS.map(({ ask, options }, q) =>
        options.map((option, o) => (
          <button
            key={ask + option}
            type="button"
            data-hit={`key-${q}-${o}`}
            className="hit"
            aria-label={`${ask} ${option}`}
            aria-pressed={answers[q] === o}
            onPointerDown={() => stage.current?.pressKey(q, o)}
            onClick={() => stage.current?.answer(q, o)}
          />
        )),
      )}
    </Scene>
  );
}

export function References() {
  const { said, picked, tinted } = usePage();
  return (
    <Scene
      id="references"
      step="ref"
      height={270}
      words={
        <>
          <Title>It works from real pages.</Title>
          <Lead>
            Your saved pages come first. When they fall short, it searches free component catalogs. You pick the ones it
            works from.
          </Lead>
          <Said>{said.ref}</Said>
          <p className="text-ink2 tall:hidden flat:hidden mt-2.5 max-w-[38ch] text-[15px]">
            {picked.length ? `Picked: ${picked.join(", ")}.` : "Nothing picked yet."}
          </p>
          <div className="tall:mt-4 flat:hidden mt-[26px] flex flex-wrap items-center gap-2.5">
            <Button onClick={() => stage.current?.turnRack(1)}>
              <ChevronLeft aria-hidden />
              Turn left
            </Button>
            <Button onClick={() => stage.current?.turnRack(-1)}>
              Turn right
              <ChevronRight aria-hidden />
            </Button>
            <Button
              onClick={(e) => {
                (e.currentTarget.previousElementSibling as HTMLElement).focus(); // this button is about to go
                stage.current?.backToMint();
              }}
              className={cn("soft", !tinted && "invisible opacity-0")}
            >
              Back to mint
            </Button>
          </div>
        </>
      }
      still={
        <ul className="gl:hidden wide:grid-cols-4 grid grid-cols-2 gap-3.5">
          {REFS.map((r) => (
            <li key={r.id}>
              <img
                src={r.src}
                alt={`${r.title}, ${r.kind}, sample page${PICKS.includes(r.id) ? ", picked" : ""}`}
                width={872}
                height={545}
                loading="lazy"
                className={cn("w-full rounded-xl", PICKS.includes(r.id) && "outline-acc outline-3 outline-offset-3")}
              />
            </li>
          ))}
        </ul>
      }
    >
      {REFS.map((r) => (
        <button
          key={r.id}
          type="button"
          data-hit="page"
          data-id={r.id}
          className="hit pointer-events-none"
          aria-label={`${r.title}, ${r.kind}, sample page`}
          aria-pressed={picked.includes(r.title)}
          onFocus={() => stage.current?.faceRackPage(r.id)}
          onClick={() => stage.current?.toggleRackPage(r.id)}
        />
      ))}
    </Scene>
  );
}

export function Brief() {
  const { said, typeface, square } = usePage();
  const layers = [
    {
      tag: "look",
      name: "Look",
      value: square ? "Square corners" : "Round corners",
      press: () => stage.current?.switchCorners(),
    },
    { tag: "references", name: "References", value: "4 on the page", press: () => stage.current?.swapPicture() },
    { tag: "type", name: "Type", value: typeface, press: () => stage.current?.nextTypeface() },
    { tag: "goal", name: "Goal", value: "Install it", press: () => stage.current?.copyCommand() },
  ];
  return (
    <Scene
      id="brief"
      step="brief"
      height={230}
      words={
        <>
          <Title>A brief comes first.</Title>
          <Lead>
            Goal, type, look and references are written down before anything is styled. Every version follows the same
            brief.
          </Lead>
          <Said>{said.brief}</Said>
        </>
      }
      still={<Still dark={briefDark} light={briefLight} alt="The page in layers: look, references, type and goal" />}
    >
      {layers.map((l) => (
        <button
          key={l.tag}
          type="button"
          data-tag={l.tag}
          onClick={l.press}
          className="tag hover:bg-raised rounded-[min(var(--pill),12px)] bg-[color-mix(in_oklab,var(--surface)_82%,transparent)] px-3 py-2 text-left"
        >
          <b className="block font-medium">{l.name}</b>
          <span className="text-muted tall:text-xs text-sm">{l.value}</span>
        </button>
      ))}
    </Scene>
  );
}

const VERSIONS: { look: Look; name: string }[] = [
  { look: "edit", name: "Paper" },
  { look: "brut", name: "Steel" },
  { look: "slate", name: "Slate & Mint" },
];

export function Versions() {
  const { answers, look } = usePage();
  const count = [1, 2, 3][answers[1]] ?? 3;
  const words = ["one version", "two versions", "three versions"][count - 1];
  return (
    <Scene
      id="versions"
      step="ver"
      height={310}
      words={
        <>
          <Title>Then {words}.</Title>
          <Lead>
            {count > 1
              ? `One brief, ${words} side by side in PIVOT. Each takes a different direction.`
              : "One brief, one version in PIVOT. It still waits for your approval."}
          </Lead>
          {count > 1 && (
            <>
              <Said>Drag across the page to uncover another version. This site takes on its look.</Said>
              <div
                className="tall:mt-4 flat:hidden mt-[26px] flex flex-wrap gap-2.5"
                role="group"
                aria-label="Versions"
              >
                {VERSIONS.filter((v) => v.look !== "brut" || count === 3).map((v) => (
                  <Button
                    key={v.look}
                    aria-pressed={v.look === look}
                    onClick={() => stage.current?.showVersion(v.look)}
                    className="aria-pressed:bg-ink aria-pressed:text-bg"
                  >
                    {v.name}
                  </Button>
                ))}
              </div>
            </>
          )}
        </>
      }
      still={<Still dark={verDark} light={verLight} alt="The page model, half in paper and half in steel" />}
    />
  );
}

const noteClass =
  "tag rounded-[14px] bg-ink px-3.5 py-2.5 text-bg shadow-[0_14px_30px_-14px_rgb(0_0_0/0.5)] tall:px-2.5 tall:py-[7px]";

export function Feedback() {
  const { said, notes } = usePage();
  return (
    <Scene
      id="feedback"
      step="fb"
      height={180}
      words={
        <>
          <Title>You point at what to change.</Title>
          <Lead>Pin a note on the version itself. Claude Code reads each one and sends a new round.</Lead>
          <Said>{said.fb}</Said>
          <div className="tall:mt-4 flat:hidden mt-[26px]">
            <Button onClick={() => stage.current?.pinNote()}>
              <Pin aria-hidden />
              Add your note
            </Button>
          </div>
        </>
      }
      still={<Still dark={fbDark} light={fbLight} alt="Two notes pinned to the page model" />}
    >
      {["A bit smaller, it shouts.", "Put the command here."].map((text, n) => (
        <p key={text} data-note={n} className={noteClass}>
          {text}
        </p>
      ))}
      {notes.map((n) => (
        <p key={n.id} data-own-note={n.id} className={noteClass}>
          {n.text}
        </p>
      ))}
    </Scene>
  );
}

export function Approve() {
  const { approved } = usePage();
  return (
    <Scene
      id="approve"
      step="app"
      height={190}
      className="gl:wide:items-start gl:wide:pt-[120px]"
      wordsClassName="gl:wide:flex gl:wide:max-w-none gl:wide:items-end gl:wide:justify-between gl:wide:gap-10"
      words={
        <>
          <Title>You approve one.</Title>
          <div>
            <Live className="lead text-ink2 flat:mt-5 tall:mt-3 max-w-[42ch]">
              {approved
                ? "Approved. Claude Code can build it now."
                : "In PIVOT, with a passphrase only you know, or in the chat. Nothing is built before that."}
            </Live>
            <Button
              data-hit="approve"
              onClick={approve}
              aria-pressed={approved}
              aria-label="Approve this version"
              className="gl:hit gl:active:scale-100 gl:bg-transparent gl:p-0 flat:mt-[22px] flat:bg-acc flat:text-on-acc"
            >
              <span className="gl:hidden">{approved ? "Approved" : "Approve this version"}</span>
            </Button>
          </div>
        </>
      }
      still={<Still dark={appDark} light={appLight} alt="Three page models side by side over one Approve button" />}
    />
  );
}

const CHECKS = [
  "Desktop, tablet and phone widths",
  "Keyboard",
  "Contrast",
  "Motion, and reduced motion",
  "The tells of generic AI design",
];

export function Build() {
  return (
    <Scene
      id="build"
      step="build"
      height={280}
      words={
        <>
          <Title>Claude Code builds it, then checks it.</Title>
          <ul className="text-ink2 mt-6 grid gap-2.5 text-[17px]">
            {CHECKS.map((c) => (
              <li key={c} className="flex items-center gap-3">
                <Check aria-hidden className="text-acc-text size-[18px] shrink-0" />
                {c}
              </li>
            ))}
          </ul>
        </>
      }
    >
      <FinishedPage />
    </Scene>
  );
}
