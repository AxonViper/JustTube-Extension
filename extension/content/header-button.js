/*
 * The JustTube settings button in YouTube's top bar, beside the bell. It opens
 * the small settings menu (the popup page) in a panel under the button.
 *
 * The panel's page saves settings itself. This file adds the button, sizes the
 * panel and closes it on Escape, a click outside or a page change.
 */
(() => {
  'use strict';

  const { api } = globalThis.JustTube;
  const kit = globalThis.JustTubeKit;
  const PANEL_URL = api.runtime.getURL('popup/popup.html');
  const PANEL_ORIGIN = new URL(PANEL_URL).origin;

  let settings = null;
  let button = null;
  let panel = null;
  let frame = null;
  let observer = null;

  // Three sliders, in YouTube's 24px outline style.
  const ICON = ['M4 7h9', 'M17 7h3', 'M4 17h3', 'M11 17h9', 'M15 5v4', 'M9 15v4', 'M4 12h3', 'M11 12h9', 'M9 10v4'];

  function makeButton() {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'jt-settings-button';
    b.setAttribute('aria-label', 'JustTube settings');
    b.setAttribute('aria-haspopup', 'dialog');
    b.setAttribute('aria-expanded', 'false');
    b.append(kit.svg(ICON));
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      if (panel?.classList.contains('jt-open')) close();
      else open();
    });
    return b;
  }

  // ---- Panel ----

  function theme() {
    return document.documentElement.hasAttribute('dark') ? 'dark' : 'light';
  }

  function buildPanel() {
    panel = document.createElement('div');
    panel.className = 'jt-settings-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'JustTube settings');
    frame = document.createElement('iframe');
    frame.title = 'JustTube settings';
    frame.className = 'jt-settings-frame';
    panel.append(frame);
    document.body.append(panel);
  }

  function place() {
    if (!button || !panel) return;
    const r = button.getBoundingClientRect();
    panel.style.top = `${Math.round(r.bottom + 6)}px`;
    panel.style.right = `${Math.max(8, Math.round(window.innerWidth - r.right))}px`;
  }

  /**
   * After JustTube is updated, tabs that were already open can't show the
   * settings page ("This page has been blocked"), so it says so and shows a
   * Reload button.
   */
  function orphaned() {
    try {
      return !api.runtime?.id;
    } catch {
      return true;
    }
  }

  function showUpdated() {
    if (panel.querySelector('.jt-settings-updated')) return;
    frame.hidden = true;
    const box = document.createElement('div');
    box.className = 'jt-settings-updated';
    const title = document.createElement('p');
    title.className = 'jt-settings-updated-title';
    title.textContent = 'JustTube was updated';
    const text = document.createElement('p');
    text.textContent = 'Reload this page to open its settings.';
    const reload = document.createElement('button');
    reload.type = 'button';
    reload.textContent = 'Reload';
    reload.addEventListener('click', () => location.reload());
    box.append(title, text, reload);
    panel.append(box);
  }

  function open() {
    if (!panel) buildPanel();
    if (orphaned()) {
      showUpdated();
    } else {
      // Loads with YouTube's light/dark mode.
      const src = `${PANEL_URL}?embedded=1&theme=${theme()}`;
      if (frame.getAttribute('src') !== src) frame.src = src;
    }
    place();
    panel.classList.add('jt-open');
    button?.setAttribute('aria-expanded', 'true');
    document.addEventListener('pointerdown', onOutside, true);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', place);
  }

  function close() {
    if (!panel) return;
    panel.classList.remove('jt-open');
    button?.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', onOutside, true);
    document.removeEventListener('keydown', onKey, true);
    window.removeEventListener('resize', place);
  }

  function onOutside(e) {
    if (panel.contains(e.target) || button?.contains(e.target)) return;
    close();
  }

  function onKey(e) {
    if (e.key === 'Escape') {
      close();
      button?.focus();
    }
  }

  // The panel page sends its size, and asks to close after "All settings".
  window.addEventListener('message', (e) => {
    if (!frame || e.source !== frame.contentWindow || e.origin !== PANEL_ORIGIN) return;
    const msg = e.data;
    if (!msg || typeof msg !== 'object' || msg.justtube !== 'panel') return;
    if (typeof msg.height === 'number') {
      frame.style.height = `${Math.min(Math.ceil(msg.height), window.innerHeight - 80)}px`;
    }
    // As wide as the page's columns. It's pinned by its right edge, so it grows
    // to the left.
    if (typeof msg.width === 'number') {
      panel.style.width = `${Math.min(Math.ceil(msg.width), window.innerWidth - 16)}px`;
    }
    if (msg.close) close();
  });

  document.addEventListener('yt-navigate-start', close);

  // ---- Button ----

  function sync() {
    const want = !!settings?.headerButton;
    const buttons = document.querySelector('ytd-masthead #end #buttons');
    if (!want) {
      button?.remove();
      close();
      return;
    }
    if (!buttons) return;
    if (!button) button = makeButton();
    // Goes just before YouTube's button list, not inside it. Inside, YouTube
    // added a hidden copy of its last button on page changes, which doubled the
    // icons.
    if (buttons.previousElementSibling !== button) buttons.before(button);
  }

  /** Runs when settings change. The button stays while JustTube is off, so
      it can be turned back on from here. */
  function update(next) {
    settings = next;
    sync();
    if (next.headerButton && !observer) {
      // YouTube builds the top bar later and sometimes rebuilds it.
      observer = new MutationObserver(() => {
        if (!button?.isConnected || button.nextElementSibling?.id !== 'buttons') sync();
      });
      observer.observe(document.documentElement, { childList: true, subtree: true });
    } else if (!next.headerButton && observer) {
      observer.disconnect();
      observer = null;
    }
  }

  kit.onSettings(update);
})();
