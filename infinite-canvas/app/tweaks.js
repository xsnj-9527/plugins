const HEX_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

/**
 * 将当前调节值实时注入到单个屏幕的 HTML 文档中。
 */
export function applyTweaksToDoc(doc, tweaks, values) {
  if (!doc || !doc.documentElement || !Array.isArray(tweaks)) return;
  const root = doc.documentElement;
  for (const tw of tweaks) {
    const val = Object.prototype.hasOwnProperty.call(values, tw.id) ? values[tw.id] : tw.value;
    if (tw.type === "range") {
      root.style.setProperty(tw.var, `${val}${tw.unit ?? ""}`);
    } else if (tw.type === "color" || tw.type === "select") {
      root.style.setProperty(tw.var, String(val));
    } else if (tw.type === "toggle") {
      root.setAttribute(tw.attr, String(val));
    }
  }
  // 派发自定义事件，供代码绘制的程序化 <canvas> 等视觉元素实时响应 Tweaks 变化
  try {
    const win = doc.defaultView;
    if (win && typeof win.CustomEvent === "function") {
      win.dispatchEvent(
        new win.CustomEvent("infinite-canvas:tweaks", {
          detail: { values: { ...values } },
        })
      );
    }
  } catch {
    // 忽略受限视图
  }
}

/**
 * 判断 select 选项是否全部为 hex 色样，若是则用色块按钮渲染。
 */
function isColorSwatchSelect(tweak) {
  return (
    tweak.type === "select" &&
    Array.isArray(tweak.options) &&
    tweak.options.length > 0 &&
    tweak.options.every((opt) => HEX_RE.test(String(opt.value).trim()))
  );
}

/**
 * 渲染右侧 Tweaks 调节面板。
 */
