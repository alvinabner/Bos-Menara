/* ==========================================================================
   BOS MENARA — Procedural Web Audio Sound Effects
   ========================================================================== */

(function (global) {
  'use strict';

  class SoundManager {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.lastCoinTime = 0;
    }

    unlock() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
        }
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }

    tone(freq, dur, type = 'sine', vol = 0.06, delay = 0, freqEnd = null) {
      if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (freqEnd !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + dur);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(vol, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    }

    click() {
      this.unlock();
      this.tone(520, 0.045, 'triangle', 0.035, 0, 620);
    }

    coin() {
      if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
      const nowMs = performance.now();
      if (nowMs - this.lastCoinTime < 120) return;
      this.lastCoinTime = nowMs;
      this.tone(988, 0.08, 'sine', 0.04, 0);
      this.tone(1319, 0.14, 'sine', 0.035, 0.05);
    }

    collectBurst() {
      this.unlock();
      const notes = [784, 988, 1175, 1568];
      notes.forEach((n, i) => this.tone(n, 0.14, 'triangle', 0.055, i * 0.045));
    }

    build() {
      this.unlock();
      this.tone(180, 0.09, 'triangle', 0.08, 0, 95);
      this.tone(360, 0.11, 'sine', 0.05, 0.05, 520);
    }

    upgrade() {
      this.unlock();
      this.tone(523, 0.1, 'triangle', 0.055, 0);
      this.tone(659, 0.1, 'triangle', 0.055, 0.07);
      this.tone(784, 0.14, 'triangle', 0.06, 0.14);
      this.tone(1047, 0.22, 'sine', 0.05, 0.21);
    }

    floorUnlock() {
      this.unlock();
      const notes = [392, 523, 659, 784, 1047];
      notes.forEach((n, i) => this.tone(n, 0.2, 'triangle', 0.065, i * 0.065));
    }

    elevatorDing() {
      if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
      this.tone(1396, 0.25, 'sine', 0.022, 0);
      this.tone(1046, 0.35, 'sine', 0.02, 0.14);
    }

    error() {
      this.unlock();
      this.tone(220, 0.09, 'sawtooth', 0.03, 0, 165);
      this.tone(165, 0.12, 'sawtooth', 0.025, 0.07, 130);
    }

    victory() {
      this.unlock();
      const chord = [523, 659, 784, 1047, 1319, 1568];
      chord.forEach((n, i) => this.tone(n, 0.55, 'triangle', 0.065, i * 0.09));
    }

    toggleMute() {
      this.muted = !this.muted;
      return this.muted;
    }
  }

  global.BM_AUDIO = new SoundManager();
})(window);
