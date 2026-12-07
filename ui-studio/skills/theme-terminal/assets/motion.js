/* UI Studio · Terminal motion — typewriter + lime caret, word stagger, scroll-driven letter wipe (grey→lime→ink),
   pinned split with active step, scroll-drawn SVG paths, grid parallax, scroll-scrubbed hero layers. No deps. */
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const css = document.createElement('style');
  css.textContent = `
  [data-words] .tm-w{display:inline-block;opacity:0;transform:translateY(20px);transition:opacity .9s var(--ease),transform .9s var(--ease)}
  [data-words].is-in .tm-w{opacity:1;transform:none}
  [data-reveal-group]>*{opacity:0;transition:opacity .9s var(--ease)}
  [data-reveal-group].is-in>*{opacity:1}
  [data-wipe] .tm-c{color:var(--wipe-from,#BDBDB8);transition:color .25s linear}
  [data-wipe] .tm-c.hot{color:var(--lime)}
  [data-wipe] .tm-c.done{color:inherit}`;
  if (!reduce) document.head.appendChild(css);

  const cjk = s => /[\u3400-\u9fff]/.test(s);
  /* split helpers */
  const splitWords = el => {
    /* splits text nodes only, so inline accents like <span class="tm-accent"> survive */
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const nodes = []; while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(n => {
      const text = n.data; if (!text.trim()) return;
      const parts = text.match(/[\u3400-\u9fff]{1,2}|[^\u3400-\u9fff\s]+|\s+/g) || [];
      const frag = document.createDocumentFragment();
      parts.forEach(p => { if (/^\s+$/.test(p)) frag.append(p); else { const s = document.createElement('span'); s.className = 'tm-w'; s.textContent = p; frag.append(s); } });
      n.replaceWith(frag);
    });
    el.querySelectorAll('.tm-w').forEach((w, i) => w.style.transitionDelay = `${i * 40}ms`);
  };
  const splitChars = el => {
    el.innerHTML = [...el.textContent].map(c => c === ' ' ? ' ' : `<span class="tm-c">${c}</span>`).join('');
  };

  if (!reduce) {
    document.querySelectorAll('[data-words]').forEach(splitWords);
    document.querySelectorAll('[data-wipe]').forEach(splitChars);
  }

  /* typewriter: <h1 data-type>文字</h1> — types once when visible, keeps a lime caret */
  const typeEls = [...document.querySelectorAll('[data-type]')];
  typeEls.forEach(el => { el.dataset.full = el.textContent.trim(); if (!reduce) el.textContent = ''; el.insertAdjacentHTML('beforeend', '<span class="tm-caret" aria-hidden="true"></span>'); el.setAttribute('aria-label', el.dataset.full); });
  const type = el => {
    const full = el.dataset.full, caret = el.querySelector('.tm-caret'); let i = 0;
    const node = document.createTextNode(''); el.insertBefore(node, caret);
    const tick = () => { node.data = full.slice(0, ++i); if (i < full.length) setTimeout(tick, +(el.dataset.type || 35)); };
    tick();
  };

  /* enter-once observer */
  const once = document.querySelectorAll('[data-words],[data-reveal-group],[data-type]');
  if (reduce || !('IntersectionObserver' in window)) once.forEach(e => e.classList.add('is-in'));
  else {
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return; const t = e.target;
      if (t.hasAttribute('data-reveal-group')) [...t.children].forEach((c, i) => c.style.transitionDelay = `${i * 40}ms`);
      if (t.hasAttribute('data-type')) type(t);
      t.classList.add('is-in'); io.unobserve(t);
    }), { rootMargin: '0px 0px -12% 0px' });
    once.forEach(e => io.observe(e));
  }

  /* pinned split: mark the step closest to viewport centre as active */
  const steps = [...document.querySelectorAll('.tm-step')];
  /* scroll-drawn paths */
  const paths = [...document.querySelectorAll('[data-draw-path]')].map(p => { const L = p.getTotalLength(); p.style.strokeDasharray = L; p.style.strokeDashoffset = reduce ? 0 : L; return [p, L]; });
  const wipes = [...document.querySelectorAll('[data-wipe]')];
  const parallax = [...document.querySelectorAll('[data-parallax]')];
  /* scrubbed hero: <section data-scrub style="height:300vh"><div sticky>…<layer data-scrub-layer="0">…</div></section> */
  const scrubs = [...document.querySelectorAll('[data-scrub]')];

  const frame = () => {
    const h = innerHeight;
    if (steps.length) {
      let best = null, bd = Infinity;
      steps.forEach(s => { const r = s.getBoundingClientRect(); const d = Math.abs(r.top + r.height / 2 - h / 2); if (d < bd) { bd = d; best = s; } });
      steps.forEach(s => s.classList.toggle('is-active', s === best));
      const vis = document.querySelector('.tm-visual[data-steps]');
      if (vis && best) vis.dataset.active = steps.indexOf(best);
    }
    if (reduce) return;
    paths.forEach(([p, L]) => { const r = (p.ownerSVGElement || p).getBoundingClientRect(); const k = clamp((h * 0.9 - r.top) / (r.height + h * 0.4)); p.style.strokeDashoffset = L * (1 - k); });
    wipes.forEach(el => {
      const r = el.getBoundingClientRect(); const k = clamp((h * 0.85 - r.top) / (h * 0.40));
      const cs = el.querySelectorAll('.tm-c'); const n = cs.length, done = Math.floor(k * n), hot = Math.min(n, done + 3);
      cs.forEach((c, i) => { c.classList.toggle('done', i < done); c.classList.toggle('hot', i >= done && i < hot && k > 0 && k < 1); });
    });
    parallax.forEach(el => { const f = +el.dataset.parallax || 0.9; const r = el.parentElement.getBoundingClientRect(); el.style.transform = `translate3d(0, ${(-r.top) * (1 - f)}px, 0)`; });
    scrubs.forEach(sec => {
      const r = sec.getBoundingClientRect(); const k = clamp(-r.top / (r.height - h));
      sec.style.setProperty('--p', k.toFixed(4));
      const layers = [...sec.querySelectorAll('[data-scrub-layer]')]; const n = layers.length;
      layers.forEach((l, i) => { const c = n > 1 ? i / (n - 1) : 0; const o = clamp(1 - Math.abs(k - c) * (n - 1) * 1.2); l.style.opacity = o.toFixed(3); l.style.transform = `scale(${1 + k * 0.18})`; });
    });
  };
  let ticking = false;
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(() => { frame(); ticking = false; }); } }, { passive: true });
  addEventListener('resize', frame); frame();
})();
