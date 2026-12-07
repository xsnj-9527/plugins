/* UI Studio · Showcase motion — short fade-up, heading then row; snap carousels; autoplay hero; accordion. No deps. */
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const css = document.createElement('style');
  css.textContent = `
  [data-reveal],[data-reveal-group]>*{opacity:0;transform:translateY(32px);transition:opacity .8s var(--ease-out,cubic-bezier(.32,.08,.24,1)),transform .8s var(--ease-out,cubic-bezier(.32,.08,.24,1))}
  [data-reveal].is-in,[data-reveal-group].is-in>*{opacity:1;transform:none}`;
  document.head.appendChild(css);

  const show = el => {
    if (el.hasAttribute('data-reveal-group')) {
      [...el.children].forEach((c, i) => { c.style.transitionDelay = `${150 + i * 60}ms`; });
    }
    el.classList.add('is-in');
  };
  const els = document.querySelectorAll('[data-reveal],[data-reveal-group]');
  if (reduce || !('IntersectionObserver' in window)) {
    els.forEach(el => { el.querySelectorAll('*').forEach(c => c.style.transition = 'none'); el.style.transition = 'none'; el.classList.add('is-in'); });
  } else {
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { show(e.target); io.unobserve(e.target); } }), { rootMargin: '0px 0px -10% 0px' });
    els.forEach(el => io.observe(el));
  }

  /* carousels: <div class="sc-carousel"><div class="sc-track">…</div><div class="sc-carousel-ctrl"><button class="sc-round" data-prev>‹</button><button class="sc-round" data-next>›</button></div></div> */
  document.querySelectorAll('.sc-carousel').forEach(c => {
    const track = c.querySelector('.sc-track');
    const prev = c.querySelector('[data-prev]'), next = c.querySelector('[data-next]');
    const step = () => (track.firstElementChild?.getBoundingClientRect().width || 300) + 20;
    const sync = () => {
      if (prev) prev.disabled = track.scrollLeft < 4;
      if (next) next.disabled = track.scrollLeft + track.clientWidth > track.scrollWidth - 4;
    };
    prev && prev.addEventListener('click', () => track.scrollBy({ left: -step(), behavior: reduce ? 'auto' : 'smooth' }));
    next && next.addEventListener('click', () => track.scrollBy({ left: step(), behavior: reduce ? 'auto' : 'smooth' }));
    track.addEventListener('scroll', sync, { passive: true }); sync();

    /* autoplay: add data-autoplay="5000" on .sc-carousel and an optional .sc-progress > i */
    const ms = +c.dataset.autoplay;
    if (ms && !reduce) {
      let timer, paused = false;
      const bar = c.querySelector('.sc-progress i');
      const tick = () => {
        if (paused) return;
        const atEnd = track.scrollLeft + track.clientWidth > track.scrollWidth - 4;
        track.scrollTo({ left: atEnd ? 0 : track.scrollLeft + step(), behavior: 'smooth' });
        if (bar) { bar.style.transition = 'none'; bar.style.width = '0'; requestAnimationFrame(() => { bar.style.transition = `width ${ms}ms linear`; bar.style.width = '100%'; }); }
      };
      timer = setInterval(tick, ms);
      if (bar) { bar.style.transition = `width ${ms}ms linear`; requestAnimationFrame(() => bar.style.width = '100%'); }
      const pause = c.querySelector('[data-pause]');
      pause && pause.addEventListener('click', () => { paused = !paused; pause.textContent = paused ? '▶' : '❚❚'; pause.setAttribute('aria-label', paused ? '播放' : '暂停'); });
    }
  });

  /* crossfade product finishes: <div data-crossfade="3000"><img><img></div> */
  document.querySelectorAll('[data-crossfade]').forEach(box => {
    const imgs = [...box.children]; if (imgs.length < 2 || reduce) return;
    box.style.display = 'grid'; imgs.forEach((im, i) => { im.style.gridArea = '1/1'; im.style.transition = 'opacity .7s ease'; im.style.opacity = i ? 0 : 1; });
    let k = 0; setInterval(() => { imgs[k].style.opacity = 0; k = (k + 1) % imgs.length; imgs[k].style.opacity = 1; }, +box.dataset.crossfade || 3000);
  });

  /* smooth accordion height for <details> inside .sc-acc */
  document.querySelectorAll('.sc-acc details').forEach(d => {
    const body = d.querySelector('.sc-acc-body'); const sum = d.querySelector('summary'); if (!body || reduce) return;
    sum.addEventListener('click', ev => {
      ev.preventDefault();
      if (d.open) { body.style.height = body.scrollHeight + 'px'; requestAnimationFrame(() => body.style.height = '0px'); body.addEventListener('transitionend', () => { d.open = false; body.style.height = ''; }, { once: true }); }
      else { d.open = true; const h = body.scrollHeight; body.style.height = '0px'; requestAnimationFrame(() => body.style.height = h + 'px'); body.addEventListener('transitionend', () => body.style.height = '', { once: true }); }
    });
  });
})();
