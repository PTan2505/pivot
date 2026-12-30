#!/usr/bin/env node
// The three charts a console needs (craft/charts.md): line, columns or bars, and pie. Plain HTML and SVG that stretch
// with their box; a value shows under the pointer without any script, so they also work in PIVOT's static view.
//
//   node chart.mjs <charts.json>   [{ "kind": "line", … }, …] -> their markup, one after another
//   node chart.mjs --css           the stylesheet (house-style.mjs already holds it)
//   node chart.mjs --browser       the same functions as a classic script: charts.line({ … }) returns markup
//
//   line:    { title, labels, series: [{ name, values }], format, mark, every, height }   two series at most
//   columns: { title, labels, series, format, mark, height }                              two series at most
//   bars:    { title, labels, series: [{ name, values }], format, mark }                  lying down, for names
//   pie:     { title, slices: [{ name, value }], format, middle, mark }                   five slices at most
//   A line takes straight: true for corners instead of curves. How they look is the stylesheet's: data-charts="soft",
//   "crisp" or "bold" on any box around them, then the design's own values (craft/charts.md).
//   format is the number's clothes, "₫#M"; mark is the index of the one point, bar or slice that matters.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

function makeCharts() {
  const esc = (s) =>
    String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const r = (n) => Math.round(n * 100) / 100;
  const say = (n, format = "#") =>
    n === null || n === undefined
      ? "no data"
      : format.replace("#", n.toLocaleString("en-US", { maximumFractionDigits: 1 }));
  /** Three or four round steps from nought to just above the highest value. */
  function steps(max) {
    if (!(max > 0)) return [0, 1];
    const rough = max / 3;
    const p = 10 ** Math.floor(Math.log10(rough));
    const by = [1, 2, 2.5, 5, 10].map((k) => k * p).find((k) => k >= rough);
    const size = Number.isInteger(max) && by < 1 ? 1 : by;
    return Array.from({ length: Math.ceil(r(max / size)) + 1 }, (_, i) => r(i * size));
  }
  function read(o, most) {
    if (!o.title) throw new Error("A chart needs a title: the question it answers.");
    if (!o.series?.length || o.series.length > most) throw new Error(`"${o.title}": one to ${most} series.`);
    for (const s of o.series)
      if (s.values.length > o.labels.length) throw new Error(`"${o.title}": more values than labels.`);
    const all = o.series.flatMap((s) => s.values).filter((v) => v !== null);
    if (!all.length || all.some((v) => !(v >= 0))) throw new Error(`"${o.title}": values are numbers from 0 up.`);
    const ticks = steps(Math.max(...all));
    return { ticks, top: ticks.at(-1) };
  }
  const key = (o) =>
    o.series.length > 1
      ? `<div class="ch-key">${o.series.map((s, i) => `<span><i class="s${i}"></i>${esc(s.name)}</span>`).join("")}</div>`
      : "";
  /** What the chart says, for people who can't see it. */
  const table = (o) =>
    `<table class="ch-table"><caption>${esc(o.title)}</caption><tr><td></td>${o.series.map((s) => `<th>${esc(s.name)}</th>`).join("")}</tr>${o.labels.map((l, i) => `<tr><th>${esc(l)}</th>${o.series.map((s) => `<td>${say(s.values[i], o.format)}</td>`).join("")}</tr>`).join("")}</table>`;
  const tip = (o, i) =>
    `<span class="ch-tip"><small>${esc(o.labels[i])}</small>${o.series.map((s, k) => (s.values[i] === undefined ? "" : `<span>${o.series.length > 1 ? `<i class="s${k}"></i>${esc(s.name)} ` : ""}<b>${esc(say(s.values[i], o.format))}</b></span>`)).join("")}</span>`;
  const onAxis = (t, o) => (t ? say(t, o.format) : "0");
  const grid = (o, ticks, top) =>
    ticks
      .map((t) => `<span class="ch-line" style="bottom:${r((t / top) * 100)}%"><em>${esc(onAxis(t, o))}</em></span>`)
      .join("");
  /** Room for the longest number on the axis. */
  const gutter = (o, ticks) => `${Math.max(...ticks.map((t) => onAxis(t, o).length)) + 2}ch`;
  const frame = (kind, o, inside, foot, gut) =>
    `<figure class="ch ch-${kind}" aria-label="${esc(o.title)}" style="--ch-gut:${gut}">${key(o)}<div class="ch-plot" aria-hidden="true" style="--ch-h:${o.height ?? 220}px">${inside}</div>${foot}${table(o)}</figure>`;

  /** A smooth line that never swings past its own points. */
  function curve(p) {
    if (p.length < 3) return p.map(([x, y], i) => `${i ? "L" : "M"}${r(x)} ${r(y)}`).join("");
    const d = p.slice(1).map(([x, y], i) => (y - p[i][1]) / (x - p[i][0]));
    const m = p.map((_, i) =>
      i === 0 ? d[0] : i === d.length ? d.at(-1) : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]),
    );
    return p
      .map(([x, y], i) => {
        if (!i) return `M${r(x)} ${r(y)}`;
        const [a, b] = p[i - 1];
        const h = (x - a) / 3;
        return `C${r(a + h)} ${r(b + m[i - 1] * h)} ${r(x - h)} ${r(y - m[i] * h)} ${r(x)} ${r(y)}`;
      })
      .join("");
  }

  function line(o) {
    const { ticks, top } = read(o, 2);
    const n = o.labels.length;
    if (n < 2) throw new Error(`"${o.title}": a line needs two points; show the number.`);
    const x = (i) => (i / (n - 1)) * 100;
    const y = (v) => 100 - (v / top) * 100;
    const drawn = o.series.map((s) => s.values.map((v, i) => [x(i), y(v), v]).filter((p) => p[2] !== null));
    const shape = drawn.map((p) =>
      o.straight ? p.map(([a, b], i) => `${i ? "L" : "M"}${r(a)} ${r(b)}`).join("") : curve(p),
    );
    const paths = shape
      .map((d, i) => `<path class="ch-path s${i}" d="${d}"/>`)
      .reverse()
      .join("");
    const area = `<path class="ch-area" d="${shape[0]}L${r(drawn[0].at(-1)[0])} 100L${r(drawn[0][0][0])} 100Z"/>`;
    const end = drawn[0][o.mark ?? drawn[0].length - 1];
    const w = 100 / (n - 1);
    const spots = o.labels
      .map((_, i) => {
        const dots = o.series
          .map((s, k) =>
            s.values[i] === undefined || s.values[i] === null
              ? ""
              : `<i class="s${k}" style="top:${r(y(s.values[i]))}%"></i>`,
          )
          .join("");
        const side = x(i) > 50 ? " is-left" : "";
        // the first and last reach only inwards, or they would widen the page
        const [from, to] = [Math.max(0, x(i) - w / 2), Math.min(100, x(i) + w / 2)];
        return `<span class="ch-spot${side}" style="left:${r(from)}%;width:${r(to - from)}%;--at:${r(((x(i) - from) / (to - from)) * 100)}%">${dots}${tip(o, i)}</span>`;
      })
      .join("");
    const every = o.every ?? Math.max(1, Math.ceil(n / 7));
    const foot = `<div class="ch-x is-line" aria-hidden="true">${o.labels
      .map((l, i) =>
        i % every
          ? ""
          : `<span class="${[i === 0 && "is-first", i === n - 1 && "is-last", (i / every) % 2 && "is-between"].filter(Boolean).join(" ")}" style="left:${r(x(i))}%">${esc(l)}</span>`,
      )
      .join("")}</div>`;
    return frame(
      "of-line",
      o,
      `${grid(o, ticks, top)}<svg class="ch-fill" viewBox="0 0 100 100" preserveAspectRatio="none">${area}</svg><svg viewBox="0 0 100 100" preserveAspectRatio="none">${paths}</svg><i class="ch-dot" style="left:${r(end[0])}%;top:${r(end[1])}%"></i>${spots}`,
      foot,
      gutter(o, ticks),
    );
  }

  function columns(o) {
    const { ticks, top } = read(o, 2);
    if (o.labels.length > 16)
      throw new Error(`"${o.title}": over 16 columns can't be read; use a line, or longer periods.`);
    const numbers = o.series.length === 1 && o.labels.length <= 12;
    const cols = o.labels
      .map((l, i) => {
        const bars = o.series
          .map((s, k) => {
            const v = s.values[i] ?? 0;
            return `<i class="ch-bar s${k}${o.mark === undefined || o.mark === i ? " is-on" : ""}" style="height:${r((v / top) * 100)}%">${numbers ? `<b>${esc(say(v, o.format))}</b>` : ""}</i>`;
          })
          .join("");
        const side = i < o.labels.length / 4 ? " is-start" : i >= (o.labels.length * 3) / 4 ? " is-end" : "";
        return `<span class="ch-col${side}"><span class="ch-bars">${bars}</span>${tip(o, i)}</span>`;
      })
      .join("");
    const foot = `<div class="ch-x is-cols" aria-hidden="true">${o.labels.map((l, i) => `<span${o.mark === i ? ' class="is-on"' : ""}>${esc(l)}</span>`).join("")}</div>`;
    // numbers on the bars say it already: no axis beside them
    return frame(
      `of-cols${numbers ? " is-told" : ""}`,
      o,
      `${numbers ? '<span class="ch-line" style="bottom:0"></span>' : grid(o, ticks, top)}${cols}`,
      foot,
      numbers ? "0px" : gutter(o, ticks),
    );
  }

  function bars(o) {
    const { top } = read(o, 1);
    const max = Math.max(...o.series[0].values);
    if (o.labels.length > 10) throw new Error(`"${o.title}": over 10 bars is a table.`);
    const rows = o.labels
      .map((l, i) => {
        const v = o.series[0].values[i] ?? 0;
        return `<div class="ch-row${o.mark === undefined || o.mark === i ? " is-on" : ""}"><span>${esc(l)}</span><div><i style="width:${r((v / (max || top)) * 100)}%"></i></div><b>${esc(say(v, o.format))}</b></div>`;
      })
      .join("");
    return `<figure class="ch ch-of-bars" aria-label="${esc(o.title)}">${rows}</figure>`;
  }

  function pie(o) {
    if (!o.title) throw new Error("A chart needs a title: the question it answers.");
    const list = o.slices ?? [];
    if (list.length < 2 || list.length > 5)
      throw new Error(`"${o.title}": two to five slices; put the small ones together as "Other".`);
    const total = list.reduce((n, s) => n + s.value, 0);
    if (!(total > 0) || list.some((s) => !(s.value >= 0)))
      throw new Error(`"${o.title}": slices are numbers from 0 up.`);
    // whole percents that add up to 100
    const exact = list.map((s) => (s.value / total) * 100);
    const pc = exact.map(Math.floor);
    exact
      .map((e, i) => [e - pc[i], i])
      .sort((a, b) => b[0] - a[0])
      .slice(0, 100 - pc.reduce((a, b) => a + b, 0))
      .forEach(([, i]) => pc[i]++);
    let at = 0;
    const tone = (i) => (i === o.mark ? "is-on" : `t${list.slice(0, i).filter((_, k) => k !== o.mark).length}`);
    const arcs = list
      .map((s, i) => {
        const from = (at / total) * 100;
        at += s.value;
        if (!s.value) return "";
        const long = Math.max(0.3, (s.value / total) * 100 - 0.8);
        return `<circle class="${tone(i)}" cx="50" cy="50" r="40" pathLength="100" stroke-dasharray="${r(long)} ${r(100 - long)}" stroke-dashoffset="${r(-from - 0.4)}"><title>${esc(s.name)}: ${esc(say(s.value, o.format))}</title></circle>`;
      })
      .join("");
    const rows = list
      .map(
        (s, i) =>
          `<li><i class="${tone(i)}"></i><span>${esc(s.name)}</span><b>${esc(say(s.value, o.format))}</b><small>${pc[i]}%</small></li>`,
      )
      .join("");
    const [big, small] = o.middle ?? [say(total, o.format), "in all"];
    return `<figure class="ch ch-of-pie" aria-label="${esc(o.title)}"><div class="ch-round" aria-hidden="true"><svg viewBox="0 0 100 100">${arcs}</svg><p><b>${esc(big)}</b><small>${esc(small)}</small></p></div><ul>${rows}</ul></figure>`;
  }
  return { line, columns, bars, pie };
}

export const charts = makeCharts();
export const { line, columns, bars, pie } = charts;
const CSS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../craft/charts.css");
export const chartCss = () => fs.readFileSync(CSS, "utf8");
export const browserScript = () => `const charts = (${makeCharts.toString()})();`;

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  const arg = process.argv[2];
  try {
    if (arg === "--css") process.stdout.write(chartCss());
    else if (arg === "--browser") console.log(browserScript());
    else if (arg) {
      for (const o of [JSON.parse(fs.readFileSync(arg, "utf8"))].flat()) {
        if (!Object.hasOwn(charts, o.kind)) throw new Error(`Kinds: ${Object.keys(charts).join(", ")}`);
        console.log(charts[o.kind](o));
      }
    } else throw new Error("Usage: chart.mjs <charts.json> | --css | --browser");
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
