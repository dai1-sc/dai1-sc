"use strict";
/* 大型表示：競技を自動で切り替えながら、リーグの様子と決勝・3位決定戦に進むクラスを映す */
(function () {
  const $ = s => document.querySelector(s);
  const Q = new URLSearchParams(location.search);
  const DEMO = Q.get("demo");                                   // ?demo=1 / ?demo=full … サンプル表示
  const ROTATE = Math.max(5, Number(Q.get("sec")) || CONFIG.ROTATE_SEC || 20);
  const REFRESH = Math.max(10, CONFIG.REFRESH_SEC || 30);
  const nm = c => c + "組";
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const hhmm = t => (t ? new Date(t).toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" }) : "–");

  /* ---------- 表示する競技 ---------- */
  let views = (CONFIG.VIEWS || []).filter(v => v.enabled !== false);
  if (Q.get("only")) { const ids = Q.get("only").split(","); views = views.filter(v => ids.includes(v.id)); }
  if (Q.get("group")) views = views.filter(v => (v.group || "") === Q.get("group"));
  const ITEMS = views.map((V, i) => {
    try { return { V, i, M: SigCore.createModel(V) }; } catch (e) { return { V, i, err: e.message || String(e) }; }
  });

  /* ---------- データ（競技ごと。通信できないときは最後に取れた内容を使う） ---------- */
  const ST = {};
  const cacheKey = V => "sig_cache_" + V.id;
  function loadCache(V) {
    if (DEMO) return null;
    try { const j = JSON.parse(localStorage.getItem(cacheKey(V))); return j && j.raw ? j : null; } catch (e) { return null; }
  }
  function saveCache(V, raw) {
    if (DEMO) return;
    try { localStorage.setItem(cacheKey(V), JSON.stringify({ raw, at: Date.now() })); } catch (e) { /* 無視 */ }
  }
  ITEMS.forEach(it => {
    const c = loadCache(it.V);
    ST[it.V.id] = { raw: c ? c.raw : null, updated: c ? c.at : 0, fetchedAt: 0, error: null, busy: false };
  });

  async function pull(it) {
    const V = it.V, s = ST[V.id];
    if (s.busy) return;
    s.busy = true;
    s.fetchedAt = Date.now();       // 失敗しても、すぐには繰り返さない
    try {
      let raw;
      if (DEMO) {
        raw = SigDemo.make(it.M, it.i, DEMO);
      } else {
        const base = V.api || CONFIG.API_URL;
        if (!base) throw new Error("config.js の API_URL が未設定です");
        const url = base + "?action=all&t=" + Date.now() + (V.sport && V.sport !== "dodgeball" ? "&sport=" + encodeURIComponent(V.sport) : "");
        const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 10000);
        try {
          const res = await fetch(url, { signal: ctl.signal });
          if (!res.ok) throw new Error("通信エラー");
          const d = await res.json();
          if (!d || !Array.isArray(d.results)) throw new Error("データの形式が違います");
          raw = { results: d.results, overrides: d.overrides || {} };
        } finally { clearTimeout(t); }
      }
      s.raw = raw; s.updated = Date.now(); s.error = null;
      saveCache(V, raw);
    } catch (e) {
      s.error = e && e.name === "AbortError" ? "応答がありません" : (e && e.message) || "通信できません";
    }
    s.busy = false;
  }
  function refreshIfStale(it) {
    const s = ST[it.V.id];
    if (!it.M || s.busy || Date.now() - s.fetchedAt < REFRESH * 1000) return;
    pull(it).then(() => { if (ITEMS[idx] === it) paint(); });
  }

  /* ---------- リーグの図（五角形・四角形・三角形など） ---------- */
  function leagueSVG(M, ld, recs) {
    const L = ld.L, n = L.classes.length, ang = Number.isFinite(L.startAngle) ? L.startAngle : -90;
    const R = 165, cx = 220, cy = n === 3 ? 238 : 205, f = v => v.toFixed(1);
    const pts = L.classes.map((c, i) => {
      const a = (ang + (360 / n) * i) * Math.PI / 180;
      return { c, x: cx + R * Math.cos(a), y: cy + R * Math.sin(a) };
    });
    const by = {}, kind = {};
    pts.forEach(p => { by[p.c] = p; });
    ld.rows.forEach(r => { kind[r.c] = r.label ? r.label.kind : ""; });
    let lines = "", marks = "";
    M.LM[L.id].forEach(m => {
      const p = by[m.a], q = by[m.b], rec = recs[m.id];
      const at = t => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
      lines += `<line class="edge${rec ? " played" : ""}" x1="${f(p.x)}" y1="${f(p.y)}" x2="${f(q.x)}" y2="${f(q.y)}"/>`;
      const mid = at(0.5);
      if (rec) {
        const o = M.outcome(rec), a1 = at(0.27), a2 = at(0.73);
        const mk = win => (o === "D" ? ["△", "d"] : win ? ["○", "w"] : ["●", "l"]);
        const [mp, cp] = mk(o === "A"), [mq, cq] = mk(o === "B");
        marks += `<text class="mk ${cp}" x="${f(a1.x)}" y="${f(a1.y)}" text-anchor="middle" dominant-baseline="central">${mp}</text>
          <text class="mk ${cq}" x="${f(a2.x)}" y="${f(a2.y)}" text-anchor="middle" dominant-baseline="central">${mq}</text>
          <text class="sc" x="${f(mid.x)}" y="${f(mid.y)}" text-anchor="middle" dominant-baseline="central">${rec.sa}-${rec.sb}</text>`;
      } else {
        marks += `<text class="sc none" x="${f(mid.x)}" y="${f(mid.y)}" text-anchor="middle" dominant-baseline="central">未</text>`;
      }
    });
    const verts = pts.map(v => {
      const k = kind[v.c] || "";
      return `<circle class="vc ${k}" cx="${f(v.x)}" cy="${f(v.y)}" r="30"/>
        <text class="vt ${k}" x="${f(v.x)}" y="${f(v.y)}" text-anchor="middle" dominant-baseline="central">${nm(v.c)}</text>`;
    }).join("");
    return `<svg class="diagram" viewBox="0 0 440 400" role="img" aria-label="${esc(L.name)}の対戦図">${lines}${marks}${verts}</svg>`;
  }

  /* ---------- 順位表 ---------- */
  function tableHTML(M, ld) {
    const dr = !!M.V.draw, st = ld.st;
    const rows = ld.rows.map(r => {
      const k = r.label ? r.label.kind : "";
      const rank = st.done === 0 ? "–" : r.tie ? `${r.rank}<small>同率</small>` : r.rank;
      const rec = r.p ? `${r.w}勝${dr ? r.d + "分" : ""}${r.l}敗` : "–";
      const pill = r.label ? `<span class="pill ${k}">${esc(r.label.text)}</span>` : "";
      return `<tr class="${k}"><td class="rk">${rank}</td><td class="cl">${nm(r.c)}</td><td>${rec}</td>
        <td class="df r">${r.p ? SigCore.sgn(r.diff) : "–"}</td><td>${pill}</td></tr>`;
    }).join("");
    return `<table><thead><tr><th>順位</th><th>組</th><th>勝敗</th><th class="r">得失点差</th><th>状況</th></tr></thead><tbody>${rows}</tbody></table>`;
  }

  /* ---------- 決勝・3位決定戦 ---------- */
  function koCard(k) {
    const side = (c, pc, src) => c ? `<span class="n">${nm(c)}</span>`
      : pc ? `<span class="n prov">${nm(pc)}<small>暫定</small></span>`
      : `<span class="n pend">${esc(src)}</span>`;
    const rec = k.rec, win = k.winner;
    const note = rec ? (rec.sa === rec.sb ? `<div class="note">同点のため${nm(win)}がPK戦（延長）で勝ち</div>` : "")
      : k.stale ? '<div class="stale">リーグ戦の修正で対戦カードが変わりました。結果を入力し直してください。</div>' : "";
    const row = (c, pc, src, sc, isWin) => `<div class="kr${isWin ? " w" : ""}">${side(c, pc, src)}<span class="sc2">${rec ? sc : ""}</span></div>`;
    return `<div class="kc"><h3>${k.name}</h3><div class="src">${esc(k.aSrc)} ／ ${esc(k.bSrc)}</div>
      ${row(k.a, k.pa, k.aSrc, rec ? rec.sa : "", win && win === k.a)}
      ${row(k.b, k.pb, k.bSrc, rec ? rec.sb : "", win && win === k.b)}${note}</div>`;
  }
  function koHTML(d) {
    const p = d.podium;
    const podium = p ? `<div class="podium"><div><small>優勝</small>${nm(p.first)}</div><div><small>準優勝</small>${nm(p.second)}</div>
      <div><small>3位</small>${nm(p.third)}</div><div><small>4位</small>${nm(p.fourth)}</div></div>` : "";
    return `<aside class="ko"><h2>決勝・3位決定戦</h2>${d.ko.map(koCard).join("")}${podium}</aside>`;
  }

  function slideHTML(it, d) {
    const leagues = d.leagues.map(ld => `<section class="league"><h2>${esc(ld.L.name)}</h2>
      <span class="sub">${ld.st.total}試合中 ${ld.st.done}試合 終了${ld.st.complete ? "（全試合終了）" : ""}</span>
      ${leagueSVG(it.M, ld, d.recs)}${tableHTML(it.M, ld)}</section>`).join("");
    return leagues + koHTML(d);
  }
  const msg = t => `<div class="msg">${esc(t)}</div>`;

  /* ---------- 画面の描き替え ---------- */
  let idx = 0;
  function paint() {
    const it = ITEMS[idx], s = ST[it.V.id];
    $("#ev").textContent = (CONFIG.EVENT || "") + (it.V.group ? "　" + it.V.group : "");
    $("#ttl").textContent = it.V.title;
    document.title = it.V.title + " | " + (CONFIG.EVENT || "");
    $("#tabs").innerHTML = ITEMS.length > 1
      ? ITEMS.map((x, i) => `<span class="tab${i === idx ? " on" : ""}">${esc(x.V.short || x.V.title)}</span>`).join("") : "";
    let body, meta = "";
    if (it.err) body = msg("設定に問題があります：" + it.err);
    else if (!s.raw) body = msg(s.error ? "データを取得できません（" + s.error + "）" : "データを読み込み中…");
    else {
      try {
        const d = it.M.compute(s.raw);
        body = slideHTML(it, d);
        meta = `<span>リーグ戦 ${d.progress.league.done}/${d.progress.league.total}試合 終了</span><span>決勝・3位決定戦 ${d.progress.ko.done}/${d.progress.ko.total}試合 終了</span>`;
      } catch (e) { body = msg("表示できません：" + (e.message || e)); }
    }
    const slide = $("#slide");
    slide.style.setProperty("--n", it.M ? it.M.LEAGUES.length : 2);
    slide.innerHTML = body;
    $("#meta").innerHTML = meta;
    status();
  }
  function status() {
    const it = ITEMS[idx], s = ST[it.V.id];
    let h = "";
    if (DEMO) h += "<b>サンプル表示（本物のデータではありません）</b>";
    if (it.M && it.M.warn.length) h += `<span><b>設定の注意：${esc(it.M.warn[0])}</b></span>`;
    if (s.error && s.raw) h += `<span><b>通信できません。${hhmm(s.updated)}の内容を表示しています</b></span>`;
    else if (s.updated) h += `<span>最終更新 ${hhmm(s.updated)}</span>`;
    if (paused) h += "<span><b>一時停止中</b></span>";
    h += `<span>現在 ${hhmm(Date.now())}</span>`;
    $("#status").innerHTML = h;
  }

  /* ---------- 自動切り替え ---------- */
  let timer = null, paused = false;
  function restartBar() {
    const f = $("#barfill");
    f.style.transition = "none"; f.style.width = "0";
    void f.offsetWidth;
    if (paused || ITEMS.length < 2) return;
    f.style.transition = `width ${ROTATE}s linear`; f.style.width = "100%";
  }
  function go(i) {
    clearTimeout(timer);
    idx = (i + ITEMS.length) % ITEMS.length;
    const slide = $("#slide");
    slide.classList.add("fade");
    setTimeout(() => { paint(); slide.classList.remove("fade"); restartBar(); }, 300);
    refreshIfStale(ITEMS[idx]);
    if (!paused && ITEMS.length > 1) timer = setTimeout(() => go(idx + 1), ROTATE * 1000);
  }
  function togglePause() {
    paused = !paused;
    if (paused) {
      clearTimeout(timer);
      const f = $("#barfill"), w = getComputedStyle(f).width;
      f.style.transition = "none"; f.style.width = w;
      status();
    } else go(idx);
  }

  /* ---------- 画面まわり（拡大縮小・全画面・スリープ防止・マウス） ---------- */
  function fit() { $("#stage").style.setProperty("--s", Math.min(innerWidth / 1920, innerHeight / 1080)); }
  addEventListener("resize", fit); fit();

  const fullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
  };
  document.addEventListener("click", () => { if (!document.fullscreenElement && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {}); });
  document.addEventListener("keydown", e => {
    if (e.key === "ArrowRight") go(idx + 1);
    else if (e.key === "ArrowLeft") go(idx - 1);
    else if (e.key === " ") { e.preventDefault(); togglePause(); }
    else if (e.key === "f" || e.key === "F") fullscreen();
    else if (e.key === "r" || e.key === "R") location.reload();
  });

  let idleT = null;
  const wake = () => { document.body.classList.remove("idle"); clearTimeout(idleT); idleT = setTimeout(() => document.body.classList.add("idle"), 3000); };
  document.addEventListener("mousemove", wake); wake();

  // 画面が暗くならないようにする（対応しているブラウザのみ）
  async function keepAwake() { try { if ("wakeLock" in navigator && !document.hidden) await navigator.wakeLock.request("screen"); } catch (e) { /* 無視 */ } }
  document.addEventListener("visibilitychange", keepAwake); keepAwake();

  /* ---------- 起動 ---------- */
  if (!ITEMS.length) {
    $("#ttl").textContent = "表示する競技がありません";
    $("#slide").innerHTML = msg("config.js の VIEWS を確認してください（?only= や ?group= の指定が合っているかも確認してください）");
    return;
  }
  if ("serviceWorker" in navigator && /^https?:/.test(location.protocol) && !DEMO) navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).catch(() => {});

  paint();
  go(0);
  ITEMS.forEach(it => { if (it.M) pull(it).then(() => { if (ITEMS[idx] === it) paint(); }); });
  setInterval(() => refreshIfStale(ITEMS[idx]), 5000);   // 一時停止中・1競技だけのときも、データは取り直す
  setInterval(status, 1000);                                // 時計（動いている印）

  // 1時間ごとに、通信できれば読み込み直す（放置しても最新のサイトに入れ替わる）
  setInterval(() => {
    fetch(location.pathname + "?_=" + Date.now(), { cache: "no-store" }).then(r => { if (r.ok) location.reload(); }).catch(() => {});
  }, 60 * 60 * 1000);
})();
