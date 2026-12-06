// A little original tune made from synthesized notes, like an old MIDI song.
// 16 bars at 128 bpm last exactly 30 seconds, so each loop matches one 30-second beat,
// and each loop moves up a key so the song builds toward the end.
window.Music = (() => {
  const BPM = 128, BEAT = 60 / BPM, LOOP = 64 * BEAT;
  const LIFT = [0, 2, 4, 5];

  const MELODY = [
    // A
    "E5 .5 G5 .5 C6 1 G5 1 E5 1", "A5 1 G5 .5 E5 .5 C5 2", "F5 .5 A5 .5 C6 1 A5 1 F5 1", "G5 1.5 A5 .5 G5 1 D5 1",
    "E5 .5 G5 .5 C6 1 D6 1 C6 1", "A5 1 C6 .5 A5 .5 E5 2", "F5 1 A5 1 G5 1 B5 1", "C6 3 - 1",
    // B
    "A5 .5 A5 .5 C6 1 A5 .5 G5 .5 F5 1", "G5 .5 G5 .5 B5 1 G5 .5 F5 .5 D5 1", "E5 .5 G5 .5 B5 1 G5 1 E5 1", "A5 .5 B5 .5 C6 1 B5 1 A5 1",
    "F5 1 A5 .5 C6 .5 F6 1 C6 1", "D6 1 B5 .5 G5 .5 D5 2", "E5 .5 G5 .5 C6 .5 E6 .5 D6 1 C6 1", "B5 1 G5 1 D5 1 - 1",
  ];
  const CHORDS = ["C", "A", "F", "G", "C", "A", "FG", "C", "F", "G", "E", "A", "F", "G", "C", "G"];
  const ROOT = { C: 48, D: 50, E: 52, F: 53, G: 55, A: 57 };
  const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const midi = (n) => 12 * (+n[1] + 1) + PC[n[0]];

  const events = [];
  MELODY.forEach((bar, b) => {
    const parts = bar.split(" ");
    let at = b * 4;
    for (let i = 0; i < parts.length; i += 2) {
      const len = +parts[i + 1];
      if (parts[i] !== "-") events.push({ at, len, note: midi(parts[i]), lead: true });
      at += len;
    }
  });
  CHORDS.forEach((c, b) => {
    const roots = c.length === 2 ? [ROOT[c[0]], ROOT[c[0]], ROOT[c[1]], ROOT[c[1]]] : [ROOT[c], ROOT[c], ROOT[c], ROOT[c]];
    roots.forEach((r, i) => events.push({ at: b * 4 + i, len: 0.5, note: (i % 2 ? r + 7 : r) - 12, lead: false }));
  });
  // A bell sparkle in the rest at the end of each loop, landing on the new key at every 30-second mark.
  const CHIME = ["G5", "B5", "D6", "G6"].map((n, i) => ({ at: 63 + i * 0.25, len: 0.5, note: midi(n), bell: true, boost: 1 }));
  events.push(...CHIME, { at: 64, len: 1.5, note: midi("C6"), bell: true, boost: 1, nextKey: true });
  events.sort((a, b) => a.at - b.at);

  // On the last loop, the second half of the final bar becomes a quick run of notes up,
  // in the song's own voice, landing on one last note exactly at 2:00.
  const RUN = ["C5", "E5", "G5", "A5", "C6", "E6", "G6", "A6"]
    .map((n, i) => ({ at: 62 + i * 0.25, len: 0.25, note: midi(n), lead: true }));
  const LANDING = [
    { at: 64, len: 1.5, note: midi("C6"), lead: true },
    { at: 64, len: 1.5, note: midi("C3"), lead: false },
  ];
  const lastLoop = [...events.filter((e) => e.at < 62), ...RUN, ...LANDING].sort((a, b) => a.at - b.at);
  const loopEvents = (loop) => (loop === LIFT.length - 1 ? lastLoop : events);

  let audio, out, timer, t0;

  function play(e, when, lift) {
    const f = 440 * Math.pow(2, (e.note + lift - 69) / 12);
    const dur = e.len * BEAT;
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.type = e.bell ? "sine" : e.lead ? "square" : "triangle";
    o.frequency.value = f;
    const vol = (e.bell ? 0.06 : e.lead ? 0.025 : 0.07) * (e.boost || 0.55);
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(vol, when + 0.01);
    if (e.bell) {
      g.gain.exponentialRampToValueAtTime(0.0001, when + Math.max(dur, 0.3));
    } else {
      g.gain.setValueAtTime(vol, when + dur * 0.6);
      g.gain.linearRampToValueAtTime(0, when + dur * 0.95);
    }
    o.connect(g).connect(out);
    o.start(when);
    o.stop(when + Math.max(dur, 0.3));
  }

  let loopIdx, evIdx;
  function schedule() {
    const until = audio.currentTime + 0.4;
    while (loopIdx < LIFT.length) {
      const list = loopEvents(loopIdx);
      if (evIdx >= list.length) { loopIdx++; evIdx = 0; continue; }
      const e = list[evIdx];
      const when = t0 + loopIdx * LOOP + e.at * BEAT;
      if (when > until) return;
      if (when >= audio.currentTime - 0.01) play(e, when, LIFT[loopIdx + (e.nextKey ? 1 : 0)]);
      evIdx++;
    }
    clearInterval(timer);
  }

  // Just the sparkle ending, for when sound is on but the song isn't playing.
  function flourish(ctx) {
    audio = ctx;
    const end = audio.createGain();
    end.connect(audio.destination);
    const saved = out;
    out = end;
    [...RUN, ...LANDING].forEach((e) => play(e, audio.currentTime + 0.05 + (e.at - 62) * BEAT, LIFT[LIFT.length - 1]));
    out = saved;
  }

  return {
    flourish,
    get playing() { return !!out; },
    start(ctx, elapsedSec) {
      this.stop();
      audio = ctx;
      out = audio.createGain();
      out.gain.value = 1;
      out.connect(audio.destination);
      t0 = audio.currentTime - elapsedSec + 0.05;
      loopIdx = 0; evIdx = 0;
      schedule();
      timer = setInterval(schedule, 100);
    },
    ringOut() {
      clearInterval(timer);
      const o = out;
      out = null;
      setTimeout(() => o?.disconnect(), 4000);
    },
    stop() {
      clearInterval(timer);
      if (out) {
        const o = out;
        o.gain.setTargetAtTime(0, audio.currentTime, 0.08);
        setTimeout(() => o.disconnect(), 500);
        out = null;
      }
    },
  };
})();
