import React from 'react';
import { apiUrl } from './api.js';

/**
 * 语音输入 Hook（麦克风电平 + 浏览器语音转文字）
 *
 * 设计要点：
 *  1. **两条通道并行**：Web Audio 拿实时电平（驱动声纹），SpeechRecognition 拿文字；
 *     文字通道失败时声纹照样工作，用户至少知道"声音被收进去了"。
 *  2. **追加而不是覆盖**：识别结果按「已确认文本 + 当前中间态」拼装后回抛，
 *     调用方把它接到"开始录音前的输入"后面，绝不吞掉用户已输入的内容。
 *  3. **错误绝不静默**：onerror 的 error code 逐一翻译成人话，同时 console 打印原始 code。
 *  4. **彻底释放麦克风**：stop / 出错 / 组件卸载都会 stop 所有 MediaStreamTrack 并 close AudioContext，
 *     否则地址栏小红点会一直亮着。
 *  5. 预留 `transcriber` 注入位：Phase 2 接云端 ASR 时，只需换掉 createRecognizer 的实现。
 */

/* 静音自动停止（VAD）：有效说话 ≥0.6s 后，连续静音 1.5s 即自动收尾 */
const VAD_ON = 0.02; // rms 阈值
const VAD_MIN_SPEECH_MS = 600;
const VAD_SILENCE_MS = 1500;
const PARTIAL_EVERY_MS = 800; // 边说边出字：每 0.8s 用累计 Blob 上传一次（16kbps 纯人声，跨境更轻）
const ASR_BITS_PER_SECOND = 16000; // 显式 16kbps 单声道：纯人声足够清晰，体积约为默认的 1/8

const ERR_TEXT = {
  'not-allowed': '麦克风权限被拒绝，请在地址栏的站点设置里允许麦克风后重试',
  'service-not-allowed': '浏览器禁用了语音识别服务，请检查站点权限或换用 Edge',
  'audio-capture': '没有找到可用的麦克风设备，请检查设备连接',
  network: '当前浏览器语音服务不可达（Chrome 的语音识别走 Google 服务，国内常被拦截），建议改用 Edge 或手动输入',
  'no-speech': '没有听到声音，请靠近麦克风再说一次',
  'aborted': '',
  'language-not-supported': '当前浏览器不支持中文语音识别，请手动输入',
};

export function speechSupported() {
  if (typeof window === 'undefined') return false;
  return !!(window.SpeechRecognition || window.webkitSpeechRecognition);
}

function createRecognizer() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return null;
  const r = new SR();
  r.lang = 'zh-CN';
  r.interimResults = true;
  r.continuous = true;
  r.maxAlternatives = 1;
  return r;
}

/** 后端是否存在可用的云端 ASR（由 /api/health 的 features.asr 决定） */
export async function cloudAsrReady() {
  try {
    const r = await fetch(apiUrl('/api/health'), { headers: { accept: 'application/json' } });
    if (!r.ok) return false;
    const j = await r.json();
    return !!j?.features?.asr;
  } catch {
    return false;
  }
}

