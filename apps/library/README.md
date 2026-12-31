# PIVOT's public library

The website people copy the owner's designs from, and the address Claude Code finds and takes them through. What it must do: [hosted-library-requirements.md](../../docs/hosted-library-requirements.md). How it does it: [SPEC §26](../../docs/SPEC.md). **It runs on this computer only; nothing is online yet.**

One interface for everyone, the PIVOT app's own components; the account decides which functions are there. Visitors look and run the designs, people who signed in copy them, and the owner also publishes, withdraws, and sees the numbers, the users and the log.

## Run it here

```bash
pnpm library:start
```

It installs the library's packages when they are missing, builds the site and opens on `http://localhost:4600`, with the designs' previews on `http://127.0.0.1:4600` (another origin, on purpose). Cloudflare's runtime, database and buckets are emulated on this machine; nothing speaks to Cloudflare. Options: `node scripts/start.mjs --state <folder> --port <n> --built` (`--built` skips the build).

- **Sign in** offers three stand-in accounts instead of Google and GitHub: an owner and two users. They exist only here.
- **Its data and keys** are in `~/.pivot-library-local`, outside the repository, unless you name another folder. `keys.env` there holds `UPLOAD_KEY`, which PIVOT sends drafts with, and `OWNER_SETUP_CODE`, asked for once, when the owner adds the first passkey. Never commit it.

## Put it online

For the library's owner: `pnpm library:deploy`, with the settings in `~/.pivot-library/site.env`. [The guide](../../docs/hosted-library-guide.md) goes through it. `--check` says what is missing and sends nothing. The site stays closed to everyone but the owner until its settings say `OPEN=1`; here it is always open (`--var OPEN:0` on `wrangler dev` shows it closed).

## Publish a design

1. In PIVOT's `.env`, set `LIBRARY_URL=http://localhost:4600` and `LIBRARY_UPLOAD_KEY` to the `UPLOAD_KEY` above, and start PIVOT again.
2. Open one of your designs in PIVOT, **⋯ → Prepare for the library**, read the preview, the prompt and the report, then **Send draft**.
3. On the site, sign in as the owner, open **Drafts**, look at it once more and **Publish** with the passkey.

## Claude Code

```bash
claude mcp add --transport http pivot-library http://localhost:4600/mcp
```

Then `/mcp` in Claude Code, **pivot-library → Authenticate**: the site asks to connect it. Two tools: `find_design` and `take_design`. The account page lists the connection and ends it.

## Code

| Folder        | What is in it                                                                                                                                           |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `worker/`     | The server (Hono on Cloudflare Workers): sessions, sign-in, passkeys, designs, copies, drafts, the owner's functions, the Claude Code address and OAuth |
| `src/`        | The pages (React). `@/…` is `apps/web/src`: buttons, menus, tabs and styles are the app's own files, not copies                                         |
| `shared/`     | What both sides agree on, and the search                                                                                                                |
| `take/`       | `pivot-take`, the command people copy                                                                                                                   |
| `migrations/` | The database                                                                                                                                            |

`pnpm --filter library test` runs the server's tests in Cloudflare's own runtime, in memory.
