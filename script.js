'use strict';
/* =====================================================================
   HEART QUEST — script.js
   RPG de aventura em pixel art (canvas 240x160), 100% original.
     0. Configuração e utilidades      6. Entradas (teclado / toque)
     1. Áudio (Web Audio, chiptune)    7. Diálogos
     2. Sprites e retratos             8. Tarefas / cutscenes
     3. Tiles e mapas                  9. Atualização e renderização
     4. Monstro e efeitos             10. Roteiro da história
     5. Estado do jogo                11. Interface e inicialização
   Correções aplicadas: tela cheia proporcional, direcional de 4 botões,
   diálogos sem avanço automático, ordem do 1º morador, batalha pausada
   entre falas. História, sprites, músicas e demais diálogos preservados.
   ===================================================================== */

/* ============================ 0. CONFIG ============================ */
const CONFIG = {
  PASSWORD: 'teamo',
  W: 240, H: 160, TILE: 16,
  SPEED: 70,
  TEXT_CPS: 32,           // velocidade de digitação confortável (era 44)
  FOLLOW_GAP: 9
};
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const easeOut = (t) => 1 - (1 - t) * (1 - t);
const rand = (a, b) => a + Math.random() * (b - a);
const ABORT = { aborted: true };
function hsh(x, y, k) {
  let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(k, 2147483647)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
function mulberry(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hex2rgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function mixCol(a, b, t) {
  const A = hex2rgb(a), B = hex2rgb(b);
  return 'rgb(' + A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',') + ')';
}
const canvas = $('game');
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;

/* ============================ 1. ÁUDIO ============================= */
const AU = {
  ctx: null, master: null, mus: null, sfx: null, noise: null,
  song: null, songName: '', nextT: 0, step: 0, stepDur: 0.3,
  musicOn: true, sfxOn: true, musVol: 0.7, sfxVol: 0.8,
  amb: '', ambT: 0, wind: null, windGain: null
};
const NOTE_IDX = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
function noteFreq(tok) {
  const m = /^([A-G])([#b]?)(\d)$/.exec(tok);
  if (!m) return 0;
  const n = NOTE_IDX[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  return 440 * Math.pow(2, (12 * (parseInt(m[3], 10) + 1) + n - 69) / 12);
}
const SONG_DEFS = {
  city: { bpm: 92, loop: true, tracks: [
    { w: 'square', v: 0.055, s: 'E5 - G5 - C6 - G5 -  A5 - G5 - E5 - D5 -  F5 - A5 - C6 - A5 -  G5 - E5 - D5 - C5 -  E5 - G5 - C6 - D6 -  E6 - D6 - C6 - G5 -  A5 - C6 - A5 - F5 -  D5 - G5 - - - C5 -' },
    { w: 'triangle', v: 0.17, s: 'C3 - G3 - C3 - G3 -  A2 - E3 - A2 - E3 -  F2 - C3 - F2 - C3 -  G2 - D3 - G2 - C3 -  C3 - G3 - C3 - G3 -  C3 - G3 - C3 - G3 -  A2 - E3 - F2 - C3 -  G2 - D3 - G2 - G2 -' },
    { w: 'sine', v: 0.05, s: 'C4 E4 G4 E4 C4 E4 G4 E4  C4 E4 A4 E4 C4 E4 A4 E4  A3 C4 F4 C4 A3 C4 F4 C4  B3 D4 G4 D4 B3 D4 G4 D4  C4 E4 G4 E4 C4 E4 G4 E4  C4 E4 G4 E4 C4 E4 G4 E4  C4 E4 A4 E4 A3 C4 F4 C4  B3 D4 G4 D4 B3 D4 G4 G4' }
  ] },
  forest: { bpm: 66, loop: true, tracks: [
    { w: 'triangle', v: 0.12, s: 'A4 - - - C5 - - -  E5 - - - D5 - - -  B4 - - - D5 - - -  C5 - - - A4 - - -' },
    { w: 'sine', v: 0.06, s: '- - E6 - - - - -  - - - - A5 - - -  - - - - G5 - - -' },
    { w: 'sine', v: 0.2, s: 'A2 - - - - - - -  F2 - - - - - - -  G2 - - - - - - -  E2 - - - - - - -' }
  ] },
  battle: { bpm: 168, loop: true, tracks: [
    { w: 'square', v: 0.07, s: 'D5 D5 F5 D5 A5 D5 G5 F5  Bb4 Bb4 D5 Bb4 F5 Bb4 E5 D5  C5 C5 E5 C5 G5 C5 F5 E5  A4 C#5 E5 A4 G5 E5 C#5 E5' },
    { w: 'triangle', v: 0.2, s: 'D3 D3 D4 D3 D3 D3 D4 D3  Bb2 Bb2 Bb3 Bb2 Bb2 Bb3 Bb2  C3 C3 C4 C3 C3 C3 C4 C3  A2 A2 A3 A2 A2 A2 A3 A2' },
    { w: 'drum', v: 1, s: 'K H S H K H S H  K H S H K H S H  K H S H K H S H  K H S H K S K S' }
  ] },
  victory: { bpm: 150, loop: false, next: 'forest', tracks: [
    { w: 'square', v: 0.08, s: 'G4 G4 G4 C5 - E5 - G5  - - A5 - G5 - - -  F5 F5 F5 A5 - C6 - -  E6 - - - C6 - - - - - - -' },
    { w: 'triangle', v: 0.2, s: 'C3 - C3 - E3 - G3 -  F3 - F3 - G3 - G3 -  F3 - A3 - F3 - A3 -  C3 - G3 - C4 - - - - - - -' }
  ] },
  ending: { bpm: 76, loop: true, tracks: [
    { w: 'triangle', v: 0.13, s: 'E5 - G5 - E5 - C5 -  D5 - F5 - D5 - B4 -  C5 - E5 - G5 - C6 -  B5 - G5 - D5 - - -  A4 - C5 - E5 - A5 -  G5 - F5 - E5 - D5 -  F5 - A5 - G5 - E5 -  D5 - E5 - C5 - - -' },
    { w: 'sine', v: 0.2, s: 'C3 - G3 - C3 - G3 -  G2 - D3 - G2 - D3 -  C3 - G3 - C3 - G3 -  G2 - D3 - G2 - G2 -  A2 - E3 - A2 - E3 -  C3 - G3 - C3 - G3 -  G2 - D3 - G2 - G2 -  A2 - E3 - A2 - E3 -  C3 - G3 - C3 - G3 -  F2 - C3 - F2 - C3 -  G2 - D3 - C3 - - -' },
    { w: 'triangle', v: 0.045, s: 'C4 E4 G4 E4 C4 E4 G4 E4  B3 D4 G4 D4 B3 D4 G4 D4  C4 E4 G4 E4 C4 E4 G4 E4  B3 D4 G4 D4 B3 D4 G4 D4  A3 C4 E4 C4 A3 C4 F4 C4  B3 D4 G4 D4 C4 E4 G4 E4  A3 C4 F4 C4 A3 C4 F4 C4  B3 D4 G4 D4 B3 D4 G4 C4 E4 G4 E4' }
  ] }
};
const SONGS = {};
Object.keys(SONG_DEFS).forEach((k) => {
  const d = SONG_DEFS[k];
  const tracks = d.tracks.map((t) => ({ w: t.w, v: t.v, t: t.s.trim().split(/\s+/) }));
  SONGS[k] = { bpm: d.bpm, loop: d.loop, next: d.next, tracks, len: Math.max.apply(null, tracks.map((t) => t.t.length)) };
});
function auInit() {
  const a = AU;
  if (a.ctx) { if (a.ctx.state === 'suspended') a.ctx.resume(); return; }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    a.ctx = new AC();
    a.master = a.ctx.createGain(); a.master.gain.value = 0.9; a.master.connect(a.ctx.destination);
    a.mus = a.ctx.createGain(); a.mus.connect(a.master);
    a.sfx = a.ctx.createGain(); a.sfx.connect(a.master);
    const len = a.ctx.sampleRate * 1;
    a.noise = a.ctx.createBuffer(1, len, a.ctx.sampleRate);
    const ch = a.noise.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
    auApply();
    if (a.ctx.state === 'suspended') a.ctx.resume();
    if (a.songName) { const n = a.songName; a.songName = ''; playSong(n); }
    if (a.amb) { const k = a.amb; a.amb = ''; auAmbient(k); }
  } catch (e) { a.ctx = null; }
}
function auApply() {
  if (!AU.ctx) return;
  AU.mus.gain.value = AU.musicOn ? AU.musVol * 0.55 : 0;
  AU.sfx.gain.value = AU.sfxOn ? AU.sfxVol : 0;
}
function tone(freq, t, dur, type, vol, dest, slideTo) {
  const c = AU.ctx; if (!c || !freq) return;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.03, dur));
  o.connect(g); g.connect(dest);
  o.start(t); o.stop(t + dur + 0.05);
}
function noiseBurst(t, dur, vol, dest, ftype, freq) {
  const c = AU.ctx; if (!c || !AU.noise) return;
  const s = c.createBufferSource(); s.buffer = AU.noise;
  const f = c.createBiquadFilter(); f.type = ftype || 'bandpass'; f.frequency.value = freq || 1000;
  const g = c.createGain();
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(dest);
  s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
}
function playDrum(k, t) {
  const d = AU.mus;
  if (k === 'K') tone(150, t, 0.12, 'sine', 0.5, d, 40);
  else if (k === 'S') { noiseBurst(t, 0.1, 0.35, d, 'highpass', 1800); tone(220, t, 0.06, 'triangle', 0.15, d); }
  else if (k === 'H') noiseBurst(t, 0.03, 0.12, d, 'highpass', 7000);
}
function playSong(name) {
  if (AU.songName === name && AU.song) return;
  AU.songName = name;
  AU.song = SONGS[name] || null;
  if (!AU.song) return;
  AU.step = 0; AU.stepDur = 60 / AU.song.bpm / 2;
  AU.nextT = AU.ctx ? AU.ctx.currentTime + 0.08 : 0;
}
function stopSong() { AU.song = null; AU.songName = ''; }
function auAmbient(kind) {
  AU.amb = kind;
  if (!AU.ctx) return;
  const wantWind = kind === 'forest' || kind === 'clearing';
  if (wantWind && !AU.wind) {
    const c = AU.ctx;
    AU.wind = c.createBufferSource(); AU.wind.buffer = AU.noise; AU.wind.loop = true;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420;
    AU.windGain = c.createGain(); AU.windGain.gain.value = 0.07;
    AU.wind.connect(f); f.connect(AU.windGain); AU.windGain.connect(AU.sfx);
    AU.wind.start();
  } else if (!wantWind && AU.wind) {
    try { AU.wind.stop(); } catch (e) {}
    AU.wind = null; AU.windGain = null;
  }
}
function auTick() {
  const a = AU;
  if (!a.ctx || a.ctx.state !== 'running') return;
  const now = a.ctx.currentTime;
  if (a.song) {
    if (a.nextT < now - 0.2) a.nextT = now + 0.05;
    let guard = 0;
    while (a.song && a.nextT < now + 0.25 && guard++ < 16) {
      const sg = a.song;
      sg.tracks.forEach((tr) => {
        const tok = tr.t[a.step % tr.t.length];
        if (!tok || tok === '-') return;
        if (tr.w === 'drum') playDrum(tok, a.nextT);
        else tone(noteFreq(tok), a.nextT, a.stepDur * 0.92, tr.w, tr.v, a.mus);
      });
      a.nextT += a.stepDur; a.step++;
      if (!sg.loop && a.step >= sg.len) {
        const nx = sg.next; a.song = null; a.songName = '';
        if (nx) playSong(nx);
        break;
      }
    }
  }
  if (a.amb && now >= a.ambT) {
    if (a.amb === 'city') { sfx('cricket'); a.ambT = now + rand(0.5, 1.4); }
    else if (a.amb === 'forest') {
      const r = Math.random();
      if (r < 0.3) sfx('owl'); else if (r < 0.6) sfx('critter'); else if (r < 0.85) sfx('cricket'); else sfx('leaves');
      a.ambT = now + rand(1.6, 4);
    } else if (a.amb === 'clearing') {
      sfx(Math.random() < 0.6 ? 'magic' : 'critter'); a.ambT = now + rand(1.8, 4);
    } else a.ambT = now + 2;
  }
}
function sfx(name, arg) {
  const a = AU;
  if (!a.ctx || !a.sfxOn || a.ctx.state !== 'running') return;
  const t = a.ctx.currentTime, d = a.sfx;
  switch (name) {
    case 'blip': tone(arg || 260, t, 0.05, 'square', 0.045, d); break;
    case 'ui': tone(660, t, 0.06, 'square', 0.06, d); tone(880, t + 0.05, 0.06, 'square', 0.05, d); break;
    case 'select': tone(520, t, 0.07, 'square', 0.06, d); break;
    case 'stepGrass': noiseBurst(t, 0.05, 0.06, d, 'bandpass', 900); break;
    case 'stepRoad': tone(120 + Math.random() * 30, t, 0.04, 'square', 0.035, d); noiseBurst(t, 0.03, 0.04, d, 'highpass', 2500); break;
    case 'npc': tone(520, t, 0.07, 'triangle', 0.1, d); tone(780, t + 0.07, 0.1, 'triangle', 0.1, d); break;
    case 'alert': tone(880, t, 0.08, 'square', 0.07, d); tone(1175, t + 0.09, 0.1, 'square', 0.07, d); break;
    case 'branch': noiseBurst(t, 0.12, 0.6, d, 'highpass', 1200); tone(180, t, 0.08, 'square', 0.12, d, 60); noiseBurst(t + 0.15, 0.06, 0.35, d, 'bandpass', 2500); break;
    case 'leaves': noiseBurst(t, 0.5, 0.1, d, 'bandpass', 3000); break;
    case 'magic': [784, 988, 1175, 1568].forEach((f, i) => tone(f, t + i * 0.06, 0.22, 'sine', 0.06, d)); break;
    case 'roar': tone(110, t, 1.1, 'sawtooth', 0.16, d, 45); tone(80, t, 1.1, 'square', 0.1, d, 35); noiseBurst(t, 1.1, 0.3, d, 'lowpass', 500); break;
    case 'hit': noiseBurst(t, 0.12, 0.5, d, 'lowpass', 1800); tone(220, t, 0.12, 'square', 0.14, d, 70); break;
    case 'hurt': tone(300, t, 0.2, 'sawtooth', 0.1, d, 100); noiseBurst(t, 0.1, 0.3, d, 'bandpass', 900); break;
    case 'hp': tone(700 + Math.random() * 100, t, 0.03, 'square', 0.035, d); break;
    case 'final': noiseBurst(t, 0.7, 0.6, d, 'lowpass', 2500); tone(120, t, 0.7, 'sawtooth', 0.2, d, 30); [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, t + 0.1 + i * 0.06, 0.4, 'square', 0.06, d)); break;
    case 'vanish': for (let i = 0; i < 8; i++) tone(1500 - i * 140, t + i * 0.12, 0.25, 'sine', 0.05, d); break;
    case 'whoosh': noiseBurst(t, 0.18, 0.2, d, 'bandpass', 1500); break;
    case 'charge': tone(200, t, 0.45, 'sawtooth', 0.06, d, 900); break;
    case 'stomp': noiseBurst(t, 0.3, 0.6, d, 'lowpass', 300); tone(70, t, 0.3, 'sine', 0.3, d, 35); break;
    case 'banner': [659, 784, 988, 1319].forEach((f, i) => tone(f, t + i * 0.07, 0.15, 'square', 0.07, d)); break;
    case 'heart': tone(988, t, 0.1, 'triangle', 0.1, d); tone(1319, t + 0.1, 0.15, 'triangle', 0.1, d); break;
    case 'owl': tone(420, t, 0.25, 'sine', 0.07, d, 360); tone(380, t + 0.35, 0.35, 'sine', 0.07, d, 320); break;
    case 'cricket': for (let i = 0; i < 3; i++) tone(4200, t + i * 0.07, 0.04, 'sine', 0.018, d); break;
    case 'critter': tone(1200, t, 0.08, 'sine', 0.035, d, 1800); tone(1800, t + 0.1, 0.08, 'sine', 0.035, d, 1300); break;
    default: break;
  }
}
const BLIP_PITCH = { him: 170, her: 330, stranger: 220, m1: 260, m2: 190, res: 300, sys: 200 };

