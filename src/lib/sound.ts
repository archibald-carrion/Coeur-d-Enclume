// All sounds are synthesized with WebAudio — no audio assets needed.
let ctx: AudioContext | null = null;
let enabled = true;

export const setSoundEnabled = (b: boolean) => {
  enabled = b;
};

function ac() {
  if (!ctx) ctx = new AudioContext();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

function tone(a: AudioContext, out: AudioNode, freq: number, start: number, dur: number, peak: number, type: OscillatorType = "sine") {
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(peak, start + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  o.connect(g).connect(out);
  o.start(start);
  o.stop(start + dur + 0.05);
}

function thump(a: AudioContext, out: AudioNode, start: number, len: number, level: number) {
  const buf = a.createBuffer(1, Math.floor(a.sampleRate * len), a.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 3);
  const src = a.createBufferSource();
  const g = a.createGain();
  g.gain.value = level;
  src.buffer = buf;
  src.connect(g).connect(out);
  src.start(start);
}

export type SoundName = "strike" | "anvil" | "levelup" | "click";

export function play(name: SoundName) {
  if (!enabled) return;
  try {
    const a = ac();
    const t = a.currentTime;
    const master = a.createGain();
    master.gain.value = 0.22;
    master.connect(a.destination);
    switch (name) {
      case "strike":
        thump(a, master, t, 0.05, 0.6);
        tone(a, master, 1320, t, 0.22, 0.25);
        tone(a, master, 2970, t, 0.12, 0.1);
        break;
      case "anvil":
        thump(a, master, t, 0.09, 1);
        [523, 1187, 1760, 2490, 3320].forEach((f, i) => tone(a, master, f, t, 1.6 / (i + 1) + 0.2, 0.55 / (i + 1)));
        break;
      case "levelup":
        thump(a, master, t, 0.1, 0.8);
        [262, 330, 392, 523, 659, 784].forEach((f, i) => tone(a, master, f, t + i * 0.11, 0.7, 0.35, "triangle"));
        tone(a, master, 1047, t + 0.7, 1.4, 0.25, "triangle");
        break;
      case "click":
        tone(a, master, 240, t, 0.05, 0.15, "square");
        break;
    }
  } catch {
    /* audio unavailable — stay silent */
  }
}
