"use client";

// The parts of a library draft that PIVOT's Prepare page and the library's own draft page both show: the card's fields
// and the twelve steps a design went through (docs/hosted-library-requirements.md §8).
import { Check, CircleAlert } from "lucide-react";
import { useId } from "react";
import {
  DESCRIPTION_MAX,
  LIBRARY_COLOURS,
  LIBRARY_STYLES,
  LIBRARY_TYPES,
  type LibraryStep,
} from "@pivot/core/library-fields";
import { Working } from "@/components/brand";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

export interface CardFields {
  name: string;
  description: string;
  type: string;
  colour: string;
  styles: string[];
}
export const fieldsReady = (v: CardFields) =>
  !!v.name.trim() &&
  !!v.description.trim() &&
  v.description.length <= DESCRIPTION_MAX &&
  !!v.type &&
  !!v.colour &&
  v.styles.length > 0;

const label = "text-[13px] text-ink-muted";

function Pick({
  id,
  value,
  all,
  onChange,
}: {
  id: string;
  value: string;
  all: readonly string[];
  onChange: (v: string) => void;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger id={id} className="w-full max-lg:data-[size=default]:h-11" aria-invalid={!value}>
        <SelectValue placeholder="Pick one">{value}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {all.map((t) => (
          <SelectItem key={t} value={t}>
            {t}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** What became of what was typed: it saves by itself, so it says so. Nothing typed yet, nothing said. */
export const LibrarySaved = ({ state }: { state: string | null }) => (
  <p role="status" className="min-h-5 text-[13px] text-ink-muted">
    {state}
  </p>
);

export function LibraryFieldsForm({ value: v, onChange }: { value: CardFields; onChange: (v: CardFields) => void }) {
  const id = useId();
  const left = DESCRIPTION_MAX - v.description.length;
  const put = (p: Partial<CardFields>) => onChange({ ...v, ...p });
  return (
    <div className="grid gap-4">
      <div className="grid gap-1.5">
        <label className={label} htmlFor={id + "n"}>
          Name
        </label>
        <Input
          id={id + "n"}
          value={v.name}
          maxLength={100}
          onChange={(e) => put({ name: e.target.value })}
          aria-invalid={!v.name.trim()}
          className="max-lg:h-11"
        />
        {!v.name.trim() && <p className="text-[13px] text-danger">Give it a name.</p>}
      </div>
      <div className="grid gap-1.5">
        <div className="flex justify-between">
          <label className={label} htmlFor={id + "d"}>
            Description
          </label>
          <span className={cn("text-[13px] tabular-nums", left < 0 ? "text-danger" : "text-ink-muted")}>
            {left} left
          </span>
        </div>
        <Textarea
          id={id + "d"}
          value={v.description}
          onChange={(e) => put({ description: e.target.value.replaceAll("\n", " ") })}
          aria-invalid={left < 0 || !v.description.trim()}
        />
        {!v.description.trim() && <p className="text-[13px] text-danger">Write a description.</p>}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="grid gap-1.5">
          <label className={label} htmlFor={id + "t"}>
            Type
          </label>
          <Pick id={id + "t"} value={v.type} all={LIBRARY_TYPES} onChange={(type) => put({ type })} />
        </div>
        <div className="grid gap-1.5">
          <label className={label} htmlFor={id + "c"}>
            Primary colour
          </label>
          <Pick id={id + "c"} value={v.colour} all={LIBRARY_COLOURS} onChange={(colour) => put({ colour })} />
        </div>
      </div>
      <div role="group" aria-label="Style, one or two" className="grid gap-1.5">
        <span className={label}>Style, one or two</span>
        <div className="flex flex-wrap gap-1.5">
          {LIBRARY_STYLES.map((s) => {
            const on = v.styles.includes(s);
            return (
              <button
                key={s}
                type="button"
                aria-pressed={on}
                disabled={!on && v.styles.length > 1}
                onClick={() => put({ styles: on ? v.styles.filter((x) => x !== s) : [...v.styles, s] })}
                className="inline-flex h-8 items-center rounded-full bg-surface satin px-3 text-[13px] text-ink-secondary transition-colors duration-(--t-fast) outline-none hover:bg-selected hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text focus-visible:outline-solid disabled:text-ink-subtle disabled:hover:bg-surface aria-pressed:bg-inverse aria-pressed:font-medium aria-pressed:text-on-inverse max-lg:h-11"
              >
                {s}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

const STEPS: [LibraryStep, string][] = [
  ["freeze", "Freeze the files"],
  ["assemble", "Make a project"],
  ["lock", "Lock the packages"],
  ["install", "Install in an empty folder"],
  ["build", "Build"],
  ["bundle", "Make the preview"],
  ["try", "Try every page"],
  ["check", "Check the design"],
  ["picture", "Take pictures"],
  ["describe", "Write the words"],
  ["licences", "Check the licences"],
  ["seal", "Seal"],
];
export const STEP_COUNT = STEPS.length;
export const stepAt = (step: string) =>
  Math.max(
    0,
    STEPS.findIndex(([s]) => s === step),
  );
const secs = (ms: number) => (ms < 1000 ? "under 1 s" : `${Math.round(ms / 1000)} s`);

export function LibrarySteps({
  done,
  now,
  stopped,
  toDecide,
}: {
  done: { step: string; note: string; ms: number }[];
  /** The step it is at, while it runs. */
  now?: string;
  /** The step it stopped at, when the design was refused. */
  stopped?: string;
  /** The design check found something the owner has to decide. */
  toDecide?: boolean;
}) {
  return (
    <ol className="edge-light rounded-2xl plate px-4 py-1.5">
      {STEPS.map(([id, name]) => {
        const was = done.find((d) => d.step === id);
        const working = !was && id === now;
        return (
          <li
            key={id}
            className="grid grid-cols-[20px_minmax(0,1fr)_auto] items-center gap-x-3 border-b border-divider py-2.5 text-[14px] last:border-0 md:grid-cols-[20px_200px_minmax(0,1fr)_auto]"
          >
            <span className="grid size-5 place-items-center text-ink-secondary">
              {id === stopped ? (
                <CircleAlert className="size-4 text-danger" aria-label="Stopped here" />
              ) : was && id === "check" && toDecide ? (
                <CircleAlert className="size-4 text-warning" aria-label="Needs you" />
              ) : was ? (
                <Check className="size-4" aria-label="Done" />
              ) : working ? (
                <Working className="size-4" label="Working" />
              ) : (
                <span className="size-1.5 rounded-full bg-divider" />
              )}
            </span>
            <span className={cn("font-medium", !was && !working && id !== stopped && "font-normal text-ink-muted")}>
              {name}
            </span>
            <span className="min-w-0 text-ink-muted max-md:order-last max-md:col-span-2 max-md:col-start-2">
              {was?.note}
            </span>
            <span className="text-right text-[13px] text-ink-muted tabular-nums">{was ? secs(was.ms) : ""}</span>
          </li>
        );
      })}
    </ol>
  );
}
