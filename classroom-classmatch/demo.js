"use strict";
/* サンプル表示用（URL に ?demo=1 を付けたときだけ使います）。本物のデータには一切さわりません。
   ?demo=1    … 競技ごとに進み具合が違う、途中経過のサンプル
   ?demo=full … 全試合が終わったサンプル（決勝・3位決定戦まで）*/
(function (root) {
  function rng(seed) {
    let s = seed >>> 0;
    return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  }

  function make(M, vi, mode) {
    const V = M.V, rnd = rng(4242 + vi * 7919);
    const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
    const isGame = !!V.games;
    const results = [];

    const gameMatch = (id, a, b) => {
      const one = winA => { const y = ri(0, 3), x = y + ri(1, 3); return winA ? [x, y] : [y, x]; };
      const w = rnd() < 0.5;
      const gs = rnd() < 0.6 ? [one(w), one(w)] : [one(w), one(!w), one(w)];
      return { id, a, b, games: gs.map(g => g.join("-")).join("|") };
    };
    const scoreMatch = (id, a, b, noDraw) => {
      let sa = ri(0, 4), sb = ri(0, 4), games = "";
      if (sa === sb && (noDraw || !V.draw)) { if (noDraw) games = rnd() < 0.5 ? "PKA" : "PKB"; else sb++; }
      return { id, a, b, sa, sb, ia: sa, ib: sb, games };
    };

    const full = mode === "full";
    const counts = [5, 8, 3, 6];
    const n = full ? M.ALL.length : Math.min(M.ALL.length, counts[vi % counts.length]);
    M.ALL.slice(0, n).forEach(m => results.push(isGame ? gameMatch(m.id, m.a, m.b) : scoreMatch(m.id, m.a, m.b, false)));

    if (n >= M.ALL.length) {
      const d = M.compute({ results, overrides: {} });
      d.ko.forEach((k, i) => {
        if (!(k.a && k.b)) return;
        if (!full && i === 1) return;     // 途中経過のサンプルでは、決勝だけ終わった状態にする
        results.push(isGame ? gameMatch(k.id, k.a, k.b) : scoreMatch(k.id, k.a, k.b, true));
      });
    }
    return { results, overrides: {} };
  }

  root.SigDemo = { make };
})(typeof window !== "undefined" ? window : globalThis);
