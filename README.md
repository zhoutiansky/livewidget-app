# LiveWidget 沙盒 · 本地可视化验证台

86 寸教室大屏（1920×1080 基准）教学 GenUI 的**验收用**应用外壳：首页 + 教具页双视图、3 大模板渲染内核、严格 JSON 数据注入。

`/ ` 默认进首页，`?preset=` 直达教具页；外壳为 Phase 1 · 第一棒交付，内核（stage 渲染 / 防碰撞 / 沙盒 / 自愈）未改动一行逻辑。

```bash
npm install
npm run dev          # http://127.0.0.1:5180
```

> 本机 npm 出网正常，但**子进程创建被运行环境限制**（`spawn EPERM`），因此 `npm install` 需要加 `--ignore-scripts`；`esbuild.exe` 在启动 dev server 时会被拉起，若在受限 shell 内运行需放开进程权限。

## 多模态识图（v1.2）

| 环节 | 实现 |
| --- | --- |
| 录入 | 输入条左侧上传按钮 / `Ctrl+V` 粘贴截图 / 拖拽图片到输入条；只收 `image/*` |
| 压缩 | `src/utils/imageCompress.js`：Canvas 等比缩放，长边 ≤1280px，JPEG 0.8；原图 >15MB 直接提示 |
| 预览 | 输入条上方紧凑胶囊（缩略图 + 尺寸 + ×），不改变输入条高度；浅色/黑板双主题 |
| 发送 | 「图片 + 指令」或「只传图」（自动补默认指令）；成功后自动清空 |
| 后端 | `POST /api/generate` 可选 `imageBase64`；请求体上限 10MB（`MAX_BODY_MB`）；有图时最后一条 user 消息为 `[{type:text},{type:image_url}]`；可配 `DEEPSEEK_VISION_MODEL` |
| 校验 | 只接受 png/jpeg/webp 的 DataURL，非法值降级为纯文本；`npm run test:vision` 覆盖 6 种请求形态 |

## Windows 桌面端（Phase 3.1）

Electron 客户端与 Web 共用同一套前端，构建时显式注入线上生产接口，包内不含 `.env` 或任何服务端密钥。

```bash
npm install
npm run build:win    # 桌面端前端（base: './' + 生产 API）→ NSIS 安装版 + portable
```

产物（`release/` 已加入 `.gitignore`，`.exe` 不入仓）：

| 文件 | 说明 |
| --- | --- |
| `release/LiveWidget-Setup-1.0.0.exe` | NSIS 安装向导：`oneClick: false`，可自定义安装目录，创建桌面 / 开始菜单快捷方式 |
| `release/LiveWidget-Portable-1.0.0.exe` | NSIS 自解压便携版：单文件，运行时解压到 `%TEMP%` 再启动 |
| `release/LiveWidget-Green-1.0.0-x64.zip` | 绿色免安装包：解压即用，不经过 NSIS / 不写 `%TEMP%`，最稳妥 |

> **安装/解压路径必须是纯 ASCII 字符**（例如 `D:\LiveWidget` 或默认的 `%LOCALAPPDATA%\Programs\LiveWidget`）。路径含中文时，Electron 会在启动阶段崩溃、NSIS 便携版会报 `NSIS Error: Error writing temporary file`；这不是安装包损坏。可执行文件名已固定为 `LiveWidget.exe`，安装目录也默认使用 ASCII 名称。

> 便携版依赖 NSIS 在 `%TEMP%` 自解压；若 `%TEMP%` 被安全软件（如 Kaspersky）或受限运行环境拒绝写入，会出现同样的提示。此时优先使用 `zip` 绿色包。

约定：

