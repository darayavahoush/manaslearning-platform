/* eslint-disable react/no-unescaped-entities, @next/next/no-img-element */
import React, {
  useState,
  useEffect,
  useRef,
  useMemo,
  useCallback,
  useContext,
  createContext,
} from "react";
import "./InTheirWorld.css";
import "./media/media.css";
import Illustration from "./media/Illustration";
import CueIcon from "./media/CueIcon";
import EffectsToggle from "./media/EffectsToggle";
import QuietCorner from "./media/QuietCorner";

/* ============================================================
   In Their World
   A field guide for parents & teachers — four short interactive
   simulations (autism, ADHD, dyslexia, speech/language), each
   framed as a task you attempt and get rated on, with synthesized
   ambient audio, plus real prevalence data (US/global AND India)
   and practical strategies.

   Drop-in usage:
     import InTheirWorld from "./InTheirWorld";
     <InTheirWorld />
   ============================================================ */

/* Smoothly scroll a section into view by id — used by the module TOC and by
   the facts conveyor once it's cycled through everything. */
function scrollToId(id) {
  if (typeof document === "undefined") return;
  const el = document.getElementById(id);
  if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
}

const ACCENT_HEX = {
  landing: "59,130,246",
  autism: "59,130,246",
  adhd: "245,158,11",
  dyslexia: "30,117,93",
  speech: "140,66,44",
  dyscalculia: "29,133,133",
  dysgraphia: "178,89,40",
  auditory: "44,82,130",
  executive: "46,125,50",
};
const ACCENT_HEX_DARK = {
  landing: "86,210,177",
  autism: "86,210,177",
  adhd: "210,160,86",
  dyslexia: "52,211,153",
  speech: "210,115,86",
  dyscalculia: "77,208,225",
  dysgraphia: "255,138,101",
  auditory: "99,179,237",
  executive: "129,199,132",
};

/* ---------------- Error boundary ----------------
   A runtime error inside any one module (a bad simulation state, a
   malformed fact, whatever) used to blank the whole screen with no way
   back. This catches it at the module level and offers a way out instead. */
class ModuleErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(error, info) {
    console.error("In Their World — module crashed:", error, info);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="itw-error-boundary">
          <div className="itw-error-icon" aria-hidden="true">⚠️</div>
          <h2>Something went wrong</h2>
          <p>This module hit an unexpected error. Your progress elsewhere is safe — head back and try again.</p>
          <button
            type="button"
            className="itw-btn-primary"
            onClick={() => {
              this.setState({ hasError: false });
              this.props.onBack?.();
            }}
          >
            ← Back to all modules
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

/* ---------------- Settings context (sound) ---------------- */

const SettingsContext = createContext({ soundOn: false, setSoundOn: () => {} });

/* ---------------- Real media assets ----------------
   Sourced from the Hugging Face dataset at
   https://huggingface.co/datasets/anabaena/autism-profile-assets, but
   pulled down into public/sounds and public/videos at BUILD time (see
   scripts/fetch-assets.mjs + the "prebuild"/"predev" scripts in
   package.json) rather than fetched by the browser at runtime — a
   straight browser fetch to huggingface.co from another site was hanging
   indefinitely for some visitors, so the build now fetches once,
   server-side, and the deployed site serves everything same-origin. */

// Exact filename extension for each sound "kind", as uploaded to HF.
const SOUND_FILE_EXT = {
  announce: "mp3",
  argue: "mp3",
  bell: "mp3",
  buzzphone: "mp3",
  call: "mp3",
  crash: "mp3",
  flicker: "mp3",
  footsteps: "mp3",
  glare: "mp3",
  hum: "mp3",
  laugh: "mp3",
  rustle: "mp3",
  scrape: "mp3",
  screech: "mp3",
  shout: "mp3",
  slam: "mp3",
  tap: "mp3",
  tray: "mp3",
  whir: "mp3",
  // Pre-rendered Indian English teacher clips (see scripts/generate-teacher-audio.py).
  // Played through Web Audio so the classroom noise can genuinely mask them.
  teacher_full: "mp3",
  teacher_c1: "mp3",
  teacher_c2: "mp3",
  teacher_c3: "mp3",
};

/* ---------------- Audio engine (Web Audio API) ----------------
   Every kind below has a synthesized fallback. Real recorded clips are
   served from /sounds/<kind>.<ext> (see SOUND_FILE_EXT for which kinds
   have one and what extension) — same-origin, fetched at build time as
   described above. A kind missing from that map, or a fetch that fails
   (file genuinely absent, offline), just falls back to the synthesized
   version below — nothing breaks either way. */

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.enabled = false; // Off by default (explicit opt-in only)
    this.drones = new Map();
    this.loops = new Map();
    this.samples = new Map(); // kind -> decoded AudioBuffer, once loaded
    this.sampleMissing = new Set(); // kinds we've confirmed have no file
    this.samplePending = new Set(); // kinds currently being fetched
  }

  setEnabled(val) {
    this.enabled = Boolean(val);
    if (!this.enabled) {
      this.stopAll();
    } else if (this.master && this.ctx) {
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setValueAtTime(0.25, now);
    }
  }

  ensure() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.25; // Master safety volume ceiling
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") this.ctx.resume();
    // Restore master volume if previously ramped to near-zero by stopAll
    if (this.master && this.master.gain.value < 0.05) {
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setValueAtTime(0.25, now);
    }
    return this.ctx;
  }

  stopAll() {
    for (const id of Array.from(this.drones.keys())) {
      this.stopDrone(id);
    }
    if (this.loops) {
      for (const id of Array.from(this.loops.keys())) {
        this.stopLoop(id);
      }
    }
    if (this.master && this.ctx) {
      try {
        const now = this.ctx.currentTime;
        this.master.gain.cancelScheduledValues(now);
        this.master.gain.setValueAtTime(0.0001, now);
      } catch {}
    }
  }

  setMasterGain(val, rampSec = 0.18) {
    if (!this.enabled) return;
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const now = ctx.currentTime;
    const target = Math.max(0.0001, Math.min(0.25, val));
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(this.master.gain.value, now);
    this.master.gain.linearRampToValueAtTime(target, now + Math.max(0.15, rampSec));
  }

  loadSample(kind) {
    if (this.samples.has(kind) || this.sampleMissing.has(kind) || this.samplePending.has(kind)) return;
    if (typeof window === "undefined") return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!this.ctx) {
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.25;
      this.master.connect(this.ctx.destination);
    }
    const ext = SOUND_FILE_EXT[kind];
    if (!ext) {
      this.sampleMissing.add(kind);
      return;
    }
    this.samplePending.add(kind);
    fetch(`/sounds/${kind}.${ext}`)
      .then((res) => {
        if (!res.ok) throw new Error("missing");
        return res.arrayBuffer();
      })
      .then((buf) => this.ctx.decodeAudioData(buf))
      .then((decoded) => {
        this.samples.set(kind, decoded);
        this.samplePending.delete(kind);
      })
      .catch(() => {
        this.sampleMissing.add(kind);
        this.samplePending.delete(kind);
      });
  }

  playSample(kind, gain = 1) {
    const ctx = this.ensure();
    if (!ctx) return false;
    const playBuf = (buffer) => {
      try {
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        const g = ctx.createGain();
        const target = Math.max(0.08, Math.min(1.5, gain)) * 0.85;
        g.gain.setValueAtTime(0.0001, ctx.currentTime);
        g.gain.linearRampToValueAtTime(target, ctx.currentTime + 0.04);
        src.connect(g);
        g.connect(this.master);
        src.start();
      } catch {}
    };

    const buffer = this.samples.get(kind);
    if (buffer) {
      playBuf(buffer);
      return true;
    }
    const ext = SOUND_FILE_EXT[kind] || "mp3";
    fetch(`/sounds/${kind}.${ext}`)
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .then((buf) => (buf ? ctx.decodeAudioData(buf) : null))
      .then((decoded) => {
        if (decoded) {
          this.samples.set(kind, decoded);
          playBuf(decoded);
        }
      })
      .catch(() => {});
    return true;
  }

  // Plays a longer clip (e.g. the teacher's voice) through the same mixer as the
  // noise, and hands back { stop, gain } so the caller can duck it under a masking
  // noise. Resolves to null if the clip is not available (caller falls back to TTS).
  async playClip(kind, { gain = 1, onEnded } = {}) {
    const ctx = this.ensure();
    if (!ctx) return null;
    let buffer = this.samples.get(kind);
    if (!buffer) {
      if (this.sampleMissing.has(kind)) return null;
      try {
        const ext = SOUND_FILE_EXT[kind] || "mp3";
        const res = await fetch(`/sounds/${kind}.${ext}`);
        if (!res.ok) throw new Error("missing");
        buffer = await ctx.decodeAudioData(await res.arrayBuffer());
        this.samples.set(kind, buffer);
      } catch {
        this.sampleMissing.add(kind);
        return null;
      }
    }
    try {
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const g = ctx.createGain();
      g.gain.value = gain;
      src.connect(g);
      g.connect(this.master);
      src.onended = () => onEnded && onEnded();
      src.start();
      return {
        gain: g,
        base: gain,
        duration: buffer.duration,
        stop: () => {
          try { src.onended = null; src.stop(); } catch {}
        },
      };
    } catch {
      return null;
    }
  }

  // Briefly drops a clip's level (a chair scrape landing on top of a word).
  duckClip(handle, { to = 0.2, hold = 0.9 } = {}) {
    if (!handle || !this.ctx) return;
    const t = this.ctx.currentTime;
    const g = handle.gain.gain;
    try {
      g.cancelScheduledValues(t);
      g.setValueAtTime(g.value, t);
      g.linearRampToValueAtTime(to, t + 0.08);
      g.setValueAtTime(to, t + hold);
      g.linearRampToValueAtTime(handle.base, t + hold + 0.3);
    } catch {}
  }

  // Continuous bed (HVAC hum, student chatter). Uses the recorded clip when it can be
  // loaded, otherwise a synthesized noise bed, so the room is never silent. A per-id
  // request counter makes sure a loop whose fetch finishes AFTER stopLoop() never starts.
  loopSample(id, kind, gain = 0.5) {
    const ctx = this.ensure();
    if (!ctx) return false;
    this.stopLoop(id);
    if (!this.loopReq) this.loopReq = new Map();
    const req = (this.loopReq.get(id) || 0) + 1;
    this.loopReq.set(id, req);
    const stale = () => this.loopReq.get(id) !== req;

    const register = (src, g) => {
      if (!this.loops) this.loops = new Map();
      this.loops.set(id, { src, g });
    };

    const playLoop = (buffer) => {
      if (stale()) return;
      try {
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.loop = true;
        const g = ctx.createGain();
        const target = Math.max(0.05, Math.min(1.2, gain)) * 0.75;
        g.gain.setValueAtTime(0.0001, ctx.currentTime);
        g.gain.linearRampToValueAtTime(target, ctx.currentTime + 0.15);
        src.connect(g);
        g.connect(this.master);
        src.start();
        register(src, g);
      } catch {}
    };

    const synthLoop = () => {
      if (stale()) return;
      try {
        const len = Math.floor(ctx.sampleRate * 2);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = buf.getChannelData(0);
        let last = 0;
        for (let i = 0; i < len; i++) {
          last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; // brown noise
          d[i] = last * 3.5;
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        const f = ctx.createBiquadFilter();
        if (kind === "hum") {
          f.type = "lowpass";
          f.frequency.value = 260;
        } else {
          f.type = "bandpass";
          f.frequency.value = 900;
          f.Q.value = 0.7;
        }
        const g = ctx.createGain();
        const target = Math.max(0.05, Math.min(1.2, gain)) * (kind === "hum" ? 1.1 : 0.9);
        g.gain.setValueAtTime(0.0001, ctx.currentTime);
        g.gain.linearRampToValueAtTime(target, ctx.currentTime + 0.2);
        src.connect(f);
        f.connect(g);
        g.connect(this.master);
        src.start();
        register(src, g);
      } catch {}
    };

    const buffer = this.samples.get(kind);
    if (buffer) {
      playLoop(buffer);
      return true;
    }

    const ext = SOUND_FILE_EXT[kind] || "mp3";
    fetch(`/sounds/${kind}.${ext}`)
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .then((buf) => (buf ? ctx.decodeAudioData(buf) : null))
      .then((decoded) => {
        if (decoded) {
          this.samples.set(kind, decoded);
          playLoop(decoded);
        } else {
          synthLoop();
        }
      })
      .catch(() => synthLoop());
    return true;
  }

  stopLoop(id) {
    if (!this.loopReq) this.loopReq = new Map();
    this.loopReq.set(id, (this.loopReq.get(id) || 0) + 1); // invalidate any in-flight start
    if (!this.loops || !this.loops.has(id)) return;
    const item = this.loops.get(id);
    try {
      if (this.ctx) {
        item.g.gain.setValueAtTime(item.g.gain.value, this.ctx.currentTime);
        item.g.gain.linearRampToValueAtTime(0.0001, this.ctx.currentTime + 0.15);
        setTimeout(() => {
          try { item.src.stop(); } catch {}
        }, 180);
      } else {
        item.src.stop();
      }
    } catch {}
    this.loops.delete(id);
  }

  tone({ freq = 440, type = "sine", duration = 0.2, gain = 0.14, detune = 0, delay = 0 } = {}) {
    const ctx = this.ensure();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    osc.detune.value = detune;
    g.gain.value = 0;
    osc.connect(g);
    g.connect(this.master);
    const start = ctx.currentTime + delay;
    g.gain.setValueAtTime(0, start);
    g.gain.linearRampToValueAtTime(gain, start + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.start(start);
    osc.stop(start + duration + 0.05);
  }

  sweep({ from = 800, to = 200, duration = 0.35, type = "sawtooth", gain = 0.12 } = {}) {
    const ctx = this.ensure();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, to), ctx.currentTime + duration);
    g.gain.value = 0;
    osc.connect(g);
    g.connect(this.master);
    g.gain.linearRampToValueAtTime(gain, ctx.currentTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
    osc.start();
    osc.stop(ctx.currentTime + duration + 0.05);
  }

  noiseBurst({ duration = 0.25, gain = 0.09, filterFreq = 1800, type = "bandpass" } = {}) {
    const ctx = this.ensure();
    if (!ctx) return;
    const bufferSize = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filt = ctx.createBiquadFilter();
    filt.type = type;
    filt.frequency.value = filterFreq;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(filt);
    filt.connect(g);
    g.connect(this.master);
    src.start();
  }

  startDrone(id, { freqs = [110, 165], type = "sawtooth" } = {}) {
    const ctx = this.ensure();
    if (!ctx || this.drones.has(id)) return;
    const g = ctx.createGain();
    g.gain.value = 0.0001;
    g.connect(this.master);
    const oscs = freqs.map((f) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f;
      o.connect(g);
      o.start();
      return o;
    });
    this.drones.set(id, { g, oscs });
  }

  setDroneGain(id, value) {
    const d = this.drones.get(id);
    if (!d) return;
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    d.g.gain.cancelScheduledValues(now);
    d.g.gain.setValueAtTime(d.g.gain.value, now);
    d.g.gain.linearRampToValueAtTime(Math.max(0.0001, value), now + 0.18);
  }

  stopDrone(id) {
    const d = this.drones.get(id);
    if (!d) return;
    const ctx = this.ctx;
    if (ctx) {
      const now = ctx.currentTime;
      d.g.gain.cancelScheduledValues(now);
      d.g.gain.setValueAtTime(d.g.gain.value, now);
      d.g.gain.linearRampToValueAtTime(0.0001, now + 0.18);
      setTimeout(() => {
        d.oscs.forEach((o) => {
          try {
            o.stop();
          } catch {}
        });
      }, 200);
    } else {
      d.oscs.forEach((o) => {
        try {
          o.stop();
        } catch {}
      });
    }
    this.drones.delete(id);
  }

  // A short, distinct sound tied to a *specific* sensory event (a chair
  // scraping, a laugh, a slammed door) rather than generic static — each
  // kind gets its own small signature built from the primitives above.
  // If a real recorded clip has been dropped into public/sounds/ for this
  // kind (see the loader above), that plays instead of the synthesis.
  cue(kind, gain = 1) {
    const g = Math.max(0.15, Math.min(1.4, gain));
    if (this.samples.has(kind)) {
      this.playSample(kind, g);
      return;
    }
    if (!this.sampleMissing.has(kind)) this.loadSample(kind);
    switch (kind) {
      case "laugh":
        this.tone({ freq: 500, type: "triangle", duration: 0.09, gain: 0.12 * g });
        this.tone({ freq: 640, type: "triangle", duration: 0.09, gain: 0.12 * g, delay: 0.1 });
        this.tone({ freq: 580, type: "triangle", duration: 0.13, gain: 0.11 * g, delay: 0.21 });
        break;
      case "bell":
        this.tone({ freq: 1050, type: "sine", duration: 0.35, gain: 0.14 * g });
        this.tone({ freq: 1050, type: "sine", duration: 0.3, gain: 0.1 * g, delay: 0.38 });
        break;
      case "scrape":
      case "screech":
        // A real scrape/screech is mostly noise, not a clean tone — layer a
        // filtered noise burst under the pitch sweep so it rasps instead of whistling.
        this.sweep({ from: 900, to: 2600, duration: 0.35, type: "sawtooth", gain: 0.09 * g });
        this.noiseBurst({ duration: 0.32, gain: 0.1 * g, filterFreq: 2000, type: "bandpass" });
        break;
      case "buzzphone":
        for (let i = 0; i < 5; i++) this.tone({ freq: 180, type: "square", duration: 0.05, gain: 0.07 * g, delay: i * 0.06 });
        break;
      case "slam":
        this.noiseBurst({ duration: 0.18, gain: 0.16 * g, filterFreq: 400, type: "lowpass" });
        break;
      case "crash":
        this.noiseBurst({ duration: 0.28, gain: 0.13 * g, filterFreq: 2600, type: "highpass" });
        break;
      case "shout":
        // Voice-like yelling: a noisy core plus two slightly-detuned tones
        // (rough stand-in for vocal formants) instead of one clean sawtooth.
        this.noiseBurst({ duration: 0.22, gain: 0.11 * g, filterFreq: 1400, type: "bandpass" });
        this.tone({ freq: 300, type: "sawtooth", duration: 0.24, gain: 0.09 * g, detune: -15, delay: 0.01 });
        this.tone({ freq: 340, type: "sawtooth", duration: 0.22, gain: 0.07 * g, detune: 20, delay: 0.03 });
        break;
      case "whir":
      case "hum":
        this.tone({ freq: 150, type: "sawtooth", duration: 0.5, gain: 0.06 * g });
        break;
      case "footsteps":
        this.tone({ freq: 90, type: "triangle", duration: 0.09, gain: 0.1 * g });
        this.tone({ freq: 90, type: "triangle", duration: 0.09, gain: 0.1 * g, delay: 0.28 });
        break;
      case "argue":
        // Two overlapping voices, not two clean beeps.
        this.noiseBurst({ duration: 0.16, gain: 0.06 * g, filterFreq: 1100, type: "bandpass" });
        this.tone({ freq: 340, type: "sawtooth", duration: 0.14, gain: 0.06 * g, detune: -10 });
        this.tone({ freq: 420, type: "sawtooth", duration: 0.14, gain: 0.06 * g, detune: 15, delay: 0.1 });
        break;
      case "rustle":
        this.noiseBurst({ duration: 0.14, gain: 0.05 * g, filterFreq: 3400, type: "highpass" });
        break;
      case "tray":
        this.noiseBurst({ duration: 0.3, gain: 0.14 * g, filterFreq: 2200, type: "bandpass" });
        break;
      case "tap":
        this.tone({ freq: 900, type: "square", duration: 0.03, gain: 0.06 * g });
        this.tone({ freq: 900, type: "square", duration: 0.03, gain: 0.06 * g, delay: 0.14 });
        break;
      case "call":
        this.tone({ freq: 500, type: "sine", duration: 0.18, gain: 0.1 * g });
        this.tone({ freq: 500, type: "sine", duration: 0.18, gain: 0.1 * g, delay: 0.35 });
        break;
      case "flicker":
        this.tone({ freq: 2200, type: "square", duration: 0.02, gain: 0.03 * g });
        this.tone({ freq: 2200, type: "square", duration: 0.02, gain: 0.03 * g, delay: 0.08 });
        break;
      // PA/tannoy-style announcement — starts low and climbs, rather than
      // the high-to-low "alarm" sweeps used elsewhere in this file.
      case "announce":
        this.sweep({ from: 220, to: 1500, duration: 0.6, type: "sine", gain: 0.09 * g });
        break;
      // A sudden glare (storefront glass, a camera flash, sun off a slide) —
      // paired in AutismSim with an actual full-screen bright flash.
      case "glare":
        this.tone({ freq: 1900, type: "sine", duration: 0.14, gain: 0.05 * g });
        break;
      case "bark":
        this.tone({ freq: 220, type: "sawtooth", duration: 0.08, gain: 0.12 * g });
        this.tone({ freq: 180, type: "sawtooth", duration: 0.09, gain: 0.1 * g, delay: 0.15 });
        break;
      default:
        this.noiseBurst({ duration: 0.15, gain: 0.08 * g });
    }
  }
}

const audio = new AudioEngine();

let cachedVoices = [];
if (typeof window !== "undefined" && window.speechSynthesis) {
  cachedVoices = window.speechSynthesis.getVoices() || [];
  window.speechSynthesis.addEventListener("voiceschanged", () => {
    cachedVoices = window.speechSynthesis.getVoices() || [];
  });
}

function isIndianVoice(v) {
  if (!v) return false;
  const l = (v.lang || "").toLowerCase().replace("_", "-");
  if (l.startsWith("en-in") || l.startsWith("hi-in")) return true;
  const n = (v.name || "").toLowerCase();
  return ["rishi", "veena", "neerja", "heera", "ravi", "prabhat", "kavya", "geeta", "lekha", "india"].some((kw) => n.includes(kw));
}

function findIndianVoice() {
  if (typeof window === "undefined" || !window.speechSynthesis) return null;
  const fresh = window.speechSynthesis.getVoices() || [];
  if (fresh.length > 0) cachedVoices = fresh;
  const voices = cachedVoices;
  if (!voices || voices.length === 0) return null;

  // 1. Direct Indian English match: lang is en-IN or en_IN
  const inLang = voices.find((v) => {
    const l = (v.lang || "").toLowerCase().replace("_", "-");
    return l === "en-in" || l.startsWith("en-in");
  });
  if (inLang) return inLang;

  // 2. Specific Indian voice names (macOS Rishi/Lekha/Veena, Windows Heera/Ravi/Neerja, Android/Chrome)
  const indianKeywords = ["rishi", "lekha", "veena", "neerja", "heera", "ravi", "prabhat", "kavya", "geeta", "india", "indian"];
  const nameMatch = voices.find((v) => {
    const n = (v.name || "").toLowerCase();
    return indianKeywords.some((kw) => n.includes(kw));
  });
  if (nameMatch) return nameMatch;

  // 3. Fallback: English voice
  return voices.find((v) => {
    const l = (v.lang || "").toLowerCase();
    const n = (v.name || "").toLowerCase();
    return l.startsWith("en") && !n.includes("whisper");
  }) || voices[0];
}

function speakText(text, { rate = 1, pitch = 1, volume = 0.9 } = {}) {
  if (typeof window === "undefined" || !window.speechSynthesis || !text) return;
  try {
    if (window.speechSynthesis.paused) window.speechSynthesis.resume();
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en-IN";
    u.rate = rate;
    u.pitch = pitch;
    u.volume = volume;
    const match = findIndianVoice();
    if (match) u.voice = match;
    window.speechSynthesis.speak(u);
  } catch {
    /* speech synthesis unavailable — visual/audio-tone feedback still works */
  }
}

/* ---------------- Landing ---------------- */

const MODULES = [
  {
    key: "autism",
    tag: "Sensory filtering",
    name: "Autism",
    sub: "Sensory Worlds",
    blurb: "Sensory processing, filtering, and why an everyday environment can feel overwhelming.",
    image: "/decor/itw/autism-environment.webp",
    statBig: "~1 in 100",
    statRest: "children under 10 in India (INCLEN Trust, PLOS Medicine)",
  },
  {
    key: "adhd",
    tag: "Attention regulation",
    name: "ADHD",
    sub: "A Mind With Too Many Open Tabs",
    blurb: "Holding focus on an assignment when competing pings, stray thoughts, and tabs pull equally.",
    image: "/decor/itw/adhd-workspace-scene.webp",
    statBig: "~6.3%–7.1%",
    statRest: "pooled prevalence, Indian children (Chauhan 2022, Joseph & Devu 2019)",
  },
  {
    key: "dyslexia",
    tag: "Reading & decoding",
    name: "Dyslexia",
    sub: "Words on Paper",
    blurb: "Decoding text when letter-sound translation requires intense, continuous mental effort.",
    image: "/decor/itw/dyslexia-environment.webp",
    statBig: "10–15%",
    statRest: "of Indian children, estimated dyslexic (Dyslexia Association of India)",
  },
  {
    key: "speech",
    tag: "Communication & timing",
    name: "Speech & Language",
    sub: "Finding the Words",
    blurb: "Knowing what you want to say while words take longer to formulate under social pressure.",
    image: "/decor/itw/communication-environment.webp",
    statBig: "~1 in 11",
    statRest: "at-risk children found to have one on evaluation (Indian rural screening study)",
  },
  {
    key: "dyscalculia",
    tag: "Numerical reasoning",
    name: "Dyscalculia",
    sub: "Do the Math",
    blurb: "Working with quantities, proportions, and mental maths when numbers lack spatial anchors.",
    image: "/decor/itw/dyscalculia-environment.webp",
    statBig: "~5.6%–8.2%",
    statRest: "estimated prevalence in Indian school cohorts (Scaria et al., 2023 meta-analysis)",
  },
  {
    key: "dysgraphia",
    tag: "Motor & transcription",
    name: "Dysgraphia",
    sub: "Write It Down",
    blurb: "Translating rich, fluent thought into physical text when the motor transcription pathway is strained.",
    image: "/decor/itw/dysgraphia-environment.webp",
    statBig: "10%–14%",
    statRest: "of students with learning differences experience severe written expression barriers (Indian J Pediatr)",
  },
  {
    key: "auditory",
    tag: "Listening in noise",
    name: "Auditory Processing",
    sub: "Hear It Right",
    blurb: "Extracting critical verbal instructions in a noisy room where background sounds compete with speech.",
    image: "/decor/itw/auditory-processing-environment.webp",
    statBig: "~3%–5%",
    statRest: "of school-aged children experience Central Auditory Processing differences (Jerger & Musiek, AIISH)",
  },
  {
    key: "executive",
    tag: "Planning & sequencing",
    name: "Executive Functioning",
    sub: "Where Do I Start?",
    blurb: "Initiating, prioritizing, and sequencing multiple competing tasks when everything feels equally urgent.",
    image: "/decor/itw/executive-functioning-environment.webp",
    statBig: "30%–40%",
    statRest: "overlap with ADHD, autism & learning differences; affects working memory & initiation (Diamond, 2013)",
  },
];

const MODULE_ICONS = {
  autism: (
    <svg viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M6 20c3-7 7-7 8 0s5 7 8 0 5-7 8 0 3 7 4 7" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  adhd: (
    <svg viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="20" cy="20" r="4.5" fill="currentColor" />
      <path d="M20 4v7M20 29v7M4 20h7M29 20h7M9 9l5 5M26 26l5 5M31 9l-5 5M14 26l-5 5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  ),
  dyslexia: (
    <svg viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
      <text x="7" y="27" fontFamily="Nunito, sans-serif" fontWeight="800" fontSize="22" fill="currentColor">b</text>
      <text x="20" y="27" fontFamily="Nunito, sans-serif" fontWeight="800" fontSize="22" fill="currentColor" transform="scale(-1,1) translate(-40,0)">b</text>
    </svg>
  ),
  speech: (
    <svg viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M8 12a4 4 0 0 1 4-4h16a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H16l-6 6v-6a4 4 0 0 1-2-3.4V12Z" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M14 17h12M14 21h7" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  ),
  dyscalculia: (
    <svg viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="7" y="7" width="26" height="26" rx="6" stroke="currentColor" strokeWidth="2.4" />
      <path d="M14 15h12M20 11v8M14 26h12" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="20" cy="26" r="2" fill="currentColor" />
    </svg>
  ),
  dysgraphia: (
    <svg viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M10 30l4.5-1.5L27 16l-3-3L11.5 25.5L10 30Z" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M7 33c4-1 9 1 13-1s7-3 13-1" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  ),
  auditory: (
    <svg viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M8 20a12 12 0 0 1 24 0v4a5 5 0 0 1-5 5h-1a3 3 0 0 1-3-3v-4a3 3 0 0 1 3-3h6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M12 19h2a3 3 0 0 1 3 3v4a3 3 0 0 1-3 3h-2" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  ),
  executive: (
    <svg viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="8" y="8" width="24" height="24" rx="5" stroke="currentColor" strokeWidth="2.2" />
      <path d="M13 15l2.5 2.5L20 13M23 15h4M13 22l2.5 2.5L20 20M23 22h4" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
};

const SOON_STORIES = [
  {
    key: "downsyndrome",
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 22v-9" />
        <path d="M9 8a5 5 0 0 1 8-3 5 5 0 0 1-5 8c-3 0-5-2-5-5a5 5 0 0 1 2-4" />
        <path d="M15 13a4 4 0 0 0-4-4" />
      </svg>
    ),
    name: "Down Syndrome & Developmental Pacing",
    sub: "Growing at My Own Pace",
    blurb: "An interactive first-person story of Aarav: celebrating strengths, visual learning, and everyday milestones.",
    image: "/decor/itw/itw-ds-story-cover.webp",
    meta: "Interactive Story Experience",
    badge: "Illustrated Story",
  },
  {
    key: "dayineyes",
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 10a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2Z" />
        <path d="M9 6V4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2" />
        <path d="M8 21v-5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v5" />
        <line x1="8" y1="10" x2="16" y2="10" />
      </svg>
    ),
    name: "A Day Through My Eyes",
    sub: "The Inclusive School Day Walkthrough",
    blurb: "Step into an everyday school day and switch between Sensory, Attention, Communication, and Supported Classroom lenses.",
    image: "/decor/itw/itw-dayineyes-cover.webp",
    meta: "Perspective Lens Exhibit",
    badge: "Perspective Lens",
  },
];

const HOW_STEPS = [
  { n: 1, title: "Choose an experience", text: "Select a topic to explore." },
  { n: 2, title: "Try the activity", text: "Step into a short, everyday scenario." },
  { n: 3, title: "Understand what it may mean", text: "See key insights and ways to support." },
];

const INTRO_VIGNETTES = {
  autism: { src: "/decor/itw/itw-autism-sticker.webp", label: "Sensory Processing in Real Life" },
  adhd: { src: "/decor/itw/itw-adhd-sticker.webp", label: "A Mind With Dynamic Currents" },
  dyslexia: { src: "/decor/itw/dyslexia-sticker.webp", label: "Phonological Decoding & Fluency" },
  speech: { src: "/decor/itw/speech-sticker.webp", label: "Expressive Communication & AAC" },
  dyscalculia: { src: "/decor/itw/dyscalculia-sticker.webp", label: "Visual Number Sense & Magnitude" },
  dysgraphia: { src: "/decor/itw/dysgraphia-sticker.webp", label: "Graphomotor Pathway & Expression" },
  auditory: { src: "/decor/itw/auditory-sticker.webp", label: "Classroom Acoustic Perception" },
  executive: { src: "/decor/itw/executive-sticker.webp", label: "Working Memory & Initiation" },
};

function IntroVignette({ moduleKey }) {
  const item = INTRO_VIGNETTES[moduleKey] || INTRO_VIGNETTES.autism;
  return (
    <div className="itw-flow-sticker-panel" aria-hidden="true">
      <div className="itw-flow-sticker-glow" />
      <img src={item.src} alt="" className="itw-flow-sticker-img" loading="eager" />
      <span className="itw-flow-sticker-badge">{item.label}</span>
    </div>
  );
}

function SoonCard({ c, onSelect }) {
  return (
    <button
      type="button"
      className="itw-mcard itw-story-card"
      data-m={c.key}
      onClick={() => onSelect && onSelect(c.key)}
      style={{ textAlign: "left" }}
    >
      <div className="itw-mcard-banner-wrap">
        <img src={c.image} alt="" className="itw-mcard-banner" loading="lazy" decoding="async" />
        <span className="itw-mcard-status-pill">{c.badge || "Story"}</span>
      </div>
      <div className="itw-mcard-body">
        <div className="itw-mcard-top">
          <div className="itw-mcard-icon" aria-hidden="true">{c.icon}</div>
          <div className="itw-story-eyebrow">
            <span className="itw-story-eyebrow-kind">{c.meta}</span>
            <span className="itw-story-eyebrow-sub">{c.sub}</span>
          </div>
        </div>
        <h3>{c.name}</h3>
        <p>{c.blurb}</p>
        <div className="itw-soon-meta itw-story-cta">
          {c.key === "dayineyes" ? "Open the exhibit" : "Read the story"} <span aria-hidden="true">→</span>
        </div>
      </div>
    </button>
  );
}

function Landing({ onSelect }) {
  const pick = (keys) => keys.map((k) => MODULES.find((m) => m.key === k)).filter(Boolean);
  const renderCard = (m) => (
    <button key={m.key} className="itw-mcard" data-m={m.key} onClick={() => onSelect(m.key)}>
      <div className="itw-mcard-banner-wrap">
        <img src={m.image} alt="" className="itw-mcard-banner" loading="lazy" decoding="async" />
        <span className="itw-mcard-status-pill">Interactive</span>
      </div>
      <div className="itw-mcard-body">
        <div className="itw-mcard-top">
          <div className="itw-mcard-icon">{MODULE_ICONS[m.key]}</div>
          <div>
            <div className="itw-tag">{m.tag}</div>
            <div style={{ fontSize: 13, fontWeight: 700, color: "var(--itw-muted)", marginTop: 2 }}>{m.sub}</div>
          </div>
        </div>
        <h3>{m.name}</h3>
        <p>{m.blurb}</p>
        <div className="itw-mcard-bottom">
          <div className="itw-enter">
            Explore Experience
            <svg viewBox="0 0 20 20" fill="none"><path d="M4 10h11M10 5l5 5-5 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
          </div>
        </div>
      </div>
    </button>
  );

  return (
    <section className="itw-view">
      <div className="itw-blob itw-blob-1" />
      <div className="itw-blob itw-blob-2" />
      <div className="itw-blob itw-blob-3" />

      <div className="itw-hero">
        <div className="itw-masthead">
          <div className="itw-eyebrow itw-rise itw-rise-1">Experience What They Feel</div>
          <h1 className="itw-title itw-rise itw-rise-2">
            Step into their <span className="itw-accent-word">world<svg className="itw-squiggle" viewBox="0 0 160 14" preserveAspectRatio="none"><path d="M2 9c14-10 26-10 40 0s26 10 40 0 26-10 40 0 26 10 36 2" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round"/></svg></span>,<br />just for a few minutes.
          </h1>
          <p className="itw-lede itw-rise itw-rise-3">
            Some learning differences are difficult to see from the outside. Short, hands-on
            experiences let you feel a small part of what reading, focusing, sensory input and
            speaking out loud can be like for some children — each one paired with real data
            and practical steps you can use right away.
          </p>
          <div className="itw-hero-actions itw-rise itw-rise-4">
            <button className="itw-cta itw-cta-dark" onClick={() => scrollToId("itw-choose")}>Start an Experience</button>
          </div>
          <div className="itw-disclaimer itw-rise itw-rise-4">
            <strong>Before you start:</strong> these are approximations for empathy, not diagnoses — every child's experience is their own.
          </div>
        </div>
        <aside className="itw-hero-card itw-rise itw-rise-3" aria-hidden="true">
          <picture>
            <source srcSet="/decor/itw/hero-world.webp" type="image/webp" />
            <img src="/decor/itw/hero-world.webp" alt="Inclusive, supportive learning landscape" loading="eager" decoding="async" />
          </picture>
          <p>Understanding is the first step towards meaningful support.</p>
        </aside>
      </div>

      <section className="itw-sec itw-rise itw-rise-5" id="itw-choose">
        <div className="itw-sec-head">
          <h2>Choose an Experience</h2>
          <p>Explore a short interactive activity and see an everyday task from a different perspective.</p>
        </div>
        <div className="itw-group-label">Sensory &amp; Attentional Landscapes</div>
        <div className="itw-editorial-grid">
          {pick(["autism", "adhd", "dyslexia", "speech"]).map(renderCard)}
        </div>
        <div className="itw-group-label">Learning &amp; Executive Scaffolding</div>
        <div className="itw-editorial-grid">
          {pick(["dyscalculia", "dysgraphia", "auditory", "executive"]).map(renderCard)}
        </div>
        <div className="itw-group-label">Stories &amp; Perspectives</div>
        <div className="itw-cardgrid itw-stories-grid">
          {SOON_STORIES.map((c) => <SoonCard key={c.key} c={c} onSelect={onSelect} />)}
        </div>
      </section>

      <section className="itw-sec itw-rise itw-rise-5">
        <div className="itw-sec-head"><h2>How It Works</h2></div>
        <div className="itw-how">
          {HOW_STEPS.map((s) => (
            <div className="itw-how-step" key={s.n}>
              <Illustration
                artKey={s.n === 1 ? "landing-how-choose" : s.n === 2 ? "landing-how-try" : "landing-how-understand"}
                width={72}
                height={72}
                className="itw-how-spot-art"
                decorative
              />
              <span className="itw-how-num">{s.n}</span>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="itw-sec itw-why itw-rise itw-rise-5">
        <h2>Why This Matters</h2>
        <p>
          Children are often judged by what adults can see. Understanding what may be happening
          underneath the behaviour is the first step towards meaningful support, empathy and growth.
        </p>
      </section>

      <AboutBlock />

      <section className="itw-sec itw-endcta">
        <Illustration
          artKey="landing-consultation"
          width={640}
          height={360}
          className="itw-next-steps-art"
          alt="Warm and supportive consultation room at Manas Learning with parent, child, and clinician"
        />
        <div>
          <h2>Understanding is the first step.<br />Clarity comes next.</h2>
          <p>Explore assessments and expert support at MANAS Learning.</p>
        </div>
        <div className="itw-hero-actions">
          <a className="itw-cta itw-cta-dark" href="/assessments">Take an Assessment</a>
          <a className="itw-cta itw-cta-line" href="/consult">Book an Expert Consultation</a>
        </div>
      </section>

      <div className="itw-foot-note">
        Built to build empathy, not to diagnose. Figures are approximate and drawn from the Dyslexia
        Association of India, AIISH, INCLEN Trust / PLOS Medicine, and peer-reviewed Indian epidemiological studies.
      </div>
    </section>
  );
}

function AboutBlock() {
  return (
    <div className="itw-about itw-rise itw-rise-5">
      <div className="itw-about-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none"><path d="M12 21s-7.5-4.6-10-9.3C.4 8 2 4.5 5.6 4a5 5 0 0 1 6.4 2 5 5 0 0 1 6.4-2C22 4.5 23.6 8 22 11.7 19.5 16.4 12 21 12 21Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"/></svg>
      </div>
      <div>
        <h3>About In Their World</h3>
        <p>
          Reading a checklist about autism, ADHD, dyslexia, or a speech/language difference tells you
          the facts — it doesn't tell you what your child's morning actually feels like. In Their World
          is four short simulations, one per condition, that put you inside that experience for a few
          minutes: sounds you can't tune out, focus that keeps slipping, letters that won't sit still,
          words that won't come out in time. Most parents and teachers don't get long before they need
          to understand — this is a five-minute way in.
        </p>
        <p>
          The data behind each module is deliberately Indian, not imported. Most awareness material
          in this space is built on US or UK prevalence numbers that don't map cleanly onto a country
          where diagnosis is far less common and often comes late. Figures here are drawn from the
          Dyslexia Association of India, AIISH, and INCLEN Trust / PLOS Medicine studies instead.
        </p>
        <ul className="itw-about-points">
          <li>
            <b>Feel it first</b>
            A short interactive task simulates the actual friction — not a description of it.
          </li>
          <li>
            <b>See the numbers</b>
            Indian prevalence data and context, so the scale feels real rather than abstract.
          </li>
          <li>
            <b>Know what helps</b>
            Concrete, low-effort strategies for home and classroom, not just awareness.
          </li>
        </ul>
        <p className="itw-brand-echo">EveryChildLearnsDifferently.</p>
        <p>
          Made by <a href="https://www.manaslearning.com" target="_blank" rel="noreferrer">Manas Learning</a>,
          for the parents and teachers who want a starting point, not a stereotype.
        </p>
      </div>
    </div>
  );
}

/* ---------------- Shared module shell ---------------- */

function SettingsBar({ soundOn, setSoundOn, darkMode, setDarkMode }) {
  return (
    <div className="itw-settings-bar">
      <button
        type="button"
        className={`itw-toggle-btn itw-theme-toggle${darkMode ? " itw-active itw-dark-active" : ""}`}
        aria-pressed={darkMode}
        onClick={() => setDarkMode((v) => !v)}
        title={darkMode ? "Switch to light mode" : "Switch to dark mode"}
      >
        {darkMode ? (
          <>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" style={{ verticalAlign: "-2px", marginRight: 6 }}>
              <circle cx="12" cy="12" r="5" />
              <line x1="12" y1="1" x2="12" y2="3" />
              <line x1="12" y1="21" x2="12" y2="23" />
              <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
              <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
              <line x1="1" y1="12" x2="3" y2="12" />
              <line x1="21" y1="12" x2="23" y2="12" />
              <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
              <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
            </svg>
            <span>Light mode</span>
          </>
        ) : (
          <>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" style={{ verticalAlign: "-2px", marginRight: 6 }}>
              <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
            </svg>
            <span>Dark mode</span>
          </>
        )}
      </button>
      <button
        type="button"
        className={`itw-toggle-btn itw-sound-toggle${soundOn ? " itw-active" : ""}`}
        aria-pressed={soundOn}
        onClick={() => setSoundOn((v) => !v)}
        title={soundOn ? "Mute audio" : "Enable audio"}
      >
        {soundOn ? (
          <>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" style={{ verticalAlign: "-2px", marginRight: 6 }}>
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
              <path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07" />
            </svg>
            <span>Sound on</span>
          </>
        ) : (
          <>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ verticalAlign: "-2px", marginRight: 5 }}>
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
              <line x1="23" y1="9" x2="17" y2="15" />
              <line x1="17" y1="9" x2="23" y2="15" />
            </svg>
            <span>Sound off</span>
          </>
        )}
      </button>
    </div>
  );
}

function StrategyTabs({ home, classroom }) {
  const [tab, setTab] = useState("home");
  return (
    <>
      <div className="itw-strat-tabs itw-print-hide">
        <button
          className={`itw-btn-ghost${tab === "home" ? " itw-active" : ""}`}
          onClick={() => setTab("home")}
        >
          At home
        </button>
        <button
          className={`itw-btn-ghost${tab === "class" ? " itw-active" : ""}`}
          onClick={() => setTab("class")}
        >
          In the classroom
        </button>
      </div>
      {/* Both lists stay in the DOM (not conditionally rendered) so the print
          stylesheet can reveal both regardless of which tab is active on screen. */}
      <ul className={`itw-strat-list${tab === "home" ? "" : " itw-strat-hidden"}`} data-print-label="At home">
        {home.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ul>
      <ul className={`itw-strat-list${tab === "class" ? "" : " itw-strat-hidden"}`} data-print-label="In the classroom">
        {classroom.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ul>
    </>
  );
}

/* Print button + a quiet, non-pushy link to Manas Learning's actual
   services — shown once per module, right after the strategies. */
function HelpFooter() {
  return (
    <div className="itw-help-footer itw-print-hide">
      <button type="button" className="itw-btn-ghost itw-print-btn" onClick={() => window.print()}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ verticalAlign: "-2px", marginRight: 6 }}>
          <polyline points="6 9 6 2 18 2 18 9" />
          <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
          <rect x="6" y="14" width="12" height="8" />
        </svg>
        <span>Print these strategies</span>
      </button>
      <a className="itw-manas-cta" href="https://www.manaslearning.com" target="_blank" rel="noreferrer">
        <span>If this felt familiar, Manas Learning works with kids like this every day.</span>
        <span className="itw-manas-cta-arrow">Learn more →</span>
      </a>
    </div>
  );
}

/* A conveyor belt of facts: one at a time, popping in big and bright, then
   sliding off to make way for the next. Cycles through the whole set once
   and fires onComplete — used to auto-scroll down to "how you can help". */
function FactsConveyor({ facts, onComplete }) {
  const { soundOn } = useContext(SettingsContext);
  const [idx, setIdx] = useState(0);
  const [hoverPaused, setHoverPaused] = useState(false);
  const [tapPaused, setTapPaused] = useState(false); // touch has no hover, so tapping the card toggles this instead
  const paused = hoverPaused || tapPaused;
  const completedRef = useRef(false);
  // Facts used to start reading themselves aloud the instant this section
  // mounted — which happens as soon as the module loads, well before
  // anyone has scrolled down to "The data". Gate speech on the section
  // actually being visible instead.
  const [inView, setInView] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setInView(true);
      return;
    }
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true);
          obs.disconnect();
        }
      },
      { threshold: 0.35 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Reset only when the actual fact set changes (e.g. US/India toggle) —
  // not on every unrelated re-render, since the facts array is a fresh
  // literal each time the parent renders.
  const factsKey = facts.map((f) => f.num).join("|");
  useEffect(() => {
    completedRef.current = false;
    queueMicrotask(() => {
      setTapPaused(false);
      setIdx(0);
    });
  }, [factsKey]);

  const handleEnd = () => {
    if (paused) return;
    if (idx === facts.length - 1) {
      if (!completedRef.current) {
        completedRef.current = true;
        onComplete?.();
      }
      setIdx(0);
    } else {
      setIdx((i) => i + 1);
    }
  };

  const jump = (i) => {
    completedRef.current = true; // manual browsing shouldn't re-trigger the auto-scroll
    setIdx(i);
  };
  const prev = () => jump((idx - 1 + facts.length) % facts.length);
  const next = () => jump((idx + 1) % facts.length);
  const toggleTapPause = () => setTapPaused((v) => !v);

  const f = facts[idx];

  return (
    <div
      className="itw-conveyor"
      ref={containerRef}
      onMouseEnter={() => setHoverPaused(true)}
      onMouseLeave={() => setHoverPaused(false)}
    >
      <button
        type="button"
        className="itw-conveyor-arrow itw-conveyor-arrow-prev"
        aria-label="Previous fact"
        onClick={prev}
      >
        <svg viewBox="0 0 20 20" fill="none"><path d="M12 4 6 10l6 6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/></svg>
      </button>
      <div
        className="itw-conveyor-track"
        role="button"
        tabIndex={0}
        aria-pressed={tapPaused}
        aria-label={tapPaused ? "Resume auto-advancing facts" : "Pause auto-advancing facts"}
        onClick={toggleTapPause}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), toggleTapPause())}
      >
        <div
          key={idx}
          className={`itw-conveyor-card${paused ? " itw-conveyor-paused" : ""}`}
          onAnimationEnd={handleEnd}
        >
          <div className="itw-conveyor-num">{f.num}</div>
          <div className="itw-conveyor-lbl">{f.label}</div>
          <div className="itw-conveyor-src">{f.src}</div>
        </div>
        {tapPaused && (
          <div className="itw-conveyor-paused-badge" aria-hidden="true">
            <svg viewBox="0 0 20 20" fill="none"><rect x="5" y="4" width="3.4" height="12" rx="1" fill="currentColor"/><rect x="11.6" y="4" width="3.4" height="12" rx="1" fill="currentColor"/></svg>
            paused — tap to resume
          </div>
        )}
      </div>
      <button
        type="button"
        className="itw-conveyor-arrow itw-conveyor-arrow-next"
        aria-label="Next fact"
        onClick={next}
      >
        <svg viewBox="0 0 20 20" fill="none"><path d="M8 4l6 6-6 6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/></svg>
      </button>
      <div className="itw-conveyor-dots">
        {facts.map((_, i) => (
          <button
            key={i}
            type="button"
            aria-label={`Show fact ${i + 1} of ${facts.length}`}
            className={i === idx ? "itw-active" : ""}
            onClick={() => jump(i)}
          />
        ))}
      </div>
    </div>
  );
}

function FactsGrid({ facts, note, onComplete }) {
  return (
    <>
      <FactsConveyor facts={facts} onComplete={onComplete} />
      {note && <p className="itw-fact-note">{note}</p>}
    </>
  );
}

/* ---------------- Viewfinder (signature element — the "step into their
   world" viewport, with a live HUD readout, wraps every sim stage) ---------------- */

function Viewfinder({ hud, stageStyle, children }) {
  return (
    <div className="itw-viewfinder">
      <div className="itw-viewfinder-stage itw-sim-stage" style={stageStyle}>
        <div className="itw-vf-corner itw-vf-tl" />
        <div className="itw-vf-corner itw-vf-tr" />
        <div className="itw-vf-corner itw-vf-bl" />
        <div className="itw-vf-corner itw-vf-br" />
        <div className="itw-viewfinder-hud">
          <span className="itw-hud-rec">
            <span className="itw-hud-dot" />
            {(hud && hud.left) || "Take your time"}
          </span>
          <span>{(hud && hud.right) || ""}</span>
        </div>
        {children}
      </div>
    </div>
  );
}

/* ================= AUTISM: sensory overload simulator ================= */

// Concrete sensory events, each with its own icon and its own synthesized
// sound (see AudioEngine.cue) — this is what's actually competing for
// attention, not abstract static. Grouped by real-world setting: a mall,
// a school classroom, and a grocery store each throw a different mix of
// noise, light and crowding at a child.
const SCENARIOS = {
  mall: {
    label: "Shopping mall",
    tag: "Busiest — recommended",
    desc: "Bright showroom lights, music overhead, a food-court hum, AC blasting cold air on your neck.",
    bg:
      "radial-gradient(120% 130% at 50% 0%, rgba(255,255,255,.65), transparent 62%), linear-gradient(165deg, #fff7e2, #ffdf9e)",
    events: [
      { text: "PA announcement crackles overhead", icon: "📢", kind: "announce" },
      { text: "escalator humming non-stop", icon: "🔺", kind: "hum" },
      { text: "food court clatter", icon: "🍜", kind: "tray" },
      { text: "AC vent blasting cold air", icon: "❄️", kind: "whir" },
      { text: "storefront glass glaring", icon: "✨", kind: "glare" },
      { text: "a kid crying near the toy shop", icon: "😭", kind: "shout" },
      { text: "trolley wheels squeaking", icon: "🛒", kind: "screech" },
      { text: "sale bell ringing", icon: "🔔", kind: "bell" },
      { text: "crowd chatter swelling", icon: "🗣️", kind: "argue" },
      { text: "a phone flash goes off", icon: "📸", kind: "glare" },
      { text: "elevator ding", icon: "🛗", kind: "call" },
      { text: "your name, called over the noise", icon: "🙋", kind: "call" },
    ],
  },
  school: {
    label: "School classroom",
    desc: "Chairs scraping, chalk squeaking, a bell about to go off, someone talking right over you.",
    bg:
      "radial-gradient(120% 130% at 50% 0%, rgba(255,255,255,.6), transparent 62%), linear-gradient(165deg, #fff0f0, #ffd9d9)",
    events: [
      { text: "chair scraping", icon: "🪑", kind: "scrape" },
      { text: "someone's laughing", icon: "😄", kind: "laugh" },
      { text: "the light is humming", icon: "💡", kind: "hum" },
      { text: "bell in 3...2...", icon: "🔔", kind: "bell" },
      { text: "LOOK AT ME WHEN I TALK", icon: "📢", kind: "shout" },
      { text: "the fan is loud", icon: "🌀", kind: "whir" },
      { text: "papers rustling", icon: "📄", kind: "rustle" },
      { text: "someone dropped a tray", icon: "🍽️", kind: "tray" },
      { text: "someone's phone buzzing", icon: "📳", kind: "buzzphone" },
      { text: "footsteps behind you", icon: "👣", kind: "footsteps" },
      { text: "chalk squeaking", icon: "✏️", kind: "screech" },
      { text: "two kids arguing", icon: "🗣️", kind: "argue" },
      { text: "door slamming", icon: "🚪", kind: "slam" },
      { text: "your name, called twice", icon: "🙋", kind: "call" },
      { text: "fluorescent flicker", icon: "💡", kind: "flicker" },
      { text: "pencil tapping", icon: "✏️", kind: "tap" },
    ],
  },
  grocery: {
    label: "Grocery store",
    desc: "Fluorescent aisles, a freezer hum, trolleys clanging, a billing counter beeping.",
    bg:
      "radial-gradient(120% 130% at 50% 0%, rgba(255,255,255,.6), transparent 62%), linear-gradient(165deg, #f0f9ff, #cdeafd)",
    events: [
      { text: "checkout beeping, again and again", icon: "🛍️", kind: "tap" },
      { text: "freezer aisle humming", icon: "🧊", kind: "hum" },
      { text: "trolley wheels clanging", icon: "🛒", kind: "screech" },
      { text: "aisle tube-light flickering", icon: "💡", kind: "glare" },
      { text: "a shelf gets knocked over", icon: "🥫", kind: "crash" },
      { text: "billing queue murmuring", icon: "🗣️", kind: "argue" },
      { text: "cardboard boxes being stacked", icon: "📦", kind: "tray" },
      { text: "weighing scale beeping", icon: "⚖️", kind: "tap" },
      { text: "\"today's offer\" announcement", icon: "📢", kind: "announce" },
      { text: "a trolley bumps into you", icon: "🛒", kind: "slam" },
    ],
  },
};

// Real background footage per setting, played on loop, cycling through the
// clip list — served from /videos/<scenario>/<n>.mp4, same-origin (see the
// build-time fetch note above). Missing/broken files just fall back to
// the plain SCENARIOS[x].bg color.
const VIDEO_SCENES = {
  mall: ["/videos/mall/1.mp4", "/videos/mall/2.mp4"],
  school: ["/videos/school/1.mp4", "/videos/school/2.mp4", "/videos/school/3.mp4"],
  grocery: ["/videos/grocery/1.mp4"],
};

const AUTISM_ROUNDS = 3;
const AUTISM_ROUND_LIMIT = 5.5;

const AUTISM_STEPS = [
  { key: "instructions", label: "Instructions" },
  { key: "scenario", label: "Setting & Baseline" },
  { key: "run_unfiltered", label: "Run 1 (Unfiltered)" },
  { key: "reflect", label: "Reflect & Compare" },
  { key: "support", label: "Support Experiment" },
  { key: "explain", label: "Understanding & Action" },
];

const AUTISM_STEP_INDEX = {
  instructions: 0,
  scenario: 1,
  run_unfiltered: 2,
  reflect: 3,
  support: 4,
  run_supported: 4,
  explain: 5,
  next: 5,
};

const AUTISM_REFLECT_QS = [
  {
    q: "During the unfiltered observation, where did you notice the sensory friction?",
    options: [
      "The overlapping visual cues and background noise made it hard to isolate the target.",
      "Filtering out the decoys required conscious effort and mental stamina on every second.",
      "I felt an urge to look away or turn the brightness/volume down immediately.",
      "The time limit added extra tension on top of the competing sensory inputs.",
    ],
  },
];

const SUPPORT_CAPTIONS = {
  ear_defenders: "What this shows: the background sounds are turned down, like noise-cancelling headphones. Loud, layered noise is tiring for many autistic children, and quieter sound leaves more energy for the task.",
  visual_calm: "What this shows: flashing light and extra moving shapes are removed, so there is less to look at. A tidier visual space makes it easier to spot what matters.",
  quiet_corner: "What this shows: a calm, plain space with no video, soft light and no time pressure. The screen is plain on purpose. The red dots are still the task, and the calm background is the support.",
  checklist: "What this shows: a visible list of steps shows what is done and what is left, so you do not have to hold it all in your head. It helps children who lose their place when interrupted.",
  filter: "What this shows: pop-ups and chat pings are switched off, like 'Do Not Disturb'. Notice how much attention normally goes into dismissing distractions.",
  chunking: "What this shows: only the very next step is shown, so the whole task feels smaller. It helps children who feel overwhelmed by seeing everything at once.",
};

const AUTISM_SUPPORT_CHOICES = [
  {
    id: "ear_defenders",
    title: "Sensory Ear Defenders / Noise Reduction",
    subtitle: "Simulated in-app audio dampening (~80%)",
    desc: "Applies software audio attenuation to background sounds, demonstrating how dampening auditory overload frees mental focus. (Note: real ear defender attenuation varies by frequency rating).",
    tag: "Auditory Scaffolding",
    art: "support-autism-ear-defenders",
  },
  {
    id: "visual_calm",
    title: "Visual Declutter / Focus Zone",
    subtitle: "Dim ambient motion & non-essential decoys",
    desc: "Reduces visual clutter, eliminates glare spikes, and lowers the number of competing decoys in the scene.",
    tag: "Visual Accommodation",
    art: "support-autism-visual-calm",
  },
  {
    id: "quiet_corner",
    title: "Predictable Quiet Reset Space",
    subtitle: "Support package: soft indirect lighting & unhurried pacing",
    desc: "Provides a holistic environmental reset combining reduced competing stimuli, softer ambient lighting, and relaxed response time.",
    tag: "Environmental Reset",
    art: "support-autism-quiet-corner",
  },
];

function AutismSim({
  mode = "unfiltered",
  supportType = null,
  scenario = "mall",
  perspective = "central",
  onComplete,
  onAbort,
}) {
  const { soundOn, setSoundOn } = useContext(SettingsContext);
  const [effectsEnabled, setEffectsEnabled] = useState(true);
  const [autismSoundOn, setAutismSoundOn] = useState(true);
  const [autismVolume, setAutismVolume] = useState(0.20);
  const effectiveSoundOn = soundOn && autismSoundOn && (supportType !== "ear_defenders");
  const [paused, setPaused] = useState(false);
  const [round, setRound] = useState(1);
  const [targetPos, setTargetPos] = useState({ top: 50, left: 50 });
  const [decoys, setDecoys] = useState([]);
  const [timeLeft, setTimeLeft] = useState(AUTISM_ROUND_LIMIT);
  const [flicker, setFlicker] = useState(false);
  const [loadJitter, setLoadJitter] = useState(92);

  useEffect(() => {
    if (supportType || paused) return;
    const iv = setInterval(() => {
      setLoadJitter(Math.floor(88 + Math.random() * 11));
    }, 450);
    return () => clearInterval(iv);
  }, [supportType, paused]);
  const sensoryLoadPct = supportType ? (supportType === "quiet_corner" ? 18 : 24) : loadJitter;

  const videoRef = useRef(null);
  const [videoIdx, setVideoIdx] = useState(0);
  const [videoFailCount, setVideoFailCount] = useState(0);

  const roundStartRef = useRef(0);
  const pausedTimeRef = useRef(0);
  const timeAccRef = useRef(0);
  const missesRef = useRef(0);
  const timeoutsRef = useRef(0);
  const decoyIdRef = useRef(0);
  const timerIntervalRef = useRef(null);
  const flickerTimeoutRef = useRef(null);
  const cuesTimeoutRef = useRef([]);
  const setupRoundRef = useRef(null);
  const handleRoundFinishedRef = useRef(null);

  const [cues, setCues] = useState([]);
  const cueIdRef = useRef(0);

  const sceneVideos = VIDEO_SCENES[scenario] || [];
  const advanceVideo = () => {
    setVideoIdx((i) => (i + 1) % Math.max(1, sceneVideos.length));
  };
  const handleVideoError = () => {
    setVideoFailCount((c) => c + 1);
    advanceVideo();
  };
  const videoBroken = sceneVideos.length === 0 || videoFailCount >= sceneVideos.length;

  useEffect(() => {
    if (!videoRef.current) return;
    if (effectsEnabled && !paused && supportType !== "visual_calm") {
      videoRef.current.play?.().catch(() => {});
    } else {
      videoRef.current.pause?.();
    }
  }, [effectsEnabled, videoIdx, scenario, paused, supportType]);

  useEffect(() => {
    if (effectiveSoundOn) {
      audio.setMasterGain(supportType === "ear_defenders" ? 0.02 : autismVolume, 0.18);
    }
  }, [effectiveSoundOn, autismVolume, supportType]);

  useEffect(() => {
    if (!effectiveSoundOn || paused) {
      audio.stopDrone("autism");
      return;
    }
    audio.startDrone("autism", { freqs: [98, 147, 201, 302], type: "sawtooth" });
    audio.setDroneGain("autism", supportType === "ear_defenders" ? 0.005 : autismVolume * 0.4);
    return () => audio.stopDrone("autism");
  }, [effectiveSoundOn, paused, supportType, autismVolume]);

  const clearTimer = () => {
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
  };

  const clearAllCues = () => {
    cuesTimeoutRef.current.forEach(clearTimeout);
    cuesTimeoutRef.current = [];
  };

  useEffect(() => {
    return () => {
      clearTimer();
      clearAllCues();
      clearTimeout(flickerTimeoutRef.current);
      audio.stopDrone("autism");
    };
  }, []);

  const randPos = (avoid) => {
    let top, left, ok;
    do {
      top = 10 + Math.random() * 70;
      left = 8 + Math.random() * 76;
      ok = true;
      for (const p of avoid) {
        if (Math.abs(p.top - top) < 15 && Math.abs(p.left - left) < 15) ok = false;
      }
    } while (!ok);
    return { top, left };
  };

  const randPosEdge = (avoid) => {
    let top, left, ok;
    do {
      const edge = Math.floor(Math.random() * 4);
      if (edge === 0) {
        top = 6 + Math.random() * 10;
        left = 8 + Math.random() * 76;
      } else if (edge === 1) {
        top = 76 + Math.random() * 12;
        left = 8 + Math.random() * 76;
      } else if (edge === 2) {
        top = 22 + Math.random() * 52;
        left = 5 + Math.random() * 9;
      } else {
        top = 22 + Math.random() * 52;
        left = 82 + Math.random() * 9;
      }
      ok = true;
      for (const p of avoid) {
        if (Math.abs(p.top - top) < 14 && Math.abs(p.left - left) < 14) ok = false;
      }
    } while (!ok);
    return { top, left };
  };

  const nextPos = (avoid) => (perspective === "peripheral" ? randPosEdge(avoid) : randPos(avoid));

  const spawnCues = () => {
    clearAllCues();
    if (supportType === "quiet_corner" || paused) return;
    const pool = SCENARIOS[scenario].events;
    const spawn = () => {
      if (paused) return;
      const evt = pool[Math.floor(Math.random() * pool.length)];
      const id = cueIdRef.current++;
      const top = 10 + Math.random() * 70;
      const left = 6 + Math.random() * 76;
      const maxCues = supportType ? 1 : 5;
      setCues((prev) => [...prev.slice(-(maxCues - 1)), { id, ...evt, top, left }]);
      if (effectiveSoundOn && supportType !== "ear_defenders") {
        audio.cue(evt.kind, 0.45);
      }
      if (effectsEnabled && supportType !== "visual_calm" && (evt.kind === "glare" || evt.kind === "flicker")) {
        setFlicker(true);
        clearTimeout(flickerTimeoutRef.current);
        flickerTimeoutRef.current = setTimeout(() => setFlicker(false), 450);
      }
      const life = setTimeout(() => {
        setCues((prev) => prev.filter((c) => c.id !== id));
      }, supportType ? 1400 : 2200);
      const delay = supportType ? 2400 : 600 + Math.random() * 350;
      const next = setTimeout(spawn, delay);
      cuesTimeoutRef.current.push(life, next);
    };
    const kick = setTimeout(spawn, 250);
    cuesTimeoutRef.current.push(kick);
  };

  const setupRound = (rNum) => {
    clearTimer();
    const t = nextPos([]);
    const decoyCount = supportType === "visual_calm" ? 1 : rNum >= 3 ? 3 : 2;
    const avoid = [t];
    const nd = [];
    for (let i = 0; i < decoyCount; i++) {
      const p = nextPos(avoid);
      avoid.push(p);
      nd.push({ id: decoyIdRef.current++, ...p });
    }
    setTargetPos(t);
    setDecoys(nd);

    const limit = supportType === "quiet_corner" ? 7.5 : AUTISM_ROUND_LIMIT;
    setTimeLeft(limit);
    roundStartRef.current = performance.now();

    timerIntervalRef.current = setInterval(() => {
      const elapsed = (performance.now() - roundStartRef.current) / 1000;
      const remaining = limit - elapsed;
      if (remaining <= 0) {
        setTimeLeft(0);
        clearTimer();
        timeoutsRef.current += 1;
        timeAccRef.current += limit;
        if (effectiveSoundOn) audio.sweep({ from: 260, to: 110, duration: 0.25, type: "sawtooth", gain: 0.06 });
        handleRoundFinishedRef.current?.(rNum);
      } else {
        setTimeLeft(remaining);
      }
    }, 70);

    spawnCues();
  };

  const handleRoundFinished = (finishedRound) => {
    if (finishedRound >= AUTISM_ROUNDS) {
      clearTimer();
      clearAllCues();
      audio.stopDrone("autism");
      onComplete?.({
        time: timeAccRef.current,
        misses: missesRef.current,
        timeouts: timeoutsRef.current,
        rounds: AUTISM_ROUNDS,
      });
    } else {
      const next = finishedRound + 1;
      setRound(next);
      setupRound(next);
    }
  };

  useEffect(() => {
    setupRoundRef.current = setupRound;
    handleRoundFinishedRef.current = handleRoundFinished;
  });

  useEffect(() => {
    timeAccRef.current = 0;
    missesRef.current = 0;
    timeoutsRef.current = 0;
    queueMicrotask(() => {
      setRound(1);
      setupRoundRef.current?.(1);
    });
    return () => {
      clearTimer();
      clearAllCues();
    };
  }, [mode, supportType, scenario, perspective]);

  const clickTarget = () => {
    if (paused) return;
    const elapsed = (performance.now() - roundStartRef.current) / 1000;
    timeAccRef.current += elapsed;
    clearTimer();
    if (effectiveSoundOn) audio.tone({ freq: 620, type: "sine", duration: 0.15, gain: 0.1 });
    handleRoundFinished(round);
  };

  const clickDecoy = () => {
    if (paused) return;
    missesRef.current += 1;
    if (effectiveSoundOn) audio.sweep({ from: 440, to: 160, duration: 0.18, type: "sawtooth", gain: 0.07 });
  };

  const togglePause = () => {
    if (!paused) {
      clearTimer();
      clearAllCues();
      pausedTimeRef.current = performance.now();
      setPaused(true);
      audio.stopDrone("autism");
    } else {
      const pauseDuration = performance.now() - pausedTimeRef.current;
      roundStartRef.current += pauseDuration;
      setPaused(false);
      const limit = supportType === "quiet_corner" ? 7.5 : AUTISM_ROUND_LIMIT;
      timerIntervalRef.current = setInterval(() => {
        const elapsed = (performance.now() - roundStartRef.current) / 1000;
        const remaining = limit - elapsed;
        if (remaining <= 0) {
          setTimeLeft(0);
          clearTimer();
          timeoutsRef.current += 1;
          timeAccRef.current += limit;
          handleRoundFinished(round);
        } else {
          setTimeLeft(remaining);
        }
      }, 70);
      spawnCues();
    }
  };

  const roundLimit = supportType === "quiet_corner" ? 7.5 : AUTISM_ROUND_LIMIT;
  const timerPct = Math.max(0, Math.min(100, (timeLeft / roundLimit) * 100));

  return (
    <div className={`itw-sim${!effectsEnabled ? " itw-effects-off" : ""}`}>
      {/* Media and sensory controls */}
      <div className="itw-media-bar">
        <div className="itw-media-bar-group">
          <EffectsToggle effectsEnabled={effectsEnabled} onToggle={setEffectsEnabled} />
          <button
            type="button"
            className={`itw-btn-ghost${paused ? " itw-active" : ""}`}
            onClick={togglePause}
            aria-label={paused ? "Resume task" : "Pause task"}
          >
            {paused ? "▶ Resume" : "⏸ Pause"}
          </button>
          {onAbort && (
            <button type="button" className="itw-btn-ghost" onClick={onAbort} aria-label="Exit observation">
              ✕ Exit
            </button>
          )}
        </div>
        <div className="itw-media-bar-group itw-volume-group">
          <button
            type="button"
            className={`itw-btn-ghost${autismSoundOn ? " itw-active" : ""}`}
            onClick={() => setAutismSoundOn((v) => !v)}
            aria-pressed={autismSoundOn}
          >
            {autismSoundOn ? "🔊 Audio: On" : "🔇 Audio: Off"}
          </button>
          {autismSoundOn && (
            <div className="itw-volume-slider-wrap">
              <label htmlFor="itw-autism-vol-slider" className="itw-mono" style={{ fontSize: 11 }}>Vol</label>
              <input
                id="itw-autism-vol-slider"
                type="range"
                min="0.01"
                max="0.12"
                step="0.01"
                value={autismVolume}
                onChange={(e) => setAutismVolume(parseFloat(e.target.value))}
                className="itw-volume-slider"
              />
              <span className="itw-volume-readout">{Math.round((autismVolume / 0.12) * 100)}%</span>
            </div>
          )}
        </div>
      </div>

      {supportType && (
        <div
          style={{
            padding: "8px 16px",
            background: "rgba(102, 128, 77, 0.12)",
            border: "1px solid var(--itw-autism)",
            borderRadius: 12,
            marginBottom: 12,
            display: "flex",
            alignItems: "center",
            gap: 10,
            fontSize: 13.5,
            fontWeight: 600,
            color: "var(--itw-text)",
          }}
        >
          <span style={{ fontSize: 16 }}>🛡️</span>
          <span>
            {supportType === "ear_defenders" && "Sensory Ear Defenders Active: Competing audio attenuated by 80%."}
            {supportType === "visual_calm" && "Visual Focus Filter Active: Competing visual decoys reduced to 1."}
            {supportType === "quiet_corner" && "Predictable Quiet Space: Generous unhurried time limit and softer contrast."}
          </span>
        </div>
      )}

      <Viewfinder
        hud={{
          left: paused ? "PAUSED" : `ROUND ${round}/${AUTISM_ROUNDS}`,
          right: SCENARIOS[scenario].label.toUpperCase(),
        }}
        stageStyle={{
          background: supportType === "quiet_corner" ? "var(--itw-panel-2)" : SCENARIOS[scenario].bg,
        }}
      >
        {!videoBroken && supportType !== "visual_calm" && supportType !== "quiet_corner" && (
          <video
            ref={videoRef}
            key={`${scenario}-${videoIdx}`}
            className="itw-scene-video"
            src={sceneVideos[videoIdx]}
            autoPlay={effectsEnabled && !paused}
            muted
            playsInline
            preload="none"
            onEnded={advanceVideo}
            onError={handleVideoError}
          />
        )}
        {!videoBroken && <div className="itw-scene-video-overlay" aria-hidden="true" />}
        <div className={`itw-glare-overlay${flicker && effectsEnabled ? " itw-gentle-flicker" : ""}`} aria-hidden="true" />

        {/* Real-time Sensory Load HUD Meter */}
        <div className="itw-sensory-meter-wrap" aria-live="polite">
          <div className="itw-sensory-meter-row">
            <span className="itw-sensory-meter-title">
              {supportType ? "SENSORY LOAD (REGULATED)" : "SENSORY LOAD (UNFILTERED)"}
            </span>
            <span className={`itw-sensory-meter-badge ${supportType ? "itw-badge-calm" : "itw-badge-overload"}`}>
              {supportType ? `${sensoryLoadPct}% • Calmer` : `${sensoryLoadPct}% • Overloaded`}
            </span>
          </div>
          <div className="itw-sensory-meter-track">
            <div
              className={`itw-sensory-meter-bar ${supportType ? "itw-bar-calm" : "itw-bar-overload"}`}
              style={{ width: `${sensoryLoadPct}%` }}
            />
          </div>
        </div>

        {/* Overloaded state visual static, vignette, and flicker (Run 1) */}
        {!supportType && effectsEnabled && (
          <>
            <div className="itw-overload-grain" aria-hidden="true" />
            <div className="itw-overload-vignette" aria-hidden="true" />
            <div className="itw-fluorescent-bands" aria-hidden="true" />
          </>
        )}

        {/* Peripheral Viewing Mask (sharp center with darker surround & clear badge) */}
        {perspective === "peripheral" && (
          <div className="itw-peripheral-mask" aria-hidden="true">
            <span className="itw-perspective-pill">👁️ Peripheral Vision Simulation Active</span>
          </div>
        )}

        {/* Opt-in Sound Banner if sound muted on Run 1 */}
        {!effectiveSoundOn && !supportType && (
          <div className="itw-sound-alert-banner">
            <span>🔊 Sound is off — enable to hear room reverberation:</span>
            <button
              type="button"
              className="itw-pill-btn itw-pill-accent"
              onClick={() => {
                setAutismSoundOn(true);
                audio.setEnabled(true);
              }}
            >
              Turn On Sound →
            </button>
          </div>
        )}

        <div className="itw-round-timer">
          <div
            className="itw-round-timer-fill"
            style={{ width: `${timerPct}%`, background: "var(--itw-autism)" }}
          />
        </div>

        {/* Target dot */}
        <button
          type="button"
          className={`itw-sensory-target${perspective === "peripheral" ? " itw-peripheral-blur" : ""}`}
          style={{ top: `${targetPos.top}%`, left: `${targetPos.left}%`, border: "none", background: "transparent" }}
          onClick={clickTarget}
          aria-label="Target observation point"
        >
          <div className="itw-dot" />
        </button>

        {/* Decoys */}
        {decoys.map((d) => (
          <button
            key={d.id}
            type="button"
            className={`itw-decoy-target${perspective === "peripheral" ? " itw-peripheral-blur" : ""}`}
            style={{ top: `${d.top}%`, left: `${d.left}%`, border: "none", background: "transparent" }}
            onClick={clickDecoy}
            aria-label="Distractor visual decoy"
          >
            <div className="itw-dot" />
          </button>
        ))}

        {/* Sensory event cues */}
        {supportType !== "quiet_corner" &&
          cues.map((c) => (
            <div
              key={c.id}
              className="itw-sound-cue"
              style={{
                top: `${c.top}%`,
                left: `${c.left}%`,
                opacity: supportType === "ear_defenders" ? 0.4 : 1,
              }}
            >
              <span className="itw-cue-icon" aria-hidden="true">
                <CueIcon name={c.kind} size={16} />
              </span>
              <span className="itw-cue-text">{c.text}</span>
            </div>
          ))}

        {paused && (
          <div
            style={{
              position: "absolute",
              inset: 0,
              background: "rgba(18, 22, 15, 0.82)",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 20,
              gap: 12,
            }}
          >
            <div style={{ fontSize: 19, fontWeight: 700, color: "#fff" }}>Observation Paused</div>
            <p style={{ color: "rgba(255,255,255,0.7)", fontSize: 14, margin: 0 }}>Take a breather whenever you need.</p>
            <button type="button" className="itw-cta itw-cta-dark" onClick={togglePause}>
              Resume Observation →
            </button>
          </div>
        )}
      </Viewfinder>

      <div className="itw-sim-controls">
        <div className="itw-round-pips">
          {Array.from({ length: AUTISM_ROUNDS }).map((_, i) => (
            <span
              key={i}
              className={i < round - 1 ? "itw-pip-done" : i === round - 1 ? "itw-pip-current" : ""}
            />
          ))}
        </div>
        <div className="itw-readout">
          {supportType
            ? "Notice how reducing competing sensory stimuli eases the effort of locating the target."
            : "Notice how background noise, visual motion, and decoy cues compete for your focus."}
        </div>
      </div>
    </div>
  );
}

function SensoryBeforeAfterCompare({ scenario = "mall" }) {
  const [activeMode, setActiveMode] = useState("calm"); // "overload" | "calm"
  const { soundOn } = useContext(SettingsContext);

  useEffect(() => {
    if (!soundOn) return;
    if (activeMode === "overload") {
      audio.startDrone("autism-compare", { freqs: [110, 165, 240, 320], type: "sawtooth" });
      audio.setDroneGain("autism-compare", 0.04);
    } else {
      audio.startDrone("autism-compare", { freqs: [110, 165], type: "sine" });
      audio.setDroneGain("autism-compare", 0.005);
    }
    return () => audio.stopDrone("autism-compare");
  }, [activeMode, soundOn]);

  return (
    <div className="itw-compare-card" style={{ margin: "24px 0" }}>
      <div className="itw-compare-header">
        <div style={{ fontWeight: 800, fontSize: 15, color: "var(--itw-text)" }}>
          Interactive Contrast: Compare Sensory Overload vs. Regulated Calm
        </div>
        <div className="itw-compare-toggles">
          <button
            type="button"
            className={`itw-compare-btn${activeMode === "overload" ? " itw-active-overload" : ""}`}
            onClick={() => setActiveMode("overload")}
          >
            ⚡ Noise ON (Run 1: Overload)
          </button>
          <button
            type="button"
            className={`itw-compare-btn${activeMode === "calm" ? " itw-active-calm" : ""}`}
            onClick={() => setActiveMode("calm")}
          >
            🛡️ Noise OFF (Run 2: Calm)
          </button>
        </div>
      </div>

      <div className={`itw-compare-viewport itw-compare-${activeMode}`}>
        {activeMode === "overload" ? (
          <>
            <div className="itw-overload-grain" aria-hidden="true" />
            <div className="itw-overload-vignette" aria-hidden="true" />
            <div className="itw-fluorescent-bands" aria-hidden="true" />
            <div className="itw-compare-overlay-badge itw-badge-overload">
              SENSORY LOAD: 94% • High Overload Jitter
            </div>
          </>
        ) : (
          <div className="itw-compare-overlay-badge itw-badge-calm">
            SENSORY LOAD: 22% • Regulated & Calmer
          </div>
        )}
        <div className="itw-compare-body-text">
          {activeMode === "overload" ? (
            <p style={{ margin: 0, fontSize: 14, lineHeight: 1.55 }}>
              <strong>Unfiltered Room:</strong> Competing sounds, fluorescent glare, and visual motion arrive at full volume simultaneously. The nervous system expends immense cognitive effort continuously filtering out background noise.
            </p>
          ) : (
            <p style={{ margin: 0, fontSize: 14, lineHeight: 1.55 }}>
              <strong>Supported Space:</strong> Noise attenuation and muted lighting reduce sensory input by over 70%. Energy is conserved for communication, connection, and focus.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function AutismModule({ onBack, onNavigate }) {
  const { soundOn, setSoundOn } = useContext(SettingsContext);
  const [step, setStep] = useState("intro"); // intro | scenario | run_unfiltered | reflect | support | run_supported | explain | next
  const [scenario, setScenario] = useState("mall");
  const [perspective, setPerspective] = useState("central");
  const [chosenSupport, setChosenSupport] = useState("ear_defenders");
  const [reflectionAnswers, setReflectionAnswers] = useState(() => Array(AUTISM_REFLECT_QS.length).fill(null));
  const [results, setResults] = useState({ unfiltered: null, supported: null });

  useEffect(() => {
    setSoundOn?.(true);
    audio.setEnabled(true);
  }, [setSoundOn]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [step]);

  const handleUnfilteredComplete = (res) => {
    setResults((prev) => ({ ...prev, unfiltered: res }));
    setStep("reflect");
  };

  const handleSupportedComplete = (res) => {
    setResults((prev) => ({ ...prev, supported: res }));
    setStep("explain");
  };

  const stepIndex = AUTISM_STEP_INDEX[step];
  const more = MODULES.filter((m) => m.key !== "autism");

  const perspectiveNote =
    perspective === "peripheral"
      ? "Using side vision — many autistic individuals find direct central focus too intense and naturally rely on peripheral vision, though fine details can be harder to resolve."
      : "Looking directly at the scene — full detail, but direct gaze in a chaotic room can rapidly cause sensory fatigue.";

  return (
    <section className="itw-view itw-module itw-flow" data-accent="autism">
      <FlowCrumbs name="Autism" onBack={onBack} />
      {stepIndex !== undefined && <FlowStepper steps={AUTISM_STEPS} current={stepIndex} />}

      {step === "intro" && (
        <div className="itw-flow-page itw-flow-intro" key="intro">
          <div>
            <h2 className="itw-flow-title">Autism</h2>
            <div className="itw-flow-sub">The Room Doesn't Turn Down</div>
            <p className="itw-flow-lead">
              For many autistic people, sensory input doesn't fade into the background automatically. The hum of fluorescent
              lights, a chair scraping, and conversations across the room can all arrive at full volume at once.
            </p>
            <ul className="itw-flow-meta">
              <li><span aria-hidden="true">•</span> Takes 2–3 minutes</li>
              <li><span aria-hidden="true">•</span> Sound is off by default; you have full control</li>
              <li><span aria-hidden="true">•</span> An empathy learning experience, not a diagnostic tool</li>
            </ul>
            <button type="button" className="itw-cta itw-cta-dark" onClick={() => setStep("scenario")}>
              Begin the Journey →
            </button>
          </div>
          <IntroVignette moduleKey="autism" />
        </div>
      )}

      {step === "scenario" && (
        <div className="itw-flow-page itw-flow-narrow" key="scenario">
          <div className="itw-scene-plate">
            <Illustration
              artKey="autism-run-brief"
              width={1200}
              height={672}
              className="itw-scene-plate-img"
              alt="School central atrium sensory environment with bright skylights, granite reflections, and bustling student traffic"
            />
            <div className="itw-scene-plate-overlay">
              <span className="itw-scene-tag">📍 Setting • School Central Atrium & Cafeteria</span>
              <p className="itw-scene-caption">Hard tile reflections, overlapping hallway echoes, and bright overhead skylights where sensory inputs arrive all at once.</p>
            </div>
          </div>
          <h2 className="itw-flow-title itw-center">Choose an Everyday Setting</h2>
          <p className="itw-flow-lead itw-center">
            Pick a familiar environment to explore how competing sights and sounds interact. You can also compare direct central focus versus peripheral viewing.
          </p>

          <div className="itw-scenario-picker" style={{ margin: "24px 0" }}>
            <div className="itw-picker-group">
              <label className="itw-mono itw-picker-label">Setting</label>
              <div className="itw-strat-tabs">
                {Object.entries(SCENARIOS).map(([key, s]) => (
                  <button
                    key={key}
                    type="button"
                    className={`itw-btn-ghost${scenario === key ? " itw-active" : ""}`}
                    onClick={() => setScenario(key)}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
              <p className="itw-picker-desc">{SCENARIOS[scenario].desc}</p>
            </div>

            <div className="itw-picker-group">
              <label className="itw-mono itw-picker-label">Vision Perspective</label>
              <div className="itw-strat-tabs">
                <button
                  type="button"
                  className={`itw-btn-ghost${perspective === "central" ? " itw-active" : ""}`}
                  onClick={() => setPerspective("central")}
                >
                  Central Vision
                </button>
                <button
                  type="button"
                  className={`itw-btn-ghost${perspective === "peripheral" ? " itw-active" : ""}`}
                  onClick={() => setPerspective("peripheral")}
                >
                  Peripheral Vision
                </button>
              </div>
              <p className="itw-picker-desc">{perspectiveNote}</p>
            </div>
          </div>

          <div className="itw-flow-nav">
            <button type="button" className="itw-cta itw-cta-line" onClick={() => setStep("intro")}>Back</button>
            <button type="button" className="itw-cta itw-cta-dark" onClick={() => setStep("run_unfiltered")}>
              Start Run 1: Unfiltered →
            </button>
          </div>
        </div>
      )}

      {step === "run_unfiltered" && (
        <div className="itw-flow-page" key="run_unfiltered">
          <div className="itw-flow-readtop">
            <h2 className="itw-flow-title">Run 1: Unfiltered Sensory Observation</h2>
            <p className="itw-flow-lead" style={{ margin: 0 }}>
              Spot the real target dot among competing visual and auditory cues across 3 short rounds.
            </p>
          </div>
          <AutismSim
            mode="unfiltered"
            scenario={scenario}
            perspective={perspective}
            onComplete={handleUnfilteredComplete}
            onAbort={() => setStep("scenario")}
          />
        </div>
      )}

      {step === "reflect" && (
        <div className="itw-flow-page itw-flow-narrow" key="reflect">
          <h2 className="itw-flow-title itw-center">Observation Summary & Reflection</h2>
          <p className="itw-flow-lead itw-center">
            Here are the neutral metrics from your first run in the {SCENARIOS[scenario].label.toLowerCase()}:
          </p>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
              gap: 16,
              margin: "24px 0",
            }}
          >
            <div
              style={{
                background: "var(--itw-panel)",
                border: "1px solid var(--itw-border)",
                borderRadius: 18,
                padding: "20px 18px",
                textAlign: "center",
              }}
            >
              <div style={{ fontSize: 13, textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--itw-muted)", fontWeight: 700 }}>
                Total Time
              </div>
              <div style={{ fontSize: 32, fontWeight: 900, color: "var(--itw-autism)", margin: "8px 0" }}>
                {results.unfiltered ? `${results.unfiltered.time.toFixed(1)}s` : "—"}
              </div>
              <div style={{ fontSize: 13, color: "var(--itw-muted)" }}>Across 3 rounds</div>
            </div>

            <div
              style={{
                background: "var(--itw-panel)",
                border: "1px solid var(--itw-border)",
                borderRadius: 18,
                padding: "20px 18px",
                textAlign: "center",
              }}
            >
              <div style={{ fontSize: 13, textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--itw-muted)", fontWeight: 700 }}>
                Decoy Interactions
              </div>
              <div style={{ fontSize: 32, fontWeight: 900, color: "var(--itw-autism)", margin: "8px 0" }}>
                {results.unfiltered ? results.unfiltered.misses : 0}
              </div>
              <div style={{ fontSize: 13, color: "var(--itw-muted)" }}>
                {results.unfiltered?.misses === 0 ? "Target spotted cleanly" : "Distractor decoys clicked"}
              </div>
            </div>
          </div>

          <p className="itw-flow-lead" style={{ fontSize: 16, lineHeight: 1.6 }}>
            In an unfiltered environment, the nervous system has to spend active mental energy sorting signal from noise. That continuous filtering demand accumulates as exhaustion throughout the school or work day.
          </p>

          <SensoryBeforeAfterCompare scenario={scenario} />

          <FlowQuestions
            questions={AUTISM_REFLECT_QS}
            answers={reflectionAnswers}
            onPick={(qi, oi) => {
              setReflectionAnswers((prev) => {
                const next = [...prev];
                next[qi] = oi;
                return next;
              });
            }}
          />

          <div className="itw-flow-nav" style={{ marginTop: 24 }}>
            <button type="button" className="itw-cta itw-cta-line" onClick={() => setStep("run_unfiltered")}>
              Re-run Run 1
            </button>
            <button type="button" className="itw-cta itw-cta-dark" onClick={() => setStep("support")}>
              Try a Supportive Accommodation →
            </button>
          </div>
        </div>
      )}

      {step === "support" && (
        <div className="itw-flow-page itw-flow-narrow" key="support">
          <h2 className="itw-flow-title itw-center">Change the Environment: Try a Support</h2>
          <p className="itw-flow-lead itw-center">
            Sensory comfort isn't about teaching someone to endure overwhelm — it's about shaping spaces that respect sensory boundaries. Choose an accommodation to test in Run 2:
          </p>

          <div style={{ display: "grid", gap: 14, margin: "24px 0" }}>
            {AUTISM_SUPPORT_CHOICES.map((s) => (
              <label
                key={s.id}
                style={{
                  display: "block",
                  padding: "16px 20px",
                  borderRadius: 18,
                  border: `2px solid ${chosenSupport === s.id ? "var(--itw-autism)" : "var(--itw-border)"}`,
                  background: chosenSupport === s.id ? "rgba(102, 128, 77, 0.08)" : "var(--itw-panel)",
                  cursor: "pointer",
                  transition: "all 0.2s ease",
                }}
              >
                <div className="itw-support-card-content">
                  {s.art && (
                    <Illustration
                      artKey={s.art}
                      width={72}
                      height={72}
                      className="itw-support-thumb"
                      decorative
                    />
                  )}
                  <div className="itw-support-card-text">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                      <div style={{ fontWeight: 800, fontSize: 17, color: "var(--itw-text)" }}>{s.title}</div>
                      <span
                        style={{
                          fontSize: 11,
                          textTransform: "uppercase",
                          fontWeight: 800,
                          letterSpacing: "0.06em",
                          padding: "3px 10px",
                          borderRadius: 99,
                          background: "var(--itw-panel-2)",
                          color: "var(--itw-muted)",
                        }}
                      >
                        {s.tag}
                      </span>
                    </div>
                    {s.subtitle && <div style={{ fontSize: 13, fontWeight: 700, color: "var(--itw-muted)", marginBottom: 4 }}>{s.subtitle}</div>}
                    <div style={{ fontSize: 14, color: "var(--itw-muted)", lineHeight: 1.5 }}>{s.desc}</div>
                    {SUPPORT_CAPTIONS[s.id] && <div style={{ fontSize: 14, color: "var(--itw-text)", lineHeight: 1.5, marginTop: 6, fontWeight: 600 }}>{SUPPORT_CAPTIONS[s.id]}</div>}
                  </div>
                </div>
                <input
                  type="radio"
                  name="autism-support"
                  value={s.id}
                  checked={chosenSupport === s.id}
                  onChange={() => setChosenSupport(s.id)}
                  style={{ display: "none" }}
                />
              </label>
            ))}
          </div>

          <SensoryBeforeAfterCompare scenario={scenario} />

          <div className="itw-flow-nav">
            <button type="button" className="itw-cta itw-cta-line" onClick={() => setStep("reflect")}>Back</button>
            <button type="button" className="itw-cta itw-cta-dark" onClick={() => setStep("run_supported")}>
              Run with Support →
            </button>
          </div>
        </div>
      )}

      {step === "run_supported" && (
        <div className="itw-flow-page" key="run_supported">
          <div className="itw-flow-readtop">
            <h2 className="itw-flow-title">Run 2: Supported by {AUTISM_SUPPORT_CHOICES.find((s) => s.id === chosenSupport)?.title}</h2>
            <p className="itw-flow-lead" style={{ margin: 0 }}>
              Observe how adjusting sensory volume and visual competition frees up bandwidth for focus.
            </p>
          </div>
          <AutismSim
            mode="supported"
            supportType={chosenSupport}
            scenario={scenario}
            perspective={perspective}
            onComplete={handleSupportedComplete}
            onAbort={() => setStep("support")}
          />
        </div>
      )}

      {step === "explain" && (
        <div className="itw-flow-page" key="explain">
          <div className="itw-flow-narrow" style={{ margin: "0 auto 36px" }}>
            <Illustration
              artKey="autism-what-helps"
              width={1200}
              height={672}
              className="itw-art-what-helps"
              alt="Calm quiet sanctuary in school with soft indirect light, cushioned nook, and ear defenders enabling peaceful participation"
            />
            <h2 className="itw-flow-title itw-center">What this means in everyday life</h2>
            <p className="itw-flow-lead itw-center">
              Sensory overload is not a behavioural problem or a lack of self-control. It is a nervous system taking in more raw sensory input than it can sort through in real time.
            </p>

            <div
              style={{
                background: "rgba(102, 128, 77, 0.08)",
                border: "1px solid var(--itw-autism)",
                borderRadius: 18,
                padding: "20px 24px",
                margin: "24px 0",
              }}
            >
              <h4 style={{ margin: "0 0 8px", fontSize: 16, fontWeight: 800, color: "var(--itw-autism)" }}>
                The Takeaway: Accommodations change everything
              </h4>
              <p style={{ margin: "0 0 12px", fontSize: 14.5, lineHeight: 1.6, color: "var(--itw-text)" }}>
                When environmental supports like noise-dampening headphones, dimmable lights, and quiet retreat zones are available, autistic individuals can participate fully without exhausting their nervous systems on baseline sensory survival.
              </p>
              <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.55, color: "var(--itw-muted)" }}>
                <b>Diverse Sensory Profiles:</b> Autistic sensory experiences are varied and personal. Some individuals are sensory-avoiding (sensitive to fluorescent flicker, sudden noise, or visual crowds), while others are sensory-seeking (seeking deep pressure, rhythmic movement, or tactile engagement). Support should be tailored to the individual rather than assumed to be identical for all.
              </p>
            </div>
          </div>

          <h3 className="itw-flow-h3">The Data: Indian Epidemiology</h3>
          <FactsGrid
            facts={[
              {
                num: "~1 in 89",
                label: "estimated prevalence (~1.1%) among 3,964 children aged 2–9 years across five selected Indian study districts (fieldwork 2011–2012)",
                src: "Arora et al. / INCLEN Study, PLOS Medicine (5-district cohort)",
              },
              {
                num: "0.4%–1.8%",
                label: "regional variation across the five study sites (e.g. rural Palwal to urban North Goa), demonstrating local population and diagnostic variance",
                src: "INCLEN Study Group (Arora et al.)",
              },
              {
                num: "Cohort Context",
                label: "These findings represent the specific 5-region study sample and age band (2–9 years); they should not be interpreted as a current, nationally representative estimate",
                src: "Indian Journal of Medical Research Autism Reviews",
              },
            ]}
            note="An INCLEN population-based study across five selected Indian sites estimated autism prevalence at approximately 1 in 89 children aged 2–9, with variation across sites. These findings represent the study populations and should not be interpreted as a current, nationally representative estimate. Accommodations like quiet spaces, noise-dampening tools, and predictable transitions allow individuals to thrive."
            onComplete={() => {}}
          />

          <section className="itw-block itw-help-block" style={{ marginTop: 40 }}>
            <div className="itw-help-head">
              <div className="itw-help-icon" aria-hidden="true">
                <CueIcon name="headphones" size={20} />
              </div>
              <div>
                <div className="itw-help-eyebrow">Practical accommodations</div>
                <h3 className="itw-help-title">How you can help at home & in the classroom</h3>
              </div>
            </div>

            <QuietCorner />

            <StrategyTabs
              home={[
                "Build in a low-stimulation space the child can retreat to before overload turns into a meltdown, not after.",
                "Give transitions a warning — “five more minutes” — instead of a sudden switch between activities.",
                "Ask what specifically feels like “too much” (a sound, a fabric, a smell) instead of guessing.",
                "Treat stimming (rocking, hand-flapping, fidgeting) as a regulation tool, not something to stop.",
              ]}
              classroom={[
                "Offer noise-reducing headphones or a seat away from the door/window as a default option, not a special favor.",
                "Post the day's schedule visually — unpredictability is often harder than the activities themselves.",
                "Give instructions one step at a time, and check for understanding rather than assuming eye contact means engagement.",
                "Build in movement or quiet breaks between high-stimulation activities like assemblies or fire drills.",
              ]}
            />
            <HelpFooter />
          </section>

          <div className="itw-flow-nav" style={{ marginTop: 32 }}>
            <button type="button" className="itw-cta itw-cta-line" onClick={() => setStep("support")}>Back</button>
            <button type="button" className="itw-cta itw-cta-dark" onClick={() => setStep("next")}>Next Steps →</button>
          </div>
        </div>
      )}

      {step === "next" && (
        <div className="itw-flow-page itw-flow-narrow" key="next">
          <h2 className="itw-flow-title itw-center">Understanding creates a kinder world</h2>
          <p className="itw-flow-lead itw-center">
            Every child's sensory profile is unique. When we design environments that respect these differences, we allow their real strengths to shine.
          </p>
          <div className="itw-flow-nav itw-flow-nav-center">
            <a className="itw-cta itw-cta-dark" href="/assessments">Take an Assessment →</a>
            <a className="itw-cta itw-cta-line" href="/consult">Book a Consultation →</a>
          </div>
          <h3 className="itw-flow-h3">Explore More Experiences</h3>
          <div className="itw-flow-more">
            {more.map((m) => (
              <button
                type="button"
                key={m.key}
                className="itw-flow-more-card"
                data-m={m.key}
                onClick={() => onNavigate(m.key)}
              >
                <b>{m.name}</b>
                <span>{m.tag}</span>
                <i aria-hidden="true">→</i>
              </button>
            ))}
          </div>
          <div className="itw-flow-nav itw-flow-nav-center">
            <button type="button" className="itw-cta itw-cta-line" onClick={() => setStep("explain")}>Back</button>
            <button type="button" className="itw-cta itw-cta-line" onClick={onBack}>All experiences</button>
          </div>
        </div>
      )}
    </section>
  );
}

/* ================= ADHD: A Mind With Too Many Open Tabs ================= */

const ADHD_STEPS = [
  { key: "instructions", label: "Instructions" },
  { key: "run_baseline", label: "Run 1 (Quiet)" },
  { key: "interrupted_intro", label: "Interruption Brief" },
  { key: "run_interrupted", label: "Run 2 (Competing Pulls)" },
  { key: "reflect", label: "Reflect & Compare" },
  { key: "support", label: "Support Experiment" },
  { key: "explain", label: "Understanding & Action" },
];

const ADHD_STEP_INDEX = {
  instructions: 0,
  run_baseline: 1,
  interrupted_intro: 2,
  run_interrupted: 3,
  reflect: 4,
  support: 5,
  run_supported: 5,
  explain: 6,
};

const ADHD_REFLECT_QS = [
  {
    q: "During the second run with interruptions, where did you notice the cognitive friction?",
    options: [
      "Even when I tried to ignore the notification toasts, reading them felt almost involuntary.",
      "Re-orienting back to the assignment after dismissing a distraction took noticeable mental effort.",
      "The wandering thought chips pulled my curiosity away from the primary assignment goal.",
      "The task felt significantly more draining even though the core assignment steps were identical.",
    ],
  },
];

const ADHD_SUPPORT_CHOICES = [
  {
    id: "checklist",
    title: "Externalized Visual Checklist",
    subtitle: "Pinned step-by-step progress anchors",
    desc: "Anchors working memory with a high-contrast checklist of completed and remaining steps so you never lose your place.",
    tag: "Working Memory Scaffolding",
    art: "support-adhd-checklist",
  },
  {
    id: "filter",
    title: "Focus Shield / Do Not Disturb",
    subtitle: "Mutes external pings and tabs",
    desc: "Completely filters out sudden notification popups and hides unrelated browser tabs to protect unbroken attention.",
    tag: "Environmental Filter",
    art: "support-adhd-filter",
  },
  {
    id: "chunking",
    title: "Task Chunking (One-Next-Step)",
    subtitle: "Isolates one sub-step at a time",
    desc: "Hides future steps and secondary tangents, presenting only the single immediate next action in a focused card.",
    tag: "Executive Scaffolding",
    art: "support-adhd-chunking",
  },
];

const ADHD_EXTERNAL_NOTIFICATIONS = [
  { id: "chat_citation", channel: "external", icon: "💬", title: "Class Group Chat", body: "Has anyone found the citation for the Bangalore biodiversity report?", autoExpire: 9 },
  { id: "cal_checkin", channel: "external", icon: "📅", title: "Calendar Alert", body: "Biology Group Check-in starting in 15 minutes.", autoExpire: 12 },
  { id: "batt_warning", channel: "external", icon: "🔋", title: "Battery Warning", body: "14% remaining — please connect your laptop power adapter.", autoExpire: 10 },
  { id: "deliv_update", channel: "external", icon: "📦", title: "Delivery Update", body: "Package out for delivery in your neighborhood.", autoExpire: 8 },
  { id: "portal_reminder", channel: "external", icon: "🔔", title: "Portal Reminder", body: "Assignment submission window closes at the end of class.", autoExpire: 14 },
  { id: "library_room", channel: "external", icon: "📚", title: "Library Notice", body: "Quiet study cubicle reservation confirmed for 4:00 PM.", autoExpire: 9 },
  { id: "friend_dm", channel: "external", icon: "💬", title: "Rohan (Direct Message)", body: "Did you finish question 3 on lake buffer zones yet?", autoExpire: 8 },
];

const ADHD_INTERNAL_THOUGHTS = [
  { id: "thought_garden", channel: "thought", icon: "💭", title: "Balcony Herb Garden", body: "Did I water the balcony coriander pots this morning?", tangentTitle: "Balcony Herb Garden", tangentText: "You wonder if the afternoon heat will dry out the soil... but you need to submit this ecology brief first!", autoExpire: 11 },
  { id: "thought_pelicans", channel: "thought", icon: "💭", title: "Spot-Billed Pelicans", body: "Do spot-billed pelicans still nest at Bellandur lake in winter?", tangentTitle: "Spot-Billed Pelicans in Bengaluru", tangentText: "Spot-billed pelicans and painted storks still nest in urban wetland patches when water quality permits.", autoExpire: 11 },
  { id: "thought_tabs", channel: "thought", icon: "💭", title: "Tab Clutter Tangent", body: "My browser tabs are so messy, should I organize them first?", tangentTitle: "Tab Organizer Tangent", tangentText: "You spent 40 seconds bookmarking tabs before remembering your ecology assignment is due!", autoExpire: 10 },
  { id: "thought_tea", channel: "thought", icon: "💭", title: "Hot Ginger Tea", body: "A warm cup of ginger tea would really help me focus right now...", tangentTitle: "Tea Break Reflection", tangentText: "You consider going to the kitchen for hot tea, then remember the clock is ticking on your assignment.", autoExpire: 9 },
  { id: "thought_camera", channel: "thought", icon: "💭", title: "Camera Battery", body: "Did I recharge my camera battery for Sunday morning bird walk?", tangentTitle: "Weekend Bird Walk", tangentText: "You imagine spotting kingfishers along the lake, but your immediate assignment needs your attention.", autoExpire: 10 },
];

const ADHD_TANGENT_POOL = [
  {
    id: "tangent_species",
    label: "🦆 Spot-Billed Pelican Diet",
    title: "Spot-Billed Pelican Diet Tangent",
    text: "You open three Wikipedia tabs researching what pelicans eat in South Indian wetlands, spending two minutes fascinated by bird beaks before remembering your assignment!",
  },
  {
    id: "tangent_tab_clean",
    label: "🔖 Tab Bookmark Organization",
    title: "Tab Organization Rabbit Hole",
    text: "You start categorizing your 27 open browser tabs into neat color-coded folders... and realize you haven't written a single sentence of your assignment brief.",
  },
  {
    id: "tangent_music",
    label: "🎧 Search Lo-Fi Focus Playlist",
    title: "The Perfect Study Playlist Quest",
    text: "You spend 90 seconds previewing eight different instrumental tracks searching for the exact frequency to help you focus, losing your train of thought in the process.",
  },
  {
    id: "tangent_tea",
    label: "☕ Kitchen Ginger Tea Break",
    title: "Kitchen Tea Daydream",
    text: "You daydream about brewing fresh ginger and cardamom tea. It feels urgent and necessary right now, but your assignment timer is still running!",
  },
];

function createPrng(seed = 1337) {
  let s = seed >>> 0;
  return function next() {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleWith(rand, arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function AdhdWorkspaceSim({ mode = "baseline", intensity = "moderate", supportType = "filter", onComplete, onAbort }) {
  const { soundOn } = useContext(SettingsContext);
  const [selectedKeywords, setSelectedKeywords] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [activeTangent, setActiveTangent] = useState(null);
  const [distractionsDismissed, setDistractionsDismissed] = useState(0);
  const [tangentsExplored, setTangentsExplored] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [running, setRunning] = useState(true);
  const [paused, setPaused] = useState(false);
  const [focusSpotlight, setFocusSpotlight] = useState(mode === "supported");
  // Focus Shield support: pings that would have arrived are caught and counted instead of shown
  const [blockedPings, setBlockedPings] = useState([]);

  const startTimeRef = useRef(0);
  const timerIntervalRef = useRef(null);
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  // Handle sound drone
  useEffect(() => {
    audio.setDroneGain("adhd", soundOn && running && !paused && mode === "interrupted" ? 0.03 : 0.0001);
  }, [soundOn, running, paused, mode]);

  useEffect(() => {
    if (!soundOn || mode !== "interrupted") {
      audio.stopDrone("adhd");
      return;
    }
    audio.startDrone("adhd", { freqs: [220, 330], type: "triangle" });
    return () => audio.stopDrone("adhd");
  }, [soundOn, mode]);

  const clearTimers = useCallback(() => {
    if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    timerIntervalRef.current = null;
  }, []);

  // Simulation stopwatch
  useEffect(() => {
    startTimeRef.current = performance.now();
    timerIntervalRef.current = setInterval(() => {
      setElapsed(parseFloat(((performance.now() - startTimeRef.current) / 1000).toFixed(1)));
    }, 100);
    return clearTimers;
  }, [clearTimers]);

  // Distinct tasks per round to completely prevent muscle memory
  const ADHD_TASKS = {
    baseline: {
      topic: "Planetary Science • Robotic Exploration",
      title: "Mars Surface & Atmosphere",
      text: "Mars is often called the Red Planet because its surface dust is rich in iron minerals. Robotic rovers navigate across ancient volcanic craters, sampling minerals and analyzing the thin carbon dioxide atmosphere for clues of prehistoric rivers.",
      instruction: "Identify the 3 planetary science concepts in the brief above:",
      targets: ["Robotic Rovers", "Volcanic Craters", "Carbon Atmosphere"],
      options: [
        "Robotic Rovers",
        "Glacial Tundra",
        "Volcanic Craters",
        "Saturn Rings",
        "Carbon Atmosphere",
        "Solar Flare",
      ],
    },
    interrupted: {
      topic: "Deep Oceanography • Mariana Trench",
      title: "Abyssal Marine Biology",
      text: "Seven miles down in the Pacific Ocean lies perpetual midnight and crushing pressure. Mysterious fish create flashes of blue bioluminescence to communicate, while clouds of microscopic plankton drift past thermal chimneys in a unique submarine ecosystem.",
      instruction: "Click the 3 ocean concepts in the brief above while pings compete for focus:",
      targets: ["Luminous Bioluminescence", "Microscopic Plankton", "Deep Ecosystem"],
      options: [
        "Luminous Bioluminescence",
        "Coral Lagoon",
        "Microscopic Plankton",
        "Desert Dune",
        "Deep Ecosystem",
        "Photosynthesis",
      ],
    },
    supported: {
      topic: "Ancient Civilizations • Indus River Valley",
      title: "Planned Urban Archaeology",
      text: "Four thousand years ago along the Indus River, engineers built planned cities with covered drains. Craftspeople carved beads from red carnelian, stamped unicorn seals onto trading goods, and docked international freight boats at the tidal harbor of Lothal.",
      instruction: "Click the 3 Indus Valley concepts below (Focus Spotlight active):",
      targets: ["Carved Carnelian", "Unicorn Seals", "Tidal Harbor"],
      options: [
        "Carved Carnelian",
        "Pyramid Tombs",
        "Unicorn Seals",
        "Gladiator Arena",
        "Tidal Harbor",
        "Roman Colosseum",
      ],
    },
  };

  const currentTask = ADHD_TASKS[mode] || ADHD_TASKS.baseline;

  // Synthesized Web Audio cues for distinct distraction types
  const playAdhdSound = useCallback((type) => {
    if (!soundOn || typeof window === "undefined") return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!window.__adhdAudioCtx) window.__adhdAudioCtx = new AudioCtx();
      const ctx = window.__adhdAudioCtx;
      if (ctx.state === "suspended") ctx.resume();
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      if (type === "ping") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(880, now);
        osc.frequency.setValueAtTime(1320, now + 0.08);
        gain.gain.setValueAtTime(0.18, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
        osc.start(now);
        osc.stop(now + 0.36);
      } else if (type === "buzzer") {
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(220, now);
        gain.gain.setValueAtTime(0.15, now);
        gain.gain.linearRampToValueAtTime(0.01, now + 0.28);
        osc.start(now);
        osc.stop(now + 0.3);
      } else if (type === "chat") {
        osc.type = "triangle";
        osc.frequency.setValueAtTime(1040, now);
        osc.frequency.setValueAtTime(1280, now + 0.06);
        osc.frequency.setValueAtTime(1560, now + 0.12);
        gain.gain.setValueAtTime(0.16, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
        osc.start(now);
        osc.stop(now + 0.27);
      } else if (type === "whoosh") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(320, now);
        osc.frequency.exponentialRampToValueAtTime(1600, now + 0.28);
        gain.gain.setValueAtTime(0.14, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
        osc.start(now);
        osc.stop(now + 0.36);
      }
    } catch {}
  }, [soundOn]);

  // Focus Shield (supported run): the same pings as the Distraction Storm arrive, but are silently caught
  useEffect(() => {
    if (mode !== "supported" || supportType !== "filter" || paused || !running) return undefined;
    const pings = [
      { delay: 800, label: "Discord • #study-buddies" },
      { delay: 2400, label: "Calendar reminder" },
      { delay: 4800, label: "Delivery alert" },
      { delay: 7200, label: "WhatsApp • Family Group" },
      { delay: 9800, label: "Spotify now playing" },
      { delay: 12500, label: "Trending news" },
    ];
    const timers = pings.map((x) => setTimeout(() => setBlockedPings((prev) => [...prev, x.label]), x.delay));
    return () => timers.forEach(clearTimeout);
  }, [mode, supportType, paused, running]);

  // Dynamic Distraction Generator for interrupted mode: Multi-font, multi-color pop-ins
  useEffect(() => {
    if (mode === "baseline" || mode === "supported" || paused || !running) {
      return undefined;
    }

    const timers = [];
    let isCancelled = false;

    const notifPool = [
      {
        id: "msg1",
        title: "⚡ Discord • #study-buddies",
        body: "Aryan: \"Wait, is the assignment due at 5 PM or midnight?! ANSWER PLS\"",
        icon: "💬",
        delay: 800,
        sound: "chat",
        styleType: "discord",
      },
      {
        id: "msg2",
        title: "📅 Calendar Reminder",
        body: "Dentist appointment tomorrow at 4:30 PM",
        icon: "⏰",
        delay: 2400,
        sound: "buzzer",
        styleType: "calendar",
      },
      {
        id: "msg3",
        title: "📦 Amazon Delivery Alert",
        body: "Driver is 2 stops away! Package arriving shortly.",
        icon: "🚚",
        delay: 4800,
        sound: "ping",
        styleType: "delivery",
      },
      {
        id: "msg4",
        title: "🔥 WhatsApp • Family Group (42 unread)",
        body: "Mom sent a 4-minute voice note + 8 recipe photos",
        icon: "📱",
        delay: 7200,
        sound: "chat",
        styleType: "whatsapp",
      },
      {
        id: "msg5",
        title: "🎵 Spotify Now Playing",
        body: "Liked: \"synthwave late-night coding beats vol. 4\"",
        icon: "🎧",
        delay: 9800,
        sound: "whoosh",
        styleType: "spotify",
      },
      {
        id: "msg6",
        title: "✨ Breaking Trend",
        body: "Everyone is talking about the new rover photos right now!",
        icon: "🚀",
        delay: 12500,
        sound: "ping",
        styleType: "trend",
      },
    ];

    notifPool.forEach((item) => {
      timers.push(setTimeout(() => {
        if (isCancelled) return;
        playAdhdSound(item.sound);
        setNotifications((prev) => [item, ...prev.slice(0, 2)]);
      }, item.delay));
    });

    return () => {
      isCancelled = true;
      timers.forEach(clearTimeout);
    };
  }, [mode, paused, running, playAdhdSound]);

  const visibleNotifications = (mode === "baseline" || mode === "supported" || paused || !running) ? [] : notifications;

  const handleToggleKeyword = (kw) => {
    if (soundOn) audio.cue("tap");
    if (!currentTask.targets.includes(kw)) {
      if (soundOn) audio.cue("flicker");
      return;
    }

    const next = selectedKeywords.includes(kw)
      ? selectedKeywords.filter((k) => k !== kw)
      : [...selectedKeywords, kw];
    setSelectedKeywords(next);

    // If all 3 targets identified, finish!
    if (currentTask.targets.every((t) => next.includes(t))) {
      clearTimers();
      setRunning(false);
      if (soundOn) audio.cue("slam");
      const finalTime = elapsed > 0 ? elapsed : 0.1;
      onCompleteRef.current?.({
        time: finalTime,
        distractionsDismissed,
        tangentsExplored,
      });
    }
  };

  const dismissNotif = (id) => {
    if (soundOn) audio.cue("tap");
    setNotifications((prev) => prev.filter((n) => n.id !== id));
    setDistractionsDismissed((c) => c + 1);
  };

  const openTangent = (tangent) => {
    if (soundOn) audio.cue("tap");
    setActiveTangent(tangent);
    setTangentsExplored((c) => c + 1);
  };

  const TANGENT_BUBBLES = [
    { id: "t1", title: "💭 Wait, do otters hold hands when they sleep?", text: "Yes! Sea otters hold hands while floating to avoid drifting apart in currents. Cute, but back to biology!", top: "18%", left: "6%" },
    { id: "t2", title: "💭 Did I turn off the kitchen stove?", text: "Checked in your mind: yes, the kettle was turned off after making chai.", top: "70%", left: "12%" },
    { id: "t3", title: "💭 What was that song from the car earlier?", text: "It was that nostalgic acoustic tune. Your brain spent 20 seconds trying to remember the chorus melody.", top: "25%", right: "8%" },
  ];

  return (
    <div className="itw-desk-sim" role="region" aria-label="ADHD Attention Regulation Simulation">
      <div className="itw-desk-bg-wrap" aria-hidden="true">
        <Illustration
          artKey="adhd-workspace"
          width={1200}
          height={672}
          className="itw-desk-bg-img"
          decorative
        />
      </div>

      {/* Desk Status Bar */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, position: "relative", zIndex: 5 }}>
        <div>
          <span style={{ fontSize: 11, fontWeight: 800, textTransform: "uppercase", color: "var(--itw-adhd)", letterSpacing: "0.08em" }}>
            {mode === "baseline" ? "Run 1 (Quiet Baseline • Mars)" : mode === "interrupted" ? "Run 2 (The Distraction Storm • Deep Sea)" : "Run 3 (Focus Spotlight • Indus Valley)"}
          </span>
          <h3 style={{ fontSize: 20, fontWeight: 800, color: "var(--itw-text)", margin: "4px 0" }}>
            {currentTask.title}
          </h3>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <span style={{ fontSize: 14, fontFamily: "var(--font-mono)", fontWeight: 700, color: "var(--itw-muted)" }}>
            ⏱️ {elapsed.toFixed(1)}s
          </span>
          <button type="button" className="itw-pill-btn" onClick={onAbort}>Exit</button>
        </div>
      </div>

      {/* Tangent Modal */}
      {activeTangent && (
        <div className="itw-tangent-overlay" role="dialog" aria-modal="true" aria-label="Associative Thought">
          <div className="itw-tangent-modal">
            <div style={{ fontSize: 32, marginBottom: 8 }} aria-hidden="true">💭</div>
            <h3 style={{ fontSize: 20, fontWeight: 800, color: "var(--itw-text)", marginBottom: 8 }}>
              {activeTangent.title}
            </h3>
            <p style={{ fontSize: 15, color: "var(--itw-muted)", lineHeight: 1.6, marginBottom: 20 }}>
              {activeTangent.text}
            </p>
            <button
              type="button"
              className="itw-cta itw-cta-dark"
              onClick={() => setActiveTangent(null)}
            >
              ← Return to Assignment
            </button>
          </div>
        </div>
      )}

      {/* Central Reading & Focus Box - Distractions float directly on top & near text */}
      <div className={`itw-adhd-focus-box${focusSpotlight ? " itw-spotlight" : ""}`} style={{ position: "relative" }}>
        {/* Floating pop-in notifications directly over reading & question area */}
        {mode === "interrupted" && notifications.length > 0 && (
          <div className="itw-adhd-toast-float-container" aria-live="polite">
            {notifications.slice(0, 2).map((n, idx) => (
              <div
                key={n.id}
                className={`itw-desk-toast itw-toast-${n.styleType || "default"} itw-toast-floating itw-distraction-burst itw-float-${idx}`}
              >
                <span className="itw-toast-icon" aria-hidden="true">{n.icon}</span>
                <div className="itw-toast-content">
                  <div className="itw-toast-title">{n.title}</div>
                  <div className="itw-toast-body">{n.body}</div>
                </div>
                <button
                  type="button"
                  className="itw-toast-close"
                  aria-label={`Dismiss ${n.title}`}
                  onClick={() => dismissNotif(n.id)}
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <span style={{ fontSize: 12, fontWeight: 800, textTransform: "uppercase", color: "var(--itw-adhd)", letterSpacing: "0.06em" }}>
            {currentTask.topic}
          </span>
          {mode === "supported" && (
            <span style={{ fontSize: 12, fontWeight: 700, padding: "3px 10px", borderRadius: 999, background: "var(--itw-adhd-soft)", color: "var(--itw-adhd)" }}>
              ✨ {(ADHD_SUPPORT_CHOICES.find((x) => x.id === supportType) || {}).title || "Focus Spotlight"} Active
            </span>
          )}
        </div>

        {/* What the chosen support actually does */}
        {mode === "supported" && supportType === "checklist" && (
          <div style={{ border: "2px solid var(--itw-adhd)", borderRadius: 12, padding: "10px 14px", marginBottom: 14, background: "var(--itw-adhd-soft)" }} aria-label="Pinned checklist">
            <div style={{ fontSize: 12, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--itw-adhd)", marginBottom: 6 }}>📌 Pinned checklist</div>
            <div style={{ fontSize: 14, color: "var(--itw-text)", lineHeight: 1.7 }}>
              <div>✅ Read the brief</div>
              {currentTask.targets.map((t, i) => (
                <div key={t}>{selectedKeywords.includes(t) ? "✅" : "⬜"} Find concept {i + 1}{selectedKeywords.includes(t) ? `: ${t}` : ""}</div>
              ))}
              <div>{selectedKeywords.length === 3 ? "✅" : "⬜"} Done</div>
            </div>
          </div>
        )}
        {mode === "supported" && supportType === "filter" && (
          <div style={{ border: "2px solid var(--itw-adhd)", borderRadius: 12, padding: "10px 14px", marginBottom: 14, background: "var(--itw-adhd-soft)" }} aria-live="polite">
            <div style={{ fontSize: 14, fontWeight: 800, color: "var(--itw-adhd)" }}>🛡️ Focus Shield on: {blockedPings.length} {blockedPings.length === 1 ? "ping" : "pings"} blocked</div>
            <div style={{ fontSize: 13, color: "var(--itw-muted)", marginTop: 2 }}>
              {blockedPings.length === 0 ? "Nothing has tried to interrupt you yet." : `Held back for later: ${blockedPings.slice(-3).join(", ")}${blockedPings.length > 3 ? " …" : ""}`}
            </div>
          </div>
        )}
        {mode === "supported" && supportType === "chunking" && (
          <div style={{ border: "2px solid var(--itw-adhd)", borderRadius: 12, padding: "10px 14px", marginBottom: 14, background: "var(--itw-adhd-soft)" }}>
            <div style={{ fontSize: 12, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--itw-adhd)" }}>🧩 One step at a time</div>
            <div style={{ fontSize: 18, fontWeight: 800, color: "var(--itw-text)", marginTop: 2 }}>
              {selectedKeywords.length >= 3 ? "All steps done" : `Now: find concept ${selectedKeywords.length + 1} of 3`}
            </div>
          </div>
        )}

        <p style={{ fontSize: 16, lineHeight: 1.7, color: "var(--itw-text)", marginBottom: 18 }}>
          {currentTask.text}
        </p>

        <div style={{ borderTop: "1px solid var(--itw-border)", paddingTop: 14 }}>
          <div style={{ fontSize: 13, fontWeight: 800, color: "var(--itw-muted)", marginBottom: 8 }}>
            {mode === "supported" && supportType === "chunking"
              ? "Pick just the next concept from the list:"
              : `${currentTask.instruction} (${selectedKeywords.length} of 3 selected):`}
          </div>
          <div className="itw-adhd-keywords">
            {(mode === "supported" && supportType === "chunking"
              ? currentTask.options.filter((o) => !selectedKeywords.includes(o))
              : currentTask.options
            ).map((kw) => {
              const isSelected = selectedKeywords.includes(kw);
              return (
                <button
                  key={kw}
                  type="button"
                  className={`itw-adhd-keychip${isSelected ? " itw-selected" : ""}`}
                  onClick={() => handleToggleKeyword(kw)}
                >
                  {isSelected ? "✓ " : "+ "} {kw}
                </button>
              );
            })}
          </div>
        </div>

        {/* Stray thoughts right near answering options */}
        {mode === "interrupted" && (
          <div className="itw-adhd-tangents-strip" style={{ visibility: activeTangent ? "hidden" : "visible" }}>
            <span className="itw-adhd-tangents-label">💭 Stray thoughts:</span>
            {TANGENT_BUBBLES.map((t) => (
              <button
                key={t.id}
                type="button"
                className="itw-spark-thought"
                onClick={() => openTangent(t)}
              >
                {t.title}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Bottom Hint */}
      <div style={{ fontSize: 13, color: "var(--itw-muted)", textAlign: "center", marginTop: 12 }}>
        {mode === "interrupted"
          ? "Notice how notifications and wandering thoughts pull your eyes away from finishing a 15-second task."
          : supportType === "checklist"
            ? "The pinned list holds the plan for you, so an interruption never makes you lose your place."
            : supportType === "chunking"
              ? "Seeing only the very next step makes the whole task feel smaller and easier to start."
              : "With competing pulls filtered out, holding continuous focus requires a fraction of the mental energy."}
      </div>
    </div>
  );
}

function AdhdModule({ onBack, onNavigate }) {
  const { setSoundOn } = useContext(SettingsContext);
  const [step, setStep] = useState("intro");
  const [intensity, setIntensity] = useState("moderate");

  useEffect(() => {
    setSoundOn?.(true);
    audio.setEnabled(true);
  }, [setSoundOn]);
  const [results, setResults] = useState({
    baseline: null,
    interrupted: null,
    supported: null,
  });
  const [chosenSupport, setChosenSupport] = useState("checklist");
  const [reflectionAnswers, setReflectionAnswers] = useState([null]);

  const stepIndex = ADHD_STEP_INDEX[step];
  const more = MODULES.filter((m) => m.key !== "adhd");

  const handleBaselineComplete = (data) => {
    setResults((prev) => ({ ...prev, baseline: data }));
    setStep("interrupted_intro");
  };

  const handleInterruptedComplete = (data) => {
    setResults((prev) => ({ ...prev, interrupted: data }));
    setStep("reflect");
  };

  const handleSupportedComplete = (data) => {
    setResults((prev) => ({ ...prev, supported: data }));
    setStep("explain");
  };

  return (
    <section className="itw-view itw-module itw-flow" data-accent="adhd">
      <FlowCrumbs name="ADHD" onBack={onBack} />
      {stepIndex !== undefined && <FlowStepper steps={ADHD_STEPS} current={stepIndex} />}

      {step === "intro" && (
        <div className="itw-flow-page itw-flow-intro" key="intro">
          <div>
            <h2 className="itw-flow-title">ADHD</h2>
            <div className="itw-flow-sub">A Mind With Too Many Open Tabs</div>
            <p className="itw-flow-lead">
              It is a common myth that ADHD is simply a lack of attention. In reality, attention is abundant — but
              it is drawn equally to every stimulus in the room. Holding focus on a quiet assignment while notifications,
              stray thoughts, and tangential curiosities compete for working memory requires constant, exhausting effort.
            </p>
            <ul className="itw-flow-meta">
              <li><span aria-hidden="true">•</span> Takes 2–3 minutes</li>
              <li><span aria-hidden="true">🖥️</span> First-person desk workspace simulation</li>
              <li><span aria-hidden="true">•</span> Not a diagnostic test</li>
            </ul>
            <button type="button" className="itw-cta itw-cta-dark" onClick={() => setStep("instructions")}>
              Start the Experience →
            </button>
          </div>
          <IntroVignette moduleKey="adhd" />
        </div>
      )}

      {step === "instructions" && (
        <div className="itw-flow-page itw-flow-narrow" key="instructions">
          <div className="itw-scene-plate">
            <Illustration
              artKey="adhd-workspace"
              width={1200}
              height={672}
              className="itw-scene-plate-img"
              alt="A boy sits cross-legged on a floor covered in scattered toys, books and puzzle pieces, looking overwhelmed"
            />
            <div className="itw-scene-plate-overlay">
              <span className="itw-scene-tag">📍 Setting • Bangalore School Study Desk</span>
              <p className="itw-scene-caption">Friday afternoon homework session: multiple research articles, notebook notes, and constant background notifications.</p>
            </div>
          </div>
          <h2 className="itw-flow-title itw-center">Before you begin Run 1</h2>
          <p className="itw-flow-lead itw-center">
            You will act as a student preparing a short brief on <b>Urban Wildlife Conservation</b> in Bengaluru.
          </p>
          <ul className="itw-flow-list">
            <li><span aria-hidden="true">•</span> Read the brief, check notes in adjacent tabs, and extract 2 key data points.</li>
            <li><span aria-hidden="true">•</span> Select an evidence-based conservation policy and submit the assignment.</li>
            <li><span aria-hidden="true">•</span> In this first run, your digital environment is completely quiet and uninterrupted.</li>
          </ul>

          <div style={{ margin: "24px 0", background: "var(--itw-panel)", padding: 18, borderRadius: 16, border: "1px solid var(--itw-border)" }}>
            <div style={{ fontWeight: 800, fontSize: 15, marginBottom: 8, color: "var(--itw-text)" }}>
              Choose Interruption Pacing for Run 2:
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}>
              {[
                { id: "gentle", label: "Gentle", desc: "Longer intervals between pings" },
                { id: "moderate", label: "Moderate", desc: "Realistic everyday pacing" },
                { id: "complex", label: "Intense", desc: "Rapid competing stimuli" },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setIntensity(opt.id)}
                  style={{
                    padding: "10px 12px",
                    borderRadius: 12,
                    border: `2px solid ${intensity === opt.id ? "var(--itw-adhd)" : "var(--itw-border)"}`,
                    background: intensity === opt.id ? "var(--itw-adhd-soft)" : "var(--itw-panel-2)",
                    color: "var(--itw-text)",
                    cursor: "pointer",
                    textAlign: "center",
                    font: "inherit",
                  }}
                >
                  <div style={{ fontWeight: 800, fontSize: 14 }}>{opt.label}</div>
                  <div style={{ fontSize: 11, color: "var(--itw-muted)", marginTop: 2 }}>{opt.desc}</div>
                </button>
              ))}
            </div>
          </div>

          <p className="itw-flow-note itw-center">
            This activity is an educational demonstration of cognitive load and environmental scaffolding. Individual ADHD profiles vary widely and cannot be measured by a computer task.
          </p>
          <div className="itw-flow-nav">
            <button type="button" className="itw-cta itw-cta-line" onClick={() => setStep("intro")}>Back</button>
            <button type="button" className="itw-cta itw-cta-dark" onClick={() => setStep("run_baseline")}>
              Start Run 1 (Quiet) →
            </button>
          </div>
        </div>
      )}

      {step === "run_baseline" && (
        <div className="itw-flow-page" key="run_baseline">
          <div className="itw-flow-readtop">
            <h2 className="itw-flow-title">Run 1: Quiet Assignment Preparation</h2>
            <p className="itw-flow-lead" style={{ margin: 0 }}>Notice the rhythm of work when nothing competes for your attention.</p>
          </div>
          <AdhdWorkspaceSim mode="baseline" onComplete={handleBaselineComplete} onAbort={() => setStep("instructions")} />
        </div>
      )}

      {step === "interrupted_intro" && (
        <div className="itw-flow-page itw-flow-narrow" key="interrupted_intro">
          <Illustration
            artKey="adhd-run-brief"
            width={1200}
            height={672}
            className="itw-art-run-brief"
            alt="Study desk with an open laptop, glowing phone notification, and creative sketches competing for attention"
          />
          <h2 className="itw-flow-title itw-center">Now, Run 2: Competing Pulls on Focus</h2>
          <p className="itw-flow-lead itw-center">
            {results.baseline
              ? `You finished the quiet run in ${results.baseline.time.toFixed(1)} seconds.`
              : "Great start."}
            {" "}Now, attempt the assignment under everyday conditions where notifications, chat pings, and internal thoughts compete for attention.
          </p>
          <ul className="itw-flow-list">
            <li><span aria-hidden="true">•</span> Notification toasts and group chat pings will appear around your workspace.</li>
            <li><span aria-hidden="true">•</span> Associative wandering thoughts may tempt you to branch into side tabs.</li>
            <li><span aria-hidden="true">•</span> Notice how much cognitive effort is spent re-orienting back to where you left off.</li>
          </ul>
          <div className="itw-flow-nav">
            <button type="button" className="itw-cta itw-cta-line" onClick={() => setStep("run_baseline")}>Back to Run 1</button>
            <button type="button" className="itw-cta itw-cta-dark" onClick={() => setStep("run_interrupted")}>
              Start Run 2 (Competing Pulls) →
            </button>
          </div>
        </div>
      )}

      {step === "run_interrupted" && (
        <div className="itw-flow-page" key="run_interrupted">
          <div className="itw-flow-readtop">
            <h2 className="itw-flow-title">Run 2: Competing Pulls on Attention</h2>
            <p className="itw-flow-lead" style={{ margin: 0 }}>Prepare and submit your brief while managing unexpected interruptions.</p>
          </div>
          <AdhdWorkspaceSim
            mode="interrupted"
            intensity={intensity}
            onComplete={handleInterruptedComplete}
            onAbort={() => setStep("interrupted_intro")}
          />
        </div>
      )}

      {step === "reflect" && (
        <div className="itw-flow-page itw-flow-narrow" key="reflect">
          <h2 className="itw-flow-title itw-center">What did you observe about your attention?</h2>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: 16,
              margin: "24px 0",
              background: "var(--itw-panel)",
              padding: 20,
              borderRadius: 20,
              border: "1px solid var(--itw-border)",
            }}
          >
            <div style={{ textAlign: "center", padding: 12 }}>
              <div style={{ fontSize: 13, textTransform: "uppercase", color: "var(--itw-muted)", fontWeight: 700 }}>
                Run 1 (Quiet)
              </div>
              <div style={{ fontSize: 32, fontWeight: 900, color: "var(--itw-text)", margin: "8px 0" }}>
                {results.baseline ? `${results.baseline.time.toFixed(1)}s` : "—"}
              </div>
              <div style={{ fontSize: 13, color: "var(--itw-muted)" }}>0 interruptions</div>
            </div>
            <div style={{ textAlign: "center", padding: 12, borderLeft: "1px solid var(--itw-border)" }}>
              <div style={{ fontSize: 13, textTransform: "uppercase", color: "var(--itw-adhd)", fontWeight: 700 }}>
                Run 2 (Competing Pulls)
              </div>
              <div style={{ fontSize: 32, fontWeight: 900, color: "var(--itw-adhd)", margin: "8px 0" }}>
                {results.interrupted ? `${results.interrupted.time.toFixed(1)}s` : "—"}
              </div>
              <div style={{ fontSize: 13, color: "var(--itw-muted)" }}>
                {results.interrupted ? `${results.interrupted.distractionsDismissed} dismissed • ${results.interrupted.distractionsDeferred || 0} snoozed • ${results.interrupted.tangentsExplored} tangents` : "—"}
              </div>
            </div>
          </div>

          <p className="itw-flow-lead" style={{ fontSize: 16, lineHeight: 1.6 }}>
            {results.baseline && results.interrupted && results.interrupted.time > results.baseline.time
              ? `In this round, interruptions and competing stimuli changed your task time by ${(results.interrupted.time - results.baseline.time).toFixed(1)} seconds. Recovering focus after each distraction required re-orienting to the task sequence. Breaking tasks into smaller steps or reducing non-essential interruptions may help in some contexts. This task is an observation of external distractions and scaffolding, not an ADHD test.`
              : "In this round, interruptions changed your task time. Recovering focus after each distraction required re-orienting to the task sequence. Breaking tasks into smaller steps or reducing non-essential interruptions may help in some contexts. This task is an observation of external distractions, not an ADHD test."}
          </p>

          <FlowQuestions
            questions={ADHD_REFLECT_QS}
            answers={reflectionAnswers}
            onPick={(qi, oi) => {
              setReflectionAnswers((prev) => {
                const next = [...prev];
                next[qi] = oi;
                return next;
              });
            }}
          />

          <div className="itw-flow-nav" style={{ marginTop: 24 }}>
            <button type="button" className="itw-cta itw-cta-line" onClick={() => setStep("run_interrupted")}>
              Re-run Task
            </button>
            <button type="button" className="itw-cta itw-cta-dark" onClick={() => setStep("support")}>
              Try an Environmental Support →
            </button>
          </div>
        </div>
      )}

      {step === "support" && (
        <div className="itw-flow-page itw-flow-narrow" key="support">
          <h2 className="itw-flow-title itw-center">Change the environment: Try a support</h2>
          <p className="itw-flow-lead itw-center">
            Children with ADHD do not lack willpower — they thrive when the environment provides executive scaffolding. Choose an accommodation below to test its impact:
          </p>
          <div style={{ display: "grid", gap: 14, margin: "24px 0" }}>
            {ADHD_SUPPORT_CHOICES.map((s) => (
              <label
                key={s.id}
                style={{
                  display: "block",
                  padding: "16px 20px",
                  borderRadius: 18,
                  border: `2px solid ${chosenSupport === s.id ? "var(--itw-adhd)" : "var(--itw-border)"}`,
                  background: chosenSupport === s.id ? "var(--itw-adhd-soft)" : "var(--itw-panel)",
                  cursor: "pointer",
                  transition: "all 0.2s ease",
                }}
              >
                <div className="itw-support-card-content">
                  {s.art && (
                    <Illustration
                      artKey={s.art}
                      width={72}
                      height={72}
                      className="itw-support-thumb"
                      decorative
                    />
                  )}
                  <div className="itw-support-card-text">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                      <div style={{ fontWeight: 800, fontSize: 17, color: "var(--itw-text)" }}>{s.title}</div>
                      <span
                        style={{
                          fontSize: 11,
                          textTransform: "uppercase",
                          fontWeight: 800,
                          letterSpacing: "0.06em",
                          padding: "3px 10px",
                          borderRadius: 99,
                          background: "var(--itw-panel-2)",
                          color: "var(--itw-muted)",
                        }}
                      >
                        {s.tag}
                      </span>
                    </div>
                    {s.subtitle && <div style={{ fontSize: 13, fontWeight: 700, color: "var(--itw-muted)", marginBottom: 4 }}>{s.subtitle}</div>}
                    <div style={{ fontSize: 14, color: "var(--itw-muted)", lineHeight: 1.5 }}>{s.desc}</div>
                    {SUPPORT_CAPTIONS[s.id] && <div style={{ fontSize: 14, color: "var(--itw-text)", lineHeight: 1.5, marginTop: 6, fontWeight: 600 }}>{SUPPORT_CAPTIONS[s.id]}</div>}
                  </div>
                </div>
                <input
                  type="radio"
                  name="adhd-support"
                  value={s.id}
                  checked={chosenSupport === s.id}
                  onChange={() => setChosenSupport(s.id)}
                  style={{ display: "none" }}
                />
              </label>
            ))}
          </div>
          <div className="itw-flow-nav">
            <button type="button" className="itw-cta itw-cta-line" onClick={() => setStep("reflect")}>Back</button>
            <button type="button" className="itw-cta itw-cta-dark" onClick={() => setStep("run_supported")}>
              Run with Support →
            </button>
          </div>
        </div>
      )}

      {step === "run_supported" && (
        <div className="itw-flow-page" key="run_supported">
          <div className="itw-flow-readtop">
            <h2 className="itw-flow-title">Run 3: Supported by {ADHD_SUPPORT_CHOICES.find((s) => s.id === chosenSupport)?.title}</h2>
            <p className="itw-flow-lead" style={{ margin: 0 }}>
              {chosenSupport === "checklist" && "A high-contrast sidebar checklist anchors working memory and step progress."}
              {chosenSupport === "filter" && "Focus Shield has muted external notification popups to protect unbroken flow."}
              {chosenSupport === "chunking" && "Task Chunking isolates only the immediate next action to prevent overwhelm."}
            </p>
          </div>
          <AdhdWorkspaceSim
            mode="supported"
            supportType={chosenSupport}
            onComplete={handleSupportedComplete}
            onAbort={() => setStep("support")}
          />
        </div>
      )}

      {step === "explain" && (
        <div className="itw-flow-page itw-flow-narrow" key="explain">
          <Illustration
            artKey="adhd-what-helps"
            width={1200}
            height={672}
            className="itw-art-what-helps"
            alt="Organized study desk with a visual step-by-step checklist, noise-dampening headphones, and clean focused workspace"
          />
          <h2 className="itw-flow-title itw-center">What this means in everyday life</h2>
          <p className="itw-flow-lead itw-center">
            {results.supported && results.interrupted
              ? `Supported time was ${results.supported.time.toFixed(1)}s (versus ${results.interrupted.time.toFixed(1)}s when unfiltered). Environmental accommodations create immediate, measurable reductions in cognitive friction.`
              : "Environmental scaffolding makes immediate, tangible differences in attention regulation."}
          </p>

          <div className="itw-flow-explain" style={{ margin: "24px 0" }}>
            <h3 style={{ fontSize: 18, fontWeight: 800, marginBottom: 8, color: "var(--itw-text)" }}>
              Understanding Attention Regulation
            </h3>
            <p style={{ fontSize: 15, lineHeight: 1.6, color: "var(--itw-text)", marginBottom: 16 }}>
              ADHD is not a lack of intelligence or discipline — it is a neurodevelopmental difference in the dopamine
              pathways of the brain’s frontal lobe, which regulates executive functions such as working memory,
              prioritization, and filtering irrelevant stimulation.
            </p>
            <p style={{ fontSize: 15, lineHeight: 1.6, color: "var(--itw-text)", marginBottom: 16 }}>
              Not every person with ADHD experiences constant distracting thoughts or physical restlessness. ADHD manifests across
              diverse executive-function profiles: some individuals experience inattentive presentations with low task initiation
              unless external novelty is present; others experience intense hyperfocus on stimulating topics while struggling with
              mundane transitions; still others experience verbal or physical impulsivity. Understanding these heterogeneous profiles
              avoids the misconception that ADHD is simply &ldquo;having a chaotic mind&rdquo;.
            </p>
            <p style={{ fontSize: 15, lineHeight: 1.6, color: "var(--itw-text)" }}>
              When an environment is rich in unexpected pings, movements, or clutter, an ADHD nervous system treats
              nearly all inputs with equal urgency. Accommodations that structure the visual field, provide clear
              checkpoints, and allow physical movement preserve cognitive energy for actual learning.
            </p>
          </div>

          <div style={{ margin: "28px 0" }}>
            <div className="itw-block-label" style={{ marginBottom: 12 }}>Indian Prevalence &amp; Clinical Context</div>
            <FactsGrid
              facts={[
                {
                  num: "~6.3%",
                  label: "pooled prevalence (63.2 per 1,000 children; 95% CI: 4.9%–7.7%) across 19 Indian studies, with wide variation across diagnostic tools and regions",
                  src: "Chauhan et al. (2022), Systematic Review & Meta-Analysis (19 Indian studies)",
                },
                {
                  num: "7.1%",
                  label: "pooled prevalence reported in an earlier meta-analysis of 14 Indian studies (20,143 children/adolescents; 95% CI: 5.1%–9.8%)",
                  src: "Joseph & Devu (2019), Systematic Review & Meta-Analysis (14 studies)",
                },
                {
                  num: "1.3% – 28.9%",
                  label: "range across individual regional Indian cohorts, reflecting differing screening cutoffs and clinical diagnostic criteria",
                  src: "Indian Psychiatric Society Review of Epidemiological Studies",
                },
              ]}
              note="ADHD is an executive function difference, not a measure of character or intelligence. Variations across Indian reviews reflect differing screening tools, diagnostic criteria, and age bands. Scaffolding like chunking and visual anchors helps students engage their true abilities."
              onComplete={() => {}}
            />
          </div>

          <div style={{ margin: "32px 0" }}>
            <h3 style={{ fontSize: 20, fontWeight: 800, marginBottom: 14, color: "var(--itw-text)" }}>
              Actionable Strategies That Help
            </h3>
            <StrategyTabs
              home={[
                "Break homework into small, numbered checklists (1 to 3 items) rather than broad open-ended directions.",
                "Use a visual analogue timer (like a Time Timer) so elapsed time is visible rather than abstract.",
                "Build in physical movement breaks between assignments — dopamine and motor activity are deeply linked.",
                "Keep homework desks visually uncluttered with only the immediate book or notebook in view.",
              ]}
              classroom={[
                "Provide seating near the front or away from high-traffic doors and windows as a supportive default.",
                "Chunk assignments into milestone checkpoints with immediate, gentle feedback.",
                "Permit unobtrusive fidget tools or flexible seating — physical movement often anchors auditory focus.",
                "Give explicit transition warnings 2 minutes before changing tasks or subjects.",
              ]}
            />
          </div>

          <div className="itw-flow-nav" style={{ marginTop: 32 }}>
            <button type="button" className="itw-cta itw-cta-line" onClick={() => setStep("instructions")}>
              Try ADHD flow again
            </button>
            <button type="button" className="itw-cta itw-cta-dark" onClick={() => setStep("next")}>
              Next Steps →
            </button>
          </div>
          <HelpFooter />
        </div>
      )}

      {step === "next" && (
        <div className="itw-flow-page itw-flow-narrow" key="next">
          <h2 className="itw-flow-title itw-center">Scaffolding transforms potential into achievement</h2>
          <p className="itw-flow-lead itw-center">
            When we provide external structure and reduce unnecessary friction, children with ADHD can harness their deep creativity and problem-solving abilities.
          </p>
          <div className="itw-flow-nav itw-flow-nav-center">
            <a className="itw-cta itw-cta-dark" href="/assessments">Take an Assessment →</a>
            <a className="itw-cta itw-cta-line" href="/consult">Book a Consultation →</a>
          </div>
          <h3 className="itw-flow-h3">Explore More Experiences</h3>
          <div className="itw-flow-more">
            {more.map((m) => (
              <button
                type="button"
                key={m.key}
                className="itw-flow-more-card"
                data-m={m.key}
                onClick={() => onNavigate(m.key)}
              >
                <b>{m.name}</b>
                <span>{m.tag}</span>
                <i aria-hidden="true">→</i>
              </button>
            ))}
          </div>
          <div className="itw-flow-nav itw-flow-nav-center">
            <button type="button" className="itw-cta itw-cta-line" onClick={() => setStep("explain")}>Back</button>
            <button type="button" className="itw-cta itw-cta-line" onClick={onBack}>All experiences</button>
          </div>
        </div>
      )}
    </section>
  );
}


/* ================= DYSLEXIA: 12-PASSAGE LIBRARY (6 MATCHED PAIRS) ================= */

const DYSLEXIA_PASSAGE_PAIRS = [
  {
    pairId: "monsoon_rainwater",
    pairTopic: "Monsoon Rainwater Harvesting",
    passageA: {
      passageId: "pair1_rainwater_harvest_a",
      title: "Maya's Terrace Rainwater Pots",
      wordCount: 107,
      sentenceCount: 5,
      text: "Maya watched the gray monsoon clouds gather above the bustling streets of Bengaluru before the sudden evening downpour arrived. Her grandfather carried three wide terracotta pots up to the open terrace to harvest the clean freshwater runoff from their sloping tin roof. Cool water gushed down the bamboo pipe, filling each clay jar to the brim in less than twenty minutes of steady rain. Maya scooped a polished brass tumbler of harvested water to refresh the fragrant tulsi and coriander flourishing in their balcony kitchen garden. She recorded the evening water level in her school nature journal before settling beside the window with a warm mug of spiced ginger tea.",
      questions: [
        {
          q: "What did Maya's grandfather carry to the terrace?",
          options: ["Metal storage tanks", "Three wide terracotta pots", "Plastic buckets and hoses"],
          correct: 1,
        },
        {
          q: "How long did it take for the jars to fill during the steady rain?",
          options: ["Nearly two hours", "Less than twenty minutes", "All through the night"],
          correct: 1,
        },
        {
          q: "What did Maya write in her school nature journal before tea?",
          options: ["The evening water level", "A poem about thunder", "Her homework answers"],
          correct: 0,
        },
      ],
    },
    passageB: {
      passageId: "pair1_rainwater_harvest_b",
      title: "Aarav's Well Recharge Pit",
      wordCount: 108,
      sentenceCount: 5,
      text: "Aarav checked the nylon mesh filter over the courtyard drainage pipe just as thunder echoed across the Chennai neighbourhood. His family had installed an underground recharge pit lined with coarse gravel and river sand to channel rain back into the dried well. Within minutes, clean sheets of storm runoff cascaded down the tiled verandah, swirling through the pebble layers into the dark sandy reservoir. Aarav held a flashlight close to the inspection hatch, watching the rising water level steadily replenish the deep family well. He noted the filter condition on the wall chart so his uncle could inspect the sediment trap before the next storm system swept inland.",
      questions: [
        {
          q: "What was the underground recharge pit lined with to filter the rain?",
          options: ["Charcoal briquettes and clay", "Concrete blocks and cloth", "Coarse gravel and river sand"],
          correct: 2,
        },
        {
          q: "Where did the storm runoff cascade from before entering the pebble layers?",
          options: ["The roadside ditch", "The tiled verandah", "The kitchen sink"],
          correct: 1,
        },
        {
          q: "Why did Aarav write a note on the wall chart?",
          options: ["To remind his uncle to inspect the sediment trap", "To ask for pocket money", "To cancel school next morning"],
          correct: 0,
        },
      ],
    },
  },
  {
    pairId: "terrace_garden",
    pairTopic: "Terrace Garden & Pollinators",
    passageA: {
      passageId: "pair2_terrace_garden_a",
      title: "Priya's Heirloom Seedlings",
      wordCount: 101,
      sentenceCount: 5,
      text: "Priya stepped onto the sunny terrace garden early Saturday morning carrying a wooden crate of red earthenware seedling pots. Her grandmother had carefully saved heirloom tomato seeds from last summer in a folded square of clean muslin cloth. Together they scooped dark compost made from dried neem leaves and vegetable peelings into each round pot, pressing the damp soil down gently. A pair of bright yellow butterflies fluttered around the blooming marigolds, brushing pollen across the delicate golden flower heads. Priya marked each ceramic pot with a small wooden popsicle stick so she would remember where the cherry tomatoes were planted.",
      questions: [
        {
          q: "What had Priya's grandmother saved inside a folded square of clean muslin cloth?",
          options: ["Dried chili peppers", "Heirloom tomato seeds", "Fresh flower petals"],
          correct: 1,
        },
        {
          q: "What ingredients were used to make the dark compost for the pots?",
          options: ["Dried neem leaves and vegetable peelings", "River mud and wood chips", "Chemical fertilizer granules"],
          correct: 0,
        },
        {
          q: "How did Priya label the ceramic pots so she would remember where the tomatoes were?",
          options: ["With painted river pebbles", "With colorful chalk markers", "With small wooden popsicle sticks"],
          correct: 2,
        },
      ],
    },
    passageB: {
      passageId: "pair2_terrace_garden_b",
      title: "Rohan's Rooftop Greenhouse",
      wordCount: 99,
      sentenceCount: 5,
      text: "Rohan climbed the spiral staircase leading to their rooftop greenhouse with a green watering can balanced carefully in his hands. Three honeybees hummed busily inside the bell-shaped white blossoms of the bell pepper vines strung along the south wall. He gently checked the drip irrigation tubing connected to their recycled blue drum to ensure each seedling received equal moisture. A small green caterpillar was quietly nibbling on a mint leaf, so Rohan lifted it onto a nearby jasmine branch instead. Satisfied that every plant was healthy, he recorded the morning temperature on the chalkboard hanging beside the terrace door.",
      questions: [
        {
          q: "Where were the bell pepper vines strung inside the rooftop greenhouse?",
          options: ["Over the metal roof rafters", "Along the south wall", "Inside plastic hanging baskets"],
          correct: 1,
        },
        {
          q: "What did Rohan do when he found a small green caterpillar on a mint leaf?",
          options: ["He moved it onto a nearby jasmine branch", "He gently washed it down the drain", "He left it to eat the whole leaf"],
          correct: 0,
        },
        {
          q: "What did Rohan record on the chalkboard hanging beside the terrace door?",
          options: ["The number of ripe tomatoes", "His daily watering schedule", "The morning temperature"],
          correct: 2,
        },
      ],
    },
  },
  {
    pairId: "lake_birds",
    pairTopic: "Wetlands & Bird Sanctuary",
    passageA: {
      passageId: "pair3_lake_birds_a",
      title: "Vedant at Vedanthangal Sanctuary",
      wordCount: 99,
      sentenceCount: 5,
      text: "Vedant adjusted the focus wheel on his father's binoculars while standing quietly on the wooden watchtower overlooking Vedanthangal bird sanctuary. Hundreds of painted storks nested among the submerged acacia branches, their pink and white feathers gleaming against the calm silver lake. A mother stork returned to her twig nest with a tiny silver fish caught from the shallow marsh waters below. Vedant sketched the curved black bill and long yellow legs of a spoonbill foraging through the floating water hyacinths. As evening mist settled across the wetlands, the park guide signaled that the viewing platform would close for the night.",
      questions: [
        {
          q: "What kind of trees were the painted storks nesting in across the lake?",
          options: ["Tall eucalyptus trees", "Submerged acacia branches", "Old banyan branches"],
          correct: 1,
        },
        {
          q: "What did the mother stork carry back to her twig nest?",
          options: ["A tiny silver fish", "A bundle of soft green moss", "A freshwater snail"],
          correct: 0,
        },
        {
          q: "What bird did Vedant sketch as it foraged through the water hyacinths?",
          options: ["A kingfisher", "A pelican", "A spoonbill"],
          correct: 2,
        },
      ],
    },
    passageB: {
      passageId: "pair3_lake_birds_b",
      title: "Ananya at Pulicat Lagoon",
      wordCount: 102,
      sentenceCount: 5,
      text: "Ananya stood beside the wooden railing at the Pulicat lagoon watching a flock of greater flamingos wading in shallow salt water. Their long curved necks swept back and forth through the muddy bottom, filtering microscopic pink algae through their bristled black bills. A sudden flock of black-winged stilts took flight nearby, their slender pink legs trailing gracefully through the cool morning breeze. Ananya counted forty-two flamingos resting on the sandbar before noting their feeding patterns in her wildlife observation field binder. When the fishing boats started their quiet morning run across the inlet, she packed her spotting scope into its canvas carrying bag.",
      questions: [
        {
          q: "What were the flamingos filtering from the muddy bottom of the lagoon?",
          options: ["Small water beetles", "Microscopic pink algae", "River reeds and seeds"],
          correct: 1,
        },
        {
          q: "How many flamingos did Ananya count resting on the sandbar?",
          options: ["Twenty-five", "Forty-two", "Sixty-four"],
          correct: 1,
        },
        {
          q: "What prompted Ananya to pack her spotting scope into its canvas bag?",
          options: ["Fishing boats starting their morning run", "A sudden heavy rainstorm", "The noon heat becoming too strong"],
          correct: 0,
        },
      ],
    },
  },
  {
    pairId: "science_fair",
    pairTopic: "School Science Exhibition",
    passageA: {
      passageId: "pair4_science_fair_a",
      title: "Diya's Solar Cooker Model",
      wordCount: 97,
      sentenceCount: 5,
      text: "Diya secured the cardboard solar cooker model onto the demonstration table in the crowded middle school auditorium. She had lined an old shoebox with shiny aluminum foil and fitted a black metal pan inside to absorb heat efficiently. When the judges stopped at her table, Diya placed a thermometer under the transparent plastic lid to demonstrate the greenhouse effect. Within fifteen minutes under the bright overhead halogen light, the interior air temperature rose by eight degrees Celsius. The head judge praised her clear presentation and asked how local farmers could scale the design for drying organic spices.",
      questions: [
        {
          q: "What did Diya use to line the inside of the shoebox solar cooker?",
          options: ["Dark brown wax paper", "Silver spray paint", "Shiny aluminum foil"],
          correct: 2,
        },
        {
          q: "How much did the temperature inside the cooker rise under the halogen lamp?",
          options: ["By eight degrees Celsius", "By twenty degrees Celsius", "By two degrees Celsius"],
          correct: 0,
        },
        {
          q: "What practical question did the head judge ask Diya about her design?",
          options: ["How much the materials cost to buy", "How farmers could scale it for drying spices", "Whether it could bake bread outdoors"],
          correct: 1,
        },
      ],
    },
    passageB: {
      passageId: "pair4_science_fair_b",
      title: "Kabir's Hydraulic Crane",
      wordCount: 103,
      sentenceCount: 5,
      text: "Kabir adjusted the brass balance weights on his tabletop hydraulic crane during the annual district science exhibition. He had linked two large plastic medical syringes with clear silicone tubing filled with dyed blue water to illustrate fluid pressure. When he pushed the primary syringe plunger inward, the hydraulic arm lifted a small brass block smoothly off the pine baseboard. Several younger students gathered around his display booth to try moving the lever and measuring the distance lifted on a millimeter ruler. Kabir explained how real excavators use the same hydraulic physics to move tons of earth during railway construction projects across India.",
      questions: [
        {
          q: "What was the clear silicone tubing on Kabir's crane model filled with?",
          options: ["Compressed air", "Dyed blue water", "Light mineral oil"],
          correct: 1,
        },
        {
          q: "What happened when Kabir pushed the primary syringe plunger inward?",
          options: ["The arm lifted a small brass block smoothly", "Water leaked out of the tube", "The pine baseboard tilted"],
          correct: 0,
        },
        {
          q: "What real-world machine did Kabir compare his hydraulic crane demonstration to?",
          options: ["Large wind turbine blades", "Automated car assembly robots", "Heavy excavators used in railway construction"],
          correct: 2,
        },
      ],
    },
  },
  {
    pairId: "pottery_craft",
    pairTopic: "Artisan Workshops & Craft",
    passageA: {
      passageId: "pair5_pottery_craft_a",
      title: "Meera at Kumbharwada",
      wordCount: 101,
      sentenceCount: 5,
      text: "Meera sat on a low wooden stool beside the electric pottery wheel in her uncle's busy Kumbharwada workshop. She centered a smooth mound of moist river clay between her cupped palms as the spinning wheel hummed rhythmically. Pressing her thumbs firmly into the exact center, she slowly drew the rising clay walls upward into a slender terracotta vase. Her uncle handed her a wet sponge to smooth out the rim before slicing the base free with a thin copper wire. They carried the finished vase out to the shaded courtyard where dozens of drying pots rested under warm afternoon sunlight.",
      questions: [
        {
          q: "What was the pottery wheel made of or how was it powered?",
          options: ["A wooden foot-pedal wheel", "An electric pottery wheel", "A hand-turned stone disk"],
          correct: 1,
        },
        {
          q: "What tool did Meera's uncle hand her to slice the base of the vase free from the wheel?",
          options: ["A thin copper wire", "A sharp wooden spatula", "A metal kitchen knife"],
          correct: 0,
        },
        {
          q: "Where were the finished pots placed to dry?",
          options: ["Inside a brick kiln", "On the rooftop water tank", "In the shaded courtyard"],
          correct: 2,
        },
      ],
    },
    passageB: {
      passageId: "pair5_pottery_craft_b",
      title: "Dev at the Textile Studio",
      wordCount: 96,
      sentenceCount: 5,
      text: "Dev pressed carved wooden printing blocks into a dish of natural indigo dye inside the Jaipur textile studio. He aligned the brass registration pins carefully against the selvedge of a long roll of handwoven cream khadi cotton. With two firm taps of his wooden mallet, the intricate floral motif transferred cleanly onto the stretched damp fabric. His master printer examined the sharpness of the blue lines and praised the consistent pressure across every stamped petal. Together they draped the five-meter stamped runner over bamboo poles suspended from the ceiling to dry in the warm breeze.",
      questions: [
        {
          q: "What type of dye was Dev using for his woodblock printing?",
          options: ["Synthetic acrylic paint", "Natural indigo dye", "Turmeric yellow extract"],
          correct: 1,
        },
        {
          q: "What tool did Dev tap against the wooden block to transfer the pattern?",
          options: ["A rubber hammer", "A wooden mallet", "His bare hand"],
          correct: 1,
        },
        {
          q: "How was the finished fabric hung to dry?",
          options: ["Over bamboo poles suspended from the ceiling", "Stretched flat on outdoor grass", "Inside an electric drying machine"],
          correct: 0,
        },
      ],
    },
  },
  {
    pairId: "train_journey",
    pairTopic: "Scenic Indian Railways",
    passageA: {
      passageId: "pair6_train_journey_a",
      title: "Arjun on the Nilgiri Mountain Railway",
      wordCount: 108,
      sentenceCount: 5,
      text: "Arjun pulled down the tinted glass window of the Nilgiri Mountain Railway coach as the vintage diesel engine chugged up the steep grade. Fragrant pine mist drifted through the carriage, carrying the fresh scent of wild mountain eucalyptus and damp tea plantations. The train crawled across a high stone viaduct spanning a roaring waterfall that cascaded hundreds of feet into the gorge below. A troop of bonnet macaques sat on the mossy rock ledge, watching the passengers with curious amber eyes as the whistle blew. Arjun took a sip of hot cardamom tea from his steel flask just as the train entered a curved stone tunnel.",
      questions: [
        {
          q: "What scent drifted into the carriage as the mountain train climbed the grade?",
          options: ["Roasted peanuts and dry dust", "Wild mountain eucalyptus and damp tea plantations", "Ocean breeze and salt spray"],
          correct: 1,
        },
        {
          q: "What structure did the train cross over a roaring waterfall?",
          options: ["A high stone viaduct", "A swinging rope bridge", "A modern steel truss bridge"],
          correct: 0,
        },
        {
          q: "What kind of tea was Arjun drinking from his steel flask?",
          options: ["Sweet lemon iced tea", "Plain green herbal tea", "Hot cardamom tea"],
          correct: 2,
        },
      ],
    },
    passageB: {
      passageId: "pair6_train_journey_b",
      title: "Kavya along the Konkan Coast",
      wordCount: 102,
      sentenceCount: 5,
      text: "Kavya watched the lush coconut palms sway in the wind as the Konkan express swept past the quiet backwaters of coastal Kerala. Traditional wooden houseboats drifted along the emerald canals, their woven bamboo roofs framed against the bright blue tropical sky. At the village railway station, vendors carried wicker baskets filled with warm spiced banana fritters wrapped in fresh green leaves. Her mother bought a steaming packet to share while Kavya unfolded the regional tourist map to trace their route toward Kochi. The afternoon light cast long golden reflections across the water as the train accelerated smoothly along the coastal track.",
      questions: [
        {
          q: "What kind of boats were drifting along the emerald canals outside the train window?",
          options: ["Traditional wooden houseboats with woven bamboo roofs", "Speedboats with modern outboard motors", "White canvas sailboats"],
          correct: 0,
        },
        {
          q: "What snack did the vendors sell in wicker baskets at the station?",
          options: ["Roasted corn on the cob", "Warm spiced banana fritters wrapped in leaves", "Steamed rice cakes with chutney"],
          correct: 1,
        },
        {
          q: "What city were Kavya and her mother traveling toward on the regional map?",
          options: ["Madurai", "Goa", "Kochi"],
          correct: 2,
        },
      ],
    },
  },
];

const ITW_DYS_ORDER_KEY = "itw_dys_order";
const ITW_DYS_LAST_KEY = "itw_dys_last_pair";

function readJson(store, key) {
  try { return JSON.parse(store.getItem(key)); } catch { return null; }
}

function buildDyslexiaOrder(avoidFirst) {
  const n = DYSLEXIA_PASSAGE_PAIRS.length;
  const order = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  // never start a new cycle with the pair that just finished
  if (n > 1 && order[0] === avoidFirst) order.push(order.shift());
  return order;
}

/* Shuffled cycle: every pair is used once before any repeats; a reshuffle never
   starts with the most recently completed pair; the last completed pair is also
   remembered across browser sessions so a new session does not open on it. */
function getActiveDyslexiaPairIndex() {
  if (typeof window === "undefined") return 0;
  const n = DYSLEXIA_PASSAGE_PAIRS.length;
  try {
    let st = readJson(sessionStorage, ITW_DYS_ORDER_KEY);
    if (!st || !Array.isArray(st.order) || st.order.length !== n || st.pos >= n) {
      let last = null;
      try { last = parseInt(localStorage.getItem(ITW_DYS_LAST_KEY), 10); } catch {}
      st = { order: buildDyslexiaOrder(Number.isNaN(last) ? null : last), pos: 0 };
      sessionStorage.setItem(ITW_DYS_ORDER_KEY, JSON.stringify(st));
    }
    return st.order[st.pos];
  } catch {
    // storage unavailable: pick randomly rather than silently reusing pair 0
    return Math.floor(Math.random() * n);
  }
}

function advanceActiveDyslexiaPairIndex() {
  if (typeof window === "undefined") return;
  try {
    const st = readJson(sessionStorage, ITW_DYS_ORDER_KEY);
    if (!st) return;
    try { localStorage.setItem(ITW_DYS_LAST_KEY, String(st.order[st.pos])); } catch {}
    st.pos += 1;
    if (st.pos >= st.order.length) {
      st.order = buildDyslexiaOrder(st.order[st.order.length - 1]);
      st.pos = 0;
    }
    sessionStorage.setItem(ITW_DYS_ORDER_KEY, JSON.stringify(st));
  } catch {}
}

/* ================= Shared flow pieces (breadcrumb, stepper, radio questions) ================= */

function FlowCrumbs({ name, onBack }) {
  return (
    <nav className="itw-crumbs" aria-label="Breadcrumb">
      <button type="button" className="itw-crumb-link" onClick={onBack}>Experience What They Feel</button>
      <span aria-hidden="true">›</span>
      <span aria-current="page">{name}</span>
    </nav>
  );
}

function FlowStepper({ steps, current }) {
  const currentStep = steps[current] || steps[0];
  return (
    <div className="itw-stepper-wrap">
      <ol className="itw-stepper" aria-label="Progress">
        {steps.map((s, i) => (
          <li
            key={s.key}
            className={`itw-step${i === current ? " itw-step-on" : ""}${i < current ? " itw-step-done" : ""}`}
            aria-current={i === current ? "step" : undefined}
          >
            <span className="itw-step-dot">{i + 1}</span>
          </li>
        ))}
      </ol>
      {currentStep && (
        <div className="itw-stepper-current-pill">
          <span className="itw-stepper-pill-count">Step {current + 1} of {steps.length}</span>
          <span className="itw-stepper-pill-sep">•</span>
          <span className="itw-stepper-pill-label">{currentStep.label}</span>
        </div>
      )}
    </div>
  );
}

function FlowQuestions({ questions, answers, onPick }) {
  return (
    <ol className="itw-flow-qs">
      {questions.map((item, qi) => (
        <li key={qi} className="itw-flow-q">
          <p>{item.q}</p>
          <div className="itw-flow-opts" role="radiogroup" aria-label={item.q}>
            {item.options.map((opt, oi) => (
              <label key={oi} className={`itw-flow-opt${answers[qi] === oi ? " itw-active" : ""}`}>
                <input type="radio" name={`flow-q-${qi}`} checked={answers[qi] === oi} onChange={() => onPick(qi, oi)} />
                <span>{opt}</span>
              </label>
            ))}
          </div>
        </li>
      ))}
    </ol>
  );
}

/* ================= DYSLEXIA: 8-step flow ================= */

const DYS_STEPS = [
  { key: "instructions", label: "Instructions" },
  { key: "read", label: "Run 1 (Standard)" },
  { key: "questions", label: "Check 1" },
  { key: "result", label: "Reflect & Compare" },
  { key: "support", label: "Choose Supports" },
  { key: "run_supported", label: "Run 2 (Supported)" },
  { key: "questions_supported", label: "Check 2" },
  { key: "explain", label: "Takeaways & Data" },
];
const DYS_STEP_INDEX = {
  instructions: 0,
  read: 1,
  questions: 2,
  result: 3,
  support: 4,
  run_supported: 5,
  questions_supported: 6,
  explain: 7,
  next: 7,
};

const DYS_NOTICE = [
  { icon: "🐢", text: "Slower reading speed" },
  { icon: "✏️", text: "Difficulty with spelling" },
  { icon: "📏", text: "Losing track of lines" },
  { icon: "⏳", text: "Needing more time and support" },
];

const DYS_SUPPORT_CHOICES = [
  {
    id: "spacing",
    title: "Dyslexia-Friendly Letter & Line Spacing",
    subtitle: "Expanded kerning & 2.15x line height",
    desc: "Expands whitespace between lines and characters, reducing visual crowding and preventing line-skipping.",
    tag: "Visual Scaffolding",
    art: "support-dyslexia-spacing",
  },
  {
    id: "ruler",
    title: "Reading Ruler / Focus Line Guide",
    subtitle: "Tinted guide overlay underneath active line",
    desc: "Anchors visual tracking with a soft contrast highlight, preventing jumping between paragraphs.",
    tag: "Tracking Support",
    art: "support-dyslexia-ruler",
  },
  {
    id: "audio",
    title: "Multi-Modal Audio Read-Aloud",
    subtitle: "Auditory narration accompaniment",
    desc: "Uses speech synthesis to read the passage aloud, liberating cognitive bandwidth for meaning and comprehension.",
    tag: "Multi-Modal Access",
    art: "support-dyslexia-audio",
  },
];

/* ================= DYSLEXIA HIGH-FIDELITY EXPERIENCE (Benchmark Quality) ================= */

function shuffleLetters(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function scrambleDyslexicWord(word) {
  if (word.length <= 3) return word;
  const first = word[0];
  const last = word[word.length - 1];
  const middle = word.slice(1, -1).split("");
  shuffleLetters(middle);
  return first + middle.join("") + last;
}

function scrambleDyslexicText(text) {
  return text.replace(/\b([a-zA-Z]{4,})\b/g, (m) => scrambleDyslexicWord(m));
}

const CONFUSION_MAP = {
  b: "d", d: "b",
  p: "q", q: "p",
  m: "w", w: "m",
  n: "u", u: "n",
  B: "D", D: "B",
  P: "Q", Q: "P",
};

function confuseDyslexicText(text, probability = 0.35) {
  return text
    .split("")
    .map((ch) => (CONFUSION_MAP[ch] && Math.random() < probability ? CONFUSION_MAP[ch] : ch))
    .join("");
}

const DYS_SANDBOX_PRESETS = [
  "The quick brown fox jumps over the lazy dog.",
  "Rohan sat under the classroom banyan tree reading his history chapter.",
  "Please complete questions 4 to 8 in your notebook before tomorrow's lesson.",
  "The ancient fortress stood proudly above the river bend under the monsoon clouds.",
];

const DYS_BASE_SCRAMBLE_PASSAGE =
  "Reading is not an innate biological skill like vision or speech. The human brain was never built to read; instead, it repurposes ancient circuits originally evolved for object recognition and auditory processing. In a dyslexic reader, this neural bridge takes significantly more time and energy to decode each visual syllable.";

const DYS_BASE_CONFUSION_PASSAGE =
  "When young Kabir began primary school, his teacher noticed he frequently wrote 'boy' as 'doy' and 'pond' as 'qond'. In three-dimensional physical reality, a tea cup remains a cup regardless of whether its handle points left or right. The human visual cortex evolved with this object-invariance property, but our written alphabet demands that directional orientation alters phonetic meaning completely.";

const DYS_BASE_CROWDING_PASSAGE =
  "Visual crowding occurs when neighboring letters are placed too closely together, causing their features to visually bleed into one another. When letter spacing, word spacing, and line height are expanded, visual clutter diminishes dramatically, allowing the dyslexic eye to isolate each word cleanly.";

const DYS_BASE_BLUR_PASSAGE =
  "During fluent reading, the eye makes rapid micro-jumps called saccades, fixing on words for a fraction of a second. For dyslexic learners, unstable binocular fixation and transient macular fatigue can cause words to temporarily blur or lose sharpness as the eye tires.";

const DYS_BASE_FLOAT_PASSAGE =
  "Meares-Irlen syndrome is a perceptual processing condition where high-contrast black text on white paper causes visual distortions, apparent movement, and optical fatigue. Words appear to vibrate, drift across lines, or melt into rivers of whitespace between sentences.";

const DYS_CHALLENGE_PASSAGE =
  "The young student opened her favourite book and began to read. Each page brought new adventures and wonderful characters to life. She could spend hours lost in stories about brave explorers and magical kingdoms. Reading was her passport to worlds beyond imagination, where anything was possible and every chapter held a new surprise waiting to be discovered.";

const DYS_ACCOMMODATION_PASSAGE =
  "With systematic phonics instruction, multisensory learning tools, and assistive accommodations like high-contrast color overlays and speech synthesis, dyslexic learners thrive. Their unique cognitive architecture brings extraordinary gifts in spatial thinking, holistic problem-solving, and empathetic storytelling.";

function DyslexiaModule({ onBack, onNavigate }) {
  // Main Top-level Tabs
  const [activeTab, setActiveTab] = useState("labs"); // labs | challenge | sandbox | accommodations
  const [labSubTab, setLabSubTab] = useState("scramble"); // scramble | confusion | crowding | blur | floating

  // --- Lab 1: Scramble State ---
  const [scrambleActive, setScrambleActive] = useState(true);
  const [scrambleSpeed, setScrambleSpeed] = useState(160); // ms
  const [scrambledText, setScrambledText] = useState(DYS_BASE_SCRAMBLE_PASSAGE);

  useEffect(() => {
    if (activeTab !== "labs" || labSubTab !== "scramble" || !scrambleActive) {
      return undefined;
    }
    const interval = setInterval(() => {
      setScrambledText(scrambleDyslexicText(DYS_BASE_SCRAMBLE_PASSAGE));
    }, scrambleSpeed);
    return () => clearInterval(interval);
  }, [activeTab, labSubTab, scrambleActive, scrambleSpeed]);

  const displayScrambledText = (activeTab !== "labs" || labSubTab !== "scramble" || !scrambleActive) ? DYS_BASE_SCRAMBLE_PASSAGE : scrambledText;

  // --- Lab 2: Mirror Confusion State ---
  const [confusionActive, setConfusionActive] = useState(true);
  const [confusedText, setConfusedText] = useState(DYS_BASE_CONFUSION_PASSAGE);
  const [flippedPairs, setFlippedPairs] = useState({ b: false, p: false, m: false, n: false });

  const togglePairFlip = (key) => {
    setFlippedPairs((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  useEffect(() => {
    if (activeTab !== "labs" || labSubTab !== "confusion" || !confusionActive) {
      return undefined;
    }
    const interval = setInterval(() => {
      setConfusedText(confuseDyslexicText(DYS_BASE_CONFUSION_PASSAGE, 0.35));
    }, 850);
    return () => clearInterval(interval);
  }, [activeTab, labSubTab, confusionActive]);

  const displayConfusedText = (activeTab !== "labs" || labSubTab !== "confusion" || !confusionActive) ? DYS_BASE_CONFUSION_PASSAGE : confusedText;

  // --- Lab 3: Visual Crowding State ---
  const [crowdLetterSpacing, setCrowdLetterSpacing] = useState(-1.5);
  const [crowdWordSpacing, setCrowdWordSpacing] = useState(-4);
  const [crowdLineHeight, setCrowdLineHeight] = useState(1.05);

  const resetCrowding = () => {
    setCrowdLetterSpacing(-1.5);
    setCrowdWordSpacing(-4);
    setCrowdLineHeight(1.05);
  };

  const applyOptimalSpacing = () => {
    setCrowdLetterSpacing(1.5);
    setCrowdWordSpacing(4);
    setCrowdLineHeight(1.95);
  };

  // --- Lab 4: Transient Blur State ---
  const [blurActive, setBlurActive] = useState(true);
  const [blurMode, setBlurMode] = useState("random"); // random | wave | center
  const [blurredWordIndexes, setBlurredWordIndexes] = useState(new Set());
  const blurWords = useMemo(() => DYS_BASE_BLUR_PASSAGE.split(/(\s+)/), []);

  useEffect(() => {
    if (activeTab !== "labs" || labSubTab !== "blur" || !blurActive) {
      return undefined;
    }

    let pointer = 0;
    const interval = setInterval(() => {
      const nonWhitespace = [];
      blurWords.forEach((w, i) => {
        if (w.trim()) nonWhitespace.push(i);
      });

      if (blurMode === "random") {
        const next = new Set();
        const count = Math.max(2, Math.floor(nonWhitespace.length * 0.28));
        for (let i = 0; i < count; i++) {
          const randIdx = nonWhitespace[Math.floor(Math.random() * nonWhitespace.length)];
          next.add(randIdx);
        }
        setBlurredWordIndexes(next);
      } else if (blurMode === "wave") {
        const next = new Set();
        const center = nonWhitespace[pointer % nonWhitespace.length];
        nonWhitespace.forEach((idx) => {
          if (Math.abs(idx - center) > 2) next.add(idx);
        });
        pointer = (pointer + 1) % nonWhitespace.length;
        setBlurredWordIndexes(next);
      } else if (blurMode === "center") {
        const next = new Set();
        const centerIdx = nonWhitespace[Math.floor(nonWhitespace.length / 2)];
        nonWhitespace.forEach((idx) => {
          if (Math.abs(idx - centerIdx) < 6) next.add(idx);
        });
        setBlurredWordIndexes(next);
      }
    }, 280);

    return () => clearInterval(interval);
  }, [activeTab, labSubTab, blurActive, blurMode, blurWords]);

  // --- Lab 5: Floating River State ---
  const [floatActive, setFloatActive] = useState(true);
  const [floatMode, setFloatMode] = useState("vibrate"); // vibrate | drift | wave | chaos

  // --- Tab 2: Timed Reading Challenge State ---
  // Sequential flow: Dyslexia simulation first (one timer), then the standard text (its own timer),
  // then both reading times are compared. Each passage is timed separately so the measurement is accurate.
  // stage: "idle" -> "dyslexia" -> "between" -> "standard" -> "done"
  const [challengeStage, setChallengeStage] = useState("idle");
  const [normalTime, setNormalTime] = useState(0);
  const [dyslexiaTime, setDyslexiaTime] = useState(0);
  const [challengeDyslexiaText, setChallengeDyslexiaText] = useState(DYS_CHALLENGE_PASSAGE);
  const challengeStartRef = useRef(0);

  const startChallenge = () => {
    setNormalTime(0);
    setDyslexiaTime(0);
    challengeStartRef.current = performance.now();
    setChallengeStage("dyslexia");
  };

  const finishDyslexia = () => {
    if (challengeStage !== "dyslexia") return;
    const elapsedSec = (performance.now() - challengeStartRef.current) / 1000;
    setDyslexiaTime(parseFloat(elapsedSec.toFixed(1)));
    setChallengeStage("between");
  };

  const startStandardReading = () => {
    if (challengeStage !== "between") return;
    challengeStartRef.current = performance.now();
    setNormalTime(0);
    setChallengeStage("standard");
  };

  const finishNormal = () => {
    if (challengeStage !== "standard") return;
    const elapsedSec = (performance.now() - challengeStartRef.current) / 1000;
    setNormalTime(parseFloat(elapsedSec.toFixed(1)));
    setChallengeStage("done");
  };

  // Single live timer: only the passage currently being read is timed.
  useEffect(() => {
    if (challengeStage !== "dyslexia" && challengeStage !== "standard") return undefined;
    const timer = setInterval(() => {
      const elapsed = parseFloat(((performance.now() - challengeStartRef.current) / 1000).toFixed(1));
      if (challengeStage === "dyslexia") setDyslexiaTime(elapsed);
      else setNormalTime(elapsed);
    }, 100);
    return () => clearInterval(timer);
  }, [challengeStage]);

  // Dyslexia text live scrambler (only while the simulation passage is being read)
  useEffect(() => {
    if (challengeStage !== "dyslexia") {
      return undefined;
    }
    const interval = setInterval(() => {
      const confused = confuseDyslexicText(DYS_CHALLENGE_PASSAGE, 0.3);
      setChallengeDyslexiaText(scrambleDyslexicText(confused));
    }, 160);
    return () => clearInterval(interval);
  }, [challengeStage]);

  const displayChallengeDyslexiaText = challengeStage === "dyslexia" ? challengeDyslexiaText : DYS_CHALLENGE_PASSAGE;

  // --- Tab 3: Sandbox State ---
  const [sandboxInput, setSandboxInput] = useState(DYS_SANDBOX_PRESETS[0]);
  const [activeFilters, setActiveFilters] = useState(new Set(["scramble"]));
  const [sandboxRenderedText, setSandboxRenderedText] = useState(DYS_SANDBOX_PRESETS[0]);

  const toggleFilter = (filterKey) => {
    setActiveFilters((prev) => {
      const next = new Set(prev);
      if (next.has(filterKey)) next.delete(filterKey);
      else next.add(filterKey);
      return next;
    });
  };

  useEffect(() => {
    if (activeTab !== "sandbox" || !sandboxInput.trim() || (!activeFilters.has("scramble") && !activeFilters.has("confusion"))) {
      return undefined;
    }

    const interval = setInterval(() => {
      let t = sandboxInput;
      if (activeFilters.has("confusion")) {
        t = confuseDyslexicText(t, 0.35);
      }
      if (activeFilters.has("scramble")) {
        t = scrambleDyslexicText(t);
      }
      setSandboxRenderedText(t);
    }, 180);

    return () => clearInterval(interval);
  }, [activeTab, sandboxInput, activeFilters]);

  const displaySandboxText =
    activeTab !== "sandbox" || !sandboxInput.trim() || (!activeFilters.has("scramble") && !activeFilters.has("confusion"))
      ? sandboxInput
      : sandboxRenderedText;

  // --- Tab 4: Accommodations Studio State ---
  const [useOpenDyslexic, setUseOpenDyslexic] = useState(false);
  const [activeTint, setActiveTint] = useState("none"); // none | cream | peach | mint | sky | rose
  const [readingRulerActive, setReadingRulerActive] = useState(true);
  const [rulerY, setRulerY] = useState(60);
  const [spacingBoosted, setSpacingBoosted] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isPaused, setIsPaused] = useState(false);

  const rulerRef = useRef(null);

  const updateRulerPosition = (clientY) => {
    if (!readingRulerActive || !rulerRef.current) return;
    const rect = rulerRef.current.getBoundingClientRect();
    const relativeY = Math.max(0, Math.min(clientY - rect.top - 18, rect.height - 36));
    setRulerY(relativeY);
  };

  const handleRulerMouseMove = (e) => {
    updateRulerPosition(e.clientY);
  };

  const handleRulerTouchMove = (e) => {
    if (e.touches && e.touches[0]) {
      updateRulerPosition(e.touches[0].clientY);
    }
  };

  const playTTS = () => {
    if (typeof window === "undefined" || !window.speechSynthesis) return;
    if (isPaused) {
      window.speechSynthesis.resume();
      setIsPaused(false);
      setIsSpeaking(true);
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(DYS_ACCOMMODATION_PASSAGE);
    utterance.rate = 0.92;
    utterance.pitch = 1.0;
    utterance.onend = () => {
      setIsSpeaking(false);
      setIsPaused(false);
    };
    utterance.onerror = () => {
      setIsSpeaking(false);
      setIsPaused(false);
    };
    window.speechSynthesis.speak(utterance);
    setIsSpeaking(true);
    setIsPaused(false);
  };

  const pauseTTS = () => {
    if (typeof window === "undefined" || !window.speechSynthesis) return;
    window.speechSynthesis.pause();
    setIsPaused(true);
    setIsSpeaking(false);
  };

  const stopTTS = () => {
    if (typeof window === "undefined" || !window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    setIsSpeaking(false);
    setIsPaused(false);
  };

  // Cleanup TTS on tab switch or unmount
  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    };
  }, [activeTab]);

  return (
    <section className="itw-view itw-module itw-flow" data-accent="dyslexia">
      {/* Header navigation & title */}
      <FlowCrumbs name="Dyslexia Simulation Suite" onBack={onBack} />

      <div className="itw-dys-hero-header">
        <span className="itw-kicker">NEURODIVERSITY SIMULATION & PEDAGOGY • DYSLEXIA</span>
        <h2 className="itw-dys-hero-title">
          See Through Dyslexia: The Mechanics of Reading
        </h2>
        <p className="itw-dys-hero-lead">
          Experience the real-time cognitive overhead of letter scramble, rotational mirror confusion, visual crowding, and transient foveal blur — then explore evidence-based accommodations and neurodiversity superpowers.
        </p>
      </div>

      {/* Main 4-Tab Navigation */}
      <div className="itw-dys-container">
        <div className="itw-dys-tabs" role="tablist" aria-label="Dyslexia Modules">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "labs"}
            className={`itw-dys-tab-btn${activeTab === "labs" ? " itw-active" : ""}`}
            onClick={() => setActiveTab("labs")}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M10 2v7.31L4.2 18.5A2 2 0 0 0 5.8 22h12.4a2 2 0 0 0 1.6-3.5L14 9.31V2" />
              <path d="M8.5 2h7" />
              <path d="M7 16h10" />
            </svg>
            <span>Simulation Labs</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "challenge"}
            className={`itw-dys-tab-btn${activeTab === "challenge" ? " itw-active" : ""}`}
            onClick={() => setActiveTab("challenge")}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <circle cx="12" cy="12" r="10" />
              <polyline points="12 6 12 12 16 14" />
            </svg>
            <span>Timed Reading Challenge</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "sandbox"}
            className={`itw-dys-tab-btn${activeTab === "sandbox" ? " itw-active" : ""}`}
            onClick={() => setActiveTab("sandbox")}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
            </svg>
            <span>Try It Yourself (Sandbox)</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "accommodations"}
            className={`itw-dys-tab-btn${activeTab === "accommodations" ? " itw-active" : ""}`}
            onClick={() => setActiveTab("accommodations")}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
            </svg>
            <span>Accommodations & Superpowers</span>
          </button>
        </div>

        {/* TAB 1: SIMULATION LABS */}
        {activeTab === "labs" && (
          <div className="itw-dys-card">
            {/* Sub-lab selector */}
            <div className="itw-dys-subtabs" role="tablist" aria-label="Simulation sub-labs">
              {[
                { id: "scramble", label: "1. Letter Scramble" },
                { id: "confusion", label: "2. Mirror Confusion (b/d, p/q)" },
                { id: "crowding", label: "3. Visual Crowding" },
                { id: "blur", label: "4. Transient Blur & Saccades" },
                { id: "floating", label: "5. Floating River (Irlen)" },
              ].map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  role="tab"
                  aria-selected={labSubTab === sub.id}
                  className={`itw-dys-subtab-btn${labSubTab === sub.id ? " itw-active" : ""}`}
                  onClick={() => setLabSubTab(sub.id)}
                >
                  {sub.label}
                </button>
              ))}
            </div>

            {/* Sub-Lab 1: Letter Scramble */}
            {labSubTab === "scramble" && (
              <div>
                <Illustration
                  artKey="dyslexia-lab-scramble"
                  width={800}
                  height={450}
                  className="itw-dys-sublab-header-art"
                  decorative
                />
                <div className="itw-dys-ctrl-bar">
                  <div className="itw-dys-ctrl-group">
                    <button
                      type="button"
                      className={`itw-dys-btn-primary${scrambleActive ? "" : " itw-dys-btn-secondary"}`}
                      onClick={() => setScrambleActive((v) => !v)}
                    >
                      {scrambleActive ? "Pause Scramble" : "Start Scramble"}
                    </button>

                    <div className="itw-dys-slider-wrap">
                      <span>Speed:</span>
                      <input
                        type="range"
                        min="80"
                        max="400"
                        step="20"
                        value={scrambleSpeed}
                        onChange={(e) => setScrambleSpeed(Number(e.target.value))}
                        disabled={!scrambleActive}
                      />
                      <span className="itw-dys-val-pill">{scrambleSpeed}ms</span>
                    </div>
                  </div>

                  <span style={{ fontSize: 13, color: "var(--itw-muted)" }}>
                    Interior letters scramble while word anchors hold
                  </span>
                </div>

                <div className="itw-dys-output-stage">
                  <p translate="no">{displayScrambledText}</p>
                </div>

                <div className="itw-storybook-insight-box" style={{ marginTop: 18 }}>
                  <div className="itw-insight-title">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                      <path d="M9 18h6m-4 4h2m4.6-11.4a7 7 0 1 0-9.2 0c.9.8 1.6 2.2 1.6 3.4h6c0-1.2.7-2.6 1.6-3.4z" />
                    </svg>
                    <span>Cognitive Neuroscience of Scrambling</span>
                  </div>
                  <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.55 }}>
                    In typical readers, orthographic mapping connects letter sequences to meaning in ~150 milliseconds. When phonological binding drifts, the reader must decode each letter sequentially rather than reading sight-words, consuming up to 2.5× more glucose energy.
                  </p>
                </div>
              </div>
            )}

            {/* Sub-Lab 2: Mirror Confusion */}
            {labSubTab === "confusion" && (
              <div>
                <Illustration
                  artKey="dyslexia-lab-mirror"
                  width={800}
                  height={450}
                  className="itw-dys-sublab-header-art"
                  decorative
                />
                <div className="itw-dys-ctrl-bar">
                  <button
                    type="button"
                    className={`itw-dys-btn-primary${confusionActive ? "" : " itw-dys-btn-secondary"}`}
                    onClick={() => setConfusionActive((v) => !v)}
                  >
                    {confusionActive ? "Mirror Confusion Active" : "Confusion Paused"}
                  </button>

                  <span style={{ fontSize: 13, color: "var(--itw-muted)" }}>
                    Click individual cards below to inspect directional mirroring
                  </span>
                </div>

                {/* 3D Flip letter cards */}
                <div className="itw-dys-confusion-grid">
                  {[
                    { key: "b", left: "b", right: "d", label: "Horizontal Flip" },
                    { key: "p", left: "p", right: "q", label: "Descender Flip" },
                    { key: "m", left: "m", right: "w", label: "Rotational 180°" },
                    { key: "n", left: "n", right: "u", label: "Vertical Inversion" },
                  ].map((card) => (
                    <div
                      key={card.key}
                      className="itw-dys-confusion-card"
                      onClick={() => togglePairFlip(card.key)}
                      title="Click to flip letter"
                    >
                      <span className={`itw-dys-confusion-letter${flippedPairs[card.key] ? " itw-flip-active" : ""}`}>
                        {flippedPairs[card.key] ? card.right : card.left}
                      </span>
                      <div style={{ textAlign: "left" }}>
                        <div style={{ fontWeight: 800, fontSize: 13, color: "var(--itw-text)" }}>
                          {card.left} ↔ {card.right}
                        </div>
                        <div style={{ fontSize: 11, color: "var(--itw-muted)" }}>{card.label}</div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="itw-dys-output-stage">
                  <p>{displayConfusedText}</p>
                </div>

                <div className="itw-storybook-insight-box" style={{ marginTop: 18 }}>
                  <div className="itw-insight-title">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                      <path d="M9 18h6m-4 4h2m4.6-11.4a7 7 0 1 0-9.2 0c.9.8 1.6 2.2 1.6 3.4h6c0-1.2.7-2.6 1.6-3.4z" />
                    </svg>
                    <span>Why Mirroring Happens</span>
                  </div>
                  <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.55 }}>
                    Evolutionary biology wired human vision to recognize 3D predators and tools identically regardless of viewpoint. Reading is the only human task where spatial rotation completely changes symbolic identity (such as 'b' becoming 'd'). Overcoming this natural invariance requires explicit neural remodeling.
                  </p>
                </div>
              </div>
            )}

            {/* Sub-Lab 3: Visual Crowding */}
            {labSubTab === "crowding" && (
              <div>
                <Illustration
                  artKey="dyslexia-lab-crowding"
                  width={800}
                  height={450}
                  className="itw-dys-sublab-header-art"
                  decorative
                />
                <div className="itw-dys-ctrl-bar">
                  <div className="itw-dys-ctrl-group">
                    <button type="button" className="itw-dys-btn-secondary" onClick={resetCrowding}>
                      High Crowding (Collapsed)
                    </button>
                    <button type="button" className="itw-dys-btn-primary" onClick={applyOptimalSpacing}>
                      Optimal Breathing Room
                    </button>
                  </div>

                  <span style={{ fontSize: 13, color: "var(--itw-muted)" }}>
                    Drag sliders to test letter collision vs isolation
                  </span>
                </div>

                {/* Live Sliders */}
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                    gap: 16,
                    padding: 16,
                    background: "var(--itw-panel-2)",
                    borderRadius: 14,
                    marginBottom: 18,
                    border: "1.5px solid var(--itw-border)",
                  }}
                >
                  <div className="itw-dys-slider-wrap">
                    <label style={{ minWidth: 100 }}>Letter Spacing:</label>
                    <input
                      type="range"
                      min="-2.5"
                      max="4"
                      step="0.5"
                      value={crowdLetterSpacing}
                      onChange={(e) => setCrowdLetterSpacing(parseFloat(e.target.value))}
                    />
                    <span className="itw-dys-val-pill">{crowdLetterSpacing}px</span>
                  </div>

                  <div className="itw-dys-slider-wrap">
                    <label style={{ minWidth: 100 }}>Word Spacing:</label>
                    <input
                      type="range"
                      min="-6"
                      max="10"
                      step="1"
                      value={crowdWordSpacing}
                      onChange={(e) => setCrowdWordSpacing(parseFloat(e.target.value))}
                    />
                    <span className="itw-dys-val-pill">{crowdWordSpacing}px</span>
                  </div>

                  <div className="itw-dys-slider-wrap">
                    <label style={{ minWidth: 90 }}>Line Height:</label>
                    <input
                      type="range"
                      min="1.0"
                      max="2.4"
                      step="0.1"
                      value={crowdLineHeight}
                      onChange={(e) => setCrowdLineHeight(parseFloat(e.target.value))}
                    />
                    <span className="itw-dys-val-pill">{crowdLineHeight.toFixed(2)}x</span>
                  </div>
                </div>

                <div
                  className="itw-dys-output-stage"
                  style={{
                    letterSpacing: `${crowdLetterSpacing}px`,
                    wordSpacing: `${crowdWordSpacing}px`,
                    lineHeight: crowdLineHeight,
                  }}
                >
                  <p>{DYS_BASE_CROWDING_PASSAGE}</p>
                </div>

                <div className="itw-storybook-insight-box" style={{ marginTop: 18 }}>
                  <div className="itw-insight-title">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                      <path d="M9 18h6m-4 4h2m4.6-11.4a7 7 0 1 0-9.2 0c.9.8 1.6 2.2 1.6 3.4h6c0-1.2.7-2.6 1.6-3.4z" />
                    </svg>
                    <span>Clinical Impact of Kerning & Line Spacing</span>
                  </div>
                  <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.55 }}>
                    Research in developmental dyslexia demonstrates that increasing letter and line spacing by just 20% increases reading accuracy by up to 35% in elementary school students without altering font size.
                  </p>
                </div>
              </div>
            )}

            {/* Sub-Lab 4: Transient Blur & Saccades */}
            {labSubTab === "blur" && (
              <div>
                <Illustration
                  artKey="dyslexia-lab-blur"
                  width={800}
                  height={450}
                  className="itw-dys-sublab-header-art"
                  decorative
                />
                <div className="itw-dys-ctrl-bar">
                  <div className="itw-dys-ctrl-group">
                    <button
                      type="button"
                      className={`itw-dys-btn-primary${blurActive ? "" : " itw-dys-btn-secondary"}`}
                      onClick={() => setBlurActive((v) => !v)}
                    >
                      {blurActive ? "Blur Active" : "Blur Paused"}
                    </button>

                    <div style={{ display: "flex", gap: 6 }}>
                      {[
                        { id: "random", label: "Random Words" },
                        { id: "wave", label: "Saccadic Wave" },
                        { id: "center", label: "Macular Focus Loss" },
                      ].map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          className={`itw-dys-btn-toggle${blurMode === m.id ? " itw-active" : ""}`}
                          onClick={() => setBlurMode(m.id)}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <span style={{ fontSize: 13, color: "var(--itw-muted)" }}>
                    Simulating binocular instability & tracking fatigue
                  </span>
                </div>

                <div className="itw-dys-output-stage">
                  <p>
                    {blurWords.map((word, idx) => {
                      if (!word.trim()) return word;
                      const isBlurred = blurActive && blurredWordIndexes.has(idx);
                      return (
                        <span
                          key={idx}
                          className={`itw-dys-blur-word${isBlurred ? " itw-blurred" : ""}`}
                        >
                          {word}
                        </span>
                      );
                    })}
                  </p>
                </div>

                <div className="itw-storybook-insight-box" style={{ marginTop: 18 }}>
                  <div className="itw-insight-title">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                      <path d="M9 18h6m-4 4h2m4.6-11.4a7 7 0 1 0-9.2 0c.9.8 1.6 2.2 1.6 3.4h6c0-1.2.7-2.6 1.6-3.4z" />
                    </svg>
                    <span>Saccadic Fixation Instability</span>
                  </div>
                  <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.55 }}>
                    Children with dyslexia often make shorter saccadic jumps and longer fixations, occasionally regressing backwards to re-read blurred syllables. This is why reading rulers and tinted plastic overlays produce immediate relief.
                  </p>
                </div>
              </div>
            )}

            {/* Sub-Lab 5: Floating River of Words */}
            {labSubTab === "floating" && (
              <div>
                <Illustration
                  artKey="dyslexia-lab-floating"
                  width={800}
                  height={450}
                  className="itw-dys-sublab-header-art"
                  decorative
                />
                <div className="itw-dys-ctrl-bar">
                  <div className="itw-dys-ctrl-group">
                    <button
                      type="button"
                      className={`itw-dys-btn-primary${floatActive ? "" : " itw-dys-btn-secondary"}`}
                      onClick={() => setFloatActive((v) => !v)}
                    >
                      {floatActive ? "Floating Active" : "Motion Paused"}
                    </button>

                    <div style={{ display: "flex", gap: 6 }}>
                      {[
                        { id: "vibrate", label: "Micro-Tremor" },
                        { id: "drift", label: "Drift" },
                        { id: "wave", label: "Wave" },
                        { id: "chaos", label: "Combined Chaos" },
                      ].map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          className={`itw-dys-btn-toggle${floatMode === m.id ? " itw-active" : ""}`}
                          onClick={() => setFloatMode(m.id)}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <span style={{ fontSize: 13, color: "var(--itw-muted)" }}>
                    Meares-Irlen visual stress simulation
                  </span>
                </div>

                <div className="itw-dys-output-stage">
                  <p>
                    {DYS_BASE_FLOAT_PASSAGE.split("").map((ch, idx) => {
                      if (ch === " ") return " ";
                      const dx = (Math.sin(idx) * 4).toFixed(1);
                      const dy = (Math.cos(idx) * 4).toFixed(1);
                      return (
                        <span
                          key={idx}
                          className={`itw-dys-float-char${floatActive ? ` itw-dys-float-${floatMode}` : ""}`}
                          style={{
                            "--i": idx,
                            "--dx": `${dx}px`,
                            "--dy": `${dy}px`,
                          }}
                        >
                          {ch}
                        </span>
                      );
                    })}
                  </p>
                </div>

                <div className="itw-storybook-insight-box" style={{ marginTop: 18 }}>
                  <div className="itw-insight-title">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                      <path d="M9 18h6m-4 4h2m4.6-11.4a7 7 0 1 0-9.2 0c.9.8 1.6 2.2 1.6 3.4h6c0-1.2.7-2.6 1.6-3.4z" />
                    </svg>
                    <span>Meares-Irlen Visual Stress Syndrome</span>
                  </div>
                  <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.55 }}>
                    High luminance contrast on standard white paper can overstimulate the magnocellular visual pathway, causing perceived movement, glare, and headaches. Pastel colored page filters calm this hyper-reactivity.
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: TIMED READING CHALLENGE (BENCHMARK TEST) */}
        {activeTab === "challenge" && (
          <div className="itw-dys-card">
            <Illustration
              artKey="dyslexia-run-brief"
              width={1200}
              height={672}
              className="itw-art-run-brief"
              alt="Open hardcover storybook on a classroom desk with ruler and pencil, capturing the intense effort of text decoding"
            />
            <div style={{ textAlign: "center", maxWidth: 650, margin: "0 auto 20px" }}>
              <h3 style={{ fontFamily: "var(--font-display)", fontSize: "1.5rem", marginBottom: 8, color: "var(--itw-text)" }}>
                Two-Step Reading Challenge
              </h3>
              <p style={{ fontSize: 15, color: "var(--itw-muted)", lineHeight: 1.55 }}>
                Step 1: read the dyslexia simulation. Step 2: read the standard text. Each passage has its own timer, and at the end the two reading times are compared.
              </p>

              {challengeStage === "idle" && (
                <button
                  type="button"
                  className="itw-dys-btn-primary"
                  style={{ marginTop: 12, padding: "12px 28px", fontSize: 15 }}
                  onClick={startChallenge}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <polygon points="5 3 19 12 5 21 5 3" />
                  </svg>
                  <span>Start Step 1: Dyslexia Simulation</span>
                </button>
              )}

              {challengeStage === "done" && (
                <button
                  type="button"
                  className="itw-dys-btn-secondary"
                  style={{ marginTop: 12 }}
                  onClick={startChallenge}
                >
                  Retry Challenge
                </button>
              )}
            </div>

            {/* Step 1: Dyslexia simulation (shown first) */}
            {challengeStage === "dyslexia" && (
              <div className="itw-dys-compare-col" style={{ maxWidth: 760, margin: "0 auto" }}>
                <div className="itw-dys-col-header">
                  <div>
                    <h4 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: "var(--itw-text)" }}>Step 1 of 2: Dyslexia Simulation</h4>
                    <span style={{ fontSize: 13, color: "var(--itw-muted)" }}>Live scramble & mirror drift</span>
                  </div>
                  <div className="itw-dys-timer-pill">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                      <circle cx="12" cy="12" r="10" />
                      <polyline points="12 6 12 12 16 14" />
                    </svg>
                    <span>{dyslexiaTime.toFixed(1)}s</span>
                  </div>
                </div>
                <div className="itw-dys-passage-box">
                  <p translate="no">{displayChallengeDyslexiaText}</p>
                </div>
                <div style={{ marginTop: 16 }}>
                  <button
                    type="button"
                    className="itw-dys-btn-primary"
                    style={{ width: "100%", justifyContent: "center" }}
                    onClick={finishDyslexia}
                  >
                    I've Finished Reading Dyslexia Text ✓
                  </button>
                </div>
              </div>
            )}

            {/* Between steps: timer is stopped until the reader is ready */}
            {challengeStage === "between" && (
              <div className="itw-dys-result-box" style={{ maxWidth: 760, margin: "0 auto", textAlign: "center" }}>
                <div className="itw-dys-result-title">Step 1 complete ✓</div>
                <p style={{ fontSize: 15, lineHeight: 1.6, color: "var(--itw-text)", margin: "0 0 14px" }}>
                  You read the dyslexia simulation in <span className="itw-dys-result-highlight">{dyslexiaTime.toFixed(1)}s</span>.
                  Take a breath. When you are ready, read the same passage as clean standard text. The timer starts when you press the button.
                </p>
                <button
                  type="button"
                  className="itw-dys-btn-primary"
                  style={{ padding: "12px 28px", fontSize: 15 }}
                  onClick={startStandardReading}
                >
                  Start Step 2: Standard Text
                </button>
              </div>
            )}

            {/* Step 2: Standard text */}
            {challengeStage === "standard" && (
              <div className="itw-dys-compare-col" style={{ maxWidth: 760, margin: "0 auto" }}>
                <div className="itw-dys-col-header">
                  <div>
                    <h4 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: "var(--itw-text)" }}>Step 2 of 2: Standard Text</h4>
                    <span style={{ fontSize: 13, color: "var(--itw-muted)" }}>Clean serif typography</span>
                  </div>
                  <div className="itw-dys-timer-pill">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                      <circle cx="12" cy="12" r="10" />
                      <polyline points="12 6 12 12 16 14" />
                    </svg>
                    <span>{normalTime.toFixed(1)}s</span>
                  </div>
                </div>
                <div className="itw-dys-passage-box">
                  <p>{DYS_CHALLENGE_PASSAGE}</p>
                </div>
                <div style={{ marginTop: 16 }}>
                  <button
                    type="button"
                    className="itw-dys-btn-primary"
                    style={{ width: "100%", justifyContent: "center" }}
                    onClick={finishNormal}
                  >
                    I've Finished Reading Standard Text ✓
                  </button>
                </div>
              </div>
            )}

            {/* Result Scorecard: both reading times compared */}
            {challengeStage === "done" && (
              <div className="itw-dys-result-box">
                <div className="itw-dys-result-title">
                  Performance & Cognitive Overhead Analysis
                </div>
                <div className="itw-dys-compare-grid" style={{ marginBottom: 14 }}>
                  <div className="itw-dys-compare-col" style={{ textAlign: "center" }}>
                    <div style={{ fontSize: 13, color: "var(--itw-muted)" }}>Dyslexia simulation</div>
                    <div style={{ fontSize: 28, fontWeight: 800, color: "var(--itw-text)" }}>{dyslexiaTime.toFixed(1)}s</div>
                  </div>
                  <div className="itw-dys-compare-col" style={{ textAlign: "center" }}>
                    <div style={{ fontSize: 13, color: "var(--itw-muted)" }}>Standard text</div>
                    <div style={{ fontSize: 28, fontWeight: 800, color: "var(--itw-text)" }}>{normalTime.toFixed(1)}s</div>
                  </div>
                </div>
                <p style={{ fontSize: 15, lineHeight: 1.6, color: "var(--itw-text)", margin: 0 }}>
                  You read the dyslexia simulation in <span className="itw-dys-result-highlight">{dyslexiaTime.toFixed(1)}s</span> and the standard text in <span className="itw-dys-result-highlight">{normalTime.toFixed(1)}s</span>.
                  {dyslexiaTime > normalTime ? (
                    <>
                      {" "}The simulation took <span className="itw-dys-result-highlight">{(dyslexiaTime - normalTime).toFixed(1)} seconds longer</span> (a <span className="itw-dys-result-highlight">+{Math.round(((dyslexiaTime - normalTime) / Math.max(1, normalTime)) * 100)}% cognitive penalty</span>).
                    </>
                  ) : (
                    <> Your two times were similar. Notice how much harder your working memory worked to verify the scrambled words!</>
                  )}
                </p>
                <div style={{ marginTop: 12, fontSize: 14, color: "var(--itw-muted)", lineHeight: 1.55 }}>
                  Now imagine enduring this extra friction across every paragraph, exam question, and textbook chapter, every school day. Dyslexia is never a measure of intellect. It is the exhaustive fatigue of visual decoding.
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: TRY IT YOURSELF SANDBOX */}
        {activeTab === "sandbox" && (
          <div className="itw-dys-card">
            <div style={{ marginBottom: 16 }}>
              <h3 style={{ fontFamily: "var(--font-display)", fontSize: "1.4rem", marginBottom: 6, color: "var(--itw-text)" }}>
                Interactive Sandbox: Test Any Sentence
              </h3>
              <p style={{ fontSize: 13.5, color: "var(--itw-muted)" }}>
                Type your child's textbook sentence, a homework instruction, or pick a preset below to see how combined visual effects interact in real time.
              </p>
            </div>

            <textarea
              className="itw-dys-sandbox-input"
              value={sandboxInput}
              onChange={(e) => setSandboxInput(e.target.value)}
              placeholder="Type your own sentence here to test the dyslexia simulation..."
            />

            {/* Preset chips */}
            <div className="itw-dys-chips">
              <span style={{ fontSize: 12, fontWeight: 700, color: "var(--itw-muted)", alignSelf: "center", marginRight: 4 }}>
                Presets:
              </span>
              {DYS_SANDBOX_PRESETS.map((preset, idx) => (
                <button
                  key={idx}
                  type="button"
                  className="itw-dys-chip"
                  onClick={() => setSandboxInput(preset)}
                >
                  "{preset.slice(0, 32)}..."
                </button>
              ))}
            </div>

            {/* Multi-filter checkboxes */}
            <div className="itw-dys-filter-bar">
              <span style={{ fontSize: 12, fontWeight: 800, color: "var(--itw-text)", textTransform: "uppercase", letterSpacing: "0.06em", alignSelf: "center", marginRight: 8 }}>
                Combine Effects:
              </span>

              {[
                { key: "scramble", label: "Letter Scramble" },
                { key: "confusion", label: "Mirror Confusion (b/d, p/q)" },
                { key: "crowding", label: "Visual Crowding (Tight Kerning)" },
                { key: "blur", label: "Transient Blur" },
                { key: "floating", label: "Floating Letters (Irlen Stress)" },
              ].map((f) => (
                <label key={f.key} className="itw-dys-filter-label">
                  <input
                    type="checkbox"
                    checked={activeFilters.has(f.key)}
                    onChange={() => toggleFilter(f.key)}
                  />
                  <span>{f.label}</span>
                </label>
              ))}
            </div>

            {/* Live rendered sandbox stage */}
            <div translate="no"
              className="itw-dys-output-stage"
              style={{
                letterSpacing: activeFilters.has("crowding") ? "-1.8px" : "normal",
                wordSpacing: activeFilters.has("crowding") ? "-4px" : "normal",
                lineHeight: activeFilters.has("crowding") ? 1.05 : 1.75,
              }}
            >
              {activeFilters.has("floating") ? (
                <p>
                  {displaySandboxText.split("").map((ch, idx) => {
                    if (ch === " ") return " ";
                    const dx = (Math.sin(idx) * 3).toFixed(1);
                    const dy = (Math.cos(idx) * 3).toFixed(1);
                    return (
                      <span
                        key={idx}
                        className="itw-dys-float-char itw-dys-float-vibrate"
                        style={{ "--i": idx, "--dx": `${dx}px`, "--dy": `${dy}px` }}
                      >
                        {ch}
                      </span>
                    );
                  })}
                </p>
              ) : activeFilters.has("blur") ? (
                <p>
                  {displaySandboxText.split(/(\s+)/).map((word, idx) => {
                    if (!word.trim()) return word;
                    const shouldBlur = idx % 3 === 0;
                    return (
                      <span key={idx} className={`itw-dys-blur-word${shouldBlur ? " itw-blurred" : ""}`}>
                        {word}
                      </span>
                    );
                  })}
                </p>
              ) : (
                <p>{displaySandboxText || "Type something in the box above to see the simulation..."}</p>
              )}
            </div>
          </div>
        )}

        {/* TAB 4: ACCOMMODATIONS & SUPERPOWERS */}
        {activeTab === "accommodations" && (
          <div className="itw-dys-card">
            <Illustration
              artKey="dyslexia-what-helps"
              width={1200}
              height={672}
              className="itw-art-what-helps"
              alt="Child reading with ease using a colored tracking ruler guide and audio read-aloud headphones in a sunlit library"
            />
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 14, margin: "0 0 24px" }}>
              {DYS_SUPPORT_CHOICES.map((s) => (
                <div key={s.id} style={{ padding: "14px 16px", borderRadius: 16, border: "1px solid var(--itw-border)", background: "var(--itw-panel)" }}>
                  <div className="itw-support-card-content">
                    {s.art && (
                      <Illustration
                        artKey={s.art}
                        width={72}
                        height={72}
                        className="itw-support-thumb"
                        decorative
                      />
                    )}
                    <div className="itw-support-card-text">
                      <div style={{ fontWeight: 800, fontSize: 15, color: "var(--itw-text)", marginBottom: 4 }}>{s.title}</div>
                      <div style={{ fontSize: 13, color: "var(--itw-muted)", lineHeight: 1.45 }}>{s.desc}</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <div style={{ marginBottom: 18 }}>
              <span className="itw-kicker">EVIDENCE-BASED CLASSROOM SCAFFOLDS</span>
              <h3 style={{ fontFamily: "var(--font-display)", fontSize: "1.45rem", marginBottom: 6, color: "var(--itw-text)" }}>
                Accommodations Studio
              </h3>
              <p style={{ fontSize: 13.5, color: "var(--itw-muted)" }}>
                Try authentic accessibility tools: toggle the OpenDyslexic weighted font, test pastel contrast tints, drag the reading focus ruler, or listen with speech synthesis.
              </p>
            </div>

            {/* Accommodation Controls Toolbar */}
            <div className="itw-dys-ctrl-bar">
              <div className="itw-dys-ctrl-group">
                {/* OpenDyslexic Toggle */}
                <button
                  type="button"
                  className={`itw-dys-btn-toggle${useOpenDyslexic ? " itw-active" : ""}`}
                  onClick={() => setUseOpenDyslexic((v) => !v)}
                >
                  {useOpenDyslexic ? "OpenDyslexic Font: ON" : "OpenDyslexic Font: OFF"}
                </button>

                {/* Spacing Booster */}
                <button
                  type="button"
                  className={`itw-dys-btn-toggle${spacingBoosted ? " itw-active" : ""}`}
                  onClick={() => setSpacingBoosted((v) => !v)}
                >
                  {spacingBoosted ? "Expanded Spacing: ON" : "Expanded Spacing: OFF"}
                </button>

                {/* Reading Ruler Toggle */}
                <button
                  type="button"
                  className={`itw-dys-btn-toggle${readingRulerActive ? " itw-active" : ""}`}
                  onClick={() => setReadingRulerActive((v) => !v)}
                >
                  {readingRulerActive ? "Reading Ruler: ON" : "Reading Ruler: OFF"}
                </button>
              </div>

              {/* Tint Overlays */}
              <div className="itw-dys-tints">
                <span style={{ fontSize: 12, fontWeight: 700, color: "var(--itw-muted)", marginRight: 4 }}>
                  Color Tint:
                </span>
                {[
                  { id: "none", color: "#ffffff", title: "Default" },
                  { id: "cream", color: "#faf6eb", title: "Warm Cream" },
                  { id: "peach", color: "#fef4ea", title: "Soft Peach" },
                  { id: "mint", color: "#eef9f2", title: "Calming Mint" },
                  { id: "sky", color: "#eef6fc", title: "Pale Sky" },
                  { id: "rose", color: "#fdf0f2", title: "Soft Rose" },
                ].map((tint) => (
                  <button
                    key={tint.id}
                    type="button"
                    title={tint.title}
                    className={`itw-dys-tint-btn${activeTint === tint.id ? " itw-active" : ""}`}
                    style={{ backgroundColor: tint.color }}
                    onClick={() => setActiveTint(tint.id)}
                  />
                ))}
              </div>
            </div>

            {/* Interactive Reading Box with Ruler Overlay */}
            <div
              ref={rulerRef}
              className={`itw-dys-output-stage itw-dys-ruler-zone ${activeTint !== "none" ? `itw-dys-tint-${activeTint}` : ""} ${useOpenDyslexic ? "itw-font-opendyslexic" : ""}`}
              style={{
                letterSpacing: spacingBoosted ? "1.2px" : "normal",
                lineHeight: spacingBoosted ? 1.95 : 1.75,
                position: "relative",
              }}
              onMouseMove={handleRulerMouseMove}
              onTouchMove={handleRulerTouchMove}
            >
              {readingRulerActive && (
                <div
                  className="itw-dys-reading-ruler-overlay"
                  style={{ top: `${rulerY}px` }}
                />
              )}
              <p>{DYS_ACCOMMODATION_PASSAGE}</p>
            </div>

            {/* Speech Audio Narration Bar */}
            <div className="itw-dys-audio-bar">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#1e755d" strokeWidth="2.2">
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                <path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07" />
              </svg>
              <span style={{ fontSize: 13, fontWeight: 700, color: "var(--itw-text)" }}>
                Audio Read-Aloud:
              </span>

              <div style={{ display: "flex", gap: 8, marginLeft: "auto" }}>
                {!isSpeaking ? (
                  <button type="button" className="itw-dys-btn-primary" onClick={playTTS}>
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                      <polygon points="5 3 19 12 5 21 5 3" />
                    </svg>
                    <span>{isPaused ? "Resume Audio" : "Listen to Passage"}</span>
                  </button>
                ) : (
                  <button type="button" className="itw-dys-btn-secondary" onClick={pauseTTS}>
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                      <rect x="6" y="4" width="4" height="16" />
                      <rect x="14" y="4" width="4" height="16" />
                    </svg>
                    <span>Pause</span>
                  </button>
                )}

                {(isSpeaking || isPaused) && (
                  <button type="button" className="itw-dys-btn-secondary" onClick={stopTTS}>
                    Stop
                  </button>
                )}
              </div>
            </div>

            {/* Epidemiological Data Grid */}
            <div style={{ marginTop: 32 }}>
              <span className="itw-kicker">EPIDEMIOLOGY & CLINICAL PREVALENCE</span>
              <h4 style={{ fontFamily: "var(--font-display)", fontSize: "1.3rem", color: "var(--itw-text)", margin: "4px 0 16px" }}>
                The Scope of Dyslexia
              </h4>

              <div className="itw-dys-stat-grid">
                <div className="itw-dys-stat-card">
                  <div className="itw-dys-stat-num">1 in 5</div>
                  <div className="itw-dys-stat-label">Students display identifiable dyslexic reading traits (~20% of all learners)</div>
                </div>

                <div className="itw-dys-stat-card">
                  <div className="itw-dys-stat-num">80%</div>
                  <div className="itw-dys-stat-label">Of all diagnosed specific learning differences represent language-based dyslexia</div>
                </div>

                <div className="itw-dys-stat-card">
                  <div className="itw-dys-stat-num">2.5×</div>
                  <div className="itw-dys-stat-label">Higher metabolic brain energy expended during visual decoding vs neurotypical peers</div>
                </div>

                <div className="itw-dys-stat-card">
                  <div className="itw-dys-stat-num">40%</div>
                  <div className="itw-dys-stat-label">Of self-made entrepreneurs and inventors exhibit dyslexic cognitive wiring</div>
                </div>
              </div>
            </div>

            {/* Neurodiversity Strengths & Superpowers */}
            <div style={{ marginTop: 32 }}>
              <span className="itw-kicker">MANAS LEARNING STRENGTHS-BASED PARADIGM</span>
              <h4 style={{ fontFamily: "var(--font-display)", fontSize: "1.3rem", color: "var(--itw-text)", margin: "4px 0 16px" }}>
                Dyslexic Superpowers: Beyond the Printed Page
              </h4>

              <div className="itw-dys-strengths-grid">
                <div className="itw-dys-strength-card">
                  <div className="itw-dys-strength-icon">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                      <polygon points="12 2 2 7 12 12 22 7 12 2" />
                      <polyline points="2 17 12 22 22 17" />
                      <polyline points="2 12 12 17 22 12" />
                    </svg>
                  </div>
                  <div className="itw-dys-strength-title">3D Spatial Architecture</div>
                  <div className="itw-dys-strength-desc">
                    Extraordinary ability to mentally rotate 3D objects, visualize complex physical structures, and excel in engineering, architecture, and surgery.
                  </div>
                </div>

                <div className="itw-dys-strength-card">
                  <div className="itw-dys-strength-icon">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                      <circle cx="12" cy="12" r="10" />
                      <line x1="2" y1="12" x2="22" y2="12" />
                      <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
                    </svg>
                  </div>
                  <div className="itw-dys-strength-title">Holistic Big-Picture Thinking</div>
                  <div className="itw-dys-strength-desc">
                    Spotting cross-disciplinary patterns and systemic connections long before others, enabling transformative entrepreneurial vision.
                  </div>
                </div>

                <div className="itw-dys-strength-card">
                  <div className="itw-dys-strength-icon">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
                    </svg>
                  </div>
                  <div className="itw-dys-strength-title">Narrative & Creative Empathy</div>
                  <div className="itw-dys-strength-desc">
                    Rich imagination, inventive storytelling, and deep emotional resonance when communicating ideas out loud.
                  </div>
                </div>

                <div className="itw-dys-strength-card">
                  <div className="itw-dys-strength-icon">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                      <circle cx="12" cy="12" r="3" />
                      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
                    </svg>
                  </div>
                  <div className="itw-dys-strength-title">Lateral Problem Solving</div>
                  <div className="itw-dys-strength-desc">
                    Refusing to get trapped in rigid step-by-step algorithms, dyslexic thinkers intuitively discover innovative workarounds.
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Actions */}
            <div style={{ marginTop: 32, display: "flex", flexWrap: "wrap", gap: 12, justifyContent: "center" }}>
              <a
                href="/consult"
                className="itw-dys-btn-primary"
                style={{ padding: "12px 24px", textDecoration: "none" }}
              >
                Book a Specialist Consultation →
              </a>

              <a
                href="/assessments"
                className="itw-dys-btn-secondary"
                style={{ padding: "12px 24px", textDecoration: "none" }}
              >
                Take a Free Clinical Screening
              </a>

              <button
                type="button"
                className="itw-dys-btn-secondary"
                style={{ padding: "12px 24px" }}
                onClick={() => onNavigate("speech")}
              >
                Next Experience: Speech & Language →
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Return to experiences footer */}
      <div className="itw-flow-nav itw-flow-nav-center" style={{ marginTop: 30 }}>
        <button type="button" className="itw-cta itw-cta-line" onClick={onBack}>
          ← Back to All Experiences
        </button>
      </div>
    </section>
  );
}

const SPEECH_STEPS = [
  { key: "instructions", label: "Instructions" },
  { key: "run_fast", label: "Run 1 (Fast Pacing)" },
  { key: "reflect", label: "Reflect & Compare" },
  { key: "support", label: "Support Experiment" },
  { key: "run_supported", label: "Run 2 (Supported)" },
  { key: "explain", label: "Understanding & Action" },
];

const SPEECH_STEP_INDEX = {
  instructions: 0,
  run_fast: 1,
  reflect: 2,
  support: 3,
  run_supported: 4,
  explain: 5,
  next: 5,
};

const SPEECH_REFLECT_QS = [
  {
    q: "During the fast-paced conversation, where did you notice the communicative pressure?",
    options: [
      "I had the thought clear in mind, but the ticking turn window created sudden performance anxiety.",
      "The expectation of immediate verbal delivery made finding and organizing words feel rushed.",
      "The fear that the listener would move on or interrupt heightened my communicative tension.",
      "The conversational rush was created by external listener expectations, not a lack of ideas.",
    ],
  },
];

const SPEECH_SUPPORT_CHOICES = [
  {
    id: "patient_wait",
    title: "Unhurried Wait Time (Patient Listening)",
    subtitle: "Attentive presence with zero clock pressure",
    desc: "The conversation partner maintains warm, natural presence and gives generous silence without glancing at clocks or rushing.",
    tag: "Pacing Accommodation",
    art: "support-speech-patient-wait",
  },
  {
    id: "no_interruption",
    title: "Sentence Ownership (Never Finishing Sentences)",
    subtitle: "Protects the speaker's right to complete their thought",
    desc: "Resists guessing words, filling in blanks, or finishing sentences, preserving the speaker's communicative agency.",
    tag: "Relational Respect",
    art: "support-speech-no-interruption",
  },
  {
    id: "multimodal",
    title: "Multi-Modal Communication Options",
    subtitle: "Welcomes typed, spoken, or gestural input equally",
    desc: "Validates multiple modes of communication, keeping total focus on the message rather than speech mechanics.",
    tag: "Universal Design",
    art: "support-speech-multimodal",
  },
];

const FAST_PROMPTS = [
  { npc: "Quick question: what is one highlight from your week?", time: 11 },
  { npc: "Next: what's an activity you enjoy to relax?", time: 9 },
];

const SUPPORTED_PROMPTS = [
  { npc: "Take your time — tell me about something that made you smile recently." },
  { npc: "No rush at all — what is one place you'd love to visit someday?" },
];

function SpeechSim({
  mode = "fast",
  supportType = "patient_wait",
  onComplete,
  onAbort,
}) {
  const { soundOn } = useContext(SettingsContext);
  const [formulatedWords, setFormulatedWords] = useState([]);
  const [aacSelection, setAacSelection] = useState([]);
  const [partnerPatience, setPartnerPatience] = useState(mode === "fast" ? 100 : 100);
  const [partnerInterrupted, setPartnerInterrupted] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [running, setRunning] = useState(true);
  const [isHolding, setIsHolding] = useState(false);
  const [holdProgress, setHoldProgress] = useState(0);
  const [failedBlocksCount, setFailedBlocksCount] = useState(0);
  const [strainNotice, setStrainNotice] = useState(null);

  const startTimeRef = useRef(0);
  const timerRef = useRef(null);
  const holdIntervalRef = useRef(null);
  const onCompleteRef = useRef(onComplete);
  const holdProgressRef = useRef(0);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  // Never leave a hold timer running after the sim unmounts (Exit mid-hold).
  useEffect(() => {
    return () => {
      if (holdIntervalRef.current) {
        clearInterval(holdIntervalRef.current);
        holdIntervalRef.current = null;
      }
    };
  }, []);

  // Stopwatch timer
  useEffect(() => {
    startTimeRef.current = performance.now();
    timerRef.current = setInterval(() => {
      setElapsed(parseFloat(((performance.now() - startTimeRef.current) / 1000).toFixed(1)));
    }, 100);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  // Impatient listener pressure timer in fast mode
  useEffect(() => {
    if (mode !== "fast" || !running) return undefined;

    const interval = setInterval(() => {
      setPartnerPatience((prev) => {
        if (prev <= 24 && !partnerInterrupted) {
          setPartnerInterrupted(true);
          if (soundOn) audio.cue("flicker");
        }
        if (prev <= 0) {
          clearInterval(interval);
          return 0;
        }
        return prev - 1.4; // 14.2s window
      });
    }, 200);

    return () => clearInterval(interval);
  }, [mode, running, partnerInterrupted, soundOn]);

  const TARGET_THOUGHT =
    "We built a hydraulic crane with syringes, water tubes, and cardboard joints.";
  const SPEECH_FRAGMENTS = [
    { text: "W-w-we...", full: "We", onset: "W" },
    { text: "b-built a...", full: "built a", onset: "b" },
    { text: "hydrau-...", full: "hydraulic", onset: "hy" },
    { text: "crane with...", full: "crane with", onset: "cr" },
    { text: "syringes...", full: "syringes", onset: "syr" },
    { text: "and water tubes.", full: "and water tubes.", onset: "and" },
  ];

  const currentFrag = formulatedWords.length < SPEECH_FRAGMENTS.length ? SPEECH_FRAGMENTS[formulatedWords.length] : null;

  const getStutterText = (frag, progress) => {
    if (!frag) return "";
    if (progress < 25) return `${frag.onset}...`;
    if (progress < 50) return `${frag.onset}-${frag.onset}...`;
    if (progress < 75) return `${frag.onset}-${frag.onset}-${frag.onset}...`;
    if (progress < 99) return `${frag.text} (straining)`;
    return `${frag.full}!`;
  };

  const AAC_TILES = [
    {
      id: "crane",
      label: "Hydraulic Crane",
      phrase: "hydraulic crane",
      svg: (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M4 22h16M7 22V6l10-4M17 2v10M17 12h-4" />
        </svg>
      ),
    },
    {
      id: "water",
      label: "Syringes & Water",
      phrase: "syringes and water tubes",
      svg: (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="m18 2 4 4M17 7l3-3M19 9 8.7 19.3c-.4.4-1 .6-1.6.6H3v-4.1c0-.6.2-1.2.6-1.6L14 3.9" />
          <path d="m9 9 6 6" />
        </svg>
      ),
    },
    {
      id: "cardboard",
      label: "Cardboard Joints",
      phrase: "cardboard joints",
      svg: (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
          <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
          <line x1="12" y1="22.08" x2="12" y2="12" />
        </svg>
      ),
    },
    {
      id: "pressure",
      label: "Water Pressure",
      phrase: "powered by water pressure",
      svg: (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="12" r="10" />
          <path d="m12 6 2 6-4 2" />
        </svg>
      ),
    },
    {
      id: "project",
      label: "Science Exhibition",
      phrase: "our science exhibition project",
      svg: (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5" />
          <path d="M9 18h6M10 22h4" />
        </svg>
      ),
    },
    {
      id: "team",
      label: "Built with Brother",
      phrase: "built with my brother",
      svg: (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      ),
    },
  ];

  // Press & hold against vocal fold resistance
  const handleHoldStart = (e) => {
    if (e?.type === "keydown" && e.repeat) return; // holding a key fires repeats; start once
    if (!running || !currentFrag || holdIntervalRef.current) return;
    setIsHolding(true);
    setStrainNotice(null);
    holdProgressRef.current = 6;
    setHoldProgress(6);

    if (soundOn) {
      audio.tone({ freq: 135, type: "sawtooth", duration: 0.1, gain: 0.05 });
    }

    const isFast = mode === "fast";
    // In fast mode, overcoming the motor block takes 1.3s of continuous physical hold (3.1% per 40ms)
    // In supported mode, it flows gently in 0.35s (10% per 40ms)
    const increment = isFast ? 3.1 : 10;

    let tickCount = 0;
    if (holdIntervalRef.current) clearInterval(holdIntervalRef.current);
    holdIntervalRef.current = setInterval(() => {
      tickCount++;
      const nextProgress = Math.min(100, holdProgressRef.current + increment);
      holdProgressRef.current = nextProgress;
      setHoldProgress(nextProgress);

      // Acoustic tension buildup
      if (soundOn && isFast && tickCount % 3 === 0 && nextProgress < 100) {
        audio.tone({
          freq: 140 + nextProgress * 1.5,
          type: "sawtooth",
          duration: 0.06,
          gain: 0.045,
        });
      }

      if (nextProgress >= 100) {
        clearInterval(holdIntervalRef.current);
        holdIntervalRef.current = null;
        setIsHolding(false);
        setHoldProgress(0);
        holdProgressRef.current = 0;

        if (soundOn) {
          audio.cue("tap");
          speakText(currentFrag.full, { rate: 0.9, pitch: 1.05 });
        }

        const next = [...formulatedWords, currentFrag];
        setFormulatedWords(next);

        if (next.length >= SPEECH_FRAGMENTS.length) {
          handleCompleteSpeech("verbal");
        }
      }
    }, 40);
  };

  const handleHoldEnd = () => {
    if (!running) return;
    if (holdIntervalRef.current) {
      clearInterval(holdIntervalRef.current);
      holdIntervalRef.current = null;
    }
    const progress = holdProgressRef.current;

    if (progress < 100) {
      if (mode === "fast" && progress > 15) {
        if (soundOn) {
          audio.tone({ freq: 105, type: "sawtooth", duration: 0.18, gain: 0.08 });
        }
        setFailedBlocksCount((c) => c + 1);
        setStrainNotice(
          "⚠️ Motor block persisted: The articulatory spasm resisted release. Hold down continuously through 100% to overcome the block!"
        );
      }
      setHoldProgress(0);
      holdProgressRef.current = 0;
      setIsHolding(false);
    }
  };

  const handleAacTileClick = (tile) => {
    if (soundOn) {
      audio.cue("tap");
      speakText(tile.phrase, { rate: 0.95, volume: 0.95 });
    }
    const next = aacSelection.includes(tile.id) ? aacSelection : [...aacSelection, tile.id];
    setAacSelection(next);

    if (next.length >= 3) {
      handleCompleteSpeech("aac");
    }
  };

  const handleCompleteSpeech = (method) => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (holdIntervalRef.current) clearInterval(holdIntervalRef.current);
    setRunning(false);
    if (soundOn) audio.cue("slam");

    const finalTime = elapsed > 0 ? elapsed : 0.1;
    onCompleteRef.current?.({
      time: finalTime,
      method,
      interrupted: partnerInterrupted,
      blockCount: failedBlocksCount,
    });
  };

  return (
    <div className="itw-speech-arena" role="region" aria-label="Expressive Communication Simulation">
      {/* Header bar */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <div>
          <span style={{ fontSize: 11, fontWeight: 800, textTransform: "uppercase", color: "var(--itw-speech)", letterSpacing: "0.08em" }}>
            {mode === "fast" ? "Run 1 (Paced Circle: Turn-Taking Pressure)" : "Run 2 (Supported Unhurried Communication)"}
          </span>
          <h3 style={{ fontSize: 20, fontWeight: 800, color: "var(--itw-text)", margin: "4px 0" }}>
            Discussion Circle: &ldquo;Tell the class about your science project.&rdquo;
          </h3>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <span style={{ fontSize: 14, fontFamily: "var(--font-mono)", fontWeight: 700, color: "var(--itw-muted)", display: "flex", alignItems: "center", gap: 6 }}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <circle cx="12" cy="12" r="10" />
              <polyline points="12 6 12 12 16 14" />
            </svg>
            {elapsed.toFixed(1)}s
          </span>
          <button type="button" className="itw-pill-btn" onClick={onAbort}>Exit</button>
        </div>
      </div>

      {/* Conversation Partner Banner */}
      <div className="itw-speech-partner">
        <div className="itw-partner-avatar">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="var(--itw-speech)" strokeWidth="2.5">
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
            <circle cx="12" cy="7" r="4" />
          </svg>
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 13, fontWeight: 800, color: "var(--itw-text)" }}>
            Teacher &amp; Classroom Circle
          </div>
          <div style={{ fontSize: 14, color: "var(--itw-muted)" }}>
            {mode === "fast" && !partnerInterrupted && "Expecting an immediate rapid answer... listener turn window closing."}
            {mode === "fast" && partnerInterrupted && (
              <span style={{ color: "#d9381e", fontWeight: 700 }}>
                ⚠️ Conversational pressure: &ldquo;Anyone else have an answer? Should we move on to the next person?&rdquo;
              </span>
            )}
            {mode === "supported" && "Attentive, unhurried presence: listening with warm eye contact and zero hurry."}
          </div>
          {mode === "fast" && (
            <div className="itw-meter-bar" style={{ marginTop: 8 }}>
              <div
                className="itw-meter-fill"
                style={{
                  width: `${partnerPatience}%`,
                  background: partnerPatience > 35 ? "var(--itw-speech)" : "#d9381e",
                  transition: "width 0.2s linear, background-color 0.2s",
                }}
              />
            </div>
          )}
        </div>
      </div>

      {/* The Internal Thought (Rich and clear in the speaker's mind) */}
      <div className="itw-thought-bubble">
        <div className="itw-thought-label" style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <path d="M12 2a8 8 0 0 0-8 8c0 3 2 5.5 4 7v3h8v-3c2-1.5 4-4 4-7a8 8 0 0 0-8-8z" />
          </svg>
          The Idea in Your Mind (Completely Clear &amp; Fluent)
        </div>
        <div className="itw-thought-text">
          &ldquo;{TARGET_THOUGHT}&rdquo;
        </div>
        <div style={{ fontSize: 12, color: "var(--itw-muted)", marginTop: 6 }}>
          Zero formulation difficulty: the entire concept is fully visual, vivid, and understood.
        </div>
      </div>

      {/* Physical Delivery Canvas */}
      {mode === "supported" && supportType === "multimodal" ? (
        <div>
          <div style={{ fontSize: 13, fontWeight: 800, color: "var(--itw-muted)", marginBottom: 8 }}>
            Multi-Modal AAC Communication Soundboard: Tap concept cards to speak aloud instantly
          </div>
          <div className="itw-aac-grid">
            {AAC_TILES.map((tile) => {
              const isSelected = aacSelection.includes(tile.id);
              return (
                <button
                  key={tile.id}
                  type="button"
                  className={`itw-aac-tile${isSelected ? " itw-selected" : ""}`}
                  onClick={() => handleAacTileClick(tile)}
                >
                  <span className="itw-aac-icon" style={{ color: "var(--itw-speech)" }}>{tile.svg}</span>
                  <span className="itw-aac-label">{tile.label}</span>
                </button>
              );
            })}
          </div>
          {aacSelection.length >= 3 && (
            <div style={{ marginTop: 18, textAlign: "center" }}>
              <button
                type="button"
                className="itw-cta itw-cta-dark"
                onClick={() => handleCompleteSpeech("aac")}
              >
                Complete Statement via Multi-Modal Cards ✓
              </button>
            </div>
          )}
        </div>
      ) : (
        <div>
          <div className="itw-articulation-box">
            <div style={{ fontSize: 12, fontWeight: 800, textTransform: "uppercase", color: "var(--itw-muted)", marginBottom: 8, display: "flex", alignItems: "center", gap: 6 }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
                <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                <line x1="12" y1="19" x2="12" y2="23" />
                <line x1="8" y1="23" x2="16" y2="23" />
              </svg>
              Verbal Speech Output
            </div>
            <div style={{ fontSize: 19, fontWeight: 700, color: "var(--itw-text)", minHeight: 32, display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
              {formulatedWords.length === 0 ? (
                <span style={{ color: "var(--itw-muted)", fontStyle: "italic", fontSize: 15 }}>
                  {mode === "fast"
                    ? "Press and hold the phonation trigger below to push through vocal motor blocks..."
                    : "Take your time — release each syllable naturally at your own pace..."}
                </span>
              ) : (
                formulatedWords.map((w, i) => (
                  <span key={i} style={{ color: "var(--itw-speech)", background: "var(--itw-speech-soft)", padding: "2px 8px", borderRadius: 6 }}>
                    {w.full}
                  </span>
                ))
              )}
            </div>
          </div>

          {/* Phonation Control Area with Vocal Strain Mechanics */}
          <div className="itw-phonation-press-area">
            {currentFrag ? (
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: "100%", maxWidth: 460 }}>
                {/* Active Stutter Card (Vibrates and stutters while held) */}
                <div className={`itw-stutter-card${isHolding ? " itw-vocal-stutter" : ""}`}>
                  {isHolding ? getStutterText(currentFrag, holdProgress) : currentFrag.text}
                </div>

                {/* Vocal Strain Meter */}
                <div className="itw-strain-meter-container">
                  <div className="itw-strain-meter-label">
                    <span>{mode === "fast" ? "Vocal Motor Resistance / Strain" : "Articulatory Coordination"}</span>
                    <span>{Math.round(holdProgress)}%</span>
                  </div>
                  <div className="itw-strain-meter-track">
                    <div
                      className="itw-strain-meter-fill"
                      style={{
                        width: `${holdProgress}%`,
                        background:
                          holdProgress >= 95
                            ? "#10b981"
                            : holdProgress > 45
                            ? "#ef4444"
                            : "var(--itw-speech)",
                      }}
                    />
                  </div>
                </div>

                {/* Strain Warning Alert on premature release */}
                {strainNotice && (
                  <div className="itw-block-fail-alert">
                    {strainNotice}
                  </div>
                )}

                {/* Physical Phonation Trigger Button - Requires continuous hold */}
                <button
                  type="button"
                  className={`itw-phonate-btn${isHolding ? " itw-charging" : ""}`}
                  onPointerDown={(e) => {
                    // Capture so releasing OUTSIDE the button still ends the hold (no stuck charging).
                    try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
                    handleHoldStart(e);
                  }}
                  onPointerUp={handleHoldEnd}
                  onPointerCancel={handleHoldEnd}
                  onLostPointerCapture={handleHoldEnd}
                  onKeyDown={(e) => {
                    if (e.key === " " || e.key === "Enter") {
                      e.preventDefault();
                      handleHoldStart(e);
                    }
                  }}
                  onKeyUp={(e) => {
                    if (e.key === " " || e.key === "Enter") {
                      e.preventDefault();
                      handleHoldEnd();
                    }
                  }}
                  onBlur={handleHoldEnd}
                  onContextMenu={(e) => e.preventDefault()}
                  aria-label={`Press and hold to phonate: ${currentFrag.text}`}
                  title={
                    mode === "fast"
                      ? "Hold down firmly against vocal motor resistance to release the syllable"
                      : "Hold gently to phonate"
                  }
                  style={{
                    cursor: "pointer",
                    boxShadow: isHolding
                      ? "0 0 0 12px rgba(140, 66, 44, 0.3)"
                      : "0 8px 24px rgba(140, 66, 44, 0.35)",
                  }}
                >
                  <div className="itw-breath-ring" />
                  <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                    <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                  </svg>
                </button>

                <div style={{ fontSize: 13, fontWeight: 800, color: "var(--itw-text)", marginTop: 12 }}>
                  {isHolding
                    ? `Overcoming vocal motor block (${Math.round(holdProgress)}%)... Keep holding!`
                    : `Press & Hold to Phonate: "${currentFrag.text}"`}
                </div>

                <div style={{ fontSize: 12, color: "var(--itw-muted)", maxWidth: "42ch", marginTop: 4, textAlign: "center" }}>
                  {mode === "fast"
                    ? "Requires sustained physical effort against motor apraxia/stuttering blocks — releasing early snaps the block back!"
                    : "Patient listener accommodation: effortless articulation without turn-timer anxiety."}
                </div>
              </div>
            ) : (
              <div style={{ textAlign: "center" }}>
                <div style={{ fontSize: 14, fontWeight: 800, color: "#10b981", marginBottom: 10 }}>
                  ✓ Statement Formulated &amp; Delivered
                </div>
                <button
                  type="button"
                  className="itw-cta itw-cta-dark"
                  onClick={() => handleCompleteSpeech("verbal")}
                >
                  Complete Statement →
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Takeaway note */}
      <div style={{ fontSize: 13, color: "var(--itw-muted)", textAlign: "center", marginTop: 22 }}>
        {mode === "fast"
          ? "Notice the profound friction: the concept was 100% complete in your mind, but physical motor timing collided with fast-paced classroom expectations."
          : "When listeners offer unhurried wait time and multi-modal dignity, communication flows without anxiety."}
      </div>
    </div>
  );
}
function SpeechModule({ onBack, onNavigate }) {
  const [step, setStep] = useState("intro"); // intro | instructions | run_fast | reflect | support | run_supported | explain | next
  const [chosenSupport, setChosenSupport] = useState("patient_wait");
  const [reflectionAnswers, setReflectionAnswers] = useState(() => Array(SPEECH_REFLECT_QS.length).fill(null));
  const [results, setResults] = useState({ fast: null, supported: null });

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [step]);

  const handleFastComplete = (res) => {
    setResults((prev) => ({ ...prev, fast: res }));
    setStep("reflect");
  };

  const handleSupportedComplete = (res) => {
    setResults((prev) => ({ ...prev, supported: res }));
    setStep("explain");
  };

  const stepIndex = SPEECH_STEP_INDEX[step];
  const more = MODULES.filter((m) => m.key !== "speech");

  return (
    <section className="itw-view itw-module itw-flow" data-accent="speech">
      <FlowCrumbs name="Speech & Language Differences" onBack={onBack} />
      {stepIndex !== undefined && <FlowStepper steps={SPEECH_STEPS} current={stepIndex} />}

      {step === "intro" && (
        <div className="itw-flow-page itw-flow-intro" key="intro">
          <div>
            <h2 className="itw-flow-title">Speech & Language Differences</h2>
            <div className="itw-flow-sub">Communication Under Time Pressure: Conversational Pacing & Active Listening</div>
            <p className="itw-flow-lead">
              For people with developmental stuttering, word-finding delays, or speech-sound differences, the thought is
              fully formed and ready in the mind. The friction occurs when conversational turn-taking is rushed.
              In this activity, you will experience how pacing and listener behaviour completely reshape the communication experience.
            </p>
            <ul className="itw-flow-meta">
              <li><span aria-hidden="true">•</span> Takes 2–3 minutes</li>
              <li><span aria-hidden="true">•</span> A conversational exchange comparing fast pacing vs. patient listening</li>
              <li><span aria-hidden="true">•</span> An educational simulation, not a clinical diagnostic tool</li>
            </ul>
            <button type="button" className="itw-cta itw-cta-dark" onClick={() => setStep("instructions")}>
              Begin Experience →
            </button>
          </div>
          <IntroVignette moduleKey="speech" />
        </div>
      )}

      {step === "instructions" && (
        <div className="itw-flow-page itw-flow-narrow" key="instructions">
          <div className="itw-scene-plate">
            <Illustration
              artKey="speech-run-brief"
              width={1200}
              height={672}
              className="itw-scene-plate-img"
              alt="Group of classmates having an energetic discussion on a courtyard bench while a thoughtful child takes a breath to respond"
            />
            <div className="itw-scene-plate-overlay">
              <span className="itw-scene-tag">📍 Setting • Courtyard Bench & Classroom</span>
              <p className="itw-scene-caption">The thoughts are rich and complete. The difference lies between an unhurried, listening conversational partner and a hurried clock.</p>
            </div>
          </div>
          <h2 className="itw-flow-title itw-center">Before you begin: Conversational Pacing</h2>
          <p className="itw-flow-lead itw-center">
            In this activity, you will answer two everyday questions in two different conversational environments.
          </p>
          <div
            style={{
              background: "rgba(140, 66, 44, 0.08)",
              border: "1px solid var(--itw-speech)",
              borderRadius: 16,
              padding: "16px 20px",
              margin: "20px 0",
              fontSize: 14.5,
              lineHeight: 1.6,
              color: "var(--itw-text)",
            }}
          >
            <b>Clinical Distinction:</b> Communication differences take several distinct forms: developmental stuttering
            (motor speech blocks, sound prolongations, repetitions), word-finding delays, and speech-sound production differences.
            This simulation specifically models conversational pacing — experiencing how rapid turn windows create communicative
            pressure versus how patient partners foster psychological safety and dignity.
          </div>
          <ul className="itw-flow-list">
            <li><span aria-hidden="true">•</span> Type a short answer and click “Share Response”.</li>
            <li><span aria-hidden="true">•</span> In Run 1, observe the pressure of a rapid, ticking turn window.</li>
            <li><span aria-hidden="true">•</span> In Run 2, experience unhurried listening with no timers counting down.</li>
          </ul>
          <div className="itw-flow-nav">
            <button type="button" className="itw-cta itw-cta-line" onClick={() => setStep("intro")}>Back</button>
            <button type="button" className="itw-cta itw-cta-dark" onClick={() => setStep("run_fast")}>
              Start Run 1: Fast Pacing →
            </button>
          </div>
        </div>
      )}

      {step === "run_fast" && (
        <div className="itw-flow-page" key="run_fast">
          <div className="itw-flow-readtop">
            <h2 className="itw-flow-title">Run 1: Fast-Paced Conversation</h2>
            <p className="itw-flow-lead" style={{ margin: 0 }}>
              Answer the questions before the fast-paced response window closes.
            </p>
          </div>
          <SpeechSim
            mode="fast"
            onComplete={handleFastComplete}
            onAbort={() => setStep("instructions")}
          />
        </div>
      )}

      {step === "reflect" && (
        <div className="itw-flow-page itw-flow-narrow" key="reflect">
          <h2 className="itw-flow-title itw-center">Reflection: Conversational Urgency</h2>
          <p className="itw-flow-lead itw-center">
            Here are the neutral metrics from your fast-paced exchange:
          </p>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
              gap: 16,
              margin: "24px 0",
            }}
          >
            <div
              style={{
                background: "var(--itw-panel)",
                border: "1px solid var(--itw-border)",
                borderRadius: 18,
                padding: "20px 18px",
                textAlign: "center",
              }}
            >
              <div style={{ fontSize: 13, textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--itw-muted)", fontWeight: 700 }}>
                Total Articulation Time
              </div>
              <div style={{ fontSize: 32, fontWeight: 900, color: "var(--itw-speech)", margin: "8px 0" }}>
                {results.fast ? `${results.fast.time.toFixed(1)}s` : "—"}
              </div>
              <div style={{ fontSize: 13, color: "var(--itw-muted)" }}>Under conversational clock pressure</div>
            </div>

            <div
              style={{
                background: "var(--itw-panel)",
                border: "1px solid var(--itw-border)",
                borderRadius: 18,
                padding: "20px 18px",
                textAlign: "center",
              }}
            >
              <div style={{ fontSize: 13, textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--itw-muted)", fontWeight: 700 }}>
                Motor Blocks Resisted
              </div>
              <div style={{ fontSize: 32, fontWeight: 900, color: "var(--itw-speech)", margin: "8px 0" }}>
                {results.fast ? `${results.fast.blockCount || 0}` : "—"}
              </div>
              <div style={{ fontSize: 13, color: "var(--itw-muted)" }}>
                {results.fast?.blockCount ? "Early releases snapping block back" : "Overcome through hold resistance"}
              </div>
            </div>

            <div
              style={{
                background: "var(--itw-panel)",
                border: "1px solid var(--itw-border)",
                borderRadius: 18,
                padding: "20px 18px",
                textAlign: "center",
              }}
            >
              <div style={{ fontSize: 13, textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--itw-muted)", fontWeight: 700 }}>
                Listener Turn Status
              </div>
              <div style={{ fontSize: 20, fontWeight: 900, color: results.fast?.interrupted ? "#d9381e" : "var(--itw-speech)", margin: "14px 0 8px" }}>
                {results.fast ? (results.fast.interrupted ? "Turn Pressure / Interrupted" : "Delivered in Turn") : "—"}
              </div>
              <div style={{ fontSize: 13, color: "var(--itw-muted)" }}>
                {results.fast?.interrupted ? "Listener hurried to next speaker" : "Managed against ticking clock"}
              </div>
            </div>
          </div>

          <p className="itw-flow-lead" style={{ fontSize: 16, lineHeight: 1.6 }}>
            In high-speed discussions, the pressure of being interrupted or having the group move on generates communicative tension. The thoughts were ready — the conversational timing was simply unsupportive.
          </p>

          <FlowQuestions
            questions={SPEECH_REFLECT_QS}
            answers={reflectionAnswers}
            onPick={(qi, oi) => {
              setReflectionAnswers((prev) => {
                const next = [...prev];
                next[qi] = oi;
                return next;
              });
            }}
          />

          <div className="itw-flow-nav" style={{ marginTop: 24 }}>
            <button type="button" className="itw-cta itw-cta-line" onClick={() => setStep("run_fast")}>
              Re-run Run 1
            </button>
            <button type="button" className="itw-cta itw-cta-dark" onClick={() => setStep("support")}>
              Try a Supportive Accommodation →
            </button>
          </div>
        </div>
      )}

      {step === "support" && (
        <div className="itw-flow-page itw-flow-narrow" key="support">
          <h2 className="itw-flow-title itw-center">Change the environment: Try conversational support</h2>
          <p className="itw-flow-lead itw-center">
            People with speech differences do not need advice to “calm down” or “speak slower.” They need conversation partners who offer unhurried space. Select an accommodation for Run 2:
          </p>

          <div style={{ display: "grid", gap: 14, margin: "24px 0" }}>
            {SPEECH_SUPPORT_CHOICES.map((s) => (
              <label
                key={s.id}
                style={{
                  display: "block",
                  padding: "16px 20px",
                  borderRadius: 18,
                  border: `2px solid ${chosenSupport === s.id ? "var(--itw-speech)" : "var(--itw-border)"}`,
                  background: chosenSupport === s.id ? "rgba(140, 66, 44, 0.08)" : "var(--itw-panel)",
                  cursor: "pointer",
                  transition: "all 0.2s ease",
                }}
              >
                <div className="itw-support-card-content">
                  {s.art && (
                    <Illustration
                      artKey={s.art}
                      width={72}
                      height={72}
                      className="itw-support-thumb"
                      decorative
                    />
                  )}
                  <div className="itw-support-card-text">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                      <div style={{ fontWeight: 800, fontSize: 17, color: "var(--itw-text)" }}>{s.title}</div>
                      <span
                        style={{
                          fontSize: 11,
                          textTransform: "uppercase",
                          fontWeight: 800,
                          letterSpacing: "0.06em",
                          padding: "3px 10px",
                          borderRadius: 99,
                          background: "var(--itw-panel-2)",
                          color: "var(--itw-muted)",
                        }}
                      >
                        {s.tag}
                      </span>
                    </div>
                    {s.subtitle && <div style={{ fontSize: 13, fontWeight: 700, color: "var(--itw-muted)", marginBottom: 4 }}>{s.subtitle}</div>}
                    <div style={{ fontSize: 14, color: "var(--itw-muted)", lineHeight: 1.5 }}>{s.desc}</div>
                  </div>
                </div>
                <input
                  type="radio"
                  name="speech-support"
                  value={s.id}
                  checked={chosenSupport === s.id}
                  onChange={() => setChosenSupport(s.id)}
                  style={{ display: "none" }}
                />
              </label>
            ))}
          </div>

          <div className="itw-flow-nav">
            <button type="button" className="itw-cta itw-cta-line" onClick={() => setStep("reflect")}>Back</button>
            <button type="button" className="itw-cta itw-cta-dark" onClick={() => setStep("run_supported")}>
              Run with Support →
            </button>
          </div>
        </div>
      )}

      {step === "run_supported" && (
        <div className="itw-flow-page" key="run_supported">
          <div className="itw-flow-readtop">
            <h2 className="itw-flow-title">Run 2: Supported by {SPEECH_SUPPORT_CHOICES.find((s) => s.id === chosenSupport)?.title}</h2>
            <p className="itw-flow-lead" style={{ margin: 0 }}>
              Notice how having an unhurried, attentive listener completely transforms communication comfort.
            </p>
          </div>
          <SpeechSim
            mode="supported"
            supportType={chosenSupport}
            onComplete={handleSupportedComplete}
            onAbort={() => setStep("support")}
          />
        </div>
      )}

      {step === "explain" && (
        <div className="itw-flow-page" key="explain">
          <div className="itw-flow-narrow" style={{ margin: "0 auto 36px" }}>
            <Illustration
              artKey="speech-what-helps"
              width={1200}
              height={672}
              className="itw-art-what-helps"
              alt="Teacher Meera and student in unhurried conversation on a garden bench with patient listening and warm eye contact"
            />
            <h2 className="itw-flow-title itw-center">What this means in everyday life</h2>
            <p className="itw-flow-lead itw-center">
              A speech pause, block, or repetition is never a sign of lack of intelligence, hesitation, or unpreparedness.
            </p>

            <div
              style={{
                background: "rgba(140, 66, 44, 0.08)",
                border: "1px solid var(--itw-speech)",
                borderRadius: 18,
                padding: "20px 24px",
                margin: "24px 0",
              }}
            >
              <h4 style={{ margin: "0 0 8px", fontSize: 16, fontWeight: 800, color: "var(--itw-speech)" }}>
                ASHA Clinical Guidance: Listen to what is said, not how it is delivered
              </h4>
              <p style={{ margin: 0, fontSize: 14.5, lineHeight: 1.6, color: "var(--itw-text)" }}>
                The American Speech-Language-Hearing Association (ASHA) emphasizes key relational practices: never finish a speaker's sentences or guess words for them, maintain warm and relaxed eye contact, keep your own speech rate measured, and focus entirely on the message being communicated rather than the delivery fluency.
              </p>
            </div>
          </div>

          <h3 className="itw-flow-h3">The Data: Indian Context</h3>
          <FactsGrid
            facts={[
              {
                num: "1.5% vs 0.46%",
                label: "community prevalence of stuttering in school-age cohorts: 1.5% in Bangalore (Srinath et al., ages 4–16 across urban and rural cohorts) and 0.46% in Tamil Nadu (74,544 schoolchildren screened)",
                src: "Srinath et al. (2005) Bangalore Study; Tamil Nadu School Survey (2018)",
              },
              {
                num: "~10% Caseload",
                label: "proportion of paediatric clients presenting to specialized tertiary clinics who stutter — a clinical caseload denominator, not a general community prevalence figure",
                src: "All India Institute of Speech and Hearing (AIISH Mysore) Clinical Registry",
              },
              {
                num: "Multilingual",
                label: "In multilingual Indian environments, clinical guidelines emphasize distinguishing natural second-language formulation pauses from clinical speech disorders",
                src: "AIISH Clinical Guidelines & ASHA Multilingual Practice Recommendations",
              },
            ]}
            note="Community prevalence studies (e.g., 1.5% in Bangalore or 0.46% in Tamil Nadu) measure general child populations, whereas tertiary clinical statistics (~10% at AIISH) describe patients seeking specialized care. In multilingual Indian contexts, speech-language pathologists emphasize giving speakers unhurried time and distinguishing natural language formulation pauses from clinical speech disorders."
            onComplete={() => {}}
          />

          <section className="itw-block itw-help-block" style={{ marginTop: 40 }}>
            <div className="itw-help-head">
              <div className="itw-help-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none"><path d="M12 21s-7.5-4.6-10-9.3C.4 8 2 4.5 5.6 4a5 5 0 0 1 6.4 2 5 5 0 0 1 6.4-2C22 4.5 23.6 8 22 11.7 19.5 16.4 12 21 12 21Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"/></svg>
              </div>
              <div>
                <div className="itw-help-eyebrow">Practical accommodations</div>
                <h3 className="itw-help-title">How you can support at home & in the classroom</h3>
              </div>
            </div>

            <StrategyTabs
              home={[
                "Let the speaker finish their own sentence — resist filling in words, even when you know what they intend to say.",
                "Slow down your own conversational pace slightly; a calm rhythm models ease rather than urgency.",
                "React to what they said, not how they said it — “tell me more” is far more supportive than commenting on fluency.",
                "Maintain natural, relaxed eye contact during speech blocks rather than looking away or expressing impatience.",
              ]}
              classroom={[
                "Never force a student who stutters to read aloud on the spot in front of peers without prior agreement and preparation.",
                "Provide extended wait time after asking a question before expecting an answer or calling on another student.",
                "Coordinate with the speech-language pathologist to integrate accommodations into regular classroom participation.",
                "Foster an inclusive classroom environment where all communication styles are respected equally.",
              ]}
            />
            <HelpFooter />
          </section>

          <div className="itw-flow-nav" style={{ marginTop: 32 }}>
            <button type="button" className="itw-cta itw-cta-line" onClick={() => setStep("support")}>Back</button>
            <button type="button" className="itw-cta itw-cta-dark" onClick={() => setStep("next")}>Next Steps →</button>
          </div>
        </div>
      )}

      {step === "next" && (
        <div className="itw-flow-page itw-flow-narrow" key="next">
          <h2 className="itw-flow-title itw-center">Every voice deserves to be heard</h2>
          <p className="itw-flow-lead itw-center">
            When we create space for every communication style, we build more empathetic homes, classrooms, and communities.
          </p>
          <div className="itw-flow-nav itw-flow-nav-center">
            <a className="itw-cta itw-cta-dark" href="/assessments">Take an Assessment →</a>
            <a className="itw-cta itw-cta-line" href="/consult">Book a Consultation →</a>
          </div>
          <h3 className="itw-flow-h3">Explore More Experiences</h3>
          <div className="itw-flow-more">
            {more.map((m) => (
              <button
                type="button"
                key={m.key}
                className="itw-flow-more-card"
                data-m={m.key}
                onClick={() => onNavigate(m.key)}
              >
                <b>{m.name}</b>
                <span>{m.tag}</span>
                <i aria-hidden="true">→</i>
              </button>
            ))}
          </div>
          <div className="itw-flow-nav itw-flow-nav-center">
            <button type="button" className="itw-cta itw-cta-line" onClick={() => setStep("explain")}>Back</button>
            <button type="button" className="itw-cta itw-cta-line" onClick={onBack}>All experiences</button>
          </div>
        </div>
      )}
    </section>
  );
}


/* ================= DYSCALCULIA: Do the Math ================= */

const DYSCALC_STEPS = [
  { key: "instructions", label: "Instructions" },
  { key: "run_baseline", label: "Run 1 (Direct Count)" },
  { key: "unsupported_intro", label: "Scaling Brief" },
  { key: "run_unsupported", label: "Run 2 (Abstract Scaling)" },
  { key: "reflect", label: "Reflect & Compare" },
  { key: "support", label: "Support Experiment" },
  { key: "explain", label: "Understanding & Action" },
];

const DYSCALC_STEP_INDEX = {
  instructions: 0,
  run_baseline: 1,
  unsupported_intro: 2,
  run_unsupported: 3,
  reflect: 4,
  support: 5,
  run_supported: 5,
  explain: 6,
};

const DYSCALC_REFLECT_QS = [
  {
    q: "During the abstract scaling calculation, what did you observe?",
    options: [
      "Calculating 1.5x in working memory felt slippery without visual number anchors.",
      "I had to recalculate multiple times because digits didn't feel spatially grounded.",
      "The arithmetic took mental energy away from understanding the broader recipe.",
      "Having a concrete number line or block model made the proportional relation instantly clear.",
    ],
  },
];

const DYSCALC_SUPPORT_CHOICES = [
  {
    id: "numberline",
    title: "Visual Number Line & Interval Jump",
    subtitle: "Spatial quantity anchoring",
    desc: "Anchors proportional scaling on a physical visual number line so mental arithmetic is replaced by visual estimation.",
    tag: "Spatial Scaffolding",
    art: "support-dyscalc-numberline",
  },
  {
    id: "blocks",
    title: "Tactile Counter Blocks (CRA Model)",
    subtitle: "Concrete base-10 visual units",
    desc: "Uses the Concrete-Representational-Abstract framework: group 50g and 100g blocks visibly to reach the scaled amount.",
    tag: "Concrete Scaffolding",
    art: "support-dyscalc-blocks",
  },
  {
    id: "scaffold",
    title: "Step-by-Step Ratio Deconstruction",
    subtitle: "Base + Half = Target formula",
    desc: "Deconstructs 1.5x into two atomic operations: take the original base amount, then add half of it.",
    tag: "Cognitive Scaffolding",
    art: "support-dyscalc-scaffold",
  },
];

const SCATTERED_DOT_COORDS = [
  { x: 16, y: 28 },
  { x: 26, y: 68 },
  { x: 38, y: 22 },
  { x: 48, y: 58 },
  { x: 62, y: 32 },
  { x: 74, y: 72 },
  { x: 84, y: 26 },
  { x: 32, y: 82 },
  { x: 58, y: 18 },
  { x: 14, y: 62 },
  { x: 70, y: 52 },
  { x: 86, y: 64 },
  { x: 44, y: 42 },
]; // Exactly 13 scattered dots

const DYSCALC_RECIPE = [
  { id: "flour", label: "Flour", emoji: "🌾", base: 200, unit: "g", blockSize: 50 },
  { id: "milk", label: "Milk", emoji: "🥛", base: 120, unit: "ml", blockSize: 30 },
  { id: "sugar", label: "Sugar", emoji: "🍬", base: 60, unit: "g", blockSize: 15 },
];

function DyscalculiaSim({ mode = "baseline", supportType = "numberline", onComplete, onAbort }) {
  const { soundOn } = useContext(SettingsContext);
  const isBaseline = mode === "baseline";
  const isSupported = mode === "supported";

  const [countedDots, setCountedDots] = useState([]);
  const [solvedDots, setSolvedDots] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [errors, setErrors] = useState(0);

  // Recipe-scaling state (Run 2 + Run 3)
  const [answers, setAnswers] = useState({ flour: "", milk: "", sugar: "" });
  const [halves, setHalves] = useState({ flour: "", milk: "", sugar: "" });
  const [sliders, setSliders] = useState({ flour: 200, milk: 120, sugar: 60 });
  const [blocks, setBlocks] = useState({ flour: 4, milk: 4, sugar: 4 });
  const [wrongIds, setWrongIds] = useState([]);

  const startTimeRef = useRef(0);
  const timerRef = useRef(null);
  const doneTimeRef = useRef(0);
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    startTimeRef.current = performance.now();
    timerRef.current = setInterval(() => {
      setElapsed(parseFloat(((performance.now() - startTimeRef.current) / 1000).toFixed(1)));
    }, 100);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const stopClock = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
    doneTimeRef.current = parseFloat(((performance.now() - startTimeRef.current) / 1000).toFixed(1));
    setElapsed(doneTimeRef.current);
    return doneTimeRef.current;
  }, []);

  const finish = (extra = {}) => {
    const time = doneTimeRef.current || stopClock();
    onCompleteRef.current?.({ time, errors, calcErrors: errors, mode, ...extra });
  };

  /* ---------- Run 1: subitizing ---------- */
  const handleDotClick = (idx) => {
    if (soundOn) audio.cue("tap");
    setCountedDots((prev) => (prev.includes(idx) ? prev : [...prev, idx]));
  };

  const handleSubitizePick = (val) => {
    const correct = val === 13;
    if (soundOn) audio.cue(correct ? "tap" : "flicker");
    if (!correct) {
      setErrors((e) => e + 1);
      return;
    }
    stopClock();
    setSolvedDots(true);
  };

  /* ---------- Run 2 / Run 3: scale the recipe 4 → 6 servings (×1.5) ---------- */
  const readValue = (it) => {
    if (isSupported && supportType === "numberline") return sliders[it.id];
    if (isSupported && supportType === "blocks") return blocks[it.id] * it.blockSize;
    return answers[it.id] === "" ? NaN : Number(answers[it.id]);
  };

  const checkRecipe = () => {
    const wrong = DYSCALC_RECIPE.filter((it) => {
      if (isSupported && supportType === "scaffold" && Number(halves[it.id]) !== it.base / 2) return true;
      return readValue(it) !== it.base * 1.5;
    }).map((it) => it.id);

    if (wrong.length === 0) {
      if (soundOn) audio.cue("tap");
      finish();
      return;
    }
    if (soundOn) audio.cue("flicker");
    setErrors((e) => e + 1);
    setWrongIds(wrong);
  };

  const skipRecipe = () => {
    stopClock();
    finish({ skipped: true });
  };

  const setAnswer = (id, v) => {
    setAnswers((a) => ({ ...a, [id]: v.replace(/[^0-9.]/g, "") }));
    setWrongIds((w) => w.filter((x) => x !== id));
  };

  const heading = isBaseline
    ? { tag: "Run 1 • Quantity at a glance", title: "How many dots? Without counting." }
    : isSupported
    ? { tag: "Run 3 • Scaling with support", title: "Same recipe, now with a spatial anchor" }
    : { tag: "Run 2 • Scaling in your head", title: "Make the recipe for 6 people (×1.5)" };

  const supportLabel = DYSCALC_SUPPORT_CHOICES.find((s) => s.id === supportType)?.title;

  return (
    <div className="itw-dyscalc-arena" role="region" aria-label="Number sense simulation">
      <div className="itw-dyscalc-head">
        <div>
          <span className="itw-dyscalc-tag">{heading.tag}</span>
          <h3 className="itw-dyscalc-title">{heading.title}</h3>
        </div>
        <div className="itw-dyscalc-head-right">
          <span className="itw-dyscalc-clock">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
              <circle cx="12" cy="12" r="10" />
              <polyline points="12 6 12 12 16 14" />
            </svg>
            {elapsed.toFixed(1)}s
          </span>
          <button type="button" className="itw-pill-btn" onClick={onAbort}>Exit</button>
        </div>
      </div>

      {/* ============ RUN 1: dots, then reveal the ten-frame ============ */}
      {isBaseline && (
        <div className="itw-dyscalc-card">
          <p className="itw-dyscalc-lead">
            Most people sense small quantities instantly. With dyscalculia that &ldquo;number sense&rdquo; is weaker,
            so a scatter of dots has to be counted one by one. Try it: how many dots are in the cloud?
          </p>

          <div className="itw-scatter-cloud" title="Tap dots to keep track while you count">
            {SCATTERED_DOT_COORDS.map((dot, idx) => (
              <button
                key={idx}
                type="button"
                className={`itw-scatter-dot${countedDots.includes(idx) ? " itw-counted" : ""}`}
                style={{ left: `${dot.x}%`, top: `${dot.y}%` }}
                onClick={() => handleDotClick(idx)}
                aria-label={`Dot ${idx + 1}`}
                disabled={solvedDots}
              />
            ))}
          </div>

          <div className="itw-dyscalc-tally">
            <span>Tapped so far: <b>{countedDots.length}</b></span>
            <button type="button" className="itw-pill-btn" onClick={() => setCountedDots([])} disabled={solvedDots}>
              Reset taps
            </button>
          </div>

          {!solvedDots ? (
            <div className="itw-dyscalc-answer">
              <div className="itw-dyscalc-q">How many dots are there?</div>
              <div className="itw-dyscalc-picks">
                {[11, 13, 15].map((val) => (
                  <button key={val} type="button" className="itw-dyscalc-pick" onClick={() => handleSubitizePick(val)}>
                    {val}
                  </button>
                ))}
              </div>
              {errors > 0 && (
                <div className="itw-dyscalc-warn" role="status">
                  Not quite. Tap each dot once as you count, then try again.
                </div>
              )}
            </div>
          ) : (
            <div className="itw-dyscalc-reveal">
              <div className="itw-dyscalc-reveal-title">Yes, 13. Now see the same 13 in a ten-frame:</div>
              <div className="itw-tenframe-container">
                {[0, 1].map((fIdx) => {
                  const dots = Math.min(10, 13 - fIdx * 10);
                  return (
                    <div key={fIdx} className="itw-tenframe-box">
                      <div className="itw-tenframe-label">Frame {fIdx + 1} ({dots}/10)</div>
                      <div className="itw-tenframe-grid" style={{ margin: 0 }}>
                        {Array.from({ length: 10 }).map((_, cIdx) => (
                          <div key={cIdx} className="itw-tenframe-cell">
                            {cIdx < dots && <span className="itw-tenframe-dot" />}
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
              <p className="itw-dyscalc-lead" style={{ textAlign: "center", margin: "12px 0 0" }}>
                One full frame (10) plus 3 more = <b>13</b>. Structure lets you <i>see</i> the number instead of counting it.
              </p>
              <div style={{ textAlign: "center", marginTop: 16 }}>
                <button type="button" className="itw-cta itw-cta-dark" onClick={() => finish()}>
                  Continue to Run 2 →
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ============ RUN 2 + RUN 3: recipe scaling ============ */}
      {!isBaseline && (
        <div className="itw-dyscalc-card">
          <p className="itw-dyscalc-lead">
            <b>Cardamom cookies</b> serve 4. Two guests arrived, so make enough for <b>6</b> (that is 1.5× every amount).
            {isSupported
              ? <> Support in use: <b>{supportLabel}</b>.</>
              : <> No calculator, no paper, no number line. Just your head.</>}
          </p>

          <div className="itw-recipe-grid">
            {DYSCALC_RECIPE.map((it) => {
              const bad = wrongIds.includes(it.id);
              return (
                <div key={it.id} className={`itw-recipe-row${bad ? " itw-bad" : ""}`}>
                  <div className="itw-recipe-label">
                    <span aria-hidden="true">{it.emoji}</span>
                    <b>{it.label}</b>
                    <span className="itw-recipe-base">{it.base} {it.unit} for 4</span>
                  </div>

                  {/* Run 2: plain answer box */}
                  {(!isSupported || supportType === "scaffold") && (
                    <div className="itw-recipe-entry">
                      {isSupported && supportType === "scaffold" && (
                        <div className="itw-recipe-steps">
                          <div>Step 1 · Start from the base: <b>{it.base} {it.unit}</b></div>
                          <label>
                            Step 2 · Half of {it.base} is
                            <input
                              className="itw-recipe-input itw-small"
                              inputMode="decimal"
                              value={halves[it.id]}
                              onChange={(e) => {
                                setHalves((h) => ({ ...h, [it.id]: e.target.value.replace(/[^0-9.]/g, "") }));
                                setWrongIds((w) => w.filter((x) => x !== it.id));
                              }}
                              aria-label={`Half of ${it.base} ${it.unit} of ${it.label}`}
                            />
                          </label>
                          <div>Step 3 · {it.base} + half =</div>
                        </div>
                      )}
                      <span className="itw-recipe-times">{isSupported ? "" : "× 1.5 ="}</span>
                      <input
                        className="itw-recipe-input"
                        inputMode="decimal"
                        placeholder="?"
                        value={answers[it.id]}
                        onChange={(e) => setAnswer(it.id, e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && checkRecipe()}
                        aria-label={`Amount of ${it.label} for 6 servings`}
                      />
                      <span className="itw-recipe-unit">{it.unit}</span>
                    </div>
                  )}

                  {/* Run 3 · number line */}
                  {isSupported && supportType === "numberline" && (
                    <div className="itw-recipe-numline">
                      <div className="itw-recipe-numline-read">
                        <b>{sliders[it.id]}</b> {it.unit}
                      </div>
                      <input
                        type="range"
                        className="itw-recipe-range"
                        min={0}
                        max={it.base * 2}
                        step={5}
                        value={sliders[it.id]}
                        onChange={(e) => {
                          setSliders((s) => ({ ...s, [it.id]: Number(e.target.value) }));
                          setWrongIds((w) => w.filter((x) => x !== it.id));
                        }}
                        aria-label={`Slide to 1.5 times ${it.base} ${it.unit} of ${it.label}`}
                      />
                      <div className="itw-recipe-ticks" aria-hidden="true">
                        <span style={{ left: "0%" }}>0</span>
                        <span style={{ left: "50%" }} className="itw-tick-key">{it.base}<i>×1</i></span>
                        <span style={{ left: "75%" }} className="itw-tick-mid"><i>halfway to ×2</i></span>
                        <span style={{ left: "100%" }} className="itw-tick-key">{it.base * 2}<i>×2</i></span>
                      </div>
                    </div>
                  )}

                  {/* Run 3 · concrete blocks */}
                  {isSupported && supportType === "blocks" && (
                    <div className="itw-recipe-blocks">
                      <div className="itw-block-row">
                        {Array.from({ length: 8 }).map((_, i) => (
                          <button
                            key={i}
                            type="button"
                            className={`itw-block${i < blocks[it.id] ? " itw-on" : ""}${i < 4 ? " itw-base" : ""}`}
                            onClick={() => {
                              setBlocks((b) => ({ ...b, [it.id]: i + 1 === b[it.id] ? i : i + 1 }));
                              setWrongIds((w) => w.filter((x) => x !== it.id));
                            }}
                            aria-label={`Set ${it.label} to ${i + 1} blocks`}
                          />
                        ))}
                      </div>
                      <div className="itw-block-sum">
                        {blocks[it.id]} blocks × {it.blockSize} {it.unit} = <b>{blocks[it.id] * it.blockSize} {it.unit}</b>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {isSupported && supportType === "blocks" && (
            <p className="itw-dyscalc-hint">
              The first 4 blocks (dark outline) are the original recipe. Tap blocks to build the amount for 6 servings.
            </p>
          )}

          <div className="itw-dyscalc-actions">
            <button type="button" className="itw-cta itw-cta-dark" onClick={checkRecipe}>
              Check my amounts
            </button>
            {errors >= 3 && (
              <button type="button" className="itw-cta itw-cta-line" onClick={skipRecipe}>
                I would reach for a calculator here →
              </button>
            )}
          </div>

          {errors > 0 && (
            <div className="itw-dyscalc-warn" role="status">
              {wrongIds.length > 0
                ? `Check ${wrongIds.map((id) => DYSCALC_RECIPE.find((r) => r.id === id).label.toLowerCase()).join(" and ")} again. Attempts so far: ${errors}.`
                : `Attempts so far: ${errors}.`}
            </div>
          )}
        </div>
      )}

      <div className="itw-dyscalc-foot">
        {isBaseline
          ? "Unstructured dots demand one-by-one counting. That is what abstract numbers can feel like in dyscalculia."
          : isSupported
          ? "A spatial or concrete model turns an abstract calculation into something you can see and move."
          : "Holding 1.5× of three amounts in working memory is slow and error-prone without anything to anchor it."}
      </div>
    </div>
  );
}

function DyscalculiaModule({ onBack, onNavigate }) {
  const [step, setStep] = useState("intro");
  const [results, setResults] = useState({ baseline: null, unsupported: null, supported: null });
  const [chosenSupport, setChosenSupport] = useState("numberline");
  const [reflectionAnswers, setReflectionAnswers] = useState([null]);

  const stepIndex = DYSCALC_STEP_INDEX[step];
  const more = MODULES.filter((m) => m.key !== "dyscalculia");

  const handleBaselineComplete = (data) => {
    setResults((prev) => ({ ...prev, baseline: data }));
    setStep("unsupported_intro");
  };

  const handleUnsupportedComplete = (data) => {
    setResults((prev) => ({ ...prev, unsupported: data }));
    setStep("reflect");
  };

  const handleSupportedComplete = (data) => {
    setResults((prev) => ({ ...prev, supported: data }));
    setStep("explain");
  };

  return (
    <section className="itw-view itw-module itw-flow" data-accent="dyscalculia">
      <FlowCrumbs name="Dyscalculia" onBack={onBack} />
      {stepIndex !== undefined && <FlowStepper steps={DYSCALC_STEPS} current={stepIndex} />}

      {step === "intro" && (
        <div className="itw-flow-page itw-flow-intro" key="intro">
          <div>
            <h2 className="itw-flow-title">Dyscalculia</h2>
            <div className="itw-flow-sub">Do the Math</div>
            <p className="itw-flow-lead">
              Numbers are not just abstract symbols on a page; in daily life, they represent spatial distances, time intervals,
              and physical quantities. For individuals with dyscalculia, holding mental numbers without concrete spatial anchors
              creates intense cognitive fatigue, turning everyday cooking, budgeting, or time-tracking into an uphill struggle.
            </p>
            <ul className="itw-flow-meta">
              <li><span aria-hidden="true">•</span> Takes 2–3 minutes</li>
              <li><span aria-hidden="true">🔢</span> Everyday recipe scaling task</li>
              <li><span aria-hidden="true">•</span> Empathy exercise, not a diagnostic test</li>
            </ul>
            <button type="button" className="itw-cta itw-cta-dark" onClick={() => setStep("instructions")}>
              Start the Experience →
            </button>
          </div>
          <IntroVignette moduleKey="dyscalculia" />
        </div>
      )}

      {step === "instructions" && (
        <div className="itw-flow-page itw-flow-narrow" key="instructions">
          <div className="itw-scene-plate">
            <Illustration artKey="dyscalculia-environment" width={1200} height={672} className="itw-scene-plate-img" />
            <div className="itw-scene-plate-overlay">
              <span className="itw-scene-tag">📍 Setting • Kitchen & Math Resource Table</span>
              <p className="itw-scene-caption">Measuring ingredients, counting ratios, and scaling recipes: when numbers lack spatial anchors, physical manipulatives bring clarity.</p>
            </div>
          </div>
          <h2 className="itw-flow-title itw-center">Before you begin Run 1</h2>
          <p className="itw-flow-lead itw-center">
            You are measuring ingredients for traditional cardamom cookies.
          </p>
          <ul className="itw-flow-list">
            <li><span aria-hidden="true">•</span> Run 1: a quick-glance quantity check. Can you tell how many dots there are without counting?</li>
            <li><span aria-hidden="true">•</span> Run 2: scale the cookie recipe from 4 to 6 servings (1.5×) in your head, with no aids.</li>
            <li><span aria-hidden="true">•</span> Run 3: redo the same scaling with a visual or concrete support, and compare how it feels.</li>
          </ul>
          <div className="itw-flow-nav">
            <button type="button" className="itw-cta itw-cta-line" onClick={() => setStep("intro")}>Back</button>
            <button type="button" className="itw-cta itw-cta-dark" onClick={() => setStep("run_baseline")}>
              Start Run 1 (Direct Count) →
            </button>
          </div>
        </div>
      )}

      {step === "run_baseline" && (
        <div className="itw-flow-page" key="run_baseline">
          <div className="itw-flow-readtop">
            <h2 className="itw-flow-title">Run 1: Quantity at a Glance</h2>
            <p className="itw-flow-lead" style={{ margin: 0 }}>Look at the dots and work out how many there are. Then see how structure changes it.</p>
          </div>
          <DyscalculiaSim mode="baseline" onComplete={handleBaselineComplete} onAbort={() => setStep("instructions")} />
        </div>
      )}

      {step === "unsupported_intro" && (
        <div className="itw-flow-page itw-flow-narrow" key="unsupported_intro">
          <Illustration
            artKey="dyscalculia-run-brief"
            width={1200}
            height={672}
            className="itw-art-run-brief"
            alt="Kitchen table with recipe card, measuring spoons, and mixing bowls presenting a mental arithmetic scaling challenge"
          />
          <h2 className="itw-flow-title itw-center">Now, Run 2: Scaling by 1.5×</h2>
          <p className="itw-flow-lead itw-center">
            Two extra guests have joined! You must now scale the recipe from 4 servings to 6 servings (a 1.5× multiplier).
          </p>
          <ul className="itw-flow-list">
            <li><span aria-hidden="true">•</span> Work out 1.5× for 200g flour, 120ml milk, and 60g sugar, then type each amount.</li>
            <li><span aria-hidden="true">•</span> Notice how holding mental arithmetic calculations without visual models strains working memory.</li>
          </ul>
          <div className="itw-flow-nav">
            <button type="button" className="itw-cta itw-cta-line" onClick={() => setStep("run_baseline")}>Back to Run 1</button>
            <button type="button" className="itw-cta itw-cta-dark" onClick={() => setStep("run_unsupported")}>
              Start Run 2 (Abstract Scaling) →
            </button>
          </div>
        </div>
      )}

      {step === "run_unsupported" && (
        <div className="itw-flow-page" key="run_unsupported">
          <div className="itw-flow-readtop">
            <h2 className="itw-flow-title">Run 2: Abstract Mental Calculation</h2>
            <p className="itw-flow-lead" style={{ margin: 0 }}>Scale each ingredient by 1.5× without any visual aid, then check your amounts.</p>
          </div>
          <DyscalculiaSim mode="unsupported" onComplete={handleUnsupportedComplete} onAbort={() => setStep("unsupported_intro")} />
        </div>
      )}

      {step === "reflect" && (
        <div className="itw-flow-page itw-flow-narrow" key="reflect">
          <h2 className="itw-flow-title itw-center">What did you observe about mathematical working memory?</h2>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: 16,
              margin: "24px 0",
              background: "var(--itw-panel)",
              padding: 20,
              borderRadius: 20,
              border: "1px solid var(--itw-border)",
            }}
          >
            <div style={{ textAlign: "center", padding: 12 }}>
              <div style={{ fontSize: 13, textTransform: "uppercase", color: "var(--itw-muted)", fontWeight: 700 }}>
                Run 1 (Quantity glance)
              </div>
              <div style={{ fontSize: 32, fontWeight: 900, color: "var(--itw-text)", margin: "8px 0" }}>
                {results.baseline ? `${results.baseline.time.toFixed(1)}s` : "—"}
              </div>
              <div style={{ fontSize: 13, color: "var(--itw-muted)" }}>
                {results.baseline ? `${results.baseline.errors} wrong guess${results.baseline.errors === 1 ? "" : "es"}` : "—"}
              </div>
            </div>
            <div style={{ textAlign: "center", padding: 12, borderLeft: "1px solid var(--itw-border)" }}>
              <div style={{ fontSize: 13, textTransform: "uppercase", color: "var(--itw-dyscalculia)", fontWeight: 700 }}>
                Run 2 (Mental Scaling)
              </div>
              <div style={{ fontSize: 32, fontWeight: 900, color: "var(--itw-dyscalculia)", margin: "8px 0" }}>
                {results.unsupported ? `${results.unsupported.time.toFixed(1)}s` : "—"}
              </div>
              <div style={{ fontSize: 13, color: "var(--itw-muted)" }}>
                {results.unsupported
                  ? `${results.unsupported.calcErrors} wrong attempt${results.unsupported.calcErrors === 1 ? "" : "s"}${results.unsupported.skipped ? " (moved on)" : ""}`
                  : "—"}
              </div>
            </div>
          </div>

          <p className="itw-flow-lead" style={{ fontSize: 16, lineHeight: 1.6 }}>
            {results.baseline && results.unsupported && results.unsupported.time > results.baseline.time
              ? `In this round, calculating proportions in working memory changed your task time by ${(results.unsupported.time - results.baseline.time).toFixed(1)} seconds. When mathematical concepts lack a spatial visual representation, everyday conversions require significant mental strain. This task observes visual scaffolding in arithmetic, not diagnostic math ability.`
              : "In this round, calculating proportions in working memory required additional mental effort. When mathematical concepts lack a spatial visual representation, everyday conversions require significant mental strain. This task observes visual scaffolding in arithmetic, not diagnostic math ability."}
          </p>

          <FlowQuestions
            questions={DYSCALC_REFLECT_QS}
            answers={reflectionAnswers}
            onPick={(qi, oi) => {
              setReflectionAnswers((prev) => {
                const next = [...prev];
                next[qi] = oi;
                return next;
              });
            }}
          />

          <div className="itw-flow-nav" style={{ marginTop: 24 }}>
            <button type="button" className="itw-cta itw-cta-line" onClick={() => setStep("run_unsupported")}>
              Re-run Task
            </button>
            <button type="button" className="itw-cta itw-cta-dark" onClick={() => setStep("support")}>
              Try a Visual Accommodation →
            </button>
          </div>
        </div>
      )}

      {step === "support" && (
        <div className="itw-flow-page itw-flow-narrow" key="support">
          <h2 className="itw-flow-title itw-center">Ground numbers spatially: Choose a support</h2>
          <p className="itw-flow-lead itw-center">
            Children with dyscalculia benefit enormously from multi-sensory, spatial representations of quantity. Choose an environmental scaffold below:
          </p>
          <div style={{ display: "grid", gap: 14, margin: "24px 0" }}>
            {DYSCALC_SUPPORT_CHOICES.map((s) => (
              <label
                key={s.id}
                style={{
                  display: "block",
                  padding: "16px 20px",
                  borderRadius: 18,
                  border: `2px solid ${chosenSupport === s.id ? "var(--itw-dyscalculia)" : "var(--itw-border)"}`,
                  background: chosenSupport === s.id ? "rgba(29, 133, 133, 0.08)" : "var(--itw-panel)",
                  cursor: "pointer",
                  transition: "all 0.2s ease",
                }}
              >
                <div className="itw-support-card-content">
                  {s.art && (
                    <Illustration
                      artKey={s.art}
                      width={72}
                      height={72}
                      className="itw-support-thumb"
                      decorative
                    />
                  )}
                  <div className="itw-support-card-text">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                      <div style={{ fontWeight: 800, fontSize: 17, color: "var(--itw-text)" }}>{s.title}</div>
                      <span
                        style={{
                          fontSize: 11,
                          textTransform: "uppercase",
                          fontWeight: 800,
                          letterSpacing: "0.06em",
                          padding: "3px 10px",
                          borderRadius: 99,
                          background: "var(--itw-panel-2)",
                          color: "var(--itw-muted)",
                        }}
                      >
                        {s.tag}
                      </span>
                    </div>
                    {s.subtitle && <div style={{ fontSize: 13, fontWeight: 700, color: "var(--itw-muted)", marginBottom: 4 }}>{s.subtitle}</div>}
                    <div style={{ fontSize: 14, color: "var(--itw-muted)", lineHeight: 1.5 }}>{s.desc}</div>
                  </div>
                </div>
                <input
                  type="radio"
                  name="dyscalc-support"
                  value={s.id}
                  checked={chosenSupport === s.id}
                  onChange={() => setChosenSupport(s.id)}
                  style={{ display: "none" }}
                />
              </label>
            ))}
          </div>
          <div className="itw-flow-nav">
            <button type="button" className="itw-cta itw-cta-line" onClick={() => setStep("reflect")}>Back</button>
            <button type="button" className="itw-cta itw-cta-dark" onClick={() => setStep("run_supported")}>
              Run with Support →
            </button>
          </div>
        </div>
      )}

      {step === "run_supported" && (
        <div className="itw-flow-page" key="run_supported">
          <div className="itw-flow-readtop">
            <h2 className="itw-flow-title">Run 3: Supported by {DYSCALC_SUPPORT_CHOICES.find((s) => s.id === chosenSupport)?.title}</h2>
            <p className="itw-flow-lead" style={{ margin: 0 }}>
              {chosenSupport === "numberline" && "A marked visual number line anchors spatial intervals so you don't have to calculate in the dark."}
              {chosenSupport === "blocks" && "Concrete 50g block units make quantities tactile and visible."}
              {chosenSupport === "scaffold" && "Ratio deconstruction scaffolds operations into clear one-step additions."}
            </p>
          </div>
          <DyscalculiaSim
            mode="supported"
            supportType={chosenSupport}
            onComplete={handleSupportedComplete}
            onAbort={() => setStep("support")}
          />
        </div>
      )}

      {step === "explain" && (
        <div className="itw-flow-page itw-flow-narrow" key="explain">
          <Illustration
            artKey="dyscalculia-what-helps"
            width={1200}
            height={672}
            className="itw-art-what-helps"
            alt="Student and teacher exploring fractions and proportions together with tactile counter blocks and a visual number line"
          />
          <h2 className="itw-flow-title itw-center">What this means in everyday life</h2>
          <p className="itw-flow-lead itw-center">
            {results.supported && results.unsupported
              ? `Supported time was ${results.supported.time.toFixed(1)}s (versus ${results.unsupported.time.toFixed(1)}s when unsupported). Spatial tools transform abstract numbers into intuitive concepts.`
              : "Visual and concrete tools transform abstract numerical calculations into intuitive concepts."}
          </p>

          <div className="itw-flow-explain" style={{ margin: "24px 0" }}>
            <h3 style={{ fontSize: 18, fontWeight: 800, marginBottom: 8, color: "var(--itw-text)" }}>
              Understanding Numerical Cognition
            </h3>
            <p style={{ fontSize: 15, lineHeight: 1.6, color: "var(--itw-text)", marginBottom: 16 }}>
              Dyscalculia is a specific learning difference that affects the brain's intraparietal sulcus, which is responsible
              for foundational number sense — our intuitive ability to gauge "how many" without counting (subitizing) and
              spatially map magnitudes along a mental number line.
            </p>
            <p style={{ fontSize: 15, lineHeight: 1.6, color: "var(--itw-text)" }}>
              Children with dyscalculia do not struggle because they are careless; they struggle because their brains translate
              digits into quantities differently. Providing graph paper, visual number lines, measuring manipulatives, and
              calculators allows them to demonstrate their strong conceptual reasoning.
            </p>
          </div>

          <div style={{ margin: "28px 0" }}>
            <div className="itw-block-label" style={{ marginBottom: 12 }}>Indian Prevalence &amp; Research Context</div>
            <FactsGrid
              facts={[
                {
                  num: "~8% (All SLDs)",
                  label: "pooled prevalence of Specific Learning Disorders (SLDs) overall across Indian school-aged cohorts (Scaria et al., 2023; 95% CI: 4%–11%), encompassing reading, writing, and mathematics, with dyscalculia specifically estimated at 3%–6% within clinical sub-analyses",
                  src: "Scaria, Bhaskaran & George (2023), Indian Systematic Review & Meta-Analysis of SLDs",
                },
                {
                  num: "Foundational",
                  label: "Developmental dyscalculia reflects a core neurocognitive difference in basic number representation, not general intelligence",
                  src: "Butterworth (2010), Developmental Dyscalculia and Foundational Number Modules",
                },
                {
                  num: "CRA Framework",
                  label: "Concrete-Representational-Abstract instructional scaffolding significantly boosts arithmetic fluency and conceptual transfer",
                  src: "Indian Academy of Pediatrics (IAP) Guidelines on Learning Disorders",
                },
              ]}
              note="Dyscalculia is an innate difference in numerical magnitude processing. In Indian academic settings, allowing calculators for higher-order science and using concrete manipulatives helps children excel without unnecessary computational stress."
              onComplete={() => {}}
            />
          </div>

          <div style={{ margin: "32px 0" }}>
            <h3 style={{ fontSize: 20, fontWeight: 800, marginBottom: 14, color: "var(--itw-text)" }}>
              Actionable Strategies That Help
            </h3>
            <StrategyTabs
              home={[
                "Use concrete measuring cups and physical coins during cooking and shopping to anchor quantities in physical space.",
                "Provide visual analog clocks with color-coded intervals rather than purely digital numbers.",
                "Encourage finger-counting and tactile counters without stigma — they serve as essential external working memory.",
                "Break multi-step maths homework into one problem per page to eliminate visual crowding.",
              ]}
              classroom={[
                "Provide grid or graph paper during arithmetic tasks to assist spatial column and decimal alignment.",
                "Permit the use of visual number lines and multiplication matrices during assessments.",
                "Separate grading of conceptual mathematical reasoning from raw mental arithmetic accuracy.",
                "Adopt the Concrete-Representational-Abstract (CRA) teaching progression across maths concepts.",
              ]}
            />
          </div>

          <div className="itw-flow-nav" style={{ marginTop: 32 }}>
            <button type="button" className="itw-cta itw-cta-line" onClick={() => setStep("instructions")}>
              Try Dyscalculia flow again
            </button>
            <button type="button" className="itw-cta itw-cta-dark" onClick={() => setStep("next")}>
              Next Steps →
            </button>
          </div>
          <HelpFooter />
        </div>
      )}

      {step === "next" && (
        <div className="itw-flow-page itw-flow-narrow" key="next">
          <h2 className="itw-flow-title itw-center">Numbers make sense with the right tools</h2>
          <p className="itw-flow-lead itw-center">
            When we replace abstract mental burdens with spatial and concrete representations, every learner can develop mathematical confidence.
          </p>
          <div className="itw-flow-nav itw-flow-nav-center">
            <a className="itw-cta itw-cta-dark" href="/assessments">Take an Assessment →</a>
            <a className="itw-cta itw-cta-line" href="/consult">Book a Consultation →</a>
          </div>
          <h3 className="itw-flow-h3">Explore More Experiences</h3>
          <div className="itw-flow-more">
            {more.map((m) => (
              <button
                type="button"
                key={m.key}
                className="itw-flow-more-card"
                data-m={m.key}
                onClick={() => onNavigate(m.key)}
              >
                <b>{m.name}</b>
                <span>{m.tag}</span>
                <i aria-hidden="true">→</i>
              </button>
            ))}
          </div>
          <div className="itw-flow-nav itw-flow-nav-center">
            <button type="button" className="itw-cta itw-cta-line" onClick={() => setStep("explain")}>Back</button>
            <button type="button" className="itw-cta itw-cta-line" onClick={onBack}>All experiences</button>
          </div>
        </div>
      )}
    </section>
  );
}

/* ================= DYSGRAPHIA: Write It Down ================= */

const DYSGRAPH_STEPS = [
  { key: "instructions", label: "Instructions" },
  { key: "run_baseline", label: "Run 1 (Mental Clarity)" },
  { key: "unsupported_intro", label: "Transcription Brief" },
  { key: "run_unsupported", label: "Run 2 (Motor Bottleneck)" },
  { key: "reflect", label: "Reflect & Compare" },
  { key: "support", label: "Support Experiment" },
  { key: "explain", label: "Understanding & Action" },
];

const DYSGRAPH_STEP_INDEX = {
  instructions: 0,
  run_baseline: 1,
  unsupported_intro: 2,
  run_unsupported: 3,
  reflect: 4,
  support: 5,
  run_supported: 5,
  explain: 6,
};

const DYSGRAPH_REFLECT_QS = [
  {
    q: "During the manual transcription run, where did you notice the disconnect?",
    options: [
      "I knew the exact sentence in my head, but manual word transcription felt slow and fragmented.",
      "The physical effort of transcribing text drained cognitive energy away from the science ideas.",
      "Manual transcription demands competed directly with the working memory needed for formulating academic thoughts.",
      "Switching to voice dictation or structured concept blocks let my ideas flow directly onto the page.",
    ],
  },
];

const DYSGRAPH_SUPPORT_CHOICES = [
  {
    id: "dictation",
    title: "Voice Dictation / Speech-to-Text",
    subtitle: "Bypasses motor transcription entirely",
    desc: "Speak your thoughts aloud; speech recognition software converts your spoken ideas into clean text with zero physical motor strain.",
    tag: "Motor Bypass Accommodation",
    art: "support-dysgraph-dictation",
  },
  {
    id: "wordbank",
    title: "Structured Concept & Sentence Bank",
    subtitle: "One-click phrase assembly",
    desc: "Scaffolds transcription by allowing the learner to tap core academic phrases to construct coherent syntax with 80% fewer motor actions.",
    tag: "Executive Scaffolding",
    art: "support-dysgraph-wordbank",
  },
  {
    id: "predictive",
    title: "Keyboard Assist with Word Prediction",
    subtitle: "Predictive academic autocomplete",
    desc: "Predicts multi-syllable scientific words after 1–2 letters, eliminating manual handwriting fatigue.",
    tag: "Assistive Technology",
    art: "support-dysgraph-predictive",
  },
];

const DYSGRAPH_TARGET_WORDS = ["Plants", "absorb", "sunlight", "to", "produce", "glucose", "releasing", "oxygen"];

function DysgraphiaSim({ mode = "baseline", supportType = "dictation", onComplete, onAbort }) {
  const { soundOn } = useContext(SettingsContext);
  const [writtenLetters, setWrittenLetters] = useState([]);
  const [motorFatigue, setMotorFatigue] = useState(0);
  const [simplifiedText, setSimplifiedText] = useState("");
  const [usedVoice, setUsedVoice] = useState(false);
  const [usedTiles, setUsedTiles] = useState([]);
  const [elapsed, setElapsed] = useState(0);
  const [running, setRunning] = useState(true);

  const startTimeRef = useRef(0);
  const timerRef = useRef(null);
  const dictateTimerRef = useRef(null);
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    startTimeRef.current = performance.now();
    timerRef.current = setInterval(() => {
      setElapsed(parseFloat(((performance.now() - startTimeRef.current) / 1000).toFixed(1)));
    }, 100);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (dictateTimerRef.current) clearTimeout(dictateTimerRef.current);
    };
  }, []);

  const MIND_THOUGHT =
    "The mangrove root network traps river sediment, preventing shoreline erosion while nurturing juvenile marine species.";
  // Copy the exact sentence shown in "the idea in your mind" so the task is consistent.
  const TARGET_LETTERS = MIND_THOUGHT.split("");
  const CONCEPT_TILES = [
    "Mangrove root network",
    "Traps river sediment",
    "Prevents shoreline erosion",
    "Nurtures marine juveniles",
  ];

  const handleWriteStroke = (letter) => {
    if (soundOn) audio.cue("tap");
    const nextLetters = [...writtenLetters, letter];
    setWrittenLetters(nextLetters);
    const newFatigue = Math.min(100, motorFatigue + 8);
    setMotorFatigue(newFatigue);

    // If fatigue gets very high, working memory is taxed and the student is forced to simplify!
    if (newFatigue >= 64 && !simplifiedText) {
      setSimplifiedText("Roots trap dirt.");
      if (soundOn) audio.cue("flicker");
    }

    if (nextLetters.length >= TARGET_LETTERS.length || newFatigue >= 96) {
      finishSim("manual", nextLetters.length, newFatigue);
    }
  };

  const handleWordBankClick = (tileText, tileIdx) => {
    if (usedTiles.includes(tileIdx)) return;
    if (soundOn) audio.cue("tap");
    const phrase = writtenLetters.length === 0 ? tileText : ` ${tileText}`;
    const nextLetters = [...writtenLetters, ...phrase.split("")];
    const nextUsed = [...usedTiles, tileIdx];
    setWrittenLetters(nextLetters);
    setUsedTiles(nextUsed);
    // Done once every concept card has been placed (each can be used once).
    if (nextUsed.length >= CONCEPT_TILES.length) {
      finishSim("wordbank", nextLetters.length, 12);
    }
  };

  const handleDictateVoice = () => {
    if (soundOn) {
      audio.cue("slam");
      speakText(MIND_THOUGHT, { rate: 0.95, volume: 0.95 });
    }
    setUsedVoice(true);
    setWrittenLetters(MIND_THOUGHT.split(""));
    setMotorFatigue(0);

    if (dictateTimerRef.current) clearTimeout(dictateTimerRef.current);
    dictateTimerRef.current = setTimeout(() => {
      finishSim("dictation", MIND_THOUGHT.length, 0);
    }, 1200);
  };

  const finishSim = (method, charCount, fatigue) => {
    if (timerRef.current) clearInterval(timerRef.current);
    setRunning(false);
    const finalTime = elapsed > 0 ? elapsed : 0.1;
    onCompleteRef.current?.({
      time: finalTime,
      method,
      charCount,
      motorFatigue: fatigue,
      wasSimplified: Boolean(simplifiedText),
    });
  };

  return (
    <div className="itw-dysgraph-canvas" role="region" aria-label="Transcription Mechanics Simulation">
      {/* Top Status Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <div>
          <span style={{ fontSize: 11, fontWeight: 800, textTransform: "uppercase", color: "var(--itw-dysgraphia)", letterSpacing: "0.08em" }}>
            {mode === "baseline" ? "Run 1 (Manual Graphomotor Transcription Bottleneck)" : "Run 2 (Supported Expression)"}
          </span>
          <h3 style={{ fontSize: 20, fontWeight: 800, color: "var(--itw-text)", margin: "4px 0" }}>
            Science Notebook: Coastal Ecology Hypothesis
          </h3>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <span style={{ fontSize: 14, fontFamily: "var(--font-mono)", fontWeight: 700, color: "var(--itw-muted)", display: "flex", alignItems: "center", gap: 6 }}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <circle cx="12" cy="12" r="10" />
              <polyline points="12 6 12 12 16 14" />
            </svg>
            {elapsed.toFixed(1)}s
          </span>
          <button type="button" className="itw-pill-btn" onClick={onAbort}>Exit</button>
        </div>
      </div>

      {/* The Crucial Contrast Split: Mind vs Paper */}
      <div className="itw-dysgraph-split">
        {/* Mind Box: Eloquent, rich, advanced biology */}
        <div className="itw-mind-panel">
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--itw-dysgraphia)" strokeWidth="2.5">
              <path d="M12 2a8 8 0 0 0-8 8c0 3 2 5.5 4 7v3h8v-3c2-1.5 4-4 4-7a8 8 0 0 0-8-8z" />
            </svg>
            <span style={{ fontSize: 12, fontWeight: 800, textTransform: "uppercase", color: "var(--itw-dysgraphia)", letterSpacing: "0.06em" }}>
              The Idea in Your Mind (Oral / Conceptual Mastery)
            </span>
          </div>
          <p style={{ fontSize: 16, fontWeight: 700, lineHeight: 1.6, color: "var(--itw-text)", margin: 0 }}>
            &ldquo;{MIND_THOUGHT}&rdquo;
          </p>
          <div style={{ fontSize: 12, color: "var(--itw-muted)", marginTop: 10 }}>
            Conceptual depth: Advanced • Academic vocabulary: Rich • Formulation time: &lt;1.5s
          </div>
        </div>

        {/* Paper Box: The manual transcription friction */}
        <div className="itw-notebook-lined">
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z" />
            </svg>
            <span style={{ fontSize: 12, fontWeight: 800, textTransform: "uppercase", color: "var(--itw-muted)", letterSpacing: "0.06em" }}>
              The Ruled School Notebook Page (Graphomotor Output)
            </span>
          </div>

          <div style={{ minHeight: 64, fontSize: 17, fontFamily: "var(--font-mono)", fontWeight: 700, color: "var(--itw-text)", borderBottom: "2px solid #d4c8ad", paddingBottom: 6 }}>
            {writtenLetters.length === 0 ? (
              <span style={{ color: "var(--itw-muted)", fontStyle: "italic", fontSize: 14 }}>
                {mode === "supported" ? "Choose voice dictation or concept cards below..." : "Form letters below to manually transcribe..."}
              </span>
            ) : (
              writtenLetters.join("")
            )}
          </div>

          {simplifiedText && (
            <div style={{ marginTop: 12, padding: "8px 12px", borderRadius: 10, background: "rgba(217, 56, 30, 0.12)", color: "#b3240e", fontSize: 13, fontWeight: 700, border: "1px solid rgba(217, 56, 30, 0.3)" }}>
              ⚠️ Working memory overloaded by hand cramping: The brilliant biology hypothesis is abandoned. The student settles for: &ldquo;{simplifiedText}&rdquo;
            </div>
          )}
        </div>
      </div>

      {/* Hand Muscle Fatigue & Motor Load Meter */}
      <div className="itw-fatigue-meter">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
          <span style={{ fontSize: 12, fontWeight: 800, textTransform: "uppercase", color: motorFatigue > 60 ? "#d9381e" : "var(--itw-dysgraphia)", display: "flex", alignItems: "center", gap: 6 }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
            </svg>
            Fine-Motor Hand Strain &amp; Cognitive Load: {motorFatigue}%
          </span>
          <span style={{ fontSize: 12, color: "var(--itw-muted)" }}>
            {motorFatigue > 60 ? "High Hand Fatigue & Working Memory Choke" : "Normal"}
          </span>
        </div>
        <div className="itw-meter-bar">
          <div
            className="itw-meter-fill"
            style={{
              width: `${motorFatigue}%`,
              background: motorFatigue > 60 ? "#d9381e" : "var(--itw-dysgraphia)",
              transition: "width 0.2s linear, background-color 0.2s",
            }}
          />
        </div>
      </div>

      {/* Control Area */}
      <div style={{ marginTop: 20, textAlign: "center" }}>
        {mode === "supported" ? (
          <div>
            {supportType === "dictation" ? (
              <div>
                <button
                  type="button"
                  className="itw-cta itw-cta-dark"
                  style={{ fontSize: 16, padding: "14px 28px", display: "inline-flex", alignItems: "center", gap: 10 }}
                  onClick={handleDictateVoice}
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
                    <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                    <line x1="12" y1="19" x2="12" y2="23" />
                  </svg>
                  Dictate Full Hypothesis with Voice (Speech-to-Text)
                </button>
                <div style={{ fontSize: 13, color: "var(--itw-muted)", marginTop: 8 }}>
                  Speech recognition transcribes your oral mastery directly onto the page with 0% hand fatigue.
                </div>
              </div>
            ) : (
              <div>
                <div style={{ fontSize: 13, fontWeight: 800, color: "var(--itw-muted)", marginBottom: 10 }}>
                  Tap Concept &amp; Sentence Tiles to Assemble:
                </div>
                <div style={{ display: "flex", justifyContent: "center", flexWrap: "wrap", gap: 8 }}>
                  {CONCEPT_TILES.map((t, idx) => (
                    <button
                      key={idx}
                      type="button"
                      className="itw-pill-btn itw-pill-accent"
                      disabled={usedTiles.includes(idx)}
                      onClick={() => handleWordBankClick(t, idx)}
                    >
                      {usedTiles.includes(idx) ? "✓ " : "+ "}{t}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div>
            <div style={{ fontSize: 13, fontWeight: 800, color: "var(--itw-muted)", marginBottom: 10 }}>
              Copy the sentence one letter at a time. Tap the highlighted key (notice hand fatigue rising with every letter):
            </div>
            <div className="itw-dysgraph-keys">
              {TARGET_LETTERS.slice(writtenLetters.length, writtenLetters.length + 8).map((char, i) => (
                <button
                  key={writtenLetters.length + i}
                  type="button"
                  className={`itw-dysgraph-key${i === 0 ? " itw-next" : ""}`}
                  disabled={i !== 0}
                  aria-label={i === 0 ? `Write ${char === " " ? "a space" : char}` : undefined}
                  onClick={() => handleWriteStroke(char)}
                >
                  {char === " " ? "␣" : char}
                </button>
              ))}
            </div>
            <div style={{ marginTop: 14 }}>
              <button
                type="button"
                className="itw-pill-btn"
                onClick={() => finishSim("manual", writtenLetters.length, motorFatigue)}
              >
                I would stop here →
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Pedagogical Footer */}
      <div style={{ fontSize: 13, color: "var(--itw-muted)", textAlign: "center", marginTop: 18 }}>
        Core Insight: Dysgraphia is a physical output barrier, never a cognitive or reasoning barrier.
      </div>
    </div>
  );
}
function DysgraphiaModule({ onBack, onNavigate }) {
  const [step, setStep] = useState("intro");
  const [results, setResults] = useState({ baseline: null, unsupported: null, supported: null });
  const [chosenSupport, setChosenSupport] = useState("dictation");
  const [reflectionAnswers, setReflectionAnswers] = useState([null]);

  const stepIndex = DYSGRAPH_STEP_INDEX[step];
  const more = MODULES.filter((m) => m.key !== "dysgraphia");

  const handleBaselineComplete = (data) => {
    setResults((prev) => ({ ...prev, baseline: data }));
    setStep("unsupported_intro");
  };

  const handleUnsupportedComplete = (data) => {
    setResults((prev) => ({ ...prev, unsupported: data }));
    setStep("reflect");
  };

  const handleSupportedComplete = (data) => {
    setResults((prev) => ({ ...prev, supported: data }));
    setStep("explain");
  };

  return (
    <section className="itw-view itw-module itw-flow" data-accent="dysgraphia">
      <FlowCrumbs name="Dysgraphia" onBack={onBack} />
      {stepIndex !== undefined && <FlowStepper steps={DYSGRAPH_STEPS} current={stepIndex} />}

      {step === "intro" && (
        <div className="itw-flow-page itw-flow-intro" key="intro">
          <div>
            <h2 className="itw-flow-title">Dysgraphia</h2>
            <div className="itw-flow-sub">Write It Down</div>
            <p className="itw-flow-lead">
              A child with dysgraphia may possess an extraordinary vocabulary, complex scientific insights, and vivid
              story ideas. But when asked to put pencil to paper, a neurological disconnect in the motor transcription
              pathway turns writing into an agonizing physical slog, creating hand cramps and disjointed output.
            </p>
            <ul className="itw-flow-meta">
              <li><span aria-hidden="true">•</span> Takes 2–3 minutes</li>
              <li><span aria-hidden="true">•</span> Transcription bottleneck simulation</li>
              <li><span aria-hidden="true">•</span> Empathy exercise, not a diagnostic test</li>
            </ul>
            <button type="button" className="itw-cta itw-cta-dark" onClick={() => setStep("instructions")}>
              Start the Experience →
            </button>
          </div>
          <IntroVignette moduleKey="dysgraphia" />
        </div>
      )}

      {step === "instructions" && (
        <div className="itw-flow-page itw-flow-narrow" key="instructions">
          <div className="itw-scene-plate">
            <Illustration artKey="dysgraphia-environment" width={1200} height={672} className="itw-scene-plate-img" />
            <div className="itw-scene-plate-overlay">
              <span className="itw-scene-tag">📍 Setting • Biology Class Notebook Table</span>
              <p className="itw-scene-caption">Formulating the hypothesis is effortless; translating the thought into hand muscle motor coordination is where fatigue gathers.</p>
            </div>
          </div>
          <h2 className="itw-flow-title itw-center">Before you begin Run 1</h2>
          <p className="itw-flow-lead itw-center">
            You know the biology hypothesis perfectly: <b>&ldquo;Plants absorb sunlight to produce glucose, releasing oxygen.&rdquo;</b>
          </p>
          <ul className="itw-flow-list">
            <li><span aria-hidden="true">•</span> Notice how clear, fluent, and effortless the idea feels in your mind.</li>
            <li><span aria-hidden="true">•</span> In Run 2, experience what happens when the mechanical transcription channel is heavily constrained.</li>
            <li><span aria-hidden="true">•</span> In Run 3, test voice dictation to see how motor bypass accommodations unlock true student potential.</li>
          </ul>
          <div className="itw-flow-nav">
            <button type="button" className="itw-cta itw-cta-line" onClick={() => setStep("intro")}>Back</button>
            <button type="button" className="itw-cta itw-cta-dark" onClick={() => handleBaselineComplete({ time: 3.2 })}>
              Confirm Mental Clarity (Run 1) →
            </button>
          </div>
        </div>
      )}

      {step === "unsupported_intro" && (
        <div className="itw-flow-page itw-flow-narrow" key="unsupported_intro">
          <Illustration
            artKey="dysgraphia-run-brief"
            width={1200}
            height={672}
            className="itw-art-run-brief"
            alt="Biology classroom desk with handwritten notebook page, pencil, and blackboard diagrams showing motor transcription effort"
          />
          <h2 className="itw-flow-title itw-center">Now, Run 2: The Physical Transcription Barrier</h2>
          <p className="itw-flow-lead itw-center">
            You must now physically transcribe the exact sentence into your science notebook.
          </p>
          <ul className="itw-flow-list">
            <li><span aria-hidden="true">•</span> Transcribe the full scientific sentence into your notebook word by word.</li>
            <li><span aria-hidden="true">•</span> Notice how the conscious mechanical focus of transcription drains working memory away from the science concepts.</li>
            <li><span aria-hidden="true">•</span> In Run 3, test assistive supports (speech-to-text or concept blocks) that bypass this bottleneck.</li>
          </ul>
          <div className="itw-flow-nav">
            <button type="button" className="itw-cta itw-cta-line" onClick={() => setStep("instructions")}>Back</button>
            <button type="button" className="itw-cta itw-cta-dark" onClick={() => setStep("run_unsupported")}>
              Start Run 2 (Manual Transcription) →
            </button>
          </div>
        </div>
      )}

      {step === "run_unsupported" && (
        <div className="itw-flow-page" key="run_unsupported">
          <div className="itw-flow-readtop">
            <h2 className="itw-flow-title">Run 2: Motor Transcription Bottleneck</h2>
            <p className="itw-flow-lead" style={{ margin: 0 }}>Transcribe your sentence while experiencing motor drag and hand fatigue.</p>
          </div>
          <DysgraphiaSim mode="unsupported" onComplete={handleUnsupportedComplete} onAbort={() => setStep("unsupported_intro")} />
        </div>
      )}

      {step === "reflect" && (
        <div className="itw-flow-page itw-flow-narrow" key="reflect">
          <h2 className="itw-flow-title itw-center">What did you observe about transcription effort?</h2>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: 16,
              margin: "24px 0",
              background: "var(--itw-panel)",
              padding: 20,
              borderRadius: 20,
              border: "1px solid var(--itw-border)",
            }}
          >
            <div style={{ textAlign: "center", padding: 12 }}>
              <div style={{ fontSize: 13, textTransform: "uppercase", color: "var(--itw-muted)", fontWeight: 700 }}>
                Run 1 (Mental Clarity)
              </div>
              <div style={{ fontSize: 32, fontWeight: 900, color: "var(--itw-text)", margin: "8px 0" }}>
                {results.baseline ? `${results.baseline.time.toFixed(1)}s` : "—"}
              </div>
              <div style={{ fontSize: 13, color: "var(--itw-muted)" }}>Instant mental formulation</div>
            </div>
            <div style={{ textAlign: "center", padding: 12, borderLeft: "1px solid var(--itw-border)" }}>
              <div style={{ fontSize: 13, textTransform: "uppercase", color: "var(--itw-dysgraphia)", fontWeight: 700 }}>
                Run 2 (Motor Bottleneck)
              </div>
              <div style={{ fontSize: 32, fontWeight: 900, color: "var(--itw-dysgraphia)", margin: "8px 0" }}>
                {results.unsupported ? `${results.unsupported.time.toFixed(1)}s` : "—"}
              </div>
              <div style={{ fontSize: 13, color: "var(--itw-muted)" }}>
                {results.unsupported ? "Mechanical fatigue & pauses" : "—"}
              </div>
            </div>
          </div>

          <p className="itw-flow-lead" style={{ fontSize: 16, lineHeight: 1.6 }}>
            {results.baseline && results.unsupported && results.unsupported.time > results.baseline.time
              ? `In this round, the physical mechanics of transcription slowed output by ${(results.unsupported.time - results.baseline.time).toFixed(1)} seconds. Notice how the physical effort of letter formation drained energy away from scientific ideation. Dysgraphia is an execution difference, not a lack of intelligence or creativity. This task observes transcription load, not diagnostic ability.`
              : "In this round, the physical mechanics of transcription created significant drag. Dysgraphia is an execution difference, not a lack of intelligence or creativity. This task observes transcription load, not diagnostic ability."}
          </p>

          <FlowQuestions
            questions={DYSGRAPH_REFLECT_QS}
            answers={reflectionAnswers}
            onPick={(qi, oi) => {
              setReflectionAnswers((prev) => {
                const next = [...prev];
                next[qi] = oi;
                return next;
              });
            }}
          />

          <div className="itw-flow-nav" style={{ marginTop: 24 }}>
            <button type="button" className="itw-cta itw-cta-line" onClick={() => setStep("run_unsupported")}>
              Re-run Task
            </button>
            <button type="button" className="itw-cta itw-cta-dark" onClick={() => setStep("support")}>
              Try an Assistive Support →
            </button>
          </div>
        </div>
      )}

      {step === "support" && (
        <div className="itw-flow-page itw-flow-narrow" key="support">
          <h2 className="itw-flow-title itw-center">Bypass motor drag: Choose an accommodation</h2>
          <p className="itw-flow-lead itw-center">
            Children with dysgraphia shine when evaluation separates knowledge from handwriting motor execution. Select a support:
          </p>
          <div style={{ display: "grid", gap: 14, margin: "24px 0" }}>
            {DYSGRAPH_SUPPORT_CHOICES.map((s) => (
              <label
                key={s.id}
                style={{
                  display: "block",
                  padding: "16px 20px",
                  borderRadius: 18,
                  border: `2px solid ${chosenSupport === s.id ? "var(--itw-dysgraphia)" : "var(--itw-border)"}`,
                  background: chosenSupport === s.id ? "rgba(178, 89, 40, 0.08)" : "var(--itw-panel)",
                  cursor: "pointer",
                  transition: "all 0.2s ease",
                }}
              >
                <div className="itw-support-card-content">
                  {s.art && (
                    <Illustration
                      artKey={s.art}
                      width={72}
                      height={72}
                      className="itw-support-thumb"
                      decorative
                    />
                  )}
                  <div className="itw-support-card-text">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                      <div style={{ fontWeight: 800, fontSize: 17, color: "var(--itw-text)" }}>{s.title}</div>
                      <span
                        style={{
                          fontSize: 11,
                          textTransform: "uppercase",
                          fontWeight: 800,
                          letterSpacing: "0.06em",
                          padding: "3px 10px",
                          borderRadius: 99,
                          background: "var(--itw-panel-2)",
                          color: "var(--itw-muted)",
                        }}
                      >
                        {s.tag}
                      </span>
                    </div>
                    {s.subtitle && <div style={{ fontSize: 13, fontWeight: 700, color: "var(--itw-muted)", marginBottom: 4 }}>{s.subtitle}</div>}
                    <div style={{ fontSize: 14, color: "var(--itw-muted)", lineHeight: 1.5 }}>{s.desc}</div>
                  </div>
                </div>
                <input
                  type="radio"
                  name="dysgraph-support"
                  value={s.id}
                  checked={chosenSupport === s.id}
                  onChange={() => setChosenSupport(s.id)}
                  style={{ display: "none" }}
                />
              </label>
            ))}
          </div>
          <div className="itw-flow-nav">
            <button type="button" className="itw-cta itw-cta-line" onClick={() => setStep("reflect")}>Back</button>
            <button type="button" className="itw-cta itw-cta-dark" onClick={() => setStep("run_supported")}>
              Run with Support →
            </button>
          </div>
        </div>
      )}

      {step === "run_supported" && (
        <div className="itw-flow-page" key="run_supported">
          <div className="itw-flow-readtop">
            <h2 className="itw-flow-title">Run 3: Supported by {DYSGRAPH_SUPPORT_CHOICES.find((s) => s.id === chosenSupport)?.title}</h2>
            <p className="itw-flow-lead" style={{ margin: 0 }}>
              {chosenSupport === "dictation" && "Voice recognition converts speech into text instantly, bypassing fine-motor barriers."}
              {chosenSupport === "wordbank" && "Structured concept blocks scaffold syntax and reduce repetitive physical keystrokes."}
              {chosenSupport === "predictive" && "Word autocomplete assists rapid scientific phrase composition."}
            </p>
          </div>
          <DysgraphiaSim
            mode="supported"
            supportType={chosenSupport}
            onComplete={handleSupportedComplete}
            onAbort={() => setStep("support")}
          />
        </div>
      )}

      {step === "explain" && (
        <div className="itw-flow-page itw-flow-narrow" key="explain">
          <Illustration
            artKey="dysgraphia-what-helps"
            width={1200}
            height={672}
            className="itw-art-what-helps"
            alt="Student happily composing ideas using speech-to-text dictation on a tablet and concept word bank cards"
          />
          <h2 className="itw-flow-title itw-center">What this means in everyday life</h2>
          <p className="itw-flow-lead itw-center">
            {results.supported && results.unsupported
              ? `Supported time was ${results.supported.time.toFixed(1)}s (versus ${results.unsupported.time.toFixed(1)}s when unsupported). When motor barriers are lifted, deep learning becomes visible.`
              : "Assistive accommodations allow children to express their true knowledge without motor exhaustion."}
          </p>

          <div className="itw-flow-explain" style={{ margin: "24px 0" }}>
            <h3 style={{ fontSize: 18, fontWeight: 800, marginBottom: 8, color: "var(--itw-text)" }}>
              Separating Ideation from Transcription
            </h3>
            <p style={{ fontSize: 15, lineHeight: 1.6, color: "var(--itw-text)", marginBottom: 16 }}>
              Writing requires two completely distinct neurological systems: <i>ideation</i> (generating thoughts, vocabulary,
              and argument structure) and <i>transcription</i> (the fine-motor and orthographic motor programming needed to form
              letters and spell words).
            </p>
            <p style={{ fontSize: 15, lineHeight: 1.6, color: "var(--itw-text)" }}>
              In dysgraphia, the orthographic motor loop operates with severe friction. When educators grade a student’s knowledge
              strictly through their physical handwriting neatness or writing speed, they penalize the child’s motor coordination
              rather than their intellect.
            </p>
            <p style={{ fontSize: 14.5, lineHeight: 1.6, color: "var(--itw-text)", marginTop: 12 }}>
              <strong>ASHA &amp; Clinical Definition:</strong> The American Speech-Language-Hearing Association (ASHA) and DSM-5 categorize written expression differences into transcription mechanics (handwriting, orthographic letter-form retrieval, and typing fluidity) and text generation / ideation (organizing thoughts, paragraph sequencing, and narrative coherence). Supporting students requires targeting both dimensions: assistive tech (speech-to-text, keyboarding) for transcription, alongside visual graphic organizers and sentence frames for text generation.
            </p>
          </div>

          <div style={{ margin: "28px 0" }}>
            <div className="itw-block-label" style={{ marginBottom: 12 }}>Indian Prevalence &amp; Clinical Context</div>
            <FactsGrid
              facts={[
                {
                  num: "10% – 14%",
                  label: "of Indian school students referred for learning difficulties exhibit marked written expression and graphomotor barriers",
                  src: "Indian Journal of Pediatrics & AIISH Mysore Clinical Reports",
                },
                {
                  num: "Orthographic Loop",
                  label: "Dysgraphia stems from working-memory retrieval of letterforms and motor planning, distinct from intellectual capacity",
                  src: "Berninger & Wolf (2009), Teaching Students with Dyslexia and Dysgraphia",
                },
                {
                  num: "Assistive Rights",
                  label: "The Rights of Persons with Disabilities (RPwD) Act 2016 mandates scribes, oral exams, and extra time for specific learning disabilities",
                  src: "Ministry of Social Justice & Empowerment, Government of India",
                },
              ]}
              note="Dysgraphia affects motor output, not intellectual comprehension. Simple accommodations like speech-to-text, typed submissions, and oral examinations bridge the gap between brilliant thinking and written work."
              onComplete={() => {}}
            />
          </div>

          <div style={{ margin: "32px 0" }}>
            <h3 style={{ fontSize: 20, fontWeight: 800, marginBottom: 14, color: "var(--itw-text)" }}>
              Actionable Strategies That Help
            </h3>
            <StrategyTabs
              home={[
                "Allow children to dictate homework drafts using speech recognition before touching a pencil or keyboard.",
                "Provide ergonomic triangular pencil grips or weighted pens to reduce hand muscle cramping.",
                "Focus home praise on the ideas and storytelling within a paragraph rather than handwriting neatness.",
                "Incorporate hand-strengthening play (putty, clay, fine-motor origami) in low-pressure contexts.",
              ]}
              classroom={[
                "Separate grading: assign one grade for conceptual understanding and another for handwriting mechanics.",
                "Provide printed class notes or lecture slides so students don't spend all working memory copying from the board.",
                "Permit laptops, speech-to-text tools, or scribes for long-form essay examinations.",
                "Offer extra time during written assessments to accommodate motor rest pauses.",
              ]}
            />
          </div>

          <div className="itw-flow-nav" style={{ marginTop: 32 }}>
            <button type="button" className="itw-cta itw-cta-line" onClick={() => setStep("instructions")}>
              Try Dysgraphia flow again
            </button>
            <button type="button" className="itw-cta itw-cta-dark" onClick={() => setStep("next")}>
              Next Steps →
            </button>
          </div>
          <HelpFooter />
        </div>
      )}

      {step === "next" && (
        <div className="itw-flow-page itw-flow-narrow" key="next">
          <h2 className="itw-flow-title itw-center">Ideas deserve to be heard, however they are recorded</h2>
          <p className="itw-flow-lead itw-center">
            When we eliminate handwriting bottlenecks with modern assistive tools, we open doors for brilliant writers, scientists, and thinkers.
          </p>
          <div className="itw-flow-nav itw-flow-nav-center">
            <a className="itw-cta itw-cta-dark" href="/assessments">Take an Assessment →</a>
            <a className="itw-cta itw-cta-line" href="/consult">Book a Consultation →</a>
          </div>
          <h3 className="itw-flow-h3">Explore More Experiences</h3>
          <div className="itw-flow-more">
            {more.map((m) => (
              <button
                type="button"
                key={m.key}
                className="itw-flow-more-card"
                data-m={m.key}
                onClick={() => onNavigate(m.key)}
              >
                <b>{m.name}</b>
                <span>{m.tag}</span>
                <i aria-hidden="true">→</i>
              </button>
            ))}
          </div>
          <div className="itw-flow-nav itw-flow-nav-center">
            <button type="button" className="itw-cta itw-cta-line" onClick={() => setStep("explain")}>Back</button>
            <button type="button" className="itw-cta itw-cta-line" onClick={onBack}>All experiences</button>
          </div>
        </div>
      )}
    </section>
  );
}

/* ================= AUDITORY PROCESSING: Hear It Right ================= */

const AUDITORY_STEPS = [
  { key: "instructions", label: "Instructions" },
  { key: "run_baseline", label: "Run 1 (Quiet Room)" },
  { key: "unsupported_intro", label: "Classroom Noise Brief" },
  { key: "run_unsupported", label: "Run 2 (Competing Noise)" },
  { key: "reflect", label: "Reflect & Compare" },
  { key: "support", label: "Support Experiment" },
  { key: "explain", label: "Understanding & Action" },
];

const AUDITORY_STEP_INDEX = {
  instructions: 0,
  run_baseline: 1,
  unsupported_intro: 2,
  run_unsupported: 3,
  reflect: 4,
  support: 5,
  run_supported: 5,
  explain: 6,
};

const AUDITORY_REFLECT_QS = [
  {
    q: "During the announcement with background classroom noise, where did you notice the difficulty?",
    options: [
      "I heard the sound of the teacher's voice, but separating words from background murmurs took intense focus.",
      "Crucial details like page numbers and notebook colors blurred together with ambient chatter.",
      "I had to strain so hard to filter out noise that I lost the overall context of the instructions.",
      "Having synchronized visual captions or audio isolation made catching every instruction effortless.",
    ],
  },
];

const AUDITORY_SUPPORT_CHOICES = [
  {
    id: "captions",
    title: "Synchronized Real-Time Visual Captions",
    subtitle: "Visual text accompaniment",
    desc: "Real-time speech-to-text projects the teacher's verbal directions word-for-word on a visual display.",
    tag: "Multi-Modal Scaffolding",
    art: "support-auditory-captions",
  },
  {
    id: "isolation",
    title: "Teacher Remote Microphone System",
    subtitle: "Clearer signal access over ambient noise",
    desc: "Uses a direct transmitter microphone to deliver the teacher's clear voice signal without room acoustic degradation or ambient chatter.",
    tag: "Acoustic Scaffolding",
    art: "support-auditory-mic",
  },
  {
    id: "chunking",
    title: "Segmented Verbal Chunks & Replay",
    subtitle: "Step-by-step audio segments",
    desc: "Replaces long, rapid verbal monologues with 3 bite-sized segments with dedicated replay buttons.",
    tag: "Pacing Scaffolding",
    art: "support-auditory-chunking",
  },
];

const AUDITORY_INSTRUCTIONS = [
  { id: "read", text: "Read Chapter 4, pages 30 to 35 in textbook", noiseVersion: "Read chapter [murmur] pages 30 to 35 in [rustle]", decoys: ["Read Chapter 5, pages 30 to 35", "Read Chapter 4, pages 40 to 45"] },
  { id: "notes", text: "Answer questions 2 and 5 in blue notebook", noiseVersion: "Answer questions [chatter] and 5 in [scrape] notebook", decoys: ["Answer questions 2 and 3 in blue notebook", "Answer questions 2 and 5 in black notebook"] },
  { id: "lab", text: "Bring your project outline for Friday's lab", noiseVersion: "Bring your [cough] outline for [bell] lab", decoys: ["Bring your completed project for Friday's lab", "Bring your lab kit for Thursday's lab"] },
];

const TEACHER_FULL_ANNOUNCEMENT =
  "Good morning class. Please listen carefully for tomorrow's 3 assignments: First, read Chapter 4, pages 30 to 35 in your textbook. Second, answer questions 2 and 5 in your blue notebook. Third, bring your project outline for Friday's lab.";

const TEACHER_MASKED_ANNOUNCEMENT =
  "Good morning class. Please listen carefully for tomorrow's three assignments: First, read chap— pages thirty to thirty five in textbook. Second, answer questions two and five in your— notebook. Third, bring your— outline for Friday lab.";

const AUDITORY_QUIZ_OPTIONS = [
  { text: "Read Chapter 4, pages 30 to 35 in textbook", correct: true, maskTag: "Target" },
  { text: "Read Chapter 5, pages 30 to 35 in textbook", correct: false, maskTag: "Decoy: /f/ onset obscured by scrape" },
  { text: "Answer questions 2 and 5 in blue notebook", correct: true, maskTag: "Target" },
  { text: "Answer questions 2 and 5 in black notebook", correct: false, maskTag: "Decoy: /bl/ color obscured by rustle" },
  { text: "Bring your project outline for Friday's lab", correct: true, maskTag: "Target" },
  { text: "Bring your completed project for Friday's lab", correct: false, maskTag: "Decoy: Format obscured by door slam" },
];

const APD_NOISE_SAMPLES = ["hum", "scrape", "rustle", "laugh", "slam", "argue", "screech", "footsteps"];
const APD_CLIP_SAMPLES = ["teacher_full", "teacher_c1", "teacher_c2", "teacher_c3"];

function AuditoryProcessingSim({ mode = "baseline", supportType = "captions", onComplete, onAbort }) {
  const { soundOn } = useContext(SettingsContext);
  const [selectedItems, setSelectedItems] = useState([]);
  const [elapsed, setElapsed] = useState(0);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [activeSegment, setActiveSegment] = useState(null);
  const [hasPlayedOnce, setHasPlayedOnce] = useState(false);
  const [currentMaskNotice, setCurrentMaskNotice] = useState(null);
  // What is actually speaking: "clip" (recorded Indian English), "tts-in" (an en-IN
  // browser voice), "tts-other" (browser voice that is NOT Indian English), or "" (unknown yet).
  const [voiceInfo, setVoiceInfo] = useState({ source: "", name: "" });
  const [clipsAvailable, setClipsAvailable] = useState(false);

  const startTimeRef = useRef(0);
  const timerRef = useRef(null);
  const noiseIntervalRef = useRef(null);
  const maskTimeoutsRef = useRef([]);
  const clipRef = useRef(null);
  const utteranceRef = useRef(null); // keep a reference: Chrome can garbage-collect a speaking utterance
  const playTokenRef = useRef(0); // bumps on every play; stale async callbacks compare against it
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  // Which voice will we hear? Prefer the recorded clips; else the best browser voice.
  useEffect(() => {
    let cancelled = false;
    const resolveVoice = () => {
      const v = findIndianVoice();
      if (!cancelled && v) setVoiceInfo((prev) => (prev.source === "clip" ? prev : { source: isIndianVoice(v) ? "tts-in" : "tts-other", name: v.name }));
    };
    resolveVoice();
    const synth = typeof window !== "undefined" ? window.speechSynthesis : null;
    if (synth) synth.addEventListener("voiceschanged", resolveVoice);

    fetch("/sounds/teacher_full.mp3", { method: "HEAD" })
      .then((r) => {
        if (cancelled || !r.ok) return;
        setClipsAvailable(true);
        setVoiceInfo({ source: "clip", name: "Indian English classroom teacher" });
      })
      .catch(() => {});

    // Warm the sample cache so the very first masking event is the real recording, not the synth fallback.
    [...APD_NOISE_SAMPLES, ...APD_CLIP_SAMPLES].forEach((k) => audio.loadSample(k));

    return () => {
      cancelled = true;
      if (synth) synth.removeEventListener("voiceschanged", resolveVoice);
    };
  }, []);

  // Stopwatch timer
  useEffect(() => {
    startTimeRef.current = performance.now();
    timerRef.current = setInterval(() => {
      setElapsed(parseFloat(((performance.now() - startTimeRef.current) / 1000).toFixed(1)));
    }, 100);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const stopAudioArtifacts = () => {
    if (typeof window !== "undefined" && window.speechSynthesis) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }
    if (clipRef.current) {
      clipRef.current.stop();
      clipRef.current = null;
    }
    if (noiseIntervalRef.current) clearInterval(noiseIntervalRef.current);
    noiseIntervalRef.current = null;
    maskTimeoutsRef.current.forEach((t) => clearTimeout(t));
    maskTimeoutsRef.current = [];
    audio.stopLoop("classroom_drone");
    audio.stopLoop("classroom_babble");
    setIsPlayingAudio(false);
    setCurrentMaskNotice(null);
  };

  // Which runs carry classroom noise?
  //  - unsupported: full noise, speech is masked
  //  - supported + captions: same noisy audio, but the whiteboard captions rescue you
  //  - supported + isolation (FM mic): the room is still noisy but the voice goes straight to your ear
  const noisy = mode === "unsupported" || (mode === "supported" && (supportType === "captions" || supportType === "isolation"));
  const masking = mode === "unsupported" || (mode === "supported" && supportType === "captions");
  const noiseScale = mode === "supported" && supportType === "isolation" ? 0.22 : 1;

  // Audio Playback Engine: teacher voice + a real, audible classroom.
  const playAnnouncement = async (customText = null, segmentId = null, clipKind = null) => {
    const token = ++playTokenRef.current;
    const alive = () => token === playTokenRef.current;
    stopAudioArtifacts();

    // Explicitly enable and prime the Web Audio engine (this runs inside a click, so the context may resume).
    audio.setEnabled(true);
    const ctx = audio.ensure();
    if (ctx && audio.master) {
      const now = ctx.currentTime;
      audio.master.gain.cancelScheduledValues(now);
      audio.master.gain.setValueAtTime(0.4, now);
    }

    setIsPlayingAudio(true);
    setHasPlayedOnce(true);
    setActiveSegment(segmentId);

    // Speech may end early or error out (no voice on this device); the room keeps going
    // for the full masking sequence so the noise experience never silently disappears.
    const startedAt = performance.now();
    const minRoomMs = noisy ? 13000 : 0;
    const finishPlayback = () => {
      if (!alive()) return;
      const wait = Math.max(0, minRoomMs - (performance.now() - startedAt));
      if (wait > 0) {
        maskTimeoutsRef.current.push(setTimeout(() => alive() && stopAudioArtifacts(), wait));
      } else {
        stopAudioArtifacts();
      }
    };

    // ---- classroom noise bed + synchronized masking events ----
    if (noisy) {
      const s = noiseScale;
      audio.loopSample("classroom_drone", "hum", 1.2 * s);       // HVAC hum
      audio.loopSample("classroom_babble", "argue", 0.55 * s);   // continuous student chatter

      const speechHandle = () => clipRef.current;
      const mask = (delay, notice, cues, burst) => {
        maskTimeoutsRef.current.push(
          setTimeout(() => {
            if (!alive()) return;
            setCurrentMaskNotice(notice);
            cues.forEach(([kind, g]) => audio.cue(kind, g * s));
            audio.noiseBurst({ duration: 0.8, gain: burst.gain * s, filterFreq: burst.f, type: "bandpass" });
            // The recorded voice really does get drowned out for a moment.
            if (masking) audio.duckClip(speechHandle(), { to: 0.12, hold: 0.9 });
          }, delay)
        );
      };
      mask(2700, "⚠️ Acoustic Mask 1: Scraping chair drowns out the chapter number (/f/ onset)", [["scrape", 1.6]], { gain: 0.38, f: 1800 });
      mask(5800, "⚠️ Acoustic Mask 2: Desk rustle & chatter drown the notebook colour (/bl/ onset)", [["rustle", 1.5], ["laugh", 1.1]], { gain: 0.35, f: 1400 });
      mask(9000, "⚠️ Acoustic Mask 3: Heavy door slam drowns out the submission format", [["slam", 1.6], ["argue", 1.1]], { gain: 0.38, f: 2200 });
      maskTimeoutsRef.current.push(setTimeout(() => alive() && setCurrentMaskNotice(null), 12000));

      // Periodic ambient student sounds (footsteps, paper shuffles, whispers)
      const noiseCues = ["scrape", "rustle", "screech", "footsteps", "argue"];
      noiseIntervalRef.current = setInterval(() => {
        if (!alive()) return;
        audio.cue(noiseCues[Math.floor(Math.random() * noiseCues.length)], 0.85 * s);
      }, 1500);
    }

    // ---- the teacher's voice ----
    const kind = clipKind || "teacher_full";
    const voiceGain = noisy ? (mode === "supported" && supportType === "isolation" ? 1.15 : 0.8) : 1;
    const clip = await audio.playClip(kind, { gain: voiceGain, onEnded: finishPlayback });
    if (!alive()) {
      if (clip) clip.stop();
      return;
    }
    if (clip) {
      clipRef.current = clip;
      setVoiceInfo({ source: "clip", name: "Indian English classroom teacher" });
      return;
    }

    // Fallback: browser speech synthesis (accent depends on the voices installed on this device).
    const isUnsupported = mode === "unsupported";
    const textToSpeak = customText || (isUnsupported ? TEACHER_MASKED_ANNOUNCEMENT : TEACHER_FULL_ANNOUNCEMENT);
    if (typeof window === "undefined" || !window.speechSynthesis) return;
    try {
      if (window.speechSynthesis.paused) window.speechSynthesis.resume();
      window.speechSynthesis.cancel();
    } catch {}

    const utterance = new SpeechSynthesisUtterance(textToSpeak);
    utterance.lang = "en-IN";
    utterance.rate = isUnsupported ? 0.9 : 0.94;
    utterance.pitch = 1.05;
    utterance.volume = noisy ? 0.7 : 1.0; // speech synthesis is outside the mixer, so keep it below the noise bed
    const indianVoice = findIndianVoice();
    if (indianVoice) {
      utterance.voice = indianVoice;
      setVoiceInfo({ source: isIndianVoice(indianVoice) ? "tts-in" : "tts-other", name: indianVoice.name });
    }
    // Stale utterances fire onend/onerror late (after cancel); ignore them.
    utterance.onend = finishPlayback;
    utterance.onerror = () => finishPlayback();
    utteranceRef.current = utterance;
    // Chrome drops speak() issued in the same tick as cancel(), so give it a beat.
    setTimeout(() => {
      if (!alive()) return;
      try {
        window.speechSynthesis.speak(utterance);
      } catch {}
    }, 90);
  };

  // Auto-play announcement on mount if sound is enabled
  useEffect(() => {
    if (soundOn) {
      const t = setTimeout(() => {
        playAnnouncement();
      }, 350);
      return () => {
        clearTimeout(t);
        playTokenRef.current += 1;
        stopAudioArtifacts();
      };
    }
    return () => {
      playTokenRef.current += 1;
      stopAudioArtifacts();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [soundOn, mode]);

  const handleToggleSelect = (itemText) => {
    if (soundOn) audio.cue("tap");
    let next;
    if (selectedItems.includes(itemText)) {
      next = selectedItems.filter((i) => i !== itemText);
    } else {
      next = [...selectedItems, itemText];
    }
    setSelectedItems(next);

    if (next.length === 3) {
      if (timerRef.current) clearInterval(timerRef.current);
      playTokenRef.current += 1;
      stopAudioArtifacts();
      if (soundOn) audio.cue("slam");
      const correctCount = next.filter((t) => AUDITORY_QUIZ_OPTIONS.find((o) => o.text === t)?.correct).length;
      onCompleteRef.current?.({
        time: elapsed,
        selectedCount: next.length,
        correctCount,
        mode,
      });
    }
  };

  const isUnsupported = mode === "unsupported";
  const isBaseline = mode === "baseline";

  return (
    <div className="itw-auditory-classroom" role="region" aria-label="Classroom Auditory Processing Simulation">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
        <div>
          <span style={{ fontSize: 11, fontWeight: 800, textTransform: "uppercase", color: "var(--itw-auditory)", letterSpacing: "0.08em" }}>
            Classroom Announcement • {isBaseline ? "Quiet Setting" : isUnsupported ? "Competing Noise" : "Supported Audio"}
          </span>
          <h3 style={{ fontSize: 20, fontWeight: 800, color: "var(--itw-text)", margin: "4px 0" }}>
            Identify the Teacher's 3 Directions for Tomorrow
          </h3>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ fontSize: 13, fontFamily: "var(--font-mono)", fontWeight: 700, color: "var(--itw-muted)" }}>
            ⏱️ {elapsed.toFixed(1)}s
          </span>
          <button type="button" className="itw-pill-btn" onClick={onAbort}>Exit</button>
        </div>
      </div>

      {/* Spoken Announcement Audio Control Card with Live SNR Meter */}
      <div
        style={{
          background: "var(--itw-panel-2)",
          border: "1.5px solid var(--itw-border)",
          borderRadius: 16,
          padding: "18px 22px",
          marginBottom: 18,
        }}
      >
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 14 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              <button
                type="button"
                className="itw-dys-btn-primary"
                style={{
                  background: "var(--itw-auditory)",
                  padding: "11px 20px",
                  fontSize: 13.5,
                  fontWeight: 800,
                  boxShadow: isPlayingAudio ? "0 0 0 6px rgba(44, 82, 130, 0.25)" : "0 4px 14px rgba(44, 82, 130, 0.25)",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                }}
                onClick={() => playAnnouncement()}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                  <path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07" />
                </svg>
                <span>{isPlayingAudio ? "Playing Voice in Noise..." : hasPlayedOnce ? "🔄 Replay Announcement" : "🔊 Play Teacher's Announcement"}</span>
              </button>

              <span style={{ fontSize: 13, color: isPlayingAudio ? "var(--itw-auditory)" : "var(--itw-muted)", fontWeight: 700 }}>
                {isPlayingAudio
                  ? (isUnsupported ? "⚠️ Live classroom noise & phonetic masking active!" : "Teacher speaking aloud...")
                  : "Click above to listen or replay the spoken instructions"}
              </span>
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
              <span
                style={{
                  fontSize: 11.5,
                  fontWeight: 800,
                  padding: "3px 9px",
                  borderRadius: 6,
                  background: voiceInfo.source === "tts-other" ? "rgba(217, 119, 6, 0.12)" : "rgba(5, 176, 118, 0.12)",
                  color: voiceInfo.source === "tts-other" ? "#b45309" : "#05b076",
                  border: voiceInfo.source === "tts-other" ? "1px solid rgba(217, 119, 6, 0.3)" : "1px solid rgba(5, 176, 118, 0.28)",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 5,
                }}
              >
                <span>{voiceInfo.source === "tts-other" ? "🔈" : "🇮🇳"}</span>
                <span>
                  {voiceInfo.source === "clip" && "Voice: Indian English teacher (recorded)"}
                  {voiceInfo.source === "tts-in" && `Voice: Indian English (${voiceInfo.name})`}
                  {voiceInfo.source === "tts-other" && `Voice: ${voiceInfo.name} (no Indian English voice on this device)`}
                  {!voiceInfo.source && "Voice: Indian English teacher"}
                </span>
              </span>
              {isUnsupported && (
                <span
                  style={{
                    fontSize: 11.5,
                    fontWeight: 800,
                    padding: "3px 9px",
                    borderRadius: 6,
                    background: "rgba(220, 38, 38, 0.12)",
                    color: "#dc2626",
                    border: "1px solid rgba(220, 38, 38, 0.28)",
                  }}
                >
                  ⚠️ Competing Classroom Noise Active (-5 dB SNR)
                </span>
              )}
              {!isUnsupported && noisy && (
                <span
                  style={{
                    fontSize: 11.5,
                    fontWeight: 800,
                    padding: "3px 9px",
                    borderRadius: 6,
                    background: "rgba(44, 82, 130, 0.12)",
                    color: "var(--itw-auditory)",
                    border: "1px solid rgba(44, 82, 130, 0.28)",
                  }}
                >
                  🏫 The classroom is still noisy, but your support changes what reaches you
                </span>
              )}
            </div>
          </div>

          {/* Acoustic Waveform Visualization */}
          <div className="itw-waveform-bar" style={{ margin: 0 }} aria-hidden="true">
            {[6, 18, 32, 16, 36, 26, 12, 38, 22, 10, 32, 24, 16, 38, 28, 12].map((h, idx) => (
              <span
                key={idx}
                className="itw-wave-col"
                style={{
                  height: isPlayingAudio ? (isUnsupported ? `${h}px` : `${Math.max(8, h * 0.7)}px`) : "4px",
                  opacity: isPlayingAudio ? 0.95 : 0.3,
                  animation: isPlayingAudio ? `itwWaveMotion 0.5s ease-in-out infinite alternate ${idx * 0.04}s` : "none",
                  background: isPlayingAudio && isUnsupported ? (idx % 2 === 0 ? "#dc2626" : "var(--itw-auditory)") : "var(--itw-auditory)",
                }}
              />
            ))}
          </div>
        </div>

        {/* Live Signal-to-Noise Ratio (SNR) Meter */}
        <div className="itw-snr-box">
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ fontWeight: 800, color: "var(--itw-text)" }}>Signal-to-Noise Ratio (SNR):</span>
            <span
              className="itw-snr-badge"
              style={{
                background: isUnsupported ? "rgba(220, 38, 38, 0.15)" : "rgba(16, 185, 129, 0.15)",
                color: isUnsupported ? "#dc2626" : "#10b981",
                border: `1px solid ${isUnsupported ? "rgba(220, 38, 38, 0.35)" : "rgba(16, 185, 129, 0.35)"}`,
              }}
            >
              {isBaseline ? "🟢 +18 dB (Quiet Direct Voice)" : isUnsupported ? "🔴 -5 dB (Severe Classroom Masking)" : "🟢 +20 dB (FM Microphone Isolation)"}
            </span>
          </div>
          <div style={{ fontSize: 12, color: "var(--itw-muted)" }}>
            {isBaseline
              ? "Speech energy is 18 dB above noise floor — phonemes parsed effortlessly."
              : isUnsupported
              ? "Speech energy is drowned by 72 dB classroom chatter & scrapes — key phonemes masked."
              : "Scaffolding bypasses room acoustic figure-ground degradation."}
          </div>
        </div>

        {/* Real-time active masking notice */}
        {currentMaskNotice && (
          <div className="itw-mask-alert-pill">
            {currentMaskNotice}
          </div>
        )}
      </div>

      {/* Visual Captions Overlay if supported with captions */}
      {mode === "supported" && supportType === "captions" && (
        <div className="itw-captions-display" style={{ marginBottom: 18 }}>
          <div style={{ fontSize: 12, fontWeight: 800, textTransform: "uppercase", color: "var(--itw-auditory)", marginBottom: 4 }}>
            Live Whiteboard Captions:
          </div>
          <div style={{ fontWeight: 700, fontSize: 14.5 }}>
            &ldquo;Tomorrow's homework: 1) Read chapter 4 pages 30 to 35, 2) Answer questions 2 and 5 in blue notebook, 3) Bring project outline for Friday lab.&rdquo;
          </div>
        </div>
      )}

      {/* Segmented Chunking Controls if supported with chunking */}
      {mode === "supported" && supportType === "chunking" && (
        <div style={{ marginBottom: 18, background: "var(--itw-panel-2)", padding: 14, borderRadius: 14, border: "1.5px solid var(--itw-border)" }}>
          <div style={{ fontSize: 12, fontWeight: 800, textTransform: "uppercase", color: "var(--itw-auditory)", marginBottom: 8 }}>
            Segmented Verbal Chunks (Listen to One Step at a Time):
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {[
              { id: "c1", clip: "teacher_c1", label: "Step 1: Reading Assignment", text: "First, read Chapter 4, pages 30 to 35 in your textbook." },
              { id: "c2", clip: "teacher_c2", label: "Step 2: Notebook Questions", text: "Second, answer questions 2 and 5 in your blue notebook." },
              { id: "c3", clip: "teacher_c3", label: "Step 3: Friday Lab Outline", text: "Third, bring your project outline for Friday's lab." },
            ].map((chunk) => (
              <button
                key={chunk.id}
                type="button"
                className="itw-dys-btn-secondary"
                style={{
                  fontSize: 12.5,
                  padding: "8px 14px",
                  borderColor: activeSegment === chunk.id ? "var(--itw-auditory)" : "var(--itw-border)",
                  background: activeSegment === chunk.id ? "rgba(44, 82, 130, 0.1)" : "var(--itw-panel)",
                }}
                onClick={() => playAnnouncement(chunk.text, chunk.id, chunk.clip)}
              >
                🔊 {chunk.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Instruction Selection Options */}
      <div style={{ marginTop: 12 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: "var(--itw-muted)", marginBottom: 10 }}>
          Select the 3 correct directions given by the teacher ({selectedItems.length}/3 selected):
        </div>
        <div style={{ display: "grid", gap: 10 }}>
          {AUDITORY_QUIZ_OPTIONS.map((opt) => {
            const isSelected = selectedItems.includes(opt.text);
            return (
              <button
                key={opt.text}
                type="button"
                className="itw-quiz-option"
                onClick={() => handleToggleSelect(opt.text)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                  padding: "12px 16px",
                  borderRadius: 12,
                  border: `1.5px solid ${isSelected ? "var(--itw-auditory)" : "var(--itw-border)"}`,
                  background: isSelected ? "rgba(44, 82, 130, 0.12)" : "var(--itw-panel)",
                  cursor: "pointer",
                  textAlign: "left",
                  color: "var(--itw-text)",
                  font: "inherit",
                  fontSize: 14,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <span
                    style={{
                      width: 20,
                      height: 20,
                      borderRadius: 6,
                      border: `1.5px solid ${isSelected ? "var(--itw-auditory)" : "var(--itw-border)"}`,
                      background: isSelected ? "var(--itw-auditory)" : "transparent",
                      color: "#ffffff",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: 12,
                      fontWeight: 800,
                    }}
                  >
                    {isSelected ? "✓" : ""}
                  </span>
                  <span>{opt.text}</span>
                </div>
                {isUnsupported && (
                  <span style={{ fontSize: 11, color: "var(--itw-muted)", fontWeight: 600 }}>
                    {opt.maskTag}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function AuditoryProcessingModule({ onBack, onNavigate }) {
  const { setSoundOn } = useContext(SettingsContext);
  const [step, setStep] = useState("intro");
  const [results, setResults] = useState({ baseline: null, unsupported: null, supported: null });
  const [chosenSupport, setChosenSupport] = useState("captions");
  const [reflectionAnswers, setReflectionAnswers] = useState([null]);

  useEffect(() => {
    setSoundOn?.(true);
    audio.setEnabled(true);
  }, [setSoundOn]);

  const stepIndex = AUDITORY_STEP_INDEX[step];
  const more = MODULES.filter((m) => m.key !== "auditory");

  const handleBaselineComplete = (data) => {
    setResults((prev) => ({ ...prev, baseline: data }));
    setStep("unsupported_intro");
  };

  const handleUnsupportedComplete = (data) => {
    setResults((prev) => ({ ...prev, unsupported: data }));
    setStep("reflect");
  };

  const handleSupportedComplete = (data) => {
    setResults((prev) => ({ ...prev, supported: data }));
    setStep("explain");
  };

  return (
    <section className="itw-view itw-module itw-flow" data-accent="auditory">
      <FlowCrumbs name="Auditory Processing" onBack={onBack} />
      {stepIndex !== undefined && <FlowStepper steps={AUDITORY_STEPS} current={stepIndex} />}

      {step === "intro" && (
        <div className="itw-flow-page itw-flow-intro" key="intro">
          <div>
            <h2 className="itw-flow-title">Auditory Processing</h2>
            <div className="itw-flow-sub">Hear It Right</div>
            <p className="itw-flow-lead">
              Having normal physical hearing does not guarantee clear auditory understanding. In an active classroom,
              background murmurs, scraping chairs, and corridor chatter compete directly with the teacher's voice.
              For children with auditory processing differences, separating speech from noise requires tremendous cognitive effort.
            </p>
            <ul className="itw-flow-meta">
              <li><span aria-hidden="true">•</span> Takes 2–3 minutes</li>
              <li><span aria-hidden="true">•</span> Speech-in-noise perception exercise</li>
              <li><span aria-hidden="true">•</span> Empathy exercise, not an audiometric test</li>
            </ul>
            <button type="button" className="itw-cta itw-cta-dark" onClick={() => setStep("instructions")}>
              Start the Experience →
            </button>
          </div>
          <IntroVignette moduleKey="auditory" />
        </div>
      )}

      {step === "instructions" && (
        <div className="itw-flow-page itw-flow-narrow" key="instructions">
          <div className="itw-scene-plate">
            <Illustration artKey="auditory-environment" width={1200} height={672} className="itw-scene-plate-img" />
            <div className="itw-scene-plate-overlay">
              <span className="itw-scene-tag">📍 Setting • Resonant Classroom & Hallway</span>
              <p className="itw-scene-caption">Listening across background fan hum, shoe scuffs, and hallway echoes to isolate spoken instructions.</p>
            </div>
          </div>
          <h2 className="itw-flow-title itw-center">Before you begin Run 1</h2>
          <p className="itw-flow-lead itw-center">
            You will listen for 3 homework instructions given by the teacher at the end of class.
          </p>
          <ul className="itw-flow-list">
            <li><span aria-hidden="true">•</span> In Run 1, the classroom is completely quiet, making speech identification straightforward.</li>
            <li><span aria-hidden="true">•</span> In Run 2, you will experience acoustic figure-ground competition amidst classroom murmurs.</li>
            <li><span aria-hidden="true">•</span> In Run 3, test live captions and audio isolation to see how environmental supports restore clarity.</li>
          </ul>
          <div className="itw-flow-nav">
            <button type="button" className="itw-cta itw-cta-line" onClick={() => setStep("intro")}>Back</button>
            <button type="button" className="itw-cta itw-cta-dark" onClick={() => setStep("run_baseline")}>
              Start Run 1 (Quiet Room) →
            </button>
          </div>
        </div>
      )}

      {step === "run_baseline" && (
        <div className="itw-flow-page" key="run_baseline">
          <div className="itw-flow-readtop">
            <h2 className="itw-flow-title">Run 1: Clear, Quiet Announcement</h2>
            <p className="itw-flow-lead" style={{ margin: 0 }}>Notice how effortlessly speech is parsed when background acoustic noise is absent.</p>
          </div>
          <AuditoryProcessingSim mode="baseline" onComplete={handleBaselineComplete} onAbort={() => setStep("instructions")} />
        </div>
      )}

      {step === "unsupported_intro" && (
        <div className="itw-flow-page itw-flow-narrow" key="unsupported_intro">
          <Illustration
            artKey="auditory-run-brief"
            width={1200}
            height={672}
            className="itw-art-run-brief"
            alt="Classroom with students shifting in wooden desks and scraping chairs creating layers of competing acoustic background noise"
          />
          <h2 className="itw-flow-title itw-center">Now, Run 2: Competing Classroom Murmurs</h2>
          <p className="itw-flow-lead itw-center">
            The bell is about to ring. Students are packing books, chairs are moving, and hallway voices blend with the announcement.
          </p>
          <ul className="itw-flow-list">
            <li><span aria-hidden="true">•</span> Crucial phonemes and words will be masked by ambient chatter.</li>
            <li><span aria-hidden="true">•</span> Look out for phonetically similar decoys (e.g. Chapter 4 vs Chapter 5).</li>
            <li><span aria-hidden="true">•</span> Notice how listening in noise drains working memory away from actually retaining the content.</li>
          </ul>
          <div className="itw-flow-nav">
            <button type="button" className="itw-cta itw-cta-line" onClick={() => setStep("run_baseline")}>Back to Run 1</button>
            <button type="button" className="itw-cta itw-cta-dark" onClick={() => setStep("run_unsupported")}>
              Start Run 2 (Competing Noise) →
            </button>
          </div>
        </div>
      )}

      {step === "run_unsupported" && (
        <div className="itw-flow-page" key="run_unsupported">
          <div className="itw-flow-readtop">
            <h2 className="itw-flow-title">Run 2: Listening Under Competing Noise</h2>
            <p className="itw-flow-lead" style={{ margin: 0 }}>Filter out ambient sounds to identify the 3 specific instructions.</p>
          </div>
          <AuditoryProcessingSim mode="unsupported" onComplete={handleUnsupportedComplete} onAbort={() => setStep("unsupported_intro")} />
        </div>
      )}

      {step === "reflect" && (
        <div className="itw-flow-page itw-flow-narrow" key="reflect">
          <h2 className="itw-flow-title itw-center">What did you observe about speech discrimination in noise?</h2>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: 16,
              margin: "24px 0",
              background: "var(--itw-panel)",
              padding: 20,
              borderRadius: 20,
              border: "1px solid var(--itw-border)",
            }}
          >
            <div style={{ textAlign: "center", padding: 12 }}>
              <div style={{ fontSize: 13, textTransform: "uppercase", color: "var(--itw-muted)", fontWeight: 700 }}>
                Run 1 (Quiet)
              </div>
              <div style={{ fontSize: 32, fontWeight: 900, color: "var(--itw-text)", margin: "8px 0" }}>
                {results.baseline ? `${results.baseline.time.toFixed(1)}s` : "—"}
              </div>
              <div style={{ fontSize: 13, color: "var(--itw-muted)" }}>0 acoustic competition</div>
            </div>
            <div style={{ textAlign: "center", padding: 12, borderLeft: "1px solid var(--itw-border)" }}>
              <div style={{ fontSize: 13, textTransform: "uppercase", color: "var(--itw-auditory)", fontWeight: 700 }}>
                Run 2 (Competing Noise)
              </div>
              <div style={{ fontSize: 32, fontWeight: 900, color: "var(--itw-auditory)", margin: "8px 0" }}>
                {results.unsupported ? `${results.unsupported.time.toFixed(1)}s` : "—"}
              </div>
              <div style={{ fontSize: 13, color: "var(--itw-muted)" }}>
                {results.unsupported ? "Phonetic masking & strain" : "—"}
              </div>
            </div>
          </div>

          <p className="itw-flow-lead" style={{ fontSize: 16, lineHeight: 1.6 }}>
            {results.baseline && results.unsupported && results.unsupported.time > results.baseline.time
              ? `In this round, background noise increased processing time by ${(results.unsupported.time - results.baseline.time).toFixed(1)} seconds. Notice how separating speech from background noise required intense cognitive effort even though your hearing is intact. Central auditory processing describes how the brain decodes sound, not ear sensitivity. This task is an observation of acoustic load, not an audiogram.`
              : "In this round, background noise required additional cognitive filtering. Central auditory processing describes how the brain decodes sound, not ear sensitivity. This task is an observation of acoustic load, not an audiogram."}
          </p>

          <FlowQuestions
            questions={AUDITORY_REFLECT_QS}
            answers={reflectionAnswers}
            onPick={(qi, oi) => {
              setReflectionAnswers((prev) => {
                const next = [...prev];
                next[qi] = oi;
                return next;
              });
            }}
          />

          <div className="itw-flow-nav" style={{ marginTop: 24 }}>
            <button type="button" className="itw-cta itw-cta-line" onClick={() => setStep("run_unsupported")}>
              Re-run Task
            </button>
            <button type="button" className="itw-cta itw-cta-dark" onClick={() => setStep("support")}>
              Try an Acoustic Support →
            </button>
          </div>
        </div>
      )}

      {step === "support" && (
        <div className="itw-flow-page itw-flow-narrow" key="support">
          <h2 className="itw-flow-title itw-center">Restore clarity: Choose an environmental support</h2>
          <p className="itw-flow-lead itw-center">
            Children with auditory processing differences benefit from multi-sensory visual cues and clean acoustic signals:
          </p>
          <div style={{ display: "grid", gap: 14, margin: "24px 0" }}>
            {AUDITORY_SUPPORT_CHOICES.map((s) => (
              <label
                key={s.id}
                style={{
                  display: "block",
                  padding: "16px 20px",
                  borderRadius: 18,
                  border: `2px solid ${chosenSupport === s.id ? "var(--itw-auditory)" : "var(--itw-border)"}`,
                  background: chosenSupport === s.id ? "rgba(44, 82, 130, 0.08)" : "var(--itw-panel)",
                  cursor: "pointer",
                  transition: "all 0.2s ease",
                }}
              >
                <div className="itw-support-card-content">
                  {s.art && (
                    <Illustration
                      artKey={s.art}
                      width={72}
                      height={72}
                      className="itw-support-thumb"
                      decorative
                    />
                  )}
                  <div className="itw-support-card-text">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                      <div style={{ fontWeight: 800, fontSize: 17, color: "var(--itw-text)" }}>{s.title}</div>
                      <span
                        style={{
                          fontSize: 11,
                          textTransform: "uppercase",
                          fontWeight: 800,
                          letterSpacing: "0.06em",
                          padding: "3px 10px",
                          borderRadius: 99,
                          background: "var(--itw-panel-2)",
                          color: "var(--itw-muted)",
                        }}
                      >
                        {s.tag}
                      </span>
                    </div>
                    {s.subtitle && <div style={{ fontSize: 13, fontWeight: 700, color: "var(--itw-muted)", marginBottom: 4 }}>{s.subtitle}</div>}
                    <div style={{ fontSize: 14, color: "var(--itw-muted)", lineHeight: 1.5 }}>{s.desc}</div>
                  </div>
                </div>
                <input
                  type="radio"
                  name="auditory-support"
                  value={s.id}
                  checked={chosenSupport === s.id}
                  onChange={() => setChosenSupport(s.id)}
                  style={{ display: "none" }}
                />
              </label>
            ))}
          </div>
          <div className="itw-flow-nav">
            <button type="button" className="itw-cta itw-cta-line" onClick={() => setStep("reflect")}>Back</button>
            <button type="button" className="itw-cta itw-cta-dark" onClick={() => setStep("run_supported")}>
              Run with Support →
            </button>
          </div>
        </div>
      )}

      {step === "run_supported" && (
        <div className="itw-flow-page" key="run_supported">
          <div className="itw-flow-readtop">
            <h2 className="itw-flow-title">Run 3: Supported by {AUDITORY_SUPPORT_CHOICES.find((s) => s.id === chosenSupport)?.title}</h2>
            <p className="itw-flow-lead" style={{ margin: 0 }}>
              {chosenSupport === "captions" && "Live visual captions reinforce the spoken instructions on the whiteboard."}
              {chosenSupport === "isolation" && "Teacher Remote Mic provides direct, clear acoustic access to the teacher's voice over ambient chatter."}
              {chosenSupport === "chunking" && "Segmented audio allows replay of discrete directions."}
            </p>
          </div>
          <AuditoryProcessingSim
            mode="supported"
            supportType={chosenSupport}
            onComplete={handleSupportedComplete}
            onAbort={() => setStep("support")}
          />
        </div>
      )}

      {step === "explain" && (
        <div className="itw-flow-page itw-flow-narrow" key="explain">
          <Illustration
            artKey="auditory-what-helps"
            width={1200}
            height={672}
            className="itw-art-what-helps"
            alt="Inclusive classroom where the teacher wears a direct lapel transmitter and speech is projected on a live captions display"
          />
          <h2 className="itw-flow-title itw-center">What this means in everyday life</h2>
          <p className="itw-flow-lead itw-center">
            {results.supported && results.unsupported
              ? `Supported time was ${results.supported.time.toFixed(1)}s (versus ${results.unsupported.time.toFixed(1)}s in noise). Environmental supports ensure that hearing what is said translates into understanding.`
              : "Acoustic and visual accommodations allow every child to catch essential directions without exhausting mental strain."}
          </p>

          <div className="itw-flow-explain" style={{ margin: "24px 0" }}>
            <h3 style={{ fontSize: 18, fontWeight: 800, marginBottom: 8, color: "var(--itw-text)" }}>
              Understanding Auditory Figure-Ground Perception
            </h3>
            <p style={{ fontSize: 15, lineHeight: 1.6, color: "var(--itw-text)", marginBottom: 16 }}>
              Central Auditory Processing Disorder (CAPD/APD) is not a problem with the ears or hearing thresholds; pure-tone
              audiograms almost always return completely normal results. The difference lies in the central auditory nervous
              system’s ability to separate target speech from competing ambient noise (auditory figure-ground discrimination).
            </p>
            <p style={{ fontSize: 15, lineHeight: 1.6, color: "var(--itw-text)" }}>
              In busy, tiled Indian classrooms with high reverberation, fans, and street traffic, an APD student may catch only
              isolated consonants. Accommodations such as preferential seating, FM listening systems, and pairing spoken directions
              with written bullet points prevent these students from falling behind.
            </p>
            <p style={{ fontSize: 14, color: "var(--itw-muted)", fontStyle: "italic", marginTop: 12 }}>
              Note: Spoken instructions in this activity are in English. In multilingual environments, acoustic clarity interacts with language familiarity and vocabulary.
            </p>
            <p style={{ fontSize: 14.5, lineHeight: 1.6, color: "var(--itw-text)", marginTop: 12 }}>
              <strong>Clinical Assessment &amp; Differential Diagnosis:</strong> An official diagnosis of Auditory Processing Disorder (APD) can only be established by a licensed audiologist using specialized behavioral and electrophysiological test batteries in a sound-treated booth. APD frequently co-occurs with and must be carefully distinguished from speech-language impairments, attention differences (ADHD), and typical auditory fatigue.
            </p>
          </div>

          <div style={{ margin: "28px 0" }}>
            <div className="itw-block-label" style={{ marginBottom: 12 }}>Indian Prevalence &amp; Clinical Context</div>
            <FactsGrid
              facts={[
                {
                  num: "~3% – 5%",
                  label: "of school-aged children experience Central Auditory Processing differences, often misdiagnosed as attention deficits",
                  src: "American Academy of Audiology (AAA) & AIISH Mysore Clinical Guidelines",
                },
                {
                  num: "Signal Clarity",
                  label: "In reverberant classrooms with ceiling fans and echo, background noise masks weak speech consonants; remote microphone systems deliver direct acoustic clarity to the listener",
                  src: "All India Institute of Speech and Hearing (AIISH Mysore) Classroom Acoustics Studies",
                },
                {
                  num: "Multilingual",
                  label: "Navigating bilingual Indian environments adds acoustic phonetic processing load, amplifying the need for visual captions",
                  src: "Indian Journal of Otolaryngology and Head & Neck Surgery",
                },
              ]}
              note="Auditory processing describes neural speech perception, not ear sensitivity. Simple accommodations like preferential seating, visual summaries, and personal FM systems restore complete clarity."
              onComplete={() => {}}
            />
          </div>

          <div style={{ margin: "32px 0" }}>
            <h3 style={{ fontSize: 20, fontWeight: 800, marginBottom: 14, color: "var(--itw-text)" }}>
              Actionable Strategies That Help
            </h3>
            <StrategyTabs
              home={[
                "Gain the child’s gentle visual attention (a tap on the shoulder, eye contact) before speaking important instructions.",
                "Reduce competing domestic sound: turn down televisions or kitchen appliances when explaining tasks.",
                "Ask the child to paraphrase what they heard in their own words rather than asking “did you understand?”.",
                "Break multi-step household chores into single, sequential instructions with visual checklists.",
              ]}
              classroom={[
                "Seat the student near the front of the classroom, away from open windows, doors, and noisy ceiling fans.",
                "Always write homework directions and deadlines on the whiteboard in addition to announcing them verbally.",
                "Use an FM personal listening system or teacher microphone where available in large reverberant rooms.",
                "Slow down your speaking tempo slightly and pause between sentences to allow phonetic processing.",
              ]}
            />
          </div>

          <div className="itw-flow-nav" style={{ marginTop: 32 }}>
            <button type="button" className="itw-cta itw-cta-line" onClick={() => setStep("instructions")}>
              Try Auditory Processing flow again
            </button>
            <button type="button" className="itw-cta itw-cta-dark" onClick={() => setStep("next")}>
              Next Steps →
            </button>
          </div>
          <HelpFooter />
        </div>
      )}

      {step === "next" && (
        <div className="itw-flow-page itw-flow-narrow" key="next">
          <h2 className="itw-flow-title itw-center">Clarity begins with listening environments</h2>
          <p className="itw-flow-lead itw-center">
            When we pair speech with visual anchors and clean acoustics, we build inclusive spaces where every child can learn without strain.
          </p>
          <div className="itw-flow-nav itw-flow-nav-center">
            <a className="itw-cta itw-cta-dark" href="/assessments">Take an Assessment →</a>
            <a className="itw-cta itw-cta-line" href="/consult">Book a Consultation →</a>
          </div>
          <h3 className="itw-flow-h3">Explore More Experiences</h3>
          <div className="itw-flow-more">
            {more.map((m) => (
              <button
                type="button"
                key={m.key}
                className="itw-flow-more-card"
                data-m={m.key}
                onClick={() => onNavigate(m.key)}
              >
                <b>{m.name}</b>
                <span>{m.tag}</span>
                <i aria-hidden="true">→</i>
              </button>
            ))}
          </div>
          <div className="itw-flow-nav itw-flow-nav-center">
            <button type="button" className="itw-cta itw-cta-line" onClick={() => setStep("explain")}>Back</button>
            <button type="button" className="itw-cta itw-cta-line" onClick={onBack}>All experiences</button>
          </div>
        </div>
      )}
    </section>
  );
}

/* ================= EXECUTIVE FUNCTIONING: Where Do I Start? ================= */

const EXEC_STEPS = [
  { key: "instructions", label: "Instructions" },
  { key: "run_baseline", label: "Run 1 (Single Step)" },
  { key: "unsupported_intro", label: "Morning Scramble Brief" },
  { key: "run_unsupported", label: "Run 2 (Competing Pile)" },
  { key: "reflect", label: "Reflect & Compare" },
  { key: "support", label: "Support Experiment" },
  { key: "explain", label: "Understanding & Action" },
];

const EXEC_STEP_INDEX = {
  instructions: 0,
  run_baseline: 1,
  unsupported_intro: 2,
  run_unsupported: 3,
  reflect: 4,
  support: 5,
  run_supported: 5,
  explain: 6,
};

const EXEC_REFLECT_QS = [
  {
    q: "During the unorganized morning task scramble, where did you notice the executive friction?",
    options: [
      "All 5 tasks felt equally urgent, making it difficult to decide which one to initiate first.",
      "Hitting a hidden prerequisite (like packing a bag before finishing homework) broke my mental rhythm.",
      "Keeping track of elapsed time while sequencing dependencies created cognitive overload.",
      "Having a Now / Next / Later board or Visual Dependency Map eliminated hesitation about where to begin.",
    ],
  },
];

const EXEC_SUPPORT_CHOICES = [
  {
    id: "nnl",
    title: "Now / Next / Later 3-Column Board",
    subtitle: "Separates immediate action from subsequent steps",
    desc: "Groups morning routines into 3 clear time horizons: what to do right now, what unlocks next, and what to finish later.",
    tag: "Visual Organization",
    art: "support-exec-nnl",
  },
  {
    id: "roadmap",
    title: "Visual Dependency Map",
    subtitle: "Illustrates what depends on what",
    desc: "Displays an illustrative visual roadmap with clear prerequisite connections so the order of execution is immediately apparent.",
    tag: "Structural Scaffolding",
    art: "support-exec-roadmap",
  },
  {
    id: "one_step",
    title: "One-Next-Step Decomposition",
    subtitle: "Surfaces only the single immediate action",
    desc: "Completely hides the overwhelming multi-task list, presenting only the single immediate next action in a focused card.",
    tag: "Executive Scaffolding",
    art: "support-exec-onestep",
  },
];

const EXEC_TASKS = [
  { id: "slip", title: "1. Sign Science Museum Field Trip Slip", desc: "Parent is leaving in 5 minutes! Must be signed before bag packing.", category: "prereq", unlocks: "pack" },
  { id: "math", title: "2. Complete the Last 2 Maths Problems", desc: "Science and maths worksheet due today. Must finish before packing.", category: "prereq", unlocks: "pack" },
  { id: "uniform", title: "3. Put on School Uniform & Shoes", desc: "Cannot leave house without proper dress code.", category: "routine", unlocks: "bus" },
  { id: "pack", title: "4. Pack Backpack with Books & Signed Slip", desc: "Requires signed slip + finished maths worksheet inside.", category: "next", requires: ["slip", "math"] },
  { id: "breakfast", title: "5. Eat Nutritious Morning Breakfast", desc: "Fuel for the day before walking out to the bus stop.", category: "routine", unlocks: "bus" },
];

function ExecutiveFunctioningSim({ mode = "baseline", supportType = "nnl", onComplete, onAbort }) {
  const { soundOn } = useContext(SettingsContext);
  const [completedTasks, setCompletedTasks] = useState([]);
  const [errorMsg, setErrorMsg] = useState(null);
  const [blockedAttempts, setBlockedAttempts] = useState(0);
  const [elapsed, setElapsed] = useState(0);

  const startTimeRef = useRef(0);
  const timerRef = useRef(null);
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    startTimeRef.current = performance.now();
    timerRef.current = setInterval(() => {
      setElapsed(parseFloat(((performance.now() - startTimeRef.current) / 1000).toFixed(1)));
    }, 100);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const handleTaskClick = (task) => {
    setErrorMsg(null);

    // Prerequisite checks
    if (task.requires) {
      const missing = task.requires.filter((r) => !completedTasks.includes(r));
      if (missing.length > 0) {
        if (soundOn) audio.cue("flicker");
        const missingNames = missing
          .map((mId) => EXEC_TASKS.find((t) => t.id === mId)?.title)
          .filter(Boolean)
          .join(" AND ");
        setBlockedAttempts((n) => n + 1);
        setErrorMsg(`Blocked Dependency: "${task.title}" requires completing [${missingNames}] first.`);
        return;
      }
    }

    if (soundOn) audio.cue("tap");
    const next = [...completedTasks, task.id];
    setCompletedTasks(next);

    const targetTotal = mode === "baseline" ? 1 : EXEC_TASKS.length;
    if (next.length >= targetTotal) {
      if (timerRef.current) clearInterval(timerRef.current);
      if (soundOn) audio.cue("slam");
      onCompleteRef.current?.({
        time: parseFloat(((performance.now() - startTimeRef.current) / 1000).toFixed(1)),
        tasksCount: next.length,
        blockedAttempts,
      });
    }
  };

  // One-Next-Step support filter: show only first incomplete task
  const nextPendingTask = EXEC_TASKS.find((t) => !completedTasks.includes(t.id));

  return (
    <div style={{ background: "var(--itw-panel-2)", padding: 24, borderRadius: 20, border: "1.5px solid var(--itw-border)" }} role="region" aria-label="Executive Functioning Morning Planning Task">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <div>
          <span style={{ fontSize: 11, fontWeight: 800, textTransform: "uppercase", color: "var(--itw-executive)", letterSpacing: "0.08em" }}>
            Morning Routine • 7:30 AM (Bus in 25 mins)
          </span>
          <h3 style={{ fontSize: 20, fontWeight: 800, color: "var(--itw-text)", margin: "4px 0" }}>
            {mode === "baseline" ? "Run 1: Single Structured Action Step" : "Prioritize & Complete All 5 Tasks"}
          </h3>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ fontSize: 13, fontFamily: "var(--font-mono)", fontWeight: 700, color: "var(--itw-muted)", display: "flex", alignItems: "center", gap: 6 }}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <circle cx="12" cy="12" r="10" />
              <polyline points="12 6 12 12 16 14" />
            </svg>
            {elapsed.toFixed(1)}s
          </span>
          <button type="button" className="itw-pill-btn" onClick={onAbort}>Exit</button>
        </div>
      </div>

      {errorMsg && (
        <div style={{ background: "rgba(217, 56, 30, 0.1)", border: "1.5px solid rgba(217, 56, 30, 0.4)", borderRadius: 12, padding: "12px 16px", color: "#b3240e", fontSize: 13.5, fontWeight: 700, marginBottom: 16, display: "flex", alignItems: "center", gap: 8 }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
            <path d="M7 11V7a5 5 0 0 1 10 0v4" />
          </svg>
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Visual Dependency Map Overlay if active */}
      {mode === "supported" && supportType === "roadmap" && (
        <div className="itw-dep-map" style={{ marginBottom: 20 }}>
          <div style={{ fontSize: 13, fontWeight: 800, color: "var(--itw-executive)", marginBottom: 10, display: "flex", alignItems: "center", gap: 6 }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <circle cx="6" cy="6" r="3" />
              <circle cx="18" cy="18" r="3" />
              <line x1="6" y1="9" x2="6" y2="18" />
              <line x1="6" y1="18" x2="18" y2="18" />
            </svg>
            Visual Dependency Sequence Roadmap (Prerequisites Identified)
          </div>
          <div className="itw-dep-item" style={{ background: "rgba(46, 125, 50, 0.08)", marginBottom: 6 }}>
            <span>1. Sign Field Trip Slip</span>
            <span style={{ fontWeight: 800, color: "var(--itw-executive)" }}>→</span>
            <span>4. Pack Backpack</span>
            <span style={{ fontWeight: 800, color: "var(--itw-executive)" }}>→</span>
            <span>Ready for School Bus</span>
          </div>
          <div className="itw-dep-item" style={{ background: "rgba(46, 125, 50, 0.08)" }}>
            <span>2. Complete Math Homework</span>
            <span style={{ fontWeight: 800, color: "var(--itw-executive)" }}>→</span>
            <span>4. Pack Backpack</span>
          </div>
        </div>
      )}

      {/* One-Next-Step Accommodation */}
      {mode === "supported" && supportType === "one_step" && nextPendingTask && (
        <div style={{ background: "var(--itw-panel)", border: "2px solid var(--itw-executive)", borderRadius: 16, padding: 24, textAlign: "center", margin: "16px 0" }}>
          <div style={{ fontSize: 12, fontWeight: 800, textTransform: "uppercase", color: "var(--itw-executive)", letterSpacing: "0.08em", marginBottom: 6 }}>
            One-Next-Step Scaffolding: Focus Exclusively on This Action
          </div>
          <h4 style={{ fontSize: 22, fontWeight: 800, color: "var(--itw-text)", marginBottom: 8 }}>
            {nextPendingTask.title}
          </h4>
          <p style={{ fontSize: 15, color: "var(--itw-muted)", maxWidth: "46ch", margin: "0 auto 20px" }}>
            {nextPendingTask.desc}
          </p>
          <button
            type="button"
            className="itw-cta itw-cta-dark"
            onClick={() => handleTaskClick(nextPendingTask)}
          >
            Complete This Action ✓
          </button>
        </div>
      )}

      {/* Now / Next / Later 3-Column Board */}
      {mode === "supported" && supportType === "nnl" && (
        <div className="itw-nnl-kanban">
          <div className="itw-kanban-col">
            <div className="itw-kanban-header">
              <span className="itw-kanban-title" style={{ color: "var(--itw-executive)" }}>
                1. NOW (Immediate)
              </span>
              <span style={{ fontSize: 11, fontWeight: 700, color: "var(--itw-muted)" }}>Do First</span>
            </div>
            {EXEC_TASKS.filter((t) => t.category === "prereq").map((task) => {
              const isDone = completedTasks.includes(task.id);
              return (
                <button
                  key={task.id}
                  type="button"
                  className={`itw-dep-task-card${isDone ? " itw-completed" : ""}`}
                  disabled={isDone}
                  onClick={() => handleTaskClick(task)}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontSize: 11, fontWeight: 800, color: isDone ? "#10b981" : "var(--itw-executive)" }}>
                      {isDone ? "✓ Completed" : "Ready to Start"}
                    </span>
                  </div>
                  <div style={{ fontWeight: 800, fontSize: 14, color: "var(--itw-text)" }}>{task.title}</div>
                  <div style={{ fontSize: 12, color: "var(--itw-muted)" }}>{task.desc}</div>
                </button>
              );
            })}
          </div>

          <div className="itw-kanban-col">
            <div className="itw-kanban-header">
              <span className="itw-kanban-title" style={{ color: "var(--itw-autism)" }}>
                2. NEXT (Dependencies)
              </span>
              <span style={{ fontSize: 11, fontWeight: 700, color: "var(--itw-muted)" }}>Unlocks next</span>
            </div>
            {EXEC_TASKS.filter((t) => t.category === "next").map((task) => {
              const isDone = completedTasks.includes(task.id);
              const isReady = task.requires && task.requires.every((r) => completedTasks.includes(r));
              return (
                <button
                  key={task.id}
                  type="button"
                  className={`itw-dep-task-card${isDone ? " itw-completed" : ""}${!isReady && !isDone ? " itw-locked" : ""}`}
                  disabled={isDone}
                  onClick={() => handleTaskClick(task)}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontSize: 11, fontWeight: 800, color: isDone ? "#10b981" : isReady ? "var(--itw-autism)" : "var(--itw-muted)" }}>
                      {isDone ? "✓ Completed" : isReady ? "Unlocked & Ready" : "Locked: Requires 1 & 2"}
                    </span>
                  </div>
                  <div style={{ fontWeight: 800, fontSize: 14, color: "var(--itw-text)" }}>{task.title}</div>
                  <div style={{ fontSize: 12, color: "var(--itw-muted)" }}>{task.desc}</div>
                </button>
              );
            })}
          </div>

          <div className="itw-kanban-col">
            <div className="itw-kanban-header">
              <span className="itw-kanban-title" style={{ color: "var(--itw-speech)" }}>
                3. LATER (Departure)
              </span>
              <span style={{ fontSize: 11, fontWeight: 700, color: "var(--itw-muted)" }}>Before bus</span>
            </div>
            {EXEC_TASKS.filter((t) => t.category === "routine").map((task) => {
              const isDone = completedTasks.includes(task.id);
              return (
                <button
                  key={task.id}
                  type="button"
                  className={`itw-dep-task-card${isDone ? " itw-completed" : ""}`}
                  disabled={isDone}
                  onClick={() => handleTaskClick(task)}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontSize: 11, fontWeight: 800, color: isDone ? "#10b981" : "var(--itw-speech)" }}>
                      {isDone ? "✓ Completed" : "Ready"}
                    </span>
                  </div>
                  <div style={{ fontWeight: 800, fontSize: 14, color: "var(--itw-text)" }}>{task.title}</div>
                  <div style={{ fontSize: 12, color: "var(--itw-muted)" }}>{task.desc}</div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Standard Board for baseline / unsupported / roadmap */}
      {!(mode === "supported" && (supportType === "one_step" || supportType === "nnl")) && (
        <p className="itw-exec-instruction">
          {mode === "baseline"
            ? "Tap the task to complete it."
            : "Tap the tasks in the order you think they must happen. Some tasks need others finished first, and the bus leaves soon."}
        </p>
      )}
      {!(mode === "supported" && (supportType === "one_step" || supportType === "nnl")) && (
        <div className="itw-exec-board">
          {(mode === "baseline" ? [EXEC_TASKS[0]] : EXEC_TASKS).map((task) => {
            const isDone = completedTasks.includes(task.id);
            const isLocked = task.requires && task.requires.some((r) => !completedTasks.includes(r));
            return (
              <button
                key={task.id}
                type="button"
                className={`itw-exec-task-card${isDone ? " itw-task-done" : ""}${isLocked ? " itw-task-locked" : ""}`}
                disabled={isDone}
                onClick={() => handleTaskClick(task)}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span style={{ fontSize: 12, fontWeight: 800, textTransform: "uppercase", color: isDone ? "#10b981" : isLocked ? "#d9381e" : "var(--itw-executive)", display: "flex", alignItems: "center", gap: 5 }}>
                    {isDone ? (
                      <>
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                        Done
                      </>
                    ) : isLocked ? (
                      <>
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                          <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                        </svg>
                        Prerequisite needed
                      </>
                    ) : (
                      "Ready to Start"
                    )}
                  </span>
                  <span style={{ fontSize: 11, padding: "2px 8px", borderRadius: 99, background: "var(--itw-panel-2)", color: "var(--itw-muted)" }}>
                    {task.category}
                  </span>
                </div>
                <div style={{ fontWeight: 800, fontSize: 15, color: "var(--itw-text)" }}>{task.title}</div>
                <div style={{ fontSize: 13, color: "var(--itw-muted)", lineHeight: 1.4 }}>{task.desc}</div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function ExecutiveFunctioningModule({ onBack, onNavigate }) {
  const [step, setStep] = useState("intro");
  const [results, setResults] = useState({ baseline: null, unsupported: null, supported: null });
  const [chosenSupport, setChosenSupport] = useState("nnl");
  const [reflectionAnswers, setReflectionAnswers] = useState([null]);

  const stepIndex = EXEC_STEP_INDEX[step];
  const more = MODULES.filter((m) => m.key !== "executive");

  const handleBaselineComplete = (data) => {
    setResults((prev) => ({ ...prev, baseline: data }));
    setStep("unsupported_intro");
  };

  const handleUnsupportedComplete = (data) => {
    setResults((prev) => ({ ...prev, unsupported: data }));
    setStep("reflect");
  };

  const handleSupportedComplete = (data) => {
    setResults((prev) => ({ ...prev, supported: data }));
    setStep("explain");
  };

  return (
    <section className="itw-view itw-module itw-flow" data-accent="executive">
      <FlowCrumbs name="Executive Functioning" onBack={onBack} />
      {stepIndex !== undefined && <FlowStepper steps={EXEC_STEPS} current={stepIndex} />}

      {step === "intro" && (
        <div className="itw-flow-page itw-flow-intro" key="intro">
          <div>
            <h2 className="itw-flow-title">Executive Functioning</h2>
            <div className="itw-flow-sub">Where Do I Start?</div>
            <p className="itw-flow-lead">
              Executive functions are the brain’s management system: organizing, prioritizing, initiating, and holding
              steps in working memory. When multiple tasks arrive simultaneously without clear external scaffolding,
              everything feels equally urgent, leading to hesitation and difficulty determining where to start rather than a lack of motivation.
            </p>
            <ul className="itw-flow-meta">
              <li><span aria-hidden="true">•</span> Takes 2–3 minutes</li>
              <li><span aria-hidden="true">•</span> Morning routine prioritization exercise</li>
              <li><span aria-hidden="true">•</span> Empathy exercise, not a diagnostic test</li>
            </ul>
            <button type="button" className="itw-cta itw-cta-dark" onClick={() => setStep("instructions")}>
              Start the Experience →
            </button>
          </div>
          <IntroVignette moduleKey="executive" />
        </div>
      )}

      {step === "instructions" && (
        <div className="itw-flow-page itw-flow-narrow" key="instructions">
          <div className="itw-scene-plate">
            <Illustration artKey="executive-environment" width={1200} height={672} className="itw-scene-plate-img" />
            <div className="itw-scene-plate-overlay">
              <span className="itw-scene-tag">📍 Setting • Morning Organization & Planning Desk</span>
              <p className="itw-scene-caption">Sorting priorities, managing sequential steps, and holding multiple deadlines in active working memory.</p>
            </div>
          </div>
          <h2 className="itw-flow-title itw-center">Before you begin Run 1</h2>
          <p className="itw-flow-lead itw-center">
            You will test your prioritization during a busy school morning routine.
          </p>
          <ul className="itw-flow-list">
            <li><span aria-hidden="true">•</span> In Run 1, you will complete a single structured action to understand the interface.</li>
            <li><span aria-hidden="true">•</span> In Run 2, you will manage 5 competing tasks with hidden dependencies and time pressure.</li>
            <li><span aria-hidden="true">•</span> In Run 3, test how Now / Next / Later boards and Visual Dependency Maps provide actionable clarity.</li>
          </ul>
          <div className="itw-flow-nav">
            <button type="button" className="itw-cta itw-cta-line" onClick={() => setStep("intro")}>Back</button>
            <button type="button" className="itw-cta itw-cta-dark" onClick={() => setStep("run_baseline")}>
              Start Run 1 (Single Step) →
            </button>
          </div>
        </div>
      )}

      {step === "run_baseline" && (
        <div className="itw-flow-page" key="run_baseline">
          <div className="itw-flow-readtop">
            <h2 className="itw-flow-title">Run 1: Single Structured Action</h2>
            <p className="itw-flow-lead" style={{ margin: 0 }}>Notice how simple execution is when only one isolated action is presented.</p>
          </div>
          <ExecutiveFunctioningSim mode="baseline" onComplete={handleBaselineComplete} onAbort={() => setStep("instructions")} />
        </div>
      )}

      {step === "unsupported_intro" && (
        <div className="itw-flow-page itw-flow-narrow" key="unsupported_intro">
          <Illustration
            artKey="executive-run-brief"
            width={1200}
            height={672}
            className="itw-art-run-brief"
            alt="Morning hallway with unzipped backpack, field trip permission slip, tiffin box, and shoes needing immediate sequencing"
          />
          <h2 className="itw-flow-title itw-center">Now, Run 2: The Morning Scramble</h2>
          <p className="itw-flow-lead itw-center">
            It is 7:30 AM. The school bus arrives in 25 minutes. 5 competing tasks are on your list, and some require prerequisites!
          </p>
          <ul className="itw-flow-list">
            <li><span aria-hidden="true">•</span> You cannot pack your backpack until the field trip slip is signed and the maths homework is finished.</li>
            <li><span aria-hidden="true">•</span> Notice how holding dependencies in working memory while sequencing tasks creates cognitive friction.</li>
          </ul>
          <div className="itw-flow-nav">
            <button type="button" className="itw-cta itw-cta-line" onClick={() => setStep("run_baseline")}>Back to Run 1</button>
            <button type="button" className="itw-cta itw-cta-dark" onClick={() => setStep("run_unsupported")}>
              Start Run 2 (Competing Pile) →
            </button>
          </div>
        </div>
      )}

      {step === "run_unsupported" && (
        <div className="itw-flow-page" key="run_unsupported">
          <div className="itw-flow-readtop">
            <h2 className="itw-flow-title">Run 2: Competing Tasks Without Scaffolding</h2>
            <p className="itw-flow-lead" style={{ margin: 0 }}>Navigate dependencies to prepare for school on time.</p>
          </div>
          <ExecutiveFunctioningSim mode="unsupported" onComplete={handleUnsupportedComplete} onAbort={() => setStep("unsupported_intro")} />
        </div>
      )}

      {step === "reflect" && (
        <div className="itw-flow-page itw-flow-narrow" key="reflect">
          <h2 className="itw-flow-title itw-center">What did you observe about task initiation and sequencing?</h2>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: 16,
              margin: "24px 0",
              background: "var(--itw-panel)",
              padding: 20,
              borderRadius: 20,
              border: "1px solid var(--itw-border)",
            }}
          >
            <div style={{ textAlign: "center", padding: 12 }}>
              <div style={{ fontSize: 13, textTransform: "uppercase", color: "var(--itw-muted)", fontWeight: 700 }}>
                Run 1 (Single Task)
              </div>
              <div style={{ fontSize: 32, fontWeight: 900, color: "var(--itw-text)", margin: "8px 0" }}>
                {results.baseline ? `${results.baseline.time.toFixed(1)}s` : "—"}
              </div>
              <div style={{ fontSize: 13, color: "var(--itw-muted)" }}>0 sequencing decisions</div>
            </div>
            <div style={{ textAlign: "center", padding: 12, borderLeft: "1px solid var(--itw-border)" }}>
              <div style={{ fontSize: 13, textTransform: "uppercase", color: "var(--itw-executive)", fontWeight: 700 }}>
                Run 2 (Competing Pile)
              </div>
              <div style={{ fontSize: 32, fontWeight: 900, color: "var(--itw-executive)", margin: "8px 0" }}>
                {results.unsupported ? `${results.unsupported.time.toFixed(1)}s` : "—"}
              </div>
              <div style={{ fontSize: 13, color: "var(--itw-muted)" }}>
                {results.unsupported
                  ? `${results.unsupported.blockedAttempts || 0} blocked attempt${results.unsupported.blockedAttempts === 1 ? "" : "s"}`
                  : "—"}
              </div>
            </div>
          </div>

          <p className="itw-flow-lead" style={{ fontSize: 16, lineHeight: 1.6 }}>
            {results.baseline && results.unsupported && results.unsupported.time > results.baseline.time
              ? `In this round, tracking dependencies and priorities changed your task time by ${(results.unsupported.time - results.baseline.time).toFixed(1)} seconds. Notice how deciding which task to begin and holding prerequisites in memory created hesitation. Executive functioning differences affect execution and sequencing, not intelligence or willpower. This task is an observation of organizational scaffolding, not a diagnostic test.`
              : "In this round, tracking dependencies and priorities required additional cognitive overhead. Executive functioning differences affect execution and sequencing, not intelligence or willpower. This task is an observation of organizational scaffolding, not a diagnostic test."}
          </p>

          <FlowQuestions
            questions={EXEC_REFLECT_QS}
            answers={reflectionAnswers}
            onPick={(qi, oi) => {
              setReflectionAnswers((prev) => {
                const next = [...prev];
                next[qi] = oi;
                return next;
              });
            }}
          />

          <div className="itw-flow-nav" style={{ marginTop: 24 }}>
            <button type="button" className="itw-cta itw-cta-line" onClick={() => setStep("run_unsupported")}>
              Re-run Task
            </button>
            <button type="button" className="itw-cta itw-cta-dark" onClick={() => setStep("support")}>
              Try an Organizational Support →
            </button>
          </div>
        </div>
      )}

      {step === "support" && (
        <div className="itw-flow-page itw-flow-narrow" key="support">
          <h2 className="itw-flow-title itw-center">Deconstruct the pile: Choose a support</h2>
          <p className="itw-flow-lead itw-center">
            Children with executive functioning differences excel when multi-step routines are broken down visually:
          </p>
          <div style={{ display: "grid", gap: 14, margin: "24px 0" }}>
            {EXEC_SUPPORT_CHOICES.map((s) => (
              <label
                key={s.id}
                style={{
                  display: "block",
                  padding: "16px 20px",
                  borderRadius: 18,
                  border: `2px solid ${chosenSupport === s.id ? "var(--itw-executive)" : "var(--itw-border)"}`,
                  background: chosenSupport === s.id ? "rgba(46, 125, 50, 0.08)" : "var(--itw-panel)",
                  cursor: "pointer",
                  transition: "all 0.2s ease",
                }}
              >
                <div className="itw-support-card-content">
                  {s.art && (
                    <Illustration
                      artKey={s.art}
                      width={72}
                      height={72}
                      className="itw-support-thumb"
                      decorative
                    />
                  )}
                  <div className="itw-support-card-text">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                      <div style={{ fontWeight: 800, fontSize: 17, color: "var(--itw-text)" }}>{s.title}</div>
                      <span
                        style={{
                          fontSize: 11,
                          textTransform: "uppercase",
                          fontWeight: 800,
                          letterSpacing: "0.06em",
                          padding: "3px 10px",
                          borderRadius: 99,
                          background: "var(--itw-panel-2)",
                          color: "var(--itw-muted)",
                        }}
                      >
                        {s.tag}
                      </span>
                    </div>
                    {s.subtitle && <div style={{ fontSize: 13, fontWeight: 700, color: "var(--itw-muted)", marginBottom: 4 }}>{s.subtitle}</div>}
                    <div style={{ fontSize: 14, color: "var(--itw-muted)", lineHeight: 1.5 }}>{s.desc}</div>
                  </div>
                </div>
                <input
                  type="radio"
                  name="exec-support"
                  value={s.id}
                  checked={chosenSupport === s.id}
                  onChange={() => setChosenSupport(s.id)}
                  style={{ display: "none" }}
                />
              </label>
            ))}
          </div>
          <div className="itw-flow-nav">
            <button type="button" className="itw-cta itw-cta-line" onClick={() => setStep("reflect")}>Back</button>
            <button type="button" className="itw-cta itw-cta-dark" onClick={() => setStep("run_supported")}>
              Run with Support →
            </button>
          </div>
        </div>
      )}

      {step === "run_supported" && (
        <div className="itw-flow-page" key="run_supported">
          <div className="itw-flow-readtop">
            <h2 className="itw-flow-title">Run 3: Supported by {EXEC_SUPPORT_CHOICES.find((s) => s.id === chosenSupport)?.title}</h2>
            <p className="itw-flow-lead" style={{ margin: 0 }}>
              {chosenSupport === "one_step" && "One-Next-Step hides the mountain and surfaces only the single immediate action."}
              {chosenSupport === "nnl" && "Now / Next / Later categorizes tasks into 3 clear time horizons so you know exactly where to begin."}
              {chosenSupport === "roadmap" && "Visual Dependency Map illustrates what depends on what so sequencing is intuitive."}
            </p>
          </div>
          <ExecutiveFunctioningSim
            mode="supported"
            supportType={chosenSupport}
            onComplete={handleSupportedComplete}
            onAbort={() => setStep("support")}
          />
        </div>
      )}

      {step === "explain" && (
        <div className="itw-flow-page itw-flow-narrow" key="explain">
          <Illustration
            artKey="executive-what-helps"
            width={1200}
            height={672}
            className="itw-art-what-helps"
            alt="Student smiling proudly in front of a colorful 3-column Now / Next / Later morning schedule board with bag ready"
          />
          <h2 className="itw-flow-title itw-center">What this means in everyday life</h2>
          <p className="itw-flow-lead itw-center">
            {results.supported && results.unsupported
              ? `Supported time was ${results.supported.time.toFixed(1)}s (versus ${results.unsupported.time.toFixed(1)}s when unsupported). Breaking routines into visible steps unlocks self-sufficiency.`
              : "Visual sequencing and single-step decomposition transform overwhelming routines into manageable actions."}
          </p>

          <div className="itw-flow-explain" style={{ margin: "24px 0" }}>
            <h3 style={{ fontSize: 18, fontWeight: 800, marginBottom: 8, color: "var(--itw-text)" }}>
              Understanding Executive Functioning
            </h3>
            <p style={{ fontSize: 15, lineHeight: 1.6, color: "var(--itw-text)", marginBottom: 16 }}>
              Executive functions encompass working memory, cognitive flexibility, and inhibitory control. They reside in
              the prefrontal cortex and govern our ability to initiate tasks, anticipate deadlines, estimate time, and organize
              materials.
            </p>
            <p style={{ fontSize: 14.5, lineHeight: 1.6, color: "var(--itw-text)", marginBottom: 16 }}>
              <strong>Clinical &amp; Diagnostic Distinction:</strong> Executive functioning is not a standalone psychiatric diagnosis in the DSM-5; rather, it describes a suite of core neurocognitive processes coordinated by the prefrontal cortex. Executive differences commonly co-occur with ADHD, autism, specific learning differences, and stress.
            </p>
            <p style={{ fontSize: 15, lineHeight: 1.6, color: "var(--itw-text)" }}>
              When a child hesitates or leaves multi-step projects until the last hour, it is rarely due to apathy or defiance.
              The sheer cognitive load of deciding <i>which</i> step to begin creates initiation hesitation. Providing
              visual dependency maps, Now / Next / Later boards, and single-step decomposition removes this barrier.
            </p>
          </div>

          <div style={{ margin: "28px 0" }}>
            <div className="itw-block-label" style={{ marginBottom: 12 }}>Indian Prevalence &amp; Clinical Context</div>
            <FactsGrid
              facts={[
                {
                  num: "30% – 40%",
                  label: "co-occurrence with ADHD, autism, dyslexia, and stress; executive differences are widespread across paediatric neurotypes",
                  src: "Diamond (2013), Executive Functions Annual Review of Psychology",
                },
                {
                  num: "Task Initiation",
                  label: "Difficulty starting tasks is a working-memory gating difference, not defiance or poor work ethic",
                  src: "Dawson & Guare (2018), Executive Skills in Children and Adolescents",
                },
                {
                  num: "External Scaffolding",
                  label: "Using visible checklists, visual timers, and step chunking offloads working memory and fosters autonomy",
                  src: "Indian Academy of Pediatrics Clinical Guidelines on Adolescent Mental Health",
                },
              ]}
              note="Executive functioning governs planning and initiation. Externalizing steps with visual checklists and timers enables children to overcome overwhelm and build lifelong independence."
              onComplete={() => {}}
            />
          </div>

          <div style={{ margin: "32px 0" }}>
            <h3 style={{ fontSize: 20, fontWeight: 800, marginBottom: 14, color: "var(--itw-text)" }}>
              Actionable Strategies That Help
            </h3>
            <StrategyTabs
              home={[
                "Replace broad instructions like “clean your room” with specific atomic steps: “Put the books on the shelf first”.",
                "Use a visual analog timer (like a Time Timer) to make remaining time visible rather than abstract.",
                "Post a morning and evening visual schedule by the bedroom door with Velcro or checkmark toggles.",
                "Practice backward planning: start at the deadline and map out milestone checkpoints backwards.",
              ]}
              classroom={[
                "Break large multi-week term papers into graded weekly milestones (outline, bibliography, draft).",
                "Provide an organized binder system with labeled color-coded folders for each subject.",
                "Provide an explicit transition warning 2–3 minutes before switching subjects or activities.",
                "Allow students to begin assignments with the easiest step first to build task initiation momentum.",
              ]}
            />
          </div>

          <div className="itw-flow-nav" style={{ marginTop: 32 }}>
            <button type="button" className="itw-cta itw-cta-line" onClick={() => setStep("instructions")}>
              Try Executive Functioning flow again
            </button>
            <button type="button" className="itw-cta itw-cta-dark" onClick={() => setStep("next")}>
              Next Steps →
            </button>
          </div>
          <HelpFooter />
        </div>
      )}

      {step === "next" && (
        <div className="itw-flow-page itw-flow-narrow" key="next">
          <h2 className="itw-flow-title itw-center">Independence grows through clear structures</h2>
          <p className="itw-flow-lead itw-center">
            When we replace overwhelming lists with visual roadmaps and compassionate support, every child can develop lifelong organizational skills.
          </p>
          <div className="itw-flow-nav itw-flow-nav-center">
            <a className="itw-cta itw-cta-dark" href="/assessments">Take an Assessment →</a>
            <a className="itw-cta itw-cta-line" href="/consult">Book a Consultation →</a>
          </div>
          <h3 className="itw-flow-h3">Explore More Experiences</h3>
          <div className="itw-flow-more">
            {more.map((m) => (
              <button
                type="button"
                key={m.key}
                className="itw-flow-more-card"
                data-m={m.key}
                onClick={() => onNavigate(m.key)}
              >
                <b>{m.name}</b>
                <span>{m.tag}</span>
                <i aria-hidden="true">→</i>
              </button>
            ))}
          </div>
          <div className="itw-flow-nav itw-flow-nav-center">
            <button type="button" className="itw-cta itw-cta-line" onClick={() => setStep("explain")}>Back</button>
            <button type="button" className="itw-cta itw-cta-line" onClick={onBack}>All experiences</button>
          </div>
        </div>
      )}
    </section>
  );
}


/* ---------------- Root ---------------- */


/* ================= STORIES & PERSPECTIVES EXHIBITS ================= */

function playPageTurnSound(soundOn) {
  if (!soundOn || typeof window === "undefined") return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!window.__pageAudioCtx) window.__pageAudioCtx = new AudioCtx();
    const ctx = window.__pageAudioCtx;
    if (ctx.state === "suspended") ctx.resume();

    const duration = 0.28;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    let lastOut = 0.0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.03 * white) / 1.03;
      data[i] = lastOut * 3.2;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(1300, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(550, ctx.currentTime + duration);
    filter.Q.value = 1.3;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.09, ctx.currentTime + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    noise.start();
  } catch (e) {
    // Ignore audio initialization error
  }
}

/* ---------------- 3D Storybook Helpers: Down Syndrome Story ---------------- */

function DsArtPage({
  page,
  pageIndex,
  totalPages,
  onTurnBack,
  isCornerCurlActive = true,
  isTurningFace = false,
}) {
  return (
    <div className="itw-storybook-art-page">
      {/* Top-Left Corner Curl (Turn Back) */}
      {!isTurningFace && isCornerCurlActive && pageIndex > 0 && (
        <div
          className="itw-book-corner-curl-prev"
          title={`Turn back to Moment ${pageIndex}`}
          onClick={onTurnBack}
          role="button"
          tabIndex={0}
          aria-label="Previous moment"
        />
      )}

      <div className="itw-storybook-art-frame">
        <div className="itw-photo-corner itw-corner-tl" aria-hidden="true" />
        <div className="itw-photo-corner itw-corner-tr" aria-hidden="true" />
        <div className="itw-photo-corner itw-corner-bl" aria-hidden="true" />
        <div className="itw-photo-corner itw-corner-br" aria-hidden="true" />
        <img
          src={page.image}
          alt={page.alt}
          width={1376}
          height={768}
          className="itw-storybook-art-img"
          loading="eager"
        />
        <span className="itw-storybook-art-badge">{page.badge}</span>
      </div>
      <div className="itw-storybook-caption-plaque">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" style={{ verticalAlign: "-1px" }}>
          <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
          <circle cx="12" cy="10" r="3" />
        </svg>
        <span>{page.subtitle}</span>
      </div>
      {page.tactileCues && (
        <div className="itw-storybook-tactile-card">
          <div className="itw-tactile-card-header">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" style={{ verticalAlign: "-1px" }}>
              <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
            </svg>
            <span>Sensory &amp; Learning Scaffolds</span>
          </div>
          <div className="itw-tactile-chips">
            {page.tactileCues.map((cue, i) => (
              <div key={i} className="itw-tactile-chip">
                <span className="itw-tactile-chip-label">{cue.label}:</span>
                <span className="itw-tactile-chip-val">{cue.val}</span>
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="itw-book-left-folio">
        <span>Plate {pageIndex + 1} of {totalPages}</span>
        <span>Chennai Inclusive Primary</span>
      </div>
    </div>
  );
}

function DsTextPage({
  page,
  pageIndex,
  totalPages,
  pages,
  onTurnPrev,
  onTurnNext,
  onNavigateAutism,
  onSelectPage,
  isCornerCurlActive = true,
  isTurningFace = false,
}) {
  return (
    <div className="itw-storybook-text-page">
      {/* Sweeping Light Sheen on Bending Page */}
      <div className="itw-page-turn-sheen" aria-hidden="true" />

      {/* Curled Paper Dog-Ear (Top-Right Turn Next) */}
      {!isTurningFace && isCornerCurlActive && pageIndex < totalPages - 1 && (
        <div
          className="itw-book-corner-curl"
          title={`Turn to Moment ${pageIndex + 2}`}
          onClick={onTurnNext}
          role="button"
          tabIndex={0}
          aria-label="Turn page"
        />
      )}

      <div className="itw-storybook-chapter-ribbon">
        <span>Moment {pageIndex + 1} of {totalPages}</span>
        <span className="itw-storybook-time-tag">Aarav&apos;s Day</span>
      </div>

      <h3 className="itw-storybook-page-title">{page.title}</h3>

      <div className="itw-storybook-quote-card">
        <p>{page.quote}</p>
      </div>

      <div className="itw-story-flourish" aria-hidden="true">
        <svg viewBox="0 0 160 18" width="160" height="18" fill="none">
          <path d="M10 9 C40 2, 60 16, 80 9 C100 2, 120 16, 150 9" stroke="#b48c3c" strokeWidth="1.2" strokeLinecap="round" />
          <circle cx="80" cy="9" r="2.8" fill="#b48c3c" />
          <path d="M73 9 C76 5, 80 3, 80 3 C80 3, 84 5, 87 9 C84 13, 80 15, 80 15 C80 15, 76 13, 73 9 Z" fill="rgba(180,140,60,0.35)" />
        </svg>
      </div>

      <div className="itw-storybook-prose">
        <p>
          <span className="itw-story-dropcap">{page.narrative.charAt(0)}</span>
          {page.narrative.slice(1)}
        </p>
      </div>

      <div className="itw-storybook-insight-box">
        <div className="itw-insight-title">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" style={{ verticalAlign: "-1px" }}>
            <path d="M9 18h6m-4 4h2m4.6-11.4a7 7 0 1 0-9.2 0c.9.8 1.6 2.2 1.6 3.4h6c0-1.2.7-2.6 1.6-3.4z" />
          </svg>
          <span>Pedagogical Insight</span>
        </div>
        <p>{page.insight}</p>
      </div>

      {/* IN-PAGE NAVIGATION (Close by & immediately visible!) */}
      <div className="itw-book-inpage-nav">
        <button
          type="button"
          className="itw-book-turn-btn itw-book-turn-prev"
          disabled={pageIndex === 0 || isTurningFace}
          onClick={onTurnPrev}
        >
          ← Turn Back
        </button>

        <div className="itw-book-page-dots" aria-label="Page selection">
          {pages.map((_, idx) => (
            <button
              key={idx}
              type="button"
              className={`itw-book-dot${idx === pageIndex ? " itw-active" : ""}`}
              onClick={() => onSelectPage && onSelectPage(idx)}
              aria-label={`Go to moment ${idx + 1}`}
              disabled={isTurningFace}
            />
          ))}
        </div>

        {pageIndex < totalPages - 1 ? (
          <button
            type="button"
            className="itw-book-turn-btn itw-book-turn-next"
            onClick={onTurnNext}
            disabled={isTurningFace}
          >
            Turn Page →
          </button>
        ) : (
          <button
            type="button"
            className="itw-book-turn-btn itw-book-turn-next"
            onClick={onNavigateAutism}
            disabled={isTurningFace}
          >
            Explore Autism Experience →
          </button>
        )}
      </div>
    </div>
  );
}

function DownSyndromeStory({ onBack, onNavigate }) {
  const { soundOn } = useContext(SettingsContext);
  const [currentPage, setCurrentPage] = useState(0);
  const [turning, setTurning] = useState(null); // null | { from: number, to: number, dir: 'next' | 'prev' }
  const turningTimerRef = useRef(null);

  const PAGES = [
    {
      title: "Morning Sunlight & Visual Schedule",
      subtitle: "8:00 AM • Inclusive Primary School, Chennai",
      image: "/decor/itw/down-syndrome-story-1.webp",
      alt: "Aarav smiling at his visual learning schedule cards in the morning classroom",
      quote: "“My visual schedule cards show me the shape of the day. When I see the picture for gardening and painting, I know exactly what to look forward to!”",
      narrative: "For Aarav (age 9), having clear visual anchors reduces transition anxiety and builds autonomy. Visual memory is often a notable strength in children with Down syndrome — sequencing pictures anchors concepts far faster than spoken instructions alone.",
      insight: "Visual schedules and predictable routines allow children to navigate complex school days with confidence.",
      badge: "Visual Anchor Strength",
      tactileCues: [
        { label: "Visual Cues", val: "Laminated sequence cards with high-contrast icons" },
        { label: "Routine Anchor", val: "Predictable day flow removes transition anxiety" },
        { label: "Autonomy", val: "Aarav self-checks completed tasks independently" },
      ],
    },
    {
      title: "Hands in the Soil: Planting Together",
      subtitle: "10:30 AM • School Learning Garden",
      image: "/decor/itw/down-syndrome-story-2.webp",
      alt: "Aarav and Diya working happily together in the school garden planting seeds in terracotta pots",
      quote: "“Diya digs the soft earth, and I carefully place the seeds. I like feeling the damp soil with my fingers. When we water them, we cheer together!”",
      narrative: "Peer-mediated inclusion thrives in cooperative, hands-on tasks. Tactile activities engage motor planning and sensory regulation while fostering authentic social friendships where every child contributes their strengths.",
      insight: "Real peer inclusion happens through shared meaningful activities, not isolated intervention rooms.",
      badge: "Cooperative Peer Learning",
      tactileCues: [
        { label: "Sensory Grounding", val: "Cool damp loam regulates proprioceptive input" },
        { label: "Peer Collaboration", val: "Complementary roles: Diya trowels, Aarav sows" },
        { label: "Motor Flow", val: "Deliberate pinch-grasp practice with sunflower seeds" },
      ],
    },
    {
      title: "Hands-On Science: Learning by Touching",
      subtitle: "1:15 PM • Classroom Laboratory Table",
      image: "/decor/itw/down-syndrome-story-3.webp",
      alt: "Aarav and classmates examining botanical leaf specimens through a large magnifying glass",
      quote: "“Teacher gives me the real plant and a big magnifying glass! I can count all the leaf veins. My friends come to ask me what the green chloroplasts look like.”",
      narrative: "Abstract textbook definitions can feel opaque, but concrete multi-sensory manipulatives bridge understanding effortlessly. When concepts are experienced physically, retention and expressive participation soar.",
      insight: "Concrete-Representational-Abstract (CRA) learning unlocks deep scientific curiosity.",
      badge: "Multi-Sensory Discovery",
      tactileCues: [
        { label: "Concrete First", val: "Living leaf specimens before textbook diagrams" },
        { label: "Visual Tool", val: "5× handheld loupe brings microscopic textures to life" },
        { label: "Shared Discovery", val: "Classmates gather to compare vein patterns with Aarav" },
      ],
    },
    {
      title: "Celebrating Every Milestone",
      subtitle: "3:30 PM • Courtyard Farewell",
      image: "/decor/itw/down-syndrome-story-4.webp",
      alt: "Aarav celebrating tying his shoelaces with a proud high-five with his teacher in the school courtyard",
      quote: "“My teacher gives me a big smile and high-five. I tied my shoelaces all by myself today! I smiled all the way to the school bus.”",
      narrative: "Development in Down syndrome is not a race against a rigid timeline; it is a rich journey of steady progress. When schools measure growth by personal milestones rather than uniform speed, children thrive with unshakeable self-worth.",
      insight: "Dignity, patience, and celebrating authentic milestones form the cornerstone of inclusive education.",
      badge: "Strength-Based Milestone",
      tactileCues: [
        { label: "Fine Motor Win", val: "Two-loop bunny ears method with two-tone laces" },
        { label: "Paced Practice", val: "Mastered at Aarav's own pace with zero time pressure" },
        { label: "Affirmation", val: "Pride shared across teacher, peers, and family at pickup" },
      ],
    },
    {
      title: "Rhythmic Drumming Circle & Song",
      subtitle: "3:45 PM • Shaded Courtyard Colonnade",
      image: "/decor/itw/down-syndrome-story-5.webp",
      alt: "Aarav leading a joyful rhythm and music circle with classmates clapping together under a school banyan tree",
      quote: "“When I play the djembe drum, my friends match my beat! We don't need any words to make joyful music together.”",
      narrative: "Rhythmic synchronization and group percussion activate shared neural pathways that bypass speech processing barriers. Music becomes an equal-status collaborative medium where Aarav leads with natural musicality and rhythmic joy.",
      insight: "Non-verbal creative expression reveals deep leadership strengths that conventional written assessments overlook.",
      badge: "Rhythmic Leadership",
      tactileCues: [
        { label: "Auditory Entrainment", val: "Shared tempo synchronizes group motor response" },
        { label: "Non-Verbal Flow", val: "Equal-status peer collaboration without speech pressure" },
        { label: "Sensory Grounding", val: "Vibrational feedback through hands regulates energy" },
      ],
    },
    {
      title: "Evening at Home: Sharing the Day's Pride",
      subtitle: "5:30 PM • Warm Family Living Porch",
      image: "/decor/itw/down-syndrome-story-6.webp",
      alt: "Aarav smiling at home in the evening, sharing his school drawings and accomplishments with proud family",
      quote: "“Amma pins my leaf drawing on the kitchen wall! Appa drinks hot filter coffee and gives me a big hug for tying my laces.”",
      narrative: "Inclusion is a continuum that bridges school, family, and community. When a child returns home with their dignity intact and their strengths celebrated, the emotional foundation for lifelong learning is deeply reinforced.",
      insight: "Home-school partnership anchored in celebrating authentic progress builds unshakeable resilience.",
      badge: "Family Celebration",
      tactileCues: [
        { label: "Decompression", val: "Warm evening snack and quiet tactile art time" },
        { label: "Positive Mirroring", val: "Drawings proudly displayed at child eye level" },
        { label: "Milestone Anchor", val: "Consistent affirmation between parents and educators" },
      ],
    },
  ];

  const turnToPage = (newPage) => {
    if (turning) return;
    if (newPage === currentPage || newPage < 0 || newPage >= PAGES.length) return;
    const dir = newPage > currentPage ? "next" : "prev";
    playPageTurnSound(soundOn);
    setTurning({ from: currentPage, to: newPage, dir });

    if (turningTimerRef.current) clearTimeout(turningTimerRef.current);
    turningTimerRef.current = setTimeout(() => {
      setCurrentPage(newPage);
      setTurning(null);
    }, 570);
  };

  useEffect(() => {
    return () => {
      if (turningTimerRef.current) clearTimeout(turningTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;
      if (e.key === "ArrowRight") {
        turnToPage(currentPage + 1);
      } else if (e.key === "ArrowLeft") {
        turnToPage(currentPage - 1);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [currentPage, turning]);

  const page = PAGES[currentPage];
  const MOMENT_TABS = ["1. Schedule", "2. Garden", "3. Science", "4. Milestone", "5. Rhythm", "6. Evening"];

  return (
    <section className="itw-view itw-module itw-flow" data-accent="autism">
      {/* Sleek, de-congested top navigation */}
      <div className="itw-story-nav-header">
        <div className="itw-story-nav-left">
          <button type="button" className="itw-pill-btn" onClick={onBack}>
            ← All Experiences
          </button>
          <span className="itw-story-nav-sep" aria-hidden="true">/</span>
          <span className="itw-story-nav-name">Aarav&apos;s Day: A Story of Belonging</span>
        </div>
        <span className="itw-story-nav-count">
          Moment {currentPage + 1} of {PAGES.length}
        </span>
      </div>

      <div className="itw-story-exhibit">
        {/* Physical Storybook Casing */}
        <div className="itw-storybook-casing">
          {/* Top Bookmark Ribbon Tabs (Short, crisp, never clipped!) */}
          <div className="itw-book-top-tabs" role="tablist" aria-label="Storybook moments">
            {PAGES.map((_, idx) => (
              <button
                key={idx}
                type="button"
                role="tab"
                aria-selected={idx === currentPage}
                className={`itw-book-tab${idx === currentPage ? " itw-active" : ""}`}
                onClick={() => turnToPage(idx)}
                disabled={Boolean(turning)}
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" style={{ verticalAlign: "-1px" }}>
                  <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
                </svg>
                <span>{MOMENT_TABS[idx]}</span>
              </button>
            ))}
          </div>

          {/* Open Two-Page Storybook Spread with True 3D Page Turn */}
          <div className="itw-storybook-spread">
            {/* Silk Bookmark Ribbon Draped Over Top Spine */}
            <div className="itw-silk-ribbon" aria-hidden="true">
              <div className="itw-silk-ribbon-tail" />
            </div>

            {/* Stationary Left Page (Shows from page during next turn, to page during prev turn) */}
            <DsArtPage
              page={turning ? (turning.dir === "next" ? PAGES[turning.from] : PAGES[turning.to]) : page}
              pageIndex={turning ? (turning.dir === "next" ? turning.from : turning.to) : currentPage}
              totalPages={PAGES.length}
              onTurnBack={() => turnToPage(currentPage - 1)}
              isCornerCurlActive={!turning}
            />

            {/* Book Spine Crease */}
            <div className="itw-book-spine" aria-hidden="true" />

            {/* Stationary Right Page (Shows to page during next turn, from page during prev turn) */}
            <DsTextPage
              page={turning ? (turning.dir === "next" ? PAGES[turning.to] : PAGES[turning.from]) : page}
              pageIndex={turning ? (turning.dir === "next" ? turning.to : turning.from) : currentPage}
              totalPages={PAGES.length}
              pages={PAGES}
              onTurnPrev={() => turnToPage(currentPage - 1)}
              onTurnNext={() => turnToPage(currentPage + 1)}
              onNavigateAutism={() => onNavigate("autism")}
              onSelectPage={turnToPage}
              isCornerCurlActive={!turning}
            />

            {/* Dynamic under-shadows on stationary pages */}
            {turning && turning.dir === "next" && (
              <div className="itw-under-shadow-left" aria-hidden="true" />
            )}
            {turning && turning.dir === "prev" && (
              <div className="itw-under-shadow-right" aria-hidden="true" />
            )}

            {/* 3D Turning Leaf Overlay */}
            {turning && (
              <div
                key={`ds-turning-${turning.from}-${turning.to}`}
                className={`itw-turning-leaf-layer ${turning.dir === "next" ? "itw-leaf-next" : "itw-leaf-prev"}`}
              >
                {/* Front Face of Turning Leaf */}
                <div className="itw-leaf-face itw-leaf-face-front">
                  {turning.dir === "next" ? (
                    <DsTextPage
                      page={PAGES[turning.from]}
                      pageIndex={turning.from}
                      totalPages={PAGES.length}
                      pages={PAGES}
                      isTurningFace
                    />
                  ) : (
                    <DsArtPage
                      page={PAGES[turning.from]}
                      pageIndex={turning.from}
                      totalPages={PAGES.length}
                      isTurningFace
                    />
                  )}
                  <div className="itw-leaf-reflection" aria-hidden="true" />
                </div>

                {/* Back Face of Turning Leaf (Faces viewer after crossing spine) */}
                <div className="itw-leaf-face itw-leaf-face-back">
                  {turning.dir === "next" ? (
                    <DsArtPage
                      page={PAGES[turning.to]}
                      pageIndex={turning.to}
                      totalPages={PAGES.length}
                      isTurningFace
                    />
                  ) : (
                    <DsTextPage
                      page={PAGES[turning.to]}
                      pageIndex={turning.to}
                      totalPages={PAGES.length}
                      pages={PAGES}
                      isTurningFace
                    />
                  )}
                  <div className="itw-leaf-reflection" aria-hidden="true" />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------------- 3D Storybook Helpers: Day Through My Eyes Story ---------------- */

function EyesArtPage({
  current,
  activePeriod,
  totalPeriods,
  onTurnBack,
  isCornerCurlActive = true,
  isTurningFace = false,
}) {
  return (
    <div className="itw-storybook-art-page">
      {/* Top-Left Corner Curl (Turn Back) */}
      {!isTurningFace && isCornerCurlActive && activePeriod > 0 && (
        <div
          className="itw-book-corner-curl-prev"
          title={`Turn back to Period ${activePeriod}`}
          onClick={onTurnBack}
          role="button"
          tabIndex={0}
          aria-label="Previous period"
        />
      )}

      <div className="itw-storybook-art-frame">
        <div className="itw-photo-corner itw-corner-tl" aria-hidden="true" />
        <div className="itw-photo-corner itw-corner-tr" aria-hidden="true" />
        <div className="itw-photo-corner itw-corner-bl" aria-hidden="true" />
        <div className="itw-photo-corner itw-corner-br" aria-hidden="true" />
        <img
          src={current.image}
          alt={current.alt}
          width={1376}
          height={768}
          className="itw-storybook-art-img"
          loading="eager"
        />
        <span className="itw-storybook-art-badge">
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" style={{ verticalAlign: "-1px", marginRight: 3 }}>
            <circle cx="12" cy="12" r="10" />
            <polyline points="12 6 12 12 16 14" />
          </svg>
          {current.time}
        </span>
      </div>
      <div className="itw-storybook-caption-plaque">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ verticalAlign: "-1px", flexShrink: 0 }}>
          <path d="M3 21h18M5 21V7l8-4 8 4v14M8 10h2m-2 4h2m-2 4h2m6-8h2m-2 4h2m-2 4h2" />
        </svg>
        <span><strong>Setting:</strong> {current.setting}</span>
      </div>
      {current.metrics && (
        <div className="itw-storybook-env-panel">
          <div className="itw-env-panel-title">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" style={{ verticalAlign: "-1px" }}>
              <circle cx="12" cy="12" r="10" />
              <path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20" />
              <path d="M2 12h20" />
            </svg>
            <span>Sensory &amp; Environmental Dynamics</span>
          </div>
          <div className="itw-env-metrics-grid">
            <div className="itw-env-metric-item">
              <span className="itw-env-metric-icon" aria-hidden="true">🔊</span>
              <div className="itw-env-metric-body">
                <span className="itw-env-metric-lbl">Acoustics</span>
                <span className="itw-env-metric-val">{current.metrics.decibels}</span>
              </div>
            </div>
            <div className="itw-env-metric-item">
              <span className="itw-env-metric-icon" aria-hidden="true">☀️</span>
              <div className="itw-env-metric-body">
                <span className="itw-env-metric-lbl">Visual Light</span>
                <span className="itw-env-metric-val">{current.metrics.glare}</span>
              </div>
            </div>
            <div className="itw-env-metric-item">
              <span className="itw-env-metric-icon" aria-hidden="true">👥</span>
              <div className="itw-env-metric-body">
                <span className="itw-env-metric-lbl">Social Scale</span>
                <span className="itw-env-metric-val">{current.metrics.density}</span>
              </div>
            </div>
            <div className="itw-env-metric-item">
              <span className="itw-env-metric-icon" aria-hidden="true">🌿</span>
              <div className="itw-env-metric-body">
                <span className="itw-env-metric-lbl">Calm Anchor</span>
                <span className="itw-env-metric-val">{current.metrics.anchor}</span>
              </div>
            </div>
          </div>
        </div>
      )}
      <div className="itw-book-left-folio">
        <span>Period {activePeriod + 1} of {totalPeriods}</span>
        <span>{current.time} Schedule</span>
      </div>
    </div>
  );
}

function EyesTextPage({
  current,
  activePeriod,
  totalPeriods,
  periods,
  activeLens,
  setActiveLens,
  onTurnPrev,
  onTurnNext,
  onNavigateAutism,
  onSelectPeriod,
  isCornerCurlActive = true,
  isTurningFace = false,
}) {
  return (
    <div className="itw-storybook-text-page">
      {/* Sweeping Light Sheen on Bending Page */}
      <div className="itw-page-turn-sheen" aria-hidden="true" />

      {/* Curled Paper Dog-Ear */}
      {!isTurningFace && isCornerCurlActive && activePeriod < totalPeriods - 1 && (
        <div
          className="itw-book-corner-curl"
          title={`Turn to Period ${activePeriod + 2}`}
          onClick={onTurnNext}
          role="button"
          tabIndex={0}
          aria-label="Turn page"
        />
      )}

      <div className="itw-storybook-chapter-ribbon">
        <span>Period {activePeriod + 1} • {current.time}</span>
        <span className="itw-storybook-time-tag">A Day Through My Eyes</span>
      </div>

      <h3 className="itw-storybook-page-title">{current.title}</h3>

      <div style={{ fontSize: 13, fontWeight: 800, color: "#1e3325", marginTop: 2 }}>
        Experience through different lenses:
      </div>
      <div className="itw-lens-switcher" role="radiogroup" aria-label="Perspective lenses">
        <button
          type="button"
          className={`itw-lens-btn itw-lens-sensory${activeLens === "sensory" ? " itw-active" : ""}`}
          onClick={() => setActiveLens && setActiveLens("sensory")}
          disabled={isTurningFace}
          aria-pressed={activeLens === "sensory"}
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" style={{ verticalAlign: "-1px" }}>
            <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" />
            <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />
          </svg>
          <span>Sensory</span>
        </button>
        <button
          type="button"
          className={`itw-lens-btn itw-lens-attention${activeLens === "attention" ? " itw-active" : ""}`}
          onClick={() => setActiveLens && setActiveLens("attention")}
          disabled={isTurningFace}
          aria-pressed={activeLens === "attention"}
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" style={{ verticalAlign: "-1px" }}>
            <path d="M9.5 2A2.5 2.5 0 0 1 12 4.5v15a2.5 2.5 0 0 1-4.96.44 2.5 2.5 0 0 1-2.96-3.08 3 3 0 0 1-.34-5.58 2.5 2.5 0 0 1 1.32-4.24 2.5 2.5 0 0 1 4.44-2.04zM14.5 2A2.5 2.5 0 0 0 12 4.5v15a2.5 2.5 0 0 0 4.96.44 2.5 2.5 0 0 0 2.96-3.08 3 3 0 0 0 .34-5.58 2.5 2.5 0 0 0-1.32-4.24 2.5 2.5 0 0 0-4.44-2.04z" />
          </svg>
          <span>Attention</span>
        </button>
        <button
          type="button"
          className={`itw-lens-btn itw-lens-communication${activeLens === "communication" ? " itw-active" : ""}`}
          onClick={() => setActiveLens && setActiveLens("communication")}
          disabled={isTurningFace}
          aria-pressed={activeLens === "communication"}
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" style={{ verticalAlign: "-1px" }}>
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
          </svg>
          <span>Speech</span>
        </button>
        <button
          type="button"
          className={`itw-lens-btn itw-lens-supported${activeLens === "supported" ? " itw-active" : ""}`}
          onClick={() => setActiveLens && setActiveLens("supported")}
          disabled={isTurningFace}
          aria-pressed={activeLens === "supported"}
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" style={{ verticalAlign: "-1px" }}>
            <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
          </svg>
          <span>Supported</span>
        </button>
      </div>

      {/* Lens Content Box */}
      <div className="itw-storybook-quote-card" style={{
        background: activeLens === "supported" ? "rgba(46, 125, 50, 0.09)" : undefined,
        borderLeftColor: activeLens === "supported" ? "#2e7d32" : undefined,
      }}>
        <p style={{ fontStyle: "normal", fontSize: "1.06rem" }}>
          <span className="itw-story-dropcap">{current[activeLens]?.charAt(0)}</span>
          {current[activeLens]?.slice(1)}
        </p>
      </div>

      <div className="itw-story-flourish" aria-hidden="true">
        <svg viewBox="0 0 160 18" width="160" height="18" fill="none">
          <path d="M10 9 C40 2, 60 16, 80 9 C100 2, 120 16, 150 9" stroke="#b48c3c" strokeWidth="1.2" strokeLinecap="round" />
          <circle cx="80" cy="9" r="2.8" fill="#b48c3c" />
          <path d="M73 9 C76 5, 80 3, 80 3 C80 3, 84 5, 87 9 C84 13, 80 15, 80 15 C80 15, 76 13, 73 9 Z" fill="rgba(180,140,60,0.35)" />
        </svg>
      </div>

      <div className="itw-storybook-insight-box">
        <div className="itw-insight-title">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" style={{ verticalAlign: "-1px" }}>
            <path d="M9 18h6m-4 4h2m4.6-11.4a7 7 0 1 0-9.2 0c.9.8 1.6 2.2 1.6 3.4h6c0-1.2.7-2.6 1.6-3.4z" />
          </svg>
          <span>Observation</span>
        </div>
        <p>
          {activeLens === "supported"
            ? "When proactive physical and sensory scaffolding is designed into the space, fatigue drops and learning blooms."
            : "Every child experiences sensory and attentional demands differently. A classroom that feels normal to one can demand enormous energy from another."}
        </p>
      </div>

      {/* IN-PAGE NAVIGATION (Close by & immediately visible!) */}
      <div className="itw-book-inpage-nav">
        <button
          type="button"
          className="itw-book-turn-btn itw-book-turn-prev"
          disabled={activePeriod === 0 || isTurningFace}
          onClick={onTurnPrev}
        >
          ← Turn Back
        </button>

        <div className="itw-book-page-dots" aria-label="Period selection">
          {periods.map((_, idx) => (
            <button
              key={idx}
              type="button"
              className={`itw-book-dot${idx === activePeriod ? " itw-active" : ""}`}
              onClick={() => onSelectPeriod && onSelectPeriod(idx)}
              aria-label={`Go to period ${idx + 1}`}
              disabled={isTurningFace}
            />
          ))}
        </div>

        {activePeriod < totalPeriods - 1 ? (
          <button
            type="button"
            className="itw-book-turn-btn itw-book-turn-next"
            onClick={onTurnNext}
            disabled={isTurningFace}
          >
            Turn to Next Period →
          </button>
        ) : (
          <button
            type="button"
            className="itw-book-turn-btn itw-book-turn-next"
            onClick={onNavigateAutism}
            disabled={isTurningFace}
          >
            Try Interactive Simulations →
          </button>
        )}
      </div>
    </div>
  );
}

function DayThroughMyEyesStory({ onBack, onNavigate }) {
  const { soundOn } = useContext(SettingsContext);
  const [activePeriod, setActivePeriod] = useState(0);
  const [activeLens, setActiveLens] = useState("sensory"); // sensory | attention | communication | supported
  const [turning, setTurning] = useState(null); // null | { from: number, to: number, dir: 'next' | 'prev' }
  const turningTimerRef = useRef(null);

  const PERIODS = [
    {
      time: "8:30 AM",
      title: "Morning Assembly & Echoing Hallway",
      image: "/decor/itw/itw-day-period-1-assembly.webp",
      alt: "Courtyard assembly with hundreds of students under bright morning sun",
      setting: "300 students standing in rows on polished granite; morning announcements booming through high-mounted horn speakers; bright sunlight glaring off courtyard pavers.",
      metrics: {
        decibels: "84 dB • Echoing granite reverberation",
        glare: "High • Direct courtyard sun reflection",
        density: "~300 peers in structured columns",
        anchor: "Colonnade shade & perimeter position",
      },
      sensory: "The loudspeaker reverberates in my ears like physical pressure. The hum of 300 footsteps on stone creates a wall of white noise where words get lost.",
      attention: "My eyes are pulled to the flutter of pigeons in the courtyard rafters and the flicker of distant hallway bulbs. Holding attention on announcements requires intense effort.",
      communication: "The teacher asks me for my homework diary suddenly. The noise makes my throat tighten; finding the words takes longer than the teacher waits.",
      supported: "Accommodations in action: Noise-dampening acoustic curtains, standing near the calm edge, and visual assembly agenda cards allow full, relaxed participation.",
    },
    {
      time: "10:15 AM",
      title: "Science Laboratory & Group Project",
      image: "/decor/itw/itw-day-period-2-science.webp",
      alt: "Diverse children gathered around a wooden table examining microscope and plants",
      setting: "Tables with glassware, microscopes, and tap water; multiple group conversations happening at once.",
      metrics: {
        decibels: "72 dB • Clattering glassware & banter",
        glare: "Moderate • Overhead fluorescent lab tubes",
        density: "Small table group of 4 teammates",
        anchor: "Tactile microscope focus & specimen dish",
      },
      sensory: "The smell of methylated spirits and bleach mixes with the clatter of test tubes on slate benches.",
      attention: "I have 4 ideas for our model simultaneously! Keeping them in sequential order while partners debate is an executive balancing act.",
      communication: "I know the answer to the hypothesis! But speaking over louder classmates requires more motor planning time than the discussion pause allows.",
      supported: "Accommodations in action: AAC concept cards, small group roles with clear task breakdowns, and a visual step-by-step experiment board unlock my full scientific insight.",
    },
    {
      time: "12:30 PM",
      title: "Canteen Lunch & Neem Tree Bench",
      image: "/decor/itw/itw-day-period-3-canteen.webp",
      alt: "Quiet shaded garden bench under lush green trees with gentle sunlight",
      setting: "Bustling school cafeteria with stainless steel trays, cutlery clatter, and fast-moving peer banter.",
      metrics: {
        decibels: "54 dB at garden bench vs 88 dB inside",
        glare: "Soft • Dappled leaves & tree shade",
        density: "1–2 trusted friends in quiet courtyard",
        anchor: "Fresh breeze & wooden garden bench",
      },
      sensory: "The scraping of metal chairs on floor tiles and overlapping smells can feel like a sudden wave. A quiet shaded bench under the neem tree restores my equilibrium.",
      attention: "Social games have unwritten, shifting rules. When someone changes the game halfway, my mind takes time to re-route.",
      communication: "Relaxed, low-pressure conversations with close friends where no one rushes my sentences make this my favorite time of day.",
      supported: "Accommodations in action: A quiet sensory garden corner, designated lunch buddy system, and unhurried seating options make lunch a time of genuine restoration.",
    },
    {
      time: "2:15 PM",
      title: "Reading & Creative Art Studio",
      image: "/decor/itw/itw-day-period-4-studio.webp",
      alt: "Warm quiet library with open books and art easels bathed in afternoon light",
      setting: "Afternoon classroom; students transcribing notes from the blackboard into notebooks.",
      metrics: {
        decibels: "46 dB • Gentle pencil scratching on paper",
        glare: "Low • Warm indirect late afternoon sun",
        density: "Individual desks in spacious arrangement",
        anchor: "Tinted reading ruler & sensory cushion",
      },
      sensory: "Afternoon heat and fatigue build up; pencil grip feels heavier as hand muscles tire.",
      attention: "After 5 hours of continuous filtering, my brain's battery is low. Short movement breaks and sensory fidgets restore my focus immediately.",
      communication: "When the teacher asks me to explain what I wrote, speaking it aloud is 10 times easier than the messy pencil marks on my page.",
      supported: "Accommodations in action: Speech-to-text dictation, reading rulers with tinted focus overlays, and digital notebooks ensure my academic comprehension is fully recognized.",
    },
    {
      time: "3:30 PM",
      title: "Playfield & Cooperative Movement",
      image: "/decor/itw/itw-day-period-5-playfield.webp",
      alt: "School playfield and shaded green garden where students engage in physical movement, cooperative games, and tactile sensory breaks",
      setting: "Open grassy field under neem trees; whistles, running footsteps, and laughter bouncing across the grounds.",
      metrics: {
        decibels: "78 dB • Wind gusts & cheering peers",
        glare: "High • Afternoon sun angle across field",
        density: "Whole class participating in stations",
        anchor: "Neem tree shade & marked boundary cones",
      },
      sensory: "The open field air and physical running provide critical vestibular and proprioceptive regulation, releasing hours of built-up sensory tension.",
      attention: "Dynamic ball games with shifting, rapid rules can feel disorienting; structured activity stations allow full, enthusiastic participation.",
      communication: "Calling out across a windy field is hard for my vocal muscles; hand signals, visual station cards, and teammate high-fives keep me connected.",
      supported: "Accommodations in action: Visual station markers, peer buddies, structured movement rotations, and optional quiet cool-down shade make physical activity joyful.",
    },
    {
      time: "4:45 PM",
      title: "School Bus & Returning Home",
      image: "/decor/itw/itw-day-period-6-home.webp",
      alt: "A calm, supportive evening home environment with warm lamplight, comfortable cushions, and quiet space to decompress after school",
      setting: "Yellow school bus ride navigating Bangalore traffic, followed by the familiar quiet safety of home.",
      metrics: {
        decibels: "68 dB • Bus engine hum & traffic drone",
        glare: "Low • Soft warm evening interior lamplight",
        density: "Transition from peers to family space",
        anchor: "Cozy reading corner & favorite cushion",
      },
      sensory: "Traffic honking and engine vibration are the final sensory hurdles of the day. Soft headphones on the bus buffer the ride smoothly.",
      attention: "My cognitive battery is ready for rest. Having a quiet 20-minute transition period upon reaching home allows my nervous system to gently reset.",
      communication: "When I walk through the door, my family gives me quiet hugs and a warm snack before asking about my day. Low speech pressure allows natural connection.",
      supported: "Accommodations in action: Predictable bus seating, headphones during travel, and an unhurried post-school decompression routine protect emotional well-being.",
    },
  ];

  const turnToPeriod = (newPeriod) => {
    if (turning) return;
    if (newPeriod === activePeriod || newPeriod < 0 || newPeriod >= PERIODS.length) return;
    const dir = newPeriod > activePeriod ? "next" : "prev";
    playPageTurnSound(soundOn);
    setTurning({ from: activePeriod, to: newPeriod, dir });

    if (turningTimerRef.current) clearTimeout(turningTimerRef.current);
    turningTimerRef.current = setTimeout(() => {
      setActivePeriod(newPeriod);
      setTurning(null);
    }, 570);
  };

  useEffect(() => {
    return () => {
      if (turningTimerRef.current) clearTimeout(turningTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;
      if (e.key === "ArrowRight") {
        turnToPeriod(activePeriod + 1);
      } else if (e.key === "ArrowLeft") {
        turnToPeriod(activePeriod - 1);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activePeriod, turning]);

  const current = PERIODS[activePeriod];
  const PERIOD_TABS = ["1. Assembly (8:30 AM)", "2. Science (10:15 AM)", "3. Lunch (12:30 PM)", "4. Studio (2:15 PM)", "5. Playfield (3:30 PM)", "6. Evening Home (4:45 PM)"];

  return (
    <section className="itw-view itw-module itw-flow" data-accent="adhd">
      {/* Sleek, de-congested top navigation */}
      <div className="itw-story-nav-header">
        <div className="itw-story-nav-left">
          <button type="button" className="itw-pill-btn" onClick={onBack}>
            ← All Experiences
          </button>
          <span className="itw-story-nav-sep" aria-hidden="true">/</span>
          <span className="itw-story-nav-name">A Day Through My Eyes</span>
        </div>
        <span className="itw-story-nav-count">
          Period {activePeriod + 1} of {PERIODS.length}
        </span>
      </div>

      <div className="itw-story-exhibit">
        {/* Physical Storybook Casing */}
        <div className="itw-storybook-casing">
          {/* Top Bookmark Ribbon Tabs (Short, crisp, never clipped!) */}
          <div className="itw-book-top-tabs" role="tablist" aria-label="School day periods">
            {PERIODS.map((_, idx) => (
              <button
                key={idx}
                type="button"
                role="tab"
                aria-selected={idx === activePeriod}
                className={`itw-book-tab${idx === activePeriod ? " itw-active" : ""}`}
                onClick={() => turnToPeriod(idx)}
                disabled={Boolean(turning)}
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" style={{ verticalAlign: "-1px" }}>
                  <circle cx="12" cy="12" r="10" />
                  <polyline points="12 6 12 12 16 14" />
                </svg>
                <span>{PERIOD_TABS[idx]}</span>
              </button>
            ))}
          </div>

          {/* Open Two-Page Storybook Spread with True 3D Page Turn */}
          <div className="itw-storybook-spread">
            {/* Silk Bookmark Ribbon Draped Over Top Spine */}
            <div className="itw-silk-ribbon" aria-hidden="true">
              <div className="itw-silk-ribbon-tail" />
            </div>

            {/* Stationary Left Page (Shows from period during next turn, to period during prev turn) */}
            <EyesArtPage
              current={turning ? (turning.dir === "next" ? PERIODS[turning.from] : PERIODS[turning.to]) : current}
              activePeriod={turning ? (turning.dir === "next" ? turning.from : turning.to) : activePeriod}
              totalPeriods={PERIODS.length}
              onTurnBack={() => turnToPeriod(activePeriod - 1)}
              isCornerCurlActive={!turning}
            />

            {/* Book Spine Crease */}
            <div className="itw-book-spine" aria-hidden="true" />

            {/* Stationary Right Page (Shows to period during next turn, from period during prev turn) */}
            <EyesTextPage
              current={turning ? (turning.dir === "next" ? PERIODS[turning.to] : PERIODS[turning.from]) : current}
              activePeriod={turning ? (turning.dir === "next" ? turning.to : turning.from) : activePeriod}
              totalPeriods={PERIODS.length}
              periods={PERIODS}
              activeLens={activeLens}
              setActiveLens={setActiveLens}
              onTurnPrev={() => turnToPeriod(activePeriod - 1)}
              onTurnNext={() => turnToPeriod(activePeriod + 1)}
              onNavigateAutism={() => onNavigate("autism")}
              onSelectPeriod={turnToPeriod}
              isCornerCurlActive={!turning}
            />

            {/* Dynamic under-shadows on stationary pages */}
            {turning && turning.dir === "next" && (
              <div className="itw-under-shadow-left" aria-hidden="true" />
            )}
            {turning && turning.dir === "prev" && (
              <div className="itw-under-shadow-right" aria-hidden="true" />
            )}

            {/* 3D Turning Leaf Overlay */}
            {turning && (
              <div
                key={`eyes-turning-${turning.from}-${turning.to}`}
                className={`itw-turning-leaf-layer ${turning.dir === "next" ? "itw-leaf-next" : "itw-leaf-prev"}`}
              >
                {/* Front Face of Turning Leaf */}
                <div className="itw-leaf-face itw-leaf-face-front">
                  {turning.dir === "next" ? (
                    <EyesTextPage
                      current={PERIODS[turning.from]}
                      activePeriod={turning.from}
                      totalPeriods={PERIODS.length}
                      periods={PERIODS}
                      activeLens={activeLens}
                      isTurningFace
                    />
                  ) : (
                    <EyesArtPage
                      current={PERIODS[turning.from]}
                      activePeriod={turning.from}
                      totalPeriods={PERIODS.length}
                      isTurningFace
                    />
                  )}
                  <div className="itw-leaf-reflection" aria-hidden="true" />
                </div>

                {/* Back Face of Turning Leaf (Faces viewer after crossing spine) */}
                <div className="itw-leaf-face itw-leaf-face-back">
                  {turning.dir === "next" ? (
                    <EyesArtPage
                      current={PERIODS[turning.to]}
                      activePeriod={turning.to}
                      totalPeriods={PERIODS.length}
                      isTurningFace
                    />
                  ) : (
                    <EyesTextPage
                      current={PERIODS[turning.to]}
                      activePeriod={turning.to}
                      totalPeriods={PERIODS.length}
                      periods={PERIODS}
                      activeLens={activeLens}
                      isTurningFace
                    />
                  )}
                  <div className="itw-leaf-reflection" aria-hidden="true" />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

export default function InTheirWorld() {
  const [view, setView] = useState(() => {
    if (typeof window !== "undefined") {
      const p = new URLSearchParams(window.location.search);
      const mod = p.get("module") || window.location.hash.replace("#", "");
      if (mod && ["autism", "adhd", "dyslexia", "speech", "dyscalculia", "dysgraphia", "auditory", "executive", "downsyndrome", "dayineyes"].includes(mod)) return mod;
    }
    return "landing";
  });
  const [soundOn, setSoundOn] = useState(() => {
    if (typeof window !== "undefined") {
      const p = new URLSearchParams(window.location.search);
      const mod = p.get("module") || window.location.hash.replace("#", "");
      if (["autism", "adhd", "auditory"].includes(mod)) return true;
    }
    return false;
  });
  const [darkMode, setDarkMode] = useState(() => {
    if (typeof window === "undefined") return false;
    const saved = window.localStorage.getItem("itw-dark-mode");
    if (saved !== null) return saved === "1";
    return window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
  });

  useEffect(() => {
    if (["autism", "adhd", "auditory"].includes(view)) {
      setSoundOn(true);
      audio.setEnabled(true);
    }
  }, [view]);

  useEffect(() => {
    audio.setEnabled(soundOn);
    if (!soundOn) {
      audio.stopAll();
    }
  }, [soundOn]);

  useEffect(() => {
    window.localStorage.setItem("itw-dark-mode", darkMode ? "1" : "0");
    const prevBg = document.body.style.background;
    document.body.style.background = darkMode ? "#14180f" : "#fdf8ee";
    if (darkMode) {
      document.documentElement.classList.add("dark");
      document.body.classList.add("itw-dark");
    } else {
      document.documentElement.classList.remove("dark");
      document.body.classList.remove("itw-dark");
    }
    return () => {
      document.body.style.background = prevBg;
      document.documentElement.classList.remove("dark");
      document.body.classList.remove("itw-dark");
    };
  }, [darkMode]);

  useEffect(() => {
    const prev = document.documentElement.style.scrollBehavior;
    document.documentElement.style.scrollBehavior = "smooth";
    return () => {
      document.documentElement.style.scrollBehavior = prev;
    };
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [view]);

  const goBack = () => {
    audio.stopAll();
    setView("landing");
  };
  const navigate = (key) => {
    audio.stopAll();
    setView(key);
  };

  const accentTable = darkMode ? ACCENT_HEX_DARK : ACCENT_HEX;
  const glow = `rgba(${accentTable[view] || accentTable.landing}, .16)`;
  const settings = useMemo(() => ({ soundOn, setSoundOn }), [soundOn, setSoundOn]);

  return (
    <SettingsContext.Provider value={settings}>
      <div className={`itw-root${darkMode ? " itw-dark" : ""}`}>
        <div className="itw-grain" aria-hidden="true" />
        <div className="itw-ambient" style={{ "--itw-glow": glow }} aria-hidden="true" />
        <div className="itw-app">
          <SettingsBar soundOn={soundOn} setSoundOn={setSoundOn} darkMode={darkMode} setDarkMode={setDarkMode} />
          {view === "landing" && <Landing onSelect={setView} />}
          {view === "autism" && (
            <ModuleErrorBoundary onBack={goBack}>
              <AutismModule key="autism" onBack={goBack} onNavigate={navigate} />
            </ModuleErrorBoundary>
          )}
          {view === "adhd" && (
            <ModuleErrorBoundary onBack={goBack}>
              <AdhdModule key="adhd" onBack={goBack} onNavigate={navigate} />
            </ModuleErrorBoundary>
          )}
          {view === "dyslexia" && (
            <ModuleErrorBoundary onBack={goBack}>
              <DyslexiaModule key="dyslexia" onBack={goBack} onNavigate={navigate} />
            </ModuleErrorBoundary>
          )}
          {view === "speech" && (
            <ModuleErrorBoundary onBack={goBack}>
              <SpeechModule key="speech" onBack={goBack} onNavigate={navigate} />
            </ModuleErrorBoundary>
          )}
          {view === "dyscalculia" && (
            <ModuleErrorBoundary onBack={goBack}>
              <DyscalculiaModule key="dyscalculia" onBack={goBack} onNavigate={navigate} />
            </ModuleErrorBoundary>
          )}
          {view === "dysgraphia" && (
            <ModuleErrorBoundary onBack={goBack}>
              <DysgraphiaModule key="dysgraphia" onBack={goBack} onNavigate={navigate} />
            </ModuleErrorBoundary>
          )}
          {view === "auditory" && (
            <ModuleErrorBoundary onBack={goBack}>
              <AuditoryProcessingModule key="auditory" onBack={goBack} onNavigate={navigate} />
            </ModuleErrorBoundary>
          )}
          {view === "executive" && (
            <ModuleErrorBoundary onBack={goBack}>
              <ExecutiveFunctioningModule key="executive" onBack={goBack} onNavigate={navigate} />
            </ModuleErrorBoundary>
          )}
          {view === "downsyndrome" && (
            <ModuleErrorBoundary onBack={goBack}>
              <DownSyndromeStory key="downsyndrome" onBack={goBack} onNavigate={navigate} />
            </ModuleErrorBoundary>
          )}
          {view === "dayineyes" && (
            <ModuleErrorBoundary onBack={goBack}>
              <DayThroughMyEyesStory key="dayineyes" onBack={goBack} onNavigate={navigate} />
            </ModuleErrorBoundary>
          )}
        </div>
      </div>
    </SettingsContext.Provider>
  );
}