/* ====================== 2. SPRITES E RETRATOS ====================== */
function R(c, col, x, y, w, h) { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), w, h); }
function ELL(c, col, cx, cy, rx, ry) {
  c.fillStyle = col;
  const ryy = ry * ry + 0.0001;
  for (let y = -ry; y <= ry; y++) {
    const w = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / ryy)));
    c.fillRect(Math.round(cx - w), Math.round(cy + y), w * 2 + 1, 1);
  }
}
function bmp(c, col, x, y, rows) {
  c.fillStyle = col;
  for (let j = 0; j < rows.length; j++) for (let i = 0; i < rows[j].length; i++) if (rows[j][i] === '#') c.fillRect(Math.round(x) + i, Math.round(y) + j, 1, 1);
}
const PALS = {
  him: { kind: 'him', skin: '#f0c9a6', hair: '#5b3a24', hairStyle: 'long', top: '#1d1d26', topHi: '#2d2d3b', bottom: '#34559a', shoes: '#15151b', eyes: '#4a2a14' },
  her: { kind: 'her', skin: '#f3cfb0', hair: '#6a4128', hairStyle: 'curly', top: '#f6f6f2', topHi: '#dcdcd6', bottom: '#4d70b5', shoes: '#e9e9e9', eyes: '#3a2210' },
  stranger: { kind: 'npc', skin: '#e6bd98', hair: '#2a2a33', hairStyle: 'hat', hat: '#3a2d55', top: '#4b3a68', topHi: '#5d4a80', bottom: '#2f2f3e', shoes: '#111118', eyes: '#222' },
  m1: { kind: 'npc', skin: '#f0c4a0', hair: '#c9c9c9', hairStyle: 'short', top: '#d96a3a', topHi: '#e68457', apron: '#f4f0e0', bottom: '#5a4630', shoes: '#3a2a1c', eyes: '#222' },
  m2: { kind: 'npc', skin: '#d9a878', hair: '#3a2a1c', hairStyle: 'short', top: '#3d7a5a', topHi: '#4f9272', bottom: '#41362c', shoes: '#241a12', eyes: '#222' },
  res: { kind: 'npc', skin: '#f3d0b4', hair: '#8a5a2a', hairStyle: 'short', top: '#d8c04a', topHi: '#e6d268', bottom: '#6a6a8a', shoes: '#2d2d3a', eyes: '#222' }
};
const NAMES = { him: 'Ele', her: 'Ela', stranger: 'Estranho', m1: 'Comerciante', m2: 'Comerciante', res: 'Morador', sys: '' };
function face(c, pal, hx, hy, expr, side) {
  const ink = pal.eyes || '#222', mc = '#a2503f', blush = '#f08a90', brow = '#2a1a10';
  const E = side ? [7] : [2, 7];
  const mx = side ? 6 : 4;
  const e = (dx, dy, w, h, col) => R(c, col || ink, hx + dx, hy + dy, w, h);
  const smile = () => { e(mx, 7, 2, 1, mc); e(mx - 1, 6, 1, 1, mc); e(mx + 2, 6, 1, 1, mc); };
  switch (expr) {
    case 'happy': E.forEach((o) => e(o, 4, 2, 1)); smile(); break;
    case 'love': E.forEach((o) => { e(o, 4, 2, 1); e(o - 1, 6, 2, 1, blush); }); smile(); break;
    case 'laugh': E.forEach((o) => e(o, 4, 2, 1)); e(mx - 1, 6, 4, 3, '#6b1d1d'); e(mx - 1, 6, 4, 1, '#fff'); break;
    case 'angry':
      E.forEach((o) => { e(o, 5, 1, 1); e(o - 1, 3, 3, 1, brow); });
      e(mx, 7, 2, 1, '#7a2a2a'); e(mx - 1, 8, 1, 1, '#7a2a2a'); e(mx + 2, 8, 1, 1, '#7a2a2a'); break;
    case 'surprised':
      E.forEach((o) => { e(o, 3, 2, 3, '#fff'); e(o, 4, 1, 1); });
      e(mx, 7, 2, 2, '#6b1d1d'); break;
    case 'scared':
      E.forEach((o) => { e(o, 3, 2, 3, '#fff'); e(o, 4, 1, 1); e(o, 2, 2, 1, brow); });
      e(mx - 1, 7, 1, 1, mc); e(mx, 8, 1, 1, mc); e(mx + 1, 7, 1, 1, mc); e(mx + 2, 8, 1, 1, mc); break;
    case 'shy':
      E.forEach((o) => { e(o, 5, 1, 1); e(o - 1, 6, 2, 1, blush); });
      e(mx, 7, 1, 1, mc); break;
    case 'worry':
      E.forEach((o) => { e(o, 4, 1, 2); e(o, 3, 2, 1, brow); });
      e(mx, 8, 2, 1, mc); e(mx - 1, 8, 1, 1, mc); break;
    case 'tired':
      E.forEach((o) => { e(o, 4, 2, 1, '#c89878'); e(o, 5, 2, 1); });
      e(mx, 7, 2, 1, mc); e(mx + 1, 8, 1, 1, mc); break;
    case 'smug':
      E.forEach((o) => { e(o, 4, 2, 1, '#c89878'); e(o, 5, 1, 1); });
      e(E[E.length - 1] - 1, 2, 3, 1, brow);
      e(mx + 1, 7, 2, 1, mc); e(mx + 3, 6, 1, 1, mc); break;
    default:
      E.forEach((o) => e(o, 4, 1, 2)); e(mx, 7, 2, 1, mc);
  }
}
function drawHead(c, pal, hx, hy, dir, expr, noFlip) {
  const flip = dir === 'left' && !noFlip;
  if (flip) { c.save(); c.translate(2 * hx + 10, 0); c.scale(-1, 1); }
  const side = dir === 'left' || dir === 'right', up = dir === 'up';
  const H = pal.hair, S = pal.skin, st = pal.hairStyle;
  R(c, S, hx, hy + 1, 10, 8); R(c, S, hx + 1, hy, 8, 1); R(c, S, hx + 2, hy + 9, 6, 1);
  if (side) { R(c, S, hx + 10, hy + 5, 1, 2); R(c, 'rgba(0,0,0,.12)', hx + 3, hy + 5, 2, 2); }
  switch (st) {
    case 'long':
      if (up) R(c, H, hx - 1, hy - 1, 12, 12);
      else if (side) { R(c, H, hx - 1, hy - 1, 8, 11); R(c, H, hx + 7, hy - 1, 3, 3); }
      else { R(c, H, hx - 1, hy - 1, 12, 4); R(c, H, hx - 1, hy + 3, 2, 6); R(c, H, hx + 9, hy + 3, 2, 6); R(c, H, hx + 1, hy + 3, 4, 1); }
      break;
    case 'curly':
      if (up) R(c, H, hx - 2, hy - 1, 14, 11);
      else if (side) { R(c, H, hx - 2, hy - 1, 10, 10); R(c, H, hx + 8, hy - 1, 3, 3); R(c, H, hx - 2, hy + 9, 3, 1); }
      else { R(c, H, hx - 1, hy - 1, 12, 4); R(c, H, hx - 2, hy + 1, 3, 6); R(c, H, hx + 9, hy + 1, 3, 6); R(c, H, hx - 2, hy + 7, 2, 1); R(c, H, hx + 10, hy + 7, 2, 1); R(c, H, hx + 3, hy + 3, 3, 1); }
      for (let i = -1; i < 11; i += 3) R(c, H, hx + i, hy - 2, 2, 1);
      break;
    case 'short':
      if (up) R(c, H, hx - 1, hy - 1, 12, 9);
      else if (side) { R(c, H, hx - 1, hy - 1, 9, 7); R(c, H, hx + 8, hy - 1, 2, 2); }
      else { R(c, H, hx - 1, hy - 1, 12, 3); R(c, H, hx - 1, hy + 2, 1, 3); R(c, H, hx + 10, hy + 2, 1, 3); }
      break;
    case 'hat':
      if (up) R(c, H, hx, hy + 3, 10, 5);
      else R(c, H, hx, hy + 3, 10, 1);
      R(c, pal.hat, hx + 1, hy - 3, 8, 4); R(c, pal.hat, hx - 2, hy + 1, 14, 2);
      R(c, 'rgba(255,255,255,.15)', hx + 1, hy - 3, 8, 1);
      break;
    default: break;
  }
  if (!up) face(c, pal, hx, hy, expr, side);
  if (flip) c.restore();
}
function drawChar(c, pal, x, y, dir, step, expr, o) {
  o = o || {};
  const k = pal.kind, yo = k === 'her' ? 2 : 0;
  const fy = Math.round(y), ox = Math.round(x) - 8;
  const hop = Math.round(o.hop || 0), hun = o.hunch ? 1 : 0;
  const fb = fy - hop, top = fb - 22 + yo;
  const ph = o.walking ? ((Math.floor(step) % 4) + 4) % 4 : 0;
  c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(ox + 3, fy - 1, 10, 2);
  const flip = dir === 'left', d = flip ? 'right' : dir, side = d === 'right';
  if (flip) { c.save(); c.translate(2 * (ox + 8), 0); c.scale(-1, 1); }
  const legCol = k === 'her' ? pal.skin : pal.bottom;
  const leg = (lx, w, l) => { const y0 = top + 16, len = fb - y0; R(c, legCol, lx, y0, w, Math.max(0, len - 2 - l)); R(c, pal.shoes, lx, y0 + len - 2 - l, w, 2); };
  if (!side) { leg(ox + 4, 3, ph === 1 ? 1 : 0); leg(ox + 9, 3, ph === 3 ? 1 : 0); }
  else if (ph === 1 || ph === 3) { leg(ox + 5, 3, ph === 1 ? 1 : 0); leg(ox + 8, 3, ph === 3 ? 1 : 0); }
  else leg(ox + 6, 4, 0);
  const tx = side ? ox + 5 : ox + 3, tw = side ? 6 : 10, ty = top + 9 + hun;
  if (k === 'her') {
    R(c, pal.top, tx, ty, tw, 3); R(c, pal.topHi, tx, ty + 2, tw, 1);
    R(c, pal.skin, tx + 1, ty + 3, tw - 2, 1);
    R(c, pal.bottom, tx, ty + 4, tw, 3 - hun);
    R(c, '#34508a', tx, ty + 6 - hun, tw, 1);
  } else {
    R(c, pal.top, tx, ty, tw, 7);
    R(c, pal.topHi, tx + 1, ty, tw - 2, 1);
    if (k === 'him' && !side && dir !== 'up') { R(c, '#9a9aa8', ox + 7, ty + 1, 1, 3); R(c, '#9a9aa8', ox + 9, ty + 1, 1, 3); R(c, pal.topHi, tx + 2, ty + 5, tw - 4, 1); }
    if (pal.apron && dir !== 'up') R(c, pal.apron, tx + 1, ty + 2, tw - 2, 5);
  }
  const sl = k === 'her' ? pal.skin : pal.top, sw = [0, 1, 0, -1][ph];
  if (!side) {
    R(c, sl, ox + 1, ty + sw, 2, 6); R(c, pal.skin, ox + 1, ty + 6 + sw, 2, 1);
    R(c, sl, ox + 13, ty - sw, 2, 6); R(c, pal.skin, ox + 13, ty + 6 - sw, 2, 1);
  } else { R(c, sl, ox + 6, ty + sw, 3, 6); R(c, pal.skin, ox + 6, ty + 6 + sw, 3, 1); }
  drawHead(c, pal, ox + 3, top + hun, d, expr, true);
  if (flip) c.restore();
}
const HEART_BMP = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'];
const ANGER_BMP = ['.##.##.', '.#...#.', '...#...', '.#...#.', '.##.##.'];
const SWEAT_BMP = ['.#.', '###', '###', '.#.'];
const Q_BMP = ['.###.', '#...#', '...#.', '..#..', '.....', '..#..'];
const STAR_BMP = ['..#..', '.###.', '#####', '.###.', '..#..'];
function drawEmote(c, type, x, y) {
  const bob = Math.round(Math.sin(G.time * 8) * 1);
  y += bob;
  switch (type) {
    case 'alert': bmp(c, '#fff', x - 3, y - 2, ['#####', '#####']); R(c, '#e03a3a', x - 1, y - 9, 3, 5); R(c, '#e03a3a', x - 1, y - 3, 3, 2); break;
    case 'question': bmp(c, '#fff', x - 2, y - 8, Q_BMP); break;
    case 'heart': bmp(c, '#ff5a8a', x - 3, y - 8, HEART_BMP); break;
    case 'anger': bmp(c, '#e0302a', x - 3, y - 7, ANGER_BMP); break;
    case 'sweat': bmp(c, '#7ad0ff', x + 4, y - 4, SWEAT_BMP); break;
    case 'star': bmp(c, '#ffe14a', x - 2, y - 7, STAR_BMP); break;
    default: break;
  }
}
const pctx = $('portrait').getContext('2d');
pctx.imageSmoothingEnabled = false;
function drawPortrait(who, expr) {
  const pal = PALS[who]; if (!pal) return;
  pctx.setTransform(1, 0, 0, 1, 0, 0);
  pctx.clearRect(0, 0, 48, 48);
  pctx.setTransform(3, 0, 0, 3, 0, 0);
  const bgc = { him: '#2b3a5a', her: '#5a2b49', stranger: '#2b2140', m1: '#5a3a2b', m2: '#2b4a3c', res: '#4a4a2b' }[who] || '#2b2140';
  R(pctx, bgc, 0, 0, 16, 16);
  R(pctx, 'rgba(255,255,255,.08)', 0, 0, 16, 5);
  if (pal.kind === 'her') { R(pctx, pal.top, 1, 13, 14, 3); R(pctx, pal.skin, 4, 13, 8, 1); R(pctx, pal.skin, 6, 11, 4, 2); }
  else { R(pctx, pal.top, 1, 13, 14, 3); R(pctx, pal.topHi, 5, 13, 6, 1); R(pctx, pal.skin, 6, 11, 4, 2); if (pal.apron) R(pctx, pal.apron, 4, 14, 8, 2); }
  drawHead(pctx, pal, 3, 3, 'down', expr, true);
}

