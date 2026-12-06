---
name: Bug Report
about: 反馈皮肤遮挡、注入失败或兼容问题
title: "[Bug] "
labels: bug
---

## 环境信息
- 操作系统（macOS / Windows 及版本）：
- WorkBuddy 客户端版本（例如 5.12.3）：
- Node.js 版本：

## 问题描述
请简要描述遇到的问题（如某个新页面出现不透明遮挡、启动超时等）。

## 诊断信息
请附上以下命令的输出（注意先去除隐私信息）：

```bash
node cli.mjs doctor --json
node cli.mjs status --json
```

如属于页面遮挡问题，可附带 `node scripts/tools/dom-probe.mjs 9342` 的输出与截图。
