/**
 * In-page measurement functions. Each one is passed to page.evaluate, so it
 * must be self-contained: no imports, no closures over module scope.
 * Units are CSS px from getBoundingClientRect and getComputedStyle.
 */

export interface Item {
  k: "text" | "ctl" | "card" | "media";
  l: number;
  r: number;
  t: number;
  b: number;
  desc: string;
  boxed: boolean;
  bleed: boolean;
}

export interface PageFacts {
  vw: number;
  vh: number;
  chrome: string | null;
  appbarBottom: number;
  wordmarkLeft: number | null;
  tabTop: number | null;
  items: Item[];
  firstLine: { top: number; desc: string } | null;
  title: { top: number; bottom: number; desc: string; text: string } | null;
  titleNext: { gap: number; desc: string } | null;
  grids: { desc: string; colGap: number | null; rowGap: number | null }[];
}

export interface BottomFacts {
  hasFooter: boolean;
  lastContentBottom: number | null;
  lastDesc: string | null;
  footerLinkTop: number | null;
  footerBottom: number | null;
  footerTextBottom: number | null;
  below: number;
  belowParts: string[];
  tabTop: number | null;
  hiddenUnderTab: { desc: string; bottom: number }[];
}

export interface OverlayFacts {
  found: boolean;
  desc: string;
  rect: { x: number; y: number; w: number; h: number } | null;
  radii: number[];
  docked: "bottom" | "none";
  inkLeft: number | null;
  inkRight: number | null;
  inkTop: number | null;
}

export interface StyleFacts {
  controls: {
    fp: string;
    desc: string;
    h: number;
    w: number;
    radius: number;
    boxed: boolean;
    circle: boolean;
    allowedCircle: boolean;
    n: number;
  }[];
  ellipsis: { fp: string; desc: string; how: string; n: number }[];
  colours: {
    prop: string;
    rgba: [number, number, number, number];
    fp: string;
    desc: string;
    n: number;
  }[];
  spacing: { prop: string; value: number; fp: string; desc: string; n: number }[];
}

export interface Selectors {
  appBar: string;
  wordmark: string;
  tabBar: string;
  main: string;
  footer: string;
  overlayCandidates: string;
  pin: string;
}