- `VITE_API_BASE_URL=https://157826.xyz` 在 `scripts/build-desktop.mjs` 中显式注入，AI 生成 / 微调 / ASR 全部直连生产服务；
- `vite build --mode desktop` 使用 `base: './'`；生产环境以 `app://.` 自定义标准协议加载本地 `dist`（安全上下文、IndexedDB 可用），异常时回退 `file://`；Web / Docker 构建仍为 `/`；
- 主进程 `electron/main.cjs`：`1440×900`（最小 `1280×720`）、`F11` 全屏、麦克风权限放行、外链走系统浏览器、单实例锁。

> 若仓库路径含中文等非 ASCII 字符，electron-builder 内置的 makensis 可能无法写出安装包；可先用 `subst` 映射一个 ASCII 盘符，并把 `TEMP/TMP` 指到项目内临时目录后再构建。

## 版式（Figma 01 / 02 / 03 还原）

### 首页（`/`）

| 区域 | 尺寸 | 内容 |
| --- | --- | --- |
| 左侧导航栏 | 248px 固定 | Logo + `灵境教具台 / LIVEWIDGET`；中下部 3 个导航项（新建教具 / 我的教具库 / 全学科广场，52px 高，12px 圆角）；底部「浅色 / 黑板」iOS 分段控件 |
| 主舞台 | 1920−248 | 「从灵感开始」胶囊 → 32px 主标题 → 18px 副标题；4 张 342×266 推荐卡（点击直达对应预设）；1440px 悬浮输入条（含学段学科级联触发器、语音、发送） |

### 教具页（`?preset=`）

| 区域 | 坐标 | 内容 |
| --- | --- | --- |
| 顶栏 | 168, 51 | 左下：学科标签（学科点缀色）+ 24px 主标题；右侧：教学提示轻文案（单行省略） |
| 主白卡 | 168, 135 | 1584 × 682：渲染内核 + 批注层 + 右侧遥测栏（**原题条件卡挂在遥测栏文档流底端**） |
| 控件交互区 | 168, 825 | 1584 × 95：滑块 / 推演 / 分段胶囊，热区 ≥ 56px；无控件时白卡吃满到 785 |
| 三胶囊 Dock | 居中, 944 | 左 `← 返回首页` ｜ 中 `学段学科 ∨ │ 输入框 │ 语音 │ 发送/中止`（1016px）｜ 右 `批注 / 刷新 / 小窗` |

整页 `1920×1080` 固定舞台按视口等比缩放，`overflow:hidden` —— 1280×720 → 4K 横屏均无滚动条；不做手机竖屏适配。

> 与设计稿的唯一偏差：主白卡高 **682**（设计稿灰盒 618）。618 会让时空叙事模板右栏溢出 64px（实测 scrollHeight 502 / client 438，教学要点被切），因此按内核真实内容定高，Dock 仍保持设计稿的 y=944。

## 状态可通过 URL 复现（便于回归与截图）

```
/                                # 首页（默认）
/?preset=sushi|refraction|cell|unitcircle   # 直达教具页
 &theme=paper|board              # 主题
 &view=library|plaza             # 占位视图（第二轮填数据）
 &json=1                         # 直接打开 JSON 调试抽屉
 &cover=1                        # 封面采集模式：只渲染主白卡（隐藏顶栏/控件/Dock/遥测栏）
 &preset=ammonia                 # 合成氨真题：卡片文字锚点回归样例（docs/generated/ammonia.json）
 &angle=35&mode=water2air        # 动态实验模板
 &variant=plant&compare=1        # 结构解剖模板
 &active=3                       # 时空叙事模板
```

## 外壳契约（第一棒）

