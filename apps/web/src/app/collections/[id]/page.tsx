"use client";

import { ClipboardCopy, Ellipsis, PackageOpen, Trash2 } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { Suspense, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ConfirmButton } from "@/components/confirm-button";
import { LibraryView } from "@/components/library-view";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useUi } from "@/components/ui-store";
import { copyContext } from "@/hooks/use-copy-resource";
import { api, useInvalidate, useShowOther } from "@/lib/api";
import type { CollectionDTO } from "@pivot/core/types";

function NameInput({ id, initial }: { id: string; initial: string }) {
  const [name, setName] = useState(initial);
  const invalidate = useInvalidate();
  const qc = useQueryClient();
  const rename = async () => {
    if (!name.trim() || name === initial) return setName(initial);
    await api(`/api/collections/${id}`, { method: "PATCH", json: { name } });
    invalidate();
    // The title reads this collection's own query.
    qc.invalidateQueries({ queryKey: ["collection", id] });
  };
  return (
    <input
      value={name}
      onChange={(e) => setName(e.target.value)}
      onBlur={rename}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      aria-label="Collection name"
      // As wide as the name (the count sits right after it, as on Library); `size` is the fallback where field-sizing
      // isn't supported.
      className="field-sizing-content max-w-full min-w-[3ch] bg-transparent font-medium text-ink outline-none"
      size={Math.max(6, name.length)}
    />
  );
}

function useCollection(id: string) {
  return useQuery({ queryKey: ["collection", id], queryFn: () => api<CollectionDTO>(`/api/collections/${id}`) });
}

function CollectionTitle({ id }: { id: string }) {
  const { data } = useCollection(id);
  return data ? (
    <NameInput key={data.name} id={id} initial={data.name} />
  ) : (
    <span className="opacity-0">Collection</span>
  );
}

function CollectionActions({ id }: { id: string }) {
  const router = useRouter();
  const invalidate = useInvalidate();
  const { openExport } = useUi();
  const showOther = useShowOther();
  const { data } = useCollection(id);
  const ids = useQuery({
    queryKey: ["resources", { collection: id, ids: true }],
    queryFn: () => api<{ id: string }[]>(`/api/resources?collection=${id}`),
  });
  const all = ids.data?.map((r) => r.id) ?? [];
  const [deleting, setDeleting] = useState(false);

  return (
    <>
      <Button variant="secondary" disabled={!all.length} onClick={() => copyContext(all)}>
        <ClipboardCopy /> Copy for Claude
      </Button>
      {showOther && (
        <Button
          variant="secondary"
          disabled={!all.length}
          onClick={() => openExport({ ids: all, name: data?.name ?? "collection" })}
        >
          <PackageOpen /> Export
        </Button>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="More actions" className="max-lg:size-11">
            <Ellipsis />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(true)}>
            <Trash2 aria-hidden /> Delete collection
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmButton
        open={deleting}
        onOpenChange={setDeleting}
        title={`Delete “${data?.name}”?`}
        description="Only the collection is deleted. Its resources stay in your library."
        confirmLabel="Delete collection"
        onConfirm={async () => {
          await api(`/api/collections/${id}`, { method: "DELETE" });
          invalidate();
          router.push("/");
          toast.success("Collection deleted");
        }}
      />
    </>
  );
}

function CollectionFromParams() {
  const { id } = useParams<{ id: string }>();
  return (
    <LibraryView
      key={id}
      collectionId={id}
      title={<CollectionTitle id={id} />}
      actions={<CollectionActions id={id} />}
      emptyState={
        <div className="max-w-sm space-y-2">
          <p className="text-sm font-medium">This collection is empty</p>
          <p className="text-sm text-muted-foreground">
            Select resources in the library and choose “Collection”, or add from a resource’s detail page.
          </p>
        </div>
      }
    />
  );
}

export default function CollectionPage() {
  return (
    <Suspense>
      <CollectionFromParams />
    </Suspense>
  );
}
