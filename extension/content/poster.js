/*
 * Sets the player's thumbnail while a video starts (watch.js picks it and
 * sends it with a `justtube:poster` event: the picture's URL, or '' to
 * remove it).
 *
 * Runs in the page (manifest "world": "MAIN"). YouTube already preloads the
 * thumbnail; Chrome only reuses that download for a style set by the page
 * itself, so a style set by the extension loaded it twice and logged a
 * "cross-world-for-csp" warning.
 */
(() => {
  'use strict';

  document.addEventListener('justtube:poster', (e) => {
    const player = document.querySelector('ytd-watch-flexy #movie_player');
    const url = typeof e.detail === 'string' ? e.detail : '';
    if (!player) return;
    if (url) player.style.setProperty('--jt-poster', `url("${url.replace(/["\\\n]/g, '')}")`);
    else player.style.removeProperty('--jt-poster');
  });
})();
