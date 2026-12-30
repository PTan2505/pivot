import * as React from "react"
import { cn } from "cn"

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "flex field-sizing-content min-h-16 w-full rounded-[10px] border border-edge bg-canvas px-3.5 py-3 text-[15px] leading-relaxed text-ink transition-colors outline-none placeholder:text-ink-subtle focus-visible:border-ink focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-accent-text focus-visible:outline-solid disabled:cursor-not-allowed disabled:opacity-40 aria-invalid:outline-2 aria-invalid:outline-danger aria-invalid:outline-solid",
        className
      )}
      {...props}
    />
  )
}

export { Textarea }
