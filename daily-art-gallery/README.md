# Daily Gallery（`daily-art-gallery`）

为 **Antigravity** 打造的每日轮换公有领域艺术画廊主题 + 左侧栏 **MCP App**：收录 **30 幅** 权威博物馆 **Public Domain / CC0** 横幅名画，配套**深色暖炭黑 + 随画作微调低饱和强调色**（全部 30 套色板通过 WCAG AA 对比度校验），同时提供侧边栏画廊界面用于预览、切图与实时调节对话区背景透明度。

- **平台**：Antigravity（含左侧栏 MCP App 入口，需要 Node.js >= 20；自动定时轮换脚本面向 Windows PowerShell 5.1 / 7）
- **版本**：`1.0.0`
- **局限**：仅适用于 Antigravity（不兼容 Claude Code，未实测其他客户端）；macOS / Linux 可直接点左侧栏切换，如需每日自动轮换请自行用 `cron` / `launchd` 调用或改写 `scripts/rotate.ps1`。

## 安装

将本目录复制到 Antigravity 全局插件目录即可（`dist/` 已预构建，无需 `npm install`）：

```powershell
# Windows PowerShell
Copy-Item -Recurse -Force ".\daily-art-gallery" "$env:USERPROFILE\.gemini\config\plugins\daily-art-gallery"
```

```bash
# macOS / Linux（仅主题与左侧栏画廊；定时脚本为 Windows PowerShell）
cp -R ./daily-art-gallery ~/.gemini/config/plugins/daily-art-gallery
```

安装后：
1. 在 Antigravity 中打开 **Plugins → Daily Gallery → Themes → Daily Gallery → Apply** 启用主题（插件不会替你强行切换当前主题）。
2. 新建对话（Home）或进入聊天即可看到当日名画（默认 **#01《星月夜》**，对话区透明度 `40%`）。
3. 随时可在 **Settings > Appearance > Preset** 切换回其他主题或 `Default`。

## 左侧栏画廊用法

点击左侧栏 **`Daily Gallery`** 即可全屏打开画廊面板（若刚安装未显示，刷新界面或重启一次 Antigravity）：

- **Home Fade / Full Painting** 预览切换（模拟 Antigravity Home 页真实垂直渐隐遮罩）。
- **Chat Opacity** 实时滑块（`0%–100%`，步长 `2%`，默认 `40%`）：拖动即保存至 `assets/state.json`，拉至 `0%`（`Off`）会移除 `wallpapers.chat` 字段以保持主题 schema 合规。
- **流派筛选**、**键盘 `← / →` 翻画**（聚焦滑块时用于微调透明度）、点击任意画作立即热刷新主题，一键 **`Today (Auto)`** 恢复按日期轮换。

## 每日自动轮换（Windows 计划任务，可选）

使用 PowerShell 注册用户级任务（每天 `06:00` 及登录时静默运行，零 Token 消耗，无需管理员权限）：