export function collectPage(cfg: { sel: Selectors }): PageFacts {
  const S = cfg.sel;
  const vw = innerWidth;
  const vh = innerHeight;
  const r1 = (n: number) => Math.round(n * 10) / 10;
  const vis = (e: Element) => {
    const r = e.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    const s = getComputedStyle(e);
    return s.visibility !== "hidden" && s.display !== "none" && Number(s.opacity) > 0.01;
  };
  const desc = (e: Element) => {
    const c =
      typeof e.className === "string"
        ? e.className
            .trim()
            .split(/\s+/)
            .filter((x) => x && !/[:[\]/]/.test(x))
            .slice(0, 3)
        : [];
    return e.tagName.toLowerCase() + (c.length ? "." + c.join(".") : "");
  };
  const main = (document.querySelector(S.main) || document.body) as HTMLElement;
  const footer = main.querySelector(S.footer);
  const inFixed = (e: Element) => {
    for (let a: Element | null = e; a && a !== main && a !== document.body; a = a.parentElement) {
      const p = getComputedStyle(a).position;
      if (p === "fixed" || p === "sticky") return true;
      if (a.getAttribute("role") === "dialog" || a.hasAttribute("data-vaul-drawer")) return true;
    }
    return false;
  };
  const isBox = (e: Element) => {
    const s = getComputedStyle(e);
    const bg = s.backgroundColor;
    const hasBg = !!bg && bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent";
    const hasBd = parseFloat(s.borderLeftWidth) > 0 && s.borderLeftStyle !== "none";
    const hasSh = !!s.boxShadow && s.boxShadow !== "none";
    return hasBg || hasBd || hasSh;
  };
  const isCtl = (e: Element) =>
    /^(BUTTON|INPUT|TEXTAREA|SELECT)$/.test(e.tagName) || e.getAttribute("role") === "button";
  const boxedAncestor = (e: Element) => {
    for (let a = e.parentElement; a && a !== main; a = a.parentElement) {
      if (isCtl(a) || a.tagName === "A") return true;
      const r = a.getBoundingClientRect();
      if (isBox(a) && r.width < vw - 2) return true;
    }
    return false;
  };
  // app bar
  const bars = [...document.querySelectorAll(S.appBar)]
    .filter(vis)
    .map((e) => e.getBoundingClientRect())
    .filter((r) => r.top < 60 && r.height < 200 && r.width > vw * 0.5);
  const appbarBottom = bars.length ? Math.max(...bars.map((r) => r.bottom)) : 0;
  const wm = [...document.querySelectorAll(S.wordmark)].find(vis);
  const wordmarkLeft = wm ? r1(wm.getBoundingClientRect().left) : null;
  const tab = [...document.querySelectorAll(S.tabBar)]
    .filter(vis)
    .map((e) => e.getBoundingClientRect())
    .find((r) => r.bottom >= vh - 2 && r.width > vw * 0.5);
  const limitY = vh * 3;
  const items: Item[] = [];
  const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
  let n: Node | null;
  while ((n = walker.nextNode())) {
    if (!n.textContent || !n.textContent.trim()) continue;
    const el = n.parentElement;
    if (!el || !vis(el) || inFixed(el)) continue;
    if (footer && footer.contains(el)) continue;
    const rg = document.createRange();
    rg.selectNodeContents(n);
    const rs = [...rg.getClientRects()].filter((r) => r.width > 0);
    if (!rs.length) continue;
    // Clamp glyph boxes to the element box: tall glyphs overhang a tight line-height.
    const er = el.getBoundingClientRect();
    const t = Math.max(Math.min(...rs.map((r) => r.top)), er.top);
    if (t > limitY) continue;
    const l = Math.min(...rs.map((r) => r.left));
    const rr = Math.max(...rs.map((r) => r.right));
    items.push({
      k: "text",
      l: r1(l),
      r: r1(rr),
      t: r1(t),
      b: r1(Math.min(Math.max(...rs.map((r) => r.bottom)), er.bottom)),
      desc: desc(el) + ' "' + n.textContent.trim().slice(0, 24) + '"',
      boxed: boxedAncestor(n.parentElement as Element) || isCtl(el),
      bleed: false,
    });
  }
  for (const e of main.querySelectorAll("*")) {
    if (footer && footer.contains(e)) continue;
    if (!vis(e) || inFixed(e)) continue;
    const r = e.getBoundingClientRect();
    if (r.top > limitY) continue;
    const media = /^(IMG|VIDEO|CANVAS|PICTURE)$/.test(e.tagName);
    const ctl = isCtl(e);
    const card = !ctl && !media && isBox(e) && r.width > 60 && r.height > 30;
    if (!media && !ctl && !card) continue;
    items.push({
      k: media ? "media" : ctl ? "ctl" : "card",
      l: r1(r.left),
      r: r1(r.right),
      t: r1(r.top),
      b: r1(r.bottom),
      desc:
        desc(e) +
        (ctl
          ? " [" + (e.getAttribute("aria-label") || e.textContent || "").trim().slice(0, 20) + "]"
          : ""),
      boxed: boxedAncestor(e),
      bleed: r.left <= 1 && r.right >= vw - 1,
    });
  }
  for (const it of items) if (it.k === "text" && it.l <= 1 && it.r >= vw - 1) it.bleed = true;
  // Items that sit entirely inside the app bar zone (a lane's own back button) are chrome, not page content.
  for (let i = items.length - 1; i >= 0; i--)
    if (items[i].b <= appbarBottom + 1) items.splice(i, 1);
  const flow = items.filter((o) => o.k !== "media" && !o.bleed && o.b > appbarBottom - 1);
  const firstItem = flow.sort((a, b) => a.t - b.t)[0];
  const firstLine = firstItem
    ? { top: r1(firstItem.t - appbarBottom), desc: firstItem.desc }
    : null;
  const h1 = [...main.querySelectorAll("h1")].find((e) => vis(e) && !inFixed(e));
  let title: PageFacts["title"] = null;
  let titleNext: PageFacts["titleNext"] = null;
  if (h1) {
    const tr = h1.getBoundingClientRect();
    title = {
      top: r1(tr.top - appbarBottom),
      bottom: r1(tr.bottom),
      desc: desc(h1),
      text: (h1.textContent || "").trim().slice(0, 40),
    };
    const after = items
      .filter(
        (o) =>
          o.t >= tr.bottom - 1 &&
          o.k !== "media" &&
          !h1.contains(document.elementFromPoint(Math.max(0, o.l + 1), Math.max(0, o.t + 1))),
      )
      .sort((a, b) => a.t - b.t);
    if (after[0]) titleNext = { gap: r1(after[0].t - tr.bottom), desc: after[0].desc };
  }
  const grids: PageFacts["grids"] = [];
  for (const e of main.querySelectorAll("*")) {
    if (!vis(e) || inFixed(e)) continue;
    const s = getComputedStyle(e);
    if (!s.display.includes("grid")) continue;
    const ch = [...e.children].filter(vis);
    if (ch.length < 3) continue;
    if (!ch.slice(0, 3).every((c) => c.querySelector("img,picture"))) continue;
    const rs = ch.map((c) => c.getBoundingClientRect());
    if (rs[0].width < 60) continue;
    let colGap: number | null = null;
    let rowGap: number | null = null;
    for (let i = 1; i < rs.length; i++) {
      if (colGap === null && Math.abs(rs[i].top - rs[0].top) < 2)
        colGap = r1(rs[i].left - rs[i - 1].right);
      if (rowGap === null && rs[i].top > rs[0].bottom - 1) rowGap = r1(rs[i].top - rs[0].bottom);
    }
    grids.push({ desc: desc(e), colGap, rowGap });
  }
  return {
    vw,
    vh,
    chrome: document.documentElement.dataset.chrome || null,
    appbarBottom: r1(appbarBottom),
    wordmarkLeft,
    tabTop: tab ? r1(tab.top) : null,
    items: items.slice(0, 600),
    firstLine,
    title,
    titleNext,
    grids: grids.slice(0, 8),
  };
}

