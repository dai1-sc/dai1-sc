"use strict";
/* 計算の部分（画面とは別）。
   createModel(view) で、1つの競技ぶんの「リーグ表・決勝／3位決定戦・進出が決まったか／圏内か」を計算するモデルを作ります。
   順位の決め方は、結果入力サイト（common.js）と同じです。 */
(function (root) {

  const gameDone = g => !!g && Number.isInteger(g[0]) && Number.isInteger(g[1]);
  const decGames = s => String(s || "").split("|").filter(Boolean)
    .map(t => t.split("-").map(Number)).filter(p => p.length === 2 && p.every(Number.isFinite));
  const decSD = s => { const m = String(s || "").match(/\|S(\d+)-(\d+)\s*$/); return m ? [Number(m[1]), Number(m[2])] : null; };
  const sgn = n => (n > 0 ? "+" + n : n < 0 ? String(n) : "±0");

  // ドッチボール：勝者は ①勝ちゲーム数 → ②勝ったゲームの内野差の合計 → ③サドンデス
  function tally(games, sd) {
    let wa = 0, wb = 0, da = 0, db = 0;
    games.forEach(([x, y]) => {
      if (x > y) { wa++; da += x - y; } else if (y > x) { wb++; db += y - x; }
    });
    let w, tb = null;
    if (wa !== wb) w = wa > wb ? "A" : "B";
    else if (da !== db) { w = da > db ? "A" : "B"; tb = "diff"; }
    else {
      tb = "sd"; w = "D";
      if (gameDone(sd) && sd[0] !== sd[1]) {
        if (sd[0] > sd[1]) { wa++; da += sd[0] - sd[1]; w = "A"; } else { wb++; db += sd[1] - sd[0]; w = "B"; }
      }
    }
    return { sa: wa, sb: wb, ia: da, ib: db, w, tb };
  }

  // 保存された1試合の記録を、計算できる形にそろえる
  function finalize(r) {
    const games = typeof r.games === "string" ? decGames(r.games) : Array.isArray(r.games) ? r.games : [];
    const sd = typeof r.games === "string" ? decSD(r.games) : Array.isArray(r.sd) ? r.sd : null;
    if (games.length) return { ...r, games, sd, ...tally(games, sd) };
    // ゲームのない競技（サッカー・バレーボール）：スコアの大きい方が勝ち。同点は PK 戦などの勝者（pk）で決める
    const num = v => (v === "" || v === null || v === undefined || !Number.isFinite(Number(v)) ? null : Number(v));
    const sa = num(r.sa), sb = num(r.sb);
    const pk = (String(r.games || "").match(/PK([AB])/) || [])[1] || r.pk || null;
    const w = sa > sb ? "A" : sa < sb ? "B" : pk || "D";
    const ia = num(r.ia), ib = num(r.ib);
    return { ...r, games: [], sd: null, pk, sa, sb, ia: ia === null ? sa : ia, ib: ib === null ? sb : ib, w };
  }

  // 記録を「a が左側」の向きにそろえる
  function orient(r, a) {
    if (r.a === a) return r;
    const flip = x => (x === "A" ? "B" : x === "B" ? "A" : x);
    return { ...r, a: r.b, b: r.a, sa: r.sb, sb: r.sa, ia: r.ib, ib: r.ia, w: flip(r.w), pk: flip(r.pk),
      sd: r.sd ? [r.sd[1], r.sd[0]] : null, games: (r.games || []).map(g => [g[1], g[0]]) };
  }
  const getRec = (m, results) => (results[m.id] ? orient(results[m.id], m.a) : null);
  const outcome = r => r.w || (r.sa > r.sb ? "A" : r.sa < r.sb ? "B" : "D");
  const koWinner = r => { const o = outcome(r); return o === "A" ? r.a : o === "B" ? r.b : null; };

  /* ---------- 試合の一覧（対戦組と進行順） ---------- */
  // schedule は [リーグid, 左の組, 右の組] を試合の順に並べたもの（[左, 右] だけでも可）。結果入力サイトと同じ書き方。
  function buildMatches(V) {
    const LEAGUES = V.leagues, sched = V.schedule;
    const LM = {}, ALL = [], warn = [], seen = {}, list = {};
    const hasSched = Array.isArray(sched) && sched.length > 0;
    const leagueOf = c => LEAGUES.find(L => L.classes.includes(c));
    const idOf = (a, b) => `M${Math.min(a, b)}-${Math.max(a, b)}`;
    LEAGUES.forEach(L => { list[L.id] = []; });

    (hasSched ? sched : []).forEach((raw, i) => {
      const e = Array.isArray(raw) ? raw : [];
      const three = e.length === 3;
      const a = three ? e[1] : e[0], b = three ? e[2] : e[1];
      const lid = three ? e[0] : (leagueOf(a) || {}).id;
      const L = LEAGUES.find(x => x.id === lid);
      const at = `進行順の${i + 1}番目 [${e.join(", ")}]`;
      if (!L) { warn.push(`${at}：リーグが見つかりません。`); return; }
      if (a === b || !L.classes.includes(a) || !L.classes.includes(b)) { warn.push(`${at}：${L.name}に入っていない組が含まれています。`); return; }
      const id = idOf(a, b);
      if (seen[id]) { warn.push(`${at}：同じ対戦が重複しています。`); return; }
      seen[id] = true;
      list[L.id].push({ id, a, b, league: L.id, ord: i });
    });

    let extra = 0;
    LEAGUES.forEach(L => {
      const n = L.classes.length;
      for (let i = 0; i < n; i++) {
        const a = L.classes[i], b = L.classes[(i + 1) % n], id = idOf(a, b);
        if (a === b || seen[id]) continue;
        seen[id] = true;
        list[L.id].push({ id, a, b, league: L.id, ord: 1000 + extra++ });
        if (hasSched) warn.push(`${L.name}の${a}組−${b}組の対戦が進行順に書かれていないため、最後に追加しました。`);
      }
    });

    LEAGUES.forEach(L => {
      LM[L.id] = list[L.id].slice().sort((x, y) => x.ord - y.ord);
      ALL.push(...list[L.id]);
    });
    ALL.sort((x, y) => x.ord - y.ord || x.league - y.league);
    ALL.forEach((m, i) => { m.no = i + 1; });
    return { LM, ALL, warn };
  }

  /* ---------- 1競技ぶんのモデル ---------- */
  function createModel(V) {
    const LEAGUES = V.leagues;
    if (!Array.isArray(LEAGUES) || !LEAGUES.length) throw new Error("leagues（リーグの組み分け）がありません");
    const P = V.points || { win: 3, draw: 1, lose: 0 };
    const TB = V.tiebreak || {};
    const ADV = V.advance || 2;
    const B = V.bracket || { final: ["1-1", "2-1"], third: ["1-2", "2-2"] };
    const M = buildMatches(V);

    // 「リーグid-順位」がどの試合（決勝／3位決定戦）に進むか
    const dest = {};
    (B.final || []).forEach(t => { dest[t] = "決勝"; });
    (B.third || []).forEach(t => { dest[t] = "3位決定戦"; });
    const destOf = (lid, r) => dest[`${lid}-${r}`] || null;

    const pts = x => x.w * P.win + x.d * P.draw + (x.p - x.w - x.d) * P.lose;
    // 勝点（または勝率）で x が y と同じか上か（得失点差は見ない）
    const atLeast = (x, y) => (V.rank === "rate"
      ? (2 * x.w + x.d) * Math.max(1, y.p) >= (2 * y.w + y.d) * Math.max(1, x.p)
      : pts(x) >= pts(y));

    function standings(L, results, overrides) {
      const ms = M.LM[L.id];
      const rows = L.classes.map(c => ({ c, p: 0, w: 0, d: 0, l: 0, pts: 0, gf: 0, ga: 0, diff: 0 }));
      const by = {};
      rows.forEach(r => { by[r.c] = r; });
      let done = 0;
      ms.forEach(m => {
        const r = getRec(m, results);
        if (!r) return;
        done++;
        const A = by[m.a], Bt = by[m.b], o = outcome(r);
        A.p++; Bt.p++;
        A.gf += r.ia; A.ga += r.ib; Bt.gf += r.ib; Bt.ga += r.ia;
        if (o === "A") { A.w++; Bt.l++; A.pts += P.win; Bt.pts += P.lose; }
        else if (o === "B") { Bt.w++; A.l++; Bt.pts += P.win; A.pts += P.lose; }
        else { A.d++; Bt.d++; A.pts += P.draw; Bt.pts += P.draw; }
      });
      rows.forEach(r => { r.diff = r.gf - r.ga; });
      rows.forEach(r => { r.rate = r.p ? (2 * r.w + r.d) / (2 * r.p) : 0; });
      const rateCmp = (x, y) => (2 * y.w + y.d) * Math.max(1, x.p) - (2 * x.w + x.d) * Math.max(1, y.p);
      const cmp = (x, y) => (V.rank === "rate" ? rateCmp(x, y) : y.pts - x.pts) || y.diff - x.diff || (TB.gf ? y.gf - x.gf : 0);
      rows.sort(cmp);

      const ov = ((overrides || {})[L.id] || []).map(Number);
      const sorted = [];
      let undecided = false, i = 0;
      while (i < rows.length) {
        let j = i + 1;
        while (j < rows.length && cmp(rows[i], rows[j]) === 0) j++;
        const g = rows.slice(i, j);
        let tie = false;
        if (g.length > 1) {
          let resolved = false;
          if (TB.head && g.length === 2) {
            const m = ms.find(m => (m.a === g[0].c && m.b === g[1].c) || (m.a === g[1].c && m.b === g[0].c));
            const r = m && getRec(m, results);
            if (r && outcome(r) !== "D") {
              const winner = outcome(r) === "A" ? m.a : m.b;
              if (winner === g[1].c) g.reverse();
              resolved = true;
            }
          }
          if (!resolved) {
            if (g.every(x => ov.includes(x.c))) { g.sort((x, y) => ov.indexOf(x.c) - ov.indexOf(y.c)); }
            else { tie = true; g.sort((x, y) => x.c - y.c); }
          }
        }
        g.forEach((x, k) => { x.tie = tie; x.rank = tie ? i + 1 : i + k + 1; });
        if (tie && i < ADV) undecided = true;
        sorted.push(...g);
        i = j;
      }
      const complete = done === ms.length;
      return { league: L, rows: sorted, done, total: ms.length, complete, undecided, settled: complete && !undecided };
    }

    // 残りの試合のあらゆる結果を試して、各クラスの「いちばん悪い順位」を求める。
    // 勝点（勝率）が同じクラスは、得失点差しだいなので「上にいる」ものとして数える（＝控えめに判定）。
    // 戻り値：{ クラス: いちばん悪い順位 }。組み合わせが多すぎるときは null。
    function worstRanks(L, results) {
      const ms = M.LM[L.id];
      const base = {};
      L.classes.forEach(c => { base[c] = { p: 0, w: 0, d: 0 }; });
      const rem = [];
      ms.forEach(m => {
        const r = getRec(m, results);
        if (!r) { rem.push(m); return; }
        const o = outcome(r), A = base[m.a], Bt = base[m.b];
        A.p++; Bt.p++;
        if (o === "A") A.w++; else if (o === "B") Bt.w++; else { A.d++; Bt.d++; }
      });
      const outs = V.draw ? ["A", "B", "D"] : ["A", "B"];
      const total = Math.pow(outs.length, rem.length);
      if (total > 50000) return null;
      const worst = {};
      L.classes.forEach(c => { worst[c] = 1; });
      for (let k = 0; k < total; k++) {
        const f = {};
        L.classes.forEach(c => { f[c] = { ...base[c] }; });
        let n = k;
        rem.forEach(m => {
          const o = outs[n % outs.length]; n = Math.floor(n / outs.length);
          const A = f[m.a], Bt = f[m.b];
          A.p++; Bt.p++;
          if (o === "A") A.w++; else if (o === "B") Bt.w++; else { A.d++; Bt.d++; }
        });
        L.classes.forEach(c => {
          let t = 0;
          L.classes.forEach(d => { if (d !== c && atLeast(f[d], f[c])) t++; });
          if (t + 1 > worst[c]) worst[c] = t + 1;
        });
      }
      return worst;
    }

    // 各クラスの「状況」の表示：{ kind: fixed(進出決定) / range(圏内) / wait(順位決定待ち), text }
    function labelFor(L, st, row, worst) {
      const fixedAt = r => ({ kind: "fixed", text: destOf(L.id, r) ? destOf(L.id, r) + "進出" : "進出決定" });
      if (st.settled) return row.rank <= ADV ? fixedAt(row.rank) : null;
      if (st.complete && st.undecided) {
        if (row.rank > ADV) return null;
        return row.tie ? { kind: "wait", text: "順位決定待ち" } : fixedAt(row.rank);
      }
      if (st.done === 0) return null;
      const w = worst ? worst[row.c] : null;
      if (w && w <= ADV) {
        const names = [];
        for (let r = 1; r <= w; r++) { const n = destOf(L.id, r); if (!names.includes(n)) names.push(n); }
        return { kind: "fixed", text: names.length === 1 && names[0] ? names[0] + "進出" : "出場決定" };
      }
      if (row.p > 0 && row.rank <= ADV) {
        const n = destOf(L.id, row.rank);
        return { kind: "range", text: n ? n + "圏内" : "進出圏内" };
      }
      return null;
    }

    // 決勝・3位決定戦。組み合わせは bracket（"リーグid-順位"）で決まる
    function bracketOf(sts, results) {
      const ref = t => {
        const [lid, k] = t.split("-").map(Number), i = LEAGUES.findIndex(L => L.id === lid);
        if (i < 0) throw new Error(`bracket の "${t}" に対応するリーグがありません`);
        return { name: LEAGUES[i].name + k + "位", st: sts[i], k };
      };
      const pick = r => (r.st.settled ? r.st.rows[r.k - 1].c : null);
      const prov = r => (r.st.done > 0 ? r.st.rows[r.k - 1].c : null);
      const mk = (id, name, pair) => {
        const A = ref(pair[0]), Bt = ref(pair[1]), a = pick(A), b = pick(Bt);
        const raw = results[id];
        let rec = null, stale = false;
        if (raw) {
          if (a && b && ((raw.a === a && raw.b === b) || (raw.a === b && raw.b === a))) rec = orient(raw, a);
          else stale = true;
        }
        const winner = rec ? koWinner(rec) : null;
        return { id, name, aSrc: A.name, bSrc: Bt.name, a, b, pa: prov(A), pb: prov(Bt), rec, stale,
          winner, loser: winner ? (winner === a ? b : a) : null, ready: !!(a && b) };
      };
      return [mk("F", "決勝", B.final), mk("TP", "3位決定戦", B.third)];
    }

    // 取得したデータ（{ results: [...], overrides: {...} }）から、画面に出す内容をすべて計算する
    function compute(raw) {
      const results = {};
      const arr = Array.isArray(raw && raw.results) ? raw.results : Object.values((raw && raw.results) || {});
      arr.forEach(r => { if (r && r.id !== undefined) results[String(r.id)] = finalize(r); });
      const overrides = (raw && raw.overrides) || {};
      const sts = LEAGUES.map(L => standings(L, results, overrides));
      const ko = bracketOf(sts, results);
      const recs = {};
      M.ALL.forEach(m => { const r = getRec(m, results); if (r) recs[m.id] = r; });
      const leagues = sts.map((st, i) => {
        const L = LEAGUES[i];
        const worst = st.complete ? null : worstRanks(L, results);
        return { L, st, rows: st.rows.map(r => ({ ...r, label: labelFor(L, st, r, worst) })) };
      });
      const fin = ko[0], tp = ko[1];
      return {
        leagues, ko, recs, results,
        progress: {
          league: { done: M.ALL.filter(m => recs[m.id]).length, total: M.ALL.length },
          ko: { done: ko.filter(k => k.rec).length, total: ko.length },
        },
        podium: fin.winner && tp.winner ? { first: fin.winner, second: fin.loser, third: tp.winner, fourth: tp.loser } : null,
      };
    }

    return { V, LEAGUES, LM: M.LM, ALL: M.ALL, warn: M.warn, compute, standings, worstRanks, getRec, outcome };
  }

  const api = { createModel, finalize, sgn };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.SigCore = api;
})(typeof window !== "undefined" ? window : globalThis);
