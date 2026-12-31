import { lazy, Suspense, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { Toaster } from "@/components/ui/sonner";
import "./app.css";
import { ItemPage, Missing } from "./item";
import { Library } from "./library";
import { PasskeyDialog } from "./owner-api";
import { AccountPage, ClaudePage, ConnectPage, NoticeDialog, SignInDialog, SignInPage } from "./pages";
import { read, useHref, type Page } from "./router";
import { SearchDialog, Shell } from "./shell";
import { boot, carryOn, useStore } from "./store";

// the owner's own pages: nobody else downloads them
const pages = () => import("./owner-pages");
const DraftPage = lazy(async () => ({ default: (await import("./draft")).DraftPage }));
const NumbersPage = lazy(async () => ({ default: (await pages()).NumbersPage }));
const UsersPage = lazy(async () => ({ default: (await pages()).UsersPage }));
const LogPage = lazy(async () => ({ default: (await pages()).LogPage }));

const TITLES = {
  library: "PIVOT: finished designs to build your app from",
  signin: "Sign in",
  claude: "Use it in Claude Code",
  connect: "Connect",
  account: "Account",
  numbers: "Numbers",
  users: "Users",
  log: "Log",
  missing: "Not here",
  draft: "Draft",
};

function View({ at }: { at: Page }) {
  switch (at.page) {
    case "library":
      return <Library tab={at.tab} />;
    case "item":
      return <ItemPage key={at.id} slug={at.id} />;
    case "draft":
      return <DraftPage key={at.id} id={at.id} />;
    case "signin":
      return <SignInPage />;
    case "claude":
      return <ClaudePage />;
    case "connect":
      return <ConnectPage />;
    case "account":
      return <AccountPage />;
    case "numbers":
      return <NumbersPage />;
    case "users":
      return <UsersPage />;
    case "log":
      return <LogPage />;
    case "missing":
      return <Missing {...boot.missing} />;
  }
}

function App() {
  const at = read(useHref());
  const { items, details } = useStore();
  const title =
    at.page === "item"
      ? (details[at.id]?.name ?? items.find((i) => i.slug === at.id)?.name ?? "Not here")
      : TITLES[at.page];
  useEffect(() => {
    document.title = at.page === "library" ? title : `${title} · PIVOT`;
  }, [at.page, title]);
  // the copy somebody asked for before they signed in
  useEffect(carryOn, []);
  return (
    <>
      <Shell>
        <Suspense>
          <View at={at} />
        </Suspense>
      </Shell>
      <SignInDialog />
      <NoticeDialog />
      <PasskeyDialog />
      <SearchDialog />
      <Toaster position="bottom-center" />
    </>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