/* =========================== 3. TILES E MAPAS ====================== */
const T = CONFIG.TILE;
const SOLID = new Set(['T', 'b', 's', 'R', 'Q', 'Y', 'h', 'v', 'd', 'l', 'n', 'm', 'w', 'M', 'c', 'u', 'k']);
const THEMES = {
  city: { grass: ['#4c9a48', '#55a550', '#459142'], tuft: '#3d8239', road: ['#9b9082', '#8f8576', '#a69b8c'], pebble: '#776d61', plaza: ['#cdbfa3', '#c0b295'], trunk: '#6a4426', trunkDk: '#4e3019', leaf: '#2f8a3e', leafDk: '#1f6a2d', leafHi: '#58b858' },
  forest: { grass: ['#2c6847', '#316f4b', '#28603f'], tuft: '#1f5236', road: ['#7c5c3a', '#70522f', '#88663f'], pebble: '#5c4328', plaza: ['#7c5c3a', '#70522f'], trunk: '#4a3020', trunkDk: '#33200f', leaf: '#1f6a3a', leafDk: '#134d2a', leafHi: '#3c8a52' },
  clearing: { grass: ['#3d9a74', '#47a77f', '#388f6b'], tuft: '#2d7a58', road: ['#8a7a58', '#7e6e4e', '#96865f'], pebble: '#6a5c40', plaza: ['#8a7a58', '#7e6e4e'], trunk: '#4a3020', trunkDk: '#33200f', leaf: '#1f7a4a', leafDk: '#14573a', leafHi: '#45a068' }
};
function mkGrid(w, h, ch) { return Array.from({ length: h }, () => Array(w).fill(ch)); }
function fillR(g, x, y, w, h, ch) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (g[j] && g[j][i] !== undefined) g[j][i] = ch; }
function house(g, x, y, w, roof, doorOff) {
  fillR(g, x, y, w, 2, roof); fillR(g, x, y + 2, w, 2, 'h');
  for (let i = x + 1; i < x + w - 1; i += 2) g[y + 2][i] = 'v';
  g[y + 3][x + doorOff] = 'd';
}
function tileAt(m, tx, ty) { return (m.g[ty] && m.g[ty][tx]) || ''; }
function drawTile(c, ch, tx, ty, m) {
  const X = tx * T, Y = ty * T, TH = THEMES[m.theme];
  const rr = (col, x, y, w, h) => R(c, col, X + x, Y + y, w, h);
  const ee = (col, cx, cy, rx, ry) => ELL(c, col, X + cx, Y + cy, rx, ry);
  const grass = () => {
    rr(TH.grass[Math.floor(hsh(tx, ty, 1) * 3)], 0, 0, 16, 16);
    for (let i = 0; i < 4; i++) { const hx = Math.floor(hsh(tx, ty, 10 + i) * 14), hy = Math.floor(hsh(tx, ty, 20 + i) * 13); rr(TH.tuft, hx, hy, 1, 2); rr(TH.tuft, hx + 1, hy + 1, 1, 1); }
  };
  const road = () => {
    rr(TH.road[Math.floor(hsh(tx, ty, 2) * 3)], 0, 0, 16, 16);
    if (m.theme === 'city') { for (let y = 0; y < 16; y += 4) { rr('rgba(0,0,0,.09)', 0, y, 16, 1); const off = ((y / 4) % 2) * 4; for (let x = off; x < 16; x += 8) rr('rgba(0,0,0,.09)', x, y, 1, 4); } }
    else for (let i = 0; i < 5; i++) rr(TH.pebble, Math.floor(hsh(tx, ty, 30 + i) * 14), Math.floor(hsh(tx, ty, 40 + i) * 14), 2, 1);
  };
  const tree = (claw) => {
    grass();
    rr(TH.trunk, 6, 9, 4, 7); rr(TH.trunkDk, 9, 9, 1, 7);
    const v = hsh(tx, ty, 5);
    ee(TH.leafDk, 8, 7, 7, 7); ee(v < 0.5 ? TH.leaf : mixCol(TH.leaf, TH.leafHi, 0.3), 8, 6, 6, 6); ee(TH.leafHi, 6, 4, 3, 2);
    rr(TH.leafDk, 3, 9, 3, 1); rr(TH.leafDk, 10, 10, 3, 1);
    if (claw) for (let i = 0; i < 3; i++) for (let j = 0; j < 6; j++) { rr('#e8dcb8', 4 + i * 3 + j, 6 + j, 1, 1); if (j % 2 === 0) rr('#7ad8ff', 5 + i * 3 + j, 6 + j, 1, 1); }
  };
  switch (ch) {
    case 'g': case 'M': grass(); break;
    case 'r': road(); break;
    case 'p': rr(TH.plaza[(tx + ty) % 2], 0, 0, 16, 16); rr('rgba(0,0,0,.1)', 0, 7, 16, 1); rr('rgba(0,0,0,.1)', 7, 0, 1, 16); break;
    case 'T': tree(false); break;
    case 'c': tree(true); break;
    case 'b': grass(); ee(TH.leafDk, 8, 10, 7, 5); ee(TH.leaf, 8, 9, 6, 4); rr(TH.leafHi, 4, 7, 3, 1); if (hsh(tx, ty, 7) > 0.5) { rr('#e04a5a', 6, 10, 1, 1); rr('#e04a5a', 10, 9, 1, 1); } break;
    case 's': grass(); ee('#6e6e7c', 8, 11, 6, 4); ee('#8d8d99', 8, 10, 5, 3); rr('#b0b0bd', 5, 8, 3, 1); rr('#5c5c68', 4, 13, 8, 1); break;
    case 'f': grass(); for (let i = 0; i < 3; i++) { const fx = 2 + Math.floor(hsh(tx, ty, 50 + i) * 11), fy = 3 + Math.floor(hsh(tx, ty, 60 + i) * 10); rr('#2f7a36', fx, fy + 1, 1, 2); rr(['#f06292', '#ffd54f', '#ffffff', '#ba68c8'][Math.floor(hsh(tx, ty, 70 + i) * 4)], fx - 1, fy, 3, 1); rr('#ffd54f', fx, fy, 1, 1); } break;
    case 'R': case 'Q': case 'Y': {
      const col = { R: '#a8452f', Q: '#3f5f9c', Y: '#c9962e' }[ch], dk = { R: '#80311f', Q: '#2c4778', Y: '#9a7020' }[ch], lt = { R: '#c4614a', Q: '#5d7fbf', Y: '#e6b64a' }[ch];
      rr(col, 0, 0, 16, 16);
      for (let y = 0; y < 16; y += 4) { rr(dk, 0, y + 3, 16, 1); const off = ((y / 4) % 2) * 4; for (let x = off; x < 16; x += 8) rr(dk, x, y, 1, 3); }
      if (!/[RQY]/.test(tileAt(m, tx, ty - 1))) rr(lt, 0, 0, 16, 2);
      if (!/[RQY]/.test(tileAt(m, tx, ty + 1))) rr(dk, 0, 13, 16, 3);
      break;
    }
    case 'h': case 'v': case 'd': {
      rr('#e8d8b8', 0, 0, 16, 16); rr('#d6c49c', 0, 0, 16, 1); rr('#cdb994', 0, 14, 16, 2);
      for (let x = 0; x < 16; x += 5) rr('rgba(0,0,0,.05)', x, 1, 1, 13);
      if (ch === 'v') {
        const lit = hsh(tx, ty, 9) < 0.75; m.winLit = m.winLit || {}; m.winLit[tx + ',' + ty] = lit;
        rr('#6b4a2a', 3, 3, 10, 10); rr(lit ? '#ffe9a0' : '#3a4a6a', 4, 4, 8, 8);
        rr('#6b4a2a', 7, 4, 2, 8); rr('#6b4a2a', 4, 7, 8, 1);
        if (lit) rr('rgba(255,255,255,.35)', 4, 4, 2, 2);
      } else if (ch === 'd') {
        rr('#4e3019', 3, 1, 10, 15); rr('#6b4025', 4, 2, 8, 14); rr('#5a3820', 7, 2, 1, 14); rr('#ffd86b', 10, 9, 2, 2); rr('#8a6a3a', 2, 15, 12, 1);
      }
      break;
    }
    case 'l': grass(); rr('#2d2d38', 7, 4, 2, 11); rr('#2d2d38', 5, 14, 6, 2); rr('#3a3a48', 5, 1, 6, 4); rr('#ffe08a', 6, 2, 4, 2); rr('#fff6c8', 7, 2, 2, 1); break;
    case 'n': grass(); rr('#6b4a2a', 7, 8, 2, 8); rr('#4e3019', 1, 2, 14, 8); rr('#c59a5a', 2, 3, 12, 6); rr('#6b4a2a', 4, 5, 8, 1); rr('#6b4a2a', 4, 7, 6, 1); break;
    case 'm': grass(); rr('#6b4a2a', 7, 9, 2, 7); rr('#3f6fd0', 3, 3, 10, 7); rr('#2c52a8', 3, 8, 10, 2); rr('#e04a4a', 11, 1, 1, 4); rr('#fff', 5, 5, 6, 1); break;
    case 'w': {
      rr(TH.plaza[0], 0, 0, 16, 16);
      rr('#6a9fd0', 0, 0, 16, 16); rr('#8fc0e8', 2 + (tx % 2) * 3, 4, 5, 1); rr('#8fc0e8', 8, 10 - (ty % 2) * 3, 5, 1);
      if (tileAt(m, tx - 1, ty) !== 'w') rr('#9d9aa6', 0, 0, 3, 16);
      if (tileAt(m, tx + 1, ty) !== 'w') rr('#9d9aa6', 13, 0, 3, 16);
      if (tileAt(m, tx, ty - 1) !== 'w') rr('#b8b5c2', 0, 0, 16, 3);
      if (tileAt(m, tx, ty + 1) !== 'w') rr('#8a8794', 0, 13, 16, 3);
      break;
    }
    case 'u': grass(); [[3, 10, 3], [9, 8, 4], [11, 12, 2]].forEach((p) => { rr('#e8e8f0', p[0] + 1, p[1], 1, p[2]); ee('#5ad7ff', p[0] + 1, p[1], 2, 1); rr('#c6f3ff', p[0], p[1] - 1, 1, 1); }); break;
    case 'k': grass(); rr('#4e4e5e', 4, 3, 8, 13); rr('#6a6a7a', 5, 4, 6, 11); rr('#7affff', 7, 6, 2, 5); rr('#7affff', 6, 8, 4, 1); break;
    default: grass();
  }
}
const MAPS = {};
function getMap(id) { if (!MAPS[id]) MAPS[id] = buildMap(id); return MAPS[id]; }
function buildMap(id) {
  const m = id === 'city' ? buildCity() : id === 'forest' ? buildForest() : buildClearing();
  const layer = document.createElement('canvas');
  layer.width = m.w * T; layer.height = m.h * T;
  const lc = layer.getContext('2d');
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) drawTile(lc, m.g[y][x], x, y, m);
  if (m.decor) m.decor(lc, m);
  m.layer = layer;
  m.lights = m.lights || [];
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    const ch = m.g[y][x];
    if (id === 'city' && ch === 'l') m.lights.push({ x: x * T + 8, y: y * T + 4, r: 28, col: '#ffd27a' });
    if (id === 'city' && ch === 'v' && m.winLit && m.winLit[x + ',' + y]) m.lights.push({ x: x * T + 8, y: y * T + 8, r: 13, col: '#ffd27a' });
    if (ch === 'u') m.lights.push({ x: x * T + 8, y: y * T + 10, r: 14, col: '#5ad7ff' });
    if (ch === 'k') m.lights.push({ x: x * T + 8, y: y * T + 8, r: 14, col: '#7affff' });
  }
  return m;
}
const tc = (tx, ty) => ({ x: tx * T + 8, y: ty * T + 8 });
function buildCity() {
  const w = 32, h = 22, g = mkGrid(w, h, 'g');
  fillR(g, 0, 0, w, 1, 'T'); fillR(g, 0, h - 1, w, 1, 'T'); fillR(g, 0, 0, 1, h, 'T'); fillR(g, w - 1, 0, 1, h, 'T');
  for (let x = 2; x < 30; x += 2) if (x !== 14 && x !== 16) g[1][x] = 'T';
  for (let x = 2; x < 30; x += 3) if (x !== 15 && x !== 16 && x !== 14) g[20][x] = 'T';
  fillR(g, 1, 9, 30, 3, 'r'); fillR(g, 15, 1, 2, 21, 'r'); fillR(g, 1, 18, 30, 2, 'r');
  fillR(g, 12, 7, 8, 7, 'p'); fillR(g, 15, 9, 2, 2, 'w');
  house(g, 3, 3, 6, 'R', 2); house(g, 10, 3, 4, 'Q', 1); house(g, 19, 3, 4, 'R', 1); house(g, 24, 3, 6, 'Y', 3);
  house(g, 3, 14, 5, 'R', 2); house(g, 19, 14, 6, 'Q', 3); house(g, 26, 14, 4, 'Y', 1);
  [5, 11, 20, 27].forEach((dx) => fillR(g, dx, 7, 1, 2, 'r'));
  g[8][3] = 'M'; g[8][4] = 'M';
  [[9, 7], [12, 7], [19, 7], [23, 7], [9, 12], [22, 12], [4, 12], [10, 18], [27, 18]].forEach((p) => { g[p[1]][p[0]] = 'l'; });
  g[7][7] = 'm'; g[13][11] = 'n';
  [[2, 13], [9, 13], [27, 12], [13, 15], [18, 15], [2, 20], [10, 20], [26, 20], [28, 8], [1, 12]].forEach((p) => { g[p[1]][p[0]] = 'b'; });
  [[7, 12], [8, 13], [12, 16], [17, 16], [22, 12], [24, 13], [28, 12], [2, 8], [30, 7], [6, 15], [14, 16]].forEach((p) => { g[p[1]][p[0]] = 'f'; });
  g[21][15] = 'r'; g[21][16] = 'r';
  const m = { id: 'city', theme: 'city', w, h, g };
  m.objs = [
    { x: 64, y: 136, r: 26, lines: ['Sua moto, estacionada em frente de casa. Hoje ela vai descansar.'] },
    { x: 11 * T + 8, y: 13 * T + 8, r: 24, lines: ['Placa: "Vila Pirilampo — onde a noite sempre tem luz."'] },
    { x: 7 * T + 8, y: 7 * T + 8, r: 22, lines: ['A caixa de correio está vazia. Só tem uma teia de aranha lá dentro.'] },
    { x: 16 * T, y: 10 * T, r: 34, lines: ['A fonte da praça. A água reflete as luzinhas da cidade.'] }
  ];
  m.decor = (c) => {
    ELL(c, '#aab4c4', 256, 160, 6, 5); ELL(c, '#dbe6f4', 256, 158, 4, 3); R(c, '#ffffff', 255, 150, 2, 6);
    R(c, '#bfe6ff', 252, 152, 1, 2); R(c, '#bfe6ff', 259, 152, 1, 2);
    drawMoto(c, 3 * T, 8 * T);
  };
  return m;
}
function drawMoto(c, x, y) {
  ELL(c, 'rgba(0,0,0,.3)', x + 16, y + 15, 14, 2);
  [[6, 11], [25, 11]].forEach((p) => { ELL(c, '#14141a', x + p[0], y + p[1], 5, 5); ELL(c, '#8a8a99', x + p[0], y + p[1], 3, 3); ELL(c, '#14141a', x + p[0], y + p[1], 1, 1); });
  R(c, '#2a2a33', x + 8, y + 6, 18, 2);
  R(c, '#8a8a99', x + 10, y + 7, 8, 4); R(c, '#4a4a58', x + 11, y + 8, 6, 2);
  R(c, '#c0392b', x + 11, y + 2, 10, 5); R(c, '#e05a4a', x + 12, y + 2, 7, 1);
  R(c, '#15151b', x + 4, y + 3, 8, 2); R(c, '#15151b', x + 3, y + 4, 3, 1);
  R(c, '#2a2a33', x + 23, y + 3, 2, 8); R(c, '#2a2a33', x + 21, y + 2, 5, 1);
  R(c, '#ffe08a', x + 27, y + 3, 3, 3); R(c, '#9a9aa8', x + 2, y + 9, 8, 2);
}
function buildForest() {
  const w = 24, h = 38, g = mkGrid(w, h, 'g'), rnd = mulberry(11);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (x < 2 || x >= w - 2 || y < 1) g[y][x] = 'T';
    else { const r = rnd(); g[y][x] = r < 0.40 ? 'T' : r < 0.47 ? 'b' : r < 0.51 ? 's' : r < 0.57 ? 'f' : 'g'; }
  }
  const path = [[12, 37], [12, 31], [6, 31], [6, 25], [16, 25], [16, 19], [8, 19], [8, 12], [14, 12], [14, 0]];
  const set = (x, y, ch) => { if (g[y] && g[y][x] !== undefined) g[y][x] = ch; };
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i], b = path[i + 1];
    if (a[0] === b[0]) for (let y = Math.min(a[1], b[1]); y <= Math.max(a[1], b[1]); y++) {
      for (let dx = -1; dx <= 1; dx++) set(a[0] + dx, y, 'r');
      [-2, 2].forEach((dx) => { if (g[y][a[0] + dx] === 'T' && rnd() < 0.55) set(a[0] + dx, y, 'g'); });
    } else for (let x = Math.min(a[0], b[0]); x <= Math.max(a[0], b[0]); x++) {
      for (let dy = -1; dy <= 1; dy++) set(x, a[1] + dy, 'r');
      [-2, 2].forEach((dy) => { if (g[a[1] + dy] && g[a[1] + dy][x] === 'T' && rnd() < 0.55) set(x, a[1] + dy, 'g'); });
    }
  }
  const pocket = (cx, cy, r) => { for (let y = 0; y < h; y++) for (let x = 2; x < w - 2; x++) if (Math.hypot(x - cx, y - cy) <= r && y > 0) set(x, y, rnd() < 0.2 ? 'f' : 'g'); };
  const link = (x1, x2, y) => { for (let x = x1; x <= x2; x++) set(x, y, 'g'); };
  pocket(19, 33, 3); link(14, 16, 33);
  pocket(3, 28, 2.2); link(4, 5, 28);
  pocket(21, 22, 2.6); link(18, 19, 22);
  pocket(4, 15, 2.4); link(5, 6, 15);
  set(19, 31, 'u'); set(21, 34, 'u'); set(3, 27, 'c'); set(21, 20, 's'); set(3, 14, 'u'); set(4, 17, 'c');
  const m = { id: 'forest', theme: 'forest', w, h, g };
  const o = (tx, ty, lines) => Object.assign(tc(tx, ty), { r: 24, lines });
  m.objs = [
    o(19, 31, ['Cogumelos azuis brilhando no escuro. As luzes parecem vir deles... mas também de algo bem maior.']),
    o(21, 34, ['Mais cogumelos brilhantes. Eles piscam no mesmo ritmo das luzes lá longe.']),
    o(3, 27, ['Marcas de garras enormes no tronco. Estão brilhando de leve, como se fossem recentes.']),
    o(21, 20, ['Pegadas gigantes na terra ao redor da pedra. O que passou por aqui era pesado.']),
    o(3, 14, ['Cogumelos azuis. Cada vez que você chega perto, o brilho aumenta um pouquinho.']),
    o(4, 17, ['Um tronco partido ao meio, com lascas ainda frescas. Foi daqui que veio o barulho de madeira quebrando?'])
  ];
  const rw = mulberry(5); m.wisps = [];
  for (let i = 0; i < 22; i++) {
    const seg = path[Math.floor(rw() * (path.length - 1))], seg2 = path[path.indexOf(seg) + 1];
    const tt = rw();
    m.wisps.push({ x: (lerp(seg[0], seg2[0], tt) + (rw() * 8 - 4)) * T, y: (lerp(seg[1], seg2[1], tt) + (rw() * 6 - 3)) * T, ph: rw() * 6.28, sp: 0.6 + rw(), r: 4 + rw() * 5 });
  }
  return m;
}
function buildClearing() {
  const w = 20, h = 14, g = mkGrid(w, h, 'T');
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (x + 0.5 - 10) / 9, dy = (y + 0.5 - 6.5) / 6;
    if (dx * dx + dy * dy < 1) g[y][x] = hsh(x, y, 3) < 0.08 ? 'f' : 'g';
  }
  fillR(g, 9, 11, 2, 3, 'r');
  [[10 - 4, 6], [10 + 4, 6], [10 - 3, 3], [10 + 3, 3], [10, 2], [10 - 3, 9], [10 + 3, 9]].forEach((p) => { if (g[p[1]][p[0]] === 'g' || g[p[1]][p[0]] === 'f') g[p[1]][p[0]] = 'k'; });
  const m = { id: 'clearing', theme: 'clearing', w, h, g };
  m.objs = [Object.assign(tc(6, 6), { r: 22, lines: ['Uma pedra com símbolos brilhantes. Parece que ela está viva... e vibrando.'] })];
  m.decor = (c) => {
    const cx = 160, cy = 108;
    [[38, '#7affff'], [28, '#b6ffd8']].forEach((rg) => {
      for (let a = 0; a < 6.283; a += 0.06) R(c, rg[1], cx + Math.cos(a) * rg[0], cy + Math.sin(a) * rg[0] * 0.7, 2, 2);
    });
    for (let a = 0; a < 6.283; a += 1.047) R(c, '#7affff', cx + Math.cos(a) * 34, cy + Math.sin(a) * 24, 3, 3);
  };
  m.lights = [{ x: 160, y: 108, r: 52, col: '#4ad8c0' }];
  return m;
}

