import { useRef } from "react";
import { Stage } from "@/components/stage";
import { TopBar } from "@/components/top-bar";
import { Install } from "@/sections/install";
import { Approve, Ask, Brief, Build, Feedback, Options, References, Versions } from "@/sections/steps";

export default function App() {
  const page = useRef<HTMLDivElement>(null);
  return (
    <div ref={page}>
      <a
        href="#install"
        className="focus:bg-btn focus:text-on-btn sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-60 focus:rounded-full focus:px-4 focus:py-2"
      >
        Skip to install
      </a>
      <TopBar />
      <Stage page={page} />
      <main className="relative z-1">
        <Ask />
        <Options />
        <References />
        <Brief />
        <Versions />
        <Feedback />
        <Approve />
        <Build />
        <Install />
      </main>
    </div>
  );
}
