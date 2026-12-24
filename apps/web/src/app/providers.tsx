"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "next-themes";
import { useState, type ReactNode } from "react";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { UiProvider } from "@/components/ui-store";

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { staleTime: 10_000, refetchOnWindowFocus: true, retry: 1 } },
      }),
  );
  // Slate & Mint, dark or light: the system setting until the owner picks one in the top bar (ModeSwitch);
  // next-themes puts `dark` or `light` on <html>, which the tokens in globals.css and shadcn components key off.
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      storageKey="pivot-mode"
      disableTransitionOnChange
    >
      <QueryClientProvider client={client}>
        <TooltipProvider delayDuration={300}>
          <UiProvider>
            {children}
            <Toaster position="bottom-right" />
          </UiProvider>
        </TooltipProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
