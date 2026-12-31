// Rows as SQL text, for the nightly copy (backup.ts).

/** D1 takes statements of at most 100,000 bytes; one character is at most 3 bytes, and a quote is written twice. */
const PIECE = 10_000;

const quoted = (s: string) => `'${s.replaceAll("'", "''")}'`;
function pieces(s: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < s.length;) {
    let end = Math.min(i + PIECE, s.length);
    // never between the two halves of one character
    if (end < s.length && (s.charCodeAt(end - 1) & 0xfc00) === 0xd800) end--;
    out.push(s.slice(i, end));
    i = end;
  }
  return out;
}

/** The rows as statements that put them back. A long text goes in a piece at a time. */
export function sqlOf(table: string, rows: Record<string, string | number | null>[]): string {
  let sql = "";
  for (const row of rows) {
    const long = Object.entries(row).filter(
      (e): e is [string, string] => typeof e[1] === "string" && e[1].length > PIECE,
    );
    const values = Object.values(row).map((v) =>
      v === null ? "NULL" : typeof v === "number" ? String(v) : v.length > PIECE ? "''" : quoted(v),
    );
    sql += `INSERT INTO ${table} (${Object.keys(row).join(", ")}) VALUES (${values.join(", ")});\n`;
    for (const [column, text] of long)
      for (const p of pieces(text))
        sql += `UPDATE ${table} SET ${column} = ${column} || ${quoted(p)} WHERE id = ${quoted(String(row.id))};\n`;
  }
  return sql;
}
