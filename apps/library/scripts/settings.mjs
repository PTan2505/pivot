// The real address's settings (site.env): what is wrong with them, and the configuration they make. No secret goes into it.
export const SECRETS = ["UPLOAD_KEY", "OWNER_SETUP_CODE", "GITHUB_CLIENT_SECRET", "GOOGLE_CLIENT_SECRET"];

export function readSettings(text) {
  const out = {};
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^(["'])(.*)\1$/, "$2");
  }
  return out;
}

const address = (raw) => {
  try {
    const u = new URL(raw);
    return u.protocol === "https:" && u.hostname.includes(".") && !u.port && raw === u.origin ? u : null;
  } catch {
    return null;
  }
};

/** Every problem at once, in words the owner can act on. A secret's value is never in them. */
export function problems(s) {
  const out = [];
  const site = address(s.SITE_URL);
  const preview = address(s.PREVIEW_URL);
  if (!site) out.push("SITE_URL has to look like https://example.com, with nothing after the name.");
  if (!preview) out.push("PREVIEW_URL has to look like https://designs.example.com, with nothing after the name.");
  if (site && preview && site.hostname === preview.hostname)
    out.push("PREVIEW_URL has to be another host than SITE_URL.");
  if (!/^(github|google):\d+$/.test(s.OWNER ?? "")) out.push("OWNER has to be github: or google: and a number.");
  if (!s.OPERATOR) out.push("OPERATOR is empty: who runs the library, for the Terms and Privacy pages.");
  if (!/^(https:\/\/\S+|[^\s@]+@[^\s@]+\.[^\s@]+)$/.test(s.CONTACT ?? ""))
    out.push("CONTACT has to be an email or an https:// address.");
  if (s.OPEN && s.OPEN !== "1") out.push("OPEN is either empty (closed) or 1 (open to everyone).");
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(s.D1_DATABASE_ID ?? ""))
    out.push("D1_DATABASE_ID isn't a database id.");
  if (!/^[0-9a-f]{32}$/i.test(s.KV_NAMESPACE_ID ?? "")) out.push("KV_NAMESPACE_ID isn't a namespace id.");
  for (const p of ["GITHUB", "GOOGLE"])
    for (const n of ["ID", "SECRET"]) if (!s[`${p}_CLIENT_${n}`]) out.push(`${p}_CLIENT_${n} is empty.`);
  if ((s.UPLOAD_KEY ?? "").length < 24) out.push("UPLOAD_KEY needs at least 24 characters.");
  if ((s.OWNER_SETUP_CODE ?? "").length < 12) out.push("OWNER_SETUP_CODE needs at least 12 characters.");
  return out;
}

/** wrangler's configuration for the real address, from the local one. `up` is the way from its folder to this app's. */
export function configFor(local, s, up = "..") {
  const { hostname } = new URL(s.SITE_URL);
  const previews = new URL(s.PREVIEW_URL).hostname;
  return {
    name: local.name,
    main: `${up}/${local.main}`,
    compatibility_date: local.compatibility_date,
    compatibility_flags: local.compatibility_flags,
    // these two addresses and no other: nothing answers on workers.dev
    routes: [hostname, previews].map((pattern) => ({ pattern, custom_domain: true })),
    workers_dev: false,
    preview_urls: false,
    assets: { ...local.assets, directory: `${up}/${local.assets.directory}` },
    d1_databases: local.d1_databases.map((d) => ({
      ...d,
      database_id: s.D1_DATABASE_ID,
      migrations_dir: `${up}/${d.migrations_dir}`,
    })),
    r2_buckets: local.r2_buckets,
    kv_namespaces: local.kv_namespaces.map((k) => ({ ...k, id: s.KV_NAMESPACE_ID })),
    triggers: local.triggers,
    // no LOCAL: the stand-in accounts don't exist there
    vars: {
      SITE_URL: s.SITE_URL,
      PREVIEW_URL: s.PREVIEW_URL,
      OWNER: s.OWNER,
      OPEN: s.OPEN ?? "",
      OPERATOR: s.OPERATOR,
      CONTACT: s.CONTACT,
      GITHUB_CLIENT_ID: s.GITHUB_CLIENT_ID,
      GOOGLE_CLIENT_ID: s.GOOGLE_CLIENT_ID,
      TAKE_COMMAND: `npx --yes ${s.SITE_URL}/take.tgz`,
    },
    // what the Worker says goes in the log; requests don't, because a personal link is part of its address
    observability: { enabled: true, logs: { enabled: true, invocation_logs: false } },
  };
}
