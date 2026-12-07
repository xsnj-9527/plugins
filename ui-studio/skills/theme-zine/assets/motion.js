/* UI Studio · Zine motion — ambient loops only: seamless marquees (alternating), wobbling stickers. No scroll reveals by design. */
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const css = document.createElement('style');
  css.textContent = `
  @keyframes zn-left{from{transform:translateX(0)}to{transform:translateX(-50%)}}
  @keyframes zn-right{from{transform:translateX(-50%)}to{transform:translateX(0)}}
  @keyframes zn-wobble{0%,100%{transform:translateY(0) rotate(var(--r,0deg))}50%{transform:translateY(-8px) rotate(calc(var(--r,0deg) + 4deg))}}
  .zn-marquee-row.is-running{animation:var(--dir,zn-left) var(--dur,40s) linear infinite}
  .zn-marquee:hover .zn-marquee-row{animation-play-state:paused}
  [data-wobble]{animation:zn-wobble var(--wd,7s) ease-in-out infinite}`;
  document.head.appendChild(css);

  /* marquees: duplicate content once for a seamless -50% loop; odd rows run right */
  const durs = [40, 55, 48, 62];
  document.querySelectorAll('.zn-marquee-row').forEach((row, i) => {
    row.innerHTML += row.innerHTML;
    row.querySelectorAll(':scope > *').forEach((el, k, all) => { if (k >= all.length / 2) el.setAttribute('aria-hidden', 'true'); });
    if (reduce) return;
    row.style.setProperty('--dir', i % 2 ? 'zn-right' : 'zn-left');
    row.style.setProperty('--dur', (row.dataset.speed || durs[i % durs.length]) + 's');
    row.classList.add('is-running');
  });

  /* stickers: <div class="zn-sticker" data-wobble="-12"> → base rotation, desynced phase */
  document.querySelectorAll('[data-wobble]').forEach((el, i) => {
    el.style.setProperty('--r', (el.dataset.wobble || 0) + 'deg');
    if (reduce) { el.style.animation = 'none'; el.style.transform = `rotate(${el.dataset.wobble || 0}deg)`; return; }
    el.style.setProperty('--wd', (6 + (i % 4)) + 's');
    el.style.animationDelay = `${-i * 1.7}s`;
  });
})();
