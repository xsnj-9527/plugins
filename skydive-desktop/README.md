# Skydive MCP（Windows 桌面操控）

对标 OpenAI Skydive / OpenSky 的 **Windows 本地 MCP Server**，专为 **OpenCode (Rune)** 适配（标准 MCP stdio，也可给 Codex 等复用）。

- 全程简体中文工具描述与返回
- 随 OpenCode 按需启停，**绝不注册开机自启**
- 截屏 + UI Automation + 键鼠（高分屏 DPI）+ 屏幕标注 + 安全拦截
- v0.2（P0 优化）：常驻采集、默认 JPEG 1280×720、区域裁剪与未变化省略图、组合动作/等待工具、UI 快照缓存与并行采集、输入可靠性修复（扩展键/滚轮/SendInput）
- v0.3（P1/P2）：本地流式 Sidecar（持续抓屏 + 动作/确认协议 + 语音入口）+ 置顶悬浮气泡（全局 Ctrl+Space 聆听、Esc 双击紧急停止、气泡内确认/取消）；帧与音频只在内存/临时文件，不落盘保留
- v0.4（Hex 集成）：Hex 本机听写完成后自动把转写同步到 Sidecar `/transcript`，气泡显示字幕；插件不再需要自己开麦克风
- v0.5（气泡渲染重构）：悬浮气泡改用 WebView2 + HTML/CSS 渲染（pywebview），DPI 感知、字体清晰、全圆角胶囊；背景抓取模糊实现四角透明的毛玻璃
- v0.6（OpenCode 插件托管）：`opencode-plugin/` 提供 OpenCode GUI 插件，随 OpenCode 自动启动/停止 Sidecar 与气泡，输入框上方胶囊显示 `Sky Dive · 运行中/已停止`，点击即可切换，也可用命令面板 / `/skydive`

## 快速安装（Windows）

1. 克隆仓库并进入项目目录（示例把仓库放在 `C:\Tools\plugins`）：`git clone https://github.com/xsnj-9527/plugins.git`，然后 `cd C:\Tools\plugins\skydive-desktop`。也可以用 `pip install -e .` 手动安装。
2. 以 PowerShell 执行：

```powershell
cd C:\\Tools\\plugins\\skydive-desktop
Set-ExecutionPolicy -Scope Process Bypass
.\\scripts\\install-rune.ps1
# 若自动探测失败，手动指定：
# .\\scripts\\install-rune.ps1 -RuneConfigPath 'C:\\Users\\<你>\\.config\\opencode\\opencode.json'
```

3. 重启 OpenCode (Rune)，确认 MCP 列表出现 `skydive-desktop`
4. 自检：`.venv\\Scripts\\python.exe -m skydive_mcp --doctor`

卸载：

```powershell
.\\scripts\\uninstall-rune.ps1
# 同时删除虚拟环境：
.\\scripts\\uninstall-rune.ps1 -RemoveVenv
```

## OpenCode 配置说明

OpenCode **V1 / Rune** 常见格式（本安装脚本默认写入）：

```json
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "skydive-desktop": {
      "type": "local",
      "command": ["C:\\Tools\\plugins\\skydive-desktop\\.venv\\Scripts\\python.exe", "-m", "skydive_mcp"],
      "enabled": true,
      "environment": {
        "PYTHONUTF8": "1",
        "SKYDIVE_HIGHLIGHT_BEFORE_ACTION": "1"
      }
    }
  }
}
```

OpenCode **V2** 格式（若配置里已有 `mcp.servers`，安装脚本会自动改写为）：

```json
{
  "mcp": {
    "servers": {
      "skydive-desktop": {
        "type": "local",
        "command": ["...\\python.exe", "-m", "skydive_mcp"],
        "disabled": false
      }
    }
  }
}
```

依据：官方文档 https://opencode.ai/docs/mcp-servers 与 V1 文档（`enabled` + 名称直接挂在 `mcp` 下）。

## MCP 工具清单

### 看屏
- `get_screen_info` — 虚拟桌面 / 显示器 / DPI
- `capture_screen` — 主屏 / 指定屏 / 虚拟全桌面截屏（默认 JPEG 1280×720；支持 `image_format`、`quality`、`region`、`show_grid`、`force_image`）
- `capture_window` — 按句柄或标题截窗口（同样支持格式与质量）
- 每次截屏返回屏幕哈希与 `是否变化`；画面未变时默认省略图片（可 `force_image=true` 强制返回）

