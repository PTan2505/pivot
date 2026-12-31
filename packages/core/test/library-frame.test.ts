// The closed frame a library preview runs in, in a real Chromium: every area opened on a desktop and a phone, and a page
// that reaches for the network, the site around it or a form is caught.
import { describe, expect, it } from "vitest";
import { tryPreview } from "../src/library-frame";

const page = (script = "", body = "") => `<!doctype html><meta charset="utf-8">
<style>.bar{display:none}@media(max-width:700px){nav{display:none}.bar{display:block}}[hidden]{display:none!important}</style>
<nav aria-label="Places"><button>Overview</button><button>Orders</button><button>People</button></nav>
<button class="bar" aria-expanded="false">Menu</button><div id="sheet" role="dialog" hidden><button>Overview</button><button>Orders</button><button>People</button></div>
<main>Overview</main>${body}
<script>
const main = document.querySelector("main"), sheet = document.getElementById("sheet");
document.querySelector(".bar").onclick = () => { sheet.hidden = false; };
document.querySelectorAll("nav button, #sheet button").forEach((b) => b.onclick = () => { main.textContent = b.textContent; sheet.hidden = true; opened(b.textContent); });
function opened(name) { ${script} }
</script>`;

describe("the closed frame", () => {
  it("opens every area, also behind a phone's menu, and takes the pictures", async () => {
    const r = await tryPreview(page(), 'A "desk"');
    const all = ["Overview", "Orders", "People"];
    for (const v of [r.desktop, r.phone]) expect(v).toEqual({ areas: all, missed: [], errors: [], outside: [] });
    for (const shot of Object.values(r.shots)) expect(shot.subarray(1, 4).toString()).toBe("PNG");
  });

  it("names places only: not the search, nor who is signed in", async () => {
    const more = `<aside><button>Find a customer</button><button aria-expanded="true" aria-label="Pages under Orders"><svg width="12" height="12"></svg></button><button title="Ada"><span>AM</span> <span>Ada Moreau</span></button><button>UK stores</button></aside>`;
    const r = await tryPreview(page("", more), "a");
    expect(r.desktop.areas).toEqual(["Overview", "Orders", "People", "UK stores"]);
  });

  it("catches what an area does only when it is opened", async () => {
    const [error, network, form, storage] = await Promise.all([
      tryPreview(page('if (name === "People") throw new Error("no people");'), "a"),
      tryPreview(page('if (name === "Orders") fetch("https://example.com/orders").catch(() => {});'), "b"),
      tryPreview(page('if (name === "Orders") parent.document.title;'), "c"),
      tryPreview(page("localStorage.setItem('a', '1');"), "d"),
    ]);
    expect(error.desktop.errors.join()).toContain("no people");
    expect(network.desktop.outside.join()).toContain("example.com");
    expect(network.phone.outside.join()).toContain("example.com");
    expect(form.desktop.errors.join()).toMatch(/cross-origin|Blocked a frame/i);
    expect(storage.desktop.errors.join()).toMatch(/localStorage|sandboxed/i);
  });

  it("catches a picture from another site and an empty page", async () => {
    const [img, empty] = await Promise.all([
      tryPreview(page("", '<img src="https://example.com/a.png">'), "a"),
      tryPreview("<!doctype html><title>x</title>", "b"),
    ]);
    expect(img.desktop.outside.join()).toContain("example.com");
    expect(empty.desktop.errors).toEqual(["The page is empty."]);
  });
});