| 能力 | 实现 |
| --- | --- |
| 路由 | `view` ∈ `home / teach / library / plaza`；教具页全幅（无侧栏），返回首页由 Dock 左胶囊承担 |
| 学段学科级联 | `src/components/CurriculumPicker.jsx`：464×250 毛玻璃弹层，左学段 / 右学科（小学不含物理化学），首项「自动识别」；首页与内页共享状态并持久化到 `localStorage: livewidget.curriculumAnchor` |
| 生成链路 | 首页大输入框与 Dock 中胶囊共用一条链路：回车提交 → 实时秒表（tabular-nums）→ 红色中止按钮（AbortController）→ 成功自动跳教具页；`NO_KEY` 时落同主题离线预设 |
| 原题条件卡 | `questionMeta` 通过 `RailSlot` Context 注入 6 个 stage 的遥测栏（每个 stage 只多一行 `<RailFooter />`），`shrink-0 pt-5` 贴底，结构上不可能与 Dock 重叠 |
| 小窗 | Web 端页内画中画（缩放克隆 Stage，`pointer-events:none`）；Electron 侧可接管 `window.__LW_PIP__ = { open, close, toggle, isOpen }` |
| Design Tokens | `--shadow-dock-btn` / `--shadow-dock-input` / `--shadow-popover` 三组 iOS 悬浮阴影，统一 `#0F172A` 基底；画布 `#F6F7F9`、墨黑 `#111827`、发丝环 `rgba(15,23,42,0.07)`、卡片圆角 20 / 输入条 24 / 弹层 16 |

## 第九棒（Phase 1 封版）：七项收口

| # | 问题 | 修复 |
| --- | --- | --- |
| 1 | 连续参数滑块丢了圆点 | `::-webkit-slider-thumb` 的隐藏规则收窄到 `.lw-axis__input`；`.lw-slider` 恢复白底 + 主题色边框 + 轻投影 + hover/active 放大 |
| 2 | 拖动时右栏文字字号跳变 | `fontSize: len>4 ? 20 : 30` 改为固定 26px / 行高 1.15，状态只改颜色 |
| 3 | 9 节点时间轴被契约拦 | 根因：秦→清需要「前221」，`year` 的 `^[0-9]{3,4}$` 把公元前判为非法，重试两轮仍失败 → 放宽为 `^(前[0-9]{1,4}|[0-9]{3,4})$`，语义检查按负数排序，SKILL 节点上限 3–6 → 3–12；失败文案改人话 |
| 4 | 教具库清一色凸透镜 | 生成后等一帧抓 `[data-stage-card] canvas` → 310×138 `toDataURL('image/webp', 0.65)` 存入记录；打开老教具时自愈补图 |
| 5 | 小窗遮住底栏按钮 | `bottom: 150 → 186`（与底栏保持 50px）；`__LW_PIP__.registerSurface()` 预留 Electron/Android 置顶窗接口 |
| 6 | 短粗箭头糊成一团 | `arrowHead` 按线宽与长度双重钳位：`min(max(5, w*1.1), len*0.6)` |
| 7 | Toast 偏右 | 外层 `.lw-toast-host` 用 `fixed + flex 居中`，内层只做 opacity/translateY 动效，transform 不再覆盖居中 |

**边界拒答**：服务端预检（私人事务 / 乱码 / 闲聊）直接 `OUT_OF_SCOPE` 温和引导，不消耗两轮模型重试；贪吃蛇→队列、午餐→营养这类学科转化照常放行。

## 第八棒：单一坐标真源的刻度轴 + 英文词不断行

| 项 | 做法 |
| --- | --- |
| 刻度轴几何 | `.lw-axis` 预留 `padding-inline: 28px` 安全区；内部 `.lw-axis__inner` 是唯一 `[0%,100%]` 坐标：自绘轨道 `left:0; right:0`，刻度 / 圆心 / 文字全部 `left: i/(n-1)` + `translateX(-50%)`。原生 range 以 `left:-14px; width:calc(100% + 28px)` 的透明层承接拖拽，thumb 活动区间正好映射到同一坐标系。首尾文字不再改对齐方式（旧 `translateX(0)/-100%` 是错位的直接原因） |
| 英文词 | 积木卡 `width: fit-content; min-width: 240(顶层)/140; max-width: 320`，文本 `overflow-wrap: break-word; word-break: normal; hyphens: none`，只在空格处换行；全局 `[data-stage-card]` 断词策略同步从 `anywhere` 收敛为 `break-word` |

