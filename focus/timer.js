(() => {
  // For trying it out: ?speed=60 fast-forwards, ?at=0.5 starts partway through.
  const params = new URLSearchParams(location.search);
  const SPEED = parseFloat(params.get("speed")) || 1;
  const AT = Math.min(Math.max(parseFloat(params.get("at")) || 0, 0), 0.999);
  const TOTAL = 25 * 60 * 1000;
  const SLICES = 75; // One every 20 seconds.
  const TITLE = document.title;

  const $ = (id) => document.getElementById(id);

  // The star's center, points and inner corners in its art, as percentages, clockwise from the top.
  const CENTER = [50, 51.7];
  const CORNERS = [
    [50, 9.2], [66, 35], [95.5, 43.5], [77, 62.7], [78.2, 88.7],
    [50, 77.5], [21.5, 88.7], [23.2, 62.7], [4.7, 43.2], [34, 35],
  ];
  // A spot on the star's outline, from 0 to 10 corners around, pushed well past the star's edge.
  function outline(t) {
    const from = CORNERS[Math.floor(t) % 10];
    const to = CORNERS[(Math.floor(t) + 1) % 10];
    return [0, 1].map((k) => CENTER[k] + (from[k] + (to[k] - from[k]) * (t % 1) - CENTER[k]) * 3);
  }
  const SHAPES = Array.from({length: SLICES}, (_, i) => {
    const start = (i * 10) / SLICES;
    const end = ((i + 1) * 10) / SLICES;
    const spots = [start];
    for (let corner = Math.floor(start) + 1; corner < end; corner++) spots.push(corner);
    const points = [CENTER, ...[...spots, end].map(outline)];
    return `polygon(${points.map(([x, y]) => `${x}% ${y}%`).join(", ")})`;
  });

  // A face is one star and clock. The page has one, and so does the floating window.
  function makeFace(parent) {
    const face = parent.ownerDocument.createElement("div");
    face.className = "face";
    const art = (name) => new URL(`art/${name}.webp`, location.href).href;
    face.innerHTML = `
      <div class="scene">
        <img src="${art("scene")}" alt="">
        <div class="star">
          <img src="${art("glass-unlit")}" alt="">
          ${SHAPES.map((shape) => `<img class="slice" src="${art("glass-lit")}" alt="" style="clip-path: ${shape}">`).join("")}
        </div>
        <div class="clock" role="timer"></div>
        <button class="start">Start</button>
        <button class="again" aria-label="Back to start" title="Back to start">
          <svg viewBox="0 0 24 24"><path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.8 3.5v4.2h-4.2"/></svg>
        </button>
      </div>`;
    parent.append(face);
    face.querySelector(".start").addEventListener("click", start);
    face.querySelector(".again").addEventListener("click", reset);
    return {body: parent.ownerDocument.body, slices: face.querySelectorAll(".slice"), clock: face.querySelector(".clock")};
  }

  const pageFace = makeFace($("timer"));
  let floatFace = null;
  let state = "idle";
  let startedAt = 0;

  function progress() {
    if (state === "idle") return 0;
    if (state === "done") return 1;
    return Math.min(((Date.now() - startedAt) * SPEED) / TOTAL, 1);
  }

  function render() {
    const p = progress();
    const seconds = Math.ceil((TOTAL * (1 - p)) / 1000);
    const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

    for (const face of [pageFace, floatFace]) {
      if (!face) continue;
      face.clock.textContent = time;
      face.body.classList.toggle("running", state === "running");
      face.body.classList.toggle("done", state === "done");
      face.slices.forEach((slice, i) => {
        const filled = p * SLICES - i;
        const now = state === "running" && filled >= 0 && filled < 1;
        // The current slice starts partly lit, so something happens the moment you tap Start.
        const lit = now ? 0.35 + filled * 0.45 : Number(filled >= 1);
        slice.style.setProperty("--lit", lit.toFixed(3));
        slice.classList.toggle("now", now);
      });
    }

    if (state === "running") document.title = `${Math.ceil(seconds / 60)} min left`;
    else document.title = state === "done" ? "★ Done" : TITLE;
  }

  // Browsers slow a background tab's own timers to once a minute, but not a worker's.
  const ticker = new Worker(URL.createObjectURL(new Blob(["setInterval(() => postMessage(0), 250)"])));
  ticker.onmessage = () => {
    if (state !== "running") return;
    if (progress() >= 1) {
      state = "done";
      chime();
      releaseAwake();
    }
    render();
  };

  // Browsers only allow audio after a click, so Start wakes it for the chime later.
  let audio;
  function wakeAudio() {
    audio ||= new AudioContext();
    audio.resume();
  }

  // Eight deep wind chimes, each higher than the last, like a hand brushing up the row.
  const CHIME_STEPS = [0, 2, 4, 7, 9, 12, 14, 16];
  // Pitch multiple, volume and length of each overtone. The near-twins drift in and out of step, which makes the wobble.
  const OVERTONES = [[1, 0.7, 1], [1.007, 0.5, 1], [2.76, 0.16, 0.45], [2.775, 0.1, 0.45], [5.4, 0.06, 0.2]];

  async function chime() {
    await audio.resume();
    const out = quietRoom();
    CHIME_STEPS.forEach((step, i) => {
      const at = audio.currentTime + 0.05 + i * 0.11 + i * i * 0.00275;
      const pitch = 220 * 2 ** (step / 12);
      const volume = 0.17 * (0.45 + 0.35 * Math.sin(Math.PI * i / 7));
      OVERTONES.forEach(([multiple, level, share]) => {
        const end = at + 4.2 * share;
        const tone = audio.createOscillator();
        const gain = audio.createGain();
        tone.frequency.value = pitch * multiple;
        gain.gain.setValueAtTime(0, at);
        gain.gain.linearRampToValueAtTime(volume * level, at + 0.004);
        gain.gain.exponentialRampToValueAtTime(0.00005, end);
        tone.connect(gain).connect(out);
        tone.start(at);
        tone.stop(end);
      });
    });
  }

  // Plays sound as it is, plus a soft echo made from fading noise.
  function quietRoom() {
    const length = audio.sampleRate * 3.5;
    const noise = audio.createBuffer(2, length, audio.sampleRate);
    [0, 1].forEach((channel) => {
      const data = noise.getChannelData(channel);
      for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3;
    });
    const input = audio.createGain();
    const echo = audio.createConvolver();
    const level = audio.createGain();
    echo.buffer = noise;
    level.gain.value = 0.04;
    input.connect(audio.destination);
    input.connect(echo).connect(level).connect(audio.destination);
    return input;
  }

  // Keeps the screen on while the timer is in view. Browsers let go of this when the page is hidden.
  let wakeLock = null;
  async function holdAwake() {
    try { wakeLock = await navigator.wakeLock?.request("screen"); } catch (e) { wakeLock = null; }
  }
  function releaseAwake() { wakeLock?.release(); wakeLock = null; }
  document.addEventListener("visibilitychange", () => {
    if (state === "running" && document.visibilityState === "visible") holdAwake();
  });

  function start() {
    wakeAudio();
    holdAwake();
    startedAt = Date.now() - (AT * TOTAL) / SPEED;
    state = "running";
    render();
  }

  function reset() {
    state = "idle";
    releaseAwake();
    render();
  }

  $("stop").addEventListener("click", reset);

  $("float").hidden = !("documentPictureInPicture" in window);
  $("float").addEventListener("click", async () => {
    if (documentPictureInPicture.window) {
      documentPictureInPicture.window.close();
      return;
    }
    // Wakes the chime from this page's click, in case Start is pressed in the floating window.
    wakeAudio();
    const floating = await documentPictureInPicture.requestWindow({width: 240, height: 240});
    document.querySelectorAll("link[rel=stylesheet]").forEach((link) => {
      const copy = floating.document.createElement("link");
      copy.rel = "stylesheet";
      copy.href = link.href;
      floating.document.head.append(copy);
    });
    floating.document.title = "Focus Timer";
    floating.document.body.classList.add("floating");
    floatFace = makeFace(floating.document.body);
    floating.addEventListener("pagehide", () => { floatFace = null; });
    render();
  });

  render();
})();
