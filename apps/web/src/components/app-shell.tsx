"use client";

import { usePathname } from "next/navigation";
import { Suspense, useEffect, type ReactNode } from "react";
import { MetalLight } from "@/components/metal-light";
import { TopBar } from "@/components/top-bar";
import { trackPage } from "@/lib/last-list";

/** Pages that fill the window on their own, with no top bar: the full-screen mockup view. */
const BARE = /^\/design\/[^/]+\/mockups\/?$/;

/** The top bar, except on a bare page. Reads the path, so it sits inside Suspense (it would block prerendering). */
function Chrome() {
  const pathname = usePathname();
  useEffect(() => trackPage(pathname), [pathname]);
  return BARE.test(pathname) ? null : <TopBar />;
}

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-full flex-col">
      <MetalLight />
      {/* the fallback keeps the bar's place, so the page doesn't jump when it arrives */}
      <Suspense fallback={<div className="h-[124px] shrink-0 lg:h-16" />}>
        <Chrome />
      </Suspense>
      {/* The page scrolls (not an inner panel), so the work passes behind the islands; below 1024px it ends above the dock. */}
      <main
        id="main"
        tabIndex={-1}
        className="flex-1 pt-2 outline-none max-lg:pb-[calc(84px+env(safe-area-inset-bottom))]"
      >
        {children}
      </main>
    </div>
  );
}