**门禁升级**：`[对抗2]` 从"滑块↔刻度"扩为**全节点五点断言**（滑块↔刻度、刻度↔文字、全刻度↔全文字、轨道端点↔首尾刻度、首尾文字不越界）；新增 `[对抗5]` 英文长词整词容纳。

## 第七棒：全平台不变量 + 4 项对抗门禁

| 不变量 | 落地 |
| --- | --- |
| 图/树唯一性 | `src/lib/graph.js`：`dedupeById` + `resolveTree`（parent 为唯一层级真源，剥离冲突 main，断自环/环引用）。后端 `normalizeGraphs` 在 `validateAndRepair` 里确定性执行；前端 Syntax 用「useMemo 纯 DFS + renderedIds」摊平成不可变树，Flow/Anatomy/Timeline 统一 `dedupeById` |
| 离散滑块坐标系 | `--thumb-r` 内缩坐标：刻度 / 地名 / 填充 / 自绘圆心全部 `calc(var(--thumb-r) + (100% - 2r) * ratio)`；原生 thumb 透明化只保留拖拽热区 |
| 去领域硬编码 | 时间轴曲线标题、数值胶囊、SVG `aria-label` 全量改绑 `data.curveLabel`（缺省「趋势 / 指数」） |
| 溢出 / 聚焦 / 字号 | `[data-stage-card]` 文本统一 `overflow-wrap:anywhere`；Syntax 胶囊 / Flow 步进 / Anatomy 结构选中统一 `scrollIntoView(smooth, center)`；`api.draw` 字号下限 14px |

**4 项对抗门禁（qa-regression 内）**：① 脏数据防重（后端归一 + DOM id 唯一）② 滑块同心（首/中/尾 ≤1.5px）③ 跨学科零硬编码（无「情绪」残留）④ 6 引擎横向溢出与右栏裁切扫描。

## 第六棒：SVG 弧环 / 时间轴动态指标 / 字号底线

| 问题 | 修复 |
| --- | --- |
| 生成弹窗"假投影" | 去掉 blur 外晕层，改为单层 SVG 渐变弧（2.5px 圆头、userSpaceOnUse 沿弧头→弧尾的弦对齐），旋转 1.6s + stroke-dasharray 呼吸；深色只在路径本体加 drop-shadow |
| 时空图谱指标硬编码 | 曲线标题与右下角胶囊改读 data.curveLabel（缺省「趋势 / 指数」），历史课正确显示「半殖民地程度」 |
| 时间轴刻度与文字错位 | 轨道上渲染可点击节点刻度（hover 放大），地名用同一百分比坐标 + 首尾边缘对齐（translateX(0) / -100%） |
| 右栏截断 / 粗滚动条 | 右栏 px-8 py-6、诗句 28px、分隔间距收紧；全局细滚动条（6px、透明轨道、无上下箭头） |
| 长单词刺出积木卡 | 卡片 maxWidth 380 + 文本 overflow-wrap: anywhere / hyphens: auto |
| 底栏成分胶囊无定位感 | 点击后 scrollIntoView({ behavior:'smooth', block:'center' }) 把对应卡片滚到画布中央 |
| 画布字号偏小 | draw.label 下限 14px、draw.pill 默认 15/下限 14、InteractiveCanvas label() 夹紧 ≥14px；规范同步写死这条底线 |
| 临界提示卡突兀 | .lw-collapse 用 grid-template-rows: 0fr→1fr + opacity + translateY(6→0)，240ms 苹果缓动 |

## 第五棒：彗星流光环 / 信息减法 / 投影安全区

