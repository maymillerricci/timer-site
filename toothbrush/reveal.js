// The picture sits still under a cover of jigsaw pieces, which pop away one at a time over the 2 minutes.
window.Reveal = (() => {
  const NS = "http://www.w3.org/2000/svg";
  const W = 500, H = 750;
  const COLS = 6, ROWS = 9;
  const PICTURES = [
    { file: "elephant", name: "elephant" },
    { file: "lion", name: "lion" },
    { file: "turtle", name: "turtle" },
    { file: "giraffe", name: "giraffe" },
    { file: "penguin", name: "penguin" },
    { file: "fox", name: "fox" },
    { file: "owl", name: "owl" },
    { file: "frog", name: "frog" },
    { file: "bee", name: "bee" },
    { file: "octopus", name: "octopus" },
    { file: "polar-bear", name: "polar bear" },
    { file: "butterfly", name: "butterfly" },
    { file: "raccoon", name: "raccoon" },
    { file: "parrot", name: "parrot" },
    { file: "ladybug", name: "ladybug" },
    { file: "clownfish", name: "clownfish" },
  ];

  // A shuffled deck kept in local storage, so every picture shows once before any repeats.
  // Losing it (a new phone, cleared storage) just starts a fresh shuffle.
  const DECK_KEY = "toothbrush-deck";
  function shuffle(list) {
    const a = [...list];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  function loadDeck() {
    try {
      const deck = JSON.parse(localStorage.getItem(DECK_KEY));
      if (Array.isArray(deck) && deck.length && deck.every((f) => PICTURES.some((p) => p.file === f))) return deck;
    } catch (e) {}
    return null;
  }
  function saveDeck(deck) {
    try { localStorage.setItem(DECK_KEY, JSON.stringify(deck)); } catch (e) {}
  }
  function nextFile() {
    let deck = loadDeck();
    if (!deck) {
      const last = localStorage.getItem(DECK_KEY + "-last");
      deck = shuffle(PICTURES.map((p) => p.file));
      if (deck[0] === last) deck.push(deck.shift());
      saveDeck(deck);
    }
    return deck[0];
  }
  function markShown(file) {
    const deck = (loadDeck() || []).filter((f) => f !== file);
    saveDeck(deck);
    try { localStorage.setItem(DECK_KEY + "-last", file); } catch (e) {}
  }

  const CSS = `
    .rv { position:absolute; inset:0; display:grid; place-items:center;
      background: radial-gradient(ellipse at 50% 35%, #5b57d8, #2b2378 70%); }
    .rv .frame { position:relative; width:min(86vw, calc(74vh * ${W / H})); aspect-ratio:${W}/${H};
      border-radius:5%; overflow:hidden; background:#fff7e8;
      box-shadow: 0 0 0 1.2vh #fff7e8, 0 2vh 5vh rgba(15,10,50,.5); margin-top:3vh; }
    .rv .frame > * { position:absolute; inset:0; width:100%; height:100%; }
    .rv .frame::after { content:""; position:absolute; inset:0; pointer-events:none;
      background: linear-gradient(115deg, transparent 35%, rgba(255,255,255,.75) 50%, transparent 65%);
      transform: translateX(-120%); }
    .rv.beat .frame { animation: rv-beat .9s ease-in-out; }
    .rv.done .frame { animation: rv-wiggle .9s ease-in-out .2s 2; }
    .rv.done .frame::after { animation: rv-shine 1.4s ease-in-out .3s 2; }
    .rv .sparks { position:absolute; inset:0; pointer-events:none; }
    .rv .spark { position:absolute; width:5vh; height:5vh; opacity:0; }
    .rv.beat .spark, .rv.done .spark { animation: rv-spark 1.1s ease-out; }
    .rv.done .spark { animation-iteration-count: 2; }
    .cp .cover.gone { animation: cp-pop .55s ease-in forwards; }
    .cp .bit { animation: cp-bit .8s ease-out forwards; }
    .cp .seam { transition: opacity 1.5s; }
    .cp.done .seam { opacity:0; }
    @keyframes rv-beat { 40% { transform: scale(1.04); box-shadow: 0 0 0 1.2vh #fff7e8, 0 0 6vh #ffe9a8; } }
    @keyframes rv-wiggle { 25% { transform: rotate(-3deg) scale(1.04); } 60% { transform: rotate(3deg) scale(1.04); } }
    @keyframes rv-shine { to { transform: translateX(120%); } }
    @keyframes rv-spark { 0% { opacity:0; transform: scale(.2) rotate(0); } 30% { opacity:1; } 100% { opacity:0; transform: scale(1.3) rotate(90deg); } }
    @keyframes cp-pop {
      0% { transform: scale(1); filter: brightness(1); }
      35% { transform: scale(1.22) rotate(-4deg); filter: brightness(1.35); }
      100% { transform: scale(0) rotate(12deg); opacity: 0; }
    }
    @keyframes cp-bit {
      0% { transform: translate(0, 0) scale(.4); opacity: 1; }
      100% { transform: translate(var(--dx), var(--dy)) scale(1); opacity: 0; }
    }
  `;
  const SPARK = `<svg viewBox="-10 -10 20 20"><path d="M0 -10 Q1.4 -1.4 10 0 Q1.4 1.4 0 10 Q-1.4 1.4 -10 0 Q-1.4 -1.4 0 -10Z" fill="#ffe9a8"/></svg>`;
  const SPARK_SPOTS = [[8, 12], [86, 8], [92, 52], [4, 60], [80, 88], [14, 90]];

  function jigsawPath(c, r) {
    const w = W / COLS, h = H / ROWS, k = Math.min(w, h);
    const x0 = c * w, y0 = r * h;
    const knob = (rr, cc, flip) => ((rr + cc) % 2 ? 1 : -1) * flip;
    const edge = (ax, ay, ux, uy, nx, ny, len, s) => {
      const p = (t, n) => `${(ax + ux * t * len + nx * n * k * s).toFixed(1)} ${(ay + uy * t * len + ny * n * k * s).toFixed(1)}`;
      if (!s) return ` L${p(1, 0)}`;
      return ` L${p(0.37, 0)} C${p(0.42, 0)} ${p(0.3, 0.24)} ${p(0.5, 0.24)} C${p(0.7, 0.24)} ${p(0.58, 0)} ${p(0.63, 0)} L${p(1, 0)}`;
    };
    const top = r === 0 ? 0 : -knob(r - 1, c, 1);
    const right = c === COLS - 1 ? 0 : knob(r, c, -1);
    const bottom = r === ROWS - 1 ? 0 : knob(r, c, 1);
    const left = c === 0 ? 0 : -knob(r, c - 1, -1);
    return `M${x0} ${y0}` +
      edge(x0, y0, 1, 0, 0, -1, w, top) +
      edge(x0 + w, y0, 0, 1, 1, 0, h, right) +
      edge(x0 + w, y0 + h, -1, 0, 0, 1, w, bottom) +
      edge(x0, y0 + h, 0, -1, -1, 0, h, left) + "Z";
  }

  // A little sparkle burst where a piece pops away, so the eye goes to it.
  function burst(svg, piece) {
    const bb = piece.getBBox();
    const g = document.createElementNS(NS, "g");
    g.setAttribute("transform", `translate(${bb.x + bb.width / 2} ${bb.y + bb.height / 2})`);
    g.innerHTML = Array.from({ length: 6 }, (_, i) => {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      return `<path class="bit" style="--dx:${(Math.cos(a) * 46).toFixed(1)}px;--dy:${(Math.sin(a) * 46).toFixed(1)}px" d="M0 -7 Q1 -1 7 0 Q1 1 0 7 Q-1 1 -7 0 Q-1 -1 0 -7Z" fill="#fff7e8"/>`;
    }).join("");
    svg.appendChild(g);
    setTimeout(() => g.remove(), 900);
  }

  let root, frame, svg, pieces, order, lifted, pic;

  function build() {
    pic = PICTURES.find((p) => p.file === nextFile());
    frame.innerHTML = `
      <svg class="cp" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
        <image href="art/${pic.file}.webp" width="${W}" height="${H}" preserveAspectRatio="xMidYMid slice"/>
        <g class="seams"></g>
        <g class="covers"></g>
      </svg>`;
    svg = frame.querySelector(".cp");
    const seams = frame.querySelector(".seams");
    const covers = frame.querySelector(".covers");
    pieces = [];
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const d = jigsawPath(c, r);
      const seam = document.createElementNS(NS, "path");
      seam.setAttribute("d", d);
      seam.setAttribute("class", "seam");
      seam.setAttribute("fill", "none");
      seam.setAttribute("stroke", "rgba(255,255,255,.55)");
      seam.setAttribute("stroke-width", "1.5");
      seams.appendChild(seam);
      const piece = document.createElementNS(NS, "path");
      piece.setAttribute("d", d);
      piece.setAttribute("class", "cover");
      piece.setAttribute("fill", (c + r) % 2 ? "hsl(232,58%,63%)" : "hsl(232,58%,67%)");
      piece.setAttribute("stroke", "rgba(255,255,255,.4)");
      piece.setAttribute("stroke-width", "2.5");
      piece.setAttribute("stroke-linejoin", "round");
      piece.style.transformBox = "fill-box";
      piece.style.transformOrigin = "center";
      covers.appendChild(piece);
      pieces.push(piece);
    }
    order = shuffle(pieces.map((_, i) => i));
    lifted = 0;
  }

  return {
    setup(stage) {
      stage.innerHTML = `
        <style>${CSS}</style>
        <div class="rv">
          <div class="frame"></div>
          <div class="sparks">${SPARK_SPOTS.map(([x, y]) =>
            `<div class="spark" style="left:${x}%;top:${y}%">${SPARK}</div>`).join("")}</div>
        </div>`;
      root = stage.querySelector(".rv");
      frame = stage.querySelector(".frame");
      build();
    },
    // Called on every Start: a fresh picture unless this is the first run.
    start() {
      root.classList.remove("done", "beat");
      if (lifted > 0) build();
      markShown(pic.file);
    },
    // Puts the cover back without using up a picture (when Stop is tapped).
    reset() {
      root.classList.remove("done", "beat");
      build();
    },
    update(p) {
      const n = pieces.length;
      const target = p >= 1 ? n : 1 + Math.floor(p * (n - 1) * 1.02);
      while (lifted < Math.min(n, target)) {
        const piece = pieces[order[lifted++]];
        piece.classList.add("gone");
        if (p > 0 && p < 1) burst(svg, piece);
      }
      svg.classList.toggle("done", p >= 1);
    },
    nudge() {
      root.classList.remove("beat");
      void root.offsetWidth;
      root.classList.add("beat");
    },
    finish() {
      this.update(1);
      root.classList.add("done");
    },
    get name() { return pic.name; },
  };
})();
