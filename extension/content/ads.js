/*
 * Mute and dim ads.
 *
 * Runs in the page (manifest "world": "MAIN") to use the player's own
 * mute()/unMute(), so YouTube's volume button stays right. The setting is on
 * <html data-jt-ad-skip="on|off"> (set by content.js). The dimming is in
 * player.css.
 *
 * While #movie_player has the `ad-showing` class, the ad is muted.
 *
 * It doesn't skip ads: YouTube reports script clicks on Skip and seeking inside
 * an ad, so you press Skip yourself.
 *
 * If you unmute the ad, it stays unmuted for the rest of it. When the ads end,
 * the sound comes back, unless you muted the video yourself before. While the
 * ad is muted, it tells ad-music.js to play music with a `justtube:ad-music`
 * event: "play:<volume 0-1>" every tick, "stop" when done.
 */
(() => {
  'use strict';

  const root = document.documentElement;
  let timer = 0;
  let mutedByUs = false; // We muted this ad break and will unmute after.
  let userUnmuted = false; // You unmuted during the break, so it's left alone.
  let music = false;

  function tellMusic(msg) {
    document.dispatchEvent(new CustomEvent('justtube:ad-music', { detail: msg }));
  }

  function on() {
    return root.getAttribute('data-jt') === 'on' && root.getAttribute('data-jt-ad-skip') === 'on';
  }

  function player() {
    const p = document.getElementById('movie_player');
    return p && typeof p.isMuted === 'function' ? p : null;
  }

  function tick() {
    const p = player();
    if (!p || !p.classList.contains('ad-showing')) return end();
    if (!on()) return;

    // Mutes once per break. If you unmute, it stays unmuted.
    if (!mutedByUs && !userUnmuted) {
      if (!p.isMuted()) {
        p.mute();
        mutedByUs = true;
      } else {
        userUnmuted = true; // You'd already muted it.
      }
    } else if (mutedByUs && !p.isMuted()) {
      mutedByUs = false;
      userUnmuted = true;
    }

    if (mutedByUs) {
      music = true;
      tellMusic(`play:${Math.max(0, Math.min(1, (p.getVolume?.() ?? 100) / 100))}`);
    } else if (music) {
      music = false;
      tellMusic('stop');
    }

  }

  function start() {
    if (timer) return;
    tick();
    timer = setInterval(tick, 200);
  }

  function end() {
    clearInterval(timer);
    timer = 0;
    const p = player();
    if (music) tellMusic('stop');
    music = false;
    if (mutedByUs && p?.isMuted()) p.unMute();
    mutedByUs = false;
    userUnmuted = false;
  }

  // Follows the player's `ad-showing` class. The player is created later and
  // stays across pages, so it waits for it first.
  let watched = null;
  const classWatch = new MutationObserver(() => {
    if (watched?.classList.contains('ad-showing')) start();
    else if (timer) end();
  });

  function attach() {
    const p = document.getElementById('movie_player');
    if (!p || p === watched) return;
    watched = p;
    classWatch.disconnect();
    classWatch.observe(p, { attributes: true, attributeFilter: ['class'] });
    if (p.classList.contains('ad-showing')) start();
  }

  // Looks for the player until it exists, and again after each page change in
  // case it was replaced.
  const finder = new MutationObserver(() => {
    attach();
    if (watched) finder.disconnect();
  });
  attach();
  if (!watched) finder.observe(root, { childList: true, subtree: true });
  document.addEventListener('yt-navigate-finish', attach);

  // Setting turned on during an ad: mute now. Turned off: give the sound back.
  new MutationObserver(() => {
    if (!on()) end();
    else if (watched?.classList.contains('ad-showing')) start();
  }).observe(root, { attributes: true, attributeFilter: ['data-jt', 'data-jt-ad-skip'] });
})();
