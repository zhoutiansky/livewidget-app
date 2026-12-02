import React from 'react';

/**
 * 实时声纹：6 根圆角律动柱
 *  - level（0~1，来自 AnalyserNode 的 RMS）决定整体振幅；
 *  - 每根柱子一个固定的相位差 + 轻微随机，看起来像"活的"而不是整齐的跳动；
 *  - 只在录音时跑 rAF，停止即卸载，零后台开销。
 */
export default function VoiceWave({ level = 0, active = true, bars = 6, height = 22, color }) {
  const [tick, setTick] = React.useState(0);

  React.useEffect(() => {
    if (!active) return undefined;
    let raf = 0;
    const loop = () => {
      setTick((v) => v + 1);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [active]);

  const amp = Math.min(1, Math.max(0, level));
  const phases = [0, 1.7, 3.1, 0.9, 2.4, 4.2];
  const weights = [0.72, 1, 0.86, 0.94, 0.78, 0.62];

  return (
    <span className="flex items-center" style={{ gap: 3, height, color: color || 'var(--accent)' }} aria-hidden="true">
      {Array.from({ length: bars }).map((_, i) => {
        const wave = 0.5 + 0.5 * Math.sin(tick * 0.16 + phases[i % phases.length]);
        // 静音时也保留 28% 的底高，看起来是"安静的波形"而不是一排小点
        const h = Math.max(6, (0.28 + amp * (0.5 + 0.5 * wave)) * height * weights[i % weights.length]);
        return (
          <span
            key={i}
            style={{
              width: 3,
              height: Math.round(h),
              borderRadius: 999,
              background: 'currentColor',
              opacity: 0.62 + 0.38 * amp,
              transition: 'height 90ms linear, opacity 120ms linear',
            }}
          />
        );
      })}
    </span>
  );
}
