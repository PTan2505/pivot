"use client";

import { Suspense } from "react";
import { DesignSessionsView } from "@/components/design-projects";

/** Design work done with the pivot:design skill, grouped by project (the folder Claude Code was opened in) › repo. */
export default function DesignSessionsPage() {
  return (
    <Suspense>
      <DesignSessionsView />
    </Suspense>
  );
}
