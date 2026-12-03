# CHANGELOG

## v1.2.0 · 多模态识图（2026-12-03）

新增「上传题目图片 → 生成互动教具」，纯文本链路保持 100% 向后兼容。

### 前端

- **图片录入三通道**：上传按钮（`image/*`）、`Ctrl+V` 粘贴剪贴板截图、拖拽到输入条
- **本地压缩**（`src/utils/imageCompress.js`）：Canvas 等比缩放，长边 ≤1280px，输出 JPEG 0.8；单张原图上限 15MB；透明 PNG 先铺白底，避免转 JPEG 发黑
- **缩略图预览**：输入条上方紧凑胶囊（缩略图 + 尺寸 + × 删除），浮层定位不改变输入条高度，浅色 / 黑板双主题适配
- **只传图也能发**：不写字时自动补「请识别图片中的题目，并生成适合大屏课堂讲解的交互式教学教具」
- 生成成功后自动清空图片；首页与教具底栏各自独立的图片状态

### 后端

- 请求体上限提升到 **10MB**（`MAX_BODY_MB` 可调），超限返回 `413 PAYLOAD_TOO_LARGE` 友好提示
- `POST /api/generate` 新增可选字段 `imageBase64`，校验只接受 png / jpeg / webp 的 DataURL，非法值自动降级为纯文本（不报错）
- 有图时最后一条 `user` 消息改为标准多模态格式：`[{type:'text'},{type:'image_url'}]`
- 带图时跳过文本越界规则（图片本身就是题目）
- 支持 `DEEPSEEK_VISION_MODEL` 单独指定视觉模型，无图时仍用 `DEEPSEEK_MODEL`
- `/api/health` 新增 `features.vision`

### 质量

- 回归门禁 **363 项**（v1.1 的 344 + 新增 19 条图片链路断言）
- 新增 `scripts/test-vision.mjs`（`npm run test:vision`）：对本地假上游验证 6 种请求形态（纯文本 / 图片+空文字 / 图片+指令 / 非法图片 / 空请求 / 11MB 超限）
- 构建产物：`js 326.72 kB`（gzip 109.29 kB）/ `css 35.05 kB`

## v1.1.0 · Windows 桌面客户端（2026-12-03）

Electron 打包：`build:desktop` / `build:win`，NSIS 安装包 + zip 绿色包；桌面端通过 `VITE_API_BASE_URL` 直连云端生成接口。

## v1.0.0 · 灵境教具台 Web 正式版（2026-12-03）

首个正式版。6 大渲染引擎 + 云端 ASR + 全分辨率自适应 + 344 项回归门禁。