/* ========================== 4. MONSTRO E EFEITOS =================== */
const MON = { x: 170, y: 92, hx: 178, hy: 112, s: 0.55, reveal: 0, alpha: 1, flash: 0, warn: 0, on: false, hp: 100, ox: 0 };
function drawMonster(c) {
  if (!MON.on || MON.alpha <= 0) return;
  const t = G.time, rv = MON.reveal;
  c.save();
  c.translate(Math.round(MON.x + MON.ox), Math.round(MON.y));
  c.scale(MON.s, MON.s);
  c.globalAlpha = clamp(MON.alpha, 0, 1);
  const wob = Math.round(Math.sin(t * 3) * 1.5);
  const bodyCol = mixCol('#2f7a4a', '#2a1b3c', clamp(rv * 1.2, 0, 1));
  const glowCol = rv < 0.5 ? '#d8ff6a' : '#ff6a4a';
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha = clamp(MON.alpha, 0, 1) * 0.1;
  for (let i = 0; i < 3; i++) ELL(c, glowCol, 0, -28 + wob, 34 + i * 7, 30 + i * 6);
  c.globalCompositeOperation = 'source-over';
  c.globalAlpha = clamp(MON.alpha, 0, 1);
  ELL(c, 'rgba(0,0,0,.35)', 0, -1, 24, 4);
  const wf = Math.sin(t * (rv > 0.5 ? 12 : 8)), ww = 16 + Math.round(wf * 5);
  ELL(c, 'rgba(170,230,255,.5)', -26, -42 + wob, ww, 9); ELL(c, 'rgba(170,230,255,.5)', 26, -42 + wob, ww, 9);
  ELL(c, 'rgba(210,245,255,.4)', -24, -48 + wob, ww - 4, 5); ELL(c, 'rgba(210,245,255,.4)', 24, -48 + wob, ww - 4, 5);
  [-15, -7, 7, 15].forEach((lx) => { R(c, '#241a30', lx, -14, 2, 14); R(c, '#241a30', lx + (lx < 0 ? -2 : 1), -2, 3, 2); });
  ELL(c, bodyCol, 0, -28 + wob, 20, 17);
  ELL(c, mixCol('#4a9a62', '#3b2858', clamp(rv * 1.2, 0, 1)), -6, -34 + wob, 8, 6);
  const pul = 0.65 + 0.35 * Math.sin(t * 6);
  ELL(c, rv < 0.5 ? '#e6ff6a' : '#ff9a3a', 0, -18 + wob, 12, 9);
  ELL(c, rv < 0.5 ? '#fbffc0' : '#ffe08a', 0, -18 + wob, Math.round(7 * pul), Math.round(5 * pul));
  if (rv > 0.5) { [[-12, -30], [8, -34], [-4, -24], [12, -26]].forEach((p) => R(c, '#ff6a4a', p[0], p[1] + wob, 3, 1)); for (let i = -3; i <= 3; i++) R(c, '#1b1030', i * 5 - 1, -46 + wob + Math.abs(i) * -1 - 6, 3, 4 + (3 - Math.abs(i))); }
  ELL(c, bodyCol, 0, -47 + wob, 12, 10);
  if (rv < 0.5) { ELL(c, '#fff7a0', -5, -48 + wob, 3, 3); ELL(c, '#fff7a0', 5, -48 + wob, 3, 3); R(c, '#2a2a10', -5, -48 + wob, 1, 2); R(c, '#2a2a10', 5, -48 + wob, 1, 2); }
  else {
    R(c, '#ff2a2a', -9, -50 + wob, 6, 3); R(c, '#ff2a2a', 3, -50 + wob, 6, 3); R(c, '#ffd0a0', -7, -50 + wob, 2, 2); R(c, '#ffd0a0', 5, -50 + wob, 2, 2);
    R(c, '#1b1030', -10, -53 + wob, 7, 2); R(c, '#1b1030', 3, -53 + wob, 7, 2);
    R(c, '#111', -6, -42 + wob, 12, 4); for (let i = -5; i < 6; i += 3) R(c, '#fff', i, -42 + wob, 2, 2);
  }
  [-1, 1].forEach((sd) => {
    for (let i = 0; i < 8; i++) R(c, '#241a30', sd * (6 + i) - 1, -56 - i + wob, 2, 2);
    ELL(c, rv < 0.5 ? '#fff7a0' : '#ff6a4a', sd * 14, -64 + wob, 2, 2);
  });
  if (rv > 0.3) {
    [-1, 1].forEach((sd) => {
      R(c, bodyCol, sd * 20 - 2, -36 + wob, 8, 4); R(c, bodyCol, sd * 26 - 2, -40 + wob, 4, 10);
      R(c, '#e8e0f0', sd * 26 - 2, -30 + wob, 2, 4); R(c, '#e8e0f0', sd * 28, -30 + wob, 2, 4);
    });
  }
  c.restore();
  if (MON.flash > 0 || MON.warn > 0) {
    c.save(); c.globalCompositeOperation = 'lighter';
    c.globalAlpha = MON.flash > 0 ? 0.55 : 0.25 + 0.2 * Math.sin(t * 30);
    ELL(c, MON.flash > 0 ? '#ffffff' : '#ff5a3a', MON.x + MON.ox, MON.y - 30 * MON.s, 24 * MON.s, 30 * MON.s);
    c.restore();
  }
}
function burst(x, y, col, n, spd) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.283, s = rand(0.3, 1) * spd;
    G.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 20, life: rand(0.35, 0.8), max: 0.8, col, size: Math.random() < 0.3 ? 2 : 1, grav: 120 });
  }
}
function addFx(dur, draw) { G.fx.push({ t: 0, dur, draw }); }
function fxSlash(x, y, flipx) {
  addFx(0.28, (c, p) => {
    c.save(); c.globalCompositeOperation = 'lighter';
    const n = Math.floor(clamp(p * 2.2, 0, 1) * 22), a = 1 - p;
    c.globalAlpha = a;
    for (let i = 0; i < n; i++) { const px = x + (flipx ? -1 : 1) * (i - 11), py = y - 11 + i; R(c, '#fff6b0', px, py, 2, 2); R(c, '#ffffff', px, py, 1, 1); }
    bmp(c, '#ffe14a', x - 2, y - 2, STAR_BMP);
    c.restore();
  });
}
function fxShock(x, y) {
  addFx(0.6, (c, p) => {
    c.save(); c.globalAlpha = 1 - p;
    const r = 6 + p * 70;
    for (let a = 0; a < 6.283; a += 0.12) R(c, '#ffe9a0', x + Math.cos(a) * r, y + Math.sin(a) * r * 0.3, 2, 2);
    c.restore();
  });
}
function shake(mag, dur) { G.shakeMag = mag; G.shakeT = dur; }

/* =========================== 5. ESTADO ============================= */
function mkEnt(id, pal) { return { id, pal, x: 0, y: 0, dir: 'down', walking: false, step: 0, expr: 'neutral', emote: null, emoteT: 0, hop: 0, vis: true, flash: 0, hunch: false, shk: false, charge: false, lookT: 0, hp: 100 }; }
const P = mkEnt('him', PALS.him), C = mkEnt('her', PALS.her);
const NPCS = { stranger: mkEnt('stranger', PALS.stranger), m1: mkEnt('m1', PALS.m1), m2: mkEnt('m2', PALS.m2), res: mkEnt('res', PALS.res) };
const G = {
  scene: 'lock', stage: 'intro', playing: false, paused: false, control: false, busy: false,
  time: 0, fade: 0, flash: 0, shakeMag: 0, shakeT: 0,
  mapId: '', map: null, cam: { x: 0, y: 0 }, camTarget: null,
  tasks: [], particles: [], fx: [], proj: [], trail: [],
  f: {}, fstep: 0, calm: false, dawn: false, sp: null, nearT: null,
  stepT: 0, idleT: 0, hintCd: 0, leaves: []
};
const DLG = { active: false, full: '', n: 0, acc: 0, pause: 0, done: true, res: null, rej: null, who: 'sys' };
const keys = {}, VK = { left: false, right: false, up: false, down: false };
function curNpcs() { return G.mapId === 'city' ? Object.keys(NPCS).map((k) => NPCS[k]).filter((n) => n.vis) : []; }
function initEnts() {
  [P, C].concat(Object.keys(NPCS).map((k) => NPCS[k])).forEach((e) => {
    e.dir = 'down'; e.walking = false; e.step = 0; e.expr = 'neutral'; e.emote = null; e.emoteT = 0; e.hop = 0; e.vis = true;
    e.flash = 0; e.hunch = false; e.shk = false; e.charge = false; e.hp = 100; e.cheer = false;
  });
  const set = (n, tx, ty, vis) => { n.x = tx * T + 8; n.y = ty * T + 13; n.vis = vis; n.dir = 'down'; };
  set(NPCS.stranger, 18, 8, false); set(NPCS.m1, 27, 7, true); set(NPCS.m2, 22, 18, true); set(NPCS.res, 13, 12, true);
  Object.assign(MON, { x: 170, y: 92, s: 0.55, reveal: 0, alpha: 1, flash: 0, warn: 0, on: false, hp: 100, ox: 0 });
}
function resetWorld() {
  abortAll();
  G.busy = false; G.paused = false; G.control = false; G.fade = 0; G.flash = 0; G.shakeT = 0;
  G.particles = []; G.fx = []; G.proj = []; G.trail = [];
  G.f = { talked: { m1: false, m2: false, res: false, stranger: false }, thanked: { m1: false, m2: false, stranger: false, res: false }, won: false, discovered: false };
  G.fstep = 0; G.calm = false; G.dawn = false; G.sp = null; G.camTarget = null; G.nearT = null; G.hintCd = 0; G.stage = 'intro';
  DLG.active = false; DLG.res = null; DLG.rej = null; DLG.done = true;
  $('dialog').hidden = true; $('stage').classList.remove('dialog-open');
  $('bars').hidden = true; $('banner').hidden = true; $('screen-pause').hidden = true;
  setObjective('');
  Object.keys(keys).forEach((k) => { keys[k] = false; });
  VK.left = VK.right = VK.up = VK.down = false;
  initEnts();
}

