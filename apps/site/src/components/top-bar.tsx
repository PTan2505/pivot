import { ModeSwitch } from "@/components/ui/mode-switch";
import { Wordmark } from "@/components/wordmark";
import { cn } from "@/lib/utils";

/** `data-link` marks what the 3D model of this bar copies. */
export function TopBar() {
  return (
    <header
      data-bar
      className="text-ink2 rounded-pill tall:top-3 tall:h-[52px] tall:gap-3.5 tall:pl-[18px] fixed inset-x-[max(20px,3.4vw)] top-4 z-30 flex h-14 items-center gap-[26px] bg-[color-mix(in_oklab,var(--surface)_72%,transparent)] pr-2.5 pl-[22px] text-[15px] backdrop-blur-[18px] backdrop-saturate-[1.3] transition-[background-color] duration-900 ease-(--turn)"
    >
      <a href="#ask" className="mr-auto flex">
        <Wordmark />
      </a>
      <a data-link href="#options" className="hover:text-ink tall:hidden">
        How it works
      </a>
      <a data-link href="https://github.com/PTan2505/pivot" className="hover:text-ink tall:hidden">
        GitHub
      </a>
      <ModeSwitch />
      <a
        data-link
        data-filled
        href="#install"
        className={cn(
          "rounded-pill bg-btn text-on-btn approved:bg-acc approved:text-on-acc inline-flex h-[38px] items-center px-[18px] font-medium",
          "transition-[background-color,transform] duration-150 active:scale-[0.97]",
        )}
      >
        Install
      </a>
    </header>
  );
}
