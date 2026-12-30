import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from "react";
import markBlack from "../../../docs/brand/pivot-mark-black.svg";
import mark from "../../../docs/brand/pivot-mark.svg";
import blackBlades from "../../../docs/brand/pivot-mark-black.svg?raw";
import whiteBlades from "../../../docs/brand/pivot-mark.svg?raw";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

export function Button({
  variant = "primary",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "outline" }) {
  return (
    <button
      type="button"
      {...props}
      className={cx(
        "inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-full px-4 text-[13px] font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-40 [&_svg]:size-3.5",
        variant === "primary" && "bg-key text-primary-foreground",
        variant === "ghost" && "text-ink-secondary hover:bg-surface hover:text-ink",
        variant === "outline" && "bg-surface text-ink-secondary hover:bg-surface-raised hover:text-ink",
        className,
      )}
    />
  );
}

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={cx(
        "h-9 w-full rounded-full border-0 bg-surface px-4 text-[13px] text-ink placeholder:text-ink-muted hover:bg-surface-raised focus:bg-surface-raised",
        props.className,
      )}
    />
  );
}

export function Textarea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      className={cx(
        "w-full resize-none rounded-[14px] border-0 bg-surface px-4 py-2.5 text-[13px] leading-relaxed text-ink placeholder:text-ink-muted hover:bg-surface-raised focus:bg-surface-raised",
        props.className,
      )}
    />
  );
}

export function Field({ label, htmlFor, children }: { label: string; htmlFor?: string; children: ReactNode }) {
  return (
    <div className="space-y-1">
      <label htmlFor={htmlFor} className="block text-xs text-ink-subtle">
        {label}
      </label>
      {children}
    </div>
  );
}

/** The PIVOT mark (docs/brand), white on dark and black on light, with the system setting. */
export function Logo() {
  return (
    <picture className="shrink-0">
      <source media="(prefers-color-scheme: light)" srcSet={markBlack} />
      <img src={mark} alt="" className="size-6" />
    </picture>
  );
}

// Both drawings are in the page at once: the black one's gradients get names of their own, and neither shows a tooltip.
const drawing = (svg: string) => ({ __html: svg.replace(/<title>.*?<\/title>/, "") });
const WHITE = drawing(whiteBlades);
const BLACK = drawing(blackBlades.replace(/(id="|url\(#)(top|left|right)/g, "$1black-$2"));

/** The loading icon, the same as the web app's: the mark opens, turns once and locks again (styles.css, `.working`). */
export function Working({ className, label }: { className?: string; label?: string }) {
  return (
    <span role={label ? "img" : undefined} aria-label={label} aria-hidden={!label} className={cx("working", className)}>
      <span dangerouslySetInnerHTML={WHITE} />
      <span dangerouslySetInnerHTML={BLACK} />
    </span>
  );
}