export function scrollToEnd(cfg: { sel: Selectors }) {
  const main = document.querySelector(cfg.sel.main) as HTMLElement | null;
  if (main) main.scrollTop = main.scrollHeight;
  const f = document.querySelector(cfg.sel.footer);
  if (f) f.scrollIntoView({ block: "end" });
  window.scrollTo(0, document.scrollingElement ? document.scrollingElement.scrollHeight : 0);
}

export function scrollToStart(cfg: { sel: Selectors }) {
  const main = document.querySelector(cfg.sel.main) as HTMLElement | null;
  if (main) main.scrollTop = 0;
  // Some layouts (the wide Echo lane) scroll an inner container; reset every vertical scroller.
  for (const e of document.querySelectorAll("*")) if (e.scrollTop > 0) e.scrollTop = 0;
  window.scrollTo(0, 0);
}

export function collectBottom(cfg: { sel: Selectors }): BottomFacts {
  const S = cfg.sel;
  const vw = innerWidth;
  const vh = innerHeight;
  const r1 = (n: number) => Math.round(n * 10) / 10;
  const vis = (e: Element) => {
    const r = e.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    const s = getComputedStyle(e);
    return s.visibility !== "hidden" && s.display !== "none";
  };
  const desc = (e: Element) => {
    const c =
      typeof e.className === "string"
        ? e.className
            .trim()
            .split(/\s+/)
            .filter((x) => x && !/[:[\]/]/.test(x))
            .slice(0, 2)
        : [];
    return e.tagName.toLowerCase() + (c.length ? "." + c.join(".") : "");
  };
  const main = (document.querySelector(S.main) || document.body) as HTMLElement;
  const footer = main.querySelector(S.footer);
  const tab = [...document.querySelectorAll(S.tabBar)]
    .filter(vis)
    .map((e) => e.getBoundingClientRect())
    .find((r) => r.bottom >= vh - 2 && r.width > vw * 0.5);
  let lastB = -Infinity;
  let lastEl: Element | null = null;
  for (const e of main.querySelectorAll("*")) {
    if (footer && (footer.contains(e) || e.contains(footer))) continue;
    if (!vis(e)) continue;
    const s = getComputedStyle(e);
    if (s.position === "fixed" || s.position === "absolute" || s.position === "sticky") continue;
    let skip = false;
    for (let a = e.parentElement; a && a !== main; a = a.parentElement) {
      const p = getComputedStyle(a).position;
      if (p === "fixed" || p === "absolute" || p === "sticky") {
        skip = true;
        break;
      }
    }
    if (skip) continue;
    const r = e.getBoundingClientRect();
    if (r.height > 4000) continue;
    if (r.bottom > lastB) {
      lastB = r.bottom;
      lastEl = e;
    }
  }
  const textBounds = (root: Element) => {
    let top: number | null = null;
    let bottom: number | null = null;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let t: Node | null;
    while ((t = w.nextNode())) {
      if (!t.textContent || !t.textContent.trim()) continue;
      const rg = document.createRange();
      rg.selectNodeContents(t);
      for (const q of rg.getClientRects()) {
        if (q.width <= 0) continue;
        top = top === null ? q.top : Math.min(top, q.top);
        bottom = bottom === null ? q.bottom : Math.max(bottom, q.bottom);
      }
    }
    return { top, bottom };
  };
  const hidden: BottomFacts["hiddenUnderTab"] = [];
  let below = 0;
  const belowParts: string[] = [];
  let footerLinkTop: number | null = null;
  let footerBottom: number | null = null;
  let footerTextBottom: number | null = null;
  if (footer && vis(footer)) {
    const fr = footer.getBoundingClientRect();
    footerBottom = r1(fr.bottom);
    const firstLink = footer.querySelector("a,button");
    const tb = textBounds(footer);
    // Where the footer's content box starts (its own top padding counts as part of the gap).
    const fs = getComputedStyle(footer);
    footerLinkTop = r1(
      fr.top + (parseFloat(fs.paddingTop) || 0) + (parseFloat(fs.borderTopWidth) || 0),
    );
    void firstLink;
    footerTextBottom = tb.bottom === null ? null : r1(tb.bottom);
    // Everything between the footer's bottom edge and the end of the scroll container.
    for (let el: Element | null = footer; el && el !== document.body; el = el.parentElement) {
      const s = getComputedStyle(el);
      const mb = parseFloat(s.marginBottom) || 0;
      if (mb) {
        below += mb;
        belowParts.push(desc(el) + " margin-bottom " + mb);
      }
      if (el !== footer) {
        const pb = parseFloat(s.paddingBottom) || 0;
        if (pb) {
          below += pb;
          belowParts.push(desc(el) + " padding-bottom " + pb);
        }
      }
      let sib = el.nextElementSibling;
      while (sib) {
        const ss = getComputedStyle(sib);
        if (
          vis(sib) &&
          ss.position !== "fixed" &&
          ss.position !== "absolute" &&
          ss.position !== "sticky" &&
          !sib.matches(S.tabBar)
        ) {
          const h = sib.getBoundingClientRect().height;
          if (h > 0.5) {
            below += h;
            belowParts.push(desc(sib) + " after footer " + r1(h));
          }
        }
        sib = sib.nextElementSibling;
      }
      if (el === main) break;
    }
  }
  if (tab) {
    const probe =
      footer && footerTextBottom !== null
        ? [{ desc: "footer text", bottom: footerTextBottom }]
        : [];
    if (lastEl && lastB > tab.top + 0.5) probe.push({ desc: desc(lastEl), bottom: lastB });
    for (const p of probe)
      if (p.bottom > tab.top + 0.5) hidden.push({ desc: p.desc, bottom: r1(p.bottom) });
  }
  return {
    hasFooter: !!(footer && vis(footer)),
    lastContentBottom: lastEl ? r1(lastB) : null,
    lastDesc: lastEl ? desc(lastEl) : null,
    footerLinkTop,
    footerBottom,
    footerTextBottom,
    below: r1(below),
    belowParts,
    tabTop: tab ? r1(tab.top) : null,
    hiddenUnderTab: hidden,
  };
}

