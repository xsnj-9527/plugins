# Agent / AI 应用桌面前端设计：权威资料提炼

> 用途：作为「设计 Agent 应用的桌面前端」设计 skill 的素材底稿。
> 整理日期：2026-12-07。结构：原则 → 具体模式 → 动效规范 → 可落地检查清单 → 来源。
> 引用规则：文中 `[S#]` 对应文末「来源」表，**只列实际打开阅读过的页面**。标注「（综合推导）」的内容是基于多个来源的归纳，非单一来源原话。

---

## 0. 一句话总纲

Agent 前端的核心不是"聊天框"，而是**一份被委托工作的生命周期界面**：
**动手前**（范围、计划、权限）→ **进行中**（状态、理由、可打断）→ **完成后**（审阅、溯源、撤销、复盘）。
"自主性是技术系统的产出，可信度是设计过程的产出。" [S10]

---

## 1. 原则（Principles）

### P1 · 让人始终知道"它能做什么、做得多好"
- HAX G1/G2：说清系统**能做什么**、以及**多常出错**。[S3]
- Apple：明确告知哪里用了 AI；提前说明能力与局限，并对开放式输入给出精选示例。[S4]
- PAIR：目标不是"让用户信任"，而是**校准信任**——知道何时信它、何时用自己的判断；告知数据来源、范围（Scope）、个性化范围（Reach）与可删除性（Removal）。[S16]
- NN/g：现阶段的"逐步推理"展示常是事后合理化，不忠实于模型真实计算；别让推理面板暗示确定性。[S18]

### P2 · 状态必须可见，且即时反馈
- Linear AIG：被唤起时要**立即、但不打扰**地反馈"收到了"；必须清楚标示 thinking / 等待输入 / 执行中 / 完成，并允许下钻查看推理、工具调用、提示词与决策逻辑。[S9]
- NN/g 响应时间三阈值：0.1s 直接操纵感；1s 保持思路连贯（>1s 需提示正在工作）；10s 注意力极限（>10s 需进度指示 + **明显的中断入口**，且假设用户回来时需要重新定位）。[S21]
- Apple：用具体文案代替 "Processing…"，如 "Summarizing key themes from your notes"。[S4]

### P3 · 人保持控制：可预览、可打断、可撤销、可退出
- Apple：让人可以拒绝、还原、重试；对不可逆或有问题的动作（删除、购买）**执行前要确认**，避免自动化破坏性操作。[S4]
- HAX G7/G8/G9/G17：高效唤起、高效忽略、高效纠错、提供全局控制。[S3]
- Linear AIG：被要求退出时立刻退出，只在明确信号后才重新介入；**Agent 不能被追责**，最终责任永远归人，界面要显示委托关系与负责人。[S9]
- Smashing：自主权应是"用户授予的特权，而不是系统夺取的权利"。[S10]

### P4 · 摩擦与风险成正比
- shapeof.ai Verification：低风险（搜索、起草）不必确认；涉及名誉、金钱、安全、覆盖数据、耗时清理的动作默认需确认，并允许用户关闭——**关闭后要明显提示"已跳过确认"**。[S7]
- Cloudscape：常规工具调用用"授权范围选择器"；单次重大动作用明确 Approve/Reject；不可逆动作加输入确认。[S26]

### P5 · 计划、执行、证据三者分离且同步
- shapeof.ai Stream of Thought：保持三个同步视图——**将要发生什么、已经发生什么、什么支撑了结果**；用户不应困惑某个引用来自"拟定步骤"还是"已完成步骤"。[S6]
- 计划与执行保持一致，偏离时必须更新或解释，"静默偏离会迅速摧毁信任"。[S5]

### P6 · 不要拟人化，不要过度承诺
- NN/g：避免"我思考了你的问题"这类第一人称拟人文案，用中性事实性语言（"本回答基于以下来源"）。[S18]
- Linear AIG：Agent 必须始终表明自己是 Agent，不能被误认为人。[S9]
- 免责声明要放在输入框附近、用清晰语言并配上动作（如"请核对回复"），而不是藏在页脚。[S18]

### P7 · 用户不盯屏也要能事后审计
- Smashing Part 2：专业用户点完"生成"就切走了；实时解释随进度条一起消失 = 没有解释。每个 agent 工作流都需要**持久的审计记录（Audit Trail / Show Work）**。[S11]

### P8 · 熟悉优先、可访问性即可靠性
- NN/g（Qwen 研究，仅见搜索摘要，未读全文）：用户首先找熟悉的 GUI 流程；复用既有 UI 约定降低学习成本。[未核]
- Linear AIG：Agent 应"原生地"使用平台已有的 UI 模式与标准动作。[S9]

---

## 2. 具体模式（Patterns）