### UI Automation
- `list_windows` — 可见窗口列表
- `get_ui_tree` — 控件树（深度 / 关键词 / 仅可交互）
- `get_ui_snapshot` — 一步拿控件树 + 可选并行截图（带 TTL 缓存）
- `find_ui_element` — 按名称 / 类型 / AutomationId 查找
- `click_ui_element` — 按控件点击（敏感名硬拦截，默认优先读缓存，`refresh=true` 强制刷新）

### 键鼠
- `mouse_move`（支持 `duration_ms` 平滑移动） / `mouse_click` / `mouse_double_click` / `mouse_drag` / `mouse_scroll`（`dy` 正数向下、负数向上）
- `type_text` — Unicode 输入（中文不依赖输入法）
- `press_keys` — 组合键（`ctrl+c`、`shift+delete`；支持 `delete`、`del`、`end`、`backspace`、`方向键上` 等中英文别名）
- `wait` — 等待毫秒

坐标：可传 `physical_x/y`，或在截图后传 `image_x/y`（自动按缩放与显示器偏移换算）。

### 组合动作（省往返）
- `click_and_capture` / `type_and_capture` / `scroll_and_capture` — 动作后直接返回新截图（点击支持坐标或控件名）
- `wait_for_change` — 本地轮询屏幕哈希直到画面变化或超时
- `wait_for_window` — 本地轮询直到窗口出现
- `run_actions` — 批量动作（点击/双击/移动/拖拽/滚动/输入/按键/等待/点击控件），仍逐动作安全校验；被拦返回 `confirmation_token` 与剩余动作
- `emergency_stop` / `clear_emergency_stop` — 紧急停止与解除

### P1：本地流式 Sidecar 与悬浮气泡

Sidecar 在本机 `127.0.0.1` 持续抓屏（JPEG 帧只留最新一帧），通过 HTTP/WebSocket/SSE 提供帧、动作执行（全部经过 `SafetyGuard`）、待确认事件与语音入口；悬浮气泡用 WebSocket 连接 Sidecar，在屏幕顶部显示状态、波形、字幕和确认按钮；界面由 Edge WebView2 + HTML/CSS 渲染（需系统已装 WebView2 Runtime，Win11 自带），通过抓取身后屏幕并高斯模糊实现四角透明的毛玻璃背景。

### 启动

```powershell
# 终端 1：Sidecar（默认端口 8765；真实抓屏）
.venv\Scripts\python.exe -m skydive_mcp.sidecar --fps 8 --width 960 --height 540 --quality 70
# 需要语音输入（真实麦克风 + 外部本地 ASR）：
# .venv\Scripts\python.exe -m pip install --index-url https://pypi.org/simple -e ".[voice]"
# $env:SKYDIVE_ASR_CMD = 'whisper-cli -m models\\ggml-base.bin -f {wav} -nt'
# 演示：追加 --mock-asr，或同时 --mock 使用演示桌面

# 终端 2：悬浮气泡
.venv\Scripts\python.exe -m skydive_mcp.bubble --url http://127.0.0.1:8765
# 不连 Sidecar 的界面演示：--demo
```

### 气泡操作与快捷键

- 悬浮窗置顶、不抢焦点、可拖动（`WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW`）；HTML/CSS 渲染 + Acrylic 毛玻璃圆角胶囊，空闲 380×56，确认时展开到 380×108
- `Ctrl+Space`：开始/停止聆听（未配置转写器时状态显示不可用）
- 连续按两次 `Esc`（650ms 内）或点“停止”：触发紧急停止（拒绝后续动作，按钮变“解除”）
- 高危动作被拦截时气泡显示确认条：“确认执行”通过一次性 `confirmation_token` 执行，“取消”丢弃；token 过期或已用即失效

### Sidecar 接口

| 方法/路径 | 说明 |
| --- | --- |
| `GET /health` | 状态、帧序号、最近帧大小/耗时、订阅数、语音状态、待确认数 |
| `GET /frame.jpg` | 最新 JPEG 帧（`Cache-Control: no-store`，带 `X-Frame-Seq` / `X-Frame-Sha256`） |
| `GET /events` | SSE 事件流（`action_result`、`pending_confirmation`、`transcript`、`voice_status` 等） |
| `WS /ws?frames=0` | 双向协议：服务端发 JSON 事件 + 可选二进制帧；客户端发 JSON 指令 |
| `POST /action` | `{tool, params, confirmation_token?}`，执行受安全校验的动作 |
| `POST /confirm` / `POST /cancel` | `{token}` 确认或取消待确认动作 |
| `POST /voice/start` / `POST /voice/stop` | 开始/停止本地语音聆听 |
| `POST /emergency_stop` / `POST /clear_emergency_stop` | 紧急停止/解除 |

