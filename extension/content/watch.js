/*
 * Minimal Video Player: the parts that need a script. watch.css does the
 * layout.
 *
 * - Under the video: every button except Like/Dislike and Save is hidden
 *   (data-jt-tucked) and shown at the top of the ⋮ menu. Choosing one clicks
 *   the hidden button, so it works like YouTube's own.
 * - In the player: Autoplay, Theatre mode, Miniplayer and Play on TV move from
 *   the bar to the bottom of the ⚙ menu.
 * - When the Up next panel takes or gives back the right column, the player
 *   resizes so the video fills the space.
 * - Opens and closes the Up next panel with the pointer, and stops a reloaded
 *   watch page from starting next to the sidebar.
 */
(() => {
  'use strict';

  const kit = globalThis.JustTubeKit;
  const html = document.documentElement;
  const ACTIONS = 'ytd-watch-metadata #actions ytd-menu-renderer';
  const KEEP_LIKE = 'segmented-like-dislike-button-view-model, ytd-segmented-like-dislike-button-renderer, like-button-view-model, dislike-button-view-model';
  const SAVE_LABEL = /^save\b/i;
  // Up next is a slide-out panel. syncPanelMode sets data-jt-panel for
  // watch.css. (A :has() in the CSS did this before, but it made the whole
  // watch page slow.)
  const PANEL_MODE =
    'ytd-watch-flexy[is-two-columns_]:not([fullscreen]):not(:has(#secondary ytd-engagement-panel-section-list-renderer[visibility="ENGAGEMENT_PANEL_VISIBILITY_EXPANDED"]:not([target-id^="engagement-panel-ads"])))';
  const AUTOPLAY_ICON = 'M4.5 12a7.5 7.5 0 0 1 12.8-5.3M19.5 12a7.5 7.5 0 0 1-12.8 5.3M17.5 3.5v3.5H14M6.5 20.5V17H10M10 9.2v5.6l4.6-2.8z';

  let settings = { enabled: false, simpleWatch: false };
  let attached = false;

  const on = () => settings.enabled && settings.simpleWatch;

  // ---- Helpers ----

  /** A button's name: its text, or its label, or its tooltip. */
  function labelOf(el) {
    const button = el.querySelector('button, a, [role="button"]') ?? el;
    const text = (button.textContent || '').trim().replace(/\s+/g, ' ');
    return text || button.getAttribute('aria-label') || button.getAttribute('title') || el.getAttribute('aria-label') || '';
  }

  function cloneIcon(from) {
    const svg = from?.querySelector('svg');
    if (!svg) return null;
    const copy = svg.cloneNode(true);
    copy.removeAttribute('id');
    copy.setAttribute('aria-hidden', 'true');
    copy.setAttribute('width', '24');
    copy.setAttribute('height', '24');
    copy.removeAttribute('style'); // YouTube's icons fill their box. This one is 24px.
    copy.style.cssText = 'width:24px;height:24px;flex:none;fill:currentColor';
    return copy;
  }

  const STROKE = { fill: 'none', stroke: '#fff', 'stroke-width': '1.6', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
  const strokeIcon = (d) => kit.svg([d], { pathAttrs: STROKE });

  /** Hidden by YouTube itself (its own display:none). */
  function hiddenByYouTube(el) {
    return !el || el.style.display === 'none' || el.hidden;
  }

  // ---- Under the video: Like/Dislike and Save, the rest in ⋮ ----

  function syncActions() {
    const menu = document.querySelector(ACTIONS);
    if (!menu) return;
    const overflow = menu.querySelector(':scope > :is(#button-shape, yt-icon-button#button):not([hidden])');
    const items = menu.querySelectorAll(':scope > :is(#top-level-buttons-computed, #flexible-item-buttons) > *');
    for (const item of items) {
      const keep = !on() || !overflow || item.matches(KEEP_LIKE) || !!item.querySelector(KEEP_LIKE) || SAVE_LABEL.test(labelOf(item));
      if (keep === !item.hasAttribute('data-jt-tucked')) continue;
      item.toggleAttribute('data-jt-tucked', !keep);
    }
  }

  let actionsClickAt = 0;

  function closeActionsMenu(list) {
    // Clicking ⋮ again closes it.
    const button = [...document.querySelectorAll(`${ACTIONS} > :is(#button-shape, yt-icon-button#button):not([hidden]) button`)].find((b) => b.offsetWidth > 0);
    kit.closeMenu(list, button);
  }

  function makeProxy(source, list) {
    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'jt-sub-item jt-proxy-item';
    item.setAttribute('role', 'menuitem');
    const label = document.createElement('span');
    label.textContent = labelOf(source);
    const icon = cloneIcon(source);
    if (icon) item.append(icon);
    item.append(label);
    item.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      closeActionsMenu(list);
      const target = source.querySelector('button, a, [role="button"]') ?? source;
      setTimeout(() => target.click(), 150);
    });
    return item;
  }

  function syncActionsMenu() {
    if (!on() || performance.now() - actionsClickAt > 4000) return;
    const list = kit.openMenuList();
    if (!list || list.querySelector(':scope > .jt-proxy-item')) return;
    const tucked = [...document.querySelectorAll(`${ACTIONS} [data-jt-tucked]`)].filter((el) => labelOf(el));
    if (!tucked.length) return;
    list.prepend(...tucked.map((el) => makeProxy(el, list)));
    kit.refitMenu(list);
  }

  // ---- Player: Autoplay, Theatre mode, Miniplayer, Play on TV in ⚙ ----

  /** The ⚙ menu's first page. */
  function mainSettingsMenu(player) {
    for (const panel of player.querySelectorAll('.ytp-settings-menu .ytp-panel')) {
      if (!panel.querySelector(':scope > .ytp-panel-header')) return panel.querySelector(':scope > .ytp-panel-menu');
    }
    return null;
  }

  const PLAYER_ITEMS = [
    {
      key: 'autoplay',
      source: '.ytp-autonav-toggle, .ytp-button[data-tooltip-target-id="ytp-autonav-toggle-button"]',
      label: () => 'Autoplay',
      icon: () => strokeIcon(AUTOPLAY_ICON),
      checked: (player) => player.querySelector('.ytp-autonav-toggle-button')?.getAttribute('aria-checked') === 'true',
    },
    {
      key: 'theater',
      source: '.ytp-size-button',
      // Its tooltip says "Default view" while theatre mode is on, so the name
      // is kept.
      label: (b, before) => (/default view/i.test(b.dataset.titleNoTooltip || '') ? before || 'Theatre mode' : b.dataset.titleNoTooltip || 'Theatre mode'),
      checked: () => !!document.querySelector('ytd-watch-flexy[theater]'),
    },
    { key: 'miniplayer', source: '.ytp-miniplayer-button', label: (b) => b.dataset.titleNoTooltip || 'Miniplayer' },
    { key: 'remote', source: '.ytp-remote-button', label: (b) => b.dataset.titleNoTooltip || b.getAttribute('aria-label') || 'Play on TV' },
  ];

  function makePlayerItem(spec) {
    const item = document.createElement('div');
    item.className = 'ytp-menuitem jt-ytp-item';
    item.dataset.jtItem = spec.key;
    item.tabIndex = 0;
    item.setAttribute('role', spec.checked ? 'menuitemcheckbox' : 'menuitem');
    const icon = document.createElement('div');
    icon.className = 'ytp-menuitem-icon';
    const label = document.createElement('div');
    label.className = 'ytp-menuitem-label';
    const content = document.createElement('div');
    content.className = 'ytp-menuitem-content';
    if (spec.checked) {
      const toggle = document.createElement('div');
      toggle.className = 'ytp-menuitem-toggle-checkbox';
      content.append(toggle);
    }
    item.append(icon, label, content);
    const activate = (e) => {
      e.preventDefault();
      e.stopPropagation();
      const player = item.closest('.html5-video-player');
      const source = player?.querySelector(`.ytp-chrome-controls :is(${spec.source})`);
      if (!source) return;
      if (!spec.checked) player.querySelector('.ytp-settings-button')?.click(); // Closes ⚙ first.
      source.click();
      if (spec.checked) setTimeout(() => refreshPlayerItem(item, spec, player, source), 50);
    };
    item.addEventListener('click', activate);
    item.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') activate(e);
    });
    return item;
  }

  function refreshPlayerItem(item, spec, player, source) {
    item.hidden = hiddenByYouTube(source);
    const label = item.querySelector('.ytp-menuitem-label');
    label.textContent = spec.label(source, label.textContent);
    const iconBox = item.querySelector('.ytp-menuitem-icon');
    if (!iconBox.firstChild) {
      const icon = spec.icon?.() ?? cloneIcon(source);
      if (icon) iconBox.append(icon);
    }
    if (spec.checked) item.setAttribute('aria-checked', String(spec.checked(player)));
  }

  function syncPlayerMenu() {
    const player = document.querySelector('ytd-watch-flexy #movie_player');
    if (!player) return;
    const menu = mainSettingsMenu(player);
    if (!menu) return;
    if (!on()) {
      for (const el of menu.querySelectorAll(':scope > .jt-ytp-item')) el.remove();
      return;
    }
    for (const spec of PLAYER_ITEMS) {
      const source = player.querySelector(`.ytp-chrome-controls :is(${spec.source})`);
      let item = menu.querySelector(`:scope > [data-jt-item="${spec.key}"]`);
      if (!source) {
        item?.remove();
        continue;
      }
      if (!item) item = makePlayerItem(spec);
      refreshPlayerItem(item, spec, player, source);
      menu.append(item); // Ours stay at the bottom, in order.
    }
  }

  /** Makes room if the ⚙ menu is open and too short for our rows. */
  function fitSettingsMenu() {
    const player = document.querySelector('ytd-watch-flexy #movie_player');
    const menu = player && mainSettingsMenu(player);
    const popup = menu?.closest('.ytp-settings-menu');
    const panel = menu?.closest('.ytp-panel');
    if (!popup || popup.style.display === 'none' || !panel.style.height) return;
    const want = Math.min(menu.offsetHeight, player.clientHeight - 80);
    if (parseFloat(panel.style.height) < want) {
      panel.style.height = `${want}px`;
      popup.style.height = `${want}px`;
    }
  }

  // ---- Up next panel: resize the player when its space changes ----

  let panelMode = null;
  let upNextHidden = false; // Another extension hides Up next (hiddenElsewhere).

  /** Live chat (or chat replay) is showing and not hidden with "Hide chat". */
  function chatOpen(flexy) {
    const chat = flexy?.querySelector('#chat');
    return !!chat && flexy.hasAttribute('should-stamp-chat') && !chat.hidden && !chat.hasAttribute('collapsed');
  }

  /**
   * Another extension (Unhook, for one) hides the suggested videos. The panel
   * would open empty, so its tab is hidden instead.
   */
  function hiddenElsewhere(flexy) {
    if (settings.hideSuggested || !flexy || flexy.classList.contains('show-skeleton')) return false;
    const items = flexy.querySelector('#related ytd-watch-next-secondary-results-renderer #items');
    return !!items?.firstElementChild && typeof items.checkVisibility === 'function' && !items.checkVisibility();
  }

  function syncPanelMode() {
    const flexy = document.querySelector('ytd-watch-flexy:not([hidden])');
    // With live chat open, YouTube's layout stays: video on the left, chat on
    // the right with Up next under it (data-jt-chat-open). With chat hidden,
    // the panel is back.
    const chat = on() && chatOpen(flexy);
    const mode = on() && !chat && !!flexy?.matches(PANEL_MODE);
    // Suggested videos hidden (focus.css): unless there's a playlist or open
    // chat, the side column is hidden.
    const empty = settings.enabled && !!settings.hideSuggested && !flexy?.hasAttribute('playlist') && !chatOpen(flexy);
    upNextHidden = mode && !flexy.hasAttribute('playlist') && hiddenElsewhere(flexy);
    if (upNextHidden) {
      upNextWant = false;
      clearTimeout(upNextTimer);
      upNextPanel()?.removeAttribute('data-jt-upnext-open');
    }
    for (const f of document.querySelectorAll('ytd-watch-flexy')) {
      const mine = f === flexy;
      kit.setFlag(f, 'data-jt-panel', mode && mine);
      kit.setFlag(f, 'data-jt-upnext-hidden', upNextHidden && mine);
      kit.setFlag(f, 'data-jt-chat-open', chat && mine);
      kit.setFlag(f, 'data-jt-panel-empty', empty && mine);
    }
    if (mode === panelMode) return;
    const first = panelMode === null;
    panelMode = mode;
    if (!first || mode) requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
    if (!mode) upNextPanel()?.removeAttribute('data-jt-upnext-open');
  }

  // ---- Up next panel: opening and closing ----
  // Opens a moment after the pointer reaches the right edge (the last 48px) or
  // the scrollbar. Closes a moment after it moves onto the page. After you
  // click a video in it, it closes and stays shut until the pointer leaves it.
  //
  // When hidden, the panel stays in place but invisible (watch.css). Off
  // screen, YouTube didn't always fill it or load more.

  const OPEN_DELAY = 120;
  const UPNEXT_ZONE = 48; // How far from the right edge pointing opens it.
  const CLOSE_DELAY = 60; // A short wait, so slipping off the edge doesn't close it.
  let upNextTimer = 0;
  let upNextWant = false;
  let upNextSuppressed = false;
  let upNextZone = 24; // The hover strip's width now (syncUpNextZone).
  // The icon rail on the left (see below).
  let peekTimer = 0;
  let peekOutTimer = 0;
  let peekWant = false;
  // The full sidebar just closed: the rail waits until the pointer has left ☰
  // and the left edge, so closing with ☰ doesn't bring it straight back.
  let peekBlocked = false;
  let expandingUntil = 0; // ☰ is widening the rail into the sidebar until then.

  function upNextPanel() {
    return document.querySelector('ytd-watch-flexy:not([hidden]) #secondary');
  }

  function setUpNext(want) {
    if (upNextHidden) want = false;
    if (want === upNextWant) return;
    upNextWant = want;
    clearTimeout(upNextTimer);
    upNextTimer = setTimeout(() => {
      const panel = upNextPanel();
      if (panel && panel.hasAttribute('data-jt-upnext-open') !== want) panel.toggleAttribute('data-jt-upnext-open', want);
    }, want ? OPEN_DELAY : CLOSE_DELAY);
  }

  /** Over the browser's scrollbar. */
  function overScrollbar(e) {
    const width = html.clientWidth;
    return width < window.innerWidth && e.clientX >= width - 1;
  }

  /** In the hover strip at the right edge, going by where the pointer is.
   * Firefox's overlay scrollbar sits over the strip and takes its events, so
   * the target can't be trusted there. */
  function atRightEdge(e) {
    return e.clientX >= window.innerWidth - upNextZone;
  }

  function onPointerOver(e) {
    if (!on() || e.pointerType === 'touch') return;
    const target = e.target instanceof Element ? e.target : null;
    if (target) syncPeekHover(target);
    if (!panelMode) return;
    const panel = !!target?.closest('ytd-watch-flexy #secondary') || overScrollbar(e) || atRightEdge(e);
    if (!panel) upNextSuppressed = false;
    setUpNext(panel && !upNextSuppressed);
  }

  // Moving onto the scrollbar: some browsers only send this event as the
  // pointer leaves the page.
  function onPointerOut(e) {
    if (!on() || !panelMode || e.relatedTarget || e.pointerType === 'touch') return;
    if (e.clientX >= html.clientWidth - 4 && !upNextSuppressed) setUpNext(true);
  }

  function onPointerMove(e) {
    if (on() && panelMode && !upNextSuppressed && (overScrollbar(e) || atRightEdge(e))) setUpNext(true);
  }

  function onUpNextClick(e) {
    if (e.target instanceof Element && e.target.closest('#guide-button')) {
      html.removeAttribute('data-jt-watch-load');
      // ☰ with the rail showing: the rail widens into the sidebar (watch.css),
      // then YouTube's sidebar takes over.
      if (html.hasAttribute('data-jt-peek')) {
        clearTimeout(peekTimer);
        expandingUntil = performance.now() + kit.motionTiming().duration + 40;
        peekWant = true;
        setPeek(false);
      } else {
        setPeek(false, true);
      }
    }
    const link = e.target instanceof Element ? e.target.closest('ytd-watch-flexy #secondary a[href]') : null;
    if (!link || !panelMode) return;
    upNextSuppressed = true;
    upNextWant = false;
    clearTimeout(upNextTimer);
    upNextPanel()?.removeAttribute('data-jt-upnext-open');
  }

  // Scrolling the panel: YouTube loads more videos when the page scrolls, so
  // the panel's scrolling is passed on as a page scroll. Only near the end of
  // the list and at most every 150ms, since doing it on every step made the
  // panel stutter.
  let scrollRelayAt = 0;
  let scrollRelayTimer = 0;

  function relayScroll() {
    scrollRelayAt = performance.now();
    window.dispatchEvent(new Event('scroll'));
  }

  // While the panel scrolls, its cards can't be pointed at (data-jt-scrolling),
  // so hover effects and previews don't keep starting.
  let scrollingTimer = 0;

  function onScrollCapture(e) {
    const el = e.target;
    if (!panelMode || !(el instanceof Element) || !el.matches('ytd-watch-flexy #secondary-inner')) return;
    if (!el.hasAttribute('data-jt-scrolling')) el.setAttribute('data-jt-scrolling', '');
    clearTimeout(scrollingTimer);
    scrollingTimer = setTimeout(() => el.removeAttribute('data-jt-scrolling'), 150);
    if (el.scrollTop + el.clientHeight < el.scrollHeight - 2 * el.clientHeight) return;
    const wait = 150 - (performance.now() - scrollRelayAt);
    clearTimeout(scrollRelayTimer);
    if (wait <= 0) relayScroll();
    else scrollRelayTimer = setTimeout(relayScroll, wait);
  }

  /** Where the video's column starts and ends. */
  function primaryEdges(flexy) {
    const primary = flexy.querySelector('#primary');
    if (!primary) return null;
    const { x, w } = kit.pageBox(primary);
    return { left: x, right: x + w };
  }

  /** How wide the hover area is: from the video's column to the right edge. */
  function syncUpNextZone() {
    const flexy = document.querySelector('ytd-watch-flexy:not([hidden])');
    if (!flexy) return;
    const edges = !flexy.hasAttribute('theater') ? primaryEdges(flexy) : null;
    // The last 48px of the window (less if the video is closer, never under
    // 24px).
    const gap = panelMode && edges ? html.clientWidth - edges.right - 12 : 24;
    const right = Math.max(24, Math.min(UPNEXT_ZONE, gap));
    upNextZone = right;
    const value = `${Math.round(right)}px`;
    if (html.style.getPropertyValue('--jt-upnext-zone') !== value) html.style.setProperty('--jt-upnext-zone', value);
  }

  // ---- The icon rail: shows when you point at the left edge ----
  // On the watch page the sidebar is hidden. Pointing within 48px of the left
  // edge (an invisible strip, .jt-guide-zone) or at ☰ shows the icon rail
  // (data-jt-peek, styled in layout.css). Moving off, it slides back out.
  // Clicking ☰ widens it into the full sidebar.

  let guideZone = null;

  function guideDrawer() {
    return document.querySelector('tp-yt-app-drawer#guide');
  }

  function syncGuideZone() {
    const want = on() && location.pathname === '/watch';
    if (want && !guideZone) {
      guideZone = document.createElement('div');
      guideZone.className = 'jt-guide-zone';
      guideZone.setAttribute('aria-hidden', 'true');
    }
    if (want && !guideZone.isConnected && document.body) document.body.append(guideZone);
    if (!want) {
      guideZone?.remove();
      setPeek(false, true);
    }
  }

  function clearPeekAttrs() {
    clearTimeout(peekOutTimer);
    for (const name of ['data-jt-peek', 'data-jt-peek-closing', 'data-jt-peek-out']) html.removeAttribute(name);
  }

  function setPeek(want, now = false) {
    const opened = !!guideDrawer()?.hasAttribute('opened');
    if (want && (opened || document.fullscreenElement)) want = false;
    if (want === peekWant && !now) return;
    peekWant = want;
    clearTimeout(peekTimer);
    const apply = () => {
      const showing = html.hasAttribute('data-jt-peek');
      if (want) {
        if (showing) return;
        clearPeekAttrs();
        html.setAttribute('data-jt-peek', '');
        return;
      }
      if (!showing) return;
      if (guideDrawer()?.hasAttribute('opened')) {
        // Widened into the full sidebar by ☰: YouTube takes over from here.
        clearPeekAttrs();
        return;
      }
      // Slides out, then keeps out of the way while YouTube closes the sidebar
      // (its box covers the window, ☰ too).
      clearPeekAttrs();
      html.setAttribute('data-jt-peek-closing', '');
      const ms = kit.motionTiming().duration;
      peekOutTimer = setTimeout(() => {
        html.removeAttribute('data-jt-peek-closing');
        html.setAttribute('data-jt-peek-out', '');
        peekOutTimer = setTimeout(() => html.removeAttribute('data-jt-peek-out'), 450);
      }, ms);
    };
    // ☰ just widened it: hands over once that's done.
    const wait = want ? OPEN_DELAY : Math.max(CLOSE_DELAY, expandingUntil - performance.now());
    if (now) apply();
    else peekTimer = setTimeout(apply, wait);
  }

  function syncPeekHover(target) {
    if (!guideZone || location.pathname !== '/watch') return;
    // The rail, or the closed sidebar's thin edge over the strip.
    const drawer = target.closest('tp-yt-app-drawer#guide');
    const inRail = !!drawer && !drawer.hasAttribute('opened') && !!target.closest('#contentContainer');
    const onMenuButton = !!target.closest('ytd-masthead #guide-button');
    const over = target === guideZone || inRail || onMenuButton;
    if (peekBlocked && over) return;
    peekBlocked = false;
    setPeek(over);
  }

  /** Blocks the rail when the full sidebar closes (see peekBlocked). */
  function watchDrawer(drawer) {
    let open = drawer.hasAttribute('opened');
    new MutationObserver(() => {
      const now = drawer.hasAttribute('opened');
      if (open && !now && on() && location.pathname === '/watch') {
        peekBlocked = true;
        setPeek(false);
      }
      open = now;
    }).observe(drawer, { attributes: true, attributeFilter: ['opened'] });
  }

  // ---- A watch page loaded from scratch (watch.css, data-jt-watch-load) ----
  // YouTube can draw the video beside an empty column and then move it to the
  // middle. The page stays hidden (data-jt-watch-hold) until the video is in
  // place (3 seconds at most), then fades in.

  if (location.pathname === '/watch') {
    html.setAttribute('data-jt-watch-load', '');
    html.setAttribute('data-jt-watch-hold', '');
  }
  let watchLoadTimer = 0;
  function endWatchLoad(delay) {
    if (!html.hasAttribute('data-jt-watch-load')) return;
    clearTimeout(watchLoadTimer);
    watchLoadTimer = setTimeout(() => html.removeAttribute('data-jt-watch-load'), delay);
  }
  endWatchLoad(15000); // Never longer than this.

  const holdStart = performance.now();
  function checkHold() {
    if (!html.hasAttribute('data-jt-watch-hold')) return;
    if (performance.now() - holdStart > 3000 || !on() || location.pathname !== '/watch' || laidOut()) {
      html.removeAttribute('data-jt-watch-hold');
      return;
    }
    requestAnimationFrame(checkHold);
  }
  requestAnimationFrame(checkHold);

  /** The watch page is ready and the video is in place. */
  function laidOut() {
    const flexy = document.querySelector('ytd-watch-flexy:not([hidden])');
    const columns = flexy?.querySelector('#columns');
    const player = flexy?.querySelector('#movie_player');
    if (!columns || !player || getComputedStyle(columns).display !== 'flex') return false;
    if (!flexy.hasAttribute('is-two-columns_') || !flexy.matches(PANEL_MODE) || flexy.hasAttribute('theater')) return true;
    const rect = player.getBoundingClientRect();
    if (rect.width < 100) return false;
    const width = html.clientWidth;
    return Math.abs(rect.left - (width - rect.right)) < 48; // Centred.
  }

  // ---- Opening replies grows them open smoothly ----
  // (Comments fading in as you scroll is done in base.css.)
  const { reducedMotion } = kit;

  function revealOn() {
    return settings.enabled && settings.fadeIn;
  }

  /** Animates a box from `from` to its current height. */
  function growFrom(box, from) {
    const to = box.offsetHeight;
    if (reducedMotion.matches || Math.abs(to - from) < 4) return;
    box.getAnimations().forEach((a) => a.id === 'jt-grow' && a.cancel());
    box.style.overflow = 'clip';
    const anim = box.animate([{ height: `${from}px` }, { height: `${to}px` }], { duration: 300, easing: 'cubic-bezier(0.2, 0, 0, 1)' });
    anim.id = 'jt-grow';
    anim.finished.then(() => box.style.removeProperty('overflow'), () => {});
  }

  const REPLY_LIST = 'ytd-comment-replies-renderer :is(#expanded-threads, #expander-contents > #contents)';

  function watchComments(records) {
    if (!revealOn()) return;
    const grown = new Map(); // reply list → height added
    for (const r of records) {
      // Quick checks first, since this sees every change on the page.
      if (r.type === 'attributes') {
        // Replies shown again: grow open from nothing.
        if (r.attributeName === 'hidden' && r.target.id === 'expanded-threads' && !r.target.hidden && r.target.closest('ytd-comment-replies-renderer')) grown.set(r.target, Infinity);
        continue;
      }
      if (r.addedNodes.length && (r.target.id === 'expanded-threads' || r.target.id === 'contents') && r.target.matches(REPLY_LIST)) {
        let added = grown.get(r.target) ?? 0;
        for (const n of r.addedNodes) if (n instanceof HTMLElement) added += n.offsetHeight;
        grown.set(r.target, added);
        continue;
      }
    }
    for (const [list, added] of grown) {
      if (!list.offsetHeight) continue;
      growFrom(list, added === Infinity ? 0 : Math.max(0, list.offsetHeight - added));
    }
  }

  // ---- SponsorBlock: "#ad" after the watch page's title too ----
  // When you open a video marked "#ad" on its card, the label is saved for that
  // video (for this browser session), so its watch page shows "#ad" after the
  // title too (data-jt-sb-label).

  const SB_KEY = 'justtube:sb-labels';
  const SB_TAGS = { sponsor: 'ad', exclusive_access: 'ad', selfpromo: 'promo' };

  function sbLabels() {
    try {
      return JSON.parse(sessionStorage.getItem(SB_KEY) || '{}');
    } catch {
      return {};
    }
  }

  function rememberSbLabel(e) {
    if (!settings.enabled || !settings.sponsorTag) return;
    const link = e.target instanceof Element ? e.target.closest('a[href]') : null;
    const id = link && kit.videoIdOf(link.href);
    if (!id) return;
    const card = link.closest(kit.VIDEO_CARDS);
    const style = card?.querySelector('.sponsorThumbnailLabelVisible')?.getAttribute('style') ?? '';
    const category = style.match(/category-(?:preview-)?(sponsor|exclusive_access|selfpromo)\b/)?.[1];
    if (!category) return;
    const labels = sbLabels();
    labels[id] = SB_TAGS[category];
    const ids = Object.keys(labels);
    if (ids.length > 200) delete labels[ids[0]];
    try {
      sessionStorage.setItem(SB_KEY, JSON.stringify(labels));
    } catch {
      /* Storage isn't available: the card's label still shows. */
    }
    syncSbLabel();
  }

  const watchedPills = new WeakSet();

  function syncSbLabel() {
    const on = settings.enabled && settings.sponsorTag;
    // SponsorBlock's label by the title ("Sponsor ✕"): it's hidden and becomes
    // the tag. Its category is in its colour.
    const pill = document.querySelector('#categoryPillParent .sponsorBlockCategoryPill');
    const pillCategory = pill && pill.style.display !== 'none' ? (pill.getAttribute('style') ?? '').match(/category-(?:preview-)?(sponsor|exclusive_access|selfpromo)\b/)?.[1] : null;
    const pillParent = pill?.closest('#categoryPillParent');
    if (pillParent) {
      pillParent.toggleAttribute('data-jt-sb-hidden', on && !!pillCategory);
      // SponsorBlock shows it and sets its category by only changing its style.
      if (!watchedPills.has(pillParent)) {
        watchedPills.add(pillParent);
        new MutationObserver(syncSbLabel).observe(pillParent, { subtree: true, childList: true, attributes: true, attributeFilter: ['style'] });
      }
    }

    const meta = document.querySelector('ytd-watch-flexy:not([hidden]) ytd-watch-metadata');
    const id = kit.watchVideoId();
    const tag = on && id ? sbLabels()[id] ?? SB_TAGS[pillCategory] ?? null : null;
    // The title's text (not SponsorBlock's label in the same heading).
    const title = meta?.querySelector('#title h1 yt-formatted-string:not(#categoryPillParent *)');
    for (const el of document.querySelectorAll('[data-jt-sb-title]')) if (el !== title || !tag) el.removeAttribute('data-jt-sb-title');
    if (title && tag && title.getAttribute('data-jt-sb-title') !== tag) title.setAttribute('data-jt-sb-title', tag);
  }

  // ---- Starting a video: its thumbnail instead of a black screen ----
  // (Quiet player.) Until the first frame, the player shows the video's
  // thumbnail (watch.css, data-jt-starting). The sharpest one (maxresdefault)
  // isn't there for every video, so it's checked first, then hqdefault.

  let posterId = null;
  const posterCache = new Map(); // videoId → url

  function posterOn() {
    return settings.enabled && settings.quietPlayer;
  }

  function posterFor(id) {
    if (posterCache.has(id)) return Promise.resolve(posterCache.get(id));
    return new Promise((resolve) => {
      const img = new Image();
      const fallback = `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
      img.onload = () => resolve(img.naturalWidth > 120 ? img.src : fallback); // A missing one is a 120px grey picture.
      img.onerror = () => resolve(fallback);
      img.src = `https://i.ytimg.com/vi/${id}/maxresdefault.jpg`;
    }).then((url) => {
      posterCache.set(id, url);
      if (posterCache.size > 50) posterCache.delete(posterCache.keys().next().value);
      return url;
    });
  }

  /** poster.js sets it in the page (see there for why). */
  function setPoster(url) {
    document.dispatchEvent(new CustomEvent('justtube:poster', { detail: url }));
  }

  function videoStarted(video) {
    return video.readyState >= 2 && video.currentTime > 0;
  }

  // ---- Buffering light across chapters (player.css) ----
  // With chapters, the progress bar is split into pieces and each had its own
  // light. Each piece is given its place on the bar (--jt-seg-x) and the bar's
  // width (--jt-bar-w), so they show one light across the whole bar.
  let sweepPlayer = null;
  const sweepObserver = new MutationObserver(() => {
    if (sweepPlayer?.classList.contains('buffering-mode')) measureSweep(sweepPlayer);
  });

  function measureSweep(player) {
    const bar = player.querySelector('.ytp-chapters-container') ?? player.querySelector('.ytp-progress-bar');
    if (!bar) return;
    const width = bar.offsetWidth;
    for (const list of player.querySelectorAll('.ytp-progress-list')) {
      let x = 0;
      for (let el = list; el && el !== bar; el = el.offsetParent) x += el.offsetLeft;
      list.style.setProperty('--jt-seg-x', `${x}px`);
      list.style.setProperty('--jt-bar-w', `${width}px`);
    }
  }

  function syncBufferSweep() {
    const player = document.getElementById('movie_player');
    if (player === sweepPlayer) return;
    sweepObserver.disconnect();
    sweepPlayer = player;
    if (player) sweepObserver.observe(player, { attributes: true, attributeFilter: ['class'] });
  }

  function syncPoster() {
    syncBufferSweep();
    const player = document.querySelector('ytd-watch-flexy #movie_player');
    const video = player?.querySelector('video');
    const id = kit.watchVideoId();
    if (!player || !video || !posterOn() || !id) {
      player?.removeAttribute('data-jt-starting');
      return;
    }
    if (!video.jtPosterWatched) {
      video.jtPosterWatched = true;
      const done = () => {
        if (videoStarted(video)) video.closest('.html5-video-player')?.removeAttribute('data-jt-starting');
      };
      for (const type of ['playing', 'timeupdate', 'loadeddata']) video.addEventListener(type, done);
    }
    if (id === posterId) return;
    posterId = id;
    player.setAttribute('data-jt-starting', '');
    setPoster(`https://i.ytimg.com/vi/${id}/hqdefault.jpg`);
    posterFor(id).then((url) => {
      if (posterId === id) setPoster(url);
    });
    // The video is already playing, so there's nothing to cover.
    if (videoStarted(video) && video.src && !video.paused) player.removeAttribute('data-jt-starting');
  }

  // ---- Events ----

  let timer = 0;
  function schedule() {
    if (timer) return;
    timer = setTimeout(() => {
      timer = 0;
      syncSbLabel();
      syncPoster();
      syncGuideZone();
      if (location.pathname !== '/watch' && !document.querySelector(`${ACTIONS} [data-jt-tucked]`)) {
        return;
      }
      syncActions();
      syncPanelMode();
      syncUpNextZone();
    }, 150);
  }

  function onClickCapture(e) {
    if (!on()) return;
    const target = e.target instanceof Element ? e.target : null;
    if (!target) return;
    if (!target.closest('ytd-popup-container')) actionsClickAt = 0; // Another menu, not the ⋮ under the video.
    if (target.closest(`${ACTIONS} > :is(#button-shape, yt-icon-button#button)`)) {
      actionsClickAt = performance.now();
      for (const delay of [0, 60, 200, 500]) setTimeout(syncActionsMenu, delay);
    } else if (target.closest('ytd-watch-flexy .ytp-settings-button')) {
      // Before YouTube opens the menu.
      syncPlayerMenu();
      requestAnimationFrame(fitSettingsMenu);
    }
  }

  function attach() {
    if (attached) return;
    attached = true;
    window.addEventListener('click', onClickCapture, true);
    window.addEventListener('click', onUpNextClick, true);
    window.addEventListener('click', rememberSbLabel, true);
    window.addEventListener('auxclick', rememberSbLabel, true);
    document.addEventListener('pointerover', onPointerOver, true);
    document.addEventListener('pointerout', onPointerOut, true);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('scroll', onScrollCapture, { capture: true, passive: true });
    window.addEventListener('resize', () => requestAnimationFrame(syncUpNextZone));
    document.addEventListener('yt-navigate-start', () => {
      // On other pages, the sidebar isn't held back.
      if (location.pathname !== '/watch') html.removeAttribute('data-jt-watch-load');
      posterId = null; // The next video gets its own thumbnail.
    });
    document.addEventListener('yt-navigate-finish', () => {
      syncPoster();
      endWatchLoad(location.pathname === '/watch' ? 1000 : 0);
      schedule();
      setTimeout(syncPlayerMenu, 500);
    });
    // One observer for the page: replies opening, the main update, and panel
    // mode (which follows full screen, the layout and side panels right away).
    kit.whenElement('ytd-app').then((app) => {
      new MutationObserver((records) => {
        watchComments(records);
        if (records.some((r) => r.type === 'attributes')) syncPanelMode();
        schedule();
      }).observe(app, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['visibility', 'theater', 'fullscreen', 'is-two-columns_', 'should-stamp-chat', 'hidden', 'playlist', 'collapsed'],
      });
      schedule();
    });
    kit.whenElement('tp-yt-app-drawer#guide').then(watchDrawer);
    kit.whenElement('ytd-popup-container').then((popups) => {
      new MutationObserver(syncActionsMenu).observe(popups, { childList: true, subtree: true });
    });
  }

  function update(next) {
    settings = next;
    if (on() || revealOn() || posterOn() || (next.enabled && (next.sponsorTag || next.hideSuggested))) attach();
    syncPoster();
    syncActions();
    syncPlayerMenu();
    syncPanelMode();
    syncUpNextZone();
    syncGuideZone();
  }

  kit.onSettings(update);
})();
