import { CopyCommand } from "@/components/ui/copy-command";
import { Wordmark } from "@/components/wordmark";
import { COMMAND, PROMISE } from "@/copy";
import { usePage } from "@/page-state";
import { refById } from "@/refs";

/**
 * The page PIVOT designed. The 3D model is measured from it (the `data-part`s), and at the end of Build the
 * model flattens into it, so what the visitor chose on the way is what stands here.
 */
export function FinishedPage() {
  const { tiles } = usePage();
  return (
    <div data-page role="group" aria-label="The finished page" className="finished">
      <div data-phone-bar aria-hidden className="phone-bar">
        <Wordmark className="h-[13px]" />
        <span
          data-link
          data-filled
          className="rounded-pill bg-btn text-on-btn inline-flex h-9 items-center px-3.5 text-sm font-medium"
        >
          Install
        </span>
      </div>
      <p data-part="headline" className="finished-headline">
        <span className="block">Design the UI</span>{" "}
        <span className="block">
          <span className="finished-break">before</span> <span className="finished-break">Claude Code</span>
        </span>{" "}
        <span className="block">
          builds it<i>.</i>
        </span>
      </p>
      <div className="finished-copy">
        <p data-part="lead">{PROMISE}</p>
        <CopyCommand command={COMMAND} part="cta" />
      </div>
      <div className="finished-tiles">
        {tiles.map((id, n) => (
          <img key={n} data-part="tile" src={refById(id).src} alt="" width={872} height={545} />
        ))}
      </div>
    </div>
  );
}
