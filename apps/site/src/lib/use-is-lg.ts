import { useEffect, useState } from "react";

/** True at the lg breakpoint (1024px) and up. Starts true, as the prerendered page does. */
export function useIsLg() {
  const [lg, setLg] = useState(true);
  useEffect(() => {
    const m = window.matchMedia("(min-width: 1024px)");
    const on = () => setLg(m.matches);
    on();
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return lg;
}
