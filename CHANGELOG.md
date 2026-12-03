# CHANGELOG

## v1.1.0 · 灵境教具台 Windows 桌面正式版（2026-12-03）

首个 Windows 桌面正式版：Electron 客户端直连线上生产服务，Web 端功能保持一致。

### 新增

- **Windows 桌面端**：Electron 打包，提供 NSIS 标准安装向导（可自定义安装目录、创建桌面快捷方式）、portable 免安装版与 zip 绿色免安装包；AI 生成、微调、语音转写直连生产端 `https://157826.xyz`
- **教室大屏体验**：`F11` 一键全屏，麦克风权限自动放行，默认 1440×900 窗口（最小 1280×720）
- **Dockerfile 构建优化**：构建阶段设置 `ELECTRON_SKIP_BINARY_DOWNLOAD=1`，runtime 阶段不包含 Electron / electron-builder，减少云端构建下载量与镜像体积
- **路径兼容**：可执行文件与默认安装目录使用 ASCII `LiveWidget`；安装包 / 绿色包需放在纯 ASCII 路径，避免 NSIS 自解压与 Electron 启动异常

> 详细实现记录见下方 Phase 3.1。

## Phase 3.1 · Windows 桌面端（2026-12-03）

在 v1.0.0 Web 正式版基础上封装 Electron 客户端，前端零改动、接口直连线上生产服务。

### 桌面端

- **三种产物**：`electron-builder` 产出 NSIS 安装向导（`oneClick: false`，可自定义目录、创建桌面快捷方式）、portable 便携版与 **zip 绿色免安装包**，输出到 `release/`（不入仓）
- **路径兼容修复**：可执行文件与默认安装目录改为 ASCII `LiveWidget`；安装包 / 绿色包必须放在纯 ASCII 路径（如 `D:\LiveWidget`）。中文路径会导致 NSIS 便携版报 `NSIS Error: Error writing temporary file`，并让 Electron 在启动阶段崩溃
- **绿色包**：zip 解压即用，彻底绕开 NSIS 自解压对 `%TEMP%` 的写入依赖
- **生产接口**：`vite build --mode desktop` 显式注入 `VITE_API_BASE_URL=https://157826.xyz`，包内无 `.env` 与服务端密钥；`base: './'` 保证本地加载不白屏，Web / Docker 构建保持 `/`
- **大屏体验**：1440×900（最小 1280×720）、F11 全屏、隐藏英文菜单栏、窗口标题固定
- **权限与外链**：自动放行麦克风（`setPermissionRequestHandler`），站外链接交给系统默认浏览器
- **安全来源**：生产加载使用 `app://.` 自定义标准协议（IndexedDB 可持久化、安全上下文），异常时回退 `file://`
- **品牌图标**：基于 Logo 生成含 256×256 的多尺寸 `.ico`，用于 exe、任务栏与快捷方式

## v1.0.0 · 灵境教具台 Web 正式版（2026-12-03）

首个正式版。6 大渲染引擎 + 云端 ASR + 全分辨率自适应 + 344 项回归门禁。

### 功能

- **6 大渲染引擎**：时空图谱（Timeline）、动态画布（InteractiveCanvas）、结构解剖（Anatomy）、可编程实验（Programmable）、句式积木（Syntax）、流程图谱（Flow）
- **生成链路**：一句话需求 → DeepSeek 生成 → 确定性自愈（契约校验 + 图结构归一）→ 上屏；失败降级到同主题离线预设
- **教具库 / 全学科广场**：IndexedDB 本地留档，卡片缩略图为真实舞台抓帧（`thumbVersion: 2`）或按 kind 的结构图，绝无空白灰框
- **语音输入**：硅基流动 `FunAudioLLM/SenseVoiceSmall`，MediaRecorder 24kbps 单声道 + VAD 静音自动停止 + 每 2.5s 增量转写（边说边出字）
- **批注**：画笔 / 撤销 / 清空，归一化坐标，窗口缩放与 DPR 变化后笔迹不偏移
- **小窗预览**：按舞台真实尺寸精确缩放，四边零留白，始终位于底栏上方；预留 Electron / Android 置顶窗接口
- **双主题**：浅色（卡片纸）/ 黑板，全部图标随 `currentColor`

### 工程

- **全站流体布局**：1280 → 3840 全覆盖，无整页 zoom；侧栏固定 240 贴边，内容区 `clamp()` 安全边距
- **生产服务**：单容器托管 `dist` + `/api/*`（`PORT` / `0.0.0.0`），Dockerfile 多阶段 + 非 root
- **API**：`/api/generate`、`/api/asr`、`/api/health`、`/api/metrics`（token 保护）
- **防刷**：单 IP 分钟/小时窗口 + 全站日熔断；生成与 ASR 独立配额
- **成本埋点**：JSONL + 内存环形缓冲，记录耗时 / token / 是否重试
- **跨域**：`CORS_ORIGINS` 白名单，默认放行 Capacitor / Electron 壳子来源
- **路径自包含**：所有契约与夹具读仓库内 `skill/`，`npm run verify:clean` 可在无外部目录时构建并启动

### 质量

- 回归门禁 **344 项**：像素级批注命中（3 种 DPR）、6 引擎零溢出、4 档分辨率布局、双主题对比度、浮层边界、图结构唯一性、滑块几何、缩略图真实加载
- 构建产物：`index.html 0.55 kB / css 35.05 kB / js 322.19 kB`（gzip 107.50 kB）

### 兼容与限制

- 目标平台：Web（Edge / Chrome）；预留 `.exe` / `.apk` 打包位（`VITE_API_BASE_URL` + CORS）
- 限流为进程内内存实现，多实例部署需替换为 Redis（接口不变）
- 语音识别依赖 `ASR_API_KEY`；未配置时前端自动回退浏览器识别或提示手动输入
