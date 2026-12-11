# Axiom

**多 Agent 并行开发工作台 & 可视化 API 密钥管理中心（Windows 优先）**

> [!NOTE]
> **本项目基于开源项目 [stablyai/orca](https://github.com/stablyai/orca)（MIT License）进行二次开发与开源。** 本仓库完整保留上游的 [MIT 许可协议与原始版权声明](./LICENSE)，感谢 Orca 原作者及社区贡献者。
>
> Axiom 聚焦本地多 Agent 对话与终端协同、Git 项目开发、固定中转站 RelayX API 的可视化密钥管理，以及独立的 Windows 瘦身发行。发行版精简了与本地工作流无关的依赖，并停用了上游第三方云接入、Bots 和遥测功能。

[![MIT License](https://img.shields.io/badge/License-MIT-blue)](./LICENSE)
[![Windows MSI](https://img.shields.io/badge/Windows-MSI-0078D4)](https://github.com/RelayxAPI032/axiom/releases)
[![GitHub Releases](https://img.shields.io/badge/GitHub-Releases-24292F?logo=github)](https://github.com/RelayxAPI032/axiom/releases)

## 核心特性

- **多 Agent 对话与终端工作台。** 并行管理 Claude Code、Codex、Antigravity、Gemini CLI、Grok、OpenCode、MiniMax Code、DeepSeek Harness、Copilot CLI、Pi、Oh My Pi 等编程 Agent。用 Git 工作树隔离任务，在同一工作台审阅差异和提交改动。
- **左侧常驻「API 管理」。** 采用类似 CC-Switch 的交互，点击顶部横排 Agent 徽标切换配置。每个配置槽位可独立设置 API 密钥、默认模型、上下文窗口、最大输出令牌数、推理强度和备注，并可随时测试连通性和查看响应耗时。
- **只读检测与一键导入。** 读取受支持的本机 CLI 配置，保留原文件。用户确认导入后，密钥写入 Axiom 的本地加密存储 `~/.axiom-agent/relay-keys.enc`。
- **独立安装与数据隔离。** 使用独立的 `Axiom.exe`、`%APPDATA%\axiom-agent` 用户数据目录、`%LOCALAPPDATA%\Axiom` 本地运行数据目录、`axiom-agent://` 协议及命名管道，可与原版 Orca 同时运行。
- **两步首次启动引导。** 先检测已安装的 Agent CLI，并为缺失项提供安装指引，再配置 RelayX API 密钥并测试连接。
- **Windows 瘦身 MSI。** 打包阶段裁剪约 138 MB 的未压缩资源，包括冗余依赖及非目标架构的二进制文件。安装包使用需管理员权限的每机安装模式，支持自定义盘符和目录。
- **GitHub Releases 检查更新。** 客户端内置「检查更新」，直连 [`RelayxAPI032/axiom` Releases](https://github.com/RelayxAPI032/axiom/releases)。发现新版后显示更新日志，并支持直接下载和启动新版 MSI 安装包。若该版本未附带 MSI，客户端会自动打开发布页。

## 下载与安装（Windows）

1. 前往 [Axiom Releases](https://github.com/RelayxAPI032/axiom/releases)，从最新已发布版本的附件中下载 `axiom-windows-setup.msi`。
2. 双击运行 MSI，在安装向导中选择目录，例如 `D:\Axiom`。按 Windows 提示授予管理员权限。
3. 打开 Axiom，按两步引导检测 Agent CLI、配置密钥并测试连接。之后可随时点击最左侧导航栏中的钥匙图标，打开「API 管理」。

## RelayX API 接入

「API 管理」固定使用 **RelayX API**（`https://ai.kvax.top`）。Axiom 按 Agent 选择兼容的 API 协议和路径。

| Agent 或协议                                   | 路径                   |
| ---------------------------------------------- | ---------------------- |
| Claude Code · Anthropic Messages               | `/v1/messages`         |
| Codex · OpenAI Responses                       | `/v1/responses`        |
| Antigravity、Gemini CLI · Gemini API           | `/v1beta/models`       |
| Grok 与其他 OpenAI 兼容通道 · Chat Completions | `/v1/chat/completions` |

在对应通道创建并启用配置槽位，填入 RelayX API 密钥和所需模型，再点击「测试连接」。也可以通过「本机配置」扫描已有配置，选中检测结果后导入密钥。

## 架构

| 模块                                                              | 职责                                                                                                               |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| [桌面界面](./src/renderer)                                        | 以 React 和 TypeScript 实现 Agent 对话、终端、Git 工作区和「API 管理」。                                           |
| [Electron 主进程](./src/main) 与 [预加载层](./src/preload)        | 管理 Agent 进程、终端与工作树，通过 IPC 提供桌面能力。                                                             |
| [RelayX 配置与存储](./src/main/relay-keys)                        | 加密保存密钥、只读检测 CLI 配置、探测连接并生成受管配置。API 通道与路径定义在[共享配置](./src/shared/relay-keys)。 |
| [Windows 发行脚本](./config/scripts/desktop-distribution/windows) | 通过 electron-builder 生成 MSI，裁剪冗余资源并配置安装目录选择。                                                   |

## 本地开发与打包 Windows MSI

准备 Git、Node.js 24、Python 3 和 Rust 工具链。pnpm 和 Bun 的版本分别以 [`package.json`](./package.json) 和 [`config/.bun-version`](./config/.bun-version) 为准。Windows 上还需为 Visual Studio Build Tools 安装「使用 C++ 的桌面开发」工作负载和 Windows SDK，供依赖安装时编译原生模块。[开发环境说明](./docs/development.md)

```powershell
git clone https://github.com/RelayxAPI032/axiom.git
cd axiom
pnpm install
pnpm dev
```

在 Windows 上从仓库根目录打包 MSI。

```powershell
pnpm run build:win:relay:msi
```

默认生成 x64 安装包 `dist/axiom-windows-setup.msi`。

## 发布新版本与客户端检查更新

1. 更新 [`package.json`](./package.json) 的 `version`，例如 `1.4.215`，运行上面的打包命令生成 `dist/axiom-windows-setup.msi`。
2. 在 [Axiom Releases](https://github.com/RelayxAPI032/axiom/releases) 创建同版本的 Tag（例如 `v1.4.215`）和 Release，填写更新日志（Release Notes），上传 `axiom-windows-setup.msi` 并发布。
3. 发布后，用户点击左下角「设置 → 检查更新」即可获取新版版本号和更新日志，并直接下载、启动新版 MSI 安装包。

## 开源协议与致谢

Axiom 遵循 [MIT License](./LICENSE)。感谢 [stablyai/orca](https://github.com/stablyai/orca) 及所有[上游贡献者](https://github.com/stablyai/orca/graphs/contributors)。
