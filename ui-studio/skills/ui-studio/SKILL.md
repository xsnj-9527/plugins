---
name: ui-studio
description: Entry point of the UI Studio design plugin. Use FIRST whenever building or restyling any web UI, landing page, app demo, portfolio, dashboard or component, or when the user asks for a good-looking / 有设计感 / 高级 front-end. Picks exactly one of seven isolated themes (editorial, showcase, gallery, reader, zine, terminal, toon), then hands off to that theme's skill. Prevents mixing styles.
---

# UI Studio · 选主题、只用一个

UI Studio 是一组**互相隔离**的前端视觉系统。每个主题都包含完整的：版式 · 字体 · 配色 · 图像风格 · 组件 · 滚动动效 · 反模式 · 交付检查，以及可直接运行的 `tokens.css` / `motion.js` / `demo.html`。

## 1. 主题目录

| 主题 | 灵感来源 | 一句话气质 | 版式 | 图像 | 入场动效 | 适合 |
|---|---|---|---|---|---|---|
| `theme-editorial` | Claude / 纸质杂志 | 印在米白纸上的杂志 | 不对称编辑网格、细线分格 | 艺术插画（七种画法） | 静静浮现：淡入 + 上移 14px，900ms | 个人主页、AI 工具介绍、文化/阅读 |
| `theme-showcase` | apple.com/iphone | 安静明亮的展厅 | 980px 容器、白灰交替长带、大圆角卡片 | 产品渲染 + 同色系柔渐变 | 短距离慢收尾：上移 32px，标题先、卡片后 | 产品发布、硬件/App 展示、价目 |
| `theme-gallery` | floema.com | 大开本品牌画册 | 全幅 100vh 面板、左侧编号轨 | 阴天低饱和纪实摄影 + 线框图 | 平滑滚动、钉住叠放、逐行遮罩升起 | 品牌故事、作品集、建筑/设计工作室 |
| `theme-reader` | readwise.io | 被认真划过重点的书 | 单栏居中、左右交错功能行、大圆角彩色面板 | 产品截图 + 漂浮摘录卡 + 荧光笔 | 从容上浮 + 左到右错峰 + 缓慢漂浮 | 阅读/笔记/学习/效率类 SaaS |
| `theme-zine` | gumroad.com | 创作者自印小报 | 760px 窄栏、不等宽 bento | 黑粗描边手绘 + 贴纸 | 不做滚动入场；跑马灯、贴纸晃动、按钮双层硬投影 | 创作者工具、独立产品、社区、市集 |
| `theme-terminal` | terminal-industries.com | 会动的工程图纸 | 黑色大场面 ↔ 白色网格纸、切角转场、钉住双栏 | 3D 渲染 + 线框/点云 X 光 | 打字机光标、逐字擦色、滚动驱动 | B2B、基础设施、AI、数据、开发者产品 |
| `theme-toon` | messenger.abeto.co | 会转动的动画截帧 | 全屏 3D 舞台钉住（主体不限：产品/角色/小场景/星球）+ 米灰纸内容区 | 赛璐璐 3D / cel SVG：平涂 + 一档硬阴影 + 暖炭描边 | 滚动转星球、轻弹出（小过冲）、打字机对话 | 游戏感、治愈、童趣、绘本、插画感产品 |

## 2. 怎么选

1. **用户点名了主题或参考网站** → 直接用对应主题（"像苹果官网"=showcase，"像 Floema"=gallery，"像 Readwise"=reader，"像 Gumroad"=zine，"像 Terminal"=terminal，"卡通渲染/赛璐璐/Toon/像 Abeto"=toon，"温暖/Claude 风/杂志感"=editorial）。
2. **没点名** → 根据内容判断，给用户**一个推荐 + 一个备选**，用一句话说明理由，等用户确认；用户说"你定"就用推荐。
   - 有实物产品、要卖货 → showcase
   - 有好照片、讲品牌/作品 → gallery
   - 软件产品、温和友好 → reader
   - 面向创作者、要活泼 → zine
   - 技术/B2B、要显得专业精密 → terminal
   - 个人表达、艺术感、文档 → editorial
   - 游戏感、治愈、童趣、想要卡通渲染的 3D 主角 → toon
3. 用户的通用偏好（衬线、不要蓝紫/霓虹/玻璃）：在不破坏所选主题身份的前提下遵守——各主题文件里已经按这个偏好调过默认值（例如 showcase 默认不用苹果蓝、terminal 青柠不发光）。

## 3. 隔离铁律（最重要）

- **一个页面 = 一个主题。** 只加载被选中主题的 `tokens.css` 和 `motion.js`。
- 不要把 A 主题的字体、配色、图像风格、组件或动效搬进 B 主题。常见错误：
  - 在 zine 里加滚动淡入上浮（zine 的动效在循环里，不在滚动里）
  - 在 showcase 里加插画或钉住滚动
  - 在 reader 里用无衬线大标题或硬投影
  - 在 gallery 里用衬线或粗体
  - 在 terminal 里用圆润手绘插画
  - 在 editorial 里用大圆角卡片和阴影
  - 在 toon 里用偏移硬投影（zine 的）或滚动淡入上浮；在 zine 里用 cel 阴影带
- 想要"融合风格"时：先跟用户说明会稀释风格，建议选一个主题为主；用户坚持时，以一个主题为骨架，另一个只借**颜色**，且在交付说明里写明。
- 多页面网站：全站同一主题。

## 4. 工作流程

1. 选主题（见第 2 节），然后**加载该主题的 skill**（如 `/theme-gallery`）通读一遍。
2. 以该主题的 `assets/demo.html` 为骨架开始，复制 `tokens.css` 与 `motion.js` 到项目里。
3. 按主题文件第 3 节准备图像：用生图工具按给定提示词生成，或按"没有工具时"的替代方案；**不要留灰色占位**。
4. 写内容：按主题的文字量要求（showcase/reader/zine/gallery 都偏少字；editorial 少字；terminal 短句 + mono 标签）。
5. 跑主题文件末尾的交付检查，再跑下面的通用检查。

## 5. 通用检查（所有主题）

- [ ] 只引用了一个主题的 tokens.css / motion.js
- [ ] `prefers-reduced-motion: reduce` 下：无位移动画、文字完整可见
- [ ] 375px 宽无横向滚动；钉住/全幅段落在移动端合理降级
- [ ] 正文对比度 ≥ 4.5:1；所有按钮可键盘聚焦且有可见焦点
- [ ] 图片有 alt；装饰性 SVG 带 `aria-hidden`
- [ ] 第三方脚本（Lenis、three.js、Lottie）只在该主题需要时引入

## 附件

- `references/motion-cheatsheet.md`：七个主题的动效参数速查表（便于对比，避免串用）。