格式：**组件名｜何时用｜怎么做｜反例**。组件名优先采用 shadcn/ui AI Elements（原 Vercel AI SDK Elements，后者已宣布于 2026 年 11 月底弃用并迁移至 shadcn/ui）[S1][S2] 与 Cloudscape Gen AI 的命名。

### 2.1 信任与透明

#### 2.1.1 Reasoning / Chain of Thought（推理折叠块）
- **何时用**：长任务、深度思考、编码类；短问答可默认不显示。[S6]
- **怎么做**：
  - 一个有边界的盒子，细节默认折叠，点击展开；运行中实时更新，完成后收起为一句摘要（"A summary that expands into the steps an agent took"）。[S1][S6]
  - 按模式/强度设定默认可见度，渐进披露。[S6]
  - 面向专家提供 "Thinking Toggle / View logs" 切到原始日志，但**必须脱敏**（不暴露内部 API 名、token、业务逻辑）。[S11]
- **反例**：第一人称拟人化的 "I'm now zeroing in on…"；把推理当成可信证据展示。[S18]

#### 2.1.2 Tool（工具调用行）
- **何时用**：每一次读文件、跑命令、调 API。
- **怎么做**（shadcn 状态映射）[S8]：
  | 状态 | 标题文案 |
  |---|---|
  | input-streaming / input-available（流式中） | Running … |
  | 流停止后仍未完成 | Failed to run … |
  | approval-requested | **不是一行**，而是 Trace 之外带 Deny/Approve 的独立 Item |
  | output-available | Ran …（可折叠查看输出） |
  | output-error | Failed to run …（展示 errorText） |
  | output-denied | Denied … |
  - 运行中是普通行，拿到输出后变为可折叠行；长输出放进侧边 Sheet。[S8]
  - 客户端执行的工具在等待时应视为 **waiting 而非 failed**。[S8]
- **反例**：所有工具调用都用同一个旋转图标；失败与等待不分。

#### 2.1.3 Inline Citation / Sources（引用溯源）
- **何时用**：任何事实性陈述、检索/研究型回答。
- **怎么做**：
  - 引用紧贴所支撑的句子；hover 预览、点击打开全文，二者兼顾速度与深度。[S1][S15][S18]
  - 用标题、站点名、favicon 等元数据帮助扫读，但保持简短一致。[S15]
  - 尽量**深链到原文相关段落**或直接引出原句。[S15][S18]
  - 来源不可用时**显式标出**，空状态比填充内容更能维持信任。[S15]
  - 允许用户事后重设范围：按域名过滤、移除弱来源、追加文件，而不必重跑。[S15]
  - NN/g：用户几乎不点引用；引用样式要区别于正文、要显眼，并提醒"来源可能不准确，需核对"；不要用 "Source" 这种模糊链接文案。[S18]
- **反例**：只在末尾堆一串 URL；幻觉 404 链接却显得"有据可查"。[S18]

#### 2.1.4 Confidence Signal（置信信号）
- **何时用**：输出质量随输入大幅波动、专家需要批判性评估时。[S10]
- **怎么做**：PAIR 建议优先考虑**分类型**（高/中/低，且每档对应明确的用户行动）或 **N-best 备选**；数字百分比风险高，需给足上下文；先做用户研究再决定是否展示。[S16] Smashing 提供分数、范围声明（Scope: …only）、视觉提示三种形态。[S10]
- **反例**：85.8% vs 87% 这种对决策无意义的精度。[S16]

#### 2.1.5 Explainable Rationale（"因为…所以…"）
- **何时用**：后台/自主触发的动作，理由不明显时。[S10]
- **怎么做**：用 "Because you said X, I did Y" 结构，锚定到用户的规则、偏好或先例；附 [查看] [撤销]。[S10] PAIR：把解释与用户动作绑定，高风险场景"说 what 也要说 why"。[S16]

#### 2.1.6 Disclosure / 身份标识
- AI 生成内容与 AI 参与者要被清楚标识（shapeof.ai Disclosure、Linear AIG 的 agent 徽章）。[S5-index][S9]

### 2.2 计划 → 执行 → 审阅

#### 2.2.1 Plan / Intent Preview（计划预览）
- **何时用**：高算力、长耗时、会覆盖数据或对外发送的任务——"阻止错误运行的最佳时机是它开始之前"。[S5]
- **两种模式**：Advisory（仅在推理流中展示，不要求审批）vs Contractual（必须用户确认才执行）。[S5]
- **怎么做**：
  - 几秒可扫读；技术细节可逐步展开。[S5]
  - **可局部修改**，不要求整份重生成；允许熟练用户折叠/跳过，但随时可回看。[S5]
  - 三个出口：**[按此执行] [编辑计划] [我自己来]**。[S10]
  - 计划中注明成本、范围、所需权限。[S6]
  - 执行开始后，计划转为进度清单（见 2.4）。[S5]