/* ====================== 6. ENTRADAS (TECLADO/TOQUE) ================ */
let actionBusy = false;
function onAction() {
  if (!G.playing || G.paused || actionBusy) return;
  if (DLG.active) { advanceDialog(); return; }
  if (G.control) tryInteract();
}
window.addEventListener('keydown', (e) => {
  auInit();
  if (!G.playing) return;
  const k = e.key.toLowerCase();
  if (k === 'escape') { togglePause(); e.preventDefault(); return; }
  if (G.paused) return;
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].indexOf(k) >= 0) e.preventDefault();
  keys[k] = true;
  if (!e.repeat && (k === ' ' || k === 'enter' || k === 'e')) { e.preventDefault(); onAction(); }
});
window.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });
window.addEventListener('blur', clearAllInput);
window.addEventListener('pointerup', clearTouchKeys);
window.addEventListener('pointercancel', clearTouchKeys);
function readDir() {
  let dx = 0, dy = 0;
  if (keys.arrowleft || keys.a || VK.left) dx -= 1;
  if (keys.arrowright || keys.d || VK.right) dx += 1;
  if (keys.arrowup || keys.w || VK.up) dy -= 1;
  if (keys.arrowdown || keys.s || VK.down) dy += 1;
  return { dx, dy };
}

/* ============================ 7. DIÁLOGOS ========================== */
/* Uma fala por vez; nunca avança sozinha. 1º toque completa o texto,
   2º toque (novo comando) avança. */
const dlgEl = $('dialog'), dlgVis = dlgEl.querySelector('.vis'), dlgHid = dlgEl.querySelector('.hid'), dlgArrow = $('dlg-arrow');
function refreshDlg() {
  dlgVis.textContent = DLG.full.slice(0, DLG.n);
  dlgHid.textContent = DLG.full.slice(DLG.n);
  dlgArrow.style.visibility = DLG.done ? 'visible' : 'hidden';
}
function say(who, text, opt) {
  opt = opt || {};
  return new Promise((res, rej) => {
    DLG.res = res; DLG.rej = rej; DLG.active = true; DLG.full = text; DLG.n = 0; DLG.acc = 0; DLG.pause = 0;
    DLG.done = false; DLG.who = who;
    const ex = opt.expr || 'neutral';
    if (who === 'him') { P.expr = ex; if (!opt.keep) C.expr = opt.react || 'neutral'; }
    else if (who === 'her') { C.expr = ex; if (!opt.keep) P.expr = opt.react || 'neutral'; }
    else if (NPCS[who]) NPCS[who].expr = ex;
    $('dlg-name').textContent = NAMES[who] || '';
    if (who === 'sys') dlgEl.classList.add('noportrait'); else { dlgEl.classList.remove('noportrait'); drawPortrait(who, ex); }
    dlgEl.hidden = false;
    $('stage').classList.add('dialog-open');
    clearTouchKeys();
    refreshDlg();
  });
}
function finishDialog() {
  const r = DLG.res;
  DLG.active = false; DLG.res = null; DLG.rej = null; DLG.done = true;
  dlgEl.hidden = true;
  $('stage').classList.remove('dialog-open');
  sfx('select');
  if (r) r();
}
function advanceDialog() {
  if (!DLG.active) return;
  if (!DLG.done) { DLG.n = DLG.full.length; DLG.acc = DLG.n; DLG.pause = 0; DLG.done = true; refreshDlg(); return; }
  finishDialog();
}
function updateDialog(dt) {
  if (!DLG.active || DLG.done) return;
  if (DLG.pause > 0) { DLG.pause -= dt; if (DLG.pause <= 0) DLG.acc = DLG.n; return; }
  DLG.acc += dt * CONFIG.TEXT_CPS;
  let changed = false;
  while (DLG.n < Math.floor(DLG.acc) && DLG.n < DLG.full.length) {
    const ch = DLG.full[DLG.n]; DLG.n++; changed = true;
    if (ch !== ' ' && DLG.n % 2 === 0) sfx('blip', BLIP_PITCH[DLG.who] || 220);
    if (',.!?…'.indexOf(ch) >= 0 && DLG.n < DLG.full.length && DLG.full[DLG.n] !== ch) { DLG.pause = 0.12; break; }
  }
  if (DLG.n >= DLG.full.length) DLG.done = true;
  if (changed || DLG.done) refreshDlg();
}

