# 部署手册（Phase 2）

单容器 / 单服务即可上线：Node 进程同时托管前端 `dist/` 与 `/api/*`。

---

## 1. 推送到 GitHub

```bash
cd livewidget-sandbox
git remote add origin git@github.com:<你的账号>/livewidget.git   # 首次
git push -u origin main
git push origin v1.0-phase1-freeze                               # 封版标签
```

仓库已自包含：`skill/` 是教学法 Skill 的同步副本（`npm run skill:sync` 重新同步），
部署时不需要仓库外的任何目录。

## 2. 云端环境变量清单

| 变量 | 必需 | 默认 | 说明 |
| --- | --- | --- | --- |
| `DEEPSEEK_API_KEY` | ✅ | — | 模型密钥，只在服务端读取，永不下发浏览器 |
| `DEEPSEEK_BASE_URL` | | `https://api.deepseek.com` | 兼容 OpenAI 协议的网关地址 |
| `DEEPSEEK_MODEL` | | `deepseek-flash` | 模型名 |
| `PORT` | | `8787` | 监听端口（PaaS 会自动注入，务必读 `process.env.PORT`） |
| `HOST` | | `0.0.0.0` | 绑定地址 |
| `RATE_PER_MIN` | | `6` | 单 IP 每分钟上限 |
| `RATE_PER_HOUR` | | `30` | 单 IP 每小时上限 |
| `DAILY_LIMIT` | | `200` | 全站每日熔断阈值（只有真正调用模型才计数） |
| `METRICS_TOKEN` | 建议 | — | `/api/metrics?token=` 的只读口令；不填则接口关闭 |
| `METRICS_FILE` | | — | JSONL 落盘路径（如 `/app/data/metrics.jsonl`），不填只留内存 |
| `ASR_ENDPOINT` | | — | 云端语音识别地址（配了就打 `/api/asr`，否则前端自动回退浏览器识别） |
| `ASR_API_KEY` | | — | 语音服务密钥 |
| `ASR_PROVIDER` | | — | 供应商标识，仅用于报表 |
| `ASR_LANG` | | `zh-CN` | 识别语言 |
| `SKILL_DIR` | | 自动 | 覆盖 Skill 目录，默认依次尝试 `./skill`、`../livewidget-pedagogy-skill` |

## 3. 三种启动方式

```bash
# A. 本机 / 云主机
npm ci && npm run build
NODE_ENV=production PORT=8787 node server/livewidget.mjs

# B. Docker（仓库根目录即为上下文）
docker build -t livewidget .
docker run -p 8787:8787 -e DEEPSEEK_API_KEY=sk-... -e METRICS_TOKEN=*** livewidget

# C. Zeabur / Railway（识别 Dockerfile 即可，端口读 PORT）
```

## 4. 上线自检

```bash
curl -s localhost:8787/api/health | jq '{ok,version,model,features,limits}'
curl -s -X POST localhost:8787/api/generate -H 'Content-Type: application/json' \
     -d '{"prompt":"浮力与排开体积的关系"}' | jq '{ok:.ok,title:.widget.meta.title,usage}'
curl -s "localhost:8787/api/metrics?token=$METRICS_TOKEN&limit=5" | jq '.summary'
```

预期：
- `/api/health` → `ok:true`、`model.configured:true`、`features.limits:true`
- `/api/generate` → `200` + 合规 widget + `usage`
- 连打 7 次 → 第 7 次 `429 RATE_LIMIT`
- `/api/metrics` 无 token → `401`；正确 token → 汇总 + 明细

## 5. 已知边界

- 限流是**进程内内存**实现：单实例足够；多实例（负载均衡）请把 `server/limits.mjs` 换成 Redis 实现，接口不变。
- `METRICS_FILE` 建议挂持久卷，否则容器重建后 JSONL 丢失（内存缓冲也只保留最近 500 条）。
- 语音识别默认关闭；配置 `ASR_ENDPOINT` + `ASR_API_KEY` 后 `/api/health` 的 `features.asr` 变为 `true`，前端自动切到 `/api/asr`。
