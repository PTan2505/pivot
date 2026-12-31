"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useId, useState } from "react";
import type { LibrarySettings } from "@pivot/core/library-drafts";
import type { LibrarySite } from "@pivot/core/library-send";
import { Working } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";

const KEY = ["library-settings"];
const linesOf = (text: string) => [
  ...new Set(
    text
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean),
  ),
];

/**
 * Settings › Public library: the licence that goes into every design sent to the owner's website, and the names a draft is
 * searched for. Both stay in PIVOT's database.
 */
export function PublicLibrarySection() {
  const id = useId();
  const qc = useQueryClient();
  const { data, error } = useQuery({ queryKey: KEY, queryFn: () => api<LibrarySettings>("/api/library/settings") });
  const { data: standing, error: badSite } = useQuery({
    queryKey: ["library-site"],
    queryFn: () => api<{ site: LibrarySite }>("/api/library/standing"),
  });
  // what was typed and isn't saved; null follows what is saved
  const [licence, setLicence] = useState<string | null>(null);
  const [names, setNames] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const was = { licence: data?.licence ?? "", names: (data?.privateNames ?? []).join("\n") };
  const text = { licence: licence ?? was.licence, names: names ?? was.names };
  const list = linesOf(text.names);
  const changed = !!data && (text.licence !== was.licence || list.join("\n") !== was.names);
  const short = list.find((n) => n.length < 2);

  useEffect(() => {
    if (!changed) return;
    const stay = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", stay);
    return () => window.removeEventListener("beforeunload", stay);
  }, [changed]);

  const save = async () => {
    setBusy(true);
    setWrong(null);
    try {
      const next = await api<LibrarySettings>("/api/library/settings", {
        method: "PATCH",
        json: { licence: text.licence, privateNames: list },
      });
      qc.setQueryData(KEY, next);
      setLicence(null);
      setNames(null);
      setSaved(true);
    } catch (e) {
      setWrong(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  };
  const typing = (put: (v: string) => void) => (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    put(e.target.value);
    setSaved(false);
  };

  return (
    <section id="public-library" className="scroll-mt-28 space-y-3">
      <div>
        <h2 className="text-[18px] leading-7 font-medium tracking-[-0.01em]">Public library</h2>
        <p className="text-sm text-muted-foreground">
          For designs you send to your own website.{" "}
          {standing &&
            (standing.site.url ? (
              <>
                PIVOT sends to{" "}
                <span className="font-mono text-xs [overflow-wrap:anywhere] text-ink">{standing.site.url}</span>.
              </>
            ) : (
              "No website is set yet: put LIBRARY_URL and LIBRARY_UPLOAD_KEY in PIVOT’s .env."
            ))}
        </p>
      </div>
      <div className="edge-light space-y-5 rounded-2xl plate p-5 text-sm">
        <div className="space-y-1.5">
          <label htmlFor={`${id}l`} className="font-medium">
            Licence
          </label>
          <Textarea
            id={`${id}l`}
            rows={10}
            maxLength={40_000}
            disabled={!data}
            value={text.licence}
            onChange={typing(setLicence)}
            aria-describedby={`${id}lh`}
            className="max-h-[420px] font-mono text-[13px] leading-5"
          />
          <p id={`${id}lh`} className="text-xs text-muted-foreground">
            Goes into every design as LICENSE.md. A design keeps the text it was prepared with, so prepare it again
            after a change. Without a text, nothing can be sent to a website online.
          </p>
        </div>
        <div className="space-y-1.5">
          <label htmlFor={`${id}n`} className="font-medium">
            Private names
          </label>
          <Textarea
            id={`${id}n`}
            rows={4}
            disabled={!data}
            value={text.names}
            onChange={typing(setNames)}
            aria-describedby={`${id}nh`}
          />
          <p id={`${id}nh`} className="text-xs text-muted-foreground">
            One on each line: your company, clients, projects. You are warned when a design you prepare holds one. The
            list stays in PIVOT.
          </p>
        </div>
        {(wrong || error || badSite || short) && (
          <p role="alert" className="text-danger">
            {short
              ? `“${short}” is too short to look for. Use at least two letters.`
              : (wrong ?? error?.message ?? badSite?.message)}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button
            className="min-w-[88px] max-lg:h-11"
            disabled={!changed || !!short || busy}
            onClick={() => void save()}
          >
            {busy && <Working />} {busy ? "Saving" : "Save"}
          </Button>
          <p role="status" className="text-muted-foreground">
            {changed ? "Not saved yet" : saved ? "Saved" : ""}
          </p>
        </div>
      </div>
    </section>
  );
}
