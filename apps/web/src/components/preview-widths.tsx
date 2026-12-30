"use client";

// The widths a mockup, a design or a component is looked at in, and the switch between them. Shared by the design
// session's mockups (design-mockups.tsx, mockup-stage.tsx) and the pages of saved designs and components.
import { cn } from "@/lib/utils";

export const WIDTHS = { desktop: 1440, tablet: 834, phone: 390 } as const;
export type Width = keyof typeof WIDTHS;
export const WIDTH_LABEL: Record<Width, string> = { desktop: "Desktop", tablet: "Tablet", phone: "Phone" };

export function Pill({ active, className, ...props }: React.ComponentProps<"button"> & { active: boolean }) {
  return (
    <button
      type="button"
      className={cn(
        "flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium transition-colors outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text focus-visible:outline-solid",
        active ? "bg-selected satin text-ink" : "text-ink-muted hover:text-ink",
        className,
      )}
      {...props}
    />
  );
}

/** Desktop, Tablet, Phone: a radio group that ←/→ move through, like any other. */
export function WidthSwitch({
  value,
  onChange,
  options,
  className,
}: {
  value: Width;
  onChange: (w: Width) => void;
  /** Only these widths; all three when left out. */
  options?: Width[];
  className?: string;
}) {
  const all = options ?? (Object.keys(WIDTHS) as Width[]);
  return (
    <div
      role="radiogroup"
      aria-label="Width"
      className={cn("flex w-fit gap-0.5 rounded-full bg-surface p-0.5", className)}
      onKeyDown={(e) => {
        const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        if (!by) return;
        e.preventDefault();
        const next = all[(all.indexOf(value) + by + all.length) % all.length];
        onChange(next);
        e.currentTarget.querySelector<HTMLElement>(`[data-width="${next}"]`)?.focus();
      }}
    >
      {all.map((w) => (
        <Pill
          key={w}
          role="radio"
          data-width={w}
          aria-checked={w === value}
          tabIndex={w === value ? 0 : -1}
          active={w === value}
          onClick={() => onChange(w)}
          className="max-sm:px-2.5 [@media(pointer:coarse)]:h-11"
        >
          {WIDTH_LABEL[w]}
        </Pill>
      ))}
    </div>
  );
}
