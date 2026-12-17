import fs from "node:fs";
import path from "node:path";

const VALID_SURFACES = new Set(["web", "app", "mobile"]);
const VALID_TWEAK_TYPES = new Set(["range", "color", "select", "toggle"]);
const CSS_VAR_RE = /^--[a-zA-Z0-9_-]+$/;
const HTML_ATTR_RE = /^[a-zA-Z_:][-a-zA-Z0-9_:.]*$/;
const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

const MIME_MAP = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".avif": "image/avif",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".json": "application/json",
};

/**
 * 原子写入 UTF-8 文件（无 BOM）：先写同目录临时文件再重命名替换。
 */
export function writeFileAtomic(targetPath, content) {
  const dir = path.dirname(targetPath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, content, "utf8");
  fs.renameSync(tmpPath, targetPath);
}

/**
 * 判断 candidate 是否位于 rootDir 内部（含目录本身）。Windows 下忽略盘符与路径大小写。
 */
export function isInsideDir(rootDir, candidatePath) {
  const normRoot = path.resolve(rootDir);
  const normTarget = path.resolve(candidatePath);
  const a = process.platform === "win32" ? normRoot.toLowerCase() : normRoot;
  const b = process.platform === "win32" ? normTarget.toLowerCase() : normTarget;
  const rel = path.relative(a, b);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

/**
 * 归一化用于去重的路径键（Windows 下不区分大小写）。
 */
function pathKey(p) {
  const resolved = path.resolve(p);
  return process.platform === "win32" ? resolved.toLowerCase() : resolved;
}

/**
 * 判断引用路径是否为外链或非本地协议（应原样保留）。
 */
function isExternalOrSpecialRef(ref) {
  if (!ref) return true;
  const trimmed = ref.trim();
  if (!trimmed) return true;
  return /^(?:https?:|\/\/|data:|blob:|mailto:|tel:|javascript:|#|%23)/i.test(trimmed);
}

/**
 * 在 projectDir 边界内安全解析本地引用路径。
 */
function resolveSafeLocalFile(projectDir, baseDir, rawRef) {
  const cleaned = rawRef.trim().split(/[?#]/)[0];
  let decoded = cleaned;
  try {
    decoded = decodeURIComponent(cleaned);
  } catch {
    // 保留原字符串继续检查
  }
  if (!decoded) {
    return { status: "skip" };
  }
  // 以 / 开头的路径按项目根目录解析，其余相对当前文件目录解析
  const target = decoded.startsWith("/")
    ? path.resolve(projectDir, decoded.slice(1))
    : path.resolve(baseDir, decoded);

  if (!isInsideDir(projectDir, target)) {
    return { status: "out-of-bounds", ref: rawRef };
  }
  if (!fs.existsSync(target)) {
    return { status: "missing", ref: rawRef };
  }
  let stat;
  try {
    stat = fs.statSync(target);
  } catch {
    return { status: "missing", ref: rawRef };
  }
  if (!stat.isFile()) {
    return { status: "missing", ref: rawRef };
  }
  // 防符号链接 / Junction 越界
  try {
    const realRoot = fs.realpathSync(projectDir);
    const realTarget = fs.realpathSync(target);
    if (!isInsideDir(realRoot, realTarget)) {
      return { status: "out-of-bounds", ref: rawRef };
    }
  } catch {
    return { status: "missing", ref: rawRef };
  }
  return { status: "ok", filePath: target };
}

/**
 * 校验单个颜色值是否合法（支持 hex 与常见 CSS 颜色函数）。
 */
function isValidColorValue(val) {
  if (typeof val !== "string") return false;
  const s = val.trim();
  if (!s) return false;
  if (HEX_COLOR_RE.test(s)) return true;
  if (/^(?:rgb|rgba|hsl|hsla|oklch|oklab)\([^;{}<>]+\)$/i.test(s)) return true;
  return false;
}

/**
 * 读取并校验项目目录下的 design.json。
 */
export function loadAndValidateManifest(projectInput) {
  if (typeof projectInput !== "string" || !projectInput.trim()) {
    return { ok: false, errors: ["project：必须提供设计项目目录的绝对路径"] };
  }
  const projectDir = path.resolve(projectInput.trim());
  if (!fs.existsSync(projectDir)) {
    return { ok: false, errors: [`project：目录不存在（${projectDir}）`] };
  }
  if (!fs.statSync(projectDir).isDirectory()) {
    return { ok: false, errors: [`project：路径不是目录（${projectDir}）`] };
  }

  const manifestPath = path.join(projectDir, "design.json");
  if (!fs.existsSync(manifestPath)) {
    return { ok: false, errors: [`design.json：文件不存在（${manifestPath}）`] };
  }

  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  } catch (err) {
    return { ok: false, errors: [`design.json：JSON 解析失败（${err.message}）`] };
  }

  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, errors: ["design.json：根节点必须是 JSON 对象"] };
  }

  const errors = [];

  if (typeof raw.title !== "string" || !raw.title.trim()) {
    errors.push("title：必须是非空字符串");
  }
  if (!VALID_SURFACES.has(raw.surface)) {
    errors.push("surface：必须是 web、app 或 mobile 之一");
  }
  if (typeof raw.theme !== "string" || !raw.theme.trim()) {
    errors.push("theme：必须是非空字符串（例如 theme-editorial）");
  }
  if (raw.brief !== undefined && raw.brief !== null && typeof raw.brief !== "string") {
    errors.push("brief：必须为字符串或 null");
  }

  const normalizedScreens = [];
  if (!Array.isArray(raw.screens) || raw.screens.length === 0) {
    errors.push("screens：必须是非空数组");
  } else {
    raw.screens.forEach((sc, idx) => {
      const p = `screens[${idx}]`;
      if (!sc || typeof sc !== "object" || Array.isArray(sc)) {
        errors.push(`${p}：必须是对象`);
        return;
      }
      if (typeof sc.file !== "string" || !sc.file.trim()) {
        errors.push(`${p}.file：必须是非空相对路径`);
      } else {
        const resolved = resolveSafeLocalFile(projectDir, projectDir, sc.file);
        if (resolved.status === "out-of-bounds") {
          errors.push(`${p}.file：路径越界，必须位于项目目录内（${sc.file}）`);
        } else if (resolved.status !== "ok") {
          errors.push(`${p}.file：屏幕文件不存在（${sc.file}）`);
        }
      }
      if (typeof sc.name !== "string" || !sc.name.trim()) {
        errors.push(`${p}.name：必须是非空字符串`);
      }
      if (typeof sc.file === "string" && typeof sc.name === "string") {
        normalizedScreens.push({ file: sc.file.trim(), name: sc.name.trim() });
      }
    });
  }

  const normalizedTweaks = [];
  if (raw.tweaks !== undefined) {
    if (!Array.isArray(raw.tweaks)) {
      errors.push("tweaks：必须是数组");
    } else {
      const seenIds = new Set();
      raw.tweaks.forEach((tw, idx) => {
        const p = `tweaks[${idx}]`;
        if (!tw || typeof tw !== "object" || Array.isArray(tw)) {
          errors.push(`${p}：必须是对象`);
          return;
        }
        if (typeof tw.id !== "string" || !tw.id.trim()) {
          errors.push(`${p}.id：必须是非空字符串`);
        } else if (seenIds.has(tw.id)) {
          errors.push(`${p}.id：调节项 id 重复（${tw.id}）`);
        } else {
          seenIds.add(tw.id);
        }
        if (typeof tw.label !== "string" || !tw.label.trim()) {
          errors.push(`${p}.label：必须是非空字符串`);
        }
        if (!VALID_TWEAK_TYPES.has(tw.type)) {
          errors.push(`${p}.type：必须是 range、color、select 或 toggle 之一`);
          return;
        }

        if (tw.type === "range") {
          if (typeof tw.var !== "string" || !CSS_VAR_RE.test(tw.var)) {
            errors.push(`${p}.var：必须是合法的 CSS 变量名（以 -- 开头）`);
          }
          if (typeof tw.min !== "number" || !Number.isFinite(tw.min)) {
            errors.push(`${p}.min：必须是有限数字`);
          }
          if (typeof tw.max !== "number" || !Number.isFinite(tw.max)) {
            errors.push(`${p}.max：必须是有限数字`);
          }
          if (
            typeof tw.min === "number" &&
            typeof tw.max === "number" &&
            tw.min > tw.max
          ) {
            errors.push(`${p}.min：不能大于 max`);
          }
          if (typeof tw.step !== "number" || !Number.isFinite(tw.step) || tw.step <= 0) {
            errors.push(`${p}.step：必须是大于 0 的有限数字`);
          }
          if (typeof tw.unit !== "string") {
            errors.push(`${p}.unit：必须是字符串（无单位请写空字符串 ""）`);
          }
          if (typeof tw.value !== "number" || !Number.isFinite(tw.value)) {
            errors.push(`${p}.value：必须是有限数字`);
          } else if (
            typeof tw.min === "number" &&
            typeof tw.max === "number" &&
            (tw.value < tw.min || tw.value > tw.max)
          ) {
            errors.push(`${p}.value：当前值 ${tw.value} 超出范围 [${tw.min}, ${tw.max}]`);
          }
          normalizedTweaks.push({
            id: tw.id,
            label: tw.label,
            type: "range",
            var: tw.var,
            min: tw.min,
            max: tw.max,
            step: tw.step,
            unit: tw.unit ?? "",
            value: tw.value,
          });
        } else if (tw.type === "color") {
          if (typeof tw.var !== "string" || !CSS_VAR_RE.test(tw.var)) {
            errors.push(`${p}.var：必须是合法的 CSS 变量名（以 -- 开头）`);
          }
          if (!isValidColorValue(tw.value)) {
            errors.push(`${p}.value：必须是合法的颜色值（例如 #C96442）`);
          }
          normalizedTweaks.push({
            id: tw.id,
            label: tw.label,
            type: "color",
            var: tw.var,
            value: tw.value,
          });
        } else if (tw.type === "select") {
          if (typeof tw.var !== "string" || !CSS_VAR_RE.test(tw.var)) {
            errors.push(`${p}.var：必须是合法的 CSS 变量名（以 -- 开头）`);
          }
          if (!Array.isArray(tw.options) || tw.options.length === 0) {
            errors.push(`${p}.options：必须是非空数组`);
          } else {
            const optValues = new Set();
            tw.options.forEach((opt, oi) => {
              if (!opt || typeof opt !== "object") {
                errors.push(`${p}.options[${oi}]：必须是对象`);
                return;
              }
              if (typeof opt.label !== "string" || !opt.label.trim()) {
                errors.push(`${p}.options[${oi}].label：必须是非空字符串`);
              }
              if (typeof opt.value !== "string" || !opt.value.trim()) {
                errors.push(`${p}.options[${oi}].value：必须是非空字符串`);
              } else {
                optValues.add(opt.value);
              }
            });
            if (typeof tw.value !== "string" || !optValues.has(tw.value)) {
              errors.push(`${p}.value：当前值必须是 options 中的某一项 value`);
            }
          }
          normalizedTweaks.push({
            id: tw.id,
            label: tw.label,
            type: "select",
            var: tw.var,
            options: tw.options,
            value: tw.value,
          });
        } else if (tw.type === "toggle") {
          if (typeof tw.attr !== "string" || !HTML_ATTR_RE.test(tw.attr)) {
            errors.push(`${p}.attr：必须是合法的 HTML 属性名（例如 data-grain）`);
          }
          if (typeof tw.on !== "string" || typeof tw.off !== "string") {
            errors.push(`${p}.on / ${p}.off：必须是字符串`);
          } else if (tw.on === tw.off) {
            errors.push(`${p}.on / ${p}.off：不能相同`);
          }
          if (tw.value !== tw.on && tw.value !== tw.off) {
            errors.push(`${p}.value：必须是 on（${tw.on}）或 off（${tw.off}）之一`);
          }
          normalizedTweaks.push({
            id: tw.id,
            label: tw.label,
            type: "toggle",
            attr: tw.attr,
            on: tw.on,
            off: tw.off,
            value: tw.value,
          });
        }
      });
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors, projectDir };
  }

  const manifest = {
    title: raw.title.trim(),
    surface: raw.surface,
    theme: raw.theme.trim(),
    brief: raw.brief ?? null,
    screens: normalizedScreens,
    tweaks: normalizedTweaks,
  };

  return { ok: true, manifest, projectDir, manifestPath };
}

/**
 * 将本地二进制文件编码为 data URI。
 */
function fileToDataUri(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME_MAP[ext] || "application/octet-stream";
  const buf = fs.readFileSync(filePath);
  return `data:${mime};base64,${buf.toString("base64")}`;
}

/**
 * 内联 CSS 中的本地 @import 与 url(...)。
 */
function inlineCssContent(cssText, cssDir, projectDir, warnings, visited = new Set()) {
  // 1. 处理本地 @import
  let out = cssText.replace(
    /@import\s+(?:url\(\s*(['"]?)([^'")]+)\1\s*\)|(['"])([^'"]+)\3)([^;]*);/gi,
    (full, _q1, u1, _q2, u2, media) => {
      const ref = (u1 || u2 || "").trim();
      if (isExternalOrSpecialRef(ref)) {
        return full;
      }
      const res = resolveSafeLocalFile(projectDir, cssDir, ref);
      if (res.status === "out-of-bounds") {
        warnings.push(`CSS @import 路径越界已跳过：${ref}`);
        return `/* skipped out-of-bounds import: ${ref} */`;
      }
      if (res.status !== "ok") {
        warnings.push(`CSS @import 文件不存在已跳过：${ref}`);
        return `/* skipped missing import: ${ref} */`;
      }
      const key = pathKey(res.filePath);
      if (visited.has(key)) {
        return `/* skipped cyclic import: ${ref} */`;
      }
      visited.add(key);
      const importedCss = fs.readFileSync(res.filePath, "utf8");
      const inlined = inlineCssContent(
        importedCss,
        path.dirname(res.filePath),
        projectDir,
        warnings,
        visited
      );
      const mediaText = (media || "").trim();
      return mediaText ? `@media ${mediaText} {\n${inlined}\n}` : inlined;
    }
  );

  // 2. 处理本地 url(...)（区分双引号、单引号与无引号，避免误匹配 data:image/svg+xml 内部的 url(%23id)）
  out = out.replace(
    /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)'"\s]+))\s*\)/gi,
    (full, dQuoted, sQuoted, bare) => {
      const ref = (dQuoted ?? sQuoted ?? bare ?? "").trim();
      if (isExternalOrSpecialRef(ref)) {
        return full;
      }
      const res = resolveSafeLocalFile(projectDir, cssDir, ref);
      if (res.status === "out-of-bounds") {
        warnings.push(`CSS url() 路径越界已跳过：${ref}`);
        return 'url("")';
      }
      if (res.status !== "ok") {
        warnings.push(`CSS url() 文件不存在已跳过：${ref}`);
        return 'url("")';
      }
      return `url("${fileToDataUri(res.filePath)}")`;
    }
  );

  return out;
}

/**
 * 解析 HTML 标签属性（简化版，支持双引号、单引号与无引号值）。
 */
function parseTagAttrs(attrStr) {
  const attrs = [];
  const re = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let m;
  while ((m = re.exec(attrStr)) !== null) {
    attrs.push({
      name: m[1],
      lower: m[1].toLowerCase(),
      value: m[2] ?? m[3] ?? m[4] ?? null,
    });
  }
  return attrs;
}

/**
 * 读取屏幕 HTML 并将项目目录内的本地样式、脚本、图片内联为单文档。
 */
export function inlineScreenHtml(projectDir, screenFile) {
  const warnings = [];
  const resolved = resolveSafeLocalFile(projectDir, projectDir, screenFile);
  if (resolved.status !== "ok") {
    warnings.push(`屏幕文件不可读取：${screenFile}`);
    return { html: "", warnings };
  }

  const screenPath = resolved.filePath;
  const screenDir = path.dirname(screenPath);
  let html = fs.readFileSync(screenPath, "utf8");

  // 1. 内联 <link rel="stylesheet" href="本地">
  html = html.replace(/<link\b([^>]*?)\/?>/gi, (full, attrStr) => {
    const attrs = parseTagAttrs(attrStr);
    const rel = attrs.find((a) => a.lower === "rel")?.value?.toLowerCase() || "";
    const href = attrs.find((a) => a.lower === "href")?.value;
    if (!rel.split(/\s+/).includes("stylesheet") || !href) {
      return full;
    }
    if (isExternalOrSpecialRef(href)) {
      return full;
    }
    const res = resolveSafeLocalFile(projectDir, screenDir, href);
    if (res.status === "out-of-bounds") {
      warnings.push(`样式表路径越界已跳过：${href}`);
      return `<!-- skipped out-of-bounds stylesheet: ${href} -->`;
    }
    if (res.status !== "ok") {
      warnings.push(`样式表不存在已跳过：${href}`);
      return `<!-- skipped missing stylesheet: ${href} -->`;
    }
    const css = fs.readFileSync(res.filePath, "utf8");
    const inlined = inlineCssContent(
      css,
      path.dirname(res.filePath),
      projectDir,
      warnings,
      new Set([pathKey(res.filePath)])
    );
    const safeCss = inlined.replace(/<\/style/gi, "<\\/style");
    return `<style data-inlined-from="${href.replace(/"/g, "&quot;")}">\n${safeCss}\n</style>`;
  });

  // 2. 内联 <style> 块里的本地 url() / @import
  html = html.replace(/<style\b([^>]*)>([\s\S]*?)<\/style>/gi, (full, attrStr, body) => {
    const inlined = inlineCssContent(body, screenDir, projectDir, warnings);
    return `<style${attrStr}>${inlined}</style>`;
  });

  // 3. 内联 <script src="本地"></script>（保留 type 等属性）
  html = html.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, (full, attrStr, body) => {
    const attrs = parseTagAttrs(attrStr);
    const srcAttr = attrs.find((a) => a.lower === "src");
    if (!srcAttr || !srcAttr.value) {
      return full;
    }
    const src = srcAttr.value;
    if (isExternalOrSpecialRef(src)) {
      return full;
    }
    const res = resolveSafeLocalFile(projectDir, screenDir, src);
    if (res.status === "out-of-bounds") {
      warnings.push(`脚本路径越界已跳过：${src}`);
      return `<!-- skipped out-of-bounds script: ${src} -->`;
    }
    if (res.status !== "ok") {
      warnings.push(`脚本不存在已跳过：${src}`);
      return `<!-- skipped missing script: ${src} -->`;
    }
    const js = fs.readFileSync(res.filePath, "utf8").replace(/<\/script/gi, "<\\/script");
    const keptAttrs = attrs
      .filter((a) => a.lower !== "src")
      .map((a) => (a.value === null ? a.name : `${a.name}="${a.value.replace(/"/g, "&quot;")}"`))
      .join(" ");
    const open = keptAttrs ? `<script ${keptAttrs}>` : "<script>";
    return `${open}\n${js}\n</script>`;
  });

  // 4. 内联 <img> / <source> / <video> 的本地 src / poster 属性
  html = html.replace(
    /<(img|source|video)\b([^>]*?)(\/?)>/gi,
    (full, tag, attrStr, selfClose) => {
      const replacedAttrs = attrStr.replace(
        /\b(src|poster)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi,
        (attrMatch, attrName, v1, v2) => {
          const ref = (v1 ?? v2 ?? "").trim();
          if (isExternalOrSpecialRef(ref)) {
            return attrMatch;
          }
          const res = resolveSafeLocalFile(projectDir, screenDir, ref);
          if (res.status === "out-of-bounds") {
            warnings.push(`媒体路径越界已跳过：${ref}`);
            return `data-skipped-${attrName}="${ref.replace(/"/g, "&quot;")}"`;
          }
          if (res.status !== "ok") {
            warnings.push(`媒体文件不存在已跳过：${ref}`);
            return `data-skipped-${attrName}="${ref.replace(/"/g, "&quot;")}"`;
          }
          return `${attrName}="${fileToDataUri(res.filePath)}"`;
        }
      );
      return `<${tag}${replacedAttrs}${selfClose}>`;
    }
  );

  // 5. 内联元素 style="..." 属性中的本地 url(...)
  html = html.replace(/\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/gi, (full, v1, v2) => {
    const rawStyle = v1 ?? v2 ?? "";
    if (!/url\s*\(/i.test(rawStyle)) {
      return full;
    }
    const inlined = inlineCssContent(rawStyle, screenDir, projectDir, warnings);
    return `style="${inlined.replace(/"/g, "&quot;")}"`;
  });

  return { html, warnings };
}

/**
 * 加载完整项目：校验 manifest 并内联所有屏幕。
 */
export function loadProjectBundle(projectInput) {
  const checked = loadAndValidateManifest(projectInput);
  if (!checked.ok) {
    return checked;
  }
  const { manifest, projectDir } = checked;
  const screens = [];
  const warnings = [];
  for (const sc of manifest.screens) {
    const res = inlineScreenHtml(projectDir, sc.file);
    screens.push({ file: sc.file, name: sc.name, html: res.html });
    for (const w of res.warnings) {
      warnings.push(`[${sc.file}] ${w}`);
    }
  }
  return { ok: true, project: projectDir, manifest, screens, warnings };
}

/**
 * 保存调节项的新值到 design.json（不改动任何 HTML 文件）。
 */
export function saveProjectTweaks(projectInput, values) {
  const checked = loadAndValidateManifest(projectInput);
  if (!checked.ok) {
    return checked;
  }
  if (!values || typeof values !== "object" || Array.isArray(values)) {
    return { ok: false, errors: ["values：必须是调节项 id 到新值的键值对象"] };
  }

  const { manifest, projectDir, manifestPath } = checked;
  const tweakMap = new Map(manifest.tweaks.map((t) => [t.id, t]));
  const errors = [];
  const nextValues = new Map();

  for (const [id, newVal] of Object.entries(values)) {
    const tw = tweakMap.get(id);
    if (!tw) {
      errors.push(`values.${id}：不存在对应的调节项`);
      continue;
    }
    if (tw.type === "range") {
      if (typeof newVal !== "number" || !Number.isFinite(newVal)) {
        errors.push(`values.${id}：必须是有限数字`);
      } else if (newVal < tw.min || newVal > tw.max) {
        errors.push(`values.${id}：数值 ${newVal} 超出允许范围 [${tw.min}, ${tw.max}]`);
      } else {
        nextValues.set(id, newVal);
      }
    } else if (tw.type === "color") {
      if (!isValidColorValue(newVal)) {
        errors.push(`values.${id}：必须是合法的颜色值`);
      } else {
        nextValues.set(id, newVal.trim());
      }
    } else if (tw.type === "select") {
      const valid = tw.options.some((o) => o.value === newVal);
      if (typeof newVal !== "string" || !valid) {
        errors.push(`values.${id}：取值不在允许的选项列表中`);
      } else {
        nextValues.set(id, newVal);
      }
    } else if (tw.type === "toggle") {
      if (newVal !== tw.on && newVal !== tw.off) {
        errors.push(`values.${id}：必须是 ${tw.on} 或 ${tw.off}`);
      } else {
        nextValues.set(id, newVal);
      }
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  // 读取原始 JSON 保留潜在的键顺序，但仅修改 tweaks 对应项的 value
  const rawObj = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  if (Array.isArray(rawObj.tweaks)) {
    for (const tw of rawObj.tweaks) {
      if (tw && typeof tw.id === "string" && nextValues.has(tw.id)) {
        tw.value = nextValues.get(tw.id);
      }
    }
  }

  writeFileAtomic(manifestPath, `${JSON.stringify(rawObj, null, 2)}\n`);

  const updated = loadAndValidateManifest(projectDir);
  if (!updated.ok) {
    return updated;
  }
  return { ok: true, project: projectDir, manifest: updated.manifest };
}

/**
 * 读取最近项目列表（最多 10 条）。
 */
export function loadRecentProjects(dataDir) {
  const recentPath = path.join(dataDir, "recent.json");
  if (!fs.existsSync(recentPath)) {
    return [];
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(recentPath, "utf8"));
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item.project === "string")
      .slice(0, 10);
  } catch {
    return [];
  }
}

/**
 * 将项目记录到最近列表顶部并原子写盘（最多保留 10 条）。
 */
export function recordRecentProject(dataDir, projectDir, manifest) {
  const existing = loadRecentProjects(dataDir);
  const key = pathKey(projectDir);
  const entry = {
    project: projectDir,
    title: manifest.title,
    surface: manifest.surface,
    theme: manifest.theme,
    updated: new Date().toISOString(),
  };
  const next = [entry, ...existing.filter((item) => pathKey(item.project) !== key)].slice(
    0,
    10
  );
  const recentPath = path.join(dataDir, "recent.json");
  writeFileAtomic(recentPath, `${JSON.stringify(next, null, 2)}\n`);
  return next;
}

const VALID_ANNOTATION_CARRIERS = new Set(["img", "svg", "canvas", "css", "element"]);

function feedbackStorePath(dataDir) {
  return path.join(dataDir, "feedback.json");
}

function loadFeedbackMap(dataDir) {
  const filePath = feedbackStorePath(dataDir);
  if (!fs.existsSync(filePath)) return {};
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

/**
 * 格式化多条设计批注为统一可读的 [Design Review] 文本，便于直接粘贴或经工具返回给 Agent。
 */
export function formatFeedbackText(projectDir, annotations) {
  const list = Array.isArray(annotations) ? annotations : [];
  const lines = list.map((item, idx) => {
    const screenFile = item.screenFile || item.screen?.file || "index.html";
    const kind = item.kind || "元素";
    const carrier = item.carrier && item.carrier !== "element" ? `/${item.carrier}` : "";
    const selector = item.selector || "element";
    const snippetPart = item.snippet ? `（"${item.snippet}"）` : "";
    return `${idx + 1}. [屏幕 ${screenFile} · ${kind}${carrier} ${selector}${snippetPart}]：${item.comment}`;
  });
  return `[设计评论] 项目 ${projectDir} · 共 ${list.length} 条修改意见：\n${lines.join("\n")}`;
}

/**
 * 校验并持久化用户在画布侧边栏提交的批注（供不支持直发消息的 Agent 通过 read_feedback 读取）。
 */
export function saveProjectFeedback(dataDir, projectInput, annotations) {
  const checked = loadAndValidateManifest(projectInput);
  if (!checked.ok) {
    return checked;
  }
  if (!Array.isArray(annotations) || annotations.length === 0) {
    return { ok: false, errors: ["annotations：必须是非空数组"] };
  }
  if (annotations.length > 50) {
    return { ok: false, errors: ["annotations：单次最多提交 50 条批注"] };
  }

  const normalized = [];
  const errors = [];
  annotations.forEach((item, idx) => {
    const p = `annotations[${idx}]`;
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      errors.push(`${p}：必须是对象`);
      return;
    }
    const comment = typeof item.comment === "string" ? item.comment.trim() : "";
    if (!comment) {
      errors.push(`${p}.comment：不能为空`);
      return;
    }
    const screenFile =
      typeof item.screenFile === "string" && item.screenFile.trim()
        ? item.screenFile.trim()
        : typeof item.screen?.file === "string" && item.screen.file.trim()
          ? item.screen.file.trim()
          : checked.manifest.screens[0]?.file || "index.html";
    const screenName =
      typeof item.screenName === "string" && item.screenName.trim()
        ? item.screenName.trim()
        : typeof item.screen?.name === "string" && item.screen.name.trim()
          ? item.screen.name.trim()
          : screenFile;
    const kind = typeof item.kind === "string" && item.kind.trim() ? item.kind.trim().slice(0, 24) : "区块";
    const carrierRaw = typeof item.carrier === "string" ? item.carrier.trim().toLowerCase() : "element";
    const carrier = VALID_ANNOTATION_CARRIERS.has(carrierRaw) ? carrierRaw : "element";
    const selector =
      typeof item.selector === "string" && item.selector.trim()
        ? item.selector.trim().slice(0, 200)
        : "element";
    const snippet =
      typeof item.snippet === "string" ? item.snippet.trim().slice(0, 120) : "";

    normalized.push({
      screenFile,
      screenName,
      kind,
      carrier,
      selector,
      snippet,
      comment: comment.slice(0, 2000),
    });
  });

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const key = pathKey(checked.projectDir);
  const store = loadFeedbackMap(dataDir);
  const existing = Array.isArray(store[key]?.annotations) ? store[key].annotations : [];
  const merged = [...existing, ...normalized].slice(-50);
  const record = {
    project: checked.projectDir,
    title: checked.manifest.title,
    updated: new Date().toISOString(),
    annotations: merged,
  };
  store[key] = record;
  writeFileAtomic(feedbackStorePath(dataDir), `${JSON.stringify(store, null, 2)}\n`);

  return {
    ok: true,
    project: checked.projectDir,
    count: merged.length,
    submitted: normalized.length,
    updated: record.updated,
    text: formatFeedbackText(checked.projectDir, normalized),
    annotations: merged,
  };
}

/**
 * 读取指定项目的待处理批注；clear=true 时在读取后原子清空队列。
 */
export function readProjectFeedback(dataDir, projectInput, { clear = false } = {}) {
  const checked = loadAndValidateManifest(projectInput);
  if (!checked.ok) {
    return checked;
  }
  const key = pathKey(checked.projectDir);
  const store = loadFeedbackMap(dataDir);
  const entry = store[key];
  const annotations = Array.isArray(entry?.annotations) ? entry.annotations : [];
  const updated = entry?.updated || null;

  if (clear && entry) {
    delete store[key];
    writeFileAtomic(feedbackStorePath(dataDir), `${JSON.stringify(store, null, 2)}\n`);
  }

  return {
    ok: true,
    project: checked.projectDir,
    manifest: checked.manifest,
    updated,
    annotations,
    text: annotations.length > 0 ? formatFeedbackText(checked.projectDir, annotations) : "",
  };
}

/**
 * 统计指定项目的待处理批注数量（不修改队列）。
 */
export function countPendingFeedback(dataDir, projectInput) {
  if (!projectInput) return 0;
  const key = pathKey(projectInput);
  const store = loadFeedbackMap(dataDir);
  const list = store[key]?.annotations;
  return Array.isArray(list) ? list.length : 0;
}