/** 把 MediaRecorder 录到的音频交给后端转写；失败时抛错由调用方降级 */
export async function transcribeBlob(blob, { seconds = 0 } = {}) {
  const r = await fetch(apiUrl('/api/asr'), {
    method: 'POST',
    headers: {
      'Content-Type': blob.type || 'audio/webm',
      // 服务端据此做 60s 上限校验（浏览器不解析音频容器时长，客户端代报）
      'X-Audio-Seconds': String(Math.max(0, Math.round(seconds))),
    },
    body: blob,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.ok) {
    const err = new Error(j.message || `语音识别失败（${r.status}）`);
    err.code = j.code || 'ASR_FAILED';
    err.status = r.status;
    throw err;
  }
  return String(j.text || '');
}

export function useVoiceInput({ onText, onError, onStateChange, transcriber = null } = {}) {
  const [listening, setListening] = React.useState(false);
  const [level, setLevel] = React.useState(0);
  const [seconds, setSeconds] = React.useState(0);
  const refs = React.useRef({ stream: null, ctx: null, raf: 0, recog: null, stopping: false, finalText: '', timer: 0 });

  const emitState = (s) => onStateChange?.(s);

  const releaseAudio = React.useCallback(() => {
    const R = refs.current;
    cancelAnimationFrame(R.raf);
    R.raf = 0;
    if (R.partialTimer) {
      clearInterval(R.partialTimer);
      R.partialTimer = 0;
    }
    if (R.timer) {
      clearInterval(R.timer);
      R.timer = 0;
    }
    if (R.stream) {
      R.stream.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          /* ignore */
        }
      });
      R.stream = null;
    }
    if (R.ctx) {
      try {
        R.ctx.close();
      } catch {
        /* ignore */
      }
      R.ctx = null;
    }
    setLevel(0);
  }, []);

  const stop = React.useCallback(
    ({ silent = false } = {}) => {
      const R = refs.current;
      R.stopping = true;
      try {
        R.recog?.stop();
      } catch {
        /* ignore */
      }
      R.recog = null;

      /* 云端 ASR：先收尾录音再释放麦克风，然后把整段音频送去转写 */
      const rec = R.recorder;
      R.recorder = null;
      if (R.partialTimer) {
        clearInterval(R.partialTimer);
        R.partialTimer = 0;
      }
      const spoken = R.startedAt ? (Date.now() - R.startedAt) / 1000 : 0;
      /* 刚拿到过转写结果（<600ms）说明文字最新，直接提交，跳过冗余的末次整段上传 */
      const fresh = R.lastPartialAt && Date.now() - R.lastPartialAt < 600;
      if (rec && transcriber && !fresh && rec.state !== 'inactive') {
        try {
          rec.stop();
        } catch {
          /* ignore */
        }
        const job = new Promise((resolve, reject) => {
          rec.onstop = () => {
            const chunks = R.chunks || [];
            R.chunks = [];
            if (!chunks.length) return resolve('');
            if (spoken < 0.5) {
              const e = new Error('说话时间太短（少于 0.5 秒），请按住说完一句再松开');
              e.code = 'TOO_SHORT';
              return reject(e);
            }
            const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
            emitState('transcribing');
            return resolve(transcriber(blob, { seconds: spoken }));
          };
          setTimeout(() => resolve(''), 8000);
        });
        job
          .then((text) => {
            emitState('stopped');
            if (text) onText?.(String(text).trim(), { final: true });
            else onError?.({ code: 'asr', message: '这次没有听清，再说一次或直接打字输入' });
          })
          .catch((e) => {
            const msg =
              e.code === 'TOO_SHORT'
                ? e.message
                : e.code === 'ASR_UNAVAILABLE'
                  ? '云端语音识别尚未开通，可以直接打字输入'
                  : `语音识别没成功（${e.message}），可以直接打字输入`;
            onError?.({ code: e.code || 'asr', message: msg });
          });
      }

      releaseAudio();
      setListening(false);
      R.finalText = '';
      if (!silent) emitState('stopped');
    },
    [releaseAudio, transcriber, onText, onError],
  );

  // 卸载兜底：绝不把麦克风留在开启状态
  React.useEffect(
    () => () => {
      refs.current.stopping = true;
      try {
        refs.current.recog?.abort();
      } catch {
        /* ignore */
      }
      releaseAudio();
    },
    [releaseAudio],
  );

  React.useEffect(() => {
    refs.current.stopRef = stop;
  }, [stop]);

  const start = React.useCallback(async () => {
    if (listening) return false;
    if (!speechSupported()) {
      onError?.({ code: 'unsupported', message: '当前浏览器不支持语音转文字（无 SpeechRecognition），请手动输入或换用 Edge' });
      return false;
    }

    const R = refs.current;
    R.stopping = false;
    R.finalText = '';
    R.chunks = [];
    R.recorder = null;
    R.startedAt = 0;

    /* ① 先拿麦克风电平 —— 这一步失败通常是权限/设备问题，直接给出精准提示 */
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      R.stream = stream;
      const Ctx = window.AudioContext || window.webkitAudioContext;
      const ctx = new Ctx();
      R.ctx = ctx;
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.75;
      src.connect(analyser);
      const buf = new Uint8Array(analyser.fftSize);

      const tick = () => {
        if (!refs.current.ctx) return;
        analyser.getByteTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i += 1) {
          const v = (buf[i] - 128) / 128;
          sum += v * v;
        }
        const rms = Math.sqrt(sum / buf.length);
        // 感知尺度：人声 rms 常见 0.005~0.25，映射到 0~1
        const norm = Math.min(1, Math.max(0, (rms - 0.004) / 0.14));
        setLevel((prev) => prev * 0.55 + norm * 0.45);

        /* VAD：有声音就不计时静音；连续静音够久且说过话 → 自动停止并转写 */
        const cur = refs.current;
        if (cur.recorder) {
          const now = performance.now();
          const dt = cur.lastTick ? Math.min(150, now - cur.lastTick) : 16;
          cur.lastTick = now;
          if (rms > VAD_ON) {
            cur.speechMs = (cur.speechMs || 0) + dt;
            cur.silenceMs = 0;
          } else if ((cur.speechMs || 0) > 0) {
            cur.silenceMs = (cur.silenceMs || 0) + dt;
          }
          if ((cur.speechMs || 0) >= VAD_MIN_SPEECH_MS && (cur.silenceMs || 0) >= VAD_SILENCE_MS) {
            cur.speechMs = 0;
            cur.silenceMs = 0;
            cur.stopRef?.({ auto: true });
          }
        }
        refs.current.raf = requestAnimationFrame(tick);
      };
      tick();

      /* ①.5 配了云端 ASR 就先录音，停止时整段送去转写（比浏览器识别更准、也不依赖 Google 服务） */
      if (transcriber && typeof MediaRecorder !== 'undefined') {
        try {
          const type = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : '';
          const opts = { audioBitsPerSecond: ASR_BITS_PER_SECOND };
          if (type) opts.mimeType = type;
          const rec = new MediaRecorder(stream, opts);
          rec.ondataavailable = (ev) => {
            if (ev.data && ev.data.size) refs.current.chunks.push(ev.data);
          };
          /* 1s 一片：首片带容器头，后续追加；合并后的 Blob 才是完整可解码的音频 */
          rec.start(400);
          R.recorder = rec;
          R.startedAt = Date.now();
          R.speechMs = 0;
          R.silenceMs = 0;
          R.lastTick = performance.now();
          R.sending = false;

          /* 边说边出字：每 2s 把「累计的全部片段」合并成带完整文件头的 Blob 发一次，
             用 sending 做并发锁，上一轮没返回就不再发，避免排队与重复上屏。 */
          R.partialTimer = setInterval(() => {
            const S = refs.current;
            if (!S.recorder || S.sending) return;
            const chunks = (S.chunks || []).slice();
            if (!chunks.length) return;
            const spoken = S.startedAt ? (Date.now() - S.startedAt) / 1000 : 0;
            if (spoken < 1) return;
            S.sending = true;
            const blob = new Blob(chunks, { type: S.recorder.mimeType || 'audio/webm' });
            Promise.resolve(transcriber(blob, { seconds: spoken, partial: true }))
              .then((text) => {
                if (text && S.recorder) {
                  onText?.(String(text).trim(), { final: false, partial: true });
                  S.lastPartialAt = Date.now();
                }
              })
              .catch(() => {})
              .finally(() => {
                S.sending = false;
              });
          }, PARTIAL_EVERY_MS);
        } catch {
          R.recorder = null; // 录不了就回退浏览器识别
        }
      }
    } catch (e) {
      const code = e?.name === 'NotAllowedError' ? 'not-allowed' : e?.name === 'NotFoundError' ? 'audio-capture' : 'audio-capture';
      releaseAudio();
      onError?.({ code, message: ERR_TEXT[code] || `麦克风打开失败：${e?.message || e?.name}` });
      return false;
    }

    /* ② 云端 ASR 已接管文字通道：跳过浏览器识别 */
    if (R.recorder) {
      setListening(true);
      setSeconds(0);
      R.timer = setInterval(() => setSeconds((v) => v + 1), 1000);
      emitState('listening');
      return true;
    }

    /* ② 再启语音识别 —— 出错只影响文字，不影响声纹 */
    const recog = createRecognizer();
    R.recog = recog;
    let committed = '';

    recog.onresult = (ev) => {
      let interim = '';
      for (let i = ev.resultIndex; i < ev.results.length; i += 1) {
        const res = ev.results[i];
        const txt = res[0]?.transcript ?? '';
        if (res.isFinal) committed += txt;
        else interim += txt;
      }
      R.finalText = committed;
      const full = (committed + interim).trim();
      if (full) onText?.(full, { final: !!committed });
    };

    recog.onerror = (ev) => {
      const code = ev?.error || 'unknown';
      // 详细错误只打到控制台，UI 只给人话
      // eslint-disable-next-line no-console
      console.warn('[LiveWidget] speech error:', code, ev?.message || '');
      if (code === 'aborted' || refs.current.stopping) return;
      stop({ silent: true });
      onError?.({ code, message: ERR_TEXT[code] || `语音识别失败（${code}），请手动输入` });
    };

    recog.onend = () => {
      // 浏览器会自己结束（静音超时）；用户没点结束时自动续上，保证一段话能连续识别
      if (!refs.current.stopping && refs.current.recog === recog) {
        try {
          recog.start();
          return;
        } catch {
          /* ignore */
        }
      }
      if (!refs.current.stopping) stop({ silent: true });
    };

    try {
      recog.start();
    } catch {
      // InvalidStateError：已在运行，忽略
    }
    setListening(true);
    setSeconds(0);
    R.timer = setInterval(() => setSeconds((v) => v + 1), 1000);
    emitState('listening');
    return true;
  }, [listening, onError, onText, releaseAudio, stop]);

  return { listening, level, seconds, start, stop, supported: speechSupported() };
}
