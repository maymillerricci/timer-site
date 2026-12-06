(() => {
  // For trying it out: ?speed=8 fast-forwards, ?at=0.5 starts partway through.
  const params = new URLSearchParams(location.search);
  const SPEED = parseFloat(params.get("speed")) || 1;
  const AT = Math.min(Math.max(parseFloat(params.get("at")) || 0, 0), 0.999);
  const TOTAL = 120000;

  const $ = (id) => document.getElementById(id);
  const body = document.body;

  // Sound: off for first-time visitors, then remembered on this device.
  // Made with WebAudio so there are no files to load.
  const SOUND_KEY = "toothbrush-sound";
  let soundOn = false;
  let audio;
  function showSound() {
    $("sound").setAttribute("aria-pressed", soundOn);
    $("sound").setAttribute("aria-label", soundOn ? "Sound on" : "Sound off");
  }
  // Browsers only allow audio to start from a tap, so this runs from the sound button or Start.
  function wakeAudio() {
    if (!soundOn) return;
    if (navigator.audioSession) navigator.audioSession.type = "playback";
    if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
    audio.resume();
  }
  try { soundOn = localStorage.getItem(SOUND_KEY) === "on"; } catch (e) {}
  showSound();
  $("sound").addEventListener("click", () => {
    soundOn = !soundOn;
    try { localStorage.setItem(SOUND_KEY, soundOn ? "on" : "off"); } catch (e) {}
    showSound();
    wakeAudio();
    syncMusic();
  });

  function syncMusic() {
    if (soundOn && state === "running" && SPEED === 1) Music.start(audio, (performance.now() - startT) / 1000);
    else Music.stop();
  }

  // Keep the screen awake while brushing.
  let wakeLock = null;
  async function holdAwake() {
    try { wakeLock = await navigator.wakeLock?.request("screen"); } catch (e) { wakeLock = null; }
  }
  function releaseAwake() { wakeLock?.release?.(); wakeLock = null; }

  let state = "idle";
  let startT = 0;
  let lastPart = 0;
  let raf = 0;

  function fmt(ms) {
    const s = Math.floor(Math.min(ms, TOTAL) / 1000);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  }

  function start() {
    if (state === "running") return;
    cancelAnimationFrame(raf);
    stopConfetti();
    state = "running";
    body.classList.add("running");
    body.classList.remove("done");
    startT = performance.now() - (AT * TOTAL) / SPEED;
    lastPart = Math.min(3, Math.floor(AT * 4));
    Reveal.start();
    $("start-screen").hidden = true;
    $("end-screen").hidden = true;
    $("hud").hidden = false;
    holdAwake();
    wakeAudio();
    syncMusic();
    raf = requestAnimationFrame(loop);
  }

  function loop(now) {
    const elapsed = (now - startT) * SPEED;
    const p = Math.min(elapsed / TOTAL, 1);
    const part = Math.min(3, Math.floor(p * 4));
    if (part > lastPart) {
      lastPart = part;
      Reveal.nudge();
      if (soundOn) navigator.vibrate?.(150);
    }
    Reveal.update(p);
    $("clock").textContent = fmt(elapsed);
    if (p >= 1) return finish();
    raf = requestAnimationFrame(loop);
  }

  function finish() {
    state = "done";
    const songPlaying = Music.playing;
    Music.ringOut();
    body.classList.remove("running");
    body.classList.add("done");
    releaseAwake();
    Reveal.finish();
    $("end-title").textContent = Reveal.name;
    $("end-title").style.setProperty("--letters", Reveal.name.length);
    if (soundOn && audio && !songPlaying) Music.flourish(audio);
    setTimeout(() => {
      $("end-screen").hidden = false;
      confetti();
    }, 900);
  }

  function stop() {
    cancelAnimationFrame(raf);
    stopConfetti();
    state = "idle";
    Music.stop();
    body.classList.remove("running", "done");
    releaseAwake();
    $("hud").hidden = true;
    $("end-screen").hidden = true;
    $("start-screen").hidden = false;
    Reveal.reset();
  }

  // Confetti of little stars that falls once, then stops.
  const cv = $("confetti");
  const ctx = cv.getContext("2d");
  let confettiRaf = 0;
  const COLORS = ["#ff3d9a", "#f5c542", "#2fbf71", "#20b8c8", "#4a3fd1", "#fff7e8", "#8f9cf5"];
  function starPath(c, r) {
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rr = i % 2 ? r * 0.45 : r;
      c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    c.closePath();
  }
  function confetti() {
    const dpr = window.devicePixelRatio || 1;
    cv.width = innerWidth * dpr;
    cv.height = innerHeight * dpr;
    const size = Math.min(innerWidth, innerHeight * 0.6);
    const bits = Array.from({ length: 70 }, () => ({
      x: innerWidth * (0.2 + Math.random() * 0.6),
      y: innerHeight * 0.45,
      vx: (Math.random() - 0.5) * size * 0.025,
      vy: -size * (0.015 + Math.random() * 0.025),
      r: size * (0.012 + Math.random() * 0.018),
      rot: Math.random() * 6,
      vr: (Math.random() - 0.5) * 0.2,
      c: COLORS[Math.floor(Math.random() * COLORS.length)],
    }));
    const t0 = performance.now();
    const frame = (now) => {
      const t = (now - t0) / 1000;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      ctx.globalAlpha = Math.max(0, Math.min(1, 4.5 - t));
      for (const b of bits) {
        b.vy += size * 0.0006;
        b.vx *= 0.99;
        b.x += b.vx;
        b.y += b.vy;
        b.rot += b.vr;
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.rot);
        ctx.fillStyle = b.c;
        starPath(ctx, b.r);
        ctx.fill();
        ctx.restore();
      }
      if (t < 4.5) confettiRaf = requestAnimationFrame(frame);
      else ctx.clearRect(0, 0, innerWidth, innerHeight);
    };
    confettiRaf = requestAnimationFrame(frame);
  }
  function stopConfetti() {
    cancelAnimationFrame(confettiRaf);
    ctx.clearRect(0, 0, cv.width, cv.height);
  }

  $("start").addEventListener("click", start);
  $("again").addEventListener("click", stop);
  $("stop").addEventListener("click", stop);

  Reveal.setup($("stage"));
})();
