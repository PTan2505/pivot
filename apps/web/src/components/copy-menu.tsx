"use client";

// Copy code, with the other ways to take a saved design or component along behind its chevron (SPEC §25): for an agent,
// the demo, every file, the install command. The text is built here from the page's own data (@pivot/core/copy-code).
import { Bot, ChevronDown, Copy, Files, FolderPlus, Play, SquareTerminal } from "lucide-react";
import {
  agentPrompt,
  allFiles,
  componentSource,
  demoFile,
  designSource,
  installCommand,
  mainFile,
  projectCommand,
  type CopySource,
} from "@pivot/core/copy-code";
import type { ComponentMeta, MyDesignMeta } from "@pivot/core/types";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { copyText } from "@/lib/clipboard";
import { cn } from "@/lib/utils";

/** What the menu copies from, or null for a type that has no code. */
export function copySourceOf(r: { id: string; title: string; meta: Record<string, unknown> }): CopySource | null {
  if (r.meta?.myDesign) return designSource(r, r.meta.myDesign as MyDesignMeta);
  if (r.meta?.component) return componentSource(r, r.meta.component as ComponentMeta);
  return null;
}

function Item({
  icon: Icon,
  label,
  note,
  mono,
  onSelect,
}: {
  icon: typeof Copy;
  label: string;
  note: string;
  mono?: boolean;
  onSelect: () => void;
}) {
  return (
    <DropdownMenuItem onSelect={onSelect} className="items-start gap-3 py-2">
      <Icon className="mt-0.5" />
      <span className="min-w-0">
        <span className="block">{label}</span>
        <span className={cn("block text-xs text-ink-muted", mono && "font-mono text-[11.5px] break-all")}>{note}</span>
      </span>
    </DropdownMenuItem>
  );
}

export function CopyMenu({ source: s, className }: { source: CopySource; className?: string }) {
  const main = mainFile(s);
  const demo = demoFile(s);
  const command = installCommand(s);
  const n = s.files.length;
  return (
    <div className={cn("flex", className)}>
      <Button
        className="flex-1 rounded-r-none bg-inverse pr-3.5 text-on-inverse hover:bg-inverse/90 max-sm:h-11"
        title={main.path}
        onClick={() => copyText(main.code, `Copied ${main.path}`)}
      >
        <Copy /> Copy code
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            aria-label="More ways to copy"
            className="w-9 rounded-l-none border-l border-on-inverse/20 bg-inverse p-0 text-on-inverse hover:bg-inverse/90 max-sm:h-11 max-sm:w-11"
          >
            <ChevronDown />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" sideOffset={8} className="w-[min(19rem,calc(100vw-2rem))]">
          <Item
            icon={Bot}
            label="Copy for agent"
            note="Code, set-up, and how to fit it to your stack"
            onSelect={() => copyText(agentPrompt(s), "Copied for your agent: paste it in your project’s session")}
          />
          {demo && demo !== main && (
            <Item
              icon={Play}
              label="Copy demo"
              note="The page that shows it in use"
              onSelect={() => copyText(demo.code, `Copied ${demo.path}`)}
            />
          )}
          <Item
            icon={Files}
            label="Copy all files"
            note={`${n} ${n === 1 ? "file" : "files"}, each under its path`}
            onSelect={() => copyText(allFiles(s), `Copied ${n} ${n === 1 ? "file" : "files"}`)}
          />
          <DropdownMenuSeparator />
          <Item
            icon={SquareTerminal}
            label="Copy install command"
            note={command}
            mono
            onSelect={() => copyText(command, "Copied the install command")}
          />
          {s.standalone && (
            <Item
              icon={FolderPlus}
              label="Copy new project command"
              note="A folder of its own, ready to run"
              onSelect={() => copyText(projectCommand(s), "Copied the new project command")}
            />
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
