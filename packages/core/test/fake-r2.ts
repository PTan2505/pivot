// A pretend Cloudflare R2 for the tests: s3rver, a local S3-compatible server, so no Cloudflare account is needed.
//
// s3rver writes an upload straight to the object's final path, and answers before that file is complete, so a read at
// the same moment gets an empty or partial object. R2 never does that: an object is there whole or not at all. Here an
// upload goes to files beside the final ones, which are renamed into place once they are complete.
import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import S3rver from "s3rver";

/** The parts of s3rver's file store used here (its lib/stores/filesystem.js; the package has no types). */
interface FileStore {
  getResourcePath(bucket: string, key: string, resource: string): string;
  putMetadata(bucket: string, key: string, metadata: Record<string, string>, md5: string): Promise<void>;
  putObject(object: {
    bucket: string;
    key: string;
    content: Buffer | AsyncIterable<Buffer>;
    metadata: Record<string, string>;
  }): Promise<{ size: number; md5: string }>;
}

function publishWhole(store: FileStore) {
  store.putObject = async ({ bucket, key, content, metadata }) => {
    const chunks: Buffer[] = [];
    if (Buffer.isBuffer(content)) chunks.push(content);
    else for await (const chunk of content) chunks.push(chunk);
    const data = Buffer.concat(chunks);
    const md5 = createHash("md5").update(data).digest("hex");

    const staged = `${key}.${randomUUID()}`;
    // The object goes last: until it is there, s3rver says the key doesn't exist and reads neither of the others. Its
    // staged name isn't "object", which listings look for.
    const moves = [
      ["object.md5", "object.md5"],
      ["metadata.json", "metadata.json"],
      ["staged", "object"],
    ].map(([from, to]) => [store.getResourcePath(bucket, staged, from), store.getResourcePath(bucket, key, to)]);
    try {
      await fs.mkdir(path.dirname(moves[2][0]), { recursive: true });
      await fs.writeFile(moves[2][0], data);
      await store.putMetadata(bucket, staged, metadata, md5);
      for (const [from, to] of moves) await fs.rename(from, to);
    } catch (err) {
      for (const [from] of moves) await fs.rm(from, { force: true });
      throw err;
    }
    return { size: data.length, md5 };
  };
}

/** Starts a pretend R2 with one bucket, kept in `directory`. `env` holds the R2_* settings that point PIVOT at it. */
export async function startFakeR2(directory: string, bucket: string) {
  const server = new S3rver({
    port: 0,
    address: "127.0.0.1",
    silent: true,
    directory,
    configureBuckets: [{ name: bucket, configs: [] }],
  });
  publishWhole((server as unknown as { store: FileStore }).store);
  const { port } = (await server.run()) as { port: number };
  return {
    env: {
      // s3rver accepts these fixed credentials
      R2_ACCESS_KEY_ID: "S3RVER",
      R2_SECRET_ACCESS_KEY: "S3RVER",
      R2_BUCKET: bucket,
      R2_ENDPOINT: `http://127.0.0.1:${port}`,
    },
    close: () => server.close(),
  };
}

export type FakeR2 = Awaited<ReturnType<typeof startFakeR2>>;