```powershell
$taskName   = 'AntigravityDailyArtRotate'
$scriptPath = "$env:USERPROFILE\.gemini\config\plugins\daily-art-gallery\scripts\rotate.ps1"
$action     = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$scriptPath`""
$daily      = New-ScheduledTaskTrigger -Daily -At '06:00'
$logon      = New-ScheduledTaskTrigger -AtLogOn -User ([System.Security.Principal.WindowsIdentity]::GetCurrent().Name)
$settings   = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 2)
$principal  = New-ScheduledTaskPrincipal -UserId ([System.Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName $taskName -Action $action -Trigger @($daily, $logon) -Settings $settings -Principal $principal -Force
```

移除任务：

```powershell
Unregister-ScheduledTask -TaskName 'AntigravityDailyArtRotate' -Confirm:$false
```

## 手动控制命令

```powershell
$s = "$env:USERPROFILE\.gemini\config\plugins\daily-art-gallery\scripts\rotate.ps1"
powershell -NoProfile -ExecutionPolicy Bypass -File $s -Next     # 顺延一幅
powershell -NoProfile -ExecutionPolicy Bypass -File $s -Prev     # 回退一幅
powershell -NoProfile -ExecutionPolicy Bypass -File $s -Index 2  # 跳转编号（0..29）
powershell -NoProfile -ExecutionPolicy Bypass -File $s -Reset    # 恢复按日期轮换
powershell -NoProfile -ExecutionPolicy Bypass -File $s -DryRun   # 仅预览不写盘
```

## 从源码构建

修改 `src/` 后重新打包（产出自包含的 `dist/server.mjs` 与 `dist/app.html`）：

```bash
npm install
npm run build
```

## 许可与第三方来源声明

- **代码、脚本与主题配置**：MIT License，详见 [LICENSE](./LICENSE)。
- **30 幅画作**：均来自公开的 **Public Domain / CC0** 馆藏（Wikimedia Commons 与 Cleveland Museum of Art Open Access），随包内嵌仅供满足 Antigravity 主题插件「禁止外链图片、仅支持本地相对文件」的规范要求，不含任何私人收藏或受版权保护的现代作品。

| 日期序 | 作品 | 画家 · 年份 | 来源与授权 |
|---|---|---|---|
| 01 | 星月夜 *The Starry Night* | Vincent van Gogh · 1889 | Wikimedia Commons (Public domain) |
| 02 | 日出·印象 *Impression, Sunrise* | Claude Monet · 1872 | Wikimedia Commons (Public domain) |
| 03 | 极光 *Aurora Borealis* | Frederic E. Church · 1865 | Wikimedia Commons (Public domain) |
| 04 | 神奈川冲浪里 *Under the Wave off Kanagawa* | 葛饰北斋 · c.1831 | Wikimedia Commons (Public domain) |
| 05 | 海边月升 *Moonrise by the Sea* | Caspar David Friedrich · 1822 | Wikimedia Commons (Public domain) |
| 06 | 开花的杏树 *Almond Blossom* | Vincent van Gogh · 1890 | Wikimedia Commons (Public domain) |
| 07 | 议会大厦火灾 *The Burning of the Houses of Lords and Commons* | J. M. W. Turner · 1835 | Cleveland Museum of Art #122351 (CC0) |
| 08 | 睡莲（百子莲） *Water Lilies (Agapanthus)* | Claude Monet · c.1915–26 | Cleveland Museum of Art #136510 (CC0) |
| 09 | 内华达山脉之间 *Among the Sierra Nevada, California* | Albert Bierstadt · 1868 | Wikimedia Commons (Public domain) |
| 10 | 罗纳河上的星夜 *Starry Night Over the Rhône* | Vincent van Gogh · 1888 | Wikimedia Commons (Public domain) |
| 11 | 筑后川之暮 *Evening on the Chikugo River* | 吉田博 · 1927 | Cleveland Museum of Art #112467 (CC0) |
| 12 | 荒野暮色 *Twilight in the Wilderness* | Frederic E. Church · 1860 | Cleveland Museum of Art #141639 (CC0) |
| 13 | 普尔维尔的退潮 *Low Tide at Pourville, near Dieppe* | Claude Monet · 1882 | Cleveland Museum of Art #125234 (CC0) |
| 14 | 鸢尾花 *Irises* | Vincent van Gogh · 1889 | Wikimedia Commons (Public domain) |
| 15 | 午夜维苏威火山 *Mount Vesuvius at Midnight* | Albert Bierstadt · 1868 | Cleveland Museum of Art #127224 (CC0) |
| 16 | 黄昏的圣乔治马焦雷岛 *San Giorgio Maggiore at Dusk* | Claude Monet · 1908–12 | Wikimedia Commons (Public domain) |
| 17 | 橡树林中的修道院 *The Abbey in the Oakwood* | Caspar David Friedrich · 1809–10 | Wikimedia Commons (Public domain) |
| 18 | 麦田与柏树 *Wheat Field with Cypresses* | Vincent van Gogh · 1889 | Wikimedia Commons (Public domain) |
| 19 | 第九朵浪 *The Ninth Wave* | Ivan Aivazovsky · 1850 | Wikimedia Commons (Public domain) |
| 20 | 夜色中的蒙马特大道 *Boulevard Montmartre at Night* | Camille Pissarro · 1897 | Wikimedia Commons (Public domain) |
| 21 | 斯塔尔国王峰·优胜美地 *Mount Starr King, Yosemite* | Albert Bierstadt · 1866 | Cleveland Museum of Art #172815 (CC0) |
| 22 | 雷云下的麦田 *Wheatfield under Thunderclouds* | Vincent van Gogh · 1890 | Wikimedia Commons (Public domain) |
| 23 | 埃特勒塔的日落 *Étretat, Sunset* | Claude Monet · 1883 | Wikimedia Commons (Public domain) |
| 24 | 海上渔民 *Fishermen at Sea* | J. M. W. Turner · 1796 | Wikimedia Commons (Public domain) |
| 25 | 昂蒂布的园丁之家 *Gardener's House at Antibes* | Claude Monet · 1888 | Cleveland Museum of Art #95272 (CC0) |
| 26 | 雪山修道院 *The Monastery of San Pedro* | Frederic E. Church · 1879 | Cleveland Museum of Art #173180 (CC0) |
| 27 | 冷杉与风暴云 *Fir Trees and Storm Clouds* | Albert Bierstadt · c.1870 | Cleveland Museum of Art #150968 (CC0) |
| 28 | 圣雷米的悬铃木 *The Large Plane Trees* | Vincent van Gogh · 1889 | Cleveland Museum of Art #125249 (CC0) |
| 29 | 玛勃女王的洞穴 *Queen Mab's Cave* | J. M. W. Turner · after 1846 | Cleveland Museum of Art #95263 (CC0) |
| 30 | 阿尔班山脉的风暴将至 *Approaching Storm from the Alban Hills* | George Inness · 1871 | Cleveland Museum of Art #109249 (CC0) |
