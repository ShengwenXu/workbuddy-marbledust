<div align="center">

# WorkBuddy MarbleDust

**非侵入式 WebGL 古典大理石粒子皮肤 · 专为腾讯 WorkBuddy 桌面端打造**

*A zero-dependency, non-invasive WebGL monochrome classical particle skin for Tencent WorkBuddy (macOS & Windows).*

![Platform](https://img.shields.io/badge/Platform-macOS%20%7C%20Windows-111318?style=flat-square)
![Node](https://img.shields.io/badge/Node.js-%3E%3D20-111318?style=flat-square)
![Dependencies](https://img.shields.io/badge/Dependencies-0-111318?style=flat-square)
![License](https://img.shields.io/badge/License-MIT-111318?style=flat-square)

[实机预览](#实机预览) · [字体与阅读优化](#对话字体与阅读配色优化) · [一句话让 Agent 安装](#一句话让-agent-一键安装) · [快速开始](#快速开始) · [内置主题](#内置主题预设) · [永久快捷启动](#永久快捷启动重启不掉皮肤) · [安全边界](#原理与安全边界)

</div>

---

## 实机预览

- **动态演示视频（1600×1000 · 90fps MP4）**：[点击观看完整交互宣传视频 (`docs/demo/workbuddy-marbledust-demo.mp4`)](./docs/demo/workbuddy-marbledust-demo.mp4)，演示鼠标拖拽气流尾迹、点击涟漪、右下角胶囊自动收起与展开、雕塑流体变形、克制单色对话排版及深浅模式切换。

<p align="center">
  <img src="docs/images/preview-chat-dark.png" alt="WorkBuddy MarbleDust 深色对话排版与矿物色代码高亮" width="900"><br>
  <sub><b>深色对话模式（Smoked Obsidian）</b> · 编排单色字重层级与低饱和矿物色词法着色</sub>
</p>

<p align="center">
  <img src="docs/images/preview-chat-light.png" alt="WorkBuddy MarbleDust 浅色对话排版与矿物色代码高亮" width="900"><br>
  <sub><b>浅色对话模式（Alabaster Archival）</b> · 素白磨砂行内胶囊与典藏墨水语法配色</sub>
</p>

<p align="center">
  <img src="docs/images/preview-dark-thinker.png" alt="WorkBuddy MarbleDust 深色默认首页（沉思者）" width="900"><br>
  <sub><b>黑曜石深色首页</b> · <code>03/06 沉思者</code> · 轻磨砂侧栏与极简悬浮控制胶囊</sub>
</p>

<p align="center">
  <img src="docs/images/preview-light-veiled.png" alt="WorkBuddy MarbleDust 浅色石膏首页（面纱）" width="900"><br>
  <sub><b>雪花石膏浅色首页</b> · <code>04/06 面纱</code> · 素雅单色石膏点画质感</sub>
</p>

---

## 为什么选择 WorkBuddy MarbleDust

| 维度 | 说明 |
|---|---|
| **实时 WebGL 粒子引擎** | 亮度 + Sobel 边缘重要性采样（无网格摩尔纹），约 14.5 万微粒自适应渲染，附 Canvas 2D 降级与后台自动暂停 |
| **物理气体尾迹交互** | 无状态顶点着色器计算鼠标气流尾迹，点击空白处触发扩散涟漪，完全不拦截原生控件操作 |
| **6 尊古典雕塑流体变形** | 内置持矛神像、翼使、沉思者、面纱、仰望、大卫（MIT 许可），弧线平滑变形轮播，也支持导入任意自定义图片 |
| **克制编排排版与矿物代码配色** | 正文回归字重与明度层级（摒弃高饱和彩色底块），行内代码采用中性磨砂片，代码块采用 Flexoki / Vesper 风格低饱和矿物色（陶土、钢蓝、苔绿、暖赭石），深浅背景久看不累 |
| **默认深色 + 自动收起微胶囊** | 默认 Smoked Obsidian 深色模式，右下角控制胶囊闲置 3 秒自动收起为 28px 磨砂圆点，悬停、点击或按 `[` / `]` 平滑展开（`‹ 03/06 沉思者 › \| ☀ ⏸`） |
| **全页面深度去遮挡** | 完整适配 WorkBuddy 5.2+ / 5.12+ 首页、会话页、助理、定时任务、资料库与发现页，背景微粒全界面贯通 |
| **非侵入 + 零依赖跨平台** | 仅通过 `127.0.0.1` 回环 CDP 注入，不修改官方安装包与签名，支持 macOS 与 Windows，零 npm 依赖 |
| **Agent 一键安装协议** | 内置 `AGENT_INSTALL.md`、`AGENTS.md`、`SKILL.md` 与 `--detached` 自重启安全模式，发给任意 AI Agent 即可装好 |

---

## 对话字体与阅读配色优化

为了让长篇对话与代码阅读在粒子背景之上保持高清晰度且久看不累，MarbleDust 同时覆盖 WorkBuddy 5.12 的 `.cr-markdown` / `.cr-code-like-box` / Prism `.token.*` 与 5.2+ 的 `.cb-markdown` / Highlight.js `.hljs-*`，构建了一套克制的双模式编排体系：

<p align="center">
  <img src="docs/images/typography-guide.png" alt="WorkBuddy MarbleDust 双模式字体排版与矿物配色体系说明" width="900"><br>
  <sub><b>双模式编排单色与矿物代码配色说明</b> · 左侧黑曜石深色（Smoked Obsidian），右侧雪花石膏浅色（Alabaster Archival）</sub>
</p>

- **中英混排字体栈与阅读节奏**：正文优先调用 `Inter`、`IBM Plex Sans`、`HarmonyOS Sans SC`、`PingFang SC`，启用 `cv02` 至 `cv11` 光学字形特性，搭配 `1.78` 行距、`0.01em` 正文字距与 `-0.02em` 标题紧缩字距，长段落层次分明。
- **摒弃霓虹底块的单色字重层级**：`strong` 依靠纯白 / 深墨字重对比突出，`em` 使用静灰 / 炭灰斜体，行内 `code` 采用中性磨砂片而非高饱和彩色胶囊，仅在链接、可点击文件路径与 `<mark>` 上保留极低饱和度的钢蓝 / 羊皮纸色相。
- **低饱和矿物色代码高亮**：代码块统一采用 `JetBrains Mono`、`IBM Plex Mono`、`SF Mono` 等宽字体（`1.72` 行距 + 连字支持），参考 Flexoki 与 Vesper 色板为深浅模式分别调校陶土、钢蓝 / 普鲁士蓝、鼠尾草 / 苔藓绿、暖砂 / 赭石等低饱和矿物色，同时在代码块、表格与引用块内关闭正文文字投影，保证字符边缘锐利清晰。
- **双模式深度同步**：点击切换深浅模式时同步翻转 WorkBuddy 5.12 的 `.agent-ui-theme` 与 `.cr-theme[data-cr-theme]` 容器，侧栏标题、图标、对话正文与代码色板一步到位。

---

## 一句话让 Agent 一键安装

直接将下面这段话发送给你的 AI Agent（支持 WorkBuddy、Claude Code、Antigravity、Cursor、Codex 等）：

```text
请帮我安装并启用 WorkBuddy MarbleDust 皮肤仓库：https://github.com/ShengwenXu/workbuddy-marbledust
请先阅读仓库里的 AGENT_INSTALL.md，按其中的跨平台步骤运行预检并一键启用默认深色主题 gallery-monochrome。如果你当前正运行在 WorkBuddy 内部，请务必加上 --detached 参数，避免重启中断流程。
```

完整的自动化命令、机器可读 `--json` 输出格式与安全规范见 [`AGENT_INSTALL.md`](./AGENT_INSTALL.md)。

---

## 快速开始

### 环境要求

- **操作系统**：macOS 或 Windows 10/11
- **客户端**：官方腾讯 WorkBuddy 桌面端（已实测适配 5.12.3，兼容 5.2.x）
- **运行时**：零额外前置安装（脚本会自动探测系统 Node.js >= 20，未安装时自动回退使用 WorkBuddy 内置的 Node 22；远程安装脚本在未安装 Git 时也会自动回退下载 GitHub 压缩包，无需 `npm install`）

### macOS

**方式 A：一行命令直接安装并启用（无需预装 Git 或 Node.js）**

```bash
curl -fsSL https://raw.githubusercontent.com/ShengwenXu/workbuddy-marbledust/main/install.sh | bash
```

**方式 B：克隆到本地后管理主题**

```bash
git clone https://github.com/ShengwenXu/workbuddy-marbledust.git
cd workbuddy-marbledust

# 1) 一键启动换肤（默认黑曜石深色模式，自动校验官方签名与 CDP 注入）
./install.sh
# 或
./scripts/mac/start.sh

# 2) 热切换主题（无需重启 WorkBuddy）
./scripts/mac/switch-theme.sh --list
./scripts/mac/switch-theme.sh --id statue-thinker
./scripts/mac/switch-theme.sh --id gallery-quiet

# 3) 导入任意图片，自动转为实时单色粒子背景
./scripts/mac/switch-theme.sh --image ~/Pictures/my-photo.jpg --name "我的粒子图"

# 4) 查看运行状态
./scripts/mac/status.sh

# 5) 一键无痕还原官方外观（关闭调试端口并以正常模式重启）
./scripts/mac/restore.sh
```

### Windows（一行安装、PowerShell 或双击 `.cmd`）

**方式 A：PowerShell 一行命令直接安装并启用（无需预装 Git 或 Node.js）**

```powershell
irm https://raw.githubusercontent.com/ShengwenXu/workbuddy-marbledust/main/install.ps1 | iex
```

**方式 B：克隆到本地后管理主题（也可直接双击 `scripts\win\start.cmd` / `restore.cmd`）**

```powershell
git clone https://github.com/ShengwenXu/workbuddy-marbledust.git
cd workbuddy-marbledust

# 1) 一键启动换肤（也可直接双击 scripts\win\start.cmd）
powershell -ExecutionPolicy Bypass -File .\install.ps1
# 或
powershell -ExecutionPolicy Bypass -File .\scripts\win\start.ps1

# 2) 热切换主题（无需重启 WorkBuddy）
powershell -ExecutionPolicy Bypass -File .\scripts\win\switch-theme.ps1 --list
powershell -ExecutionPolicy Bypass -File .\scripts\win\switch-theme.ps1 --id statue-david
powershell -ExecutionPolicy Bypass -File .\scripts\win\switch-theme.ps1 --image C:\path\to\photo.png --name "我的粒子图"

# 3) 查看运行状态
powershell -ExecutionPolicy Bypass -File .\scripts\win\status.ps1

# 4) 一键无痕还原（也可直接双击 scripts\win\restore.cmd）
powershell -ExecutionPolicy Bypass -File .\scripts\win\restore.ps1
```

### 统一跨平台 CLI（macOS / Windows 通用）

```bash
node cli.mjs doctor                         # 环境、客户端路径与签名自检
node cli.mjs start                          # 启动默认深色粒子画廊并校验
node cli.mjs start --id statue-thinker      # 指定预设启动
node cli.mjs start --detached               # 分离式重启（供 WorkBuddy 内置 Agent 调用）
node cli.mjs list                           # 列出全部预设与自定义主题
node cli.mjs switch --id gallery-quiet      # 热切换主题（免重启）
node cli.mjs switch --image ./photo.jpg     # 导入自定义图片并热切换
node cli.mjs status                         # 查看守护进程与 CDP 状态
node cli.mjs verify                         # 校验页面内 WebGL 粒子画布与样式状态
node cli.mjs install-launcher               # 创建 Dock / Spotlight（macOS）或桌面快捷方式（Windows）
node cli.mjs remove-launcher                # 移除快捷启动器
node cli.mjs restore                        # 清理全部注入并还原官方默认外观
```

所有子命令均支持追加 `--json` 输出结构化 JSON。

---

## 永久快捷启动（重启不掉皮肤）

由于本工具采用**非侵入式方案**（绝不修改官方 `WorkBuddy.app`、`WorkBuddy.exe`、`app.asar` 与代码签名），皮肤依赖启动参数 `--remote-debugging-port=9342`。如果退出 WorkBuddy 后直接点系统原来的官方图标，客户端会以无调试端口模式打开，皮肤不会自动挂载。

运行一次以下命令即可一劳永逸解决：

```bash
node cli.mjs install-launcher
```

- **macOS**：在 `~/Applications/` 自动生成带官方图标的 **`WorkBuddy MarbleDust.app`**。将其固定到程序坞（Dock）或通过聚焦搜索（Spotlight）启动，每次打开自动挂载皮肤。
- **Windows**：在桌面生成 **`WorkBuddy MarbleDust.lnk`** 快捷方式（可固定到任务栏），双击即静默启动带皮肤的 WorkBuddy。
- 随时可执行 `node cli.mjs remove-launcher` 清理启动器。

---

## 内置主题预设

| 主题 ID | 名称 | 特点与适用场景 |
|---|---|---|
| `gallery-monochrome` | 古典雕塑粒子画廊（默认） | 深色黑曜石默认，6 尊古典雕塑动态流体变形、鼠标尾迹、右下角极简切换胶囊 |
| `gallery-quiet` | 静谧画廊（低干扰节能版） | 较低粒子密度与微雾面面板，默认隐藏切换栏（仍可用 `[` / `]` 切换），适合长会话 |
| `statue-thinker` | 沉思者 | 单雕塑专注模式，关闭自动轮播，沉静深邃 |
| `statue-david` | 大卫 | 单雕塑专注模式，高对比大理石雕刻质感 |
| `statue-spear-deity` | 持矛神像 | 单雕塑专注模式，舒展宏阔构图 |
| `statue-veiled-marble` | 面纱 | 单雕塑专注模式，柔和细腻层次，深浅模式兼宜 |

**页面内快捷操作**：
- `[` / `]`：快速切换上一尊 / 下一尊雕塑（在输入框或代码编辑器内输入时自动忽略）。
- 右下角微胶囊：闲置 3 秒自动收起为 28px 磨砂圆点，悬停或点击圆点展开后可切换雕塑、点 `☀` / `☾` 切换深浅模式、点 `⏸` / `▶` 暂停或恢复轮播。

---

## 本地浏览器预览（免重启客户端）

无需启动或重启 WorkBuddy，直接用静态服务器打开本地预览页即可体验粒子交互与明暗切换：

```bash
python3 -m http.server 8765
# 浏览器访问：http://127.0.0.1:8765/scripts/tools/preview.html
```

---

## 原理与安全边界

1. **零文件篡改**：不修改官方客户端安装包、二进制文件、`app.asar` 或代码签名，官方更新完全不受影响。
2. **严格回环绑定**：仅以 `--remote-debugging-address=127.0.0.1 --remote-debugging-port=9342` 监听本机回环；注入前校验 macOS 腾讯签名（Team ID `FN2V63AD2J`）及端口监听进程确属 WorkBuddy 进程树。
3. **完全本地离线**：雕塑与自定义图片均在本机读取并以 Data URL 内嵌，无任何外部网络请求，不读取、不上传聊天内容或账号凭据。
4. **随时无痕还原**：`restore` 会销毁 WebGL 上下文、移除注入 DOM 与样式、恢复原始外观、关闭后台守护，并以无调试端口的正常模式重启 WorkBuddy。

更多安全说明见 [`SECURITY.md`](./SECURITY.md)。

---

## 目录结构

```text
workbuddy-marbledust/
├── cli.mjs                         # 跨平台统一 CLI（macOS / Windows，零依赖）
├── install.sh                      # macOS 一键安装脚本
├── install.ps1                     # Windows 一键安装脚本
├── AGENT_INSTALL.md                # AI Agent 一键安装执行手册
├── AGENTS.md                       # AI Agent 仓库自动发现规范
├── SKILL.md                        # 可复用 Agent Skill 清单
├── SECURITY.md                     # 安全边界与漏洞披露说明
├── CHANGELOG.md                    # 版本更新记录
├── docs/
│   ├── demo/                       # 1600×1000 90fps 交互宣传视频（MP4）
│   └── images/                     # 实机预览图
├── assets/
│   ├── particle-engine.js          # WebGL 气体尾迹粒子雕塑引擎（附 Canvas 2D 降级）
│   ├── skin.css                    # 黑曜石 / 雪花石膏单色玻璃样式表
│   ├── renderer-inject.js          # 页面内注入、深浅同步与 SPA 保活脚本
│   └── sculptures/                 # 6 尊 MIT 许可古典雕塑素材
├── themes/                         # 6 套内置主题预设（theme.json）
└── scripts/
    ├── injector.mjs                # 跨平台 CDP 守护与热重载进程
    ├── lib/platform.mjs            # macOS & Windows 客户端发现、签名校验与进程管理
    ├── mac/                        # macOS .sh 封装脚本
    ├── win/                        # Windows .ps1 与双击 .cmd 封装脚本
    └── tools/
        ├── dom-probe.mjs           # WorkBuddy 升级后 DOM 探测辅助工具
        └── preview.html            # 本地浏览器交互预览页
```

运行时状态目录（可随时整目录删除）：
- **macOS**：`~/Library/Application Support/WorkBuddyMarbleDust/`
- **Windows**：`%LOCALAPPDATA%\WorkBuddyMarbleDust\`

---

## 常见问题

- **WorkBuddy 版本升级后某个新页面出现不透明底色**：运行 `node scripts/tools/dom-probe.mjs 9342` 探测新增容器类名，并在 `assets/skin.css` 中补充透明度规则（守护进程会自动热重载），也欢迎提交 Issue。
- **想进一步降低笔记本 GPU 占用**：切换至 `gallery-quiet` 主题，或在状态目录 `theme/theme.json` 中调低 `particleCount`（例如 `65000`）与 `dprCap`（例如 `1.2`），保存后秒级生效。
- **自定义客户端安装路径**：设置环境变量 `WBMD_APP_PATH`（macOS 指向 `.app`，Windows 指向 `WorkBuddy.exe`）。

---

## 声明与致谢

- 本项目非腾讯官方产品，WorkBuddy 相关商标与权利归腾讯所有。
- 古典雕塑图像素材源自 [Rice-dog/code-codex](https://github.com/Rice-dog/code-codex)（MIT 许可，见 [`assets/sculptures/CODE-CODEX-MIT-LICENSE.txt`](./assets/sculptures/CODE-CODEX-MIT-LICENSE.txt)）。
- 本机回环 CDP 非侵入式注入架构灵感参考 [smartcai87/workbuddy-dream-skin](https://github.com/smartcai87/workbuddy-dream-skin)（MIT 许可），全部跨平台逻辑与 WebGL 粒子渲染均为独立实现。
- 本项目以 [MIT License](./LICENSE) 开源发布。