/* ====================== 8. TAREFAS E CUTSCENES ===================== */
function addTask(fn) { return new Promise((res, rej) => { G.tasks.push({ fn, res, rej }); }); }
function abortAll() {
  const ts = G.tasks; G.tasks = [];
  ts.forEach((t) => t.rej(ABORT));
  if (DLG.rej) { const r = DLG.rej; DLG.rej = null; DLG.res = null; DLG.active = false; r(ABORT); }
  dlgEl.hidden = true; $('stage').classList.remove('dialog-open');
}
function runTasks(dt) {
  const list = G.tasks.slice();
  list.forEach((t) => {
    if (G.tasks.indexOf(t) < 0) return;
    if (t.fn(dt)) { G.tasks.splice(G.tasks.indexOf(t), 1); t.res(); }
  });
}
function wait(ms) { let el = 0; return addTask((dt) => { el += dt * 1000; return el >= ms; }); }
function anim(ms, fn) { let el = 0; return addTask((dt) => { el += dt * 1000; const t = Math.min(1, el / ms); fn(t); return t >= 1; }); }
function bg(p) { p.catch(() => { }); return p; }
function fadeTo(v, ms) { const s = G.fade; return anim(ms, (t) => { G.fade = lerp(s, v, t); }); }
function moveEnt(e, tx, ty, speed, faceAfter) {
  speed = speed || 60;
  return addTask((dt) => {
    const dx = tx - e.x, dy = ty - e.y, d = Math.hypot(dx, dy);
    if (d <= 1) { e.x = tx; e.y = ty; if (faceAfter) e.dir = faceAfter; return true; }
    const s = Math.min(d, speed * dt);
    e.x += dx / d * s; e.y += dy / d * s; e.walking = true;
    e.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
    return false;
  });
}
async function walkPath(e, pts, speed, faceAfter) {
  for (let i = 0; i < pts.length; i++) await moveEnt(e, pts[i][0], pts[i][1], speed, i === pts.length - 1 ? faceAfter : undefined);
}
function dirTo(a, b) { const dx = b.x - a.x, dy = b.y - a.y; return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'); }
function faceEachOther() { P.dir = dirTo(P, C); C.dir = dirTo(C, P); }
function emote(e, type, secs) { e.emote = type; e.emoteT = secs || 1.4; if (type === 'heart') sfx('heart'); if (type === 'alert') sfx('alert'); }
function resetExpr() { P.expr = 'neutral'; C.expr = 'neutral'; P.hunch = false; P.shk = false; C.shk = false; P.charge = false; }
function runScript(fn) {
  if (G.busy) return;
  G.busy = true;
  const id = scriptRun;
  fn().catch((e) => { if (e !== ABORT) console.error(e); }).then(() => { if (id === scriptRun) G.busy = false; });
}
let scriptRun = 0;
function takeControl() { G.control = false; P.walking = false; clearAllInput(); }
function giveControl() { resetExpr(); G.camTarget = null; resetFollower(); G.control = true; G.idleT = 0; refreshObjective(); }
function setObjective(t) { const el = $('objective'); el.textContent = t || ''; el.hidden = !t; }
function setCamTarget(x, y) { G.camTarget = { x, y }; }
function loadMap(id, px, py, dir) {
  G.mapId = id; G.map = getMap(id);
  P.x = px; P.y = py; P.dir = dir || 'up';
  const back = { up: [0, 14], down: [0, -14], left: [14, 0], right: [-14, 0] }[P.dir];
  C.x = px + back[0]; C.y = py + back[1]; C.dir = P.dir;
  G.particles = []; G.fx = []; G.proj = []; G.camTarget = null;
  resetFollower(); updateCamera(0, true);
  if (id === 'forest') { G.leaves = []; for (let i = 0; i < 14; i++) G.leaves.push({ x: Math.random() * 240, y: Math.random() * 160, vx: rand(8, 18), vy: rand(10, 22), ph: Math.random() * 6 }); }
}
function resetFollower() {
  const d = Math.hypot(P.x - C.x, P.y - C.y), n = Math.max(CONFIG.FOLLOW_GAP + 1, Math.ceil(d / 2));
  G.trail = [];
  for (let i = 0; i <= n; i++) G.trail.push({ x: lerp(C.x, P.x, i / n), y: lerp(C.y, P.y, i / n) });
  G.trailAcc = 0;
}

/* =================== 9. ATUALIZAÇÃO E RENDERIZAÇÃO ================= */
function solidAt(px, py) {
  const m = G.map, tx = Math.floor(px / T), ty = Math.floor(py / T);
  if (tx < 0 || ty < 0 || tx >= m.w || ty >= m.h) return true;
  return SOLID.has(m.g[ty][tx]);
}
function npcBlock(x, y) {
  const ns = curNpcs();
  for (let i = 0; i < ns.length; i++) if (Math.abs(x - ns[i].x) < 10 && Math.abs(y - ns[i].y) < 7) return true;
  return false;
}
function canStand(x, y) { return !(solidAt(x - 5, y) || solidAt(x + 5, y) || solidAt(x - 5, y - 5) || solidAt(x + 5, y - 5)) && !npcBlock(x, y); }
function updatePlayer(dt) {
  const d = readDir();
  let dx = d.dx, dy = d.dy;
  if (dx || dy) {
    const l = Math.hypot(dx, dy), sp = CONFIG.SPEED * dt;
    const mx = dx / l * sp, my = dy / l * sp;
    let moved = 0;
    if (mx && canStand(P.x + mx, P.y)) { P.x += mx; moved += Math.abs(mx); }
    if (my && canStand(P.x, P.y + my)) { P.y += my; moved += Math.abs(my); }
    if (dx) P.dir = dx > 0 ? 'right' : 'left'; else P.dir = dy > 0 ? 'down' : 'up';
    if (dx && dy && moved === 0) P.dir = dy > 0 ? 'down' : 'up';
    if (moved > 0) {
      P.walking = true; G.idleT = 0;
      G.trailAcc += moved;
      while (G.trailAcc >= 2) { G.trailAcc -= 2; G.trail.push({ x: P.x, y: P.y }); }
      if (G.trail.length > 400) G.trail.splice(0, G.trail.length - 300);
    }
  }
}
function updateFollower(dt) {
  const tr = G.trail, tg = tr[Math.max(0, tr.length - 1 - CONFIG.FOLLOW_GAP)];
  if (!tg) return;
  const dx = tg.x - C.x, dy = tg.y - C.y, d = Math.hypot(dx, dy);
  if (d > 0.4) {
    const k = Math.min(1, dt * 16);
    C.x += dx * k; C.y += dy * k;
    if (d > 1.2) { C.walking = true; C.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'); }
    G.cIdle = 0;
  } else {
    G.cIdle = (G.cIdle || 0) + dt;
    if (G.cIdle > 3) C.dir = ['left', 'down', 'right', 'down'][Math.floor(G.cIdle / 1.1) % 4];
    else C.dir = dirTo(C, P);
  }
}
function findTarget() {
  let best = null, bd = 27;
  curNpcs().forEach((n) => { const d = Math.hypot(P.x - n.x, P.y - n.y); if (d < bd) { bd = d; best = { kind: 'npc', ref: n, x: n.x, y: n.y - 26 }; } });
  G.map.objs.forEach((o) => { const d = Math.hypot(P.x - o.x, (P.y - 4) - o.y); if (d < o.r && d < bd + 6 && !(best && best.kind === 'npc' && bd < d)) { bd = Math.min(bd, d); best = { kind: 'obj', ref: o, x: o.x, y: o.y - 8 }; } });
  return best;
}
function tryInteract() {
  const t = findTarget();
  if (!t) return;
  if (t.kind === 'npc') runScript(async () => { takeControl(); await talkNpc(t.ref.id); giveControl(); });
  else runScript(async () => { takeControl(); P.dir = dirTo(P, t.ref); sfx('select'); for (const l of t.ref.lines) await say('sys', l); giveControl(); });
}
function tileUnderPlayer() { const m = G.map; return m.g[clamp(Math.floor((P.y - 1) / T), 0, m.h - 1)][clamp(Math.floor(P.x / T), 0, m.w - 1)]; }
function updateCamera(dt, snap) {
  const m = G.map; if (!m) return;
  const tx = G.camTarget ? G.camTarget.x : P.x, ty = G.camTarget ? G.camTarget.y : P.y - 12;
  const maxX = Math.max(0, m.w * T - CONFIG.W), maxY = Math.max(0, m.h * T - CONFIG.H + (DLG.active ? 44 : 0));
  const cx = clamp(tx - CONFIG.W / 2, 0, maxX), cy = clamp(ty - CONFIG.H / 2, 0, maxY);
  if (snap) { G.cam.x = cx; G.cam.y = cy; return; }
  const k = 1 - Math.exp(-dt * (G.camTarget ? 4 : 12));
  G.cam.x += (cx - G.cam.x) * k; G.cam.y += (cy - G.cam.y) * k;
}
function update(dt) {
  G.time += dt;
  [P, C].concat(Object.keys(NPCS).map((k) => NPCS[k])).forEach((e) => { e.walking = false; });
  runTasks(dt);
  updateDialog(dt);
  if (!G.map) return;
  if (G.control && !DLG.active) {
    updatePlayer(dt);
    updateFollower(dt);
    G.nearT = findTarget();
    checkTriggers(dt);
  } else G.nearT = null;
  [P, C].concat(curNpcs()).forEach((e) => {
    if (e.walking) e.step += dt * 7;
    if (e.emoteT > 0) { e.emoteT -= dt; if (e.emoteT <= 0) e.emote = null; }
    if (e.flash > 0) e.flash -= dt;
  });
  curNpcs().forEach((n) => {
    if (n.id === 'res' && !n.walking && !DLG.active && G.control) { n.lookT += dt; if (n.lookT > 2.2) { n.lookT = 0; n.dir = ['left', 'down', 'right', 'down'][Math.floor(G.time / 2.2) % 4]; } }
  });
  if (P.walking) { G.stepT -= dt; if (G.stepT <= 0) { G.stepT = 0.28; const tl = tileUnderPlayer(); sfx(tl === 'r' || tl === 'p' ? 'stepRoad' : 'stepGrass'); } } else G.stepT = 0;
  if (MON.on) { if (MON.flash > 0) MON.flash -= dt; if (!MON.fight) MON.ox = Math.round(Math.sin(G.time * 1.6) * 6); else MON.ox = 0; }
  if (G.shakeT > 0) G.shakeT -= dt;
  if (G.flash > 0) G.flash = Math.max(0, G.flash - dt * 1.8);
  G.particles.forEach((p) => { p.life -= dt; p.vy += p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; });
  G.particles = G.particles.filter((p) => p.life > 0);
  G.fx.forEach((f) => { f.t += dt; });
  G.fx = G.fx.filter((f) => f.t < f.dur);
  if (G.mapId === 'forest') G.leaves.forEach((l) => { l.x += l.vx * dt + Math.sin(G.time * 2 + l.ph) * 6 * dt; l.y += l.vy * dt; if (l.y > 164 || l.x > 244) { l.y = -4; l.x = Math.random() * 240 - 20; } });
  updateCamera(dt, false);
}
function allTalked() { return G.f.talked.m1 && G.f.talked.m2 && G.f.talked.res; }
function checkTriggers(dt) {
  if (G.busy) return;
  if (G.hintCd > 0) G.hintCd -= dt;
  if (G.mapId === 'city') {
    if (P.y > 332) {
      if (G.stage === 'investigate' && allTalked()) { runScript(sceneToForest); return; }
      if (G.hintCd <= 0) {
        G.hintCd = 3;
        const msg = G.stage === 'investigate' ? 'Ainda falta conversar com os moradores antes de entrar na floresta.' : 'A floresta já está tranquila. Hora de ir para casa.';
        runScript(async () => { takeControl(); await say('sys', msg); await moveEnt(P, P.x, 318, 60); giveControl(); });
      }
    }
    if (G.stage === 'return' && Math.abs(P.x - 5.5 * T) < 28 && P.y < 134) {
      if (G.f.thanked.m1 && G.f.thanked.m2) { runScript(sceneFinal); return; }
      if (G.hintCd <= 0) { G.hintCd = 4; runScript(async () => { takeControl(); await say('sys', 'Antes de ir para casa, vale falar com os comerciantes.'); await moveEnt(P, P.x, 150, 60); giveControl(); }); }
    }
  } else if (G.mapId === 'forest') {
    const evs = [[34 * T, forestConv1], [27 * T, forestConv23], [20 * T, forestConv4], [10 * T, forestConv5]];
    const ev = evs[G.fstep];
    if (ev && P.y < ev[0]) { runScript(ev[1]); return; }
    if (G.fstep >= 4 && P.y < 12) runScript(sceneToClearing);
  } else if (G.mapId === 'clearing') {
    if (!G.f.discovered && P.y < 145) runScript(sceneDiscovery);
  }
}
function drawEnt(c, e) {
  if (!e.vis) return;
  if (e.flash > 0 && Math.floor(G.time * 30) % 2 === 0) return;
  const x = e.x + (e.shk ? Math.round((Math.random() - 0.5) * 2) : 0);
  if (e.charge) {
    c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.18;
    ELL(c, '#7affff', e.x, e.y - 12, 11 + Math.round(Math.sin(G.time * 20) * 2), 16); c.restore();
  }
  drawChar(c, e.pal, x, e.y, e.dir, e.step, e.expr, { walking: e.walking, hop: e.hop, hunch: e.hunch });
}
function glow(c, x, y, r, col, a) {
  c.save(); c.globalCompositeOperation = 'lighter';
  for (let i = 3; i >= 1; i--) { c.globalAlpha = a; ELL(c, col, x, y, Math.round(r * i / 3), Math.round(r * i / 3)); }
  c.restore();
}
function render() {
  const c = ctx, m = G.map;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.fillStyle = '#0b0714'; c.fillRect(0, 0, CONFIG.W, CONFIG.H);
  if (m && G.playing) {
    let sx = 0, sy = 0;
    if (G.shakeT > 0) { const k2 = Math.min(1, G.shakeT * 4); sx = Math.round((Math.random() * 2 - 1) * G.shakeMag * k2); sy = Math.round((Math.random() * 2 - 1) * G.shakeMag * k2); }
    const cx = Math.round(G.cam.x) + sx, cy = Math.round(G.cam.y) + sy;
    c.save(); c.translate(-cx, -cy);
    c.drawImage(m.layer, 0, 0);
    const list = [];
    [P, C].concat(curNpcs()).forEach((e) => list.push({ y: e.y, d: () => drawEnt(c, e) }));
    if (G.mapId === 'clearing' && MON.on) list.push({ y: MON.y, d: () => drawMonster(c) });
    list.sort((a, b) => a.y - b.y).forEach((o) => o.d());
    if (G.mapId === 'city') {
      c.fillStyle = G.dawn ? 'rgba(80,60,130,0.18)' : 'rgba(10,14,60,0.42)'; c.fillRect(cx, cy, CONFIG.W, CONFIG.H);
      m.lights.forEach((l) => glow(c, l.x, l.y, l.r, l.col, G.dawn ? 0.03 : 0.07));
      if (G.dawn) { c.fillStyle = 'rgba(255,170,120,0.07)'; c.fillRect(cx, cy, CONFIG.W, CONFIG.H); }
    } else if (G.mapId === 'forest') {
      c.fillStyle = 'rgba(4,18,34,0.46)'; c.fillRect(cx, cy, CONFIG.W, CONFIG.H);
      m.lights.forEach((l) => glow(c, l.x, l.y, l.r, l.col, 0.08));
      m.wisps.forEach((w) => { const x = w.x + Math.sin(G.time * w.sp + w.ph) * 10, y = w.y + Math.cos(G.time * w.sp * 0.8 + w.ph) * 6; glow(c, x, y, w.r + 4, '#7ad8ff', 0.07 + 0.03 * Math.sin(G.time * 3 + w.ph)); R(c, '#e8fbff', x, y, 2, 2); });
      if (G.sp) { const s = G.sp; const fl = 0.6 + 0.4 * Math.sin(G.time * 14); glow(c, s.x, s.y, 16, '#9ae8ff', 0.1 * fl * s.a); R(c, '#ffffff', s.x - 1, s.y - 1, 3, 3); }
    } else if (G.mapId === 'clearing') {
      const calm = G.calm;
      c.fillStyle = calm ? 'rgba(10,40,50,0.18)' : 'rgba(18,10,40,0.34)'; c.fillRect(cx, cy, CONFIG.W, CONFIG.H);
      m.lights.forEach((l) => glow(c, l.x, l.y, l.r, calm ? '#7affc0' : l.col, 0.07));
      const col = calm ? '#aaffd0' : (G.scene === 'battle' ? '#ff8a6a' : '#7ad8ff');
      for (let i = 0; i < 20; i++) {
        const a = G.time * (calm ? 0.25 : 0.6) + i * 0.314, rad = 52 + (i % 5) * 10 + (calm ? 0 : Math.sin(G.time + i) * 6);
        const x = 160 + Math.cos(a) * rad, y = 100 + Math.sin(a * 1.3) * rad * 0.55 - (i % 3) * 8;
        glow(c, x, y, 7, col, 0.08); R(c, '#ffffff', x, y, 2, 2);
      }
    }
    G.proj.forEach((p) => { glow(c, p.x, p.y, 10, '#ff7a4a', 0.12); ELL(c, '#fff0a0', p.x, p.y, 3, 3); ELL(c, '#ff7a4a', p.x, p.y, 2, 2); });
    G.fx.forEach((f) => f.draw(c, f.t / f.dur));
    c.save(); c.globalCompositeOperation = 'lighter';
    G.particles.forEach((p) => { c.globalAlpha = clamp(p.life / 0.5, 0, 1); R(c, p.col, p.x, p.y, p.size, p.size); });
    c.restore();
    [P, C].concat(curNpcs()).forEach((e) => { if (e.vis && e.emote) drawEmote(c, e.emote, Math.round(e.x), Math.round(e.y) - 30 - Math.round(e.hop || 0)); });
    if (G.nearT && G.control) { const t = G.nearT, by = Math.round(Math.sin(G.time * 6) * 1.5); R(c, '#fff', t.x - 3, t.y - 6 + by, 7, 1); R(c, '#fff', t.x - 2, t.y - 5 + by, 5, 1); R(c, '#fff', t.x - 1, t.y - 4 + by, 3, 1); R(c, '#fff', t.x, t.y - 3 + by, 1, 1); }
    c.restore();
    if (G.mapId === 'forest') {
      c.fillStyle = 'rgba(150,230,150,.65)';
      G.leaves.forEach((l) => { c.fillRect(Math.round(l.x), Math.round(l.y), 2, 1); c.fillRect(Math.round(l.x) + 1, Math.round(l.y) + 1, 1, 1); });
    }
    if (G.mapId !== 'city') {
      const g = c.createRadialGradient(120, 80, 60, 120, 80, 150);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.5)');
      c.fillStyle = g; c.fillRect(0, 0, CONFIG.W, CONFIG.H);
    }
  }
  if (G.flash > 0) { c.fillStyle = 'rgba(255,255,255,' + Math.min(1, G.flash) + ')'; c.fillRect(0, 0, CONFIG.W, CONFIG.H); }
  if (G.fade > 0) { c.fillStyle = 'rgba(0,0,0,' + Math.min(1, G.fade) + ')'; c.fillRect(0, 0, CONFIG.W, CONFIG.H); }
}
let lastTs = 0;
function frame(ts) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, ((ts - lastTs) / 1000) || 0);
  lastTs = ts;
  if (!G.paused && G.playing) update(dt);
  render();
  auTick();
}