export function renderTweaksPanel({
  bodyEl,
  countEl,
  dirtyEl,
  resetBtn,
  saveBtn,
  tweaks,
  savedValues,
  currentValues,
  onChange,
}) {
  bodyEl.innerHTML = "";
  countEl.textContent = String(tweaks.length);

  if (tweaks.length === 0) {
    const empty = document.createElement("p");
    empty.className = "tweaks-empty";
    empty.textContent = "当前设计未声明调节参数。";
    bodyEl.appendChild(empty);
  }

  for (const tw of tweaks) {
    const val = Object.prototype.hasOwnProperty.call(currentValues, tw.id)
      ? currentValues[tw.id]
      : tw.value;

    if (tw.type === "range") {
      const row = document.createElement("div");
      row.className = "tweak-row";

      const head = document.createElement("div");
      head.className = "tweak-label-line";

      const label = document.createElement("label");
      label.className = "tweak-label";
      label.htmlFor = `tweak-${tw.id}`;
      label.textContent = tw.label;

      const valEl = document.createElement("span");
      valEl.className = "tweak-val";
      valEl.textContent = `${val}${tw.unit ?? ""}`;

      head.append(label, valEl);

      const input = document.createElement("input");
      input.id = `tweak-${tw.id}`;
      input.className = "tweak-range";
      input.type = "range";
      input.min = String(tw.min);
      input.max = String(tw.max);
      input.step = String(tw.step);
      input.value = String(val);

      input.addEventListener("input", () => {
        const num = Number(input.value);
        valEl.textContent = `${num}${tw.unit ?? ""}`;
        onChange(tw.id, num);
      });

      row.append(head, input);
      bodyEl.appendChild(row);
    } else if (tw.type === "color") {
      const row = document.createElement("div");
      row.className = "tweak-row";

      const head = document.createElement("div");
      head.className = "tweak-label-line";

      const label = document.createElement("label");
      label.className = "tweak-label";
      label.htmlFor = `tweak-${tw.id}`;
      label.textContent = tw.label;

      const valEl = document.createElement("span");
      valEl.className = "tweak-val";
      valEl.textContent = String(val);

      head.append(label, valEl);

      const wrap = document.createElement("div");
      wrap.className = "tweak-color-wrap";

      const input = document.createElement("input");
      input.id = `tweak-${tw.id}`;
      input.className = "tweak-color-input";
      input.type = "color";
      input.value = HEX_RE.test(String(val)) ? normalizeHex6(String(val)) : "#c96442";

      input.addEventListener("input", () => {
        const next = input.value.toUpperCase();
        valEl.textContent = next;
        onChange(tw.id, next);
      });

      wrap.append(input);
      row.append(head, wrap);
      bodyEl.appendChild(row);
    } else if (tw.type === "select") {
      const row = document.createElement("div");
      row.className = "tweak-row";

      const head = document.createElement("div");
      head.className = "tweak-label-line";

      const label = document.createElement("label");
      label.className = "tweak-label";
      label.htmlFor = `tweak-${tw.id}`;
      label.textContent = tw.label;

      const activeOpt = tw.options.find((o) => o.value === val);
      const valEl = document.createElement("span");
      valEl.className = "tweak-val";
      valEl.textContent = activeOpt ? activeOpt.label : String(val);

      head.append(label, valEl);
      row.appendChild(head);

      if (isColorSwatchSelect(tw)) {
        const swatches = document.createElement("div");
        swatches.className = "tweak-swatches";
        for (const opt of tw.options) {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "swatch-btn" + (opt.value === val ? " is-active" : "");
          btn.dataset.value = opt.value;

          const dot = document.createElement("span");
          dot.className = "swatch-dot";
          dot.style.background = opt.value;

          const text = document.createElement("span");
          text.textContent = opt.label;

          btn.append(dot, text);
          btn.addEventListener("click", () => {
            swatches.querySelectorAll(".swatch-btn").forEach((b) => {
              b.classList.toggle("is-active", b === btn);
            });
            valEl.textContent = opt.label;
            onChange(tw.id, opt.value);
          });
          swatches.appendChild(btn);
        }
        row.appendChild(swatches);
      } else {
        const select = document.createElement("select");
        select.id = `tweak-${tw.id}`;
        select.className = "tweak-select";
        for (const opt of tw.options) {
          const option = document.createElement("option");
          option.value = opt.value;
          option.textContent = opt.label;
          option.selected = opt.value === val;
          select.appendChild(option);
        }
        select.addEventListener("change", () => {
          const chosen = tw.options.find((o) => o.value === select.value);
          valEl.textContent = chosen ? chosen.label : select.value;
          onChange(tw.id, select.value);
        });
        row.appendChild(select);
      }
      bodyEl.appendChild(row);
    } else if (tw.type === "toggle") {
      const row = document.createElement("div");
      row.className = "tweak-row tweak-row--inline";

      const label = document.createElement("span");
      label.className = "tweak-label";
      label.textContent = tw.label;

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "toggle-btn";
      const isOn = val === tw.on;
      btn.setAttribute("aria-pressed", String(isOn));
      btn.setAttribute("aria-label", tw.label);

      btn.addEventListener("click", () => {
        const nextOn = btn.getAttribute("aria-pressed") !== "true";
        btn.setAttribute("aria-pressed", String(nextOn));
        onChange(tw.id, nextOn ? tw.on : tw.off);
      });

      row.append(label, btn);
      bodyEl.appendChild(row);
    }
  }

  updateDirtyButtons({ dirtyEl, resetBtn, saveBtn, tweaks, savedValues, currentValues });
}

export function updateDirtyButtons({
  dirtyEl,
  resetBtn,
  saveBtn,
  tweaks,
  savedValues,
  currentValues,
}) {
  const dirty = tweaks.some((tw) => currentValues[tw.id] !== savedValues[tw.id]);
  dirtyEl.hidden = !dirty;
  resetBtn.disabled = !dirty;
  saveBtn.disabled = !dirty;
  return dirty;
}

function normalizeHex6(hex) {
  if (hex.length === 4) {
    return `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`;
  }
  return hex;
}
