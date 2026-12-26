/* MINT performance dashboard. Reads one public file of MINT's paper-trading record and draws it.
   It writes nothing, holds no key and works out no trade. Format: research/compare/SCHEMA.md in the MINT repository. */
"use strict";
{
const REPO = "JCurve-Investments/mint", BRANCH = "claude/project-thread-vwnqja";
const FEED = `https://raw.githubusercontent.com/${REPO}/refs/heads/${BRANCH}/research/compare/feed/feed.json`;
/* The learning version is a shadow test beside Best MINT. Its two small files are optional: without them the page simply leaves it out. */
const LEARN = {early: "early", official: "live"}, LEARNING = p => `https://raw.githubusercontent.com/${REPO}/refs/heads/claude/project-thread-9qlxga/research/intelligence/${p}/runs.json`;
const REFRESH = 5 * 60e3, DAY = 864e5, PAGE = 40, SAVED = "mint-feed";
const $ = id => document.getElementById(id), still = matchMedia("(prefers-reduced-motion: reduce)");
const S = {feed: null, period: null, asset: "combined", range: "all", from: null, to: null, off: new Set(["learning"]), idle: false, upkeep: false, shown: PAGE, open: new Set(), table: false, stale: false};

/* ---------- small helpers ---------- */
function el(tag, attrs = {}, ...kids) {
  const n = tag[0] === ":" ? document.createElementNS("http://www.w3.org/2000/svg", tag.slice(1)) : document.createElement(tag);
  for (const k in attrs) if (attrs[k] != null) k.startsWith("on") ? n.addEventListener(k.slice(2), attrs[k]) : n.setAttribute(k, attrs[k]);
  n.append(...kids.flat().filter(x => x != null)); return n;
}
const num = x => typeof x === "number" && isFinite(x);
const fix = (x, d) => x.toLocaleString("en-US", {minimumFractionDigits: d, maximumFractionDigits: d});
const usd = (x, d = 2) => num(x) ? (x < 0 ? "−$" : "$") + fix(Math.abs(x), d) : "Not recorded";
const sign = (x, d) => { const t = fix(Math.abs(x), d); return (+t.replace(/,/g, "") === 0 ? "" : x < 0 ? "−" : "+") + t; };
const pct = x => sign(x, 2) + "%";
const gain = x => sign(x, 2).replace(/^([+−]?)/, "$1$");
const tone = x => !num(x) || Math.abs(x) < .005 ? "" : x > 0 ? "up" : "down";
const ms = d => Date.parse(d + "T00:00:00Z"), iso = t => new Date(t).toISOString().slice(0, 10);
const dayText = (d, y = true) => new Date(ms(d)).toLocaleDateString("en-GB", {day: "numeric", month: "short", year: y ? "numeric" : undefined, timeZone: "UTC"});
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : "";
const colour = i => `var(--s${i})`;

/* ---------- the numbers for one view ----------
   Every strategy has up to three separate paper accounts of $10,000 (combined, Bitcoin only, gold only) in each period.
   The official combined account stands in the older fields of the file; all others stand under "runs". */
const VIEWS = ["combined", "bitcoin", "gold"], TITLE = {combined: "Combined", bitcoin: "Bitcoin only", gold: "Gold only"};
const accounts = () => S.feed.accounts;
const candidates = () => accounts().filter(a => a.role === "candidate").slice(0, 4);
const benchmark = () => accounts().find(a => a.role === "benchmark");
const periods = () => S.feed.periods?.length ? S.feed.periods : [{id: "official", name: "Official test", start: S.feed.start}];
const period = () => periods().find(p => p.id === S.period) || periods()[0];
const colourOf = a => a.role === "benchmark" ? colour(4) : a.role === "shadow" ? "var(--ink)" : colour(candidates().indexOf(a));
function book(a, asset = S.asset) {
  const p = period(), b = a.runs?.[p.id]?.[asset], old = p.id === "official" && asset === "combined" ? a : null, x = b || old;
  return x ? {status: x.status, start: b?.start || p.start, money: x.start_money || S.feed.start_money, series: x.series || [], trades: x.trades || [], checks: x.checks || [], note: b?.note || "", past: x.past || asset === "combined" && a.past || null, latest: num(b?.latest?.value) ? b.latest : null}
    : {status: "none", start: p.start, money: S.feed.start_money, series: [], trades: [], checks: [], note: "", past: null, latest: null};
}
const lastDay = b => b.series.length ? b.series[b.series.length - 1][0] : null;
/* The estimate at current prices counts only if it is newer than the last finished day; right at the start it already holds the cost of setting up. */
const estimate = b => b.latest && (lastDay(b) ? Date.parse(b.latest.t) > ms(lastDay(b)) + DAY : Date.parse(b.latest.t) >= Date.parse(b.start)) ? b.latest : null;

function span() {                                   // first and last recorded day, and the chosen part of it
  const days = accounts().flatMap(a => { const b = book(a), e = estimate(b); return [b.series[0]?.[0], lastDay(b), b.series.length ? null : e?.t.slice(0, 10)]; }).filter(Boolean).sort();
  if (!days.length) return null;
  const first = days[0], last = days[days.length - 1];
  let from = first, to = last;
  if (S.range === "custom") { from = S.from || first; to = S.to || last; }
  else if (S.range !== "all") from = iso(ms(last) - (S.range - 1) * DAY);
  return {first, last, from: from < first ? first : from > last ? last : from, to: to > last ? last : to < first ? first : to};
}
function view(b, R) {                               // rebased to the close before the first chosen day
  if (!R) return null;
  const all = b.series, rows = all.filter(r => r[0] >= R.from && r[0] <= R.to), e = R.to === R.last && (rows.length || !all.length) ? estimate(b) : null;
  if (!rows.length && !e) return null;
  const i = rows.length ? all.indexOf(rows[0]) : 0, base = i ? all[i - 1][1] : b.money, p = v => 100 * (v / base - 1), end = rows[rows.length - 1];
  const t0 = i ? ms(rows[0][0]) : rows.length ? Math.max(Date.parse(b.start), ms(rows[0][0])) : Date.parse(b.start), value = end ? end[1] : e.value;
  return {points: [[t0, 0], ...rows.map(r => [ms(r[0]) + DAY, p(r[1])])], est: e && {t: Date.parse(e.t), pct: p(e.value), value: e.value}, value, profit: value - base, pct: p(value), day: end?.[0], from: rows[0]?.[0]};
}

/* ---------- cards ---------- */
function count(node, to, text) {                    // numbers glide to their new value
  const from = node._v ?? 0; node._v = to; cancelAnimationFrame(node._f);
  if (still.matches || from === to || document.hidden) { node.textContent = text(to); return; }
  const t0 = performance.now(), step = t => { const k = Math.min(1, Math.max(0, (t - t0) / 650)), e = 1 - (1 - k) ** 3; node.textContent = text(from + (to - from) * e); if (k < 1) node._f = requestAnimationFrame(step); };
  node._f = requestAnimationFrame(step);
}
function cards(R) {
  const box = $("cards"), C = candidates();
  if (box.children.length !== C.length) box.replaceChildren(...C.map((a, i) => el("article", {class: "card", style: `--c:${colourOf(a)};--i:${i}`},
    el("div", {class: "name"}, el("i", {class: "key"}), el("span")), el("div", {class: "sub about"}), el("div", {class: "pct"}), el("div", {class: "sub gain"}), el("div", {class: "val"}), el("div", {class: "sub what"}), el("div", {class: "sub foot"}), el("div", {class: "others"}))));
  C.forEach((a, i) => {
    const q = s => box.children[i].querySelector(s), b = book(a), v = view(b, R), p = q(".pct");
    q(".name span").textContent = a.name; q(".about").textContent = a.short || ""; q(".what").textContent = S.asset === "combined" ? "Portfolio value" : `${TITLE[S.asset]} account`;
    if (v) {
      p.className = "pct " + tone(v.pct); count(p, v.pct, pct); q(".gain").textContent = gain(v.profit); count(q(".val"), v.value, x => usd(x));
      q(".foot").textContent = v.day ? (b.status === "stopped" ? `Stopped. Last day ${dayText(v.day)}` : v.from === v.day ? dayText(v.day) : `${dayText(v.from, false)} to ${dayText(v.day)}`) + (v.est ? `. Now about ${usd(v.est.value)}` : "") : `Estimate at ${when(v.est.t).time}. The first day is not finished`;
    } else {
      const begun = b.series.length; cancelAnimationFrame(p._f); cancelAnimationFrame(q(".val")._f); p._v = 0; q(".val")._v = b.money;
      p.className = "pct none"; p.textContent = "—"; q(".gain").textContent = begun ? "No record in these dates" : "No result yet"; q(".val").textContent = begun || b.status === "none" ? "—" : usd(b.money);
      const w0 = when(b.start), d = Date.parse(b.start) % DAY ? `${w0.day}, ${w0.time}` : dayText(b.start.slice(0, 10)), past = Date.parse(b.start) < Date.now();
      q(".foot").textContent = begun ? "" : b.status === "none" ? "No such account yet" : b.status === "needs_approval" ? `Awaiting approval. Planned start ${d}` : b.status === "stopped" ? "Stopped" : past ? "Running. First result not in yet" : `Starts ${d}`;
    }
    q(".others").replaceChildren(...VIEWS.filter(x => x !== S.asset).map(x => { const o = view(book(a, x), R), c = o ? o.pct : null; return el("div", {}, el("span", {}, TITLE[x]), el("b", {class: tone(c)}, o ? pct(c) : "—"), el("span", {}, o ? usd(o.value, 0) : book(a, x).status === "none" || book(a, x).series.length ? "" : usd(book(a, x).money, 0))); }));
  });
  const P = period(), notes = S.asset === "combined" ? [] : C.map(a => [a.name, book(a).note]).filter(x => x[1]), same = new Set(notes.map(x => x[1])).size === 1;
  const why = P.end && Date.parse(P.end) < Date.now() ? "" : idle();
  $("scope").replaceChildren(el("span", {}, why + (P.note ? P.note + " " : "") + (S.asset === "combined" ? "Combined is the whole portfolio as designed, with its own split, reserves and risk rules."
    : `${TITLE[S.asset]} is a separate paper account of $10,000 for each strategy. It is not part of the combined portfolio, so the two single accounts do not add up to it.`)),
    ...(same ? [" " + notes[0][1]] : notes.length ? [el("details", {}, el("summary", {}, `What each ${TITLE[S.asset]} account holds`), list(notes))] : []), pastTable(C));
  $("period").hidden = periods().length < 2;
}

function idle() {                                    // says why the lines are flat while the rules hold neither market
  const a = benchmark(), all = a ? [a, a.runs?.early?.combined, a.runs?.official?.combined].filter(Boolean).flatMap(b => [...(b.trades || []), ...(b.checks || [])]) : [];
  const last = ["bitcoin", "gold"].map(k => all.filter(r => r.asset === k).sort((x, y) => Date.parse(y.t) - Date.parse(x.t))[0]);
  return last.every(r => r && r.after_pct === 0 && r.decision?.signal === 0) ? "Neither Bitcoin nor gold is in an uptrend, so the strategies are betting on neither right now and the lines stay almost flat. " : "";
}
function pastTable(C) {                              // simulated history: folded, named as such, never mixed with paper results
  const rows = C.map(a => [a, book(a).past]).filter(x => num(x[1]?.return_pct)); if (!rows.length) return "";
  const n = [...new Set(rows.map(x => x[1].note).filter(Boolean))];
  return el("details", {id: "past", open: S.past ? "" : null, ontoggle: e => { S.past = e.target.open; }}, el("summary", {}, `Simulated past results, ${TITLE[S.asset]}`), el("p", {}, "These come from testing the rules on old prices. They are not paper-trading results and do not predict the future." + (n.length === 1 ? " " + n[0] : "")),
    el("div", {class: "scroll"}, el("table", {}, el("thead", {}, el("tr", {}, ["Strategy", "Yearly return", "Largest fall", "Period"].map(x => el("th", {}, x)))), el("tbody", {}, rows.map(([a, p]) => el("tr", {}, el("td", {}, a.name), el("td", {}, sign(p.return_pct, 1) + "%"), el("td", {}, num(p.fall_pct) ? fix(Math.abs(p.fall_pct), 1) + "%" : ""), el("td", {}, p.period || "")))))));
}

/* ---------- graph ---------- */
const plot = {lines: [], key: "", frame: 0};
function ticks(lo, hi, n = 5) {
  const raw = (hi - lo) / n, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map(k => k * p).find(s => s >= raw * .999), out = [];
  for (let i = Math.ceil(lo / step - 1e-9); i * step <= hi + step * 1e-9; i++) out.push(i * step);
  return {out, d: Math.max(0, Math.min(4, -Math.floor(Math.log10(step) + 1e-9) + (step / p === 2.5 ? 1 : 0)))};
}
function chart(R, animate) {
  const box = $("plot"), on = accounts().filter(a => !S.off.has(a.id));
  const lines = on.map(a => ({a, v: view(book(a), R)})).filter(x => x.v).map(x => ({id: x.a.id, name: x.a.name, c: colourOf(x.a), pts: x.v.points.concat(x.v.est ? [[x.v.est.t, x.v.est.pct]] : []), est: !!x.v.est}));
  cancelAnimationFrame(plot.frame);
  if (!lines.length) {
    plot.lines = []; plot.key = "";
    const begun = !!R, start = Date.parse(period().start), d = start % DAY ? `${when(start).day}, ${when(start).time}` : dayText(iso(start));
    box.replaceChildren(el("div", {class: "empty"}, el("b", {}, begun ? (on.length ? "No results for this selection" : "Choose a strategy above") : start < Date.now() ? "The first results are not in yet" : `This period starts on ${d}`),
      el("span", {}, begun ? "Pick other dates or switch on another strategy." : "Each strategy begins with $10,000 of paper money. The graph fills in once there are results.")));
    box.setAttribute("aria-label", "Graph, no results to show"); return;
  }
  const all = lines.flatMap(l => l.pts.map(p => p[1])); let lo = Math.min(0, ...all), hi = Math.max(0, ...all);
  if (hi - lo < .1) { hi += .05; lo -= .05; } const pad = (hi - lo) * .08; lo -= lo < 0 ? pad : 0; hi += hi > 0 ? pad : 0;
  const x0 = Math.min(...lines.map(l => l.pts[0][0])), x1 = Math.max(x0 + 36e5, ...lines.map(l => l.pts[l.pts.length - 1][0]));
  const old = {lo: plot.lo, hi: plot.hi, lines: plot.lines}, key = `${x0} ${x1}`, same = key === plot.key;
  Object.assign(plot, {key, lines, x0, x1, lo, hi});
  box.setAttribute("aria-label", "Graph of profit and loss in percent. " + lines.map(l => `${l.name} ${pct(l.pts[l.pts.length - 1][1])}`).join(", ") + ". Use the arrow keys to read single days.");
  const go = animate && !still.matches && !document.hidden;
  if (!go) return draw(1, lo, hi, lines);
  const t0 = performance.now(), dur = same ? 480 : 900;
  const step = t => {
    const k = Math.min(1, Math.max(0, (t - t0) / dur)), e = 1 - (1 - k) ** 3, mix = (a, b) => a + (b - a) * e;
    if (same) draw(1, mix(old.lo, lo), mix(old.hi, hi), lines.map(l => { const o = old.lines.find(z => z.id === l.id && z.pts.length === l.pts.length); return {...l, fade: o ? 1 : e, pts: o ? l.pts.map((p, i) => [p[0], mix(o.pts[i][1], p[1])]) : l.pts}; }));
    else draw(e, lo, hi, lines);
    if (k < 1) plot.frame = requestAnimationFrame(step);
  };
  step(t0);
}
function draw(reveal, lo, hi, lines) {
  const box = $("plot"), W = box.clientWidth, H = box.clientHeight; if (!W) return;
  const T = ticks(lo, hi), L = 10 + 7.4 * Math.max(...T.out.map(t => sign(t, T.d).length + 1)), Rr = 10, top = 14, bot = 30;
  const X = t => L + (t - plot.x0) / (plot.x1 - plot.x0) * (W - L - Rr), Y = v => top + (hi - v) / (hi - lo) * (H - top - bot);
  plot.X = X; plot.Y = Y; plot.W = W; plot.H = H; plot.bot = bot; plot.top = top;
  const first = (Math.floor(plot.x0 / DAY) + 1) * DAY, days = Math.floor((plot.x1 - first) / DAY) + 1, n = Math.max(1, Math.min(days, Math.floor((W - L) / 105))), g = el(":g");
  for (const t of T.out) g.append(el(":line", {x1: L, x2: W - Rr, y1: Y(t), y2: Y(t), class: Math.abs(t) < 1e-9 ? "zero" : "gl"}), el(":text", {x: L - 8, y: Y(t) + 4, "text-anchor": "end"}, sign(t, T.d) + "%"));
  const every = Math.ceil(days / n), long = days > 330;
  for (let d = 0; d < days; d += every) {           // a day's label stands under that day's close
    const t = first + d * DAY, x = X(t); if (x > W - Rr + 1) break;
    const s = new Date(t - DAY).toLocaleDateString("en-GB", long ? {month: "short", year: "numeric", timeZone: "UTC"} : {day: "numeric", month: "short", timeZone: "UTC"});
    g.append(el(":text", {x: Math.min(x, W - Rr), y: H - 8, "text-anchor": x > W - 40 ? "end" : x < L + 20 ? "start" : "middle"}, s));
  }
  if (days < 1) for (const [t, x, anchor] of [[plot.x0, L, "start"], [plot.x1, W - Rr, "end"]]) g.append(el(":text", {x, y: H - 8, "text-anchor": anchor}, when(t).time));
  const clip = el(":clipPath", {id: "rv"}, el(":rect", {x: 0, y: -10, width: L + (W - L + 12) * reveal, height: H + 20})), body = el(":g", {"clip-path": "url(#rv)"});
  for (const l of [...lines].reverse()) {
    const end = l.pts[l.pts.length - 1];
    const path = (P, dash) => el(":path", {class: "ser", style: `stroke:${l.c}`, opacity: l.fade, "stroke-dasharray": dash, d: "M" + P.map(p => X(p[0]).toFixed(1) + " " + Y(p[1]).toFixed(1)).join("L")});
    if (l.est) body.append(path(l.pts.slice(-2), "2 5"));      // dotted: an estimate at current prices, not a finished day
    body.append(path(l.est ? l.pts.slice(0, -1) : l.pts),
      el(":circle", {class: "dot", cx: X(end[0]), cy: Y(end[1]), r: 4.5, style: `fill:${l.c}`, opacity: l.fade}));
  }
  box.replaceChildren(el(":svg", {"aria-hidden": "true"}, el(":defs", {}, clip), g, body, el(":g", {id: "hov"})), el("div", {class: "tip"}));
  if (plot.at != null) hover(plot.at);              // a redraw keeps the reading that was open
}
const stops = () => [...new Set(plot.lines.flatMap(l => l.pts.map(p => p[0])))].sort((a, b) => a - b);
function hover(t) {                                 // t: time under the pointer, or null
  const g = $("hov"), tip = $("plot").querySelector(".tip"); if (!g || !tip) return;
  if (t == null) { g.replaceChildren(); tip.style.opacity = 0; plot.at = null; return; }
  const snap = stops().reduce((a, b) => Math.abs(b - t) < Math.abs(a - t) ? b : a), x = plot.X(snap); plot.at = snap;
  const hit = plot.lines.map(l => ({l, p: l.pts.findLast(p => p[0] === snap)})).filter(h => h.p).sort((a, b) => b.p[1] - a.p[1]);
  g.replaceChildren(el(":line", {class: "cross", x1: x, x2: x, y1: plot.top, y2: plot.H - plot.bot}), ...hit.map(h => el(":circle", {class: "dot", cx: x, cy: plot.Y(h.p[1]), r: 5, style: `fill:${h.l.c}`})));
  tip.replaceChildren(snap === plot.x0 ? "Start" : snap % DAY ? `Estimate, ${when(snap).day}, ${when(snap).time}` : dayText(iso(snap - DAY)), ...hit.map(h => el("div", {style: `--c:${h.l.c}`}, el("i", {class: "key"}), el("b", {}, pct(h.p[1])), el("span", {}, h.l.name))));
  const w = tip.offsetWidth, left = x + 16 + w > plot.W ? x - 16 - w : x + 16; tip.style.transform = `translate(${Math.max(0, Math.min(left, plot.W - w))}px,${plot.top}px)`; tip.style.opacity = 1;
}
const under = e => { const b = $("plot").getBoundingClientRect(), a = plot.X(plot.x0), z = plot.X(plot.x1); return plot.x0 + (e.clientX - b.left - a) / (z - a) * (plot.x1 - plot.x0); };
$("plot").addEventListener("pointermove", e => plot.lines.length && hover(under(e)));
$("plot").addEventListener("pointerdown", e => plot.lines.length && hover(under(e)));
$("plot").addEventListener("pointerleave", () => hover(null));
$("plot").addEventListener("blur", () => hover(null));
$("plot").addEventListener("keydown", e => { const k = {ArrowLeft: -1, ArrowRight: 1}[e.key]; if (k && plot.lines.length) { e.preventDefault(); const Z = stops(), i = plot.at == null ? (k > 0 ? -1 : Z.length) : Z.indexOf(plot.at); hover(Z[Math.max(0, Math.min(Z.length - 1, i + k))]); } if (e.key === "Escape") hover(null); });

function table(R) {
  $("table").hidden = !S.table; $("plot").hidden = S.table; $("astable").textContent = S.table ? "Show as graph" : "Show as table"; $("astable").setAttribute("aria-pressed", S.table);
  if (!S.table) return;
  const L = accounts().filter(a => !S.off.has(a.id)).map(a => ({a, v: view(book(a), R)})).filter(x => x.v?.day), rows = new Map();
  L.forEach((x, i) => x.v.points.slice(1).forEach(p => { if (!rows.has(p[0])) rows.set(p[0], []); rows.get(p[0])[i] = p[1]; }));
  $("table").replaceChildren(L.length ? el("table", {}, el("thead", {}, el("tr", {}, el("th", {}, "Day"), L.map(x => el("th", {}, x.a.name)))),
    el("tbody", {}, [...rows].sort((a, b) => b[0] - a[0]).map(([t, v]) => el("tr", {}, el("td", {}, dayText(iso(t - DAY))), L.map((_, i) => el("td", {}, num(v[i]) ? pct(v[i]) : "")))))) : el("div", {class: "empty"}, "No finished days for this selection"));
}
function chips() {
  $("chips").replaceChildren(...accounts().filter(a => candidates().includes(a) || a === benchmark() || a.role === "shadow").map(a => el("button", {style: `--c:${colourOf(a)}`, "aria-pressed": String(!S.off.has(a.id)), "data-id": a.id,
    onclick: e => { S.off.has(a.id) ? S.off.delete(a.id) : S.off.add(a.id); e.currentTarget.setAttribute("aria-pressed", String(!S.off.has(a.id))); S.shown = PAGE; render(true); }},
    el("i", {class: "key"}), (a.name) + (a.role === "benchmark" ? " (benchmark)" : a.role === "shadow" ? " (shadow test)" : ""))));
}

/* ---------- trade history ---------- */
const when = t => { const d = new Date(t); return {day: d.toLocaleDateString("en-GB", {day: "numeric", month: "short", year: "numeric"}), time: d.toLocaleTimeString("en-GB", {hour: "2-digit", minute: "2-digit"})}; };
const utc = t => t ? new Date(t).toISOString().slice(0, 16).replace("T", " ") + " UTC" : "Not recorded";
const KIND = {quote: "Real bid or ask at that moment", close: "Market closing price", model: "Market price plus estimated slippage"};
const WORD = {signal: "Trend signal", trend_price: "Price the trend was measured at", price_seen: "Price the decision was based on", volatility_pct: "Yearly price swings", wished: "Size the rules asked for", held_before: "Size held before", held_after: "Size held after", below_200: "Below the 200-day average", brake: "Brake active", book: "Part of the strategy", reason: "Recorded reason", inputs_hash: "Fingerprint of the prices used", row_hash: "Fingerprint of the record"};
function said(k, v) {
  if (v === null || v === undefined || v === "") return "Not recorded";
  if (k === "signal") return v === true || v === 1 || v === "1" ? "Up" : v === false || v === 0 || v === "0" ? "No uptrend" : String(v);
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if ((k === "trend_price" || k === "price_seen") && num(v)) return usd(v);
  if (k === "volatility_pct" && num(v)) return fix(v, 1) + "%";
  if (["wished", "held_before", "held_after"].includes(k) && num(v)) return fix(100 * v, 1) + "% of this part";
  return typeof v === "object" ? JSON.stringify(v) : String(v);
}
const list = o => el("dl", {}, o.map(([k, v]) => el("div", {}, el("dt", {}, k), el("dd", {}, v))));
function source(a) {
  const s = (S.feed.sources || []).find(x => x.test === a.test); if (!s?.branch || !s.path) return null;
  return el("a", {href: `https://github.com/${REPO}/tree/${s.branch.split("/").map(encodeURIComponent).join("/")}/${s.path.split("/").map(encodeURIComponent).join("/")}`, target: "_blank", rel: "noopener"}, "Open the original record on GitHub");
}
function details(a, r) {
  const idle = r.side === "none", D = r.decision || {}, share = x => num(x) ? fix(x, 1) + "% of the account" : "Not recorded";
  return el("div", {class: "inner"},
    el("div", {class: "full"}, el("h3", {}, "Why"), el("p", {}, r.why || "No reason was recorded."), r.missed ? el("p", {class: "note"}, `${cap(r.missed)}.`) : null),
    el("div", {}, el("h3", {}, idle ? "Decision" : "Trade"), list([["Decision written down", r.logged ? utc(r.logged) : "Worked out afterwards from the fixed rules"], [idle ? "Decision time" : "Filled", utc(r.t)], ["Market", r.market || "Not recorded"], ["Where", r.where || "Not recorded"],
      ...(idle ? [] : [["Price source", KIND[r.price_kind] || r.price_kind || "Not recorded"], ["Quantity", num(r.units) ? Math.abs(r.units).toLocaleString("en-US", {maximumFractionDigits: 6}) : "Not recorded"], ["Trade value", usd(r.value)], ["Cost", usd(r.cost)], ["Profit taken", num(r.realised) ? gain(r.realised) : "None"]]),
      ["Size before", share(r.before_pct)], ["Size after", share(r.after_pct)]])),
    !r.decision ? el("div", {}, el("h3", {}, "Original decision record"), el("p", {class: "note"}, r.kind === "upkeep" ? "None. This is routine upkeep of the account, not a new decision about the market." : "None was saved for this trade.")) : el("div", {}, el("h3", {}, "Original decision record"), list(Object.keys({...WORD, ...D}).filter(k => k in D && !(k === "trend_price" && D[k] == null)).map(k => [WORD[k] || cap(k.replace(/_/g, " ")), said(k, D[k])]))),
    el("div", {class: "full"}, source(a)));
}
function trades(R) {
  const T = [], unfilled = r => !!r.missed && !r.units; let upkeep = 0; const both = {...R}; if (S.range === "custom") { both.from = S.from || "0"; both.to = S.to || "9"; } else if (S.range === "all" || !R) { both.from = "0"; both.to = "9"; } else both.to = "9";
  for (const a of accounts()) if (!S.off.has(a.id)) for (const r of [...book(a).trades, ...(S.idle ? book(a).checks : [])]) {
    const d = r.t.slice(0, 10); if (d < both.from || d > both.to) continue;
    if (r.kind === "upkeep") { upkeep++; if (!S.upkeep) continue; } T.push({a, r, k: [S.period, S.asset, a.id, r.id].join("/")});
  }
  T.sort((x, y) => Date.parse(y.r.t) - Date.parse(x.r.t));
  const n = T.filter(x => x.r.side !== "none" && !unfilled(x.r)).length; $("upkeepbox").hidden = !upkeep; $("upkeepn").textContent = upkeep === 1 ? "Include 1 routine reset or refill" : `Include ${fix(upkeep, 0)} routine resets and refills`; $("count").textContent = n === 1 ? "1 trade" : fix(n, 0) + " trades";
  if (!T.length) {
    const any = accounts().some(a => book(a).trades.length), last = accounts().flatMap(a => book(a).checks).sort((a, b) => Date.parse(b.t) - Date.parse(a.t))[0];
    $("trades").replaceChildren(el("div", {class: "empty"}, el("b", {}, any ? "No trades for this selection" : "No trades yet"), el("span", {}, any ? "Pick other dates, another market or another strategy." : last?.why ? `Latest decision: ${last.why}` : "Every paper trade will appear here with its time, place, price and reason."))); return;
  }
  $("trades").replaceChildren(...T.slice(0, S.shown).map(({a, r, k}) => {
    const w = when(r.t), idle = r.side === "none", open = S.open.has(k), id = "d-" + k.replace(/[^\w-]/g, "_"), more = el("div", {class: "more" + (open ? " open" : ""), id}, el("div", {}, open ? details(a, r) : null));
    const act = unfilled(r) ? "Missed order:" : idle ? "No trade" : cap(r.side);
    const b = el("button", {class: "row", "aria-expanded": String(open), "aria-controls": id, onclick: () => {
      const o = !S.open.has(k); o ? S.open.add(k) : S.open.delete(k); if (o && !more.firstChild.firstChild) { more.firstChild.append(details(a, r)); more.offsetHeight; } more.classList.toggle("open", o); b.setAttribute("aria-expanded", String(o)); }},
      el("span", {class: "when"}, el("b", {}, w.day), el("small", {}, w.time)),
      el("span", {class: "what", style: `--c:${colourOf(a)}`}, el("b", {}, `${act} ${idle || r.asset !== "other" ? cap(r.asset) : r.market || "other"}`), el("small", {class: "strat"}, el("i", {class: "key"}), a.name), el("small", {}, r.where || "")),
      el("span", {class: "price"}, el("b", {}, num(r.price) ? usd(r.price) : "No price"), idle ? null : el("small", {}, num(r.value) ? usd(r.value, 0) + " traded" : "")),
      el("span", {class: "why"}, r.why || ""), el("i", {class: "chev"}));
    return el("div", {class: "trade"}, b, more);
  }), T.length > S.shown ? el("button", {class: "wide", onclick: () => { S.shown += PAGE; render(false); }}, `Show more (${fix(T.length - S.shown, 0)} left)`) : "");
}

/* ---------- everything together ---------- */
function thumb(id) {
  const box = $(id); let t = box.querySelector(".thumb"); const b = box.querySelector("[aria-pressed=true]");
  if (!t) box.prepend(t = el("span", {class: "thumb"})); t.style.opacity = b ? 1 : 0; if (b) { t.style.width = b.offsetWidth + "px"; t.style.transform = `translateX(${b.offsetLeft}px)`; }
}
function press(id, v) { for (const b of $(id).querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.v === String(v))); thumb(id); }
const running = p => accounts().some(a => VIEWS.some(x => { const b = a.runs?.[p.id]?.[x]; return b?.series?.length || b?.latest; }) || p.id === "official" && a.series.length);
function render(animate) {
  if (!periods().some(p => p.id === S.period)) S.period = (periods().find(p => p.id === "official" && running(p)) || periods().find(running) || periods()[0]).id;
  const names = periods().map(p => p.id + p.name).join(); if ($("period")._n !== names) { $("period")._n = names; $("period").replaceChildren(...periods().map(p => el("button", {"data-v": p.id}, p.name))); }
  const R = span(); press("asset", S.asset); press("period", S.period); press("range", S.range);
  for (const k of ["from", "to"]) { const i = $(k); i.disabled = !R; if (R) { i.min = R.first; i.max = R.last; if (document.activeElement !== i) i.value = S.range === "custom" && S[k] || R[k]; } }
  cards(R); table(R); if (!S.table) chart(R, animate); trades(R);
}
function status() {
  const p = $("sync"), t = Date.parse(S.feed?.generated), h = (Date.now() - t) / 36e5; let text, c = "ok";
  if (!S.feed) { text = "The trading record can't be reached. Trying again soon"; c = "bad"; }
  else {
    const w = when(t); text = `Record updated ${w.day}, ${w.time}`;
    if (S.stale) { text = `Can't reach the record. Showing the copy from ${w.day}, ${w.time}`; c = "bad"; } else if (h > 30) { text = `No new record since ${w.day}, ${w.time}`; c = "bad"; }
  }
  p.className = c; p.querySelector("span").textContent = text;
}
async function learning(f) {                       // adds the learning version as one more line, off until it is switched on
  const runs = {}; let stamp = "";
  await Promise.all(Object.keys(LEARN).map(async p => {
    try {
      const r = await fetch(`${LEARNING(LEARN[p])}?t=${Math.floor(Date.now() / REFRESH)}`, {cache: "no-cache"}); if (!r.ok) return;
      const x = await r.json(); if (!VIEWS.every(k => Array.isArray(x[k]?.series))) return;
      runs[p] = Object.fromEntries(VIEWS.map(k => [k, {status: x.status, start: x.start, start_money: x.start_money, series: x[k].series}])); stamp += p + x.combined.last_day;
    } catch {}
  }));
  if (Object.keys(runs).length) f.accounts.push({id: "learning", role: "shadow", name: "Learning version", series: [], runs}); f.learned = stamp;
  return f;
}
const good = f => f && f.schema === "mint-feed/1" && f.example !== true && Array.isArray(f.accounts) && f.accounts.length && f.accounts.every(a => a.id && Array.isArray(a.series));
function take(f, stale) {
  const first = !S.feed, changed = first || f.generated !== S.feed.generated || f.learned !== S.feed.learned; S.stale = stale;
  if (changed) { S.feed = f; chips(); render(first); } status();
}
async function load() {
  try {
    const r = await fetch(`${FEED}?t=${Math.floor(Date.now() / REFRESH)}`, {cache: "no-cache"}); if (!r.ok) throw new Error("HTTP " + r.status);
    let f = await r.json(); if (!good(f)) throw new Error("unexpected format");
    f = await learning(f); take(f, false); try { localStorage.setItem(SAVED, JSON.stringify(f)); } catch {}
  } catch (e) {
    console.warn("MINT record:", e.message); let old = S.feed;
    if (!old) try { old = JSON.parse(localStorage.getItem(SAVED)); } catch {}
    if (good(old)) take(old, true); else { status(); if (!$("plot").children.length) for (const id of ["plot", "trades"]) $(id).replaceChildren(el("div", {class: "empty"}, "Nothing to show until the record can be read.")); }
  }
}
$("asset").addEventListener("click", e => { const v = e.target.dataset?.v; if (v && S.feed) { S.asset = v; S.shown = PAGE; render(true); } });
$("period").addEventListener("click", e => { const v = e.target.dataset?.v; if (v && S.feed) { Object.assign(S, {period: v, range: "all", shown: PAGE}); render(true); } });
$("range").addEventListener("click", e => { const v = e.target.dataset?.v; if (v && S.feed) { S.range = v; S.shown = PAGE; render(true); } });
for (const k of ["from", "to"]) $(k).addEventListener("change", () => {
  if (!$(k).value) return; const other = k === "from" ? "to" : "from"; S.range = "custom"; S[k] = $(k).value; S[other] = $(other).value || S[k];
  if (S.from > S.to) S[other] = S[k]; $(other).value = S[other]; S.shown = PAGE; render(true);
});
$("upkeep").addEventListener("change", e => { S.upkeep = e.target.checked; S.shown = PAGE; if (S.feed) render(false); });
$("idle").addEventListener("change", e => { S.idle = e.target.checked; S.shown = PAGE; if (S.feed) render(false); });
$("astable").addEventListener("click", () => { S.table = !S.table; if (S.feed) render(false); });
new ResizeObserver(() => { for (const k of ["asset", "period", "range"]) thumb(k); if (S.feed && !S.table && plot.lines.length) chart(span(), false); }).observe($("plot").parentElement);
document.fonts?.ready.then(() => { for (const k of ["asset", "period", "range"]) thumb(k); });
document.addEventListener("visibilitychange", () => { if (!document.hidden) load(); });
addEventListener("online", load); setInterval(load, REFRESH); load();
}