- **反例**：计划只是"展示用"、改一处要整份重来；执行悄悄偏离计划。[S5]

#### 2.2.2 Autonomy Dial（自主度档位）
- **何时用**：任务风险差异大的产品；按**任务类型**分别设置。[S10]
- **档位**：Observe & Suggest → Plan & Propose → Act with Confirmation → Act Autonomously（预授权的低风险任务，事后通知）。[S10]
- PAIR：在用户引导下**逐步**提升自动化。[S16]

#### 2.2.3 Checkpoint / 版本回溯
- shadcn Checkpoint：对话中可返回的节点。[S1]
- shapeof.ai Controls：重生成以**版本/变体**呈现，而非覆盖旧结果。[S7c]

#### 2.2.4 Action Audit & Undo（审计时间线 + 撤销）
- **怎么做**：按时间顺序记录所有 agent 发起的动作，含成功/进行中/已撤销状态；每条动作配撤销；有时限的撤销要明说（"15 分钟内可撤销"）。[S10] 结果页提供"Show Work / 查看来源 / 查看计算过程"。[S11]
- **反例**：ChatGPT 早期记忆无日志、无时间线，用户无法审计被记住的内容。[S11]

### 2.3 人在回路中的审批（Human-in-the-loop）

#### 2.3.1 Confirmation（工具审批卡）
- **shadcn 做法**：审批是"问人的问题"而不是"agent 走的步骤"，所以放在 Trace 之外，作为带 Deny / Approve 的 Item；回答后再变回一条 Tool 行（Ran… / Denied…）。[S8][S8b]
- **Cloudscape 做法**（更完整）[S26]：
  - 授权对话框位于**输入框上方**；标题 "Allow `tool-name`?"；描述说明该工具做什么；长命令放代码块；参数放可展开区。
  - **范围选择器**：Allow this time / Allow for this chat / Always allow（系统不支持持久化就不要显示）。
  - 批量授权：分页逐个审批，可 Skip 单个。
  - 单次重大动作：Approve/Reject + 关键信息（服务、版本、环境、回滚窗口）。
  - 不可逆：列出受影响资源，要求输入 "confirm"。
  - **不要预选或自动聚焦 Approve**（防误回车）；焦点放到卡片标题；会话保持可达，不要 focus trap。
  - 结果写回对话：Approved / Rejected / Approved automatically / Request expired；过期要说明"什么没有发生"。
  - 用户取消时 agent 要在对话中确认："Got it, skipping that step."
  - 挂起请求不能无限阻塞 UI，超时取消并报告。
- shapeof.ai：需要用户介入时要主动提醒（可推送到 Slack/邮件等），别因用户没注意而长时间停滞。[S7]
- NN/g：若用户可取消任务，要定义什么会停止、已完成的动作如何处理；与工程一起决定哪些动作需审批、审批如何在后台被强制执行。[S13]
- **反例**：一个按钮"全部允许"且默认聚焦；审批框关闭后对话里不留痕。

#### 2.3.2 Escalation Pathway（升级 / 求助）
- 不确定时不要猜：请求澄清（"下周二是指 9/30 还是 10/7？"）、给出选项、或转人工。健康区间：5–15% 任务触发求助。[S10]
- HAX G10：不确定时收窄服务范围或优雅降级。[S3]

#### 2.3.3 Agent Management / 权限范围
- Cloudscape：用户能添加/移除/启用/禁用任一 agent；权限显式且可编辑，不要埋在设置流程里；卡片展示身份、来源、能力徽章、开关、作用范围；**不得在无用户操作时自动禁用或删除 agent**。[S25]
- shapeof.ai Shared Vision：限定 agent 可见/可操作的范围（某 tab/app/frame），并用持续的视觉边界（描边、内发光）标示其活动区域；但不要让用户把"可观察"误当成"安全"（提示注入风险）。[S7b]

### 2.4 进度与长任务

#### 2.4.1 Status Line / Living Breadcrumb（低风险后台任务）
- 在边框或菜单区放一个会轻微脉动并轮换文案的状态（Reading email → Drafting reply → Checking tone），可查看但不打扰。[S11]

#### 2.4.2 Dynamic Checklist / Task / Queue / Plan 进度（高风险或长任务）
- 列出全部步骤，标出 已完成 / 进行中 / 待处理；比进度条更能承受时间不确定性（卡在第几步一目了然）。[S11]
- 每一步都是**状态**：queued / running / waiting for approval / error / retried / completed。[S6]
- 文案公式：**动作动词 + 具体对象 + 约束**，例："Scanning Lufthansa and United prices to find anything under $600"。[S11]
- Cloudscape 文案格式：`[Generating/Loading] [具体产物]`——新建用 Generating，读取已有用 Loading/Fetching，不加句末标点。[S24]
- 语气随风险变：低风险可口语化，高风险用机械精确文案（"Verifying account routing numbers"）。[S11]
- 对应组件：Plan（进度）、Task（实时步骤）、Queue（剩余/完成待办）。[S1]