WS 指令类型：`action`、`confirm`、`cancel`、`text`、`voice_start`、`voice_stop`、`emergency_stop`、`clear_emergency_stop`、`ping`。

### Hex 实时听写接入（推荐）

用本机已安装的 [Hex](https://github.com/anomalyco/hex) 负责麦克风与本地识别，插件只接收最终文本：

```powershell
# 终端 1：启动 Sidecar；终端 2：启动悬浮气泡
.venv\Scripts\python.exe -m skydive_mcp.sidecar --port 8765
.venv\Scripts\python.exe -m skydive_mcp.bubble --url http://127.0.0.1:8765 --hex-input

# 终端 3：写入 Hex 自定义输出步骤并加入默认 Output 模式
.venv\Scripts\python.exe -m skydive_mcp.hex_bridge install
```

- 首次使用请在 **Hex 的 Output 面板点一次“允许”**（Hex 对 `fetch` 的信任提示）；Sidecar 没启动时脚本会捕获错误，不影响 Hex 正常粘贴。
- 之后按住 Hex 听写快捷键说话，松手完成听写即自动 `POST /transcript` 到 Sidecar，气泡显示字幕；Hex 自己的粘贴行为保持不变。
- 默认地址是 `http://127.0.0.1:8765/transcript`；如果 Sidecar 换端口，用 `install --url http://127.0.0.1:端口/transcript` 重新写入，并再次在 Hex 里允许（配置内容变化会重新询问）。
- 配置写入 `~/.config/hex/hex.config.ts`（已有自定义配置会先备份为 `.bak`）；修改后可用 `hex commands check` 验证。
- 启动气泡时加 `--hex-input`：初始提示变为“按住左 Alt 用 Hex 听写”，按 `Ctrl+Space` 只显示提示、不再启动插件内置录音（`Ctrl+Space` 的旧语音入口需要配置 `SKYDIVE_ASR_CMD`）。

### OpenCode 插件托管（v0.6，推荐）

让 OpenCode 自动管理 Sidecar 与悬浮气泡，不再手动开两个终端；Hex 仍负责麦克风与听写。

1. 把插件目录加入全局 `~/.config/opencode/opencode.json` 的 `plugins`（OpenCode V2，路径按本机实际安装位置）：

   ```json
   {
     "plugins": ["C:/Tools/plugins/skydive-desktop/opencode-plugin"]
   }
   ```

2. OpenCode Desktop 首次加载时会弹出“启用插件 Sky Dive 桌面助手？”，确认授予：
   - `process`：启动/停止本地 Python Sidecar 与气泡进程；
   - `network`：访问本机 `http://127.0.0.1:8765` 的健康检查。
   插件文件改动后会重新询问。

3. 启用后自动执行 `python -m skydive_mcp.sidecar --port 8765 ...` 和 `python -m skydive_mcp.bubble --url http://127.0.0.1:8765 --hex-input`，并随 OpenCode 退出/插件卸载自动结束子进程。

4. 使用方式：
   - 会话输入框上方会显示胶囊 `Sky Dive · 运行中` / `Sky Dive · 已停止`；**点击胶囊**即可停止或启动 Sidecar 与气泡；
   - 命令面板或输入框输入 `/skydive` 可执行“Sky Dive：启动/停止语音桌面助手”；
   - 气泡启动后会把焦点还给 OpenCode，不会抢走输入焦点；按住左 Alt 用 Hex 听写，松手后字幕同步到气泡。

5. 可选配置（`opencode.json` 的插件对象形式）：

   ```json
   {
     "plugins": [
       {
         "package": "C:/Tools/plugins/skydive-desktop/opencode-plugin",
         "options": {
           "autoStart": true,
           "port": 8765,
           "projectRoot": "C:/Tools/plugins/skydive-desktop",
           "python": "C:/Tools/plugins/skydive-desktop/.venv/Scripts/python.exe"
         }
       }
     ]
   }
   ```

   上面示例按 `C:\Tools\plugins\skydive-desktop` 填写；若你的安装路径不同，请把 `package`、`projectRoot` 和 `python` 改成实际路径。

   `autoStart` 设为 `false` 时不再随 OpenCode 自动启动，需点击胶囊手动启动。若检测到 Sidecar 已由外部启动，胶囊会显示 `运行中（外部）`，插件不会重复启动也无法停止它。

6. 停用：从 `plugins` 移除该路径，或在 OpenCode 设置中关闭插件即可；插件会清理自己启动的子进程。

### 语音限制（重要）

- 音频只在内存中按 30ms 帧切分；未保存录音。配置外部 ASR 命令时只为当前一句话写临时 WAV，命令返回后立即删除。
- 需要 `pip install -e ".[voice]"`（`sounddevice` + `numpy`）。
- **不内置语音识别模型**：需通过 `SKYDIVE_ASR_CMD` 指定本地 ASR 命令（`{wav}` 占位符或自动追加临时 WAV 路径，取 stdout 最后一行作为文本；典型如 whisper.cpp）。未设置且未启用 `--mock-asr` 时，按 `Ctrl+Space` 会显示“不可用”。
- `CommandStreamingTranscriber` 按整段话转写，不支持逐字部分结果；仅 `MockStreamingTranscriber` 演示 partial 流程。
- **未内置实时多模态模型桥接**：Sidecar 已提供帧流/动作/转写协议，外部模型循环需自行接入（本仓库不含任何模型 API Key 或端点）。

## P2：基准与回归

```powershell
# 基准：直接采集编码、MCP stdio 往返、Sidecar 持续帧率
.venv\Scripts\python.exe scripts\benchmark.py            # 真实桌面
.venv\Scripts\python.exe scripts\benchmark.py --mock     # 无副作用演示

# 回归：12 个桌面任务（Mock 后端、MCP stdio 端到端）
.venv\Scripts\python.exe scripts\regression.py
```

`scripts/benchmark.py` 输出采集/编码耗时、图片字节与 base64 大小、MCP 工具往返耗时、Sidecar 帧率；`scripts/regression.py` 覆盖截屏、裁剪、窗口、UI 快照/缓存、点击/输入/滚动、等待、批量动作、安全拦截与确认、紧急停止。

## 环境变量（可选）

| 变量 | 默认 | 说明 |
| --- | --- | --- |
| `SKYDIVE_IMAGE_FORMAT` | `jpeg` | `png` / `jpeg` / `webp` |
| `SKYDIVE_IMAGE_QUALITY` | `80` | 1–100 |
| `SKYDIVE_MAX_SHOT_W` / `SKYDIVE_MAX_SHOT_H` | `1280` / `720` | 默认截图最大尺寸 |
| `SKYDIVE_UI_CACHE_MS` | `1500` | UI 树缓存 TTL |
| `SKYDIVE_HIGHLIGHT_BEFORE_ACTION` | `1` | 操作前短暂高亮点 |
| `SKYDIVE_MOCK` | 未设置 | 设为 `1` 使用演示后端 |
| `SKYDIVE_ASR_CMD` | 未设置 | 外部本地 ASR 命令（JSON 数组或命令行字符串，支持 `{wav}` 占位符） |
| `SKYDIVE_MOCK_ASR_TEXT` | `打开示例窗口并查看屏幕` | Mock 转写器返回文本（仅演示） |

### 标注
- `annotate_screen` — 置顶穿透画框 / 中文标签
- `clear_annotations` — 清除标注

### 安全 / 自检
- 内置 `SafetyGuard`：删文件 / 发消息 / 提交支付 / 高危快捷键等硬拦截 + 一次性 `confirmation_token`
- `doctor` — 环境自检（含「无开机自启」校验）
- 规则文件：`config/safety_rules.zh-CN.json`（可自定义）

## 开发与测试

```bash
cd skydive-mcp
uv venv .venv && source .venv/bin/activate  # Windows 用 Scripts\\activate
uv pip install -e ".[voice]" pytest pytest-asyncio uiautomation
pytest -q
python -m skydive_mcp --mock --doctor
python scripts/regression.py
python scripts/benchmark.py --mock
```

## 排障

| 现象 | 处理 |
| --- | --- |
| MCP 未出现 | 检查 `opencode.json` 是否写入、路径是否指向 `.venv\\Scripts\\python.exe`，重启 Rune |
| 点击偏移 | 先 `capture_screen`，用返回的缩放元数据；确保启用 Per-Monitor V2 DPI |
| UIA 失败 | `pip install uiautomation`；部分 UWP/游戏窗口树可能为空 |
| 中文输入乱码 | 确认走 `type_text`（Unicode），不要用依赖输入法的方案 |
| 高危被拦 | 按返回说明向用户确认后，携带 `confirmation_token` 重试 |
| 画面没变不返回图 | 传 `force_image=true`，或检查是否被 `wait_for_change` 等已改变状态 |
| `run_actions` 中途被拦 | 只重试返回的 `剩余动作`/`待确认动作`，不要从头重放 |

## 许可

MIT
