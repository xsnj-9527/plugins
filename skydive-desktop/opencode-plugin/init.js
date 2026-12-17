const plugin = require("@opencode/plugin")

module.exports = plugin.defineWindow((ctx) => {
  const Store = ctx.GetService("Store")
  const Contracts = ctx.GetService("Contracts")
  const Toast = ctx.GetService("Toast")
  const DEFAULT_STATE = { status: "stopped", owned: false, sidecar: false, bubble: false, subscriptions: 0, message: "尚未启动", updatedAt: 0 }
  const state = Store.Value("state", DEFAULT_STATE)
  const control = Contracts.Use("skydive.control")
  const changed = ctx.CreateSignal()
  let pill = null

  state.Changed.Connect(() => {
    changed.Fire()
    if (pill) pill.Refresh()
  })
  control.Changed.Connect(() => {
    changed.Fire()
    if (pill) pill.Refresh()
  })

  const LABELS = {
    stopped: "已停止",
    starting: "启动中…",
    running: "运行中",
    stopping: "停止中…",
    error: "异常",
  }

  function current() {
    return Object.assign({}, DEFAULT_STATE, state.Get() || {})
  }

  function call(name) {
    const api = control.Get()
    if (!api || typeof api[name] !== "function") {
      Toast.Error("Sky Dive", "插件后台尚未就绪，请稍后再试")
      return
    }
    const before = current().status
    task.spawn(async () => {
      try {
        const result = await api[name]()
        if (result && result.status === "error" && result.message) {
          Toast.Error("Sky Dive 异常", result.message)
        } else if (result && result.status === "running" && !result.owned) {
          Toast.Info("Sky Dive", result.message || "检测到外部运行的 Sky Dive 进程")
        } else if (name === "start" && before !== "running" && result && result.status === "running") {
          Toast.Success("Sky Dive", "Sidecar 与气泡已启动，按住左 Alt 用 Hex 听写")
        } else if (name === "stop" && result && result.status === "stopped") {
          Toast.Info("Sky Dive", "Sidecar 与气泡已停止")
        }
      } catch (err) {
        Toast.Error("Sky Dive 操作失败", String((err && err.message) || err))
      }
    })
  }

  pill = ctx.AddComposerPill({
    id: "status",
    order: 20,
    show: () => {
      const s = current()
      const label = "Sky Dive · " + (LABELS[s.status] || "已停止") + (s.status === "running" && !s.owned ? "（外部）" : "")
      const tone = s.status === "running" ? (s.owned ? "success" : "warning") : s.status === "error" ? "danger" : s.status === "starting" || s.status === "stopping" ? "accent" : undefined
      const hint = s.status === "running" || s.status === "starting" || s.status === "stopping" ? "点击停止/切换" : "点击启动"
      return { label, title: (s.message || "Sky Dive 桌面助手") + " · " + hint, tone }
    },
    run: () => call("toggle"),
  })

  ctx.AddCommand({
    id: "toggle",
    title: "Sky Dive：启动/停止语音桌面助手",
    description: "托管 Sidecar 与悬浮气泡；语音听写由 Hex 提供",
    keywords: "skydive hex 语音 听写 气泡 sidecar",
    slash: { name: "skydive" },
    run: async () => {
      const api = control.Get()
      if (!api) {
        Toast.Error("Sky Dive", "插件后台尚未就绪，请稍后再试")
        return
      }
      try {
        const s = await api.toggle()
        if (s && s.status === "running" && !s.owned) Toast.Info("Sky Dive", "检测到外部运行的 Sky Dive 进程")
      } catch (err) {
        Toast.Error("Sky Dive 操作失败", String((err && err.message) || err))
      }
    },
  })
})