| 能力 | 实现 |
| --- | --- |
| 彗星流光环 | 88px；底层 1.5px 细轨 + conic-gradient 流光弧（径向 mask 软过渡挖 2px 锐利环，消除锯齿）+ 同频 4px 领航亮头 + 模糊外晕层；全部 1.6s linear infinite。浅色：靛蓝紫 `#4F46E5→#818CF8`，外晕 blur 6/opacity .22；深色：`#E0E7FF/#6366F1/#38BDF8→#4F46E5`，外晕 blur 10/opacity .55 |
| 弹窗减法 | 信息层级 7 → 3：环心等宽秒表 / 单行阶段 + 4 颗微点 + 单行截断意图 / 单独一枚「取消生成」。卡片 388px、`bg-white/92 + blur(24px)`、单层轻影 |
| 投影安全区 | `LibraryView` / `PlazaView` 的滚动容器外扩 20px（`left-20 / padding 20`），卡片视觉位置不变但贴边卡片的漫射与悬停投影不再被 `overflow-y:auto` 隐式裁切；首页无滚动容器天然安全 |

## 第四棒：流体光球 / 原位变形 / 全局动效

| 能力 | 实现 |
| --- | --- |
| 流体光球 | `GenerationOverlay` 内的纯 CSS 球体（108px）：浅色=珍珠液态玻璃（白瓷球底 + 低饱和虹彩 conic-gradient 沿内壁 360° 旋转 + 镜面高光 + 落地投影）；深色=深空黑曜石（#0B0F19 球底 + 洋红/紫罗兰/靛蓝色环 + 深 inset）。球心 GENERATING 用渐变裁字做 Shimmer |
| 批注原位变形 | 底部 Dock 与批注工具条共用一个锚点（top:944），用 opacity + translateY + scale 交叉过渡互换；顶部悬浮条已彻底移除，主画布零遮挡 |
| 语音 UI | 声纹与录音时长移到麦克风按钮正左侧（输入区保持干净）；录音中按钮变实心圆 + 白色停止方块 ■ + 呼吸光环，点击即停止并释放轨道 |
| 全局动效 | `:active` 100ms `scale(.97)` 即时反馈；视图切换 300ms 淡入位移（`cubic-bezier(.22,1,.36,1)`）；级联弹层 `transform-origin: bottom left` 弹起；浮层/审题卡缩放弹入；全局 `prefers-reduced-motion: reduce` 兜底 |
| 设计调试 | `?orb=1` 静态渲染光球浮层（不触发生成），用于快速迭代材质 |

## 第三棒：生成浮层 / 语音 / 画布绘制契约

| 能力 | 实现 |
| --- | --- |
| 生成进度浮层 | `GenerationOverlay.jsx`：居中毛玻璃卡 + 旋转进度环 + `GENERATING LIVE WIDGET` 眉标 + 4 步编译节点 + 实时计时 + 取消。接口是一次性 POST（无 SSE），按真实耗时渐近推进（前 3 步 0~82%，第 4 步停在 96% 等返回），>18s 追加「正在深度推演并校验画布布局…」，成功即 240ms 淡出 |
| 语音输入 | `lib/voice.js` 独立 Hook：Web Audio（getUserMedia + AnalyserNode）驱动 6 根实时声纹；SpeechRecognition（zh-CN / interim / continuous）负责转文字，**追加写入**而非覆盖；错误码逐条翻译（`network` / `not-allowed` / `audio-capture` / `no-speech`…）；stop / 出错 / 卸载都会 stop 全部 MediaStreamTrack 并 close AudioContext；`transcriber` 位置预留云端 ASR |
| 画布绘制契约 | `draw.label / draw.text / draw.pill` 新增 `align: 'left' \| 'center' \| 'right'`（默认 center，锚点=文字中心）；每帧开始强制重置 `textAlign / textBaseline / globalAlpha / lineDash / shadow`；防重叠安全边距 10px → 3px（10px 会把 32px 行距的卡内两行误判为碰撞并整块下推） |

## 第二棒：预览 / 持久化 / 广场 / 封面