#### 2.4.3 Queue（任务排队）与 Controls
- Stop 按钮固定位置、全程可点；提供 Pause/Resume（保留进度）；允许"跳到结尾"直接出结果；允许运行中追加上下文而不丢弃已完成工作；用队列堆叠后续任务，可改可删。[S7c]

#### 2.4.4 Partial Success（部分成功）
- 不要用一个红色 "Request Failed" 否定 90% 已完成的工作；逐项列出成功/失败及原因，只让用户补救失败部分。[S11]

#### 2.4.5 长任务后台化
- Apple：生成耗时时设计加载体验，或**在后台生成**，让用户使用应用的其他部分。[S4][S20]
- NN/g：>10s 用户会去做别的事，回来时要能重新定位。[S21]（→ 桌面端：完成通知 + 任务中心 + 回到"上次锚点"）

### 2.5 多 Agent 并行

#### 2.5.1 Subagent（子代理行）
- shadcn：标题为一次运行（"Running the research agent" → "Ran the research agent 48s"），展开显示给子代理的任务、模型与工具（Badge）、其工具调用（嵌套 Trace）、结果；运行中 `status="running"` 并实时追加工具调用。[S12]
- AI SDK 的 preliminary output 仍属运行中，最终输出到达前不要显示 "Ran"。[S12]

#### 2.5.2 多 agent 面板（综合推导）
- 每个并行 agent 一张卡：身份（名称/图标/来源）、当前步骤一句话、状态（运行/等待审批/错误/完成）、耗时、停止按钮、"等待你"徽标；审批请求汇总到统一收件箱，避免多个弹窗竞争焦点。依据：Linear AIG 状态可见与委托模型 [S9]、Cloudscape 卡片元数据与权限 [S25][S26]、shapeof.ai 子代理需更高层审批的观察 [S7]。

### 2.6 产物（Artifact）面板

- **何时用 Canvas / 侧栏**：内容复杂、可交互、篇幅长、需要审阅编辑、产物成为主焦点。**何时 Inline**：短、自包含、只需复制/下载/分享、保持对话流更重要。[S23]
- **怎么做**：
  - 对话中保留紧凑的产物卡（名称、类型、大小），点击后在相邻面板渲染全文。[S23]
  - 产物相关动作与消息动作**分组分离**；多个动作收进 "…" 菜单；**不要把产物嵌套在聊天气泡里**，逐个堆叠。[S23]
  - shapeof.ai：重生成作为版本保留，可回看旧版。[S7c]
  - 预览/代码切换、版本历史、导出（复制/下载/分享）（综合推导，与 [S23] 的 key actions 一致）。
  - shadcn 新版未单独提供 Artifact 组件，建议用 Card + Button + Tooltip 组合。[S2]

### 2.7 错误与恢复

- **区分是谁的错**：外部工具故障要说清楚——"Google Calendar 连接无响应，30 秒后自动重试"，而不是"我无法查看你的日历"。[S11]
- **道歉三段式**：承认错误 → 说明已做的纠正 → 提供进一步求助路径（人工支持）。[S10]
- Apple：用平白语言描述发生了什么，并给出清晰的下一步；被拦截时教用户如何改写请求、给示例。[S4]
- PAIR：事前告知"出错时的补救方案"；当下处理 + 防止复发（让用户教系统，高风险时转手动）。[S16]
- shadcn Stack Trace：失败的工具调用附栈帧。[S1]
- HAX G9 高效纠错、G11 解释为什么这么做。[S3]

### 2.8 空状态与提示建议

- **Suggestions**：3–6 条、排序过的、点击即执行或填入输入框；随上下文（附件、模式、当前页面）变化；只在需要引导的时刻出现（首次、新上下文、闲置后），专注任务中留空白输入框更好；会触发数据访问/发布/重算力的建议要先预览或确认。[S19]
- 反例：Typeform 在用户尚未给任何上下文时给出建议，几乎必然不相关。[S19]
- Apple：为开放式输入提供多样化的示例输入。[S4]
- NN/g：站内 chatbot 要清楚说明能力、提供相关提示建议、快速表明它知道用户正在看什么。[未核：仅见搜索摘要]

### 2.9 流式输出与加载

- **两阶段**：Processing（尚无输出）→ Generation（开始流式）。[S24]
- Processing 期：头像 loading + 具体文本（"Generating a response"）。[S24]
- **只对文本和行内代码做流式**；表格、代码块、资源列表等结构化元素在其占位处显示 loading bar + 文案，完成后整体呈现。[S24]
- **少于 1 秒不要显示 loading 状态**（会闪烁）；处理极快时直接开始流式。[S24]
- 流式间歇变慢时保持全局"仍在工作"指示，避免用户误以为已结束。[S24]
- NN/g：<1s 不用骨架屏/spinner；2–10s spinner（局部模块）或骨架屏（整页）；>10s 用进度条并给出时长估计；不要用只有页头页脚的"框架骨架屏"。[S22]
- 文字 shimmer（如 "Thinking…"）：shadcn `shimmer` 默认一次扫过 2s、线性、无限循环；完成时可 `shimmer-once` 作为揭示；**reduced-motion 下自动关闭**。[S17]

