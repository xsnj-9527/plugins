/* ==========================================================================
   UI Studio · Theme: Material Motion & Primitives Runtime (window.M3UI)
   Classic non-module IIFE (100% file:// and http:// compatible, zero deps)
   ========================================================================== */
(() => {
  'use strict';

  const PALETTES = ['terracotta', 'ocean', 'forest', 'slate'];
  const DENSITIES = ['compact', 'comfortable', 'spacious'];

  const TOKEN_VAR_MAP = [
    ['surface', '--md-surface'],
    ['surfaceContainerLowest', '--md-surface-container-lowest'],
    ['surfaceContainerLow', '--md-surface-container-low'],
    ['surfaceContainer', '--md-surface-container'],
    ['surfaceContainerHigh', '--md-surface-container-high'],
    ['surfaceContainerHighest', '--md-surface-container-highest'],
    ['primary', '--md-primary'],
    ['onPrimary', '--md-on-primary'],
    ['primaryContainer', '--md-primary-container'],
    ['onPrimaryContainer', '--md-on-primary-container'],
    ['secondaryContainer', '--md-secondary-container'],
    ['onSecondaryContainer', '--md-on-secondary-container'],
    ['tertiaryContainer', '--md-tertiary-container'],
    ['onTertiaryContainer', '--md-on-tertiary-container'],
    ['onSurface', '--md-on-surface'],
    ['onSurfaceVariant', '--md-on-surface-variant'],
    ['outline', '--md-outline'],
    ['outlineVariant', '--md-outline-variant'],
  ];

  const prefersReducedMotion = () =>
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function clearCustomTokens(root = document.documentElement) {
    for (const [, cssVar] of TOKEN_VAR_MAP) {
      root.style.removeProperty(cssVar);
    }
  }

  function setPalette(name, root = document.documentElement) {
    if (!PALETTES.includes(name)) return null;
    clearCustomTokens(root);
    root.setAttribute('data-palette', name);
    return name;
  }

  function applyCustomTokens(tokens, root = document.documentElement) {
    if (!tokens || typeof tokens !== 'object') return;
    for (const [key, cssVar] of TOKEN_VAR_MAP) {
      if (tokens[key]) {
        root.style.setProperty(cssVar, tokens[key]);
      }
    }
  }

  function setTheme(theme, root = document.documentElement) {
    if (theme !== 'light' && theme !== 'dark') return null;
    root.setAttribute('data-theme', theme);
    return theme;
  }

  function toggleTheme(root = document.documentElement) {
    const next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    return setTheme(next, root);
  }

  function setDensity(density, root = document.documentElement) {
    if (!DENSITIES.includes(density)) return null;
    if (density === 'comfortable') {
      root.removeAttribute('data-density');
    } else {
      root.setAttribute('data-density', density);
    }
    return density;
  }

  function bindTopBarScroll(scrollEl, topBarEl, opts = {}) {
    if (!scrollEl || !topBarEl) return () => {};
    const threshold = typeof opts.threshold === 'number' ? opts.threshold : 8;
    const titleThreshold = typeof opts.titleThreshold === 'number' ? opts.titleThreshold : 120;

    const update = () => {
      const top = scrollEl === window ? window.scrollY : scrollEl.scrollTop;
      topBarEl.classList.toggle('is-scrolled', top > threshold);
      topBarEl.classList.toggle('is-title-visible', top > titleThreshold);
    };

    scrollEl.addEventListener('scroll', update, { passive: true });
    update();
    return () => scrollEl.removeEventListener('scroll', update);
  }

  function bindRipple(
    root = document,
    selector = 'button, .m3-grouped-item, .m3-card--interactive, .m3-chip, .m3-nav-item'
  ) {
    const handler = (e) => {
      if (prefersReducedMotion()) return;
      const target = e.target && e.target.closest ? e.target.closest(selector) : null;
      if (!target || target.hasAttribute('data-no-ripple') || target.disabled) return;

      const rect = target.getBoundingClientRect();
      const size = Math.max(rect.width, rect.height);
      const ripple = document.createElement('span');
      ripple.className = 'm3-ripple';
      ripple.style.width = `${size}px`;
      ripple.style.height = `${size}px`;
      ripple.style.left = `${e.clientX - rect.left - size / 2}px`;
      ripple.style.top = `${e.clientY - rect.top - size / 2}px`;
      target.appendChild(ripple);
      ripple.addEventListener('animationend', () => ripple.remove(), { once: true });
    };

    root.addEventListener('pointerdown', handler);
    return () => root.removeEventListener('pointerdown', handler);
  }

  function bindMorphToggle(buttonEl, onChange) {
    if (!buttonEl) return () => {};
    const handler = () => {
      const next = !buttonEl.classList.contains('is-active');
      buttonEl.classList.toggle('is-active', next);
      buttonEl.setAttribute('aria-pressed', String(next));
      if (typeof onChange === 'function') onChange(next, buttonEl);
    };
    buttonEl.addEventListener('click', handler);
    return () => buttonEl.removeEventListener('click', handler);
  }

  function bindDialog(dialogEl, opts = {}) {
    if (!dialogEl) return { open: () => {}, close: () => {}, destroy: () => {} };
    const openTriggers = opts.openTriggers || [];
    const closeTriggers = opts.closeTriggers || [];

    const open = () => {
      if (!dialogEl.open && typeof dialogEl.showModal === 'function') {
        dialogEl.showModal();
      }
    };
    const close = () => {
      if (dialogEl.open) dialogEl.close();
    };
    const onBackdropClick = (e) => {
      if (e.target === dialogEl) close();
    };

    openTriggers.forEach((el) => el && el.addEventListener('click', open));
    closeTriggers.forEach((el) => el && el.addEventListener('click', close));
    dialogEl.addEventListener('click', onBackdropClick);

    return {
      open,
      close,
      destroy() {
        openTriggers.forEach((el) => el && el.removeEventListener('click', open));
        closeTriggers.forEach((el) => el && el.removeEventListener('click', close));
        dialogEl.removeEventListener('click', onBackdropClick);
      },
    };
  }

  function bindPostMessageSync(handlers = {}) {
    const onMessage = (e) => {
      if (!e.data || typeof e.data !== 'object') return;
      if (e.data.type === 'set-theme' && (e.data.theme === 'light' || e.data.theme === 'dark')) {
        setTheme(e.data.theme);
        if (typeof handlers.onTheme === 'function') handlers.onTheme(e.data.theme);
      }
      if (e.data.type === 'set-palette' && PALETTES.includes(e.data.palette)) {
        setPalette(e.data.palette);
        if (typeof handlers.onPalette === 'function') handlers.onPalette(e.data.palette);
      }
      if (e.data.type === 'set-density' && DENSITIES.includes(e.data.density)) {
        setDensity(e.data.density);
        if (typeof handlers.onDensity === 'function') handlers.onDensity(e.data.density);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }

  /* Opt-in Wavy Progress Indicator (STRICTLY for genuine continuous progress flows) */
  function createWavyProgress(container, opts = {}) {
    if (!container) return null;
    container.classList.add('m3-wavy-progress');
    let progress = typeof opts.progress === 'number' ? opts.progress : 0.4;
    let active = opts.active !== false;
    const onSeek = typeof opts.onSeek === 'function' ? opts.onSeek : null;

    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML =
      '<path class="m3-wavy-inactive"></path>' +
      '<circle class="m3-wavy-dot" r="1.8"></circle>' +
      '<path class="m3-wavy-active"></path>' +
      '<rect class="m3-wavy-thumb" width="5" height="18" rx="2.5"></rect>';
    container.innerHTML = '';
    container.appendChild(svg);

    const inactivePath = svg.querySelector('.m3-wavy-inactive');
    const stopDot = svg.querySelector('.m3-wavy-dot');
    const activePath = svg.querySelector('.m3-wavy-active');
    const thumbRect = svg.querySelector('.m3-wavy-thumb');

    let width = 260;
    const height = 28;
    let phase = 0;
    let amp = active && !prefersReducedMotion() ? 3.2 : 0;
    let rafId = null;
    let lastTs = 0;
    let dragging = false;

    const draw = () => {
      const rect = container.getBoundingClientRect();
      if (rect.width > 24 && Math.round(rect.width) !== width) {
        width = Math.round(rect.width);
        svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
      }
      const cy = height / 2;
      const pad = 4;
      const usable = Math.max(10, width - pad * 2);
      const p = Math.max(0, Math.min(1, progress));
      const tx = pad + p * usable;
      const gap = dragging ? 8.5 : 7;

      const x0 = pad;
      const x1 = tx - gap;
      if (x1 > x0 + 1.5) {
        if (amp < 0.06) {
          activePath.setAttribute('d', `M ${x0.toFixed(1)} ${cy} L ${x1.toFixed(1)} ${cy}`);
        } else {
          const k = (Math.PI * 2) / 24;
          let d = '';
          for (let x = x0; x <= x1; x += 2.5) {
            const taper = Math.min(1, (x1 - x) / 10, (x - x0) / 4);
            const y = cy + Math.sin(k * (x - x0) - phase) * amp * taper;
            d += (x === x0 ? 'M ' : ' L ') + `${x.toFixed(1)} ${y.toFixed(2)}`;
          }
          d += ` L ${x1.toFixed(1)} ${cy}`;
          activePath.setAttribute('d', d);
        }
        activePath.style.opacity = '1';
      } else {
        activePath.setAttribute('d', '');
        activePath.style.opacity = '0';
      }

      const x2 = tx + gap;
      const x3 = width - pad;
      if (x3 > x2 + 1.5) {
        inactivePath.setAttribute('d', `M ${x2.toFixed(1)} ${cy} L ${x3.toFixed(1)} ${cy}`);
        inactivePath.style.opacity = '1';
      } else {
        inactivePath.setAttribute('d', '');
        inactivePath.style.opacity = '0';
      }

      stopDot.setAttribute('cx', x3.toFixed(1));
      stopDot.setAttribute('cy', String(cy));
      stopDot.style.opacity = p < 0.96 ? '0.85' : '0';

      const tw = dragging ? 4 : 5;
      const th = dragging ? 22 : 18;
      thumbRect.setAttribute('x', (tx - tw / 2).toFixed(1));
      thumbRect.setAttribute('y', (cy - th / 2).toFixed(1));
      thumbRect.setAttribute('width', String(tw));
      thumbRect.setAttribute('height', String(th));
      thumbRect.setAttribute('rx', String(tw / 2));
    };

    const startLoop = () => {
      if (rafId !== null) return;
      lastTs = performance.now();
      const step = (now) => {
        const dt = Math.min(0.05, (now - lastTs) / 1000);
        lastTs = now;
        const targetAmp = active && !prefersReducedMotion() ? 3.2 : 0;
        amp += (targetAmp - amp) * (1 - Math.exp(-10 * dt));
        if (active && !prefersReducedMotion()) phase += dt * 3;
        draw();
        if ((active && !prefersReducedMotion()) || amp > 0.03) {
          rafId = requestAnimationFrame(step);
        } else {
          amp = 0;
          draw();
          rafId = null;
        }
      };
      rafId = requestAnimationFrame(step);
    };

    const ro = new ResizeObserver(() => draw());
    ro.observe(container);

    const ratioFromX = (clientX) => {
      const rect = container.getBoundingClientRect();
      return rect.width ? Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)) : 0;
    };

    const onDown = (e) => {
      if (!onSeek) return;
      dragging = true;
      container.setPointerCapture(e.pointerId);
      progress = ratioFromX(e.clientX);
      onSeek(progress);
      draw();
    };
    const onMove = (e) => {
      if (!dragging || !onSeek) return;
      progress = ratioFromX(e.clientX);
      onSeek(progress);
      draw();
    };
    const onUp = () => {
      if (!dragging) return;
      dragging = false;
      draw();
    };

    if (onSeek) {
      container.style.cursor = 'pointer';
      container.addEventListener('pointerdown', onDown);
      container.addEventListener('pointermove', onMove);
      container.addEventListener('pointerup', onUp);
      container.addEventListener('pointercancel', onUp);
    }

    startLoop();

    return {
      setProgress(val) {
        progress = Math.max(0, Math.min(1, val));
        draw();
      },
      setActive(val) {
        active = Boolean(val);
        startLoop();
      },
      destroy() {
        if (rafId !== null) cancelAnimationFrame(rafId);
        ro.disconnect();
        container.removeEventListener('pointerdown', onDown);
        container.removeEventListener('pointermove', onMove);
        container.removeEventListener('pointerup', onUp);
        container.removeEventListener('pointercancel', onUp);
      },
    };
  }

  window.M3UI = {
    PALETTES,
    DENSITIES,
    setPalette,
    applyCustomTokens,
    setTheme,
    toggleTheme,
    setDensity,
    bindTopBarScroll,
    bindRipple,
    bindMorphToggle,
    bindDialog,
    bindPostMessageSync,
    createWavyProgress,
  };
})();