| 能力 | 实现 |
| --- | --- |
| 实时预览 | `npm run dev` → http://127.0.0.1:5180 （常驻，Vite HMR + `/api/generate` 同源中间件）。Live Canvas 插件仅支持工作区静态片段/文件，不支持挂载全栈 URL，故未接入 |
| 我的教具库 | `src/lib/storage.js`：IndexedDB（`livewidget/library`），生成成功后 `upsertWidget` 自动落档；同标题视为微调原地更新；侧栏角标 + 库视图（秒开 / 重命名 / 删除 / 空状态）走同一份订阅 |
| 全学科广场 | `src/lib/plaza.js` + `src/data/plaza/*.json`：10 件已验证教具打进 bundle，7 个学科胶囊筛选，点击秒开、**零模型请求**、离线可用 |
| 2x 真实封面 | `scripts/make-covers.mjs`（Edge+CDP，`?cover=1` + dpr2）→ `scripts/crop-covers.py`（Pillow 等比裁切补白）→ `public/covers/*.webp`（10 件 × 双主题 = 20 张，单张 ≈3–10KB） |
| 双主题贯通 | 颜色全部走 token；封面按主题切 `-dark` 变体；`<html>` 的 `data-theme` 随状态同步，滚动条/选区/body 底色不再残留浅色 |
| 级联弹层 | 三态语义：`active`（已生效：主题色文字 + 右侧 ✓）/ `browse`（左栏正在浏览：中性底块）/ `idle`，双高亮消失 |

## 两种接入口

1. **JSON 调试抽屉**：粘贴 Skill 输出的 JSON → 用与 Skill 同一份契约（`skill/schema.json` + `skill/scripts/contract.mjs`）校验 → 上屏。
2. **实时生成**：底部中间胶囊 → 一句话需求 → 走服务端 `POST /api/generate`。

### 服务端 /api/generate（Single Source of Truth）

```
浏览器 --POST /api/generate--> vite 中间件 / api/generate.js
                                   ├─ 现读 SKILL.md + schema.json（改了立刻生效，不用重启）
                                   ├─ 现读 .env.local 取 DEEPSEEK_API_KEY（不出服务端）
                                   ├─ DeepSeek（response_format: json_object）
                                   └─ validateAndRepair：Schema 校验 → 确定性修复 → 仍不合法则带错误回喂模型自纠 1 次 → 两次都不过就 422 拒绝渲染
```

- 本地：`vite.config.js` 的 `livewidgetApi()` 中间件。
- 线上：`api/generate.js`（Vercel Serverless）复用同一份 `server/livewidget.mjs`；Skill 以仓库内 `skill/` 副本随代码分发。
- 前端可传 `{ prompt, current }`，`current` 为当前教具 JSON，即「在现有教具上微调」。

### 配置密钥

复制 `env.example` 为 `.env.local`（同目录），填：

| 变量 | 必填 | 说明 |
| --- | --- | --- |
| `DEEPSEEK_API_KEY` | 是 | `sk-...`；只被服务端读取 |
| `DEEPSEEK_BASE_URL` | 否 | 默认 `https://api.deepseek.com`（已验证可连通） |
| `DEEPSEEK_MODEL` | 否 | 默认 `deepseek-flash`（官方实测可用：`deepseek-flash` / `deepseek-v4-pro`） |

保存即生效（每次请求重新读），无需重启。未配置时接口返回 `400 NO_KEY` 并给出确切路径，UI 里同时保留「改用离线示例」。

## 目录

