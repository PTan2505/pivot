// A component's preview sits in the middle of its view, as 21st.dev shows its demos (docs/SPEC.md §21). The build puts
// this in the page, so PIVOT's pictures of it are centred too; the preview server adds it to a page built before.

const MARK = "data-pivot-centre";

/**
 * The page is at least as tall as the view with its content in the middle, and what the demo renders gets auto margins
 * at the sides. `safe` and auto margins never push content past the top or left edge, so anything bigger than the view
 * starts there and scrolls. The margins are in Tailwind's base layer: the demo's own classes win.
 */
const CSS = `#root{min-height:100vh;align-content:safe center}@layer base{#root>*{margin-inline:auto}}`;

/**
 * What CSS alone can't tell apart, for a demo that renders one element:
 * - an inline element (a button, a badge) becomes a block of its own width;
 * - a plain wrapper with no width of its own (`<div class="p-8">` around a narrow card) takes its content's width, and
 *   keeps it only when nothing inside changes size;
 * - a demo that fills the view as a page keeps its background, and the one narrow thing on it is centred.
 * A `w-full` section, a flex or grid layout and everything inside the component stay as their author laid them out.
 */
const SCRIPT = `(()=>{
const css=(e)=>getComputedStyle(e),rect=(e)=>e.getBoundingClientRect();
const shown=(e)=>[...e.children].filter((c)=>{const s=css(c),r=rect(c);return !/^(STYLE|SCRIPT)$/.test(c.tagName)&&!/absolute|fixed/.test(s.position)&&r.width>0&&r.height>0});
const only=(e)=>{const k=shown(e);return k.length===1&&![...e.childNodes].some((n)=>n.nodeType===3&&n.data.trim())?k[0]:null};
const block=(e)=>/^(block|flow-root|list-item)$/.test(css(e).display);
const autoWidth=(e)=>!!e.computedStyleMap&&String(e.computedStyleMap().get("width"))==="auto";
const plain=(e)=>{const s=css(e);return /^(transparent|rgba\\(0, 0, 0, 0\\))$/.test(s.backgroundColor)&&s.backgroundImage==="none"&&s.boxShadow==="none"&&!parseFloat(s.borderLeftWidth)&&!parseFloat(s.borderTopWidth)};
const inner=(e)=>{const s=css(e),r=rect(e);return r.width-parseFloat(s.paddingLeft)-parseFloat(s.paddingRight)-parseFloat(s.borderLeftWidth)-parseFloat(s.borderRightWidth)};
const middle=(e)=>{const d=css(e).display;if(d.startsWith("inline")){e.style.width=d==="inline"?"fit-content":rect(e).width+"px";e.style.display=d==="inline"?"block":d.slice(7)}e.style.marginInline="auto"};
const run=()=>{
const root=document.getElementById("root"),e=root&&only(root);
if(!e)return;
if(css(e).display.startsWith("inline")||rect(e).width<inner(root)-1)return middle(e);
if(!block(e))return;
if(rect(e).height>=innerHeight-1){const c=only(e);if(c&&rect(c).width<inner(e)-1){middle(c);e.style.alignContent="safe center"}return}
if(!plain(e)||!autoWidth(e))return;
const kids=shown(e),was=kids.map((k)=>rect(k).width);
e.style.width="fit-content";
if(!kids.length||kids.some((k,i)=>Math.abs(rect(k).width-was[i])>1))e.style.width="";
};
addEventListener("DOMContentLoaded",()=>{const root=document.getElementById("root");if(!root)return;run();new MutationObserver(run).observe(root,{childList:true});addEventListener("resize",run);addEventListener("load",run)});
})()`.replace(/\n/g, "");

const CENTRE = `<style ${MARK}>${CSS}</style><script ${MARK}>${SCRIPT}</script>`;

/** The page with its content centred: at the end of `<head>`, after the page's own styles. Once per page. */
export function withCentre(html: string) {
  const at = html.indexOf("</head>");
  if (at < 0 || html.includes(`<style ${MARK}>`)) return html;
  return html.slice(0, at) + CENTRE + html.slice(at);
}
