# dsh-022-rc5-jev-models 目标对齐

## 用户目标

1. 优化 `colin4k/dsh-jev-plugin`，支持 DeepSeek Harness `0.2.2-rc.5`。
2. 在插件的 DeepSeek Harness 设置页中，选择 DSH 已配置的任意 Jev 分类模型。

## 完成口径

- rc.5 的正式类型检查、构建、测试与隔离 profile smoke 通过；旧 peer 范围仍保留。
- 插件设置页能从 `llm-pi-ai` 的 redacted providers 配置列出已配置的 Jev classifier。
- 选择只保存 `{ provider, model }`；endpoint、headers 与 credentialRef 每次从当前 DSH 配置解析，key 不写入插件配置或 ledger。
- 调用复用 pi-ai 公共 classifier transport，保留插件现有 nonce、原始网络审计、重放、无自动回退和审批边界。
- 自定义 Jev 与 Luna 旧连接保持兼容；不把 classifier 混入 DSH 聊天主模型选择器。
- 中英文 README、包参考、runtime bundle 与本规划记录同步。

## 状态

`implemented`：实现与确定性验证完成，记录于 [2026-11-30 Harness 兼容报告](../../../../docs/testing/2026-11-30-rc5-configured-models/README.md)；`pnpm run typecheck` 通过，`pnpm test` 35 文件 514 用例通过，`0.2.2-rc.5` 正式包 Host 与 Web 检查通过，真实模型调用 0。尚未发布或在用户 profile 中启用。
