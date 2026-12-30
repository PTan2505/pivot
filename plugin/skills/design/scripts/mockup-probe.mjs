// Runs INSIDE a mockup's page (mockup-check.mjs serialises it), so everything it uses is defined in it. It reads the
// layout as drawn and returns findings: { rule, level, what, selector, box }. It never changes the page.
//
// What it skips: PIVOT's page bar (.pv-bar) and anything inside [data-mockup-note], which is not the design: captions
// about the mockup, and the "before" side of a redesign.

export function probe({ phone = false } = {}) {
  const out = [];
  const W = innerWidth;
  const r1 = (n) => Math.round(n * 10) / 10;
  const SKIP = ".pv-bar, [data-mockup-note], [data-mockup-note] *, .pv-bar *, svg *, script, style, noscript, template";

  const selector = (el) => {
    const parts = [];
    for (let e = el; e && e !== document.body && parts.length < 4; e = e.parentElement) {
      if (e.id) {
        parts.unshift(`#${e.id}`);
        break;
      }
      const cls = [...e.classList].slice(0, 2).join(".");
      parts.unshift(e.tagName.toLowerCase() + (cls ? `.${cls}` : ""));
    }
    return parts.join(" > ");
  };
  const label = (el) =>
    (el.getAttribute("aria-label") || el.innerText || el.value || el.getAttribute("placeholder") || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 40);
  const box = (r) => ({ x: r1(r.left), y: r1(r.top + scrollY), w: r1(r.width), h: r1(r.height) });
  const add = (rule, level, el, what) => {
    const name = label(el);
    out.push({
      rule,
      level,
      what: name ? `"${name}": ${what}` : what,
      selector: selector(el),
      box: box(el.getBoundingClientRect()),
    });
  };

  // ---- what is on the screen ------------------------------------------------------------------------------------
  const css = new Map();
  const cs = (el) => css.get(el) ?? (css.set(el, getComputedStyle(el)), css.get(el));
  const seen = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    if (r.width <= 2 && r.height <= 2) return false; // kept for screen readers only
    if (r.right <= 0 || r.bottom + scrollY <= 0) return false; // a skip link waiting for focus
    if (r.bottom <= 0 && cs(el).position === "fixed") return false; // the same, above a scrolled page
    if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
    const c = cs(el);
    return !(c.clip !== "auto" && c.position === "absolute") && c.clipPath !== "inset(50%)";
  };
  const all = [...document.body.querySelectorAll("*")].filter((el) => !el.matches(SKIP) && seen(el));
  const visible = new Set(all);
  // notes are for captions and a "before" picture, not for the design
  const notes = [...document.querySelectorAll("[data-mockup-note] *")].filter(
    (el) => !el.closest("svg") && seen(el),
  ).length;
  if (notes > all.length)
    add(
      "mostly-notes",
      "error",
      document.body,
      `${notes} elements are marked as notes and only ${all.length} are checked: unmark the design itself`,
    );
  const kids = (el) => [...el.children].filter((k) => visible.has(k));
  const px = (v) => parseFloat(v) || 0;
  // any CSS colour (oklch, color(), names) as the browser paints it
  const canvas = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", {
    willReadFrequently: true,
  });
  const colours = new Map();
  const rgba = (v) => {
    if (!v) return null;
    if (!colours.has(v)) {
      canvas.clearRect(0, 0, 1, 1);
      canvas.fillStyle = "#000";
      canvas.fillStyle = v;
      canvas.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = canvas.getImageData(0, 0, 1, 1).data;
      colours.set(v, { r, g, b, a: a / 255 });
    }
    return colours.get(v);
  };
  const edge = (el, side) => {
    const c = cs(el);
    const col = rgba(c[`border${side}Color`]);
    return c[`border${side}Style`] !== "none" && px(c[`border${side}Width`]) > 0 && (!col || col.a > 0.03);
  };
  const bordered = (el) => ["Top", "Right", "Bottom", "Left"].every((s) => edge(el, s));
  const under = (el) => {
    for (let e = el.parentElement; e; e = e.parentElement) {
      const c = rgba(cs(e).backgroundColor);
      if (cs(e).backgroundImage !== "none") return null;
      if (c?.a > 0.5) return c;
    }
    return { r: 255, g: 255, b: 255, a: 1 };
  };
  /** Its fill can be told from what is behind it. */
  const filled = (el) => {
    // an image that fills the element; a thin gradient (a drawn underline) is not a box
    if (cs(el).backgroundImage !== "none") return /auto|cover|contain|100%/.test(cs(el).backgroundSize);
    const c = rgba(cs(el).backgroundColor);
    if (!c || c.a < 0.02) return false;
    const u = under(el);
    return !u || (Math.abs(c.r - u.r) + Math.abs(c.g - u.g) + Math.abs(c.b - u.b)) * c.a > 5;
  };
  const boxed = (el) => bordered(el) || filled(el) || cs(el).boxShadow !== "none";
  const ownText = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.data.trim());
  /** The part of a rectangle its scrolling or cropping ancestors let through. */
  const shown = (el, r) => {
    let { left, top, right, bottom } = r;
    for (let p = el; p && p !== document.body; p = p.parentElement) {
      const c = cs(p);
      if (c.overflowX === "visible" && c.overflowY === "visible") continue;
      const q = p.getBoundingClientRect();
      left = Math.max(left, q.left);
      right = Math.min(right, q.right);
      top = Math.max(top, q.top);
      bottom = Math.min(bottom, q.bottom);
    }
    return { left, top, right, bottom, width: right - left, height: bottom - top };
  };
  /** The rectangles of an element's own text lines, as far as they can be seen. */
  const textRects = (el) => {
    const rects = [];
    for (const n of el.childNodes) {
      if (n.nodeType !== 3 || !n.data.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      rects.push(...[...range.getClientRects()].map((r) => shown(el, r)).filter((r) => r.width > 1 && r.height > 1));
    }
    return rects;
  };
  /** What the eye takes as the element's edges: its box when it has one, else what it holds. */
  const ink = (el) => {
    const r = el.getBoundingClientRect();
    if (boxed(el) || el.matches("img, svg, video, canvas, input, select, textarea")) return r;
    const parts = [...textRects(el), ...kids(el).map(ink)].filter((q) => q.width && q.height);
    if (!parts.length) return r;
    const left = Math.min(...parts.map((q) => q.left));
    const top = Math.min(...parts.map((q) => q.top));
    const right = Math.max(...parts.map((q) => q.right));
    const bottom = Math.max(...parts.map((q) => q.bottom));
    return { left, top, right, bottom, width: right - left, height: bottom - top };
  };
  const inFlow = (el) => !["absolute", "fixed"].includes(cs(el).position) && cs(el).float === "none";
  const sig = (el) => `${el.tagName}.${[...el.classList].filter((c) => !/^(on|active|sel|is-|cur)/.test(c)).join(".")}`;
  const CONTROL =
    "button, select, input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=range]), [role=button], [role=combobox], a.btn, .btn, .button";
  const controls = all.filter((el) => el.matches(CONTROL));
  const isField = (el) => el.matches("input, select, textarea, [role=combobox]");
  const iconOnly = (el) => {
    const text = el.innerText?.trim() ?? "";
    return !isField(el) && (!text || (text.length <= 1 && el.getBoundingClientRect().width <= 44));
  };

  // ---- fit --------------------------------------------------------------------------------------------------------
  const doc = document.documentElement;
  if (doc.scrollWidth > W + 1) {
    const wide = all
      .filter(
        (el) =>
          el.getBoundingClientRect().right > W + 1 && !kids(el).some((k) => k.getBoundingClientRect().right > W + 1),
      )
      .sort((a, b) => b.getBoundingClientRect().right - a.getBoundingClientRect().right)[0];
    add("sideways-scroll", "error", wide ?? document.body, `the page is ${doc.scrollWidth}px wide on a ${W}px screen`);
  }
  for (const el of all) {
    const c = cs(el);
    if (
      ownText(el) &&
      ["hidden", "clip"].includes(c.overflowX) &&
      c.textOverflow !== "ellipsis" &&
      el.scrollWidth > el.clientWidth + 2
    )
      add("clipped-text", "error", el, `its text is cut off (${el.scrollWidth}px of text in ${el.clientWidth}px)`);
    // an ellipsis is fine while the words can still be told apart
    if (
      ownText(el) &&
      c.textOverflow === "ellipsis" &&
      c.overflowX !== "visible" &&
      el.scrollWidth > el.clientWidth + 2 &&
      el.clientWidth < 48 &&
      el.textContent.trim().length > 6
    )
      add(
        "cut-short",
        "error",
        el,
        `only ${el.clientWidth}px of its ${el.scrollWidth}px show: nobody can tell what it says`,
      );
    // what is typed in a short field (a date, a number) has to be readable whole
    if (el.matches("input") && el.value && el.value.length <= 20 && el.scrollWidth > el.clientWidth + 1)
      add(
        "clipped-text",
        "error",
        el,
        `"${el.value}" doesn't fit its field (${el.scrollWidth}px in ${el.clientWidth}px)`,
      );
  }
  for (const el of all) {
    if (!el.matches("button, [role=button], [role=tab], th, .btn, .badge, .pill, .tag, .chip")) continue;
    const tops = new Set(textRects(el).map((r) => Math.round(r.top / 4)));
    if (tops.size > 1) add("label-wraps", "warning", el, "its label breaks onto a second line");
  }
  // a page's name squeezed by the controls in its row: a tablet on its side gives it a few letters a line
  const linesOf = (el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const rects = [...range.getClientRects()].filter((r) => r.width > 1).sort((a, b) => a.top - b.top);
    // a badge or a smaller word beside it sits a little higher or lower on the same line
    let n = 0;
    let end = -Infinity;
    for (const r of rects) {
      if (r.top > end - 3) n++;
      if (r.top > end - 3 || r.bottom > end) end = r.bottom;
    }
    return n;
  };
  const inRow = (el, r) =>
    all.some((c) => {
      if (!c.matches("button, input, select, a, [role=button], [role=tablist], [role=group]") || el.contains(c))
        return false;
      const q = c.getBoundingClientRect();
      return q.left >= r.right - 1 && q.top < r.bottom && q.bottom > r.top;
    });
  for (const el of all) {
    if (!el.matches("h1, h2, [role=heading]")) continue;
    const text = el.textContent.replace(/\s+/g, " ").trim();
    if (!text || text.length > 28 || !text.includes(" ")) continue;
    const n = linesOf(el);
    if (n > 1 && inRow(el, el.getBoundingClientRect()))
      add(
        "title-squeezed",
        n > 2 ? "error" : "warning",
        el,
        `breaks onto ${n} lines beside the controls in its row: keep the title whole, and let the controls shrink or move under it`,
      );
  }
  // one short name of a row breaks and pushes what is under it down: the columns stop lining up
  for (const row of all) {
    const same = kids(row).filter((k) => k.classList[0] && k.classList[0] === kids(row)[0].classList[0]);
    if (same.length < 3 || same.length !== kids(row).length) continue;
    const top = same[0].getBoundingClientRect().top;
    if (same.some((k) => Math.abs(k.getBoundingClientRect().top - top) > 1)) continue;
    const wide = same.map((k) => k.getBoundingClientRect().width);
    if (Math.min(...wide) < 0.85 * Math.max(...wide)) continue; // blocks on a time line, as long as they last
    const name = (k) => [k, ...k.querySelectorAll("*")].find((e) => visible.has(e) && ownText(e));
    const names = same.map(name);
    if (names.some((e) => !e || e.textContent.trim().length > 18)) continue;
    const broken = names.filter((e) => linesOf(e) > 1);
    if (broken.length && broken.length < names.length)
      add(
        "name-breaks",
        "warning",
        broken[0],
        `${broken.length} of the ${names.length} names in this row break onto a second line, so what is under them no longer lines up`,
      );
  }
  // text drawn over other text, both in the normal flow
  const words = (el) =>
    [...el.childNodes]
      .map((n) => (n.nodeType === 3 ? n.data : ""))
      .join(" ")
      .trim();
  const lines = all.filter((el) => ownText(el) && inFlow(el)).flatMap((el) => textRects(el).map((r) => ({ el, r })));
  const over = new Set();
  lines.sort((a, b) => a.r.top - b.r.top);
  for (let i = 0; i < lines.length; i++)
    for (let j = i + 1; j < lines.length && lines[j].r.top < lines[i].r.bottom - 4; j++) {
      const [a, b] = [lines[i], lines[j]];
      if (a.el === b.el || a.el.contains(b.el) || b.el.contains(a.el) || over.has(b.el)) continue;
      const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
      const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (w <= -3 || h < Math.min(a.r.height, b.r.height) * (w < 4 ? 0.25 : 0.4)) continue;
      const positioned = (el) => {
        for (let e = el; e && e !== document.body; e = e.parentElement)
          if (e.matches("dialog, [popover]") || !["static", "relative"].includes(cs(e).position)) return true;
        return false;
      };
      if (positioned(a.el) || positioned(b.el)) continue;
      // words of two columns that run into each other; parts of one line of text may touch
      const word = (el) => /\p{L}{3}/u.test(words(el));
      const block = (el) => {
        while (el !== document.body && cs(el).display.startsWith("inline")) el = el.parentElement;
        return el;
      };
      if (w < 4) {
        if (!word(a.el) || !word(b.el)) continue;
        const [p, q] = [block(a.el), block(b.el)];
        if (p !== q && !p.contains(q) && !q.contains(p)) {
          over.add(b.el);
          add("text-touches", "error", b.el, `runs into "${label(a.el)}" beside it: no room between two columns`);
        }
        continue;
      }
      over.add(b.el);
      add("text-overlap", "error", b.el, `drawn over "${label(a.el)}"`);
    }

  // ---- names and edges --------------------------------------------------------------------------------------------
  const plain = (s) =>
    s
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();
  // a drop-down shows its value and is named by its label, as a <select> is
  const NAMED = ":is(button, a, [role=button])[aria-label]:not([role=combobox])";
  for (const el of all.filter((k) => k.matches(NAMED))) {
    const first = [el, ...el.querySelectorAll("*")].find((k) => visible.has(k) && /\p{L}{3}/u.test(words(k)));
    if (!first || first.closest("[aria-hidden=true]")) continue;
    const shown = plain(words(first));
    if (!plain(el.getAttribute("aria-label")).includes(shown))
      add(
        "name-differs",
        "error",
        el,
        `it shows "${shown}" but is named something else: start its name with what it shows`,
      );
  }
  // a button drawn much nearer to its card's edge than the card's own content
  const drawn = (el) => {
    const c = cs(el);
    const clear = (v) => v === "transparent" || /[,/] ?0\)$/.test(v);
    return (parseFloat(c.borderTopWidth) > 0 && !clear(c.borderTopColor)) || !clear(c.backgroundColor);
  };
  for (const card of all) {
    const c = cs(card);
    const r = card.getBoundingClientRect();
    if (r.height < 96 || r.width < 200 || parseFloat(c.borderTopLeftRadius) < 6 || !drawn(card)) continue;
    if (card.matches("nav, [role=menu], [role=listbox]")) continue;
    let behind = card.parentElement;
    while (behind && /[,/] ?0\)$/.test(cs(behind).backgroundColor)) behind = behind.parentElement;
    if (!parseFloat(c.borderTopWidth) && behind && cs(behind).backgroundColor === c.backgroundColor) continue; // unseen
    // in the middle of a thin bar along that edge, as a toolbar has it; or as wide as the card itself
    const settled = (k, side) => {
      const b = k.getBoundingClientRect();
      if (b.width > r.width * 0.9) return true;
      for (let a = k.parentElement; a && a !== card; a = a.parentElement) {
        const q = a.getBoundingClientRect();
        if (cs(a).position === "sticky") return true;
        if (Math.abs(q[side] - r[side]) < 2 && q.height <= 72 && Math.abs(b.top - q.top - (q.bottom - b.bottom)) < 3)
          return true;
      }
      return false;
    };
    const inside = [...card.querySelectorAll("button, a, [role=button]")].filter(
      (k) =>
        visible.has(k) &&
        drawn(k) &&
        !k.matches("[aria-expanded=true]") &&
        inFlow(k) &&
        k.getBoundingClientRect().height >= 28 &&
        !k.closest("nav, [role=menu], [role=listbox], [role=tablist], [role=group], [role=radiogroup]"),
    );
    for (const side of ["top", "bottom", "left", "right"]) {
      const gap = (k) => Math.abs(k.getBoundingClientRect()[side] - r[side]);
      const close = inside.filter((k) => gap(k) >= 1 && gap(k) < 6 && !settled(k, side));
      if (!close.length || close.length > 2) continue; // a list of them sets its own inset
      const texts = [...card.querySelectorAll("*")].filter(
        (k) => visible.has(k) && ownText(k) && !k.closest("button, a"),
      );
      const inset = Math.min(...texts.flatMap((k) => textRects(k).map((t) => Math.abs(t[side] - r[side]))));
      if (inset < gap(close[0]) + 6 || !Number.isFinite(inset)) continue;
      add(
        "crowds-edge",
        "warning",
        close[0],
        `only ${r1(gap(close[0]))}px from its card's ${side} edge, where the text keeps ${r1(inset)}px`,
      );
    }
  }

  // ---- alignment and spacing ----------------------------------------------------------------------------------------
  const near = (d) => d >= 1 && d <= 4;
  /** The bars of a chart among these: like things that stand on one line (or hang from it), three heights or more. */
  const barsIn = (els) => {
    const kinds = new Map();
    for (const el of els) kinds.set(sig(el), [...(kinds.get(sig(el)) ?? []), { el, r: el.getBoundingClientRect() }]);
    const bars = new Set();
    for (const like of kinds.values()) {
      const level = (side) => like.every(({ r }) => Math.abs(r[side] - like[0].r[side]) < 1);
      const heights = new Set(like.map(({ r }) => Math.round(r.height)));
      const side = heights.size >= 3 && ["bottom", "top"].find(level);
      if (!side) continue;
      // the one bar in another colour stands on the same line
      for (const el of els)
        if (el.tagName === like[0].el.tagName && Math.abs(el.getBoundingClientRect()[side] - like[0].r[side]) < 1)
          bars.add(el);
    }
    return bars;
  };
  for (const parent of all.concat(document.body)) {
    const c = cs(parent);
    const items = kids(parent).filter((k) => inFlow(k) && cs(k).transform === "none");
    if (items.length < 2 || parent.closest("table") !== null || c.display.startsWith("inline") === true) continue;
    const flex = c.display.endsWith("flex");
    const row = flex && c.flexDirection.startsWith("row") && c.flexWrap === "nowrap";
    const rects = items.map(ink);
    if (row && c.alignItems !== "baseline") {
      // boxes of a like height in one row sit on one centre line
      const boxes = items
        .map((el, i) => ({ el, r: rects[i] }))
        .filter(({ el }) => boxed(el) || el.matches("input, select, img"));
      const bars = barsIn(items);
      for (let i = 1; i < boxes.length; i++) {
        const [a, b] = [boxes[i - 1], boxes[i]];
        if (Math.abs(a.r.height - b.r.height) > 12 || (bars.has(a.el) && bars.has(b.el))) continue;
        const off = Math.abs(a.r.top + a.r.height / 2 - (b.r.top + b.r.height / 2));
        if (near(off))
          add(
            "off-line",
            "error",
            b.el,
            `sits ${r1(off)}px off the line of "${label(a.el) || selector(a.el)}" beside it`,
          );
      }
    }
    const stacked = !row && rects.every((r, i) => i === 0 || r.top >= rects[i - 1].bottom - 1);
    if (stacked && c.textAlign !== "center" && c.alignItems !== "center" && c.textAlign !== "right") {
      // only things of one kind: a label or a logo set a few pixels in from the list under it is a common, wanted inset
      const kinds = new Map();
      items.forEach((el, i) => kinds.set(sig(el), [...(kinds.get(sig(el)) ?? []), { el, r: rects[i] }]));
      for (const like of kinds.values()) {
        if (like.length < 3 || !like.every(({ el }) => boxed(el) === boxed(like[0].el))) continue;
        const common = {};
        for (const { r } of like) common[Math.round(r.left)] = (common[Math.round(r.left)] ?? 0) + 1;
        const [lead, n] = Object.entries(common).sort((a, b) => b[1] - a[1])[0];
        const mid = (r) => (r.left + r.right) / 2;
        if (n < 2 || like.every((o) => Math.abs(mid(o.r) - mid(like[0].r)) < 1)) continue;
        // boxes that start together, with a centred number or a narrow letter first: the content differs, not the edge
        const starts = like.map(({ el }) => el.getBoundingClientRect().left);
        if (!boxed(like[0].el) && Math.max(...starts) - Math.min(...starts) < 1) continue;
        for (const { el, r } of like) {
          const off = Math.abs(r.left - Number(lead));
          // text and icons start where their glyph does: up to 2px is the letter's own side bearing
          if (off >= (boxed(el) ? 1.5 : 2.5) && off <= 6 && cs(el).textAlign !== "center")
            add("off-edge", "error", el, `starts ${r1(off)}px off the left edge the others share`);
        }
      }
    }
    // three or more of the same thing, in a line: the same gap between each
    const same = items.length >= 3 && items.every((el) => sig(el) === sig(items[0]) && cs(el).display !== "inline");
    if (same) {
      const b = items.map((el) => el.getBoundingClientRect());
      const across = b.every((r, i) => i === 0 || r.left >= b[i - 1].right - 1);
      const down = b.every((r, i) => i === 0 || r.top >= b[i - 1].bottom - 1);
      if (across !== down) {
        const gaps = b.slice(1).map((r, i) => (across ? r.left - b[i].right : r.top - b[i].bottom));
        const spread = Math.max(...gaps) - Math.min(...gaps);
        if (spread > 1.5 && spread <= 24 && c.justifyContent !== "space-between")
          add(
            "uneven-gaps",
            "error",
            parent,
            `gaps between its ${items.length} equal items run from ${r1(Math.min(...gaps))} to ${r1(Math.max(...gaps))}px`,
          );
      }
    }
    // separate cards or rows need air between them
    const cards = items.filter(
      (el) => bordered(el) && el.getBoundingClientRect().height >= 40 && el.getBoundingClientRect().width >= 160,
    );
    if (cards.length >= 2 && cards.length === items.length) {
      const b = cards.map((el) => el.getBoundingClientRect());
      const gap = Math.min(
        ...b
          .slice(1)
          .map((r, i) => (r.top >= b[i].bottom - 1 ? r.top - b[i].bottom : r.left - b[i].right))
          .filter((g) => g > 0),
      );
      if (gap > 0 && gap < 12) add("tight-cards", "warning", parent, `its bordered cards are only ${r1(gap)}px apart`);
    }
  }
  // a narrower column of content that hugs one side of its area
  for (const el of all) {
    if (!inFlow(el) || el.closest("aside, nav, table, header, dialog, [role=dialog]")) continue;
    const p = el.parentElement;
    const r = el.getBoundingClientRect();
    const q = p?.getBoundingClientRect();
    if (
      !q ||
      q.width < 700 ||
      r.width < 480 ||
      kids(p)
        .filter(inFlow)
        .some((k) => {
          const o = k.getBoundingClientRect();
          return k !== el && o.width > r.width + 2 && o.height > 80;
        })
    )
      continue;
    if (cs(p).display.endsWith("flex") && cs(p).flexDirection.startsWith("row") && kids(p).length > 1) continue;
    if (cs(el).maxWidth === "none") continue;
    const left = r.left - q.left - px(cs(p).paddingLeft);
    const right = q.right - r.right - px(cs(p).paddingRight);
    if (right > -2 && left > -2 && Math.abs(left - right) > 48) {
      // the frame that holds the page's title or fills most of its height; anything smaller may be a column on purpose
      const frame = !!el.querySelector("h1") || r.height > innerHeight * 0.6;
      const what = `${r1(left)}px free on its left, ${r1(right)}px on its right`;
      if (frame) add("page-off-centre", "error", el, `the page's content hugs one side: ${what}`);
      else add("not-centred", "warning", el, what);
    }
  }
  // a sliding mark that stopped somewhere else than on the chosen item
  const CHOSEN = "[aria-pressed=true], [aria-selected=true], [aria-current]:not([aria-current=false])";
  for (const el of all) {
    if (cs(el).position === "static") continue;
    const on = [...el.querySelectorAll(CHOSEN)].filter((k) => visible.has(k));
    if (on.length !== 1) continue;
    const items = [...el.querySelectorAll("button, a, [role=tab]")].filter((k) => visible.has(k));
    if (items.length < 2 || !items.includes(on[0])) continue;
    const r = el.getBoundingClientRect();
    const o = on[0].getBoundingClientRect();
    const marks = [];
    for (const side of ["::before", "::after"]) {
      const c = getComputedStyle(el, side);
      if (["none", "normal"].includes(c.content) || c.position !== "absolute" || c.display === "none") continue;
      const fill = rgba(c.backgroundColor);
      if (px(c.opacity) < 0.1 || (!(fill?.a > 0.02) && c.backgroundImage === "none")) continue;
      const at = ["left", "top", "width", "height"].map((k) => parseFloat(c[k]));
      if (at.some(Number.isNaN)) continue;
      const m = new DOMMatrix(c.transform === "none" ? "" : c.transform);
      const left = r.left + el.clientLeft - el.scrollLeft + at[0] + m.e;
      const top = r.top + el.clientTop - el.scrollTop + at[1] + m.f;
      marks.push({ left, top, width: at[2] * m.a, height: at[3] * m.d });
    }
    for (const k of el.children)
      if (visible.has(k) && cs(k).position === "absolute" && !k.innerText?.trim() && !k.childElementCount && filled(k))
        marks.push(k.getBoundingClientRect());
    const row = items.every((k) => Math.abs(k.getBoundingClientRect().top - items[0].getBoundingClientRect().top) < 4);
    const [start, size] = row ? ["left", "width"] : ["top", "height"];
    for (const m of marks) {
      // as long as an item, roughly: a rule under the whole group or a small dot is something else
      if (m[size] < o[size] * 0.4 || m[size] > o[size] * 1.6 || m[size] > r[size] * 0.9) continue;
      const off = Math.abs(m[start] + m[size] / 2 - o[start] - o[size] / 2);
      if (off <= Math.max(6, o[size] * 0.15)) continue;
      add("marker-off", "error", on[0], `is the chosen one, but the mark behind it sits ${r1(off)}px away`);
      break;
    }
  }
  // the mockup's own page bar pushes a side menu as high as the screen off its foot
  const bar = document.querySelector(".pv-bar")?.getBoundingClientRect();
  if (bar?.height && scrollY === 0)
    for (const el of all) {
      const r = el.getBoundingClientRect();
      if (r.width > W * 0.35 || r.height < innerHeight * 0.75 || r.top < bar.bottom - 1) continue;
      if (r.bottom <= innerHeight + 2 || r.bottom - bar.height > innerHeight + 2) continue;
      if (!["sticky", "fixed"].includes(cs(el).position) && !el.matches("nav, aside")) continue;
      const last = Math.max(0, ...[...el.querySelectorAll("a, button")].map((k) => k.getBoundingClientRect().bottom));
      if (last <= innerHeight - 4) continue;
      add(
        "foot-cut",
        "error",
        el,
        `its foot is ${r1(r.bottom - innerHeight)}px below the screen: the mockup's page bar takes that room, so subtract it (100dvh - var(--pv-bar))`,
      );
      break;
    }
  // text or an icon against the edge of its box
  const deepText = (el) => [
    ...textRects(el),
    ...kids(el)
      .filter((k) => !boxed(k))
      .flatMap(deepText),
  ];
  for (const el of all) {
    if (
      !boxed(el) ||
      el.matches("img, video, canvas, table, tr, td, th, body, html, mark, code, input, textarea, i, b")
    )
      continue;
    if (cs(el).display === "inline") continue; // a highlight in running text
    const r = el.getBoundingClientRect();
    if (r.width < 24 || r.height < 16 || r.width >= W - 2) continue;
    for (const t of [el, ...kids(el)]) {
      if (t !== el && (boxed(t) || !inFlow(t))) continue;
      const rects = textRects(t);
      if (!rects.length) continue;
      const left = Math.min(...rects.map((q) => q.left)) - r.left;
      const right = r.right - Math.max(...rects.map((q) => q.right));
      if (left < 3 || (right < 3 && right > -40)) {
        add(
          "touches-edge",
          "error",
          el,
          `its text is ${r1(Math.max(0, Math.min(left, right)))}px from the edge of its box`,
        );
        break;
      }
    }
    // a block of a schedule or a tile, with its words almost on its left edge; centred words fill what there is
    if (
      r.width < 40 ||
      r.height < 32 ||
      r.height > 240 ||
      label(el).length < 3 ||
      out.at(-1)?.selector === selector(el)
    )
      continue;
    if (cs(el).textAlign === "center" || /center|space/.test(cs(el).justifyContent)) continue;
    const rects = deepText(el);
    const left = Math.min(...rects.map((q) => q.left)) - r.left;
    if (rects.length && left > -1 && left < 6)
      add("tight-text", "warning", el, `its words start ${r1(Math.max(0, left))}px from its left edge: 8 reads calmer`);
  }
  for (const el of all) {
    if (el.tagName !== "SELECT" || el.multiple || el.size > 1) continue;
    const c = cs(el);
    // Chromium draws its own arrow at the border, whatever the padding
    const custom = bordered(el) && (px(c.borderTopLeftRadius) >= 4 || filled(el));
    if (custom && c.appearance !== "none")
      add(
        "select-arrow",
        "error",
        el,
        "the browser's own arrow sits against the border: draw one with room on its right",
      );
  }

  // a short choice or button pulled across the page: a width that was lost, usually
  if (!phone)
    for (const el of all) {
      if (!el.matches("button, select, [role=button], [role=combobox]") || !boxed(el) || iconOnly(el)) continue;
      const r = el.getBoundingClientRect();
      const text = Math.max(0, ...textRects(el).map((q) => q.width));
      if (r.width > 520 && r.height < 60 && text < r.width * 0.3 && kids(el).length < 2)
        add(
          "stretched",
          "error",
          el,
          `${Math.round(r.width)}px wide for ${Math.round(text)}px of text: give it its own width`,
        );
    }

  // the closed box is drawn and the open list isn't: phones have a good picker of their own, desktops don't
  if (!phone)
    for (const el of all)
      if (el.tagName === "SELECT" && !el.multiple && el.size <= 1 && cs(el).appearance !== "base-select")
        add("system-list", "error", el, "opens the system's own list: draw the list too, with the shared menu's look");
      else if (el.matches("input[type=date], input[type=datetime-local], input[type=month], input[type=week]"))
        add(
          "system-list",
          "error",
          el,
          "opens the browser's own calendar: draw the calendar too, with the shared look",
        );

  // a day you can only step through: fine for tomorrow, no way to reach the 3rd of next month
  const STEP = /^(previous|prev|next|earlier|later)\b.*\b(day|week|month|date)|^(ngày|tuần|tháng) (trước|sau|kế)/i;
  const OPENS =
    /calendar|date picker|(choose|pick|select|change|go to|jump to)\b.*\b(day|date|week|month)|chọn (ngày|tuần|tháng)|lịch/i;
  const DATED = /\b\d{1,2}\b.*\b[a-zà-ỹ]{3,}|\b[a-zà-ỹ]{3,}\b.*\b\d{1,2}\b|\d{1,2}[/.-]\d{1,2}/i;
  const steppers = controls.filter((el) => STEP.test(label(el)));
  for (const el of steppers.length > 1 ? steppers.slice(0, 1) : []) {
    let group = el.parentElement;
    while (group.parentElement && group.parentElement !== document.body && !steppers.every((s) => group.contains(s)))
      group = group.parentElement;
    group = group.parentElement ?? group;
    const picker = controls.some(
      (c) =>
        group.contains(c) &&
        !steppers.includes(c) &&
        (OPENS.test(label(c)) || (c.hasAttribute("aria-haspopup") && DATED.test(label(c)))),
    );
    // the arrows of an open calendar: the days are right there
    const days = [...group.querySelectorAll("button, td, [role=gridcell]")].filter((d) => /^\d{1,2}$/.test(words(d)));
    if (!picker && days.length < 20)
      add(
        "no-date-picker",
        /month|tháng/i.test(label(el)) ? "warning" : "error",
        el,
        "the date only moves one step at a time: let it open a calendar to pick from",
      );
  }

  // ---- the shell --------------------------------------------------------------------------------------------------
  // a sidebar as tall as the screen takes its width from the work all day, so people can fold it
  if (!phone && W >= 1200)
    for (const el of all) {
      const r = el.getBoundingClientRect();
      if (!el.matches("aside, nav, [class*=sidebar], [class*=side-nav]")) continue;
      if (r.left > 8 || r.width < 160 || r.width > 340 || r.height < innerHeight * 0.75) continue;
      const items = all.filter((k) => el.contains(k) && k.matches("nav a, nav button, nav [role=link], nav label"));
      if (!items.length && !el.matches("nav")) continue;
      const folds = [...document.querySelectorAll("button, [role=button], label, summary")].some(
        (c) =>
          visible.has(c) &&
          (/\b(collapse|expand|fold|sidebar|side bar)\b|thu gọn|mở rộng|thanh bên/i.test(
            `${label(c)} ${c.title ?? ""}`,
          ) ||
            (el.id && c.getAttribute("aria-controls") === el.id)),
      );
      if (!folds)
        add("sidebar-fixed", "warning", el, `the ${Math.round(r.width)}px sidebar can't be folded to its icons`);
      break;
    }

  // ---- tables -----------------------------------------------------------------------------------------------------
  // the room left over goes to every column, not to one: a hole in the middle breaks the row the eye follows
  if (!phone)
    for (const table of all) {
      if (table.tagName !== "TABLE" || !visible.has(table)) continue;
      const heads = [...(table.tHead?.rows[0]?.cells ?? [])];
      const rows = [...table.querySelectorAll("tbody tr")]
        .filter((r) => r.cells.length === heads.length && visible.has(r))
        .slice(0, 40);
      if (heads.length < 4 || rows.length < 3) continue;
      const cols = heads.map((h, c) => {
        const inks = [h, ...rows.map((r) => r.cells[c])]
          .filter((cell) => cell.innerText.trim() || cell.querySelector("svg, img, input"))
          .map((cell) => {
            // the content, not the cell's own ground
            const parts = [...textRects(cell), ...kids(cell).map(ink)].filter((q) => q.width > 0);
            return parts.length
              ? { left: Math.min(...parts.map((q) => q.left)), right: Math.max(...parts.map((q) => q.right)) }
              : null;
          })
          .filter(Boolean);
        return inks.length
          ? { h, left: Math.min(...inks.map((q) => q.left)), right: Math.max(...inks.map((q) => q.right)) }
          : null;
      });
      const drawn = cols.filter(Boolean);
      const gaps = drawn.slice(1).map((c, i) => ({ after: drawn[i], px: c.left - drawn[i].right }));
      if (gaps.length < 3) continue;
      const sorted = gaps.map((g) => g.px).sort((x, y) => x - y);
      const widest = gaps.reduce((x, y) => (y.px > x.px ? y : x));
      const usual = Math.max(sorted[Math.floor((sorted.length - 1) / 2)], 12);
      if (widest.px > 140 && widest.px > usual * 4)
        add(
          "uneven-columns",
          "error",
          widest.after.h,
          `${Math.round(widest.px)}px of nothing after this column, about ${Math.round(usual)}px after the others: share the spare width between the columns`,
        );
    }

  // a title stands over its own column: figures on the right have theirs on the right too, to the pixel. An arrow
  // that is drawn beside it counts, one that only keeps its place while hidden doesn't
  if (!phone)
    for (const table of all) {
      if (table.tagName !== "TABLE" || !visible.has(table)) continue;
      const heads = [...(table.tHead?.rows[0]?.cells ?? [])];
      const rows = [...table.querySelectorAll("tbody tr")]
        .filter((r) => r.cells.length === heads.length && visible.has(r))
        .slice(0, 40);
      if (rows.length < 3) continue;
      const ends = (cell) => {
        const q = [cell, ...cell.querySelectorAll("*")].flatMap((n) => [...textRects(n)]).filter((t) => t.width > 0);
        return q.length ? { left: Math.min(...q.map((t) => t.left)), right: Math.max(...q.map((t) => t.right)) } : null;
      };
      const spread = (list) => Math.max(...list) - Math.min(...list);
      heads.forEach((h, c) => {
        const cells = rows.map((r) => ends(r.cells[c])).filter(Boolean);
        const own = ends(h);
        const figures = rows.filter((r) => /^[^\p{L}]*\d/u.test(r.cells[c].innerText.trim()));
        if (!own || cells.length < 3 || figures.length < cells.length * 0.6) return;
        if (spread(cells.map((q) => q.right)) > 2 || spread(cells.map((q) => q.left)) < 4) return;
        const drawn = [...h.querySelectorAll("svg")].filter((g) =>
          g.checkVisibility({ opacityProperty: true, visibilityProperty: true }),
        );
        const right = Math.max(own.right, ...drawn.map((g) => g.getBoundingClientRect().right));
        const off = cells[0].right - right;
        if (Math.abs(off) > 4)
          add(
            "title-off-column",
            "error",
            h,
            `its figures end ${Math.round(Math.abs(off))}px ${off > 0 ? "to the right of" : "before"} it: a title ends where its figures end`,
          );
      });
      const first = rows.map((r) => ends(r.cells[0])).filter(Boolean);
      let card = table.parentElement;
      while (card && card !== document.body && !px(cs(card).borderTopLeftRadius)) card = card.parentElement;
      if (card && card !== document.body && first.length >= 3 && innerWidth >= 1024) {
        const room = Math.min(...first.map((q) => q.left)) - card.getBoundingClientRect().left;
        if (room >= 0 && room < 16)
          add(
            "tight-table",
            "warning",
            table,
            `its first column starts ${Math.round(room)}px from the card's edge: 20 reads calmer`,
          );
      }
    }

  const pen = document.createElement("canvas").getContext("2d");
  for (const el of all) {
    if (el.tagName !== "SELECT" || el.multiple || !el.selectedOptions[0]) continue;
    const c = cs(el);
    pen.font = `${c.fontWeight} ${c.fontSize} ${c.fontFamily}`;
    const text = pen.measureText(el.selectedOptions[0].text.trim()).width;
    const spare = el.clientWidth - px(c.paddingLeft) - px(c.paddingRight) - text;
    if (spare > 56 && el.closest("td, th, header, [role=toolbar], .toolbar, .filters, .bar"))
      add("loose-select", "warning", el, `${r1(spare)}px of empty room after its text: size it to the choice it shows`);
  }

  // ---- consistency --------------------------------------------------------------------------------------------------
  const rowsOf = new Map();
  for (const el of controls) {
    // the closest ancestor that holds more than one control is their toolbar, form row or card
    let p = el.parentElement;
    while (p && p !== document.body && controls.filter((k) => p.contains(k)).length < 2) p = p.parentElement;
    if (p) rowsOf.set(p, [...(rowsOf.get(p) ?? []), el]);
  }
  for (const [, group] of rowsOf) {
    const mid = (el) => el.getBoundingClientRect().top + el.getBoundingClientRect().height / 2;
    const bars = barsIn(group);
    for (const el of group) {
      if (bars.has(el)) continue;
      const beside = group.filter((k) => k !== el && Math.abs(mid(k) - mid(el)) < 6 && boxed(k) && !iconOnly(k));
      if (!boxed(el) || iconOnly(el) || !beside.length) continue;
      const h = el.getBoundingClientRect().height;
      const rad = (e) => Math.min(px(cs(e).borderTopLeftRadius), e.getBoundingClientRect().height / 2);
      // a pill button beside squarer fields is a style; two fields, or two buttons, that differ are a slip
      const other = beside.find((k) => isField(k) === isField(el) && Math.abs(rad(k) - rad(el)) > 1.5);
      if (other && group.indexOf(el) > group.indexOf(other))
        add(
          "mixed-radius",
          "error",
          el,
          `${r1(rad(el))}px corners beside ${r1(rad(other))}px on "${label(other) || selector(other)}"`,
        );
      const tall = beside.find((k) => {
        const d = Math.abs(k.getBoundingClientRect().height - h);
        return d >= 1 && d <= 8;
      });
      if (tall && group.indexOf(el) > group.indexOf(tall))
        add(
          "mixed-height",
          "error",
          el,
          `${r1(h)}px tall beside ${r1(tall.getBoundingClientRect().height)}px on "${label(tall) || selector(tall)}"`,
        );
    }
  }
  // one navigation with icons, another without
  const navs = all.filter((el) => el.matches("nav, aside, [role=navigation]") && !el.querySelector("nav, aside"));
  const items = (nav) =>
    [...nav.querySelectorAll("a, button, [role=link], [role=menuitem], li")].filter((el) => {
      const r = el.getBoundingClientRect();
      const round = px(cs(el).borderTopLeftRadius) >= r.width / 2 - 1 && r.width <= 48; // an avatar
      return visible.has(el) && !el.querySelector("a, button, li") && r.height >= 24 && r.height <= 60 && !round;
    });
  const hasIcon = (el) => !!el.querySelector("svg, img, i");
  const share = navs
    .map((nav) => ({ nav, list: items(nav) }))
    .filter(({ nav, list }) => {
      const b = list.map((el) => el.getBoundingClientRect());
      const n = nav.getBoundingClientRect();
      return list.length >= 3 && n.height > n.width * 0.6 && b.every((r, i) => !i || r.top > b[i - 1].top);
    })
    .map(({ nav, list }) => ({ nav, list, icons: list.filter(hasIcon).length / list.length }));
  for (const { nav, list, icons } of share) {
    const bare = list.find((el) => !hasIcon(el));
    if (icons >= 0.5 && icons < 1)
      add(
        "nav-icons",
        "warning",
        bare,
        `has no icon while ${Math.round(icons * list.length)} of ${list.length} items beside it do`,
      );
    else if (icons < 0.5 && share.some((o) => o.nav !== nav && o.icons >= 0.8))
      add("nav-icons", "warning", nav, "most of its items have no icon while the navigation beside it has one on each");
  }

  // ---- borders ------------------------------------------------------------------------------------------------------
  for (const el of all) {
    if (bordered(el)) {
      let p = el.parentElement;
      while (p && p !== document.body && !bordered(p)) p = p.parentElement;
      const left = (e) => e.getBoundingClientRect().left;
      const icon = el.matches(`${CONTROL}, span, i`) && iconOnly(el) && el.getBoundingClientRect().width <= 48;
      if (icon && p && p !== document.body)
        add("boxed-icon", "warning", el, "an icon in its own border, inside a bordered box: one line too many");
      else if (icon && all.filter((k) => sig(k) === sig(el) && left(k) === left(el)).length >= 3)
        add("boxed-icon", "warning", el, "an icon in its own border, repeated down a list");
    }
    for (const side of ["Top", "Right", "Bottom", "Left"]) {
      if (
        !edge(el, side) ||
        el.matches(CONTROL) ||
        el.matches("[role=tab], a") ||
        px(cs(el)[`border${side}Width`]) >= 2
      )
        continue;
      const k = side.toLowerCase();
      const at = el.getBoundingClientRect()[k];
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        const q = p.getBoundingClientRect();
        const long =
          side === "Top" || side === "Bottom"
            ? el.getBoundingClientRect().width / q.width
            : el.getBoundingClientRect().height / q.height;
        if (
          edge(p, side) &&
          Math.abs(q[k] - at) <= 2.5 &&
          Math.abs(q[k] - at) > 0 &&
          long > 0.6 &&
          !el.matches("td, th, tr")
        ) {
          add("double-line", "error", el, `its ${k} border runs along its container's`);
          break;
        }
      }
    }
    // a vertical rule at the very end of a row divides nothing
    const p = el.parentElement;
    if (
      edge(el, "Right") &&
      !edge(el, "Left") &&
      p &&
      cs(p).display.endsWith("flex") &&
      kids(p).at(-1) === el &&
      !el.matches("aside, nav")
    )
      add("stray-line", "warning", el, "a line on its right with nothing after it");
  }

  // two filled pieces that touch are one shape: only its outer ends are round
  for (const parent of all) {
    const parts = kids(parent)
      .filter((k) => filled(k) && !k.textContent.trim() && k.getBoundingClientRect().height <= 48)
      .map((el) => {
        // where its colour really is: a clear border may be the gap to the next piece
        const [q, c] = [el.getBoundingClientRect(), cs(el)];
        const inner = c.backgroundClip !== "border-box";
        const left = q.left + (inner ? px(c.borderLeftWidth) : 0);
        const right = q.right - (inner ? px(c.borderRightWidth) : 0);
        return { el, r: { left, right, top: q.top, height: q.height } };
      })
      .sort((a, b) => a.r.left - b.r.left);
    for (let i = 1; i < parts.length; i++) {
      const [a, b] = [parts[i - 1], parts[i]];
      if (
        Math.abs(b.r.left - a.r.right) > 1 ||
        Math.abs(a.r.top - b.r.top) > 1 ||
        Math.abs(a.r.height - b.r.height) > 1
      )
        continue;
      if (px(cs(a.el).borderTopRightRadius) > 0.5 || px(cs(b.el).borderTopLeftRadius) > 0.5)
        add(
          "rounded-join",
          "error",
          b.el,
          "it touches the piece before it, and a round corner leaves a notch between them",
        );
    }
  }

  // ---- hierarchy ----------------------------------------------------------------------------------------------------
  const crumbs = all.filter((el) =>
    el.matches("[aria-label*=readcrumb], .breadcrumb, .breadcrumbs, .crumb, .crumbs, [class*=breadcrumb]"),
  );
  for (const h of all.filter((el) => el.matches("h1"))) {
    const t = h.innerText.trim().toLowerCase();
    const c = crumbs.find(
      (b) =>
        b.innerText
          .trim()
          .toLowerCase()
          .split(/[\n/›>]+/)
          .map((s) => s.trim())
          .filter(Boolean)
          .at(-1) === t,
    );
    if (c && Math.abs(c.getBoundingClientRect().bottom - h.getBoundingClientRect().top) < 160)
      add("title-twice", "warning", h, "the title repeats the breadcrumb right above it");
  }
  for (const h of all.filter((el) => el.matches("h2, h3, h4, h5"))) {
    const holder =
      h.nextElementSibling && kids(h.parentElement).length <= 3 && h.getBoundingClientRect().height < 40
        ? [h.nextElementSibling, h.parentElement.nextElementSibling]
        : [h.nextElementSibling];
    const next = holder.filter((el) => el && visible.has(el)).at(-1);
    const body =
      next &&
      [next, ...next.querySelectorAll("*")].find(
        (el) =>
          visible.has(el) &&
          ownText(el) &&
          el.innerText.trim().length > 8 &&
          !el.closest("h1, h2, h3, h4, h5, th, button"),
      );
    if (!body) continue;
    const [a, b] = [cs(h), cs(body)];
    if (a.color === b.color && Number(a.fontWeight) <= Number(b.fontWeight) && px(a.fontSize) <= px(b.fontSize))
      add(
        "weak-heading",
        "warning",
        h,
        `no larger or bolder than the text under it (${a.fontSize} ${a.fontWeight}, ${b.fontSize} ${b.fontWeight})`,
      );
  }

  // ---- reading ------------------------------------------------------------------------------------------------------
  const lum = ({ r, g, b }) => {
    const f = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const mix = (top, under) => ({
    r: top.r * top.a + under.r * (1 - top.a),
    g: top.g * top.a + under.g * (1 - top.a),
    b: top.b * top.a + under.b * (1 - top.a),
    a: 1,
  });
  /** A piece drawn under the children of `e` by its ::before or ::after (a marker that slides to the chosen tab), where it lies behind `el`. */
  const pieces = (e, el) => {
    if (cs(e).position === "static") return [];
    const [t, o] = [el.getBoundingClientRect(), e.getBoundingClientRect()];
    return ["::before", "::after"].flatMap((which) => {
      const p = getComputedStyle(e, which);
      const fill = rgba(p.backgroundColor);
      if (p.content === "none" || p.position !== "absolute" || !(Number(p.zIndex) < 0) || !fill?.a) return [];
      if (p.transform !== "none" || p.backgroundImage !== "none" || Number(p.opacity) < 1) return [];
      const x = o.left + e.clientLeft - e.scrollLeft + px(p.left);
      const y = o.top + e.clientTop - e.scrollTop + px(p.top);
      const inside =
        t.left >= x - 1 && t.right <= x + px(p.width) + 1 && t.top >= y - 1 && t.bottom <= y + px(p.height) + 1;
      return inside ? [fill] : [];
    });
  };
  const ground = (el) => {
    const layers = [];
    for (let e = el; e; e = e.parentElement) {
      const c = cs(e);
      const under = pieces(e, el);
      layers.push(...under);
      if (under.some((p) => p.a === 1)) break;
      if (c.backgroundImage !== "none" || Number(c.opacity) < 1 || c.mixBlendMode !== "normal") return null; // judged by eye
      const b = rgba(c.backgroundColor);
      if (b?.a) layers.push(b);
      if (b?.a === 1) break;
      if (["absolute", "fixed"].includes(c.position) && b?.a !== 1) return null;
    }
    return layers.reverse().reduce((under, top) => mix(top, under), { r: 255, g: 255, b: 255, a: 1 });
  };
  for (const el of all) {
    if (!ownText(el) || el.closest("[disabled], [aria-disabled=true]")) continue;
    if (!/[\p{L}\p{N}]/u.test([...el.childNodes].map((n) => (n.nodeType === 3 ? n.data : "")).join(""))) continue; // a separator or an arrow
    const c = cs(el);
    const fg = rgba(c.color);
    const bg = fg && ground(el);
    if (!bg) continue;
    const [a, b] = [lum(mix(fg, bg)), lum(bg)];
    const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    const large = px(c.fontSize) >= 24 || (px(c.fontSize) >= 18.66 && Number(c.fontWeight) >= 700);
    if (ratio < 1.1) {
      // the same colour as its ground: a tick in an empty box or a loading shape, or a slip
      if (el.innerText.trim().length > 1)
        add("invisible-text", "warning", el, "its text has the colour of what is behind it");
    } else if (ratio < (large ? 3 : 4.5) - 0.005)
      add("contrast", "error", el, `text contrast ${ratio.toFixed(2)}:1, needs ${large ? 3 : 4.5}:1`);
  }
  // ---- a line down one side -------------------------------------------------------------------------------------------
  // it says "selected" or "look here" on a card, a row, a menu item or an alert: the commonest tell of a generated page,
  // and in white or grey as much as in a colour. A line that divides, quotes or joins things is structure and stays
  const STATE = `[aria-current]:not([aria-current=false]), [aria-selected=true], [aria-pressed=true], [aria-checked=true],
    [data-state=active], [data-state=on], [data-state=checked], label:has(input:checked), input:checked + label,
    .on, .active, .selected, .sel, .cur, .current, .is-active, .is-selected, .is-current`;
  const TOOL = "[role=separator], hr, [class*=caret], [class*=cursor], [class*=resiz], [class*=handle], [class*=grip]";
  const vivid = (c) => c.a > 0.3 && Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b) > 40;
  const rect = (el) => el.getBoundingClientRect();
  /** How far a line's colour stands out from what it is drawn on, inside the element and around it. */
  const standsOut = (el, col) => {
    // a piece that is the line itself lies on what holds it
    const on = rect(el).width <= 8 ? el.parentElement : el;
    const ratios = [on, on.parentElement].map((e) => {
      const g = e && ground(e);
      if (!g) return 21; // a picture or a gradient: judged by eye
      const [a, b] = [lum(mix(col, g)), lum(g)];
      return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    });
    return Math.min(...ratios);
  };
  /** Lines down one side that the element draws by itself: a border, a hard shadow, a thin ::before or ::after. */
  const sideLines = (el) => {
    const c = cs(el);
    const lines = [];
    for (const [side, other] of [
      ["Left", "Right"],
      ["Right", "Left"],
    ]) {
      const w = px(c[`border${side}Width`]);
      if (w >= 1 && w <= 8 && edge(el, side) && !(edge(el, other) && px(c[`border${other}Width`]) >= w))
        lines.push({ el, side: side.toLowerCase(), w, col: rgba(c[`border${side}Color`]), as: "border" });
    }
    if (c.boxShadow !== "none") {
      const hard = [...c.boxShadow.matchAll(/([a-z-]+\([^)]*\)|#\w+)\s+(-?[\d.]+)px 0px 0px 0px( inset)?/g)]
        .map(([, col, x, inset]) => ({ w: Math.abs(x), side: x > 0 === !!inset ? "left" : "right", col: rgba(col) }))
        .filter((s) => s.w >= 1 && s.w <= 8 && s.col.a > 0.03);
      if (new Set(hard.map((s) => s.side)).size === 1) lines.push({ el, ...hard[0], as: "shadow" });
    }
    const r = rect(el);
    for (const which of ["::before", "::after"]) {
      const q = getComputedStyle(el, which);
      const [w, h] = [px(q.width), px(q.height)];
      if (["none", "normal"].includes(q.content) || q.position !== "absolute" || w < 1 || w > 8) continue;
      if (h < 12 || h < r.height * 0.4 || px(q.opacity) < 0.1 || /matrix\(1, 0, 0, 0,/.test(q.transform)) continue;
      const [left, right] = [Math.abs(px(q.left)), Math.abs(px(q.right))];
      const col = rgba(q.backgroundColor);
      if (Math.min(left, right) <= 8 && col.a > 0.03)
        lines.push({ el, side: left <= right ? "left" : "right", w, col, as: "bar" });
    }
    return lines;
  };
  /** The same, with what stands for a line of the item: a cell or a wrapper that shares its edge, a thin piece beside it. */
  const itemLines = (item) => {
    const o = rect(item);
    const same = (el) => {
      const r = rect(el);
      return r.height >= o.height * 0.6 && r.height <= o.height * 1.3 && r.top < o.bottom && r.bottom > o.top;
    };
    const wraps = [item.parentElement, item.parentElement?.parentElement].filter(
      (p) => p && p !== document.body && same(p) && rect(p).width <= o.width * 1.3,
    );
    const inside = [...item.querySelectorAll("*")].slice(0, 60).filter((el) => visible.has(el));
    const lines = [item, ...wraps, ...inside.filter(same)].flatMap((el) =>
      sideLines(el).filter((l) => Math.abs(rect(el)[l.side] - o[l.side]) <= 8),
    );
    const thin = (r, col, el) => {
      if (!(col?.a > 0.03) || r.width < 1 || r.width > 8 || r.height < o.height * 0.4 || r.height > o.height * 1.3)
        return;
      const mid = r.top + r.height / 2;
      if (r.height < 12 || mid < o.top || mid > o.bottom) return;
      // it may stand a little outside the item, at the edge of the menu
      const side =
        r.left > o.left - 20 && r.left < o.left + 8
          ? "left"
          : r.right < o.right + 20 && r.right > o.right - 8
            ? "right"
            : null;
      if (side) lines.push({ el, side, w: r1(r.width), col, as: "bar" });
    };
    const pieces = [...inside];
    for (let p = item.parentElement, i = 0; p && p !== document.body && i < 3; p = p.parentElement, i++) {
      pieces.push(...kids(p).filter((k) => k !== item && !k.contains(item)));
      if (cs(p).position === "static") continue;
      for (const which of ["::before", "::after"]) {
        const q = getComputedStyle(p, which);
        if (["none", "normal"].includes(q.content) || q.position !== "absolute" || px(q.opacity) < 0.1) continue;
        const m = new DOMMatrix(q.transform === "none" ? "" : q.transform);
        const left = rect(p).left + p.clientLeft - p.scrollLeft + px(q.left) + m.e;
        const top = rect(p).top + p.clientTop - p.scrollTop + px(q.top) + m.f;
        const [width, height] = [px(q.width) * m.a, px(q.height) * m.d];
        thin({ left, top, width, height, right: left + width, bottom: top + height }, rgba(q.backgroundColor), p);
      }
    }
    for (const el of pieces)
      if (!el.childElementCount && !el.textContent.trim() && !el.matches(TOOL) && !/resize/.test(cs(el).cursor))
        thin(rect(el), rgba(cs(el).backgroundColor), el);
    return lines;
  };
  const isItem = (el) => {
    const r = rect(el);
    return r.width >= 28 && r.height >= 20 && r.height <= innerHeight * 0.5;
  };
  const alike = (a, b) =>
    a.side === b.side &&
    Math.abs(a.w - b.w) < 0.6 &&
    ((vivid(a.col) && vivid(b.col)) ||
      Math.abs(a.col.r - b.col.r) +
        Math.abs(a.col.g - b.col.g) +
        Math.abs(a.col.b - b.col.b) +
        255 * Math.abs(a.col.a - b.col.a) <
        40);
  /** The items beside it that aren't chosen: what they have too is how the list is drawn. */
  const others = (item) => {
    const w = rect(item).width;
    for (let p = item.parentElement, i = 0; p && i < 4; p = p.parentElement, i++) {
      const list = [...p.querySelectorAll(item.tagName)].filter(
        (k) =>
          visible.has(k) &&
          !k.matches(STATE) &&
          !k.contains(item) &&
          !item.contains(k) &&
          Math.abs(rect(k).width - w) <= w * 0.3 &&
          isItem(k),
      );
      if (list.length) return list.slice(0, 6);
    }
    return [];
  };
  /** Something stands right there, on the line's side: the line is between the two. */
  const beside = (el, side, gap) => {
    const r = rect(el);
    for (let e = el, i = 0; e.parentElement && e !== document.body && i < 4; e = e.parentElement, i++) {
      if (Math.abs(rect(e)[side] - r[side]) > 4) return false;
      const near = kids(e.parentElement).some((k) => {
        const q = rect(k);
        const d = side === "left" ? r.left - q.right : q.left - r.right;
        return k !== e && d >= -2 && d <= gap && Math.min(q.bottom, r.bottom) - Math.max(q.top, r.top) > r.height * 0.5;
      });
      if (near) return true;
    }
    return false;
  };
  const striped = new Set();
  const INSTEAD = "say it with the ground, the weight or an icon";
  for (const item of all) {
    if (!item.matches(STATE) || !isItem(item) || item.matches(TOOL)) continue;
    const lines = itemLines(item).filter((l) => !striped.has(l.el) && standsOut(l.el, l.col) >= 1.3);
    if (!lines.length) continue;
    const plain = others(item);
    const theirs = plain.flatMap(itemLines);
    const line = lines.find(
      (l) => !theirs.some((t) => alike(l, t)) && (l.w >= 2 || (plain.length && !beside(item, l.side, 32))),
    );
    if (!line) continue;
    striped.add(item).add(line.el);
    add(
      "side-stripe",
      "error",
      item,
      `the chosen one is marked by a ${r1(line.w)}px line down its ${line.side}, which no colour makes right: ${INSTEAD}`,
    );
  }
  const ITEM = "tr, a, button, [role=row], [role=menuitem], [role=option], [role=treeitem], [role=tab], [role=radio]";
  const ALERT = "[role=alert], [class*=alert], [class*=callout], [class*=notice], [class*=toast], [class*=banner]";
  const STRUCTURE = `td, th, aside, nav, main, blockquote, q, pre, [class*=quote], [class*=timeline], [class*=thread], [class*=tree], ${TOOL}`;
  /** A neutral line is a stripe on a box, an item or an alert; between two things, or running on from one to the next, it isn't. */
  const marksIt = (l) => {
    const { el, side } = l;
    const r = rect(el);
    if (el.matches(STRUCTURE) || r.height > innerHeight * 0.6 || standsOut(el, l.col) < 1.5) return false;
    const c = cs(el);
    const box =
      (filled(el) && px(c.borderTopLeftRadius) + px(c.borderTopRightRadius) > 0) ||
      (edge(el, "Top") && edge(el, "Bottom"));
    if (!box && !el.matches(ITEM) && !el.matches(ALERT)) return false;
    const like = kids(el.parentElement).filter((k) => k !== el && sideLines(k).some((t) => alike(l, t)));
    if (like.some((k) => Math.min(Math.abs(rect(k).top - r.bottom), Math.abs(rect(k).bottom - r.top)) <= 2))
      return false;
    return !beside(el, side, 64);
  };
  for (const el of all) {
    const r = rect(el);
    if (r.height < 20 || r.width < 40 || striped.has(el)) continue;
    const line = sideLines(el).find((l) => l.w >= 2 && (vivid(l.col) || marksIt(l)));
    if (line)
      add(
        "side-stripe",
        "error",
        el,
        `a ${r1(line.w)}px ${vivid(line.col) ? "coloured " : ""}${line.as} down its ${line.side}: ${INSTEAD}`,
      );
  }

  // ---- a first screen that is only words in rows (craft/app.md, "Show it as what it is") --------------------------
  if (!phone && W >= 1280) {
    const first = (el) => {
      const r = el.getBoundingClientRect();
      return r.top + scrollY < innerHeight && r.bottom + scrollY > 0;
    };
    // a dashboard is read in passing (craft/app.md, "Dashboards and charts"): count what stands on it, without the shell
    const place = [
      ...document.querySelectorAll('h1, nav [aria-current]:not([aria-current="false"]), .pv-bar input:checked + label'),
    ]
      .filter((el) => el.offsetParent !== null)
      .map((el) => el.textContent.trim());
    const GLANCE =
      /^(overview|dashboard|summary|at a glance|tổng quan|trang chủ|bảng điều khiển)(?![\p{L}\p{N}])|^home$|(?<![\p{L}\p{N}])(dashboard|overview)$/iu;
    const named = place.find((t) => GLANCE.test(t.normalize("NFC")));
    // the page a console opens on, whatever it is called: the first place of its navigation is the current one
    const places = [...document.querySelectorAll("nav:not(.pv-bar), aside")]
      .filter((n) => seen(n))
      .map((n) => [...n.querySelectorAll("a, button")].filter((k) => k.offsetParent !== null && k.textContent.trim()))
      .find((l) => l.some((k) => k.matches('[aria-current]:not([aria-current="false"])')));
    const opens = !!places && places.length >= 3 && places[0].matches('[aria-current]:not([aria-current="false"])');
    if (named || opens) {
      let said = 0;
      for (const el of all) {
        if (
          !first(el) ||
          el.closest("nav, aside, .pv-bar, .ch-table, [data-mockup-note], [role=dialog], [role=menu], [role=listbox]")
        )
          continue;
        const text = [...el.childNodes].map((n) => (n.nodeType === 3 ? n.data : "")).join(" ");
        said += text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
      }
      if (named && said > 140)
        add(
          "wordy-dashboard",
          said > 160 ? "error" : "warning",
          document.body,
          `${said} words on the first screen of "${named.slice(0, 40)}", about 100 can be read in passing: keep a plain title and one answer to a block, and move the rest to the page behind it`,
        );
      else if (!named && said > 180)
        add(
          "wordy-dashboard",
          "warning",
          document.body,
          `the console opens on ${said} words: if people come here to see how things stand, give them a page they can read in passing (about 100 words) and put this one behind it; if they work in it all day, leave it`,
        );
    }
    // three charts everybody knows (craft/charts.md): not a row of equal little pieces, and none too small to read
    const NOT_A_CHART =
      ".ch, nav, aside, header, .pv-bar, [data-mockup-note], [role=dialog], [role=menu], [role=listbox], table";
    const painted = (el) =>
      filled(el) || px(cs(el).borderTopWidth) > 0 || (el instanceof SVGElement && cs(el).fill !== "none");
    const piece = (el) => {
      const r = rect(el);
      const small = r.width >= 3 && r.height >= 3 && r.width <= 40 && r.height <= 40;
      return small && first(el) && !el.closest(NOT_A_CHART) && !el.textContent.trim() && painted(el);
    };
    const rowsOf = new Map();
    for (const el of document.querySelectorAll("main *, body > :not(nav):not(aside) *")) {
      if (el.matches("svg, input, path, i:has(svg), :has(svg, img)") || !piece(el)) continue;
      // up to the last box that holds nothing but pieces, or pieces and their axis
      let box = el.parentElement;
      while (box?.parentElement && !box.parentElement.textContent.trim() && box.parentElement !== document.body)
        box = box.parentElement;
      if (!rowsOf.has(box)) rowsOf.set(box, new Set());
      rowsOf.get(box).add(el);
    }
    for (const [box, pieces] of rowsOf) {
      const list = [...pieces].filter((a) => ![...pieces].some((b) => b !== a && b.contains(a)));
      const size = (el) => `${Math.round(rect(el).width / 2)} ${Math.round(rect(el).height / 2)}`;
      const same = Math.max(...list.map((a) => list.filter((b) => size(a) === size(b)).length));
      if (list.length < 6 || same < 6 || same < list.length * 0.6) continue;
      add(
        "odd-chart",
        named || opens ? "error" : "warning",
        box,
        `${list.length} little pieces of one size stand for a number: nobody reads that at a glance. Use a line, columns or a pie (craft/charts.md), or the number alone`,
      );
    }
    for (const svg of document.querySelectorAll("svg")) {
      const r = rect(svg);
      if (
        r.width < 60 ||
        r.height < 12 ||
        r.height >= 64 ||
        !first(svg) ||
        svg.closest(`${NOT_A_CHART}, a, button, h1`)
      )
        continue;
      const drawn = [...svg.querySelectorAll("path, polyline")].some(
        (d) => cs(d).fill === "none" && (d.getAttribute("d") ?? d.getAttribute("points") ?? "").length > 60,
      );
      if (drawn || svg.querySelectorAll("rect, circle").length >= 5)
        add(
          "tiny-chart",
          "warning",
          svg,
          `a chart ${Math.round(r.width)}×${Math.round(r.height)}px is too small to read: make it at least 160px high with its numbers, or leave the number alone`,
        );
    }
    // an app screen is neutral (craft/look.md, "Colour, counted"): what share of it is painted in a colour?
    if (places && places.length >= 3) {
      const chroma = (c) => {
        const m = /^rgba?\(([\d.]+), ([\d.]+), ([\d.]+)(?:, ([\d.]+))?\)$/.exec(c);
        if (!m || (m[4] !== undefined && +m[4] < 0.05)) return null;
        const v = [+m[1], +m[2], +m[3]];
        return (Math.max(...v) - Math.min(...v)) * (m[4] === undefined ? 1 : +m[4]);
      };
      const PICTURE = "img, picture, video, canvas, .pv-bar, [data-mockup-note]";
      const [COLS, ROWS] = [90, 56];
      const top = document.querySelector(".pv-bar")?.getBoundingClientRect().height ?? 0;
      const owners = new Map();
      let hit = 0;
      for (let y = 0; y < ROWS; y++)
        for (let x = 0; x < COLS; x++) {
          const at = document.elementFromPoint(((x + 0.5) * W) / COLS, top + ((y + 0.5) * (innerHeight - top)) / ROWS);
          if (!at || at.closest(PICTURE)) continue;
          for (let e = at; e; e = e.parentElement) {
            const st = getComputedStyle(e);
            const c = chroma(e instanceof SVGElement && !(e instanceof SVGSVGElement) ? st.fill : st.backgroundColor);
            if (c === null) continue;
            if (c >= 28) {
              hit++;
              owners.set(e, (owners.get(e) ?? 0) + 1);
            }
            break;
          }
        }
      const share = (100 * hit) / (COLS * ROWS);
      const most = [...owners].sort((a, b) => b[1] - a[1])[0]?.[0];
      if (share > 5)
        add(
          "colourful",
          share > 10 ? "error" : "warning",
          most,
          `${Math.round(share)}% of the screen is painted in a colour, this piece the most; an app screen stays under 3%: neutral grounds, and colour only for the main action, one mark and small state badges`,
        );
    }
  }
  // a chart, map or calendar that could use the empty foot of the window, or a card stretched around nothing to fill it
  if (W >= 1200 && scrollY === 0) {
    const H = innerHeight;
    const over = document.querySelector(".pv-bar")?.getBoundingClientRect().height ?? 0;
    const scrolls =
      doc.scrollHeight > H + over + 2 ||
      all.some(
        (el) =>
          /auto|scroll/.test(cs(el).overflowY) && el.clientHeight > H * 0.5 && el.scrollHeight > el.clientHeight + 2,
      );
    const menus = all.filter((el) => {
      const r = el.getBoundingClientRect();
      return r.left < W * 0.05 && r.width < W * 0.35 && r.height > H * 0.75;
    });
    const page = all.filter(
      (el) => !menus.some((m) => m.contains(el)) && !el.closest("dialog, [role=dialog]") && cs(el).position !== "fixed",
    );
    const big = page.filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width >= 160 && r.height >= 90 && r.height < H * 0.92 && boxed(el) && !el.matches("svg, img, canvas");
    });
    const cards = big.filter((el) => !big.some((k) => k !== el && el.contains(k)));
    const beside = cards.some((x) =>
      cards.some((y) => {
        const [p, q] = [x.getBoundingClientRect(), y.getBoundingClientRect()];
        return x !== y && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 40;
      }),
    );
    const pictures = [...document.querySelectorAll("svg, canvas, img, picture")].filter((el) => {
      const r = el.getBoundingClientRect();
      return seen(el) && !el.closest(".pv-bar, [data-mockup-note]") && r.width >= 120 && r.height >= 80;
    });
    const holds = (el) => {
      const own = [el, ...el.querySelectorAll("*")].filter((k) => visible.has(k));
      return [
        ...own.flatMap(textRects),
        ...own
          .filter((k) => k.matches("input, select, textarea, button, img, canvas"))
          .map((k) => k.getBoundingClientRect()),
        ...own.filter((k) => !k.childElementCount && filled(k)).map((k) => k.getBoundingClientRect()),
        ...[...el.querySelectorAll("svg")].filter(seen).map((k) => k.getBoundingClientRect()),
      ];
    };
    const LIST = "table, ul, ol, [role=list], [role=table], [role=grid]";
    if (!scrolls && beside) {
      // pieces that stay the same however much data there is: a drawing, a chart, one large panel that isn't a list
      const fixed =
        pictures.length > 0 ||
        page.some((el) => el.childElementCount >= 4 && barsIn(kids(el)).size >= 4) ||
        big.some((el) => {
          const r = el.getBoundingClientRect();
          return r.width * r.height > W * H * 0.2 && !el.querySelector(LIST);
        });
      const ends = [
        ...cards.map((el) => ({ el, bottom: el.getBoundingClientRect().bottom })),
        ...page
          .filter((el) => ownText(el) || el.matches("input, select, textarea, button"))
          .map((el) => ({ el, bottom: el.getBoundingClientRect().bottom })),
        ...pictures.map((el) => ({ el, bottom: el.getBoundingClientRect().bottom })),
      ].sort((x, y) => y.bottom - x.bottom);
      const free = H - ends[0].bottom;
      const rows = !!ends[0].el.closest(LIST);
      // never an error: a form, a list or a few figures end where they end, and filling the foot is worse
      if (fixed && !rows && free > Math.max(96, H * 0.12))
        add(
          "short-page",
          "warning",
          ends[0].el,
          `ends ${Math.round(free)}px above the foot of the window at ${W}×${H}: give the room to a calendar, map or main chart if it reads better taller, else leave it; add nothing to fill it`,
        );
    }
    if (beside)
      for (const el of cards) {
        const r = el.getBoundingClientRect();
        const inside = holds(el);
        if (!inside.length || el.querySelector("nav, aside, main")) continue; // a small drawing of a whole screen
        const top = Math.min(...inside.map((q) => q.top)) - r.top;
        const free = r.bottom - Math.max(...inside.map((q) => q.bottom));
        if (free > 110 && free > r.height * 0.4 && free > top * 2.5)
          add(
            "hollow-card",
            "warning",
            el,
            `${Math.round(free)}px of its ${Math.round(r.height)}px stand empty under its content: let it end with its content, or give the room to a neighbour that reads better taller`,
          );
      }
  }
  if (phone)
    for (const el of all.filter((e) => e.matches("button, select, input, [role=button], [role=tab], a.btn, nav a"))) {
      // a bare input is tapped through its label or the box around it
      const target = el.matches("input") && !boxed(el) ? (el.closest("label") ?? el.parentElement) : el;
      const r = target.getBoundingClientRect();
      const small = Math.min(r.width, r.height);
      if (small < 24) add("touch-target", "error", el, `${r1(r.width)}×${r1(r.height)}px to tap, needs at least 24`);
      else if (small < 44)
        add("touch-target", "warning", el, `${r1(r.width)}×${r1(r.height)}px to tap, 44 is comfortable`);
    }
  return out;
}
