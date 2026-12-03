/**
 * 轻量内存级限流 + 每日额度熔断
 *
 * 目的：作品集公开后，避免单个访客或爬虫把模型额度刷爆。
 * 语义：
 *  - 每 IP 每分钟 / 每小时窗口计数；超限返回 429 + Retry-After
 *  - 全站每日总调用上限熔断；跨天自动清零
 *  - 全部阈值都可由环境变量覆盖，默认值偏保守
 *
 * 纯内存实现：单容器/单进程足够；多实例部署时应换成 Redis（接口保持不变）。
 */

const MINUTE = 60 * 1000;
const HOUR = 60 * 60 * 1000;

const num = (v, d) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : d;
};

const todayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function createLimiter(env = process.env) {
  const cfg = {
    perMin: num(env.RATE_PER_MIN, 6),
    perHour: num(env.RATE_PER_HOUR, 30),
    daily: num(env.DAILY_LIMIT, 200),
  };

  const buckets = new Map(); // ip -> { min: number[], hour: number[], last }
  let dayKey = todayKey();
  let dayCount = 0;
  let dayTokens = { prompt: 0, completion: 0 };

  const rollDay = () => {
    const key = todayKey();
    if (key !== dayKey) {
      dayKey = key;
      dayCount = 0;
      dayTokens = { prompt: 0, completion: 0 };
      buckets.clear();
    }
  };

  return {
    config: { ...cfg },

    /** @returns {{ok:boolean, code?:string, message?:string, retryAfter?:number, remaining?:number}} */
    check(ip) {
      rollDay();
      const now = Date.now();
      const id = String(ip || 'unknown');
      let b = buckets.get(id);
      if (!b) {
        b = { min: [], hour: [], last: now };
        buckets.set(id, b);
        // 控制内存：超过 5000 个 IP 时清掉最久未活动的
        if (buckets.size > 5000) {
          const oldest = [...buckets.entries()].sort((a, z) => a[1].last - z[1].last).slice(0, 1000);
          oldest.forEach(([k]) => buckets.delete(k));
        }
      }
      b.min = b.min.filter((t) => now - t < MINUTE);
      b.hour = b.hour.filter((t) => now - t < HOUR);
      b.last = now;

      if (b.min.length >= cfg.perMin) {
        const retry = Math.max(1, Math.ceil((MINUTE - (now - b.min[0])) / 1000));
        return {
          ok: false,
          code: 'RATE_LIMIT',
          message: `生成得有点快。每分钟最多 ${cfg.perMin} 次，请 ${retry} 秒后再试。`,
          retryAfter: retry,
        };
      }
      if (b.hour.length >= cfg.perHour) {
        const retry = Math.max(1, Math.ceil((HOUR - (now - b.hour[0])) / 1000));
        return {
          ok: false,
          code: 'RATE_LIMIT',
          message: `本小时已达上限（${cfg.perHour} 次）。可以先看看教具库里的成品，稍后再试。`,
          retryAfter: retry,
        };
      }
      if (dayCount >= cfg.daily) {
        return {
          ok: false,
          code: 'QUOTA_EXCEEDED',
          message: '今天的全站生成额度已用完，明天再来即可继续创建教具。',
          retryAfter: 3600,
        };
      }

      b.min.push(now);
      b.hour.push(now);
      return { ok: true, remaining: Math.max(0, cfg.daily - dayCount) };
    },

    /** 真正调用模型前扣一次全站日额度（边界拒答不扣） */
    consumeDaily() {
      rollDay();
      dayCount += 1;
    },

    /** 统计 token 用量，供 /api/metrics 报表 */
    addTokens(usage) {
      if (!usage) return;
      dayTokens.prompt += Number(usage.prompt_tokens) || 0;
      dayTokens.completion += Number(usage.completion_tokens) || 0;
    },

    stats() {
      rollDay();
      return {
        date: dayKey,
        dayCount,
        limits: { ...cfg },
        ips: buckets.size,
        tokens: { ...dayTokens },
      };
    },
  };
}

let asrSingleton = null;

/** /api/asr 独立限流：实时增量转写会频繁调用，不能和生成共用 6/min 的额度 */
export function getAsrLimiter(env = {}) {
  if (!asrSingleton) {
    asrSingleton = createLimiter({
      RATE_PER_MIN: env.ASR_RATE_PER_MIN || 30,
      RATE_PER_HOUR: env.ASR_RATE_PER_HOUR || 600,
      DAILY_LIMIT: env.ASR_DAILY_LIMIT || 5000,
    });
  } else {
    asrSingleton.config.perMin = num(env.ASR_RATE_PER_MIN, asrSingleton.config.perMin);
    asrSingleton.config.perHour = num(env.ASR_RATE_PER_HOUR, asrSingleton.config.perHour);
    asrSingleton.config.daily = num(env.ASR_DAILY_LIMIT, asrSingleton.config.daily);
  }
  return asrSingleton;
}

let singleton = null;
/** 进程内单例：首次调用用合并后的 env 建表，之后只更新阈值 */
export function getLimiter(env) {
  if (!singleton) singleton = createLimiter(env);
  else if (env) {
    singleton.config.perMin = num(env.RATE_PER_MIN, singleton.config.perMin);
    singleton.config.perHour = num(env.RATE_PER_HOUR, singleton.config.perHour);
    singleton.config.daily = num(env.DAILY_LIMIT, singleton.config.daily);
  }
  return singleton;
}
