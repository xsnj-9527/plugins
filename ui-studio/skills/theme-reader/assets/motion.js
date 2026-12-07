/* UI Studio · Reader motion — calm fade-and-rise, left-to-right stagger, ambient float, optional highlighter draw. */
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const css = document.createElement('style');
  css.textContent = `
  [data-reveal],[data-reveal-group]>*{opacity:0;transform:translateY(24px);transition:opacity .6s var(--ease),transform .6s var(--ease)}
  [data-reveal="panel"]{transform:translateY(36px) scale(.98);transition-duration:.8s}
  [data-reveal].is-in,[data-reveal-group].is-in>*{opacity:1;transform:none}
  .rd-hl[data-draw]{background-size:0% 62%;transition:background-size .7s var(--ease) .3s}
  .is-in .rd-hl[data-draw],.rd-hl[data-draw].is-in{background-size:100% 62%}
  @keyframes rd-float{0%,100%{translate:0 0;rotate:var(--r,0deg)}50%{translate:0 -6px;rotate:calc(var(--r,0deg) + 1.5deg)}}
  [data-float]{animation:rd-float 8s ease-in-out infinite}`;
  if (!reduce) document.head.appendChild(css);

  document.querySelectorAll('[data-float]').forEach((el, i) => {
    el.style.animationDelay = `${-i * 2.3}s`;
    const r = el.dataset.float; if (r) el.style.setProperty('--r', r + 'deg');
    if (reduce && r) el.style.rotate = r + 'deg';
  });

  const els = document.querySelectorAll('[data-reveal],[data-reveal-group],.rd-hl[data-draw]');
  if (reduce || !('IntersectionObserver' in window)) { els.forEach(e => e.classList.add('is-in')); return; }
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    const t = e.target;
    if (t.hasAttribute('data-reveal-group')) {
      const step = +(t.dataset.revealGroup || 60);
      [...t.children].forEach((c, i) => c.style.transitionDelay = `${i * step}ms`);
    }
    t.classList.add('is-in'); io.unobserve(t);
  }), { rootMargin: '0px 0px -8% 0px' });
  els.forEach(e => io.observe(e));
})();
