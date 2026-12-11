# 开发与验证

公开 Core 使用 TypeScript 和 ESM。开发验证可以在 Node.js 中完成。需要 Node.js 22 或更新版本，以及 npm。

## 从干净检出开始

```sh
git clone https://github.com/7b5jqx6tdp-hue/qingyan-core.git
cd qingyan-core
npm ci
npm test
```

`npm ci` 按锁文件安装开发依赖。`npm test` 先用 TypeScript 严格模式构建，再运行 Node 自带的测试运行器。只需要生成代码和类型声明时可用 `npm run build`，产物位于 `dist/`。

| 路径 | 用途 |
| --- | --- |
| `src/index.ts` | 查看模块对外导出的 TypeScript API。 |
| `contracts/harness-feature-ids.json` | 核对跨层共享的能力 ID。 |
| `test/core.test.mjs` | 查看现有的审批关联和事件解码测试。 |
| `docs/modules/` | 阅读模块的职责、边界和示例。 |

这个仓库以源码构建为入口。构建后可在仓库根目录从 `./dist/index.js` 导入，类型声明入口为 `dist/index.d.ts`。

## 运行文档示例

先执行 `npm run build`。用 `node --input-type=module` 从标准输入运行。把下面的两行 JavaScript 换成任一模块文档中的完整示例即可。

```sh
node --input-type=module <<'JS'
import { FEATURE_IDS } from './dist/index.js';
console.log(FEATURE_IDS.cancellationTurn);
JS
```

成功时会输出 `cancellation.turn`。模块页中的断言示例正常通过时直接退出。

## 修改时如何选择验证

| 修改位置 | 核对内容 |
| --- | --- |
| Harness 能力与身份 | 登记表与 `FEATURE_IDS` 一致。缺失、不可用和实验能力保持各自语义。验证两个取消能力可以独立开启。 |
| 执行策略 | 用合法输入、无效字段和旧 `text-only` 记录各验一次。涉及重复显示选项时，核对原生策略 ID 是否保留区分。 |
| 审批 | 使用相同运行 ID、不同连接的请求核对筛选结果。检查释放在途标记后可继续处理，以及停止后拒绝新的获取。 |
| 工作事件 | 给新增事件构造最小有效输入与无效载荷。用有序序列检查选择器和终态，涉及实时更新时一并检查跨运行帧与清理后的行为。 |
| 轮次数据类型 | 运行严格构建，检查公开声明与调用示例。涉及附件、额度或用量时核对缺失字段的处理。 |

当前自动测试覆盖完整路由匹配和两种 v2 解码结果。模块页的示例补充了取消能力、旧策略读取、审批在途状态及重复事件归并的验证路径。

## 桌面试用

桌面包从 [GitHub Releases](https://github.com/7b5jqx6tdp-hue/qingyan-core/releases) 下载。界面、真实 Harness 连接和 macOS 原生操作用桌面版单独验证。

1. 使用自己创建的测试项目和示例文件，打开主聊和右侧多标签侧聊，把一条侧聊结论引用回主聊。
2. 选中一段模型回复发起「即时问答」，观察浮卡随滚动贴边限位、外点收起与通过原文下划线角标重开；点击正文里的图片或文档交付项核对窗口内预览，以及回复结束后按 `/` 聚焦原生输入。
3. 用可用的测试连接处理一个小任务，打开工作摘要，观察本轮计划、滚动进展、记录和附件能否对应到正确会话。
4. 观察两种状态下的界面。运行时查看任务或子代理状态，运行结束后回看对应的记录。连接具备相应能力时，可以用测试请求检查取消或审批。

提交问题时建议给出版本、复现步骤、预期与实际结果。截图可用虚构内容，方便公开分享。

[现有测试](../test/core.test.mjs) · [案例截图](../README.md#界面示例) · [架构纵览](architecture.md)
