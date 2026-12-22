/* ===== 設定ファイル（ここだけ編集すれば、表示する競技や切り替えの間隔を変えられます） =====
   結果入力サイトの config.js の「SPORTS の中の各競技のブロック」を、そのままコピーして VIEWS に貼り付けられます。
   （リーグの組み分け・進行順・順位の決め方は、結果入力サイトと必ず同じにしてください。違うと順位表がずれます）
   コピーしたブロックに、次の項目を足してください。
     id    … この表示の名前（半角英数字。重複しないように）
     sport … スプレッドシートの競技名（ドッチボールは "dodgeball"、サッカーは "soccer"、バレーボール男子は "volleyball_m" など）
     short … 画面右上の切り替えタブに出す短い名前（省略すると title）
     group … 学年などのグループ名（省略可。URL に ?group=名前 を付けると、そのグループだけを表示）
     api   … 結果入力サイトとスプレッドシートが別のとき だけ、その Apps Script の URL（省略すると下の API_URL）
*/
const CONFIG = {
  EVENT: "クラスマッチ",

  // 結果入力サイトと同じ Google スプレッドシート連携（Apps Script）のURL
  API_URL: "https://script.google.com/macros/s/AKfycbwTihOIJ7bZGT-xkMB0vjSNNFIsixYTepXFueXm7Jh-Pq9XV1OZd5U9fpbGofLF6N4/exec",

  ROTATE_SEC: 20,    // 競技を切り替える間隔（秒）。URL に ?sec=30 を付けると、その画面だけ変えられます
  REFRESH_SEC: 30,   // 表示中の競技のデータを取り直す間隔（秒）

  // 表示する競技。この順番に自動で切り替わります。表示したくないものは enabled: false にするか、ブロックごと消してください。
  VIEWS: [

    /* ================= ドッチボール ================= */
    {
      id: "dodgeball", sport: "dodgeball", title: "ドッチボール", short: "ドッチボール",

      leagues: [
        { id: 1, name: "1リーグ", classes: [2, 6, 9, 1, 7], startAngle: -90 },
        { id: 2, name: "2リーグ", classes: [5, 4, 8, 3], startAngle: -135 },
      ],
      schedule: [
        [1, 7, 2], [1, 1, 9],
        [2, 5, 4], [2, 3, 8],
        [1, 2, 6], [1, 7, 1],
        [2, 5, 3], [1, 6, 9],
        [2, 4, 8],
      ],
      rank: "points",
      points: { win: 3, draw: 1, lose: 0 },
      tiebreak: { gf: false, head: false },
      games: { min: 2, max: 3 },
      advance: 2,
      bracket: { final: ["1-1", "2-1"], third: ["1-2", "2-2"] },
    },

    /* ================= サッカー ================= */
    {
      id: "soccer", sport: "soccer", title: "サッカー", short: "サッカー",

      leagues: [
        { id: 1, name: "1リーグ", classes: [6, 8, 1, 2, 7], startAngle: -90 },
        { id: 2, name: "2リーグ", classes: [9, 5, 3, 4], startAngle: -135 },
      ],
      schedule: [
        [1, 7, 6], [1, 2, 1],
        [2, 9, 5], [2, 4, 3],
        [1, 6, 8], [1, 7, 2],
        [2, 9, 4], [1, 8, 1],
        [2, 5, 3],
      ],
      rank: "rate",
      tiebreak: { gf: false, head: false },
      draw: true,
      advance: 2,
      bracket: { final: ["1-1", "2-1"], third: ["1-2", "2-2"] },
    },

    /* ================= バレーボール 男子 =================
       ※ リーグ・進行順は、結果入力サイトの config.js の volleyball_m と同じにしてください（いまは仮の内容です） */
    {
      id: "volleyball_m", sport: "volleyball_m", title: "バレーボール 男子", short: "バレー男子",

      leagues: [
        { id: 1, name: "1リーグ", classes: [1, 5, 4, 3, 2], startAngle: -90 },
        { id: 2, name: "2リーグ", classes: [6, 9, 8, 7], startAngle: -135 },
      ],
      schedule: [
        [1, 1, 5], [2, 6, 9],
        [1, 5, 4], [2, 9, 8],
        [1, 4, 3], [2, 8, 7],
        [1, 3, 2], [2, 7, 6],
        [1, 2, 1],
      ],
      rank: "rate",
      tiebreak: { gf: false, head: false },
      draw: false,
      advance: 2,
      bracket: { final: ["1-1", "2-1"], third: ["1-2", "2-2"] },
    },

    /* ================= バレーボール 女子 ================= */
    {
      id: "volleyball_f", sport: "volleyball_f", title: "バレーボール 女子", short: "バレー女子",

      leagues: [
        { id: 1, name: "1リーグ", classes: [1, 5, 4, 3, 2], startAngle: -90 },
        { id: 2, name: "2リーグ", classes: [6, 9, 8, 7], startAngle: -135 },
      ],
      schedule: [
        [1, 1, 5], [2, 6, 9],
        [1, 5, 4], [2, 9, 8],
        [1, 4, 3], [2, 8, 7],
        [1, 3, 2], [2, 7, 6],
        [1, 2, 1],
      ],
      rank: "rate",
      tiebreak: { gf: false, head: false },
      draw: false,
      advance: 2,
      bracket: { final: ["1-1", "2-1"], third: ["1-2", "2-2"] },
    },

    /* ===== 三角形のリーグの例（コメントを外して、クラスと進行順を書き換えて使います） =====
    {
      id: "grade2_soccer", sport: "soccer_g2", title: "サッカー（2年）", short: "2年サッカー", group: "2年",
      leagues: [
        { id: 1, name: "1リーグ", classes: [1, 2, 3], startAngle: -90 },
        { id: 2, name: "2リーグ", classes: [4, 5, 6], startAngle: -90 },
      ],
      schedule: [ [1, 1, 2], [2, 4, 5], [2, 5, 6], [1, 2, 3], [1, 3, 1], [2, 6, 4] ],
      rank: "rate", tiebreak: { gf: false, head: false }, draw: true, advance: 2,
      bracket: { final: ["1-1", "2-1"], third: ["1-2", "2-2"] },
    },
    */
  ],
};