#### 流式滚动行为（shadcn Message Scroller 的原则）[S14]
- **只在读者要求移动时移动**；自动滚动不应是默认。
- 读者在最新边缘时才跟随；一滚走就停止跟随；选中文字、键盘操作、打开链接、搜索都视为"别动"的信号。
- 新一轮对话的锚点（通常是用户消息）放到视口顶部附近，并**露出上一条的一部分**（示例 64px）保持上下文。
- 视口外有新内容时要提示；提供 "Jump to latest"；重新打开历史会话时落在**最后一个锚点**而不是最底部。
- 图片加载、Markdown 展开、向上加载历史时**保持阅读位置**。
- 停止、重试、重新生成、分支、报错都不应意外移动视图。
- 可访问性：视口 `role="region"`、可聚焦；内容区 `role="log"` + `aria-relevant="additions"`，流式时 `aria-busy`，避免逐 token 播报。
- 新消息入场动画只用 transform/opacity，**不要动画 height/margin/padding**；reduced-motion 时跳过入场动画。

### 2.10 命令面板与快捷键

- Statecraft Command Palette [S27]：
  - ⌘/Ctrl+K 全局唤起；Esc/点击外部关闭；页头有可见触发器 "Search ⌘K"。
  - 空查询显示**最近项 + 建议动作**；按意图排序（精确/前缀 → 最近 → 常用 → 模糊），不要按字母序。
  - 分组（Recent / Pages / Records / Actions），每组 ~5 条 + "Show all N"。
  - 行内显示该动作的快捷键，让面板"教会"更快路径。
  - 远端结果追加在本地结果之下，**不移动当前高亮项**。
  - 破坏性动作打开标准确认，不直接执行；无权限的动作隐藏，临时不可用的置灰并说明原因。
  - 慢动作执行后关闭面板，进度转为 toast。
  - 无障碍：combobox + listbox + aria-activedescendant；关闭后焦点回到触发处。
  - **面板永远不是唯一入口**。
  - 富文本编辑器内 ⌘K 让给编辑器（链接），提供替代键。
- 对 Agent 应用的延伸（综合推导）：命令面板承载"新任务 / 切换 agent / 切换模型 / 打开产物 / 停止所有运行"；HAX G7 高效唤起、G8 高效忽略 [S3]。

### 2.11 桌面端多窗格布局

- Apple Split views [S28]：
  - 用分栏同时展示多级层级；在通往详情的每一栏**持续高亮当前选中项**。
  - 设置合理的最小/最大窗格宽度，避免分隔线"消失"。
  - 允许隐藏窗格以专注编辑，并提供**多种恢复方式**（工具栏按钮、菜单命令、快捷键）。
  - 优先使用 1pt 细分隔线。
  - 支持在窗格间拖放内容。
- 推荐 Agent 桌面骨架（综合推导，基于 [S28][S23][S6][S1]）：
  - **左**：会话/任务/agent 列表（含运行中、等待审批徽标）。
  - **中**：对话 + 推理/工具 Trace + 输入框（审批卡在输入框上方 [S26]）。
  - **右**：产物 Canvas / 计划进度 / 来源 / 审计时间线，可切换标签、可隐藏。
  - 所有窗格可拖拽调宽、可折叠、有快捷键；窗口变窄时右栏优先折叠为覆盖式 Sheet。

### 2.12 密度与可读性（综合推导）

- 主要依据：shapeof.ai "计划要几秒可扫读" [S5]、引用元数据"短而一致" [S15]、Suggestions 3–6 条 [S19]、命令面板每组 ~5 条 [S27]、NN/g 用户扫读不细读免责声明 [S18]。
- 落地：正文行长保持易读宽度（中栏限宽）；Trace 行单行标题 + 次级灰色描述（耗时、目标）；状态用**文字 + 图标**，不只靠颜色（Cloudscape 无障碍要求 [S26]）；长输出放 Sheet/侧栏，`max-height` 截断代码块（shadcn Tool 示例 `max-h-64`）[S8]。

### 2.13 记忆、数据与隐私

- Apple：使用个人数据前先征得许可、最小化使用、可随时退出；说明是否用于训练、是否上传服务器。[S4]
- PAIR：说明数据的范围、触达（个人/聚合）与可移除性。[S16]
- shapeof.ai 有 Memory / Incognito / Data ownership 模式。[S5-index]
- Smashing：ChatGPT 早期记忆不可审计是反例。[S11]

