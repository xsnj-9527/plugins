/* 罗小黑式画风 · 动效
   - pop:   进场弹性（squash & stretch），Flash 动画式
   - pass:  横向「穿行」进场（呼应屋顶 / 地铁穿行镜头）
   - float: 待机上下浮动
   - motes: 漂浮光点（灵质），画在 <canvas data-lxh-motes>
   全部尊重 prefers-reduced-motion。无依赖。 */
(function () {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const css = `
  [data-lxh-pop]{opacity:0;transform:scale(.9) translateY(14px)}
  [data-lxh-pop].is-in{animation:lxhPop 420ms cubic-bezier(.34,1.56,.64,1) forwards}
  @keyframes lxhPop{0%{opacity:0;transform:scale(.9) translateY(14px)}
    55%{opacity:1;transform:scaleX(.98) scaleY(1.04) translateY(-3px)}
    78%{transform:scaleX(1.02) scaleY(.98)}100%{opacity:1;transform:none}}
  [data-lxh-pass]{opacity:0;transform:translateX(64px)}
  [data-lxh-pass].is-in{animation:lxhPass 560ms cubic-bezier(.22,.8,.3,1) forwards}
  @keyframes lxhPass{0%{opacity:0;transform:translateX(64px) skewX(-6deg)}
    70%{opacity:1;transform:translateX(-4px) skewX(1deg)}100%{opacity:1;transform:none}}
  [data-lxh-float]{animation:lxhFloat 3.6s ease-in-out infinite}
  @keyframes lxhFloat{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}
  [data-lxh-steps]{animation-timing-function:steps(12)!important}`;
  const s = document.createElement("style"); s.textContent = css; document.head.appendChild(s);

  const targets = document.querySelectorAll("[data-lxh-pop],[data-lxh-pass]");
  if (reduce) { targets.forEach(el => { el.style.opacity = 1; el.style.transform = "none"; }); }
  else {
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) {
        const d = +(e.target.dataset.lxhDelay || 0);
        setTimeout(() => e.target.classList.add("is-in"), d);
        io.unobserve(e.target);
      }
    }), { threshold: .18 });
    targets.forEach(el => io.observe(el));
  }
  if (reduce) document.querySelectorAll("[data-lxh-float]").forEach(el => el.style.animation = "none");

  document.querySelectorAll("canvas[data-lxh-motes]").forEach(cv => {
    if (reduce) return;
    const ctx = cv.getContext("2d"); let w, h, dots;
    const color = cv.dataset.lxhMotes || "#E6E99C";
    const n = +(cv.dataset.count || 28);
    function size() {
      const r = devicePixelRatio || 1; w = cv.clientWidth; h = cv.clientHeight;
      cv.width = w * r; cv.height = h * r; ctx.setTransform(r, 0, 0, r, 0, 0);
      dots = Array.from({ length: n }, () => ({ x: Math.random() * w, y: Math.random() * h,
        r: 1.5 + Math.random() * 2.5, v: .15 + Math.random() * .35, p: Math.random() * 6.28 }));
    }
    size(); addEventListener("resize", size);
    (function tick(t) {
      ctx.clearRect(0, 0, w, h); ctx.fillStyle = color;
      for (const d of dots) {
        d.y -= d.v; d.x += Math.sin(t / 1600 + d.p) * .25;
        if (d.y < -6) { d.y = h + 6; d.x = Math.random() * w; }
        ctx.globalAlpha = .35 + .45 * (0.5 + 0.5 * Math.sin(t / 900 + d.p));
        ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, 6.283); ctx.fill();   /* 平涂圆点，不加发光 */
      }
      requestAnimationFrame(tick);
    })(0);
  });
})();
