# Axiom

[简体中文](./README.md) | English

> [!NOTE]
> **This project is an open-source derivative based on [stablyai/orca](https://github.com/stablyai/orca) (MIT License).** The upstream [MIT license and original copyright notice](./LICENSE) are preserved in full. Thank you to the Orca authors and contributors.

**A development workspace for coding agents and API key management on Windows and macOS**

[![MIT License](https://img.shields.io/badge/License-MIT-blue)](./LICENSE)
[![Windows MSI](https://img.shields.io/badge/Windows-MSI-0078D4)](https://github.com/RelayxAPI032/axiom/releases)
[![Windows Portable ZIP](https://img.shields.io/badge/Windows-Portable%20ZIP-0078D4)](https://github.com/RelayxAPI032/axiom/releases)
[![macOS DMG](https://img.shields.io/badge/macOS-DMG-555555)](https://github.com/RelayxAPI032/axiom/releases)
[![GitHub Releases](https://img.shields.io/badge/GitHub-Releases-24292F?logo=github)](https://github.com/RelayxAPI032/axiom/releases)

Axiom focuses on local multi-agent development. It brings agent chat, terminals, Git workspaces, and RelayX API key management into one app. The distribution uses Axiom branding throughout and omits upstream remote servers, SSH hosts, cloud authentication, Bots, and telemetry.

## Key Features

- **Multi-agent chat and terminals.** Run coding agents in parallel, including Claude Code, Codex, Antigravity, Gemini CLI, Grok, OpenCode, MiniMax Code, DeepSeek Harness, Copilot CLI, Pi, and Oh My Pi. Isolate tasks with Git worktrees, then review diffs and commit from the same workspace.
- **API management pinned to the sidebar.** The Relay API Keys hub uses an interface similar to CC-Switch. Select an agent from the badges at the top and configure an API key, default model, context window, maximum output tokens, reasoning effort, and notes for each slot. Test the connection and see its latency from the same panel.
- **Read-only config scanning and one-click import.** Axiom scans supported local CLI configuration files. After you confirm an import, keys are saved in encrypted local storage at `~/.axiom-agent/relay-keys.enc`.
- **Standalone Windows and macOS apps.** Windows runs `Axiom.exe` and stores user and runtime data in `%APPDATA%\axiom-agent` and `%LOCALAPPDATA%\Axiom`, respectively. macOS uses `Axiom.app` and a daemon path under `/tmp/.axiom-daemon-*`. Axiom and Orca can run side by side with separate windows and data.
- **First-launch environment checks and one-click installation.** Setup detects Node.js, npm, Git, Claude Code, Codex, Antigravity, Gemini CLI, Grok, and OpenCode. It also checks for Homebrew on macOS. Select **Install** beside a missing tool to run its official installer, view live output, and refresh its status when installation completes. You can also run the installer in your system terminal from setup.
- **Slim Windows MSI and portable EXE ZIP.** Packaging removes about 138 MB of uncompressed resources, including redundant dependencies and binaries for other architectures. The per-machine MSI requires administrator rights and lets you choose the installation drive and folder. The portable ZIP includes `Axiom.exe` and its runtime files and runs directly after extraction.
- **GitHub Releases updates on Windows and macOS.** Axiom checks for new releases and displays release notes. On Windows, it downloads and starts the MSI, or opens the release page when the MSI is unavailable. On macOS, it downloads and mounts the DMG for your chip architecture.

## Download & Installation

Choose the distribution for your platform from [Axiom Releases](https://github.com/RelayxAPI032/axiom/releases).

### Windows

- **MSI installer.** Download and double-click `axiom-windows-setup.msi`. Choose a drive and folder in the setup wizard, such as `D:\Axiom`, and grant administrator permissions when Windows prompts you.
- **Portable ZIP.** Download `axiom-windows-x64-portable.zip` and extract the entire archive. Double-click `Axiom\Axiom.exe` to launch directly from the extracted folder. No installation is required.

### macOS

1. Download `axiom-macos-arm64.dmg` for Apple Silicon (`arm64`) or `axiom-macos-x64.dmg` for Intel (`x64`).
2. Open the DMG and drag `Axiom.app` into **Applications**.
3. If Gatekeeper blocks the unsigned community build on first launch, run `xattr -cr /Applications/Axiom.app` in Terminal and open the app again. On versions before macOS 15 Sequoia, you can also Control-click the app in Finder and choose **Open**. Starting in macOS 15 Sequoia, after attempting to open the app, go to **System Settings → Privacy & Security** and select **Open Anyway**.

On first launch, follow the setup prompts to detect and install any missing runtime tools or agent CLIs. Then configure your RelayX API key and test the connection. Use the key icon in the sidebar to return to **Relay API Keys**.

## RelayX API Integration

The API management hub uses **RelayX API** at `https://ai.kvax.top`. Axiom selects a compatible protocol and endpoint for each agent.

| Agent or protocol                                            | Endpoint               |
| ------------------------------------------------------------ | ---------------------- |
| Claude Code · Anthropic Messages                             | `/v1/messages`         |
| Codex · OpenAI Responses                                     | `/v1/responses`        |
| Antigravity and Gemini CLI · Gemini API                      | `/v1beta/models`       |
| Grok and other OpenAI-compatible channels · Chat Completions | `/v1/chat/completions` |

Create and enable a slot for the agent, enter your RelayX API key and preferred model, and test the connection. You can also scan your local CLI configuration, select a result, and import its key.

## Architecture

| Module                                                                                   | Responsibility                                                                                                                                                                                                                                                                                  |
| ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Desktop UI](./src/renderer/src/main.tsx)                                                | React and TypeScript power agent chat, terminals, Git workspaces, and API management.                                                                                                                                                                                                           |
| [Electron main process](./src/main/index.ts) and [preload layer](./src/preload/index.ts) | Manage agent processes, terminals, and worktrees, and expose desktop capabilities through IPC.                                                                                                                                                                                                  |
| [RelayX configuration and storage](./src/main/relay-keys/relay-keys-service.ts)          | Encrypts keys, scans local CLI config in read-only mode, tests connections, and generates managed configurations. [Shared configuration](./src/shared/relay-keys/relay-endpoint-config.ts) defines channels and endpoints.                                                                      |
| Windows distribution scripts                                                             | The [MSI script](./config/scripts/desktop-distribution/windows/build-win-relay-msi.mjs) builds the installer with electron-builder. The [ZIP script](./config/scripts/desktop-distribution/windows/package-win-portable-zip.mjs) packages the built app and its runtime files for portable use. |

## Local Development & Packaging

Install Git, Node.js 24, Python 3, and the Rust toolchain. Use the pnpm and Bun versions pinned in [`package.json`](./package.json) and [`config/.bun-version`](./config/.bun-version). On Windows, install the **Desktop development with C++** workload and Windows SDK in Visual Studio Build Tools so dependencies can compile native modules. See the [development guide](./docs/development.md).

```sh
git clone https://github.com/RelayxAPI032/axiom.git
cd axiom
pnpm install
pnpm dev
```

On Windows, run these commands from the repository root to produce `dist/axiom-windows-setup.msi` and `dist/axiom-windows-x64-portable.zip`. The ZIP command packages `dist/win-unpacked`, which is created by the MSI build.

```powershell
pnpm run build:win:relay:msi
pnpm run build:win:relay:zip
```

After building an ARM64 MSI with `ORCA_WINDOWS_ARM64_BUILD=1`, run `pnpm run build:win:relay:zip --arch=arm64` to package `dist/win-arm64-unpacked` as `dist/axiom-windows-arm64-portable.zip`.

On macOS, run this command from the repository root to build a DMG.

```bash
pnpm run build:mac:relay:dmg
```

Push a tag matching `v*` or manually run the [unified release workflow](./.github/workflows/release-axiom.yml) in GitHub Actions with the default settings. GitHub Actions builds the Windows x64 MSI, the Windows x64 portable ZIP, and both macOS DMGs in the cloud and uploads all four to the matching GitHub Release.

## Releasing New Versions & In-App Updates

1. Update `version` in [`package.json`](./package.json), for example to `1.4.215`.
2. Push the matching tag, such as `v1.4.215`, or run the release workflow manually in GitHub Actions with `platforms` set to `all` and `publish_release` enabled. On a manual run you can enter a `tag`. When running from a branch with `tag` blank, the workflow uses `v` followed by the `package.json` version. The workflow builds and uploads the four packages below to [Axiom Releases](https://github.com/RelayxAPI032/axiom/releases) without a local build or manual uploads.

   | Platform              | Release asset                    |
   | --------------------- | -------------------------------- |
   | Windows x64 installer | `axiom-windows-setup.msi`        |
   | Windows x64 portable  | `axiom-windows-x64-portable.zip` |
   | macOS Apple Silicon   | `axiom-macos-arm64.dmg`          |
   | macOS Intel           | `axiom-macos-x64.dmg`            |

3. Once the release is published, open **Settings → Check for updates** to see the new version and release notes. Windows updates use the MSI and macOS updates use the DMG for the current architecture. Portable ZIP users can download and extract the new archive from the release page.

## License & Acknowledgements

Axiom is licensed under the [MIT License](./LICENSE). Thank you to [stablyai/orca](https://github.com/stablyai/orca) and all [upstream contributors](https://github.com/stablyai/orca/graphs/contributors).
