"use client";

import { useParams } from "next/navigation";
import { Suspense } from "react";
import { LibraryPrepare } from "@/components/library-prepare";

function Prepare() {
  const { id } = useParams<{ id: string }>();
  return <LibraryPrepare id={id} />;
}

export default function PreparePage() {
  return (
    <Suspense>
      <Prepare />
    </Suspense>
  );
}