---

## 3. 动效规范

### 3.1 时长（Duration）
| 场景 | 推荐 | 依据 |
|---|---|---|
| 微反馈（按钮、开关、勾选） | ~100ms（50–200ms） | NN/g [S19a]；M3 short1–4 = 50/100/150/200ms [S19b] |
| 中等变化（弹层、面板展开、卡片切换） | 200–300ms | NN/g [S19a]；M3 medium1–4 = 250–400ms [S19b] |
| 大幅跨屏移动 | ≤400ms；500ms 起开始"拖沓" | NN/g [S19a]；M3 long 450–600ms 配 emphasized [S19b] |
| 环境性、非用户触发 | 可 >600ms（700–1000ms） | M3 extra-long [S19b] |
| 文字 shimmer 一次扫过 | 默认 2s 线性循环；可 1s | shadcn [S17] |
| 进入 vs 退出 | 进入略长于退出（例：出现 300ms / 消失 200–250ms） | NN/g [S19a] |

原则：**越频繁出现的动画越短越轻**；"寻找不显突兀的最短时长"；动画常常过长而非过短。[S19a]

### 3.2 缓动（Easing）
- 进入用 ease-out（先快后慢，眼睛可预判落点），退出用 ease-in；避免线性运动（shimmer 这种循环扫光除外）。[S19a]
- M3 CSS 值 [S19b]：
  - Standard：`cubic-bezier(0.2, 0, 0, 1)`（小型、工具性过渡）
  - Standard decelerate：`cubic-bezier(0, 0, 0, 1)`；accelerate：`cubic-bezier(0.3, 0, 1, 1)`
  - Emphasized decelerate（进入）：`cubic-bezier(0.05, 0.7, 0.1, 1)`；Emphasized accelerate（退出）：`cubic-bezier(0.3, 0, 0.8, 0.15)`
  - 注意：M3 Expressive 已转向**弹簧物理系统**，easing/duration 体系"仍用于过渡但不再维护"。[S19b]
- 规格交付用时间轴（元素、属性、毫秒、曲线），不要只给视频。[S19a]

### 3.3 Agent 特有动效
- **加载门槛**：<1s 不显示 loading（避免闪烁）[S24][S22]；1–10s 用具体文案 + 轻量指示；>10s 用步骤清单/进度并提供中断。[S21][S11]
- **流式文本**：逐字/词/句增量显示 [S24]；**不要为流式文本额外加入场动画**，也不要动画行高；容器高度变化交给滚动锚定处理（[S14] 的建议是 transform/opacity only）。打字机式人为延迟——（综合推导）不建议：它延长感知等待且与 P2 冲突。
- **骨架屏/shimmer**：骨架屏要模拟真实布局（不能只是框架）；用于整页或整块加载；动画骨架可能分散注意力或引发可访问性问题。[S22]
- **状态过渡**：Tool 行 running → ran 是**标题文字与图标切换**，再折叠为可展开行 [S8]；审批卡回答后立即消失，结果写入对话，**不显示 loading/成功动画**。[S26]
- **新消息入场**：用户消息从底部轻微上移 + 淡入；只动 transform/opacity。[S14]
- **完成揭示**：可用一次性 shimmer 提示"生成完成"。[S17]
- **共享视野**：agent 正在操作的区域用持续、柔和的内发光/描边（Comet 例）[S7b]，避免闪烁。

### 3.4 减少动态（prefers-reduced-motion）
- `@media (prefers-reduced-motion: reduce)`：移除、减弱或**替换**动画（例：缩放脉冲 → 低幅透明度变化）；缩放、平移大物体是前庭触发源。[S29]
- NN/g：尊重"减少动态"设置；避免闪烁、硬切换色彩、视差、滚动劫持。[S19a]
- shadcn shimmer 在 reduced-motion 下自动停止并正常显示文字；Message Scroller 跳过入场动画但保持滚动行为不变。[S17][S14]
- 推荐实现（综合推导）：
  ```css
  :root { --dur-fast:100ms; --dur-med:240ms; --dur-slow:360ms;
          --ease-out: cubic-bezier(0.2,0,0,1); --ease-in: cubic-bezier(0.3,0,1,1); }
  @media (prefers-reduced-motion: reduce) {
    :root { --dur-fast:0ms; --dur-med:0ms; --dur-slow:0ms; }
    .shimmer, .pulse { animation: none; }
    /* 状态变化保留：用颜色/文字/图标切换代替位移 */
  }
  ```
  滚动"跳到最新"在 reduced-motion 下用 `scroll-behavior: auto` 而非平滑滚动。

---

## 4. 可落地检查清单

