# dsh-022-rc5-jev-models 决策记录

## 选择复用 DSH 已配置 pi-ai classifier

DSH 主模型目录只服务聊天；pi-ai 的 Jev/classifier-only 模型不会通过 `ctx.llm.listModels()` 出现。因此插件从 redacted `llm-pi-ai.providers` 与 pi-ai 公共内建目录构建自己的选择列表，不注册第二个 DSH provider。

选择只保存 `{ provider, model }`。endpoint、header 与 credentialRef 随请求重新解析；credential 从 DSH credentials 读取，不复制到插件配置或网络记录。provider 的显式 `models` 是整表替换；不额外声称任意聊天配置具有 typed-decision 能力。

## 保留旧连接与请求审计

旧 `'jev'` 自定义端点身份保持不变。新选择使用 `'jev-configured'`，连接身份加入 `configuredProvider`，防止不同 provider 的同名模型误复用 stage 历史。

调用经 pi-ai `Models.classify()` 使用真实 provider transport。自定义 fetch 保留 redirect:error、状态码、requestId、原始响应和 2 MB 上限；`onPayload` 记录真正请求体；ClassifierResult 进入现有 ledger 与重放。失败不自动回退，审批边界不变。

## rc.5 兼容方式

- 两份 manifest 开发基线升级 rc.5，peer 保留旧版本；Cordis/Loader peer 扩展而非删除旧范围。
- `AgentRegistry.roots` 删除后，用公开 `list()`/`get()` 实现 root 过滤，同时排除 subagent origin 与 parentSession。
- LlmError 构造收紧后，用 `LlmError.fromFailure()` 保留插件领域错误码。
- 测试读取 `Fiber.effectiveConfig`，因为 rc.5 `Fiber.config` 是未应用默认值的 raw input。
- rc.5 Subagents 返回 activation name；测试用 `namesOf`/`resolveName` 获取 durable child id。
- ShellEnv 要求 profile installAnchor；fixture 补齐而不修改 DSH。
- 不实现 `Agent.interruptResponse()`；rc.5 没有该公开能力，插话继续默认关闭且不绕过 Host。

## 不采用方案

- 不把 Jev classifier 加入 DSH `/model`：现有 adapter 只接受插件 nonce，普通 Agent 请求会失败。
- 不新增一套自定义 Jev 多连接配置：重复 endpoint/凭据系统，不能直接满足“选择 DSH 已配置模型”。
- 不按模型名字符串猜 transport：使用 pi-ai 内建 classifier API，避免伪造能力。

## 状态

`implemented`：确定性验证与正式 `0.2.2-rc.5` smoke 已通过；发布与在用户 profile 中启用仍需单独授权。
