# 动效速查（只用所选主题那一行）

| 主题 | 触发方式 | 入场 | 时长 / 曲线 | 错峰 | 特色动作 | 明确不做 |
|---|---|---|---|---|---|---|
| apple | 滚动进度 + 交互触发（点击/切页/拉起） | 连续插值与阻尼浮现（Large Title 收缩、Sheet 上滑） | 320–420ms `cubic-bezier(0.22,1,0.36,1)` / 弹簧 `cubic-bezier(0.32,0.72,0,1)` | 默认无，局部微错峰 ≤ 40ms | 悬浮 Liquid Glass 透镜滑块、Large Title 连续收缩进毛玻璃顶栏、底部 Scroll Edge 渐隐、主视觉/Sheet 阻尼缩放 | M3 Pill 指示器、圆形↔方圆主钮形变、波浪进度条、硬切角、页面级视差 |
| material | 交互触发 + 滚动阈值 + 五档断点流转 | 表面层级切换与容器形变（不堆浮夸入场） | 280–450ms `cubic-bezier(0.2,0,0,1)` / Expressive 弹簧 `cubic-bezier(0.34,1.35,0.64,1)` | 列表项 ≤ 35ms | 实色顶栏 `surface→surface-container` 切换、Pill Indicator 弹性展开、主按钮圆形↔柔方圆角 Shape Morphing、Tonal Ripple 涟漪、18 角色 HCT 动态色阶过渡（Wavy Progress 仅限真实连续进度） | `backdrop-filter` 毛玻璃模糊、硬 1px 网格切块、视差、贴底死板通栏 |
| editorial | 进入视口一次（-8%） | 淡入 + 上移 14px | 900ms `ease`；插画 1200ms 只淡入 | 默认无，最多 3 级 × 90ms | — | 视差、粒子、发光 |
| terminal | 滚动进度驱动 + 进入视口 | 按词淡入 + 上移 20px | 900ms `cubic-bezier(.19,1,.22,1)` | 词间 40ms；Logo 40ms | 打字机 + 青柠光标、逐字擦色（灰→青柠→墨）、钉住双栏激活块、SVG 路径画出、场景分层擦洗、网格视差 | 自动播放、弹跳、发光 |
| toon | 滚动进度（3D 舞台）+ 进入视口一次（-10%） | 轻弹出：上移 18px + scale .94→1 | 520ms `cubic-bezier(.34,1.45,.64,1)` | 组内 90ms | 钉住 300vh 转动 3D 主体（软跟随 .08）、打字机对话 38ms/字、角色漂浮 5–6s、按钮压进阴影带 | 渐变/模糊阴影、偏移硬投影、发光、快速大弹跳 |
