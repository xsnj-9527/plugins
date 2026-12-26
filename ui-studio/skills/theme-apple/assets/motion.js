/* ==========================================================================
   UI Studio · Theme: Apple — Zero-Dependency Motion & Interaction Helpers
   Classic non-module IIFE (works identically under file:// and http://)
   Exposes: window.AppleUI
   ========================================================================== */
(() => {
  'use strict';

  function isRtl(el) {
    const target = el || document.documentElement;
    return window.getComputedStyle(target).direction === 'rtl';
  }

  function setTheme(theme, root) {
    const target = root || document.documentElement;
    const normalized = theme === 'dark' ? 'dark' : 'light';
    target.setAttribute('data-theme', normalized);
    target.dispatchEvent(
      new CustomEvent('apple-theme-change', { detail: { theme: normalized } })
    );
    return normalized;
  }

  function toggleTheme(root) {
    const target = root || document.documentElement;
    const current = target.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    return setTheme(current === 'dark' ? 'light' : 'dark', target);
  }

  function bindThemeMessage(onChange, root) {
    const handler = (event) => {
      if (event.data && event.data.type === 'set-theme') {
        const next = event.data.theme;
        if (next === 'light' || next === 'dark') {
          const applied = setTheme(next, root);
          if (typeof onChange === 'function') onChange(applied);
        }
      }
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }

  function bindLargeTitleScroll(options) {
    const {
      scrollEl,
      headerEl,
      topbarEl,
      collapseTarget = document.documentElement,
      threshold = 34,
      topbarThreshold = 26,
      collapseRange = 44
    } = options || {};

    if (!scrollEl) {
      return { update() {}, destroy() {} };
    }

    const update = () => {
      const y = scrollEl.scrollTop || 0;
      const ratio = collapseRange > 0 ? Math.min(1, Math.max(0, y / collapseRange)) : 0;
      collapseTarget.style.setProperty('--ap-title-collapse', ratio.toFixed(3));
      if (headerEl) {
        headerEl.dataset.scrolled = y > threshold ? 'true' : 'false';
      }
      if (topbarEl) {
        topbarEl.dataset.scrolled = y > topbarThreshold ? 'true' : 'false';
      }
    };

    scrollEl.addEventListener('scroll', update, { passive: true });
    update();

    return {
      update,
      destroy() {
        scrollEl.removeEventListener('scroll', update);
      }
    };
  }

  function bindTabPill(options) {
    const {
      containerEl,
      itemSelector = '.ap-tab',
      lensSelector = '.ap-tabbar-lens',
      activeClass = 'is-active',
      keyAttr = 'data-tab',
      onSelect
    } = options || {};

    if (!containerEl) {
      return { setIndex() {}, setKey() {}, destroy() {} };
    }

    const items = Array.from(containerEl.querySelectorAll(itemSelector));
    const lens = containerEl.querySelector(lensSelector);
    if (items.length > 0) {
      containerEl.style.setProperty('--ap-tab-count', String(items.length));
    }

    let currentIndex = Math.max(
      0,
      items.findIndex((el) => el.classList.contains(activeClass))
    );

    const applyIndex = (idx, emit) => {
      if (idx < 0 || idx >= items.length) return;
      currentIndex = idx;
      items.forEach((btn, i) => {
        const active = i === idx;
        btn.classList.toggle(activeClass, active);
        if (active) {
          btn.setAttribute('aria-current', 'page');
        } else {
          btn.removeAttribute('aria-current');
        }
      });
      if (lens) {
        const dirSign = isRtl(containerEl) ? -1 : 1;
        lens.style.transform = `translateX(${dirSign * idx * 100}%)`;
      }
      if (emit && typeof onSelect === 'function') {
        const key = items[idx].getAttribute(keyAttr) || String(idx);
        onSelect(key, idx, items[idx]);
      }
    };

    const onClick = (event) => {
      const btn = event.target.closest(itemSelector);
      if (!btn || !containerEl.contains(btn)) return;
      const idx = items.indexOf(btn);
      if (idx !== -1) applyIndex(idx, true);
    };

    containerEl.addEventListener('click', onClick);
    applyIndex(currentIndex, false);

    return {
      setIndex(idx, emit = false) {
        applyIndex(idx, emit);
      },
      setKey(key, emit = false) {
        const idx = items.findIndex((el) => el.getAttribute(keyAttr) === key);
        if (idx !== -1) applyIndex(idx, emit);
      },
      destroy() {
        containerEl.removeEventListener('click', onClick);
      }
    };
  }

  function bindSegmented(options) {
    const {
      containerEl,
      btnSelector = '.ap-segmented-btn',
      thumbSelector = '.ap-segmented-thumb',
      keyAttr = 'data-value',
      onChange
    } = options || {};

    if (!containerEl) {
      return { setValue() {}, destroy() {} };
    }

    const buttons = Array.from(containerEl.querySelectorAll(btnSelector));
    const thumb = containerEl.querySelector(thumbSelector);
    if (buttons.length > 0) {
      containerEl.style.setProperty('--ap-seg-count', String(buttons.length));
    }

    const applyIdx = (idx, emit) => {
      if (idx < 0 || idx >= buttons.length) return;
      buttons.forEach((btn, i) => {
        const active = i === idx;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-selected', String(active));
      });
      if (thumb) {
        const dirSign = isRtl(containerEl) ? -1 : 1;
        thumb.style.transform = `translateX(${dirSign * idx * 100}%)`;
      }
      if (emit && typeof onChange === 'function') {
        onChange(buttons[idx].getAttribute(keyAttr) || String(idx), idx);
      }
    };

    const onClick = (event) => {
      const btn = event.target.closest(btnSelector);
      if (!btn || !containerEl.contains(btn)) return;
      const idx = buttons.indexOf(btn);
      if (idx !== -1) applyIdx(idx, true);
    };

    containerEl.addEventListener('click', onClick);
    const initial = Math.max(0, buttons.findIndex((b) => b.classList.contains('is-active')));
    applyIdx(initial, false);

    return {
      setValue(value, emit = false) {
        const idx = buttons.findIndex((b) => b.getAttribute(keyAttr) === value);
        if (idx !== -1) applyIdx(idx, emit);
      },
      destroy() {
        containerEl.removeEventListener('click', onClick);
      }
    };
  }

  function bindSheet(options) {
    const {
      sheetEl,
      backdropEl,
      shellEl,
      grabberEl,
      closeBtns = [],
      onOpen,
      onClose
    } = options || {};

    if (!sheetEl) {
      return { open() {}, close() {}, isOpen: () => false, destroy() {} };
    }

    let opened = false;
    let dragStartY = null;

    const open = () => {
      opened = true;
      sheetEl.classList.add('is-open');
      sheetEl.setAttribute('aria-hidden', 'false');
      if (backdropEl) backdropEl.classList.add('is-open');
      if (shellEl) shellEl.dataset.sheetOpen = 'true';
      if (typeof onOpen === 'function') onOpen();
    };

    const close = () => {
      if (!opened) return;
      opened = false;
      sheetEl.classList.remove('is-open');
      sheetEl.setAttribute('aria-hidden', 'true');
      if (backdropEl) backdropEl.classList.remove('is-open');
      if (shellEl) shellEl.dataset.sheetOpen = 'false';
      if (typeof onClose === 'function') onClose();
    };

    const onBackdropClick = () => close();
    const onCloseClick = () => close();
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && opened) close();
    };
    const onPointerDown = (event) => {
      if (event.target.closest('button, input, textarea')) return;
      dragStartY = event.clientY;
    };
    const onPointerUp = (event) => {
      if (dragStartY !== null && event.clientY - dragStartY > 68) {
        close();
      }
      dragStartY = null;
    };

    if (backdropEl) backdropEl.addEventListener('click', onBackdropClick);
    if (grabberEl) grabberEl.addEventListener('click', onCloseClick);
    closeBtns.forEach((btn) => btn && btn.addEventListener('click', onCloseClick));
    sheetEl.addEventListener('pointerdown', onPointerDown);
    sheetEl.addEventListener('pointerup', onPointerUp);
    window.addEventListener('keydown', onKeyDown);

    return {
      open,
      close,
      isOpen: () => opened,
      destroy() {
        if (backdropEl) backdropEl.removeEventListener('click', onBackdropClick);
        if (grabberEl) grabberEl.removeEventListener('click', onCloseClick);
        closeBtns.forEach((btn) => btn && btn.removeEventListener('click', onCloseClick));
        sheetEl.removeEventListener('pointerdown', onPointerDown);
        sheetEl.removeEventListener('pointerup', onPointerUp);
        window.removeEventListener('keydown', onKeyDown);
      }
    };
  }

  window.AppleUI = {
    setTheme,
    toggleTheme,
    bindThemeMessage,
    bindLargeTitleScroll,
    bindTabPill,
    bindSegmented,
    bindSheet
  };
})();