```
src/
  App.jsx                     外壳：首页/教具页路由 / 生成链路 / 抽屉 / 批注 / 主题 / 小窗
  components/Sidebar.jsx      左侧导航 + 浅色/黑板分段控件
  components/HomeView.jsx     首页主舞台（hero / 4 推荐卡 / 悬浮输入条）
  components/PromptBar.jsx    首页与 Dock 共用的输入条（级联 + 语音 + 发送/中止 + 秒表）
  components/Dock.jsx         教具页三胶囊悬浮 Dock
  components/QuestionCard.jsx 原题条件卡（注入遥测栏底部）
  components/CurriculumPicker.jsx 学段·学科级联弹层
  lib/curriculum.js           学段学科数据 + localStorage 持久化
  lib/railSlot.jsx            遥测栏底部插槽（Context，零侵入 6 个 stage）
  lib/intent.js               生成意图判定（微调 vs 新建 → 是否带基准）
  lib/icons.jsx               Figma 图标集（currentColor，随主题反色）
  index.css                   Design Tokens（纸感 + 暖黑板、学科点缀色、tabular-nums）
  stages/TimelineMapStage.jsx      时空叙事（矢量行迹 + 情绪曲线）
  stages/InteractiveCanvasStage.jsx 动态实验（折射 / 单位圆，rAF 60fps）
  stages/AnatomyBlockStage.jsx      结构解剖（内置细胞图谱）+ syntax/flow 双引擎调度
  stages/ProgrammableStage.jsx      programmable 可编程实验画布（沙盒脚本 + 绘图文具 + 60fps）
  stages/SyntaxStage.jsx            句式/公式积木（弧线标注 + 主干切换）
  stages/FlowStage.jsx              流程/循环图谱（自动排布 + 上下游高亮 + 逐步推演）
  components/Sheet.jsx        JSON 抽屉 + 实时生成（加载态 / 错误态 / 离线兜底）
  components/AnnotationLayer.jsx 全画布手写批注层（DPR 适配 / Pointer Events / 贝塞尔平滑）
  lib/presets.js              直接引用 Skill 夹具，不做副本
  lib/deepseek.js             调用 /api/generate（不含任何密钥）
server/livewidget.mjs        契约校验 + 确定性修复 + DeepSeek 调用（本地与 Vercel 共用）
api/generate.js             Vercel Serverless 入口
scripts/
  cdp.mjs                     CDP 客户端（真实鼠标事件 / 截图 / 度量）
  verify.mjs                  1920×1080 四项验收（滚动 / 字号 / 热区 / 抖动 / 控制台）
  shots.mjs                   批量状态截图
  mkpreview.mjs               由真实源码生成 live-canvas 预览件
  check-curve.mjs             圆点是否正圆 / 年份是否压扁 / 点击是否出现焦点框
  check-generate.mjs          生成态：无 Key 报错文案 + 离线兜底
  verify-r3.mjs               年份留白 / 文字遮罩 / 触控网格 / 整圈高亮 / 降级布局
  stress.mjs                  前瞻压力：10/16 节点滚动、10 结构滚动、10 概念卡、θ=90°
  qa-regression.mjs           【永久回归】首页外壳 + 往返切页 + 按钮矩阵 + 批注落点（105 项，失败即退出 1）
  first-baton-check.mjs       第一棒四态截图（首页 / 教具页 / 级联弹层 / 小窗）
  p1-question-shot.mjs        真题模式归位验图（原题条件卡在主白卡内、与 Dock 零重叠）
  p1-guard-check.mjs          交互护栏（空输入 / 无 Key 兜底 / 深色外观）
  ios-shots.mjs               iPadOS 视觉验收：轨道/徽章/句式弧线/胶囊（20 项断言）
  ai-smoke.mjs                真实 API 冒烟：生成 → 注入 → 交互断言 → 截图（LW_REUSE=1 复用已生成 JSON）
  test-server.mjs             服务端逻辑自测（NO_KEY / BAD_KEY / 修复）
  fetch-vendor.mjs            离线兜底资源抓取（当前流程未使用，保留备用）
docs/screenshots/             验收截图
```

## 验收脚本