export function collectOverlay(cfg: { sel: Selectors }): OverlayFacts {
  const S = cfg.sel;
  const vw = innerWidth;
  const vh = innerHeight;
  const r1 = (n: number) => Math.round(n * 10) / 10;
  const vis = (e: Element) => {
    const r = e.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    const s = getComputedStyle(e);
    return s.visibility !== "hidden" && s.display !== "none" && Number(s.opacity) > 0.05;
  };
  const opaque = (e: Element) => {
    const bg = getComputedStyle(e).backgroundColor;
    return !!bg && bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent";
  };
  const desc = (e: Element) => {
    const c =
      typeof e.className === "string"
        ? e.className
            .trim()
            .split(/\s+/)
            .filter((x) => x && !/[:[\]/]/.test(x))
            .slice(0, 3)
        : [];
    return e.tagName.toLowerCase() + (c.length ? "." + c.join(".") : "");
  };
  document.querySelectorAll("[data-vt-scope]").forEach((e) => e.removeAttribute("data-vt-scope"));
  const panels: Element[] = [];
  for (const c of document.querySelectorAll(S.overlayCandidates)) {
    if (!vis(c)) continue;
    let p: Element | null = c;
    if (!opaque(c)) {
      p =
        [...c.querySelectorAll("*")].find((k) => {
          const kr = k.getBoundingClientRect();
          return (
            opaque(k) &&
            kr.width > 150 &&
            kr.height > 80 &&
            !/^(BUTTON|INPUT|TEXTAREA|IMG|A)$/.test(k.tagName)
          );
        }) || null;
    }
    if (!p) continue;
    const r = p.getBoundingClientRect();
    if (r.width < 150 || r.height < 80) continue;
    if (r.width >= vw - 1 && r.height >= vh - 1) continue; // scrim
    if (/scrim|overlay/.test(String((p as HTMLElement).className))) continue;
    if (!panels.includes(p)) panels.push(p);
  }
  if (!panels.length)
    return {
      found: false,
      desc: "",
      rect: null,
      radii: [],
      docked: "none",
      inkLeft: null,
      inkRight: null,
      inkTop: null,
    };
  const area = (e: Element) => {
    const r = e.getBoundingClientRect();
    return r.width * r.height;
  };
  const p = panels.sort((a, b) => area(b) - area(a))[0];
  p.setAttribute("data-vt-scope", "1");
  const r = p.getBoundingClientRect();
  const s = getComputedStyle(p);
  const lefts: number[] = [];
  const tops: number[] = [];
  const rights: number[] = [];
  const w = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
  let t: Node | null;
  while ((t = w.nextNode())) {
    if (!t.textContent || !t.textContent.trim() || !t.parentElement || !vis(t.parentElement))
      continue;
    const rg = document.createRange();
    rg.selectNodeContents(t);
    const q = [...rg.getClientRects()].filter((x) => x.width > 0);
    if (!q.length) continue;
    const ctlParent = t.parentElement.closest("button,a,input,textarea,select,[role=button]");
    if (ctlParent && p.contains(ctlParent) && ctlParent !== p) continue; // the control's own box counts, not its label
    lefts.push(Math.min(...q.map((x) => x.left)) - r.left);
    tops.push(Math.min(...q.map((x) => x.top)) - r.top);
  }
  for (const e of p.querySelectorAll("button,input,textarea,select,a,[role=button]")) {
    if (!vis(e)) continue;
    const q = e.getBoundingClientRect();
    if (q.width < 20 || q.height < 20) continue;
    lefts.push(q.left - r.left);
    // Right inset from wide controls only; a corner close button is not the content edge.
    if (q.width > r.width * 0.4) rights.push(r.right - q.right);
    tops.push(q.top - r.top);
  }
  const inside = (v: number[]) => v.filter((x) => x >= -0.5 && x < r.width);
  const L = inside(lefts);
  const R = inside(rights);
  return {
    found: true,
    desc: desc(p),
    rect: { x: r1(r.x), y: r1(r.y), w: r1(r.width), h: r1(r.height) },
    radii: [
      s.borderTopLeftRadius,
      s.borderTopRightRadius,
      s.borderBottomRightRadius,
      s.borderBottomLeftRadius,
    ].map((x) => r1(parseFloat(x) || 0)),
    docked: r.bottom >= vh - 1 && r.width >= vw - 1 ? "bottom" : "none",
    inkLeft: L.length ? r1(Math.min(...L)) : null,
    inkRight: R.length ? r1(Math.min(...R)) : null,
    inkTop: tops.length ? r1(Math.min(...inside(tops))) : null,
  };
}

