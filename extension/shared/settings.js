/*
 * JustTube's settings, used by the content scripts, popup and options page.
 * Exposes one global: JustTube.
 */
(() => {
  'use strict';

  const api = globalThis.browser ?? globalThis.chrome;
  const STORAGE_KEY = 'settings';

  /** Every setting, its values and default. */
  const SCHEMA = {
    enabled: { type: 'bool', default: true },
    // Thumbnails at 70% brightness until you point at the video.
    dimThumbnails: { type: 'bool', default: false },
    // Cards and shelves fade in when they load.
    fadeIn: { type: 'bool', default: true },
    searchGrid: { type: 'bool', default: true },
    // Channel pages open on Videos instead of Home.
    channelVideos: { type: 'bool', default: true },
    // Home is only the logo and a search box.
    searchHome: { type: 'bool', default: false },
    iconOnlyMiniGuide: { type: 'bool', default: true },
    // Videos per row on Home and Subscriptions ('auto' = YouTube decides).
    columns: { type: 'enum', values: ['auto', '3', '4', '5'], default: '4' },
    // Player
    // Quality every video starts at: YouTube's choice ('auto'), the highest
    // ('best'), or a height. Videos that don't go that high play at their best.
    quality: { type: 'enum', values: ['auto', 'best', '2160', '1440', '1080', '720', '480', '360'], default: 'auto' },
    flatPlayer: { type: 'bool', default: true },
    // YouTube's preview when you point at a video.
    hoverPreview: { type: 'bool', default: true },
    // Video ads are muted (you can unmute) and dimmed. The name is from when it
    // also skipped them.
    adSkip: { type: 'bool', default: true },
    // Music while an ad is muted.
    adMusic: { type: 'bool', default: true },
    quietPlayer: { type: 'bool', default: true },
    showDislikes: { type: 'bool', default: true },
    // Minimal Video Player: Up next slides out from the right edge, Share,
    // Download… in the ⋮ menu, Autoplay, Theatre mode… in the ⚙ menu, and no
    // chips or labels over the video.
    simpleWatch: { type: 'bool', default: true },
    // Profile menu
    moveCreate: { type: 'bool', default: true },
    // Subscribe/Unsubscribe in a video's ⋮ menu, with undo (Ctrl/⌘+Z).
    menuSubscribe: { type: 'bool', default: true },
    // Profile menu: Create, Account and Preferences open in place.
    groupMenu: { type: 'bool', default: true },
    // The JustTube settings button in the top bar, beside the bell.
    headerButton: { type: 'bool', default: true },
    // Clean up
    // Shorts: opened in the normal player ('player'), hidden ('hide'), or left
    // as they are ('youtube').
    shorts: { type: 'enum', values: ['player', 'hide', 'youtube'], default: 'player' },
    quietSidebar: { type: 'bool', default: true },
    hideFeedChips: { type: 'bool', default: true },
    hideVoiceSearch: { type: 'bool', default: true },
    // Where History, Playlists, Watch later… go: in the sidebar under Channels,
    // in the profile menu, or where YouTube puts them.
    youLinks: { type: 'enum', values: ['sidebar', 'menu', 'youtube'], default: 'sidebar' },
    hidePlayables: { type: 'bool', default: true },
    hideMixes: { type: 'bool', default: true },
    hideAi: { type: 'bool', default: true },
    hideAds: { type: 'bool', default: true },
    hideMemberships: { type: 'bool', default: true },
    hideChannelCard: { type: 'bool', default: true },
    // Search: "Watch again", "People also search for" and posts shelves.
    hideSearchShelves: { type: 'bool', default: true },
    // Home: news, trending, posts and other topic shelves.
    hideHomeShelves: { type: 'bool', default: true },
    // SponsorBlock's shield on thumbnails becomes "#ad" after the title.
    sponsorTag: { type: 'bool', default: true },
    hideSurveys: { type: 'bool', default: true },
    subsLatestOnly: { type: 'bool', default: true },
    subscriptionsButton: { type: 'bool', default: true },
    // Hide parts of YouTube (the map in the popup, focus.css).
    // Suggested videos everywhere: Up next, the end of video wall, the full
    // screen grid. Home becomes a search page.
    hideSuggested: { type: 'bool', default: false },
    hideEndFeed: { type: 'bool', default: false }, // The wall of videos at the end.
    hideEndCards: { type: 'bool', default: false }, // The creator's boxes at the end, and info cards.
    hideComments: { type: 'bool', default: false },
    hideCommentAvatars: { type: 'bool', default: false }, // Profile photos in comments.
    hideMerch: { type: 'bool', default: false }, // Merch, tickets and product shelves.
    // Everything under the video (title, channel, buttons, description)…
    hideVideoInfo: { type: 'bool', default: false },
    // …or parts of it.
    hideVideoButtons: { type: 'bool', default: false },
    hideVideoChannel: { type: 'bool', default: false },
    hideVideoDescription: { type: 'bool', default: false },
    // The top bar hides and comes back when you point at the top edge.
    hideHeader: { type: 'bool', default: false },
    // Hide Home videos with fewer views than this.
    minViews: { type: 'enum', values: ['off', '1000', '10000', '100000'], default: '1000' },
  };

  const DEFAULTS = Object.freeze(
    Object.fromEntries(Object.entries(SCHEMA).map(([k, s]) => [k, s.default])),
  );

  /**
   * Settings that aren't on the settings pages anymore. They always use their
   * default, so an old saved choice can't leave one stuck.
   */
  const FIXED = new Set([
    'fadeIn', 'iconOnlyMiniGuide', 'flatPlayer', 'quietPlayer', 'showDislikes',
    'subscriptionsButton', 'subsLatestOnly', 'youLinks', 'moveCreate', 'groupMenu',
    'menuSubscribe', 'headerButton',
    'hideAds', 'hideChannelCard', 'hideSearchShelves', 'hideHomeShelves', 'sponsorTag',
    'quietSidebar', 'hideMixes', 'hidePlayables', 'hideAi', 'hideFeedChips', 'hideVoiceSearch',
    'hideSurveys',
  ]);

  /** Turns whatever is in storage into a full, valid settings object. */
  function normalize(raw) {
    const out = { ...DEFAULTS };
    if (!raw || typeof raw !== 'object') return out;
    for (const [key, spec] of Object.entries(SCHEMA)) {
      if (FIXED.has(key)) continue;
      const v = raw[key];
      if (spec.type === 'bool' && typeof v === 'boolean') out[key] = v;
      else if (spec.type === 'enum' && spec.values.includes(v)) out[key] = v;
    }
    return out;
  }

  async function load() {
    try {
      const data = await api.storage.sync.get(STORAGE_KEY);
      return normalize(data[STORAGE_KEY]);
    } catch (err) {
      console.warn('[JustTube] could not read settings, using defaults', err);
      return { ...DEFAULTS };
    }
  }

  // Saves run one after another, so quick clicks don't undo each other.
  let writes = Promise.resolve();

  function write(makeNext) {
    const run = writes.then(async () => {
      const next = normalize(await makeNext());
      await api.storage.sync.set({ [STORAGE_KEY]: next });
      return next;
    });
    writes = run.catch(() => {});
    return run;
  }

  /** Saves some settings and returns the new settings. */
  function save(patch) {
    return write(async () => ({ ...(await load()), ...patch }));
  }

  /**
   * Replaces every setting (import). Missing or wrong values get their default.
   */
  function replaceAll(raw) {
    return write(() => raw);
  }

  /** Puts everything back to default, except the main switch. */
  function reset() {
    return write(async () => ({ ...DEFAULTS, enabled: (await load()).enabled }));
  }

  /** Calls `cb(settings)` when settings change. Returns a function to stop. */
  function onChange(cb) {
    const listener = (changes, area) => {
      if (area === 'sync' && changes[STORAGE_KEY]) cb(normalize(changes[STORAGE_KEY].newValue));
    };
    api.storage.onChanged.addListener(listener);
    return () => api.storage.onChanged.removeListener(listener);
  }

  globalThis.JustTube = Object.freeze({
    api,
    SCHEMA,
    DEFAULTS,
    normalize,
    load,
    save,
    replaceAll,
    reset,
    onChange,
  });
})();