/* =================== 10. ROTEIRO DA HISTÓRIA ======================= */
const HOME = { px: 6 * T + 8, py: 8 * T + 13 };
function refreshObjective() {
  if (!G.playing) return;
  const st = G.stage, f = G.f;
  if (st === 'investigate') {
    const n = (f.talked.m1 ? 1 : 0) + (f.talked.m2 ? 1 : 0) + (f.talked.res ? 1 : 0);
    setObjective(n < 3 ? 'Converse com os moradores (' + n + '/3)' : 'Siga a rua ao sul até a floresta.');
  } else if (st === 'forest') setObjective('Siga a trilha até a clareira.');
  else if (st === 'clearing') setObjective('Algo brilha à frente...');
  else if (st === 'return') {
    const n = (f.thanked.m1 ? 1 : 0) + (f.thanked.m2 ? 1 : 0);
    setObjective(n < 2 ? 'Fale com os comerciantes (' + n + '/2)' : 'Volte para casa.');
  } else setObjective('');
}
async function sceneIntro() {
  G.scene = 'intro'; G.stage = 'intro'; takeControl();
  P.dir = 'left'; C.dir = 'right';
  await wait(300);
  await fadeTo(0, 1400);
  await wait(500);
  await say('her', 'hoje o trabalho foi muuuito chato, to estressada já.', { expr: 'tired' });
  await say('him', 'novidade....', { expr: 'smug' });
  await say('her', 'hm. já sei oque pode me tirar esse estresse!', { expr: 'happy' });
  await say('him', '.... o que?', { expr: 'neutral' });
  await say('her', '.....', { expr: 'smug' });
  await say('him', '....', { expr: 'neutral' });
  await say('her', 'vamos jogar rematch chegando em casa', { expr: 'laugh' });
  await wait(500);
  const S = NPCS.stranger;
  S.x = 17 * T + 8; S.y = 8 * T + 13; S.vis = true; S.dir = 'left';
  sfx('npc');
  const sw = bg(walkPath(S, [[11 * T + 8, 8 * T + 13]], 55, 'left'));
  await wait(900);
  P.dir = 'right'; C.dir = 'right';
  emote(P, 'alert', 1.2); emote(C, 'alert', 1.2);
  await sw;
  S.dir = 'left';
  G.scene = 'stranger';
  P.dir = 'right'; C.dir = 'right';
  await say('stranger', 'Ei! Vocês dois! Desculpa interromper, mas preciso contar uma coisa...', { expr: 'worry' });
  await say('stranger', 'Estão aparecendo umas luzes estranhas na floresta. No começo eram só uns pontinhos, mas ontem alguém viu algo enorme se mexendo por lá.', { expr: 'worry' });
  await say('stranger', 'Eu não iria até lá se fosse vocês...', { expr: 'worry' });
  await say('her', 'Oque?!', { expr: 'surprised' });
  await say('him', 'Como assim?!', { expr: 'surprised', keep: true });
  await say('stranger', 'É verdade! Algumas pessoas já comentaram sobre isso. Eu não sei o que está acontecendo.', { expr: 'worry' });
  await say('her', 'podemos ver isso, deve ser mais interessante que errar chute no rematch pra hoje..', { expr: 'smug' });
  S.dir = 'down';
  G.stage = 'investigate'; G.scene = 'city';
  giveControl();
}
async function talkNpc(id) {
  const n = NPCS[id], f = G.f, won = f.won;
  P.dir = dirTo(P, n); n.dir = dirTo(n, P); C.dir = dirTo(C, n);
  sfx('npc');
  if (id === 'stranger') {
    if (!won) await say('stranger', 'Cuidado se forem mesmo atrás das luzes. A floresta fica ao sul da cidade.', { expr: 'worry' });
    else if (!f.thanked.stranger) { f.thanked.stranger = true; await say('stranger', 'Então vocês foram lá de verdade?! Pelo visto a coisa grande não incomoda mais ninguém.', { expr: 'happy' }); await say('stranger', 'Eu sabia que podia contar com vocês dois!', { expr: 'laugh' }); }
    else await say('stranger', 'Que noite! Nunca mais duvido de vocês.', { expr: 'happy' });
    return;
  }
  if (id === 'm1') {
    if (!won) {
      if (!f.talked.m1) {
        f.talked.m1 = true;
        await say('her', 'oii, boa noite! eu e meu namorado estamos investigando as luzes da floresta, voce esta sabendo de algo a respeito?', { expr: 'happy' });
        await say('m1', 'Boa noite! Ah, as luzes? Sim, ouvi falar!', { expr: 'happy' });
        await say('m1', 'Um rapaz veio aqui mais cedo dizendo que viu umas luzes azuis entre as árvores. Ele jurou que elas estavam seguindo ele!', { expr: 'surprised' });
        await say('m1', 'Eu, hein... prefiro ficar aqui na minha lojinha.', { expr: 'worry' });
        await say('her', 'caramba, isso e muito estranho! vamos cuidar disso.', { expr: 'worry' });
      } else await say('m1', 'Cuidado com essas luzes, viu? Eu prefiro ficar aqui na minha lojinha.', { expr: 'worry' });
    } else if (!f.thanked.m1) {
      f.thanked.m1 = true;
      await say('m1', 'Vocês voltaram! Já fiquei sabendo de tudo, as notícias correm rápido por aqui!', { expr: 'surprised' });
      await say('m1', 'A floresta está calminha de novo, e a culpa é de vocês dois. Muito obrigado, de coração!', { expr: 'happy' });
    } else await say('m1', 'Já contei para a rua inteira! Vocês dois são famosos agora!', { expr: 'laugh' });
    return;
  }
  if (id === 'm2') {
    if (!won) {
      if (!f.talked.m2) {
        f.talked.m2 = true;
        await say('him', 'boa noite, sera que poderia nos ajudar com algumas informações?', { expr: 'neutral' });
        await say('m2', 'Luzes? Olha, eu não sei o que está acontecendo, mas tenho escutado uns barulhos vindos da floresta.', { expr: 'worry' });
        await say('m2', 'Parece madeira quebrando... só que muito mais alto.', { expr: 'surprised' });
        await say('m2', 'Se forem investigar, tomem cuidado.', { expr: 'worry' });
        await say('him', 'certo, obrigada !', { expr: 'happy' });
      } else await say('m2', 'Aquele barulho de madeira quebrando... eu não consigo esquecer. Tomem cuidado.', { expr: 'worry' });
    } else if (!f.thanked.m2) {
      f.thanked.m2 = true;
      await say('m2', 'Os barulhos pararam! Finalmente vou conseguir dormir tranquilo.', { expr: 'happy' });
      await say('m2', 'Eu sabia que era algo grande... mas confesso que não imaginava tanto. Obrigado por salvarem a cidade!', { expr: 'surprised' });
    } else await say('m2', 'Hoje eu durmo como um bebê. Graças a vocês!', { expr: 'happy' });
    return;
  }
  if (id === 'res') {
    if (!won) {
      if (!f.talked.res) {
        /* Ordem corrigida (item 4): Ela abre, Morador fala, Ela fecha, Ele conclui. */
        f.talked.res = true;
        await say('her', 'Oii, boa noite! Eu e meu namorado estamos investigando as luzes da floresta, você está sabendo de algo a respeito?', { expr: 'happy' });
        await say('res', 'Vocês também estão atrás dessas luzes?', { expr: 'surprised' });
        await say('res', 'Eu vi uma coisa brilhante perto da clareira. Por um instante achei que fosse um animal...', { expr: 'worry' });
        await say('res', 'Mas animais não costumam fazer aquele barulho.', { expr: 'scared' });
        await say('her', 'Entendi. Que estranho.', { expr: 'worry' });
        await say('him', 'Eu e minha namorada vamos investigar isso.', { expr: 'neutral' });
      } else await say('res', 'Eu vi aquela coisa brilhante de longe... não vão sozinhos, hein?', { expr: 'scared' });
    } else await say('res', 'Muito obrigado de novo! Hoje eu vou dormir com a janela aberta!', { expr: 'happy' });
  }
}
async function sceneToForest() {
  takeControl(); G.scene = 'forest'; G.stage = 'forest';
  await fadeTo(1, 600);
  loadMap('forest', 12 * T + 8, 36 * T + 13, 'up');
  G.fstep = 0; G.f.won = false;
  playSong('forest'); auAmbient('forest');
  refreshObjective();
  sfx('leaves');
  await wait(300);
  await fadeTo(0, 900);
  giveControl();
}
async function forestConv1() {
  takeControl(); G.fstep = 1; faceEachOther();
  await say('her', 'porque que a gente ta indo sozinhos? a gente nao tem arma nem nada, se for algo perigoso a gente ta ferrado seu besta', { expr: 'worry' });
  await say('him', 'nao se preocupa, eu to aqui', { expr: 'smug' });
  await say('her', 'isso só me preocupa mais', { expr: 'smug' });
  P.expr = 'angry'; emote(P, 'anger', 1.8); sfx('hurt');
  P.shk = true;
  await wait(1500);
  P.shk = false;
  giveControl();
}
async function forestConv23() {
  takeControl(); G.fstep = 2;
  G.sp = { x: 10 * T + 8, y: 22 * T, a: 0 };
  await anim(500, (t) => { G.sp.a = t; });
  sfx('magic'); setCamTarget(G.sp.x, G.sp.y + 30);
  P.dir = 'up'; C.dir = 'up';
  await wait(900);
  await say('him', 'cacete, olha la!', { expr: 'surprised' });
  emote(C, 'alert', 1.2);
  await say('her', 'MEU DEUS! vamo sair daqui', { expr: 'scared' });
  setCamTarget(P.x, P.y - 12);
  faceEachOther();
  await say('him', 'oque? sair? ja ficou com medo? aff', { expr: 'smug', react: 'scared' });
  await say('her', 'nao to com medo macho', { expr: 'angry', react: 'smug' });
  await wait(900);
  await say('her', 'droga, vamos logo entao', { expr: 'worry', react: 'smug' });
  await anim(600, (t) => { G.sp.a = 1 - t; });
  G.sp = null;
  giveControl();
}
async function forestConv4() {
  takeControl(); G.fstep = 3; faceEachOther();
  await say('him', 'kkkkkk relaxa, nao deve ser nada demais xurubinha', { expr: 'laugh' });
  await say('her', 'e se for?', { expr: 'worry' });
  await say('him', 'ai a gente morre ne', { expr: 'smug' });
  await say('her', 'é... mas pelo menos a gente ta junto.', { expr: 'happy' });
  emote(C, 'heart', 1.6);
  await bg(anim(500, (t) => { C.hop = Math.sin(t * Math.PI) * 4; }));
  await wait(900);
  await say('him', 'é, ok.', { expr: 'shy', react: 'happy' });
  emote(P, 'sweat', 1.4); emote(C, 'heart', 1.4);
  await wait(900);
  giveControl();
}
async function forestConv5() {
  takeControl(); G.fstep = 4; faceEachOther();
  await say('her', 'voce escutou isso? nas arvores?', { expr: 'worry' });
  await say('him', 'escutei, tem algo aqui perto', { expr: 'worry', react: 'scared' });
  emote(C, 'alert', 1);
  const tx = P.x - 11, ty = P.y;
  await moveEnt(C, tx, ty, 80, 'right');
  P.dir = 'left'; C.dir = 'right';
  emote(C, 'heart', 1.4); C.expr = 'scared'; P.expr = 'shy';
  await wait(500);
  sfx('branch'); shake(2, 0.3);
  setCamTarget(P.x + 34, P.y - 52);
  await wait(1600);
  setCamTarget(P.x, P.y - 12);
  await wait(500);
  giveControl();
}
async function sceneToClearing() {
  takeControl(); G.scene = 'clearing'; G.stage = 'clearing';
  await fadeTo(1, 600);
  loadMap('clearing', 10 * T, 12 * T + 13, 'up');
  MON.on = true; MON.x = 170; MON.y = 92; MON.s = 0.55; MON.reveal = 0; MON.alpha = 1; MON.fight = false;
  auAmbient('clearing'); sfx('magic');
  refreshObjective();
  await fadeTo(0, 900);
  giveControl();
}
async function sceneDiscovery() {
  takeControl(); G.f.discovered = true; G.scene = 'clearing';
  P.dir = 'up'; C.dir = 'up';
  emote(P, 'alert', 1.2); emote(C, 'alert', 1.2);
  setCamTarget(160, 130);
  sfx('magic');
  await wait(900);
  bg(anim(3500, (t) => { MON.s = lerp(0.55, 0.78, t); MON.reveal = t * 0.25; }));
  await say('her', 'OLHA ISSO, É UM GRANDE VAGALUME, SERA QUE E UM DINOSSAURO?', { expr: 'surprised' });
  bg(anim(2500, (t) => { MON.s = lerp(0.78, 0.9, t); MON.reveal = lerp(0.25, 0.7, t); }));
  sfx('magic');
  await say('him', 'NAO, NAO É. CARAMBA QUE ISSO', { expr: 'surprised', react: 'scared' });
  bg(anim(2200, (t) => { MON.reveal = lerp(0.7, 1, t); }));
  await say('her', 'MEUUUUUU DEUUUUUUUSSSSSSSS', { expr: 'scared', react: 'scared' });
  playSong('battle'); G.scene = 'battle'; G.stage = 'battle';
  MON.fight = true;
  sfx('roar'); shake(6, 1.4); G.flash = 0.6;
  emote(P, 'alert', 1.6); emote(C, 'alert', 1.6);
  P.shk = true; C.shk = true;
  await anim(1100, (t) => { MON.x = lerp(170, MON.hx, easeOut(t)); MON.y = lerp(92, MON.hy, easeOut(t)); MON.s = lerp(0.9, 1, t); });
  P.shk = false; C.shk = false;
  await wait(300);
  await sceneBattle();
}

/* ---------- Batalha automática (pausa entre as falas; jogador só avança) ---------- */
const BT = { px: 96, py: 140, cx: 68, cy: 152 };
function setBar(id, pct) {
  const el = $(id);
  el.querySelector('.fill').style.width = pct + '%';
  el.querySelector('.trail').style.width = pct + '%';
}
function setTimeoutSafe(fn, ms) { const id = scriptRun; setTimeout(() => { if (id === scriptRun && !G.paused) fn(); }, ms); }
function hitMon(dmg, flip) {
  MON.hp = Math.max(0, MON.hp - dmg); setBar('bar-boss', MON.hp);
  MON.flash = 0.25; sfx('hit'); shake(3, 0.25);
  burst(MON.x - 8, MON.y - 30, '#fff6a0', 16, 90);
  fxSlash(MON.x - 14, MON.y - 28, flip);
  for (let i = 0; i < 4; i++) setTimeoutSafe(() => sfx('hp'), i * 70);
}
function hurtP(dmg) {
  P.hp = Math.max(8, P.hp - dmg); setBar('bar-me', P.hp);
  P.flash = 0.35; P.expr = 'worry'; sfx('hurt'); shake(4, 0.3);
  burst(P.x, P.y - 12, '#ff6a5a', 12, 70);
}
async function monLunge(dodge) {
  MON.warn = 1; sfx('charge'); await wait(520); MON.warn = 0;
  const bx = MON.hx; sfx('whoosh');
  const lunge = anim(300, (t) => { MON.x = bx - 56 * Math.sin(t * Math.PI * 0.5); });
  const react = anim(300, (t) => { P.x = BT.px - (dodge ? 24 : 0) * Math.sin(t * Math.PI); P.hop = dodge ? Math.sin(t * Math.PI) * 10 : 0; });
  await Promise.all([lunge, react]);
  if (!dodge) hurtP(24);
  await anim(260, (t) => { MON.x = lerp(bx - 56, bx, t); });
  P.x = BT.px; P.hop = 0;
}
async function playerStrike(dmg, flip) {
  P.dir = 'right'; const sx = P.x; sfx('whoosh');
  P.expr = 'angry';
  await anim(200, (t) => { P.x = lerp(sx, MON.hx - 44, easeOut(t)); });
  hitMon(dmg, flip);
  await Promise.all([
    anim(260, (t) => { MON.x = MON.hx + 12 * Math.sin(t * Math.PI); }),
    anim(300, (t) => { P.x = lerp(MON.hx - 44, BT.px, easeOut(t)); })
  ]);
  MON.x = MON.hx;
}
async function fireOrb(hit) {
  const o = { x: MON.x - 16, y: MON.y - 46 }; G.proj.push(o);
  sfx('magic');
  const sx = o.x, sy = o.y;
  const ex = P.x + 2, ey = P.y - 12;
  const fl = anim(420, (t) => { o.x = lerp(sx, ex, t); o.y = lerp(sy, ey, t) - Math.sin(t * Math.PI) * 10; });
  if (!hit) {
    const dj = bg(anim(420, (t) => { P.hop = t > 0.55 ? Math.sin((t - 0.55) / 0.45 * Math.PI) * 10 : 0; }));
    await Promise.all([fl, dj]);
  } else await fl;
  G.proj.splice(G.proj.indexOf(o), 1);
  if (hit) hurtP(22); else burst(o.x, o.y, '#ff9a5a', 8, 50);
  P.hop = 0;
}
async function monStomp() {
  MON.warn = 1; sfx('charge'); await wait(450); MON.warn = 0;
  await anim(380, (t) => { MON.y = MON.hy - Math.sin(t * Math.PI * 0.5) * 30; });
  await anim(200, (t) => { MON.y = lerp(MON.hy - 30, MON.hy, t * t); });
  sfx('stomp'); shake(7, 0.5); fxShock(MON.x, MON.y);
  await anim(420, (t) => { P.hop = Math.sin(t * Math.PI) * 14; });
  P.hop = 0;
}
async function sceneBattle() {
  G.scene = 'battle';
  MON.hp = 100; P.hp = 100; MON.fight = true;
  setBar('bar-boss', 100); setBar('bar-me', 100); $('bars').hidden = false;
  await Promise.all([moveEnt(P, BT.px, BT.py, 55, 'right'), moveEnt(C, BT.cx, BT.cy, 55, 'right')]);
  P.dir = 'right'; C.dir = 'right';
  setCamTarget(160, 130);
  await say('him', 'Merda, por que que a gente veio aqui mesmo em?', { expr: 'worry', react: 'scared' });
  await monLunge(true);
  await playerStrike(18, false);
  await say('her', 'Toma cuidado amorrr!', { expr: 'worry', keep: true });
  await fireOrb(false); await fireOrb(true);
  await say('her', 'Não morre! Não posso ficar viúva.', { expr: 'scared', keep: true });
  await say('her', 'Ai!', { expr: 'scared', keep: true });
  await say('him', 'Não se preocupa.', { expr: 'tired', keep: true });
  P.hunch = true; emote(P, 'sweat', 1.6);
  await say('him', 'Você não pode me ajudar não?', { expr: 'tired', keep: true });
  C.dir = 'right';
  await say('her', 'Não! A Lívia não sabe programar o jogo pra eu te ajudar! Só um pode lutar! Você é o homem, se vira!', { expr: 'angry', keep: true });
  /* QUARTA PAREDE QUEBRADA! — reação de indignação do namorado */
  $('banner').hidden = false; sfx('banner'); shake(3, 0.3);
  P.dir = 'left'; P.expr = 'angry'; emote(P, 'anger', 2.2);
  await wait(2300);
  $('banner').hidden = true;
  P.dir = 'right'; P.hunch = false;
  await monStomp();
  await playerStrike(22, false);
  await say('her', 'Você vai conseguir!!', { expr: 'happy', keep: true });
  P.hunch = true;
  await monLunge(true);
  P.hunch = false;
  await playerStrike(20, true);
  /* Ataque final: a fala acompanha o golpe */
  P.charge = true; sfx('charge'); P.expr = 'angry';
  await anim(500, (t) => { if (Math.random() < 0.6) burst(P.x + rand(-8, 8), P.y - rand(0, 22), '#7affff', 1, 20); P.hop = Math.sin(t * Math.PI * 4) * 2; });
  P.hop = 0;
  const finalLine = say('him', 'Seu cara de cu!', { expr: 'angry', keep: true });
  const sx = P.x; sfx('whoosh');
  const chargeAnim = anim(240, (t) => { P.x = lerp(sx, MON.hx - 46, easeOut(t)); });
  await Promise.all([finalLine, chargeAnim]);
  P.charge = false;
  MON.hp = 0; setBar('bar-boss', 0);
  G.flash = 1; sfx('final'); shake(9, 0.9); MON.flash = 0.6;
  burst(MON.x, MON.y - 30, '#ffffff', 40, 160); burst(MON.x, MON.y - 30, '#ffe14a', 30, 120);
  fxSlash(MON.x - 14, MON.y - 28, false); fxSlash(MON.x - 14, MON.y - 40, true);
  await Promise.all([
    anim(700, (t) => { MON.x = MON.hx + 36 * easeOut(t); MON.y = MON.hy - Math.sin(t * Math.PI) * 22; }),
    anim(500, (t) => { P.x = lerp(MON.hx - 46, BT.px + 10, easeOut(t)); })
  ]);
  await wait(500);
  await sceneVictory();
}
async function sceneVictory() {
  G.scene = 'victory'; G.stage = 'victory';
  $('bars').hidden = true; MON.fight = false;
  playSong('victory'); sfx('vanish');
  P.dir = 'right'; C.dir = 'right'; P.hunch = true; P.expr = 'tired'; emote(P, 'sweat', 2.5);
  bg(anim(3200, (t) => { MON.alpha = 1 - t; if (Math.random() < 0.8) burst(MON.x + rand(-18, 18), MON.y - rand(8, 50), '#fff6a0', 1, 30); G.particles.forEach((p) => { if (p.col === '#fff6a0') p.vy -= 3; }); }));
  bg(anim(5200, (t) => { G.calm = t > 0.3; }));
  C.cheer = true;
  bg(addTask((dt) => { if (!C.cheer) { C.hop = 0; return true; } C.hop = Math.abs(Math.sin(G.time * 9)) * 5; return false; }));
  emote(C, 'star', 2.5);
  await moveEnt(C, BT.px - 22, BT.py + 6, 60, 'right');
  await say('her', 'CARAMBAA AMOOOR ISSO FOI INCRIVEL, vc foi muito bem meu lindo parabens!!! mas apanhou para caramba tambem em', { expr: 'laugh', react: 'tired' });
  C.cheer = false;
  P.expr = 'smug'; emote(P, 'sweat', 1.5);
  await say('him', 'ainda bem que eu to aqui ne, vc ficou so olhando folgadinha', { expr: 'smug', react: 'laugh' });
  MON.on = false; await wait(400);
  await say('her', 'acho melhor a gente sair daqui', { expr: 'worry', react: 'tired' });
  await say('him', 'tu acha?', { expr: 'smug', react: 'worry' });
  await sceneReturn();
}
async function sceneReturn() {
  G.scene = 'return'; G.stage = 'return';
  await fadeTo(1, 800);
  G.f.won = true; G.dawn = true; G.calm = false; MON.on = false; G.camTarget = null;
  resetExpr(); P.hunch = false; C.cheer = false; C.hop = 0;
  loadMap('city', 15 * T + 8 + 8, 19 * T + 13, 'up');
  auAmbient('city'); playSong('city');
  NPCS.res.x = 16 * T + 8; NPCS.res.y = 15 * T + 13; NPCS.res.vis = true; NPCS.res.dir = 'down';
  NPCS.stranger.vis = true; NPCS.stranger.x = 7 * T + 8; NPCS.stranger.y = 8 * T + 13;
  P.x = 16 * T + 8; P.y = 20 * T + 4; resetFollower();
  setCamTarget(P.x, P.y - 30);
  await fadeTo(0, 1000);
  setCamTarget(P.x, P.y - 40);
  await moveEnt(P, 16 * T + 8, 18 * T + 13, 40, 'up');
  emote(NPCS.res, 'alert', 1.4); sfx('alert');
  NPCS.res.dir = 'down';
  await anim(500, (t) => { NPCS.res.hop = Math.sin(t * Math.PI * 2) * 4; });
  NPCS.res.hop = 0;
  await moveEnt(NPCS.res, 16 * T + 8, 17 * T + 13 - 22, 70, 'down');
  P.dir = 'up'; C.dir = 'up';
  await say('res', 'ESPERA... vocês conseguiram?!', { expr: 'surprised' });
  await say('res', 'Então aquilo que estava na floresta finalmente foi embora?!', { expr: 'surprised' });
  await say('res', 'Muito obrigado! Vocês salvaram nossa cidade!', { expr: 'happy' });
  G.f.thanked.res = true;
  emote(C, 'heart', 1.4);
  giveControl();
}
async function sceneFinal() {
  takeControl(); G.scene = 'final'; G.stage = 'final';
  setObjective('');
  await fadeTo(1, 800);
  P.x = HOME.px; P.y = HOME.py; C.x = HOME.px - 16; C.y = HOME.py; P.dir = 'left'; C.dir = 'right';
  resetExpr(); G.camTarget = null; updateCamera(0, true);
  await wait(300);
  await fadeTo(0, 900);
  await say('her', 'ufa, que dia em! mas agora...', { expr: 'tired' });
  await say('him', 'rematch?', { expr: 'smug' });
  await say('her', 'claro! como acertou?', { expr: 'surprised' });
  await say('him', 'nada, só chutei.', { expr: 'smug', react: 'laugh' });
  await wait(300);
  const door = 5 * T + 8;
  const pw = bg(walkPath(P, [[door, HOME.py], [door, 6 * T + 12]], 45, 'up'));
  await wait(500);
  const cw = bg(walkPath(C, [[door, HOME.py], [door, 6 * T + 14]], 45, 'up'));
  await Promise.all([pw, cw]);
  sfx('select');
  await fadeTo(1, 1600);
  await wait(500);
  showEnd();
}

