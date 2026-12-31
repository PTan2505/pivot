// Before the first paint: the mode picked last time here, or the system's. src/shim/themes.tsx changes it from then on.
(() => {
  let mode;
  try {
    mode = localStorage.getItem("pivot-mode");
  } catch {}
  if (mode !== "light" && mode !== "dark")
    mode = matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  document.documentElement.classList.add(mode);
})();
