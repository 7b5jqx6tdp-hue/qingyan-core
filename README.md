# 青砚 Core · Qingyan Core

青砚是一款基于 Rust（Tauri）与 macOS 原生输入层构建的个人 AI 工作站，把项目会话、右侧多标签侧聊与资料区、原文划词即时问答、文档内联批注、窗口内文件预览以及 AI 执行记录放在同一个工作区。本仓库公开其中的 MIT TypeScript 核心契约与事件投影模块，桌面测试版通过 GitHub Release 提供下载。

[下载桌面测试版](https://github.com/7b5jqx6tdp-hue/qingyan-core/releases/tag/v0.58.9-alpha.1) · [快速开始](#快速开始) · [架构纵览](docs/architecture.md) · [反馈问题](https://github.com/7b5jqx6tdp-hue/qingyan-core/issues)

## 界面示例

![青砚 0.58.9 工作台。左侧是一体化项目侧栏与山城遗迹项目，中间是关卡设计主会话，右侧辅助区以标签页承载讨论支路奖励的侧聊。](docs/images/workspace-side-chat.png)

“山城遗迹”是隔离的虚构试玩案例。主聊整理关卡路线，右侧辅助区用标签页并排承载侧聊与项目资料，侧聊结论可以带来源引用回主聊。

<details>
<summary>查看原文即时问答</summary>

![选中正文段落就地展开的液态玻璃即时问答浮卡，原文保留下划线与重开角标。](docs/images/quick-answer.png)

选中回复中的任意句子即可在锚定原文的液态玻璃浮卡中就地追问，卡片随滚动贴边限位，关闭后可随时从原文下划线角标重开，不打断主线对话。

</details>

<details>
<summary>查看工作摘要</summary>

![青砚工作摘要显示本轮计划、后台任务、子代理和会话附件。](docs/images/work-summary.png)

</details>

## 工作区特性

- **一体化项目侧栏与右侧辅助标签**：项目、定时与空间整合进单侧栏导航；右侧辅助区采用浏览器式多标签页组织侧聊与参考资料，侧聊结论可引用回主会话。
- **原文即时问答与内联批注**：选中回复段落即可接入当前会话所用的 Harness 与模型就地追问，问答记录与原文下划线绑定并可随时重开；文档阅读支持零延迟滚动的内联批注角标。
- **液态玻璃输入与原生聚焦**：输入胶囊、问答浮卡与批注抽屉采用统一液态玻璃材质；macOS 上通过 AppKit 原生输入层承接输入，回复结束后按 `/` 可直接展开并聚焦继续提问。
- **窗口内文件预览与滚动进展**：正文中的图片与文档交付项可在原窗口内直接预览；标准执行记录自动滚动收敛最近进展，顶栏工作摘要集中展示计划、后台任务、子代理、附件与本轮更改。

## 技术文档

| 文档 | 内容 |
| --- | --- |
| [架构纵览](docs/architecture.md) | 桌面工作流、Harness 和 Core 的职责，以及一轮执行如何进入工作摘要。 |
| [桌面工作台](docs/workstation.md) | 用一个虚构试玩项目串起项目、侧聊、即时问答、引用、文件预览和工作摘要。 |
| [Harness 契约](docs/modules/harness.md) | 连接身份、运行请求、能力声明、取消语义和额度快照。 |
| [执行策略](docs/modules/execution-policy.md) | 工作模式、目录和审批设置的校验，以及原生策略标识。 |
| [审批匹配](docs/modules/approvals.md) | 请求关联、同一运行的审批串行化，以及停止后的状态。 |
| [工作事件与投影](docs/modules/work-events.md) | v2 事件如何解码、归并和投影，旧格式与实时帧各自怎样消费。 |
| [模型、附件和用量类型](docs/modules/turn-data.md) | 随轮次传递的数据结构，以及缺省字段的含义。 |
| [开发与验证](docs/development.md) | 从干净检出构建、执行示例、核对契约和手动验证桌面版。 |

各运行时适配器保留自身的 Agent Loop。Core 提供共同的接口和事件语义。

## 快速开始

### 试用桌面版

1. 从 [Release](https://github.com/7b5jqx6tdp-hue/qingyan-core/releases/tag/v0.58.9-alpha.1) 下载 `Qingyan-0.58.9-alpha.1-macos-arm64.zip` 和 `SHA256SUMS.txt`。需要 Apple Silicon 和 macOS 12 或更新版本。
2. 在下载目录执行 `shasum -a 256 -c SHA256SUMS.txt`，解压后打开 `青砚.app`。此测试版使用临时签名，尚未经过 Apple 公证，macOS 可能阻止首次打开。
3. 新建项目或会话。要运行模型，在连接设置中接入所用的 Harness。

### 构建和验证 Core

需要 Node.js 22 或更新版本。

```sh
git clone https://github.com/7b5jqx6tdp-hue/qingyan-core.git
cd qingyan-core
npm ci
npm test
```

构建后的模块入口为 `dist/index.js`，类型声明为 `dist/index.d.ts`。两项测试覆盖事件校验和审批运行身份匹配。

## 维护与许可

青砚由 [@7b5jqx6tdp-hue](https://github.com/7b5jqx6tdp-hue) 维护。公开核心采用 [MIT 许可证](LICENSE)。桌面分发包附带第三方许可。
