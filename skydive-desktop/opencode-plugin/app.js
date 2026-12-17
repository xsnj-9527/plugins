const plugin = require("@opencode/plugin")

module.exports = plugin.defineApp((ctx) => {
  const Process = ctx.GetService("Process")
  const Http = ctx.GetService("Http")
  const Store = ctx.GetService("Store")
  const Contracts = ctx.GetService("Contracts")
  const Toast = ctx.GetService("Toast")
  const Console = ctx.GetService("Console")

  const opts = ctx.options || {}
  const python = typeof opts.python === "string" ? opts.python : "C:\\Tools\\plugins\\skydive-desktop\\.venv\\Scripts\\python.exe"
  const root = typeof opts.projectRoot === "string" ? opts.projectRoot : "C:\\Tools\\plugins\\skydive-desktop"
  const port = Number(opts.port) || 8765
  const autoStart = opts.autoStart !== false
  const baseUrl = "http://127.0.0.1:" + port
  const DEFAULT_STATE = {
    status: "stopped",
    owned: false,
    sidecar: false,
    bubble: false,
    subscriptions: 0,
    message: "尚未启动",
    updatedAt: 0,
  }
  const state = Store.Value("state", DEFAULT_STATE)

  let sidecar = null
  let bubble = null
  let busy = false
  let stopping = false
  let disposed = false
  let healthGen = 0

  function update(patch) {
    const next = Object.assign({}, DEFAULT_STATE, state.Get() || {}, patch, { updatedAt: Date.now() })
    state.Set(next)
  }

  async function checkHealth(timeout) {
    try {
      const res = await Http.FetchAsync({ url: baseUrl + "/health", method: "GET", timeout: timeout || 0.8 })
      if (res && res.ok) return res.json || {}
    } catch (err) {}
    return null
  }

  function drain(handle) {
    try { handle.Output.Connect(() => {}) } catch (err) {}
  }

  function pollHealth() {
    const gen = ++healthGen
    task.spawn(async () => {
      while (!disposed && gen === healthGen) {
        await task.wait(3)
        if (disposed || gen !== healthGen) return
        const s = state.Get() || DEFAULT_STATE
        if (s.status !== "running" || !s.owned) return
        const h = await checkHealth(1)
        if (disposed || gen !== healthGen) return
        if (h) {
          update({ subscriptions: Number(h["订阅数"] || h.subscribers || 0), message: "语音听写由 Hex 提供：按住左 Alt" })
        } else {
          update({ message: "Sidecar 暂时无响应" })
        }
      }
    })
  }

  function attachExit(handle, name) {
    drain(handle)
    handle.Exited.Connect((exit) => {
      if (stopping || disposed) return
      const code = exit && exit.code !== undefined ? "（代码 " + exit.code + "）" : ""
      const reason = (exit && (exit.error || (exit.timedOut ? "启动超时" : ""))) || ("进程已退出" + code)
      if (name === "sidecar" && sidecar === handle) {
        sidecar = null
        healthGen++
        if (bubble) {
          const b = bubble
          bubble = null
          try { if (b.Running()) b.Kill() } catch (err) {}
        }
        update({ status: "error", owned: false, sidecar: false, bubble: false, message: "Sidecar 退出：" + reason })
        Console.Warn("Sky Dive Sidecar exited: " + reason)
      } else if (name === "bubble" && bubble === handle) {
        bubble = null
        update({ bubble: false, status: sidecar && sidecar.Running() ? "error" : "stopped", owned: !!sidecar, message: "悬浮气泡退出：" + reason })
        Console.Warn("Sky Dive bubble exited: " + reason)
      }
    })
  }

  async function stopInternal() {
    stopping = true
    healthGen++
    const b = bubble
    const s = sidecar
    bubble = null
    sidecar = null
    try { if (b && b.Running()) b.Kill() } catch (err) {}
    try { if (s && s.Running()) s.Kill() } catch (err) {}
    for (let i = 0; i < 16; i++) {
      const bRun = b && b.Running()
      const sRun = s && s.Running()
      if (!bRun && !sRun) break
      await task.wait(0.15)
    }
    stopping = false
  }

  async function start() {
    if (disposed) return state.Get()
    if (busy) return state.Get()
    busy = true
    try {
      const existing = await checkHealth(0.8)
      if (existing) {
        update({ status: "running", owned: false, sidecar: true, bubble: true, subscriptions: Number(existing["订阅数"] || 0), message: "检测到已有 Sky Dive 进程（不是由插件启动）" })
        return state.Get()
      }
      if (sidecar || bubble) {
        stopping = true
        try { if (bubble && bubble.Running()) bubble.Kill() } catch (err) {}
        try { if (sidecar && sidecar.Running()) sidecar.Kill() } catch (err) {}
        stopping = false
        sidecar = null
        bubble = null
      }
      update({ status: "starting", owned: true, sidecar: false, bubble: false, subscriptions: 0, message: "正在启动 Sidecar…" })
      const sc = Process.Spawn({
        program: python,
        args: ["-m", "skydive_mcp.sidecar", "--port", String(port), "--fps", "8", "--width", "960", "--height", "540", "--quality", "70"],
        cwd: root,
        env: { PYTHONUTF8: "1" },
      })
      sidecar = sc
      attachExit(sc, "sidecar")
      let healthy = false
      for (let i = 0; i < 32; i++) {
        await task.wait(0.25)
        if (disposed) return state.Get()
        if (!sc.Running()) break
        if (await checkHealth(0.8)) { healthy = true; break }
      }
      if (!healthy) throw new Error("Sidecar 未在预期时间内就绪")
      update({ sidecar: true, message: "正在打开悬浮气泡…" })
      const bb = Process.Spawn({
        program: python,
        args: ["-m", "skydive_mcp.bubble", "--url", baseUrl, "--hex-input"],
        cwd: root,
        env: { PYTHONUTF8: "1" },
      })
      bubble = bb
      attachExit(bb, "bubble")
      await task.wait(1.2)
      if (disposed) return state.Get()
      if (!bb.Running()) throw new Error("悬浮气泡启动后立即退出")
      const h = await checkHealth(0.8)
      update({ status: "running", owned: true, sidecar: true, bubble: bb.Running(), subscriptions: h ? Number(h["订阅数"] || 0) : 0, message: "语音听写由 Hex 提供：按住左 Alt" })
      pollHealth()
    } catch (err) {
      const msg = String((err && err.message) || err)
      Console.Error("Sky Dive start failed: " + msg)
      await stopInternal()
      update({ status: "error", owned: false, sidecar: false, bubble: false, message: "启动失败：" + msg })
      try { Toast.Error("Sky Dive 启动失败", msg) } catch (e) {}
    } finally {
      busy = false
    }
    return state.Get()
  }

  async function stop() {
    if (busy) return state.Get()
    const s = state.Get() || DEFAULT_STATE
    if (!s.owned) {
      if (s.status === "running") update({ message: "当前进程由外部启动，插件无法停止" })
      return state.Get()
    }
    busy = true
    try {
      update({ status: "stopping", message: "正在停止 Sidecar 与气泡…" })
      await stopInternal()
      update({ status: "stopped", owned: false, sidecar: false, bubble: false, subscriptions: 0, message: "已停止" })
    } finally {
      busy = false
    }
    return state.Get()
  }

  async function restart() {
    if (busy) return state.Get()
    const s = state.Get() || DEFAULT_STATE
    if (s.owned) {
      await stop()
    } else if (s.status === "running") {
      update({ message: "当前进程由外部启动，插件无法重启" })
      return state.Get()
    }
    return start()
  }

  async function toggle() {
    const s = state.Get() || DEFAULT_STATE
    if (s.status === "running" || s.status === "starting" || s.status === "error" || s.status === "stopping") {
      if (s.owned) return stop()
      if (s.status === "error") return start()
      update({ message: "当前进程由外部启动，插件无法停止" })
      return state.Get()
    }
    return start()
  }

  Contracts.Provide("skydive.control", { start, stop, restart, toggle, status: () => state.Get() })

  ctx.Disposing.Connect(() => {
    disposed = true
    healthGen++
    try { if (bubble && bubble.Running()) bubble.Kill() } catch (err) {}
    try { if (sidecar && sidecar.Running()) sidecar.Kill() } catch (err) {}
  })

  if (autoStart) {
    task.spawn(async () => {
      await task.wait(1.2)
      if (!disposed) await start()
    })
  }
})
