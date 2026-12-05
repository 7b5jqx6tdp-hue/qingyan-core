# 青砚 Core · Qingyan Core

青砚是一款 macOS 个人 AI 工作站，把项目会话、侧聊、交付文件和 AI 执行记录放在同一个工作区。本仓库公开其中的 TypeScript 核心模块。桌面测试版通过 GitHub Release 提供下载。

[下载桌面测试版](https://github.com/7b5jqx6tdp-hue/qingyan-core/releases/tag/v0.58.0-alpha.1) · [快速开始](#快速开始) · [反馈问题](https://github.com/7b5jqx6tdp-hue/qingyan-core/issues)

## 界面示例

![青砚工作台。左侧是山城遗迹项目，中间是关卡设计主会话，右侧是讨论支路奖励的侧聊。](docs/images/workspace-side-chat.png)

“山城遗迹”是隔离的虚构试玩案例。主聊整理关卡路线，侧聊单独讨论奖励布局，结论可以引用回主聊。

<details>
<summary>查看工作摘要</summary>

![青砚工作摘要显示本轮计划、后台任务、子代理和会话附件。](docs/images/work-summary.png)

</details>

## 公开模块

| 模块 | 作用 |
| --- | --- |
| [Harness 契约](src/harnessContracts.ts) | 定义连接身份、执行能力、运行状态和权限策略。 |
| [工作事件 v2](src/workEventsV2.ts) | 校验版本化事件并把执行过程投影为可回放记录。 |
| [审批匹配](src/approvalMatching.ts) | 使用运行、Harness、连接和提供方标识关联审批。 |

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