### A. 动手前（Pre-action）
- [ ] 首屏/空状态清楚说明能做什么、不能做什么，并给出 3–6 条与上下文相关、可一键运行的建议。[S3][S4][S19]
- [ ] 高成本/不可逆/对外发送的任务先出计划：可扫读、可局部编辑、有 [执行][编辑][我自己来]。[S5][S10]
- [ ] 计划注明成本、范围、所需权限。[S6]
- [ ] 每类任务有自主度设置；跳过确认时界面持续提示。[S10][S7]
- [ ] 使用个人数据前征得许可，并说明范围/是否上云/是否训练。[S4][S16]

### B. 进行中（In-action）
- [ ] 唤起后 ≤0.1s 有可见反馈；<1s 不闪 loading。[S9][S21][S24]
- [ ] 状态可一眼区分：thinking / running / waiting for approval / error / done。[S9][S6]
- [ ] 状态文案 = 动作动词 + 具体对象 + 约束；不出现 "Processing…"。[S11][S4]
- [ ] 每个工具调用一行，运行/完成/失败/拒绝文案区分；长输出进 Sheet。[S8]
- [ ] 推理默认折叠，完成后收成摘要；无拟人化第一人称；原始日志已脱敏。[S6][S18][S11]
- [ ] Stop 固定位置、全程可点；支持暂停/恢复、追加指令、排队。[S7c]
- [ ] 审批卡：在输入框上方、说明做什么与后果、范围选择器、**不预聚焦 Approve**、不 focus trap、超时会取消并报告。[S26]
- [ ] 多 agent：每个都有身份、状态、当前步骤、停止按钮；审批集中处理。[S9][S12][S25]
- [ ] >10s 的任务可后台运行，完成有通知，回来能定位。[S4][S21]
- [ ] 流式期间不劫持滚动；有 "Jump to latest"；结构化内容用占位 + loading bar。[S14][S24]

### C. 完成后（Post-action）
- [ ] 每个事实性陈述旁有引用，hover 预览、深链原文；缺失来源显式标出。[S15][S18]
- [ ] 产物：短的 inline，长/可编辑的进侧栏 Canvas；产物卡不嵌在气泡里；有版本与回退。[S23][S7c]
- [ ] 部分成功逐项列出；外部工具故障与 agent 自身失败区分表述。[S11]
- [ ] 审计时间线 + 每项撤销（含撤销时限）；拒绝/取消/过期都写回对话。[S10][S26]
- [ ] 错误信息：发生了什么 + 已做什么 + 下一步/求助。[S4][S10]
- [ ] 提供轻量反馈（👍/👎 + 详细说明），不打断流程。[S4][S3]
- [ ] 最终责任人在界面上可见。[S9]

### D. 桌面布局与效率
- [ ] 三栏（列表 / 对话 / 产物·计划·来源），可拖宽、有最小最大宽度、可隐藏且有多种恢复方式。[S28]
- [ ] 当前选中项在各栏持续高亮。[S28]
- [ ] ⌘K 命令面板：最近项优先、意图排序、显示快捷键、破坏性动作走确认、非唯一入口。[S27]
- [ ] 全部功能可纯键盘完成，焦点顺序合理。[S26][S27]

### E. 动效与可访问性
- [ ] 时长：微反馈 ~100ms、面板 200–300ms、≤400ms；进入略长于退出；ease-out 进 / ease-in 出。[S19a][S19b]
- [ ] 只动 transform/opacity；不动 height/margin/padding（尤其消息列表）。[S14]
- [ ] `prefers-reduced-motion` 下关闭 shimmer/脉冲/入场位移，用透明度或静态状态替代。[S29][S17]
- [ ] 状态不只靠颜色表达；对话区 `role="log"`，流式时 `aria-busy`。[S26][S14]
- [ ] 骨架屏模拟真实布局；不使用纯框架骨架。[S22]

---

## 5. 来源（仅列实际打开的页面）

