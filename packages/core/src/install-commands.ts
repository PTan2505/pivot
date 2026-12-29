import os from "node:os";
import path from "node:path";
import { dataDir } from "./config";

/*
 * The terminal commands PIVOT tells its owner to run. They depend on how PIVOT was installed: someone who runs
 * `npx pivot-studio` has no checkout, so `pnpm …` and `npm start` mean nothing to them. The npm package's launcher sets
 * PIVOT_PACKAGE=1 (apps/cli/lib/start.mjs).
 */

export function isPackaged(): boolean {
  return process.env.PIVOT_PACKAGE === "1";
}

/** Commands that write to the data folder must name it when it isn't the default one. */
function dataDirFlag(): string {
  const dir = dataDir();
  return dir === path.join(os.homedir(), ".pivot") ? "" : ` --data-dir "${dir}"`;
}

export function installCommands() {
  return isPackaged()
    ? {
        packaged: true,
        start: `npx pivot-studio${dataDirFlag()}`,
        passphrase: `npx pivot-studio passphrase${dataDirFlag()}`,
        // the package downloads Chromium and ffmpeg when it starts
        browser: `npx pivot-studio${dataDirFlag()}`,
        extension: `npx pivot-studio extension${dataDirFlag()}`,
      }
    : {
        packaged: false,
        start: "npm start",
        passphrase: "pnpm owner:passphrase",
        browser: "pnpm setup:browser",
        extension: "pnpm ext:build",
      };
}

export type InstallCommands = ReturnType<typeof installCommands>;

/** How to get the browser parts, as a sentence for an error message. */
export function browserSetupHint(): string {
  const { packaged, browser } = installCommands();
  return packaged
    ? `Stop PIVOT and start it again with \`${browser}\`: it downloads what is missing.`
    : `Run \`${browser}\`.`;
}
