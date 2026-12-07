/* UI Studio · Gallery motion — Lenis smooth scroll (if loaded), line-mask reveals, pinned-panel content fade, progress bar, staggered grid. */
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* 1. smooth inertial scroll when Lenis is on the page */
  let lenis = null;
  if (!reduce && window.Lenis) {
    lenis = new window.Lenis({ lerp: 0.08, smoothWheel: true });
    const raf = t => { lenis.raf(t); requestAnimationFrame(raf); };
    requestAnimationFrame(raf);
  }

  /* 2. split [data-lines] into masked lines (by <br> or by measured wrapping) */
  const splitLines = el => {
    const parts = el.innerHTML.split(/<br\s*\/?>/i);
    if (parts.length > 1) {
      el.innerHTML = parts.map(p => `<span class="gl-line"><span>${p.trim()}</span></span>`).join('');
    } else {
      const words = el.textContent.trim().split(/(\s+)/);
      const cjk = /[\u3400-\u9fff]/.test(el.textContent);
      const tokens = cjk ? [...el.textContent.trim()] : words;
      el.innerHTML = tokens.map(w => `<span class="gl-w">${w}</span>`).join('');
      const lines = []; let top = null;
      el.querySelectorAll('.gl-w').forEach(s => { const t = s.offsetTop; if (t !== top) { lines.push([]); top = t; } lines[lines.length - 1].push(s.textContent); });
      el.innerHTML = lines.map(l => `<span class="gl-line"><span>${l.join('')}</span></span>`).join('');
    }
    el.querySelectorAll('.gl-line > span').forEach((s, i) => s.style.transitionDelay = `${i * 80}ms`);
  };
  const lineEls = document.querySelectorAll('[data-lines]');
  if (!reduce) lineEls.forEach(splitLines);

  /* 3. reveal on enter (once) */
  const css = document.createElement('style');
  css.textContent = `
  [data-reveal-group]>*{opacity:0;transform:translateY(30px);transition:opacity .9s var(--ease),transform .9s var(--ease)}
  [data-reveal-group].is-in>*{opacity:1;transform:none}
  [data-draw]{transform:scaleX(0);transition:transform 1.2s var(--ease)}
  [data-draw].is-in{transform:scaleX(1)}`;
  if (!reduce) document.head.appendChild(css);
  const targets = document.querySelectorAll('[data-lines],[data-reveal-group],[data-draw]');
  if (reduce || !('IntersectionObserver' in window)) { targets.forEach(t => t.classList.add('is-in')); }
  else {
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return;
      const t = e.target;
      if (t.hasAttribute('data-reveal-group')) [...t.children].forEach((c, i) => c.style.transitionDelay = `${i * 70}ms`);
      t.classList.add('is-in'); io.unobserve(t);
    }), { rootMargin: '0px 0px -10% 0px' });
    targets.forEach(t => io.observe(t));
  }

  /* 4. scroll-linked: progress bar + pinned panel content lifts/fades as next panel covers it */
  const bar = document.querySelector('.gl-progress');
  const panels = [...document.querySelectorAll('.gl-stack > .gl-panel')];
  const onScroll = () => {
    const y = scrollY, h = innerHeight, max = document.documentElement.scrollHeight - h;
    if (bar) bar.style.transform = `scaleX(${max > 0 ? y / max : 0})`;
    if (reduce) return;
    panels.forEach((p, i) => {
      const next = panels[i + 1]; const c = p.querySelector('.gl-content'); if (!next || !c) return;
      const r = next.getBoundingClientRect();
      const k = Math.min(1, Math.max(0, 1 - r.top / h)); /* 0 → next panel at bottom edge, 1 → fully covering */
      c.style.transform = `translateY(${-6 * k}vh)`; c.style.opacity = String(1 - 0.8 * k);
    });
  };
  if (lenis) lenis.on('scroll', onScroll); else addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll); onScroll();
})();