```bash
npm run qa                # 永久回归：往返切页 + 硬断言，失败直接退出码 1
node scripts/verify.mjs   # 需先启动 dev server 与一个带 --remote-debugging-port 的 Chromium/Edge
node scripts/shots.mjs
```

契约现在是 7 种 data.kind（timeline / refraction / unitCircle / programmable / anatomy / syntax / flow），分布在 3 个模板下。

最近一次结果（`verify.mjs` + `check-curve.mjs`）：4 个预设均 `scroll=1080×1920`（零滚动）、最小字号 `14px`、所有热区 `≥56px` 且落在屏幕下部、读数宽度恒为 `157.5px`（拖动无抖动）、控制台 `0` 条 error/warning。
`check-curve.mjs` 的关键读数是硬证据：曲线 `viewBox` 与 CSS 尺寸完全相等（1742×116，非等比拉伸已消失），圆点 `14×14 / 5.6×5.6 / 10×10` 全为正圆，年份 `fontSize 14px` 渲染高度 17px；点击后 `focus-visible=false`、无描边，键盘 Tab 才出现软环。

## 防御性设计（面向 AI 实时生成的边界数据）

| 模板 | 兜底行为 |
| --- | --- |
| TimelineMapStage | 曲线层**零 JS 测量**：viewBox 0 0 1000 100 + preserveAspectRatio=none 画线，圆点/年份用百分比 HTML 定位，≥8 节点切横向滚动（minWidth=(n-1)*140+80）；地图坐标钳进 [12%,88%]×[16%,92%]，边缘标签自动改锚点；右栏内部滚动 |
| AnatomyBlockStage | 对比模式两细胞各自独立 viewBox + gap，结构上不可能重合；结构 >8 项时右栏网格内部滚动；无结构时给空态文案；conceptGrid 承载未收录主题 |
| InteractiveCanvasStage | NaN/Infinity 统一降级；Math.asin 入参钳到 ±1；tan 奇点显示 ∞ 而非科学计数法；控件 0–3 组合不换行不小于 56px |

## 手写批注

底栏画笔 → 信息区上方浮出笔色胶囊（墨黑 / 重点红 / 学科靛）+ 撤销一笔 / 清空笔迹 / 完成批注。
批注层是 DPR 适配的透明 canvas：笔迹以**归一化坐标**存储（`nx=(clientX-rect.left)/rect.width`），重绘时乘回当前可视尺寸，因此父级 `transform: scale`、高 DPI、窗口缩放都不会偏移或变形；每次重绘 `setTransform` 重置矩阵。窗口 resize 走兜底重新 fit（ResizeObserver 看不到祖先 scale 变化）。

## 三种渲染模式（kind 路由）

| kind | 引擎 | 适用 |
| --- | --- | --- |
| `timeline` | TimelineMapStage | 时空叙事 |
| `refraction` / `unitCircle` | 内置 Canvas 预设 | 折射、单位圆 |
| `programmable` | ProgrammableStage | 任意「拖滑块→现象连续变化」的数理化/音乐课题 |
| `anatomy` | 内置细胞矢量图谱 | 仅真核细胞 |
| `syntax` | SyntaxStage | 句子成分 / 公式拆解 |
| `flow` | FlowStage | 过程、循环、因果链 |

## 视觉规范（iPadOS 课堂版）

工艺规范沉淀在 `../livewidget-visual-craft/SKILL.md`：去硬边框靠光影分层、苹果级激活态（上浮 + 淡彩底 + 同色 1.5px 描边 + 环境影）、iOS 分段控件、反幽灵置灰（文字不透明度 ≥ 0.72）、空心尖角箭头。

Design Tokens 已同步：画布 `#F5F5F7`、卡片 `#FFFFFF` + `1px rgba(0,0,0,0.05)` 发丝环 + `0 2px 10px / 0 8px 24px` 双层漫射影、分段控件底槽 `rgba(0,0,0,0.05)`、缓动 `cubic-bezier(0.22, 1, 0.36, 1)`。
