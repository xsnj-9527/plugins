/**
 * 程序化厚涂几何色块画布（零外部位图，监听 infinite-canvas:tweaks 随调参实时重绘）。
 */
(function initProceduralArt() {
  const canvas = document.getElementById("art-canvas");
  if (!canvas) return;

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function next() {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function render() {
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(240, Math.round(rect.width || 440));
    const height = Math.max(180, Math.round(rect.height || 300));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cs = getComputedStyle(document.documentElement);
    const paper = cs.getPropertyValue("--paper-light").trim() || "#FAF7F1";
    const sand = cs.getPropertyValue("--rule").trim() || "#D9D2C5";
    const ochre = cs.getPropertyValue("--ochre").trim() || "#D4A24C";
    const ink = cs.getPropertyValue("--ink").trim() || "#1F1E1C";
    const accent = cs.getPropertyValue("--terracotta").trim() || "#C96442";
    const olive = cs.getPropertyValue("--olive").trim() || "#7A7D4E";
    const rule = sand;
    const rawDensity = parseFloat(cs.getPropertyValue("--art-density")) || 12;
    const strokeCount = Math.max(6, Math.min(24, Math.round(rawDensity)));

    // 1. 纸基底色
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, width, height);

    // 2. 轻微版式经纬网格
    ctx.strokeStyle = rule;
    ctx.lineWidth = 0.75;
    ctx.globalAlpha = 0.55;
    for (let x = 28; x < width; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 16);
      ctx.lineTo(x, height - 16);
      ctx.stroke();
    }
    for (let y = 28; y < height; y += 48) {
      ctx.beginPath();
      ctx.moveTo(16, y);
      ctx.lineTo(width - 16, y);
      ctx.stroke();
    }

    // 3. 莫兰迪 / 德·斯塔埃尔式调色刀色块（固定随机种子，仅随密度与强调色变化）
    const rng = mulberry32(20261217);
    const palette = [sand, accent, olive, ink, ochre, accent];
    ctx.globalAlpha = 0.9;
    for (let i = 0; i < strokeCount; i++) {
      const col = palette[i % palette.length];
      const bw = 38 + rng() * (width * 0.24);
      const bh = 22 + rng() * (height * 0.19);
      const bx = 24 + rng() * Math.max(40, width - bw - 48);
      const by = 24 + rng() * Math.max(40, height - bh - 48);
      const rot = (rng() - 0.5) * 0.12;

      ctx.save();
      ctx.translate(bx + bw / 2, by + bh / 2);
      ctx.rotate(rot);
      ctx.fillStyle = col;
      ctx.globalAlpha = col === ink ? 0.78 : col === accent ? 0.88 : 0.72;
      ctx.fillRect(-bw / 2, -bh / 2, bw, bh);

      // 调色刀轻刮边缘线
      ctx.strokeStyle = paper;
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 1;
      ctx.strokeRect(-bw / 2 + 1.5, -bh / 2 + 1.5, bw - 3, bh - 3);
      ctx.restore();
    }

    // 4. 焦点的手工墨色构图弧线
    ctx.globalAlpha = 0.92;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(width * 0.58, height * 0.48, Math.min(width, height) * 0.25, Math.PI * 0.15, Math.PI * 1.45);
    ctx.stroke();

    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(width * 0.32, height * 0.36, 9, 0, Math.PI * 2);
    ctx.fill();
  }

  render();
  window.addEventListener("resize", render);
  window.addEventListener("infinite-canvas:tweaks", render);
})();
