/* UI Studio · Editorial motion — quiet fade-up, once. */
(() => {
  const els = document.querySelectorAll('[data-reveal]');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const css = document.createElement('style');
  css.textContent = `
  [data-reveal]{opacity:0;transform:translateY(14px);transition:opacity 900ms ease,transform 900ms ease}
  [data-reveal="illo"]{transform:none;transition-duration:1200ms}
  [data-reveal-delay="1"]{transition-delay:90ms}[data-reveal-delay="2"]{transition-delay:180ms}[data-reveal-delay="3"]{transition-delay:270ms}
  [data-reveal].is-in{opacity:1;transform:none}`;
  document.head.appendChild(css);
  if (reduce || !('IntersectionObserver' in window)) { els.forEach(e => { e.style.transition = 'none'; e.classList.add('is-in'); }); return; }
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
  els.forEach(e => io.observe(e));
})();
