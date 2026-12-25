// 法典批注 · 案头阅读法条、文书与政策的几样工具：
// 一张铺着纸的桌、一张可摆的纸页、页边批注、红印，以及红笔标记、文书改稿。
// 画面本身按题目现写，这里只带难写对的排版、标记和落印手感。
OilStyle.define({
  id: "legal-brief",
  signature: "mark",
  shared(K) {
    const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
    const easeOut = x => 1 - (1 - clamp(x)) ** 3;
    const easeInOut = x => { x = clamp(x); return x < .5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2; };
    // 落印：压下去略过一点，再稳稳停住。
    const press = x => { x = clamp(x); return x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.exp(-6.5 * x) * Math.cos(x * 7.2) * (1 - x ** 3); };
    const mix = (a, b, k) => a + (b - a) * k;
    const node = (parent, tag, css) => {
      const el = document.createElement(tag);
      if (css) Object.assign(el.style, css);
      if (parent) parent.appendChild(el);
      return el;
    };
    const rectOf = (target, root) => {
      const el = typeof target === "string" ? document.querySelector(target) : target;
      if (el && el.nodeType === 1) {
        const r = { x: 0, y: 0, w: el.offsetWidth, h: el.offsetHeight };
        let n = el;
        while (n && n !== root) { r.x += n.offsetLeft; r.y += n.offsetTop; n = n.offsetParent; }
        return r;
      }
      if (target && typeof target === "object") return { x: target.x || 0, y: target.y || 0, w: target.w || 0, h: target.h || 0 };
      return null;
    };
    return { clamp, easeOut, easeInOut, press, mix, node, rectOf };
  },
  parts: {
    // 案头的桌面、页眉与页脚。D.tick(fn) 让每样东西按 t 更新；页面最后只需 renderAt = t => D.render(t)。
    desk({ node }, host = document.body, opts = {}) {
      const { label = "法典批注", chapter = "", page = "", footnote = "示意画面", rightNote = "依据现行文本 · 个案请咨询执业律师" } = opts;
      const W = innerWidth, H = innerHeight, u = Math.min(W, H) / 1080;
      const css = document.createElement("style");
      css.textContent = `
.lb-root{position:absolute;inset:0;overflow:hidden;font-family:'PingFang SC','Hiragino Sans GB','Noto Sans SC','Microsoft YaHei',sans-serif;color:#1C2B3A;-webkit-font-smoothing:antialiased}
.lb-root *{box-sizing:border-box}
.lb-root .lb-desk{position:absolute;inset:0;background:radial-gradient(120% 90% at 18% 10%,rgba(255,251,240,.96),rgba(255,251,240,0) 62%),radial-gradient(90% 85% at 88% 92%,rgba(166,142,106,.34),rgba(166,142,106,0) 62%),linear-gradient(135deg,#E5DBC9 0%,#D9CEBA 52%,#CCC0AA 100%)}
.lb-root .lb-grain{position:absolute;inset:0;opacity:.34;background-image:repeating-linear-gradient(0deg,rgba(110,86,52,.055) 0 1px,rgba(110,86,52,0) 1px 5px),repeating-linear-gradient(90deg,rgba(110,86,52,.04) 0 1px,rgba(110,86,52,0) 1px 7px);mix-blend-mode:multiply}
.lb-root .lb-paper-body p{margin:0 0 .66em}
.lb-root .lb-paper-body p:last-child{margin-bottom:0}
.lb-root .lb-paper-body b{font-weight:900;color:#101A24}
.lb-root .lb-note-body p{margin:0 0 .18em}
.lb-root .lb-note-body p:last-child{margin-bottom:0}
`;
      document.head.appendChild(css);
      const el = node(host, "div", { position: "absolute", inset: "0", overflow: "hidden", fontFamily: "'PingFang SC','Hiragino Sans GB','Noto Sans SC','Microsoft YaHei',sans-serif", color: "#1C2B3A" });
      el.className = "lb-root";
      el.innerHTML = `<div class="lb-desk"></div><div class="lb-grain"></div>`;
      el.insertAdjacentHTML("beforeend", `
<div style="position:absolute;left:6.2%;top:4.2%;display:flex;align-items:center;gap:${16 * u}px;z-index:50">
  <i style="display:block;width:${5 * u}px;height:${42 * u}px;background:#B23A2E;border-radius:2px"></i>
  <span style="font-family:'Songti SC','STSong','Noto Serif SC',serif;font-weight:700;font-size:${25 * u}px;letter-spacing:.22em;color:#1C2B3A">${label}</span>
  ${chapter ? `<span class="lb-chapter" style="margin-left:${12 * u}px;font-size:${21 * u}px;font-weight:500;letter-spacing:.08em;color:#6A6A63">${chapter}</span>` : ""}
</div>
${page ? `<div class="lb-page" style="position:absolute;right:6.2%;top:4.6%;z-index:50;font-size:${20 * u}px;font-weight:500;letter-spacing:.1em;color:#6A6A63;font-variant-numeric:tabular-nums">${page}</div>` : ""}
<div style="position:absolute;left:6.2%;right:6.2%;bottom:3.1%;display:flex;justify-content:space-between;gap:${24 * u}px;z-index:50;font-size:${19 * u}px;font-weight:500;letter-spacing:.05em;color:#6E6658">
  <span>${footnote}</span><span>${rightNote}</span>
</div>`);
      const tasks = [];
      const D = { el, host, W, H, u, tick(fn) { tasks.push(fn); return D; }, render(t) { for (const fn of tasks) fn(t); } };
      return D;
    },

    // 一张纸页：法条、政策原文、合同或起诉状。位置与宽高都写一屏的比例（0 到 1）。
    paper({ clamp, easeOut, node, mix }, D, opts = {}) {
      const { x = .09, y = .13, w = .60, h = .70, kind = "法条", title = "", subtitle = "", source = "", body = "",
        t = 0, tilt = 0, from = "bottom", dur = .62, pageNote = "", tone = "paper" } = opts;
      const { W, H, u } = D;
      const bg = tone === "dark" ? "#1E2A35" : "#FCF8EF";
      const ink = tone === "dark" ? "#F2EADB" : "#1C2B3A";
      const wrap = node(D.el, "div", { position: "absolute", left: `${x * W}px`, top: `${y * H}px`, width: `${w * W}px`, height: `${h * H}px`, zIndex: 10, transformOrigin: "50% 62%" });
      const sheet = node(wrap, "div", { position: "absolute", inset: "0", background: bg, border: "1px solid #D8CDB8", borderRadius: `${3 * u}px`, boxShadow: "0 28px 64px rgba(74,52,24,.22), 0 3px 10px rgba(74,52,24,.10)", overflow: "hidden" });
      node(sheet, "i", { position: "absolute", left: `${40 * u}px`, top: "0", bottom: "0", width: "1px", background: "rgba(178,58,46,.20)" });
      const content = node(sheet, "div", { position: "absolute", inset: "0", padding: `${42 * u}px ${60 * u}px ${58 * u}px ${70 * u}px`, display: "flex", flexDirection: "column" });
      const head = node(content, "div");
      if (kind) head.insertAdjacentHTML("beforeend", `<span style="display:inline-block;font-size:${19 * u}px;font-weight:600;letter-spacing:.16em;color:#B23A2E;border:1px solid rgba(178,58,46,.45);border-radius:${2 * u}px;padding:${4 * u}px ${13 * u}px;line-height:1.1">${kind}</span>`);
      if (title) head.insertAdjacentHTML("beforeend", `<div style="margin-top:${22 * u}px;font-family:'Songti SC','STSong','Noto Serif SC',serif;font-weight:700;font-size:${Math.round(44 * u)}px;line-height:1.28;letter-spacing:.01em;color:${tone === "dark" ? "#F6EFE1" : "#16232F"}">${title}</div>`);
      if (subtitle) head.insertAdjacentHTML("beforeend", `<div style="margin-top:${10 * u}px;font-size:${Math.round(23 * u)}px;line-height:1.4;color:${tone === "dark" ? "#B9B1A2" : "#6A6A63"};letter-spacing:.03em">${subtitle}</div>`);
      head.insertAdjacentHTML("beforeend", `<div style="margin-top:${26 * u}px;height:${2.5 * u}px;background:${tone === "dark" ? "#D8CBB4" : "#1C2B3A"};opacity:.88"></div><div style="margin-top:${5 * u}px;height:1px;background:${tone === "dark" ? "#D8CBB4" : "#1C2B3A"};opacity:.35"></div>`);
      const bodyEl = node(content, "div", { marginTop: `${32 * u}px`, fontFamily: "'Songti SC','STSong','Noto Serif SC',serif", fontSize: `${Math.round(33 * u)}px`, fontWeight: 600, lineHeight: 1.86, color: ink, letterSpacing: ".01em", flex: "1 1 auto", overflow: "hidden" });
      bodyEl.className = "lb-paper-body";
      bodyEl.innerHTML = body;
      if (source || pageNote) {
        const foot = node(content, "div", { marginTop: `${10 * u}px`, display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: `${16 * u}px`, fontSize: `${18 * u}px`, color: tone === "dark" ? "#A9A091" : "#767065", letterSpacing: ".02em" });
        foot.innerHTML = `<span>${source}</span><span>${pageNote}</span>`;
      }
      D.tick(tt => {
        const k = easeOut((tt - t) / dur);
        const dx = from === "left" ? (1 - k) * -70 * u : from === "right" ? (1 - k) * 70 * u : 0;
        const dy = from === "bottom" ? (1 - k) * 54 * u : 0;
        wrap.style.opacity = k;
        wrap.style.transform = `translate3d(${dx}px,${dy}px,0) rotate(${tilt}deg) scale(${mix(.985, 1, k)})`;
      });
      return { el: wrap, wrap, sheet, body: bodyEl, t, land: t + dur, W: w * W, H: h * H };
    },

    // 页边批注：红边纸签或黄色便签，用楷体说人话、写依据。
    note({ easeOut, mix, node }, D, opts = {}) {
      const { text = "", x = .72, y = .24, w = .21, t = 0, label = "批注", tone = "pen", tilt = 1.6, size = 33, dur = .5 } = opts;
      const { W, H, u } = D;
      const bg = tone === "marker" ? "#FBE8A8" : "#FFFBF0";
      const edge = tone === "marker" ? "#9A7420" : "#B23A2E";
      const wrap = node(D.el, "div", { position: "absolute", left: `${x * W}px`, top: `${y * H}px`, width: `${w * W}px`, zIndex: 20, transformOrigin: "0 0" });
      const card = node(wrap, "div", { position: "relative", background: bg, border: `1px solid ${tone === "marker" ? "rgba(154,116,32,.35)" : "rgba(160,144,112,.48)"}`, borderLeft: `${5 * u}px solid ${edge}`, borderRadius: `${3 * u}px`, padding: `${22 * u}px ${24 * u}px ${24 * u}px ${26 * u}px`, boxShadow: "0 16px 36px rgba(74,52,24,.18)" });
      if (label) card.insertAdjacentHTML("beforeend", `<div style="font-size:${18 * u}px;font-weight:700;letter-spacing:.18em;color:${edge};margin-bottom:${10 * u}px">${label}</div>`);
      const body = node(card, "div", { fontFamily: "'Kaiti SC','STKaiti','KaiTi','Songti SC',serif", fontWeight: 600, fontSize: `${Math.round(size * u)}px`, lineHeight: 1.62, color: "#1F2A34", letterSpacing: ".01em" });
      body.className = "lb-note-body";
      body.innerHTML = text;
      D.tick(tt => {
        const k = easeOut((tt - t) / dur);
        wrap.style.opacity = k;
        wrap.style.transform = `translate3d(0,${(1 - k) * 28 * u}px,0) rotate(${tilt * (.7 + .3 * k)}deg) scale(${mix(.94, 1, k)})`;
      });
      return { el: wrap, body, t, land: t + dur };
    },

    // 红印：落款、核对、风险提示。方印压在纸上。
    stamp({ clamp, easeOut, press, mix, node }, D, opts = {}) {
      const { text = "已核对", sub = "", x = .84, y = .72, t = 0, rot = -7, size = .17, color = "#B23A2E" } = opts;
      const { W, H, u } = D;
      const edge = Math.min(W, H);
      const w = size * edge;
      const wrap = node(D.el, "div", { position: "absolute", left: `${x * W}px`, top: `${y * H}px`, zIndex: 40, mixBlendMode: "multiply", transformOrigin: "50% 50%" });
      const box = node(wrap, "div", { display: "inline-block", color, border: `${4 * u}px solid ${color}`, borderRadius: `${8 * u}px`, padding: `${10 * u}px ${Math.max(20 * u, w * .14)}px`, boxShadow: `inset 0 0 0 ${1.5 * u}px ${color}`, textAlign: "center", transformOrigin: "50% 50%" });
      box.innerHTML = `<div style="font-family:'Songti SC','STSong','Noto Serif SC',serif;font-weight:900;font-size:${Math.round(w * .27)}px;line-height:1.15;letter-spacing:.12em;white-space:nowrap">${text}</div>` + (sub ? `<div style="margin-top:${4 * u}px;font-size:${Math.round(w * .095)}px;font-weight:600;letter-spacing:.08em;opacity:.9">${sub}</div>` : "");
      D.tick(tt => {
        const p = clamp((tt - t) / .22);
        wrap.style.opacity = Math.min(1, p * 2.2) * .92;
        wrap.style.transform = `translate(-50%,-50%) rotate(${rot * (.8 + .2 * easeOut(p))}deg) scale(${mix(1.42, 1, press(p))})`;
      });
      return { el: wrap, t, land: t + .22 };
    },

    // 文书改稿：原文（划掉）→ 建议改为（高亮）→ 依据/理由。
    redline({ clamp, easeOut, easeInOut, node, mix }, D, opts = {}) {
      const { x = .56, y = .18, w = .36, before = "", after = "", why = "", t = 0, labelOld = "原文", labelNew = "建议改为", title = "文书修改" } = opts;
      const { W, H, u } = D;
      const wrap = node(D.el, "div", { position: "absolute", left: `${x * W}px`, top: `${y * H}px`, width: `${w * W}px`, zIndex: 20, background: "#FFFDF7", border: "1px solid #D8CDB8", borderLeft: `${6 * u}px solid #B23A2E`, borderRadius: `${3 * u}px`, boxShadow: "0 22px 52px rgba(74,52,24,.20)", padding: `${30 * u}px ${34 * u}px ${32 * u}px ${36 * u}px` });
      wrap.insertAdjacentHTML("beforeend", `
<div style="font-size:${19 * u}px;font-weight:700;letter-spacing:.18em;color:#B23A2E">${title}</div>
<div style="margin-top:${22 * u}px;font-size:${18 * u}px;font-weight:600;letter-spacing:.1em;color:#767065">${labelOld}</div>
<div class="lb-old" style="position:relative;margin-top:${8 * u}px;font-family:'Songti SC','STSong','Noto Serif SC',serif;font-weight:600;font-size:${Math.round(31 * u)}px;line-height:1.8;color:#56616B;display:inline-block">${before}<i class="lb-strike" style="position:absolute;left:${-4 * u}px;right:${-4 * u}px;top:50%;height:${3.5 * u}px;margin-top:${-1.75 * u}px;background:#B23A2E;border-radius:${2 * u}px;transform-origin:0 50%;transform:scaleX(0)"></i></div>
<div style="margin-top:${16 * u}px;display:flex;align-items:center;gap:${10 * u}px;font-size:${18 * u}px;font-weight:600;letter-spacing:.1em;color:#B23A2E"><span style="font-size:${22 * u}px;line-height:1">↓</span><span>${labelNew}</span></div>
<div class="lb-new" style="margin-top:${8 * u}px">
  <span class="lb-hl" style="background-image:linear-gradient(180deg,transparent 56%,rgba(242,193,78,.72) 56%);background-repeat:no-repeat;background-size:0% 100%;font-family:'Songti SC','STSong','Noto Serif SC',serif;font-weight:700;font-size:${Math.round(31 * u)}px;line-height:1.8;color:#14212C">${after}</span>
</div>
<div class="lb-why" style="margin-top:${20 * u}px;padding-top:${14 * u}px;border-top:1px dashed rgba(118,112,101,.45);font-size:${22 * u}px;line-height:1.55;color:#5E665F"><b style="color:#B23A2E;font-weight:700">依据 / 理由</b>　${why}</div>`);
      const strikeEl = wrap.querySelector(".lb-strike"), newEl = wrap.querySelector(".lb-new"), hlEl = wrap.querySelector(".lb-hl"), whyEl = wrap.querySelector(".lb-why");
      D.tick(tt => {
        const k0 = easeOut((tt - t) / .38);
        wrap.style.opacity = k0;
        wrap.style.transform = `translate3d(0,${(1 - k0) * 30 * u}px,0)`;
        const k1 = easeInOut((tt - t - .45) / .5);
        strikeEl.style.transform = `scaleX(${k1})`;
        const k2 = easeOut((tt - t - .95) / .32);
        newEl.style.opacity = k2;
        newEl.style.transform = `translateY(${(1 - k2) * 12 * u}px)`;
        const k3 = easeOut((tt - t - 1.02) / .5);
        hlEl.style.backgroundSize = `${k3 * 100}% 100%`;
        const k4 = easeOut((tt - t - 1.28) / .34);
        whyEl.style.opacity = k4;
        whyEl.style.transform = `translateY(${(1 - k4) * 8 * u}px)`;
      });
      return { el: wrap, t, land: t + .38, done: t + 1.62 };
    }
  },
  moves: {
    // 红笔在字下划一道、给一句重点铺黄、或在原文上划掉。target 写选择器、元素，或 {x,y,w,h}。
    mark({ clamp, easeOut, easeInOut, node, rectOf, mix }, D, opts = {}) {
      const { target, t = 0, dur = .6, kind = "underline", pad = 6, thickness = 4 } = opts;
      const { u } = D;
      const r = rectOf(target, D.el);
      if (!r) throw Error("S.mark 找不到要标记的文字");
      const p = pad * u, start = t, end = t + dur;
      if (kind === "highlight") {
        const c = opts.color || "#F2C14E";
        const m = 8 * u;
        const hl = node(D.el, "div", { position: "absolute", left: `${r.x - m}px`, top: `${r.y + r.h * .12}px`, width: `${r.w + 2 * m}px`, height: `${r.h * .78}px`, background: c, borderRadius: `${4 * u}px`, opacity: ".62", mixBlendMode: "multiply", transformOrigin: "0 50%", zIndex: 24, pointerEvents: "none", transform: "scaleX(0)" });
        D.tick(tt => { hl.style.transform = `scaleX(${clamp(easeOut((tt - start) / dur))})`; });
        return { el: hl, t: start, land: end, kind };
      }
      const stroke = opts.color || "#B23A2E";
      const w = r.w + 2 * p, h = 24 * u, x0 = p, x1 = p + r.w, y = h / 2;
      const d = `M ${x0} ${y} C ${mix(x0, x1, .32)} ${y - 4.5 * u} ${mix(x0, x1, .66)} ${y + 4 * u} ${x1} ${y - 1.5 * u}`;
      const left = r.x - p;
      const top = kind === "strike" ? r.y + r.h / 2 - y : r.y + r.h - 13 * u;
      const ns = "http://www.w3.org/2000/svg";
      const svg = document.createElementNS(ns, "svg");
      svg.setAttribute("width", w); svg.setAttribute("height", h); svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
      svg.style.cssText = `position:absolute;left:${left}px;top:${top}px;overflow:visible;z-index:26;pointer-events:none`;
      const path = document.createElementNS(ns, "path");
      path.setAttribute("d", d); path.setAttribute("fill", "none"); path.setAttribute("stroke", stroke);
      path.setAttribute("stroke-width", kind === "strike" ? thickness * .9 : thickness);
      path.setAttribute("stroke-linecap", "round"); path.setAttribute("pathLength", "1");
      path.setAttribute("stroke-dasharray", "1"); path.setAttribute("stroke-dashoffset", "1");
      svg.appendChild(path);
      D.el.appendChild(svg);
      D.tick(tt => { path.setAttribute("stroke-dashoffset", String(1 - easeInOut((tt - start) / dur))); });
      return { el: svg, t: start, land: end, kind };
    }
  }
});
