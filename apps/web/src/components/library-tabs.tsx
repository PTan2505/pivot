"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import { TYPE_DEFS, visibleSections, type ResourceType, type Section } from "@pivot/core/types";
import { TypeIcon } from "@/components/type-icon";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { sectionHref } from "@/hooks/use-library-params";
import { useCounts, useShowOther } from "@/lib/api";
import { cn } from "@/lib/utils";

const tab =
  "inline-flex h-11 shrink-0 items-center gap-1 rounded-full px-3.5 text-[14px] whitespace-nowrap text-ink-secondary transition-colors duration-(--t-fast) outline-none hover:bg-surface-raised hover:text-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent-text focus-visible:outline-solid aria-[current=page]:bg-selected aria-[current=page]:font-medium aria-[current=page]:text-ink lg:h-9";

/** The tabs a type has of its own; the rest of the Library's types sit under "More". */
const TABBED: ResourceType[] = ["reference", "component"];

function Tab({
  href,
  current,
  className,
  children,
}: {
  href: string;
  current: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link href={href} aria-current={current ? "page" : undefined} className={cn(tab, className)}>
      {children}
    </Link>
  );
}

/**
 * What the Library shows: Everything, References, Components, the other types (under More, with Knowledge and Skills
 * when "Other resource types" is on), My designs and Sources. The order and the layout carry over between tabs. Below
 * 1024px My designs and Sources are in the dock instead.
 */
export function LibraryTabs({ section, type }: { section: Section; type: ResourceType | undefined }) {
  const sp = useSearchParams();
  const { data: counts } = useCounts();
  const showOther = useShowOther();
  const keep = (href: string) => {
    const url = new URLSearchParams(href.split("?")[1] ?? "");
    for (const k of ["sort", "view"]) if (sp.get(k)) url.set(k, sp.get(k)!);
    return url.size ? `/?${url}` : "/";
  };
  const library = visibleSections(showOther).find((s) => s.id === "library")!;
  const rest = library.types.filter((t) => !TABBED.includes(t));
  const others = visibleSections(showOther).filter((s) => !["library", "my-designs", "sources"].includes(s.id));
  // the type or section under More that is open now: More takes its name
  const under = others.includes(section) || section.id === "knowledge" || section.id === "skills" ? section : null;
  const underLabel = under
    ? type && under.types.length > 1
      ? TYPE_DEFS[type].plural
      : under.label
    : type && rest.includes(type)
      ? TYPE_DEFS[type].plural
      : null;

  return (
    <nav
      aria-label="In the library"
      className="-mx-4 flex max-w-[100vw] [scrollbar-width:none] gap-1 overflow-x-auto px-4 md:-mx-5 md:px-5 lg:mx-0 lg:px-0"
    >
      <Tab href={keep("/")} current={section.id === "library" && !type}>
        Everything
      </Tab>
      {TABBED.map((t) => (
        <Tab key={t} href={keep(`/?type=${t}`)} current={type === t}>
          {TYPE_DEFS[t].plural}
        </Tab>
      ))}
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-current={underLabel ? "page" : undefined}
          aria-label={underLabel ? `${underLabel}, more types` : "More types"}
          className={cn(tab, "pr-2.5 aria-expanded:bg-surface-raised aria-[current=page]:aria-expanded:bg-selected")}
        >
          {underLabel ?? "More"}
          <ChevronDown aria-hidden className="size-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" sideOffset={8} className="w-60">
          <TypeItems types={rest} counts={counts} href={(t) => keep(`/?type=${t}`)} />
          {others.map((s) => (
            <div key={s.id}>
              <DropdownMenuSeparator />
              {s.types.length > 1 ? (
                <>
                  <DropdownMenuLabel>{s.label}</DropdownMenuLabel>
                  <DropdownMenuItem asChild>
                    <Link href={keep(sectionHref(s))}>All {s.label.toLowerCase()}</Link>
                  </DropdownMenuItem>
                </>
              ) : null}
              <TypeItems types={s.types} counts={counts} href={(t) => keep(`/?type=${t}`)} />
            </div>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <Tab href="/?type=my_design" current={section.id === "my-designs"} className="max-lg:hidden">
        My designs
      </Tab>
      <Tab href="/?type=source" current={section.id === "sources"} className="max-lg:hidden">
        Sources
      </Tab>
    </nav>
  );
}

function TypeItems({
  types,
  counts,
  href,
}: {
  types: readonly ResourceType[];
  counts: Record<string, number> | undefined;
  href: (t: ResourceType) => string;
}) {
  return types.map((t) => (
    <DropdownMenuItem key={t} asChild>
      <Link href={href(t)}>
        <TypeIcon type={t} />
        {TYPE_DEFS[t].plural}
        <span className="ml-auto font-mono text-[12px] text-ink-muted tabular-nums">{counts?.[t] ?? 0}</span>
      </Link>
    </DropdownMenuItem>
  ));
}
