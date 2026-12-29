// PIVOT names the commands that exist for how it was installed: `npx pivot-studio …` has no checkout, so a `pnpm`
// command there leaves its owner stuck (they can't set the passphrase, so they can't approve a design).
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { browserSetupHint, installCommands } from "../src/install-commands";
import { authorizeOwner } from "../src/owner-approval";

// only the path matters here; the real config refuses the default folder in tests
let dir = path.join(os.homedir(), ".pivot");
vi.mock("../src/config", () => ({ dataDir: () => dir }));

afterEach(() => vi.unstubAllEnvs());

describe("install commands", () => {
  it("are pnpm and npm in a checkout", () => {
    vi.stubEnv("PIVOT_PACKAGE", "");
    expect(installCommands()).toMatchObject({
      packaged: false,
      start: "npm start",
      passphrase: "pnpm owner:passphrase",
    });
    expect(browserSetupHint()).toContain("pnpm setup:browser");
  });

  it("are npx pivot-studio in the npm package, never pnpm", () => {
    vi.stubEnv("PIVOT_PACKAGE", "1");
    const { packaged, ...commands } = installCommands();
    expect(packaged).toBe(true);
    expect(commands.passphrase).toBe("npx pivot-studio passphrase");
    for (const c of [...Object.values(commands), browserSetupHint()]) expect(c).not.toMatch(/pnpm|npm start/);
  });

  it("name a data folder that isn't the default, so the passphrase lands where PIVOT reads it", () => {
    vi.stubEnv("PIVOT_PACKAGE", "1");
    dir = "/tmp/my pivot";
    expect(installCommands().passphrase).toBe('npx pivot-studio passphrase --data-dir "/tmp/my pivot"');
  });

  it("reach the refusal an owner sees when no passphrase is set", () => {
    vi.stubEnv("PIVOT_PACKAGE", "1");
    dir = "/tmp/pivot-without-a-passphrase";
    expect(() => authorizeOwner({ bearer: null, passphrase: "x" })).toThrow(/npx pivot-studio passphrase/);
  });
});
