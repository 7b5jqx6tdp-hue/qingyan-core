# 青砚 Core · Qingyan Core

青砚是一款 macOS 个人 AI 工作站，把项目会话、侧聊、交付文件和 AI 执行记录放在同一个工作区。本仓库公开其中的 TypeScript 核心模块。桌面测试版通过 GitHub Release 提供下载。

[下载桌面测试版](https://github.com/7b5jqx6tdp-hue/qingyan-core/releases/tag/v0.58.0-alpha.1) · [快速开始](#快速开始) · [架构纵览](docs/architecture.md) · [反馈问题](https://github.com/7b5jqx6tdp-hue/qingyan-core/issues)

## 界面示例

![青砚工作台。左侧是山城遗迹项目，中间是关卡设计主会话，右侧是讨论支路奖励的侧聊。](docs/images/workspace-side-chat.png)

“山城遗迹”是隔离的虚构试玩案例。主聊整理关卡路线，侧聊单独讨论奖励布局，结论可以引用回主聊。

<details>
<summary>查看工作摘要</summary>

![青砚工作摘要显示本轮计划、后台任务、子代理和会话附件。](docs/images/work-summary.png)

</details>

## 技术文档

| 文档 | 内容 |
| --- | --- |
| [架构纵览](docs/architecture.md) | 桌面工作流、Harness 和 Core 的职责，以及一轮执行如何进入工作摘要。 |
| [桌面工作台](docs/workstation.md) | 用一个虚构试玩项目串起项目、侧聊、引用、文件和工作摘要。 |
| [Harness 契约](docs/modules/harness.md) | 连接身份、运行请求、能力声明、取消语义和额度快照。 |
| [执行策略](docs/modules/execution-policy.md) | 工作模式、目录和审批设置的校验，以及原生策略标识。 |
| [审批匹配](docs/modules/approvals.md) | 请求关联、同一运行的审批串行化，以及停止后的状态。 |
| [工作事件与投影](docs/modules/work-events.md) | v2 事件如何解码、归并和投影，旧格式与实时帧各自怎样消费。 |
| [模型、附件和用量类型](docs/modules/turn-data.md) | 随轮次传递的数据结构，以及缺省字段的含义。 |
| [开发与验证](docs/development.md) | 从干净检出构建、执行示例、核对契约和手动验证桌面版。 |

各运行时适配器保留自身的 Agent Loop。Core 提供共同的接口和事件语义。

## 快速开始

### 试用桌面版

1. 从 [Release](https://github.com/7b5jqx6tdp-hue/qingyan-core/releases/tag/v0.58.0-alpha.1) 下载 `Qingyan-0.58.0-alpha.1-macos-arm64.zip` 和 `SHA256SUMS.txt`。需要 Apple Silicon 和 macOS 12 或更新版本。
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