export function collectStyle(cfg: {
  roots: string;
  controlSelector: string;
  titleSelector: string;
  circleAllowed: string[];
  spacingProps: readonly string[];
}): StyleFacts {
  const vw = innerWidth;
  const r1 = (n: number) => Math.round(n * 10) / 10;
  const vis = (e: Element) => {
    const r = e.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    const s = getComputedStyle(e);
    return s.visibility !== "hidden" && s.display !== "none" && Number(s.opacity) > 0.01;
  };
  const fpOf = (e: Element) => {
    const c =
      typeof e.className === "string"
        ? e.className
            .trim()
            .split(/\s+/)
            .filter((x) => x && !/[:[\]/]/.test(x))
            .slice(0, 3)
        : [];
    return e.tagName.toLowerCase() + (c.length ? "." + c.join(".") : "");
  };
  const label = (e: Element) =>
    (e.getAttribute("aria-label") || e.textContent || (e as HTMLInputElement).placeholder || "")
      .trim()
      .replace(/\s+/g, " ")
      .slice(0, 24);
  const roots = [...document.querySelectorAll(cfg.roots)].filter(vis);
  const els = new Set<Element>();
  for (const r of roots) {
    els.add(r);
    for (const e of r.querySelectorAll("*")) els.add(e);
  }
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext("2d", { willReadFrequently: true }) as CanvasRenderingContext2D;
  const cache = new Map<string, [number, number, number, number]>();
  const toRgba = (c: string): [number, number, number, number] => {
    const hit = cache.get(c);
    if (hit) return hit;
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = "rgba(0,0,0,0)";
    ctx.fillStyle = c;
    ctx.fillRect(0, 0, 1, 1);
    const d = ctx.getImageData(0, 0, 1, 1).data;
    // getImageData returns unpremultiplied sRGB bytes.
    const v: [number, number, number, number] =
      d[3] === 0 ? [0, 0, 0, 0] : [d[0], d[1], d[2], Math.round((d[3] / 255) * 100) / 100];
    cache.set(c, v);
    return v;
  };
  const controls = new Map<string, StyleFacts["controls"][number]>();
  const ellipsis = new Map<string, StyleFacts["ellipsis"][number]>();
  const colours = new Map<string, StyleFacts["colours"][number]>();
  const spacing = new Map<string, StyleFacts["spacing"][number]>();
  const bump = <T extends { n: number }>(m: Map<string, T>, k: string, v: T) => {
    const o = m.get(k);
    if (o) o.n++;
    else m.set(k, v);
  };
  for (const e of els) {
    if (e.closest("svg")) continue;
    if (!vis(e)) continue;
    const s = getComputedStyle(e);
    const r = e.getBoundingClientRect();
    const fp = fpOf(e);
    // controls
    if (e.matches(cfg.controlSelector)) {
      const parentCtl = e.parentElement && e.parentElement.closest(cfg.controlSelector);
      if (!parentCtl && r.width > 1 && r.height > 1) {
        const hit = e.matches(".tag-pin") ? getComputedStyle(e, "::after") : null;
        const hitAreaActive =
          hit && hit.content !== "none" && hit.content !== "normal" && hit.pointerEvents !== "none";
        const hitWidth = hitAreaActive ? parseFloat(hit.width) || 0 : 0;
        const hitHeight = hitAreaActive ? parseFloat(hit.height) || 0 : 0;
        const bg = s.backgroundColor;
        const boxed =
          (bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent") ||
          (parseFloat(s.borderTopWidth) > 0 && s.borderTopStyle !== "none") ||
          (s.boxShadow !== "none" && !!s.boxShadow);
        const rad = s.borderTopLeftRadius.endsWith("%")
          ? (parseFloat(s.borderTopLeftRadius) / 100) * r.width
          : parseFloat(s.borderTopLeftRadius) || 0;
        const circle = rad >= Math.min(r.width, r.height) / 2 - 1;
        const allowedCircle = cfg.circleAllowed.some((sel) => e.matches(sel));
        const key = fp + "|" + Math.round(r.height) + "|" + Math.round(rad) + "|" + boxed;
        bump(controls, key, {
          fp,
          desc: fp + ' "' + label(e) + '"',
          h: r1(Math.max(r.height, hitHeight)),
          w: r1(Math.max(r.width, hitWidth)),
          radius: r1(Math.min(rad, 999)),
          boxed,
          circle,
          allowedCircle,
          n: 1,
        });
      }
    }
    // title ellipsis
    if (e.matches(cfg.titleSelector)) {
      const clamp = s.getPropertyValue("-webkit-line-clamp");
      let how = "";
      if (s.textOverflow === "ellipsis" && s.overflowX !== "visible")
        how = "text-overflow: ellipsis";
      else if (clamp && clamp !== "none") how = "-webkit-line-clamp: " + clamp;
      if (how) bump(ellipsis, fp + how, { fp, desc: fp + ' "' + label(e) + '"', how, n: 1 });
    }
    // colours
    const hasText = [...e.childNodes].some(
      (c) => c.nodeType === 3 && c.textContent && c.textContent.trim(),
    );
    const checks: [string, string][] = [];
    if (hasText) checks.push(["color", s.color]);
    checks.push(["background-color", s.backgroundColor]);
    if (parseFloat(s.borderTopWidth) > 0 && s.borderTopStyle !== "none")
      checks.push(["border-color", s.borderTopColor]);
    if (parseFloat(s.borderBottomWidth) > 0 && s.borderBottomStyle !== "none")
      checks.push(["border-color", s.borderBottomColor]);
    for (const [prop, val] of checks) {
      const v = toRgba(val);
      if (v[3] === 0) continue;
      bump(colours, prop + v.join(","), {
        prop,
        rgba: v,
        fp,
        desc: fp + (hasText ? ' "' + label(e) + '"' : ""),
        n: 1,
      });
    }
    // spacing
    const cs = s as unknown as Record<string, string>;
    const centred =
      Math.abs(parseFloat(s.marginLeft) - parseFloat(s.marginRight)) < 1 &&
      parseFloat(s.marginLeft) > 0;
    for (const prop of cfg.spacingProps) {
      if ((prop === "marginLeft" || prop === "marginRight") && centred) continue; // margin: auto centring
      if ((prop === "rowGap" || prop === "columnGap") && !/flex|grid/.test(s.display)) continue;
      const raw = cs[prop];
      if (!raw || raw === "normal" || raw === "auto") continue;
      const v = Math.abs(parseFloat(raw));
      if (!isFinite(v)) continue;
      if (prop.startsWith("margin") && v > 96) continue; // margin: auto positioning resolves to large px values; not spacing
      bump(spacing, prop + "|" + r1(v) + "|" + fp, { prop, value: r1(v), fp, desc: fp, n: 1 });
    }
  }
  return {
    controls: [...controls.values()],
    ellipsis: [...ellipsis.values()],
    colours: [...colours.values()],
    spacing: [...spacing.values()],
  };
}
