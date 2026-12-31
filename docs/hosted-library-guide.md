# Putting the library online

For the owner of a PIVOT library: from nothing to a real address that is **closed to everyone but you**. Opening it is a separate, later step. Only you create the accounts and type the secrets; an agent never needs them.

Checked against each service's documentation on 2026-12-31. Menus move: when one isn't where this says, search the service for the word in bold.

## Before you start

| You need                                               | For                                               | Cost                                                                                                                |
| ------------------------------------------------------ | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| A domain                                               | the site's address                                | yearly, by the name you pick                                                                                        |
| A Cloudflare account                                   | the site, its database and files                  | the free plan is enough to start ([limits](#what-the-free-plan-allows)); turning on R2 goes through a checkout page |
| A GitHub account and a Google account                  | the two sign-in apps                              | free                                                                                                                |
| Your answers in the [review](hosted-library-review.md) | the licence, your public name and contact address |                                                                                                                     |

Everything you fill in goes into one file, `~/.pivot-library/site.env`, outside the repository. Make it now, from a PIVOT checkout:

```bash
pnpm library:deploy
```

The first run only writes that file, with `UPLOAD_KEY` and `OWNER_SETUP_CODE` already made for you. Don't paste either into a chat.

## 1. The domain

1. In the Cloudflare dashboard, add your domain (**Add a domain**), or buy one there. If you bought it elsewhere, change its nameservers to the two Cloudflare gives you. Wait until it says **Active**.
2. Choose two names that nothing uses yet: one for the site, one for the running previews. For example `example.com` and `designs.example.com`. A name that already has a CNAME record can't be used.
3. In `site.env`:
   - `SITE_URL=https://example.com`
   - `PREVIEW_URL=https://designs.example.com`

You don't make DNS records; the first deployment does.

**Choose the site's name to last.** Your passkey belongs to it: under another name you add a new one.

## 2. Cloudflare

In the dashboard, open **Storage & databases › R2** and turn R2 on. Then, in the PIVOT checkout, sign in once (a browser page opens and asks you to allow it):

```bash
pnpm --filter library exec wrangler login
```

Make the four stores, one command each:

```bash
pnpm --filter library exec wrangler d1 create pivot-library
```

```bash
pnpm --filter library exec wrangler r2 bucket create pivot-library-files
```

```bash
pnpm --filter library exec wrangler r2 bucket create pivot-library-media
```

```bash
pnpm --filter library exec wrangler kv namespace create OAUTH_KV
```

- The first prints a `database_id`: put it in `D1_DATABASE_ID`. The last prints an `id`: put it in `KV_NAMESPACE_ID`.
- If a command offers to add something to a configuration file, answer no.
- **Leave both buckets private.** Don't turn on public access, also not for `media`: the site hands the pictures out itself.
- Don't use the bucket PIVOT keeps your own library in, and don't make a key that opens both.

## 3. Sign in with GitHub

GitHub › your picture › **Settings › Developer settings › OAuth apps › New OAuth app**.

| Field                      | Value                                          |
| -------------------------- | ---------------------------------------------- |
| Application name           | the name people see when they sign in          |
| Homepage URL               | your `SITE_URL`                                |
| Authorization callback URL | `SITE_URL` followed by `/auth/github/callback` |
| Enable Device Flow         | off                                            |

Put the **Client ID** in `GITHUB_CLIENT_ID`. Press **Generate a new client secret** and put it in `GITHUB_CLIENT_SECRET`; GitHub shows it once.

## 4. Sign in with Google

[Google Cloud console](https://console.cloud.google.com/) › make a project › **Google Auth Platform**.

1. **Branding:** the app's name, your support email, and your domain under **Authorized domains**. Links: `SITE_URL`, `SITE_URL/privacy` and `SITE_URL/terms`. Both pages answer while the library is closed.
2. **Audience:** **External**. Leave it in **Testing** while the library is closed; set it to **In production** when you open it. The site asks only for the name and email (`openid`, `email`, `profile`).
3. **Clients › Create client › Web application.** Under **Authorized redirect URIs** add `SITE_URL` followed by `/auth/google/callback`.

Put the two values in `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.

## 5. You

- `OWNER`: the account you will sign in with, as `github:` and its number. The number is `id` on `https://api.github.com/users/<your GitHub name>`. Nobody else can become the owner, and with a wrong number you can't either: put it right and deploy again.
- `OPERATOR` and `CONTACT`: who runs the library, and an email or `https://` address to write to. **Both are public.**
- `OPEN`: leave it empty.

## 6. Deploy, closed

See whether anything is missing. This sends nothing:

```bash
pnpm library:deploy --check
```

Then put it online. It lists what it will do and waits until you type the site's name:

```bash
pnpm library:deploy
```

The certificate for a new name can take a few minutes. Then:

1. Open the site in a private window. It says **Not open yet**, on every address.
2. Sign in with the account in `OWNER`. You see the empty library, and "Closed: only you see the library" at the bottom.
3. Open **Drafts › Add a passkey**, and give it `OWNER_SETUP_CODE`.
4. Sign in with some other account. It is refused, and nothing of it is kept.

## 7. Your designs

1. In PIVOT's `.env`: `LIBRARY_URL` is your `SITE_URL`, and `LIBRARY_UPLOAD_KEY` is `UPLOAD_KEY` from `site.env`. Restart PIVOT.
2. **Settings › Public library:** your licence, and the names that must not be in a design.
3. In My designs, for each: **⋯ › Prepare for the library**, read its report and its prompt, then **Send draft**. **Console core goes first**: the others wait for it.
4. On the site: **Drafts**, look at it running, then **Publish** with your passkey. While the library is closed, only you see what you publish.

## 8. Check it on the real address

- [ ] Sign in and out with GitHub, and with Google. Copy each way: prompt, command, zip.
- [ ] In Claude Code: `claude mcp add --transport http pivot-library <SITE_URL>/mcp`, then `/mcp` to sign in. Ask for a design, take it, then disconnect it on the Account page and ask again: it is refused.
- [ ] Open the site and a design in Safari and in Firefox, and on a phone away from Wi-Fi.
- [ ] Copy a project on another computer that has only Node: `npm ci`, then `npm run dev`.
- [ ] The next morning: `backup/<date>.sql` is in the bucket `pivot-library-files`.
- [ ] In the dashboard, the Worker's **Metrics**: no errors, and CPU time per request under 10 ms (the free plan's limit) also for sign-ins and passkeys. If it goes over, take the paid plan.

## Open it

Only when the licence, terms and privacy texts are final: set `OPEN=1` in `site.env`, run `pnpm library:deploy` again, and set Google's **Audience** to **In production**. To close it again, empty `OPEN` and deploy: everyone but you is out at once, links they were given included.

## Later

**A change on the site:** `pnpm library:deploy` again, from an up-to-date `main`.

**A backup.** Every night at 03:17 UTC the database is written to `backup/<date>.sql` in `pivot-library-files`, and kept for 14 days. A night that fails is on the site's **Log** page. To take one home:

```bash
pnpm --filter library exec wrangler r2 object get pivot-library-files/backup/2027-01-31.sql --remote --file ~/pivot-backups/library-2027-01-31.sql
```

**Putting it back.** This replaces what the database holds, and everyone signs in again:

```bash
pnpm --filter library exec wrangler d1 execute pivot-library --remote --file ~/pivot-backups/library-2027-01-31.sql --config .wrangler/site.json
```

For a mistake made in the last days, Cloudflare's own history is quicker and exact to the minute (7 days on the free plan, 30 on the paid one): `wrangler d1 time-travel restore pivot-library`. The files in the buckets aren't in either; PIVOT can send every design again.

**A leaked key.** Put another value in `site.env` and deploy; the old one stops. For `UPLOAD_KEY`, change PIVOT's `.env` too. For a client secret, make a new one at GitHub or Google first.

## What the free plan allows

A day: 100,000 requests, and 1,000 writes to the key-value store, which each connected app uses a few of. For each request: 10 ms of computing. In all: 10 GB of files and 500 MB of database. Downloads are free.
