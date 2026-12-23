// Little sounds made in the browser (no files), shared by Quiz Night and the Auction Center.
// Phones only allow web sound after a tap on the page, so the sound system is woken up on the first tap.
// iPhones also mute web sound on silent mode unless the page asks for "playback" audio, which we do.
let AC: AudioContext | null = null;
function ctx() {
  try {
    const nav: any = navigator; if (nav.audioSession && nav.audioSession.type !== 'playback') nav.audioSession.type = 'playback';   // iPhone: play even on silent
    AC = AC || new (window.AudioContext || (window as any).webkitAudioContext)();
    if (AC.state === 'suspended') AC.resume().catch(() => { });
    return AC;
  } catch { return null; }
}
export function unlockSound() {
  const c = ctx(); if (!c) return;
  try { const b = c.createBuffer(1, 1, 22050), s = c.createBufferSource(); s.buffer = b; s.connect(c.destination); s.start(0); } catch { /* */ }   // a silent blip inside the tap
}
if (typeof window !== 'undefined') {
  const once = () => { unlockSound(); ['pointerdown', 'touchend', 'keydown', 'click'].forEach(e => window.removeEventListener(e, once, true)); };
  ['pointerdown', 'touchend', 'keydown', 'click'].forEach(e => window.addEventListener(e, once, true));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && AC?.state === 'suspended') AC.resume().catch(() => { }); });
}
export function tone(f: number, ms: number, type: OscillatorType = 'sine', vol = 0.12) {
  const c = ctx(); if (!c) return;
  try { const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = f; o.connect(g); g.connect(c.destination); const t = c.currentTime + 0.01;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000); o.start(t); o.stop(t + ms / 1000 + 0.02); } catch { /* no sound */ }
}
// vibration works on Android; iPhones don't allow websites to vibrate (we flash the screen instead)
export const canVibrate = () => typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
export function buzz(p: number | number[]) { try { navigator.vibrate?.(p); } catch { /* */ } }
// a short colour flash over the whole screen (the iPhone stand-in for vibration)
export function flash(color: 'green' | 'red' | 'gold') {
  try { const d = document.createElement('div'); d.className = 'sound-flash'; d.style.boxShadow = `inset 0 0 0 9999px ${color === 'green' ? 'rgba(34,197,94,.28)' : color === 'red' ? 'rgba(239,68,68,.30)' : 'rgba(245,185,66,.25)'}`;
    document.body.appendChild(d); setTimeout(() => d.remove(), 650); } catch { /* */ }
}