| # | 来源 | URL |
|---|---|---|
| S1 | Vercel AI SDK Elements 首页（组件清单；页面公告 2026-11 底弃用并迁往 shadcn） | https://ai-sdk.dev/elements |
| S2 | shadcn/ui · AI Elements 介绍与迁移表 | https://ui.shadcn.com/docs/ai-elements |
| S3 | Microsoft HAX Design Library（18 条准则） | https://www.microsoft.com/en-us/haxtoolkit/library/ |
| S3a | Microsoft HAX Guidelines 总览 | https://www.microsoft.com/en-us/haxtoolkit/ai-guidelines/ |
| S4 | Apple HIG · Generative AI（2026-06-08 更新） | https://developer.apple.com/design/human-interface-guidelines/generative-ai |
| S5 | shapeof.ai · Action plan | https://www.shapeof.ai/patterns/action-plan |
| S5-index | shapeof.ai 模式总目录 | https://www.shapeof.ai/ |
| S6 | shapeof.ai · Stream of Thought | https://www.shapeof.ai/patterns/stream-of-thought |
| S7 | shapeof.ai · Verification | https://www.shapeof.ai/patterns/verification |
| S7b | shapeof.ai · Shared vision | https://www.shapeof.ai/patterns/shared-vision |
| S7c | shapeof.ai · Controls | https://www.shapeof.ai/patterns/controls |
| S8 | shadcn/ui · Tool | https://ui.shadcn.com/docs/ai-elements/base/tool |
| S8b | shadcn/ui · Confirmation | https://ui.shadcn.com/docs/ai-elements/base/confirmation |
| S9 | Linear · Agent Interaction Guidelines (AIG) | https://linear.app/developers/aig |
| S10 | Smashing Magazine · Designing For Agentic AI: Practical UX Patterns (2026-02) | https://www.smashingmagazine.com/2026/02/designing-agentic-ai-practical-ux-patterns |
| S11 | Smashing Magazine · Practical Interface Patterns For AI Transparency (Part 2, 2026-05) | https://www.smashingmagazine.com/2026/05/practical-interface-patterns-ai-transparency |
| S12 | shadcn/ui · Subagent | https://ui.shadcn.com/docs/ai-elements/base/subagent |
| S13 | NN/g · Agent Harness: Definition (2026-11) | https://www.nngroup.com/articles/agent-harness |
| S14 | shadcn/ui · Message Scroller | https://ui.shadcn.com/docs/components/base/message-scroller |
| S15 | shapeof.ai · Citations | https://www.shapeof.ai/patterns/citations |
| S16 | Google PAIR Guidebook · Explainability + Trust | https://pair.withgoogle.com/chapter/explainability-trust/ |
| S17 | shadcn/ui · shimmer utility | https://ui.shadcn.com/docs/utils/shimmer |
| S18 | NN/g · Explainable AI in Chat Interfaces (2025-12) | https://www.nngroup.com/articles/explainable-ai/ |
| S19 | shapeof.ai · Suggestions | https://www.shapeof.ai/patterns/suggestions |
| S19a | NN/g · Executing UX Animations: Duration and Motion | https://www.nngroup.com/articles/animation-duration/ |
| S19b | Material Design 3 · Easing and duration tokens | https://m3.material.io/styles/motion/easing-and-duration/tokens-specs |
| S20 | Apple HIG · Loading | https://developer.apple.com/design/human-interface-guidelines/loading |
| S21 | NN/g · Response Times: The 3 Important Limits | https://www.nngroup.com/articles/response-times-3-important-limits/ |
| S22 | NN/g · Skeleton Screens 101 | https://www.nngroup.com/articles/skeleton-screens/ |
| S23 | Cloudscape · Artifact previews | https://cloudscape.design/gen-ai/patterns/artifact-previews |
| S24 | Cloudscape · Generative AI loading states | https://cloudscape.design/patterns/genai/genai-loading-states/ |
| S25 | Cloudscape · Agent management (2026-06) | https://cloudscape.design/gen-ai/patterns/agent-management/ |
| S26 | Cloudscape · User authorized actions (2026-09 更新) | https://cloudscape.design/gen-ai/patterns/user-authorized-actions/ |
| S27 | Statecraft · Command Palette | https://statecraftux.com/patterns/command-palette |
| S28 | Apple HIG · Split views | https://developer.apple.com/design/human-interface-guidelines/split-views |
| S29 | MDN · prefers-reduced-motion | https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion |
| — | assistant-ui 文档总览（仅确认其定位：可编辑的 thread/composer 组件 + 处理流式、工具调用、附件、历史的 runtime） | https://www.assistant-ui.com/docs |

**引用说明**：标 [未核] 的两处（NN/g Qwen 研究、NN/g 站内 chatbot 10 条准则）只看到搜索摘要、未打开全文，不计入来源表，正式 skill 中建议删去或补读。S13 NN/g Agent Harness 已打开，补充要点："若用户可取消任务，要定义什么会停止、已完成的动作如何处理；与工程一起决定哪些动作需审批以及审批如何被强制执行。"

## 6. 未覆盖 / 局限
- **未打开**：Notion AI、Linear 的设计博客正文（用 Linear AIG 替代）；UX Collective 文章；NN/g 关于 AI 聊天的其他全文（Qwen 研究、Chatbot 10 准则只见摘要）；PAIR 的 Feedback + Control、Errors 章节（仅打开 Explainability + Trust）；HAX 每条准则的详情页（仅读 18 条标题与一句话说明）。
- **流式文本动效的具体毫秒数**没有找到权威来源，3.3 中相关建议属综合推导。
- M3 easing 体系已被官方标为"不再维护"（转向弹簧），引用其 cubic-bezier 值时注意这一点。
- Vercel AI SDK Elements 已宣布弃用，新项目组件命名以 shadcn/ui AI Elements 为准。
