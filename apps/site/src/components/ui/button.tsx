import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export const buttonClass =
  "rounded-pill inline-flex items-center gap-2.5 whitespace-nowrap font-medium transition-transform duration-150 ease-out active:scale-[0.97]";

/** A quiet button; the page's one accent button is CopyCommand. */
export function Button({ className, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={cn(buttonClass, "bg-raised text-ink h-11 px-[18px] text-base [&_svg]:size-[18px]", className)}
      {...props}
    />
  );
}
