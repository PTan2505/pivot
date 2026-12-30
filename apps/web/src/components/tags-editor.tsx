"use client";

import { Plus, X } from "lucide-react";
import { useRef, useState } from "react";
import { TAG_KIND_LABELS, type TagKind } from "@pivot/core/types";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useTags, type TagInput } from "@/lib/api";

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
          className="flex h-7 items-center gap-0.5 rounded-full bg-surface-raised pr-0.5 pl-3 text-xs font-medium text-ink-secondary [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:pr-1"
        >
          {t.name}
          <button
            type="button"
            onClick={() => remove(t.name)}
            className="grid size-6 place-items-center rounded-full text-ink-muted hover:bg-selected hover:text-ink [@media(pointer:coarse)]:size-9"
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

/**
 * An item's tags in one wrapping row, whatever their kind, and one Add that finds or creates a tag of any of them. A
 * tag's × shows on hover or focus, and always on touch.
 */
function TagRow({
  kinds,
  value,
  onChange,
}: {
  kinds: TagKind[];
  value: TagInput[];
  onChange: (v: TagInput[]) => void;
}) {
  const { data: tags = [] } = useTags();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const addButton = useRef<HTMLButtonElement>(null);
  const has = (kind: TagKind, name: string) =>
    value.some((t) => t.kind === kind && t.name.toLowerCase() === name.toLowerCase());
  const trimmed = search.trim();
  const shown = kinds.flatMap((k) => value.filter((t) => t.kind === k));
  const add = (kind: TagKind, name: string) => {
    onChange([...value, { kind, name }]);
    setSearch("");
  };
  const creatable = trimmed
    ? // a plain tag first: Enter makes one unless another kind is picked
      [...kinds]
        .reverse()
        .filter(
          (k) => !has(k, trimmed) && !tags.some((t) => t.kind === k && t.name.toLowerCase() === trimmed.toLowerCase()),
        )
    : [];
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {shown.map((t) => (
        <span
          key={`${t.kind}:${t.name}`}
          title={TAG_KIND_LABELS[t.kind]}
          className="group/tag relative flex h-8 items-center rounded-full bg-surface-raised px-3 text-[13px] text-ink-secondary [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:pr-10"
        >
          {t.name}
          <button
            type="button"
            onClick={() => {
              onChange(value.filter((x) => !(x.kind === t.kind && x.name === t.name)));
              // the tag and its button go away; keep focus in this row instead of dropping it to the page
              addButton.current?.focus();
            }}
            className="hover:bg-selected-raised absolute right-1 grid size-6 place-items-center rounded-full bg-selected text-ink opacity-0 transition-opacity duration-(--t-fast) group-hover/tag:opacity-100 focus-visible:opacity-100 [@media(pointer:coarse)]:size-9 [@media(pointer:coarse)]:bg-transparent [@media(pointer:coarse)]:opacity-100"
            aria-label={`Remove ${t.name}`}
          >
            <X className="size-3.5" />
          </button>
        </span>
      ))}
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            ref={addButton}
            type="button"
            variant="ghost"
            size="sm"
            className="text-ink-muted [@media(pointer:coarse)]:h-11"
          >
            <Plus /> Add tag
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-64 p-0">
          <Command>
            <CommandInput placeholder="Find or create a tag…" value={search} onValueChange={setSearch} />
            <CommandList>
              {!creatable.length && (
                <CommandEmpty className="py-3 text-center text-xs text-ink-muted">Type to create one.</CommandEmpty>
              )}
              {kinds.map((kind) => {
                const options = tags.filter((t) => t.kind === kind && !has(kind, t.name));
                return options.length ? (
                  <CommandGroup key={kind} heading={TAG_KIND_LABELS[kind]}>
                    {options.map((t) => (
                      <CommandItem key={t.id} value={`${t.name} ${kind}`} onSelect={() => add(kind, t.name)}>
                        {t.name}
                        {!!t.count && (
                          <span className="ml-auto text-[13px] text-ink-muted tabular-nums">{t.count}</span>
                        )}
                      </CommandItem>
                    ))}
                  </CommandGroup>
                ) : null;
              })}
              {/* last, so Enter picks an existing match before it makes a new one */}
              {creatable.length > 0 && (
                <CommandGroup forceMount heading={`Create “${trimmed}” as`}>
                  {creatable.map((kind) => (
                    <CommandItem
                      key={kind}
                      forceMount
                      value={`create ${trimmed} ${kind}`}
                      onSelect={() => add(kind, trimmed)}
                    >
                      <Plus /> {TAG_KIND_LABELS[kind]}
                    </CommandItem>
                  ))}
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
  compact = false,
}: {
  kinds: TagKind[];
  value: TagInput[];
  onChange: (v: TagInput[]) => void;
  /** An item's page: every tag in one row with one Add. Off (the default) shows a row per kind, as the add dialog does. */
  compact?: boolean;
}) {
  if (compact) return <TagRow kinds={kinds} value={value} onChange={onChange} />;
  return (
    <div className="space-y-2">
      {kinds.map((kind) => (
        <div key={kind} className="grid grid-cols-[88px_1fr] items-start gap-2">
          <span className="pt-1.5 text-xs text-ink-subtle">{TAG_KIND_LABELS[kind]}</span>
          <KindPicker kind={kind} value={value} onChange={onChange} />
        </div>
      ))}
    </div>
  );
}
