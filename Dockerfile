# ─────────────────────────────────────────────
# 阶段 1：构建前端
# ─────────────────────────────────────────────
FROM node:20-alpine AS build
WORKDIR /app

# 只复制依赖清单，命中缓存
COPY package.json ./

# 云端只构建 Web 前端，不需要 Electron 二进制（桌面端在本地打包），避免下载约 100MB+
ENV ELECTRON_SKIP_BINARY_DOWNLOAD=1
RUN npm install --no-audit --no-fund

# 复制源码与 Skill（skill/ 是仓库内自包含副本，服务端运行时会读它）
COPY . .

# 打 .exe / .apk 时用：--build-arg VITE_API_BASE_URL=https://api.example.com
ARG VITE_API_BASE_URL=""
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}

RUN npm run build

# ─────────────────────────────────────────────
# 阶段 2：运行时（只带 dist + 服务端 + skill）
# 注意：不复制 node_modules，electron / electron-builder 等桌面构建依赖不会进入运行镜像
# ─────────────────────────────────────────────
FROM node:20-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    PORT=8787 \
    HOST=0.0.0.0

# 生产服务只用 Node 内置模块与本地 Skill，不需要任何第三方依赖
COPY --from=build /app/server ./server
COPY --from=build /app/src/lib ./src/lib
COPY --from=build /app/dist ./dist
COPY --from=build /app/skill ./skill
COPY --from=build /app/package.json ./package.json

# 非 root 运行
RUN addgroup -S app && adduser -S app -G app && mkdir -p /app/data && chown -R app:app /app
USER app

EXPOSE 8787

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8787)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server/livewidget.mjs"]
