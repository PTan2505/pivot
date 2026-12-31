import { defineConfig } from "vitest/config";

// each file runs a server of its own in Cloudflare's runtime
export default defineConfig({ test: { testTimeout: 60_000, hookTimeout: 60_000 } });
