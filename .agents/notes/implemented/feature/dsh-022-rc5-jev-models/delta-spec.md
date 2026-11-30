# dsh-022-rc5-jev-models 增量规格

## 配置模型

- 新增 `JevModelRef = { provider: string; model: string }`。
- `JevConfigValues.configuredJevModel?: JevModelRef | null`。
  - `null` 或缺失：保留旧 `'jev'` 自定义连接身份。
  - 非空：使用 `'jev-configured'`，连接身份另带 `configuredProvider`。
- 目录项只含 provider/model/展示名/baseUrl，不含 header、apiKeyEnv 或凭据值。
- `listConfiguredJevModels()` 读取 redacted `llm-pi-ai` settings，枚举 pi-ai 内建 classifier；provider 的显式 `models` 是整表替换。
- 仅 id/name 表明 Jev 的分类模型进入目录；不对任意聊天模型伪造 typed-decision 能力。
- `refreshConfiguredModels()` 在目录读取、诊断、保存/测试凭据、业务判断和 stage 输入准备前刷新；监听 loader selection 与 settings 更新。

## 请求与重放

- 使用 pi-ai `Models.classify()` 与匹配的内建 provider transport。
- endpoint 优先级：profile.baseURL → classifier template.baseUrl → provider.baseUrl。
- credentialRef 必须来自 profile.apiKeyEnv；每次请求从 DSH credentials 解析，不保存 key。
- 只把 classifier 所需的 model baseUrl 覆盖到克隆模型；profile header 仅进入内部请求。
- `maxRetries: 0`；自定义 fetch 保留 redirect:error、状态码、requestId、原始文本和 2,000,000-byte 上限。
- `onPayload` 记录真正发送给 provider 的 packet，而不是插件预设 packet。
- ClassifierResult 进入 network ledger；choice/score/bool 转换为现有 JevAnswer。
- configured 重放校验 questionIds、原始响应与 classifierResult；legacy Jev packet 兼容规则继续有效。
- 配置模式下插件凭据写入入口拒绝操作，提示在 DSH 模型设置中管理。

## rc.5 兼容

- DSH devDependency 与 Typert/typecheck 基线升级 `0.2.2-rc.5`，peer 保留旧范围。
- Cordis `4.1.0`、Loader `1.1.0`；保留旧 peer。
- `AgentRegistry.roots` 删除：`root-agents.ts` 用 `list()` + subagent origin/parentSession 过滤，并保留 `get(id)` 精确校验。
- LlmError 构造收紧：用 `LlmError.fromFailure()` 保留插件领域错误码，避免 UI/ledger 语义退化。
- 测试 fixture 从 raw `Fiber.config` 改用 `Fiber.effectiveConfig`，以读取 default/volatile/dict 字段。
- rc.5 Subagents 返回 activation name，测试用公开 `namesOf`/`resolveName` 解析 durable child id。
- ShellEnv 需要 profile installAnchor；workspace fixture 补齐。
- Typert package files 包含 remote-client `.d.ts.map`；Jev 数据形状使用结构兼容的 type alias。

## 非目标

- 不把 Jev 加入 DSH 聊天主模型目录。
- 不实现 `Agent.interruptResponse()`；rc.5 无此公开能力，插话功能继续默认关闭且不绕过 Host。
- 不自动为任意 `jev-*` chat 配置宣称 typed-decision 支持。
- 不改变旧自定义 Jev/Luna 的请求协议、默认开关或审批边界。
