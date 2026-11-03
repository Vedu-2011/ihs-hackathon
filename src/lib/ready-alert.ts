"use client";

// Vibration + chime for the "table ready" moment. Browsers only allow sound after
// the person has touched the page, so we create the AudioContext on their first
// tap/keypress and reuse it later. Every call is wrapped: an alert must never throw.

let audio: AudioContext | null = null;
let listening = false;

function unlockAudio() {
  try {
    const Ctor =
      window.AudioContext ??
      (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!audio && Ctor) audio = new Ctor();
    void audio?.resume();
  } catch {
    audio = null;
  }
}

// Call once on mount: remembers the first interaction so we're allowed to play sound.
export function listenForFirstInteraction() {
  if (listening || typeof window === "undefined") return;
  listening = true;
  const events = ["pointerdown", "keydown", "touchstart"] as const;
  const onFirst = () => {
    unlockAudio();
    events.forEach((e) => window.removeEventListener(e, onFirst));
  };
  events.forEach((e) => window.addEventListener(e, onFirst, { passive: true }));
}

function playChime(ctx: AudioContext) {
  // Two short rising notes.
  [880, 1320].forEach((frequency, i) => {
    const start = ctx.currentTime + i * 0.2;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.3, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.35);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.4);
  });
}

export function alertTableReady() {
  try {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      navigator.vibrate([300, 150, 300]);
    }
  } catch {
    // Vibration not allowed — ignore.
  }
  try {
    if (audio && audio.state !== "closed") playChime(audio);
  } catch {
    // Sound not allowed — ignore.
  }
}
