/*
 * Connects the controls in the popup and options page to JustTube's settings.
 *
 * - class="switch" data-setting="key": a checkbox.
 * - class="segmented" data-setting="key": a row of buttons with data-value.
 * - class="select" data-setting="key": a dropdown.
 *
 * Each control saves to storage.sync, and every control updates when a setting
 * changes, so the popup, options page and other devices stay the same.
 * data-implied-by="key": the switch is on and locked while that setting is on
 * (data-implied-title says why).
 * data-reflect="key": gets data-value="<value>", for previews that follow a
 * setting.
 */
(() => {
  'use strict';

  const { load, save, onChange } = globalThis.JustTube;

  function render(root, settings) {
    root.dataset.enabled = String(settings.enabled);

    for (const input of root.querySelectorAll('input[type="checkbox"][data-setting]')) {
      // Switched on and locked while the other setting is on.
      const by = input.dataset.impliedBy;
      const implied = !!by && Boolean(settings[by]);
      input.checked = implied || Boolean(settings[input.dataset.setting]);
      if (!by) continue;
      input.disabled = implied;
      if (implied) input.title = input.dataset.impliedTitle || '';
      else input.removeAttribute('title');
    }

    for (const group of root.querySelectorAll('.segmented[data-setting]')) {
      const value = settings[group.dataset.setting];
      for (const btn of group.querySelectorAll('button[data-value]')) {
        btn.setAttribute('aria-pressed', String(btn.dataset.value === value));
      }
    }

    for (const select of root.querySelectorAll('select[data-setting]')) {
      select.value = String(settings[select.dataset.setting]);
    }

    for (const el of root.querySelectorAll('[data-reflect]')) {
      el.dataset.value = String(settings[el.dataset.reflect]);
    }
  }

  function wire(root) {
    for (const input of root.querySelectorAll('input[type="checkbox"][data-setting]')) {
      input.addEventListener('change', () => save({ [input.dataset.setting]: input.checked }));
    }
    for (const group of root.querySelectorAll('.segmented[data-setting]')) {
      group.setAttribute('role', 'group');
      for (const btn of group.querySelectorAll('button[data-value]')) {
        btn.type = 'button';
        btn.addEventListener('click', () => save({ [group.dataset.setting]: btn.dataset.value }));
      }
    }
    for (const select of root.querySelectorAll('select[data-setting]')) {
      select.addEventListener('change', () => save({ [select.dataset.setting]: select.value }));
    }
  }

  /** Sets up every control inside `root` (the whole page by default). */
  async function bindControls(root = document.body) {
    wire(root);
    render(root, await load());
    onChange((settings) => render(root, settings));
  }

  globalThis.JustTubeUI = Object.freeze({ bindControls });
})();
