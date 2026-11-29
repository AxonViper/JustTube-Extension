/*
 * Lift music: plays waiting music while an ad is muted.
 *
 * ads.js mutes the ad and sends `justtube:ad-music` events: "play:<volume 0-1>"
 * while the ad is muted, "stop" when it ends or you unmute it. This file plays
 * the loop (audio/lift.ogg, made by scripts/lift-music.py) with Web Audio so it
 * loops with no gap. It fades in and out, follows the player's volume, and
 * carries on from where it stopped at the next ad.
 */
(() => {
  'use strict';

  const { api } = globalThis.JustTube;
  const LEVEL = 0.4; // Music at 40% of the player's volume.

  let allowed = false;
  let ctx = null;
  let gain = null;
  let buffer = null;
  let loading = null;
  let source = null;
  let startedAt = 0; // When the loop's start would have played.
  let offset = 0; // Where to carry on next time.
  let wanted = false;

  function setAllowed(s) {
    allowed = s.enabled && s.adSkip && s.adMusic;
    if (!allowed) stop();
  }
  globalThis.JustTubeKit.onSettings(setAllowed);

  // Asks the background script for the music, as base64 text.
  async function loadMusic() {
    if (!api.runtime?.id) throw new Error('extension was reloaded');
    const res = await api.runtime.sendMessage({ type: 'jt:lift-music' });
    if (!res?.data) throw new Error('no music');
    const text = atob(res.data);
    const bytes = new Uint8Array(text.length);
    for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
    return bytes.buffer;
  }

  function getBuffer() {
    loading ??= loadMusic()
      .then((b) => ctx.decodeAudioData(b))
      .then((b) => (buffer = b))
      .catch((err) => {
        loading = null;
        console.warn('[JustTube] waiting music unavailable', err);
      });
    return loading;
  }

  // The browser may block sound until you click the page, so it starts on the
  // first click.
  function resumeOnGesture() {
    const go = () => ctx?.resume();
    document.addEventListener('pointerdown', go, { once: true, capture: true });
    document.addEventListener('keydown', go, { once: true, capture: true });
  }

  async function play(volume) {
    if (!allowed) return;
    wanted = true;
    if (!ctx) {
      ctx = new AudioContext();
      gain = ctx.createGain();
      gain.gain.value = 0;
      gain.connect(ctx.destination);
    }
    const target = volume * LEVEL;
    if (source) {
      gain.gain.setTargetAtTime(target, ctx.currentTime, 0.1);
      return;
    }
    await getBuffer();
    if (!buffer || !wanted || source) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
      if (ctx.state === 'suspended') resumeOnGesture();
    }
    const now = ctx.currentTime;
    source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(gain);
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(target, now + 0.8);
    source.start(now, offset % buffer.duration);
    startedAt = now - offset;
  }

  function stop() {
    wanted = false;
    if (!source) return;
    const now = ctx.currentTime;
    offset = (now - startedAt) % buffer.duration;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(gain.gain.value, now);
    gain.gain.linearRampToValueAtTime(0, now + 0.5);
    source.stop(now + 0.55);
    source = null;
  }

  document.addEventListener('justtube:ad-music', (e) => {
    const msg = typeof e.detail === 'string' ? e.detail : '';
    if (msg === 'stop') stop();
    else if (msg.startsWith('play:')) play(Number(msg.slice(5)) || 0);
  });
})();
