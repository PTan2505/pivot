"use client";

import { Plus, X } from "lucide-react";
import { useId, useRef, useState } from "react";
import { TAG_KIND_LABELS, type TagKind } from "@pivot/core/types";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useTags, type TagInput } from "@/lib/api";
import { cn } from "@/lib/utils";

function KindPicker({
  kind,
  value,
  onChange,
}: {
  kind: TagKind;
  value: TagInput[];
  onChange: (v: TagInput[]) => void;
}) {
  const { data: tags = [] } = useTags();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const addButton = useRef<HTMLButtonElement>(null);
  const mine = value.filter((t) => t.kind === kind);
  const has = (name: string) => mine.some((t) => t.name.toLowerCase() === name.toLowerCase());
  const options = tags.filter((t) => t.kind === kind && !has(t.name));
  const trimmed = search.trim();
  const canCreate =
    trimmed && !has(trimmed) && !tags.some((t) => t.kind === kind && t.name.toLowerCase() === trimmed.toLowerCase());

  const add = (name: string) => {
    onChange([...value, { kind, name }]);
    setSearch("");
  };
  const remove = (name: string) => {
    onChange(value.filter((t) => !(t.kind === kind && t.name === name)));
    // The chip and its button go away; keep focus in this row instead of dropping it to the page.
    addButton.current?.focus();
  };

  return (
    <div className="flex flex-wrap items-center gap-1">
      {mine.map((t) => (
        <span
          key={t.name}
          className="flex h-7 items-center gap-1 rounded-full bg-surface-raised pr-1.5 pl-3 text-xs font-medium text-ink-secondary"
        >
          {t.name}
          <button
            type="button"
            onClick={() => remove(t.name)}
            className="grid size-4 place-items-center rounded-full text-ink-muted hover:bg-surface hover:text-ink"
            aria-label={`Remove ${t.name}`}
          >
            <X className="size-3" />
          </button>
        </span>
      ))}
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            ref={addButton}
            type="button"
            variant="secondary"
            size="xs"
            className="h-7 text-ink-muted"
            aria-label={`Add ${TAG_KIND_LABELS[kind]}`}
          >
            <Plus /> {mine.length ? "" : "Add"}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-56 p-0">
          <Command>
            <CommandInput placeholder={`${TAG_KIND_LABELS[kind]}…`} value={search} onValueChange={setSearch} />
            <CommandList>
              {/* With a new name typed, the Create row below is the answer. */}
              {!canCreate && (
                <CommandEmpty className="py-3 text-center text-xs text-muted-foreground">
                  Type to create one.
                </CommandEmpty>
              )}
              <CommandGroup>
                {options.map((t) => (
                  <CommandItem key={t.id} value={t.name} onSelect={() => add(t.name)}>
                    {t.name}
                    {!!t.count && (
                      <span className="ml-auto font-mono text-[12px] text-muted-foreground">{t.count}</span>
                    )}
                  </CommandItem>
                ))}
              </CommandGroup>
              {/* Last, so Enter picks an existing match ("dash" → Dashboard) before it makes a new one. */}
              {canCreate && (
                <CommandGroup forceMount>
                  <CommandItem forceMount value={`create ${trimmed}`} onSelect={() => add(trimmed)}>
                    <Plus /> Create “{trimmed}”
                  </CommandItem>
                </CommandGroup>
              )}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  );
}

export function TagsEditor({
  kinds,
  value,
  onChange,
  onlySet = false,
}: {
  kinds: TagKind[];
  value: TagInput[];
  onChange: (v: TagInput[]) => void;
  /**
   * The detail page's inspector: only the kinds that have a value, plus one "Add" that shows the empty kinds' rows
   * with the same pickers. Off (the default) shows every kind, as the add dialog does.
   */
  onlySet?: boolean;
}) {
  const [adding, setAdding] = useState(false);
  const listId = useId();
  const shown = onlySet && !adding ? kinds.filter((k) => value.some((t) => t.kind === k)) : kinds;
  const hasEmpty = kinds.some((k) => !value.some((t) => t.kind === k));
  return (
    <div className="space-y-2">
      <div id={listId} className={cn("space-y-2", !shown.length && "hidden")}>
        {shown.map((kind) => (
          <div key={kind} className="grid grid-cols-[88px_1fr] items-start gap-2">
            <span className="pt-1.5 text-xs text-ink-subtle">{TAG_KIND_LABELS[kind]}</span>
            <KindPicker kind={kind} value={value} onChange={onChange} />
          </div>
        ))}
      </div>
      {onlySet && (hasEmpty || adding) && (
        <Button
          type="button"
          variant="ghost"
          size="xs"
          className="text-ink-muted max-sm:h-11"
          aria-expanded={adding}
          aria-controls={listId}
          onClick={() => setAdding((a) => !a)}
        >
          {adding ? (
            "Done"
          ) : (
            <>
              <Plus /> Add<span className="sr-only"> tags</span>
            </>
          )}
        </Button>
      )}
    </div>
  );
}