/* ================== 11. INTERFACE E INICIALIZAÇÃO ================== */
const app = $('app'), stage = $('stage');
const TOUCH_MQ = window.matchMedia ? window.matchMedia('(pointer: coarse)') : { matches: false };
function enableTouch() { app.classList.add('touch'); resize(); }
/* Tela cheia proporcional: ocupa o máximo da área, sem distorcer (240x160). */
function resize() {
  const iw = window.innerWidth, ih = window.innerHeight || document.documentElement.clientHeight;
  let s = Math.min(iw / CONFIG.W, ih / CONFIG.H);
  const si = Math.floor(s);
  if (si >= 2 && s < si * 1.45) s = si;              // inteiros só se não desperdiçar muita tela (pixel art nítida)
  s = Math.max(s, 0.4);
  stage.style.width = Math.floor(CONFIG.W * s) + 'px';
  stage.style.height = Math.floor(CONFIG.H * s) + 'px';
  stage.style.setProperty('--u', (Math.floor(CONFIG.W * s) / CONFIG.W) + 'px');
}
if (TOUCH_MQ.matches || 'ontouchstart' in window || (navigator.maxTouchPoints || 0) > 0) app.classList.add('touch');
window.addEventListener('touchstart', () => { if (!app.classList.contains('touch')) enableTouch(); }, { passive: true, once: true });
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 200));
document.addEventListener('fullscreenchange', () => setTimeout(resize, 100));
if (window.visualViewport) window.visualViewport.addEventListener('resize', resize);

/* ---------- Direcional: 4 botões independentes (pointerId por botão) ---------- */
const touchPointers = new Map(); // pointerId -> direção ('up'|'down'|'left'|'right'|null)
function clearAllInput() {
  Object.keys(keys).forEach((k) => { keys[k] = false; });
  clearTouchKeys();
}
function clearTouchKeys() {
  touchPointers.clear();
  VK.left = VK.right = VK.up = VK.down = false;
  document.querySelectorAll('.dpad-btn.on').forEach((b) => b.classList.remove('on'));
}
function refreshVK() {
  const dirs = new Set(touchPointers.values());
  VK.left = dirs.has('left'); VK.right = dirs.has('right');
  VK.up = dirs.has('up'); VK.down = dirs.has('down');
  document.querySelectorAll('.dpad-btn').forEach((b) => b.classList.toggle('on', dirs.has(b.dataset.dir)));
}
document.querySelectorAll('.dpad-btn').forEach((btn) => {
  const dir = btn.dataset.dir;
  btn.addEventListener('pointerdown', (e) => {
    auInit();
    e.preventDefault();
    try { btn.setPointerCapture(e.pointerId); } catch (err) {}
    touchPointers.set(e.pointerId, dir);
    refreshVK();
  });
  const release = (e) => {
    if (touchPointers.has(e.pointerId)) { touchPointers.delete(e.pointerId); refreshVK(); }
  };
  btn.addEventListener('pointerup', release);
  btn.addEventListener('pointercancel', release);
  btn.addEventListener('lostpointercapture', release);
  btn.addEventListener('click', (e) => e.preventDefault());
});
/* Soltar um dedo em qualquer lugar limpa só o que ele segurava */
window.addEventListener('pointerup', clearTouchKeys);
window.addEventListener('pointercancel', clearTouchKeys);
/* Botões de ação/pausa: respondem no pointerdown, sem arrastar a página */
function bindHoldButton(id, fn) {
  const el = $(id);
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); auInit(); if (!actionBusy) { actionBusy = true; fn(); setTimeout(() => { actionBusy = false; }, 180); } });
  el.addEventListener('click', (e) => e.preventDefault());
}
bindHoldButton('btn-act', onAction);
bindHoldButton('btn-pause', togglePause);
dlgEl.addEventListener('pointerdown', (e) => { e.preventDefault(); if (!actionBusy) { actionBusy = true; onAction(); setTimeout(() => { actionBusy = false; }, 180); } });
dlgArrow.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); if (!actionBusy) { actionBusy = true; onAction(); setTimeout(() => { actionBusy = false; }, 180); } });
document.addEventListener('contextmenu', (e) => { if (G.playing) e.preventDefault(); });
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('touchmove', (e) => { if (G.playing) e.preventDefault(); }, { passive: false });

/* ---------- Telas ---------- */
const scr = { lock: $('screen-lock'), menu: $('screen-menu'), pause: $('screen-pause'), end: $('screen-end') };
let openingTimer = null;
function tryUnlock(ev) {
  ev.preventDefault();
  const input = $('pw'), msg = $('lock-msg'), form = $('lock-form');
  const v = input.value.trim();
  if (!v) { msg.textContent = 'Digite a senha para entrar.'; return; }
  if (v.toLowerCase() !== CONFIG.PASSWORD.toLowerCase()) {
    msg.textContent = 'Senha incorreta. Tente de novo.'; input.value = '';
    form.classList.remove('shake'); void form.offsetWidth; form.classList.add('shake');
    input.focus(); return;
  }
  msg.textContent = ''; input.value = '';
  auInit(); sfx('banner');
  if (openingTimer) return;
  scr.lock.classList.add('opening');
  openingTimer = setTimeout(() => {
    openingTimer = null;
    scr.lock.hidden = true; scr.lock.classList.remove('opening');
    showMenu();
  }, 1300);
}
function showMenu() {
  G.scene = 'menu'; G.playing = false; G.map = null; G.mapId = '';
  scr.menu.hidden = false; scr.end.hidden = true; scr.pause.hidden = true;
  playSong('city'); auAmbient('');
  $('btn-start').focus();
}
function startGame() {
  auInit();
  scriptRun++;
  resetWorld();
  scr.menu.hidden = true; scr.end.hidden = true; scr.pause.hidden = true;
  G.playing = true; G.scene = 'intro';
  G.fade = 1;
  loadMap('city', HOME.px, HOME.py, 'left');
  C.x = HOME.px - 16; C.y = HOME.py; C.dir = 'right'; resetFollower();
  playSong('city'); auAmbient('city');
  runScript(sceneIntro);
}
function restartGame() { scriptRun++; abortAll(); G.busy = false; startGame(); }
function showEnd() {
  G.playing = false; G.scene = 'end';
  dlgEl.hidden = true; $('stage').classList.remove('dialog-open'); $('bars').hidden = true; setObjective('');
  clearAllInput();
  const c = $('end-art').getContext('2d'); c.imageSmoothingEnabled = false;
  c.clearRect(0, 0, 64, 40);
  drawChar(c, PALS.him, 26, 36, 'down', 0, 'happy', {});
  drawChar(c, PALS.her, 40, 36, 'down', 0, 'love', {});
  bmp(c, '#ff5a8a', 29, 4, HEART_BMP);
  playSong('ending'); auAmbient('');
  scr.end.hidden = false;
  $('btn-again').focus();
}
function backToMenu() {
  scriptRun++; abortAll(); resetWorld(); G.fade = 0; G.map = null; G.mapId = '';
  G.playing = false; scr.end.hidden = true; scr.pause.hidden = true;
  showMenu();
}
function togglePause() {
  if (!G.playing) return;
  G.paused = !G.paused;
  scr.pause.hidden = !G.paused;
  if (G.paused) clearAllInput();
  sfx('ui');
  if (G.paused) $('btn-resume').focus();
}
function fullscreen() {
  const el = document.documentElement;
  try {
    if (document.fullscreenElement || document.webkitFullscreenElement) { (document.exitFullscreen || document.webkitExitFullscreen).call(document); }
    else (el.requestFullscreen || el.webkitRequestFullscreen).call(el);
  } catch (e) {}
  setTimeout(resize, 150);
}
const fsOk = !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen);
document.querySelectorAll('.btn-fs').forEach((b) => { if (!fsOk) b.hidden = true; else b.addEventListener('click', fullscreen); });
$('lock-form').addEventListener('submit', tryUnlock);
$('btn-start').addEventListener('click', () => { sfx('ui'); startGame(); });
$('btn-resume').addEventListener('click', togglePause);
$('btn-restart').addEventListener('click', restartGame);
$('btn-again').addEventListener('click', backToMenu);
$('btn-music').addEventListener('click', () => { AU.musicOn = !AU.musicOn; $('btn-music').textContent = 'MÚSICA: ' + (AU.musicOn ? 'LIGADA' : 'DESLIGADA'); auApply(); saveSettings(); });
$('btn-sfx').addEventListener('click', () => { AU.sfxOn = !AU.sfxOn; $('btn-sfx').textContent = 'EFEITOS: ' + (AU.sfxOn ? 'LIGADOS' : 'DESLIGADOS'); auApply(); saveSettings(); if (AU.sfxOn) sfx('ui'); });
$('vol-music').addEventListener('input', (e) => { AU.musVol = e.target.value / 100; auApply(); saveSettings(); });
$('vol-sfx').addEventListener('input', (e) => { AU.sfxVol = e.target.value / 100; auApply(); saveSettings(); sfx('select'); });
function saveSettings() { try { localStorage.setItem('heartquest.audio', JSON.stringify({ m: AU.musicOn, s: AU.sfxOn, mv: AU.musVol, sv: AU.sfxVol })); } catch (e) {} }
function loadSettings() {
  try {
    const s = JSON.parse(localStorage.getItem('heartquest.audio') || 'null');
    if (!s) return;
    AU.musicOn = s.m !== false; AU.sfxOn = s.s !== false;
    AU.musVol = clamp(+s.mv, 0, 1) || 0; AU.sfxVol = clamp(+s.sv, 0, 1) || 0;
    $('vol-music').value = Math.round(AU.musVol * 100); $('vol-sfx').value = Math.round(AU.sfxVol * 100);
    $('btn-music').textContent = 'MÚSICA: ' + (AU.musicOn ? 'LIGADA' : 'DESLIGADA');
    $('btn-sfx').textContent = 'EFEITOS: ' + (AU.sfxOn ? 'LIGADOS' : 'DESLIGADOS');
  } catch (e) {}
}
loadSettings();
resetWorld();
resize();
requestAnimationFrame(frame);
$('pw').focus();
