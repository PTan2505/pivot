// A PIVOT that is running but slow must not look like one that isn't running: the agent would tell the user to start it,
// and take a round for lost that is being saved. Checked through HttpSource (apps/mcp) against a small fake app that
// takes requests and doesn't answer them.
import http from "node:http";
import type { AddressInfo } from "node:net";
import { API_FEATURES } from "@pivot/core/capabilities";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HttpSource, uploadTimeoutMs } from "../../../apps/mcp/src/http-source";
import { runTool } from "../src/tools";
import { WRITE_TOOLS } from "../src/write-tools";

const ID = "11111111-2222-4333-8444-555555555555";
/** The mockup check has its own test (mockup-report.test.ts); this one is about slow answers. */
const unchecked = (source: HttpSource) => Object.assign(source, { mockupCheck: undefined });
const saveMockups = WRITE_TOOLS.find((t) => t.name === "save_design_mockups")!;

let server: http.Server;
let base: string;
/** Routes that take the request and never answer. */
let silent: RegExp;
let hits: string[];
/** The timeouts the client asked for, in order; each really fires after 50 ms. */
let timeouts: number[];

beforeEach(async () => {
  silent = /^\/api\/(?!capabilities)/;
  hits = [];
  timeouts = [];
  server = http.createServer((req, res) => {
    const route = req.url!.split("?")[0];
    hits.push(`${req.method} ${route}`);
    req.resume();
    if (silent.test(route)) return;
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ app: "pivot", apiVersion: 4, features: API_FEATURES }));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const timeout = AbortSignal.timeout.bind(AbortSignal);
  vi.spyOn(AbortSignal, "timeout").mockImplementation((ms) => {
    timeouts.push(ms);
    // the capabilities check gets its real time unless it is the silent route
    return timeout(silent.test("/api/capabilities") || ms !== 5_000 ? 50 : ms);
  });
});

afterEach(async () => {
  vi.restoreAllMocks();
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
});

const errorOf = async (p: ReturnType<typeof runTool>) =>
  ((await p).structuredContent as { error?: { code: string; message: string } }).error;

describe("a PIVOT that is running but slow", () => {
  it("save_design_mockups says the round may already be saved, and never to start PIVOT", async () => {
    const err = await errorOf(
      runTool(saveMockups, unchecked(new HttpSource(base)), {
        sessionId: ID,
        mockups: [{ title: "A", html: "<p>1</p>" }],
      }),
    );
    expect(err?.code).toBe("app_timeout");
    expect(err?.message).toContain("is running but didn't answer within 70 seconds");
    expect(err?.message).toContain("may already be saved");
    expect(err?.message).toContain("get_design_session");
    expect(err?.message).toContain("save the same set again");
    expect(err?.message).toContain("don't start PIVOT again");
    expect(err?.message).not.toMatch(/npx|npm start/);
    // sent once: the client never repeats a write by itself
    expect(hits).toEqual(["GET /api/capabilities", `POST /api/design/sessions/${ID}/mockups`]);
  });

  it("any other write says it may be saved too; a read only says to try again", async () => {
    const source = new HttpSource(base);
    await expect(source.annotate(ID, "note")).rejects.toMatchObject({
      code: "app_timeout",
      message: expect.stringMatching(/within 20 seconds.*may already be saved.*before you send it again/),
    });
    const read = await source.getDesignSession(ID).catch((e) => e);
    expect(read).toMatchObject({ code: "app_timeout", message: expect.stringContaining("Try again in a moment.") });
    expect(read.message).not.toContain("saved");
  });

  it("a timeout of the check before the call says nothing was sent", async () => {
    silent = /^\/api\//;
    const err = await new HttpSource(base).annotate(ID, "note").catch((e) => e);
    expect(err).toMatchObject({ code: "app_timeout", message: expect.stringContaining("Nothing was sent") });
    expect(hits).toEqual(["GET /api/capabilities"]);
  });

  it("gives uploads time by their size, and other calls 20 seconds", async () => {
    const MB = 1024 * 1024;
    expect(uploadTimeoutMs(1)).toBe(70_000);
    expect(uploadTimeoutMs(4.5 * MB)).toBe(110_000);
    // a full round: 9 versions of 2 MB; Node's fetch itself gives up at 5 minutes
    expect(uploadTimeoutMs(18 * MB)).toBe(240_000);
    expect(uploadTimeoutMs(200 * MB)).toBeLessThan(300_000);

    const source = new HttpSource(base);
    const version = (mb: number) => ({ title: `${mb} MB`, html: "x".repeat(mb * MB) });
    await source.saveDesignMockups(ID, { mockups: [version(1), version(2)] }).catch(() => {});
    await source.addMyDesignAsset(ID, uploadOf(2 * MB)).catch(() => {});
    await source.annotate(ID, "note").catch(() => {});
    expect(timeouts.filter((ms) => ms !== 5_000)).toEqual([90_000, 80_000, 20_000]);
  });
});

const uploadOf = (bytes: number) => ({
  data: Buffer.alloc(bytes),
  mimeType: "image/png",
  fileName: "shot.png",
  role: "design-shot" as const,
});
