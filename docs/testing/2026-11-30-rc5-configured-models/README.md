## 直接答案

本次将插件的精确开发基线从 DSH `0.2.2-alpha.2` 升至 `0.2.2-rc.5`，并新增“判断模型直接复用 DSH 已配置的 Jev 服务”的能力：设置页不再要求手填 Jev 地址与模型，而是列出 DSH 模型设置中已配置、且提供 Jev 类判断模型的服务与模型，保存结果只含 `provider` 与 `model` 标识，地址与凭据在请求时仍由 DSH 解析。旧的手填连接与 Luna 行为保持不变。

同一份正式根包已在 `0.2.2-rc.5` 上通过官方安装、九个 Host 组件激活、六个固定场景的 Host 检查，以及真实 Web 检查（插件设置、判断记录、阶段导航与返回聊天）。本轮使用本地固定主模型与回环判断服务，真实模型调用为 **0**。[结构化结果](results.json)记录本次已完成的验证。

## 版本与运行对象

插件基线为 `main` 的 `a80edfa1bfe9c4e32950576a11117869c26ffd3d`。本轮环境为 macOS、Node.js `24.21.0`、pnpm `11.7.0` 和 Playwright Chromium `156.0.8078.4`；正式包沿用根安装入口 `@dsh-jev/plugin@0.1.0`。

DSH 开发依赖、允许安装的版本与实际验证版本分别记录：两份 manifest 的开发依赖与类型检查基线为精确值 `0.2.2-rc.5`（Cordis `4.1.0`、Loader `1.1.0`），peer 声明在保留既有精确版本的同时追加 `0.2.2-rc.5` 与对应 Cordis/Loader 版本，本轮仅对 `rc.5` 执行正式包检查，不以开放范围承诺其他版本通过。

## 本次更新

**Harness 兼容。** `0.2.2-rc.5` 收紧了失败码与 Agent 注册表接口：`LlmError` 不再接受自定义字面量码，`AgentRegistry` 不再提供 `roots`。插件改用 `LlmError.fromFailure` 承载既有的 `NETWORK`、`FEATURE_DISABLED`、`WRITE_FAILED` 等领域码，并以 `agents.list()` 加子代理来源过滤重建根 Agent 判定，公开行为与既有失败码契约不变。测试装置同步改用 Fiber 的 `effectiveConfig`。

**已配置判断模型。** 新增 `configuredJevModel: { provider, model } | null`。非空时判断连接标识为 `jev-configured` 并携带 `configuredProvider`；模型目录从 DSH `llm-pi-ai` 设置的已配置服务派生，只保留其内建判断模型中标识或名称含 Jev 的条目，并遵循服务级 `baseURL`、`headers` 与 `apiKeyEnv`。请求经 pi-ai 的公共 `Models.classify` 发出，保留单次尝试、非回流式重放、两兆字节响应上限与原始响应审计；凭据始终由 DSH 凭据服务按 `apiKeyEnv` 解析，插件不写入、不读取明文。

**指令证据。** 兼容 `rc.5` 将指令消息标记为 `agent-instructions` 的形式；此前只在存在活动指令插件实例时读取指令文件，现在两种来源都会进入判断证据，项目规则缺失导致的误判不再出现。

## 本轮已执行检查

| 检查 | 实际结果 |
| --- | --- |
| `pnpm install` | 通过；`@earendil-works/pi-ai` 解析为 `1.4.0`，实现只使用 `1.3.0` 与 `1.4.0` 共有的公共接口 |
| `pnpm run typecheck` | 通过；Host 与 Client 均使用 `rc.5` 开发依赖 |
| `pnpm test` | 35 个文件、514 个用例通过 |
| `pnpm run test:compatibility --version 0.2.2-rc.5` | 通过；重建正式包并检查官方安装、Host 与 Web |
| 正式包与 runtime 一致性 | 正式包 `d67267e8…` 安装成功；受跟踪 `runtime/` 由同一份源码重建 |
| GitHub 安装入口 | 根包 `files` 补充 `docs/images/*.png`，包内 README 引用的功能截图不再返回 404 |

## 复跑入口

从源码准备依赖、构建正式包并执行精确版本检查：

```sh
pnpm install
pnpm run typecheck
pnpm test
node scripts/validation/compatibility-smoke.mjs --version 0.2.2-rc.5 --artifacts .artifacts/compat-rc5
```

[兼容性 smoke 指南](../compatibility-smoke/README.md)说明 Chromium 准备、可丢弃目录、支持版本选择和失败判定。浏览器检查需要与 Playwright 版本匹配的 Chromium；本次首轮失败即因缺少对应 headless shell，执行 `playwright install chromium` 后通过。

## 边界与验证

本次检查使用临时 DSH home、Agent home、workspace 和夹具凭据，没有调用真实主模型或判断服务，也没有读取或修改真实用户 profile。通过结果支持 `0.2.2-rc.5` 在所测 macOS 环境中的正式包安装、Host 接入与已检查的 Web 页面；不证明 12 项功能的真实业务效果、自然任务判断质量、总 token 或成本收益。

已配置判断模型的目录派生依赖 DSH 模型设置的实际内容：本轮既以夹具服务验证“可枚举、可选择、保存后仍解析为同一身份”的确定性路径，也在一个真实桌面 profile 的只读枚举中确认两个已配置的 Jev 模型按 `provider`/`model` 正确出现，且未读取任何凭据值。没有验证真实 Jev 服务可用性、限额或计费；当已配置服务并非内建判断协议时，插件沿用其配置地址与模型标识，协议是否被服务端接受由该服务决定。旧的手填连接与 Luna 两种 API 保持原有协议和记录语义，本轮未改变其线上行为。

公开报告和网站只包含脱敏摘要，不镜像原始 Session、临时认证地址、凭据或本机实验路径。
