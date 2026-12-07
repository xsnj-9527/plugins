/* UI Studio · theme-toon · motion
   Gentle "pop" entrances (small overshoot), typewriter speech bubbles,
   squash on press. Scroll-scrubbed 3D lives in toon-scene.js. */
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // 1. pop-in on enter, staggered inside [data-pop-group]
  document.querySelectorAll('[data-pop-group]').forEach(g => {
    [...g.querySelectorAll('[data-pop]')].forEach((el, i) => el.style.setProperty('--d', (i * 90) + 'ms'));
  });
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    e.target.classList.add('is-in'); io.unobserve(e.target);
    if (e.target.matches('[data-type]')) type(e.target);
  }), { rootMargin: '0px 0px -10% 0px' });
  document.querySelectorAll('[data-pop],[data-type]').forEach(el => io.observe(el));

  // 2. typewriter for speech bubbles (letters appear, no caret: it's dialogue, not a terminal)
  function type(el) {
    if (el.dataset.typed) return; el.dataset.typed = 1;
    const full = el.textContent; if (reduce) return;
    el.setAttribute('aria-label', full);
    el.textContent = ''; let i = 0;
    const step = () => { el.textContent = full.slice(0, ++i); if (i < full.length) setTimeout(step, /[，。,.!?！？]/.test(full[i - 1]) ? 160 : 38); };
    setTimeout(step, 250);
  }

  // 3. loader fades once fonts are ready
  const loader = document.querySelector('.tn-loader');
  if (loader) (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => setTimeout(() => loader.classList.add('done'), reduce ? 0 : 600));
})();
