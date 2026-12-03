import React from 'react';

/**
 * 全画布手写批注层
 *
 * 坐标模型（关键）：
 *  - 笔迹一律以 **归一化坐标** 存储：nx = (clientX - rect.left) / rect.width
 *  - 重绘时乘回当前 rect.width / rect.height，因此父级 transform: scale、
 *    Windows 125%/150% 缩放、窗口 Resize 都不会造成偏移或变形
 *  - 每次重绘都 setTransform(dpr,0,0,dpr,0,0) 重置矩阵，绝不累积 scale
 *  - 后备缓冲区尺寸按 **可视尺寸**（getBoundingClientRect）同步；
 *    布局尺寸不变但祖先 scale 变化时靠 window resize 兜底重新 fit
 */

function drawStroke(ctx, stroke, w, h) {
  const pts = stroke.points;
  if (!pts || !pts.length) return;
  ctx.save();
  ctx.strokeStyle = stroke.color;
  ctx.fillStyle = stroke.color;
  ctx.lineWidth = stroke.width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const X = (p) => p.nx * w;
  const Y = (p) => p.ny * h;

  if (pts.length === 1) {
    ctx.beginPath();
    ctx.arc(X(pts[0]), Y(pts[0]), stroke.width / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  ctx.beginPath();
  ctx.moveTo(X(pts[0]), Y(pts[0]));
  for (let i = 1; i < pts.length - 1; i += 1) {
    const mx = (X(pts[i]) + X(pts[i + 1])) / 2;
    const my = (Y(pts[i]) + Y(pts[i + 1])) / 2;
    ctx.quadraticCurveTo(X(pts[i]), Y(pts[i]), mx, my);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(X(last), Y(last));
  ctx.stroke();
  ctx.restore();
}

const AnnotationLayer = React.forwardRef(function AnnotationLayer({ active, color, width = 3.6 }, ref) {
  const canvasRef = React.useRef(null);
  const strokesRef = React.useRef([]);
  const currentRef = React.useRef(null);
  const rafRef = React.useRef(0);
  const sizeRef = React.useRef({ w: 0, h: 0, dpr: 1 });

  const redraw = React.useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { w, h, dpr } = sizeRef.current;
    if (!w || !h) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); // 绝对重置，不累积
    ctx.clearRect(0, 0, canvas.width / dpr + 1, canvas.height / dpr + 1);

    for (const s of strokesRef.current) drawStroke(ctx, s, w, h);
    if (currentRef.current) drawStroke(ctx, currentRef.current, w, h);

    canvas.dataset.strokes = String(strokesRef.current.length);
    canvas.dataset.live = currentRef.current ? '1' : '0';
  }, []);

  /** 按可视尺寸同步后备缓冲区 */
  const syncSize = React.useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return false;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return false;
    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));
    const changed = canvas.width !== w || canvas.height !== h;
    if (changed) {
      canvas.width = w;
      canvas.height = h;
    }
    sizeRef.current = { w: rect.width, h: rect.height, dpr };
    return changed;
  }, []);

  const schedule = React.useCallback(() => {
    if (rafRef.current) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = 0;
      syncSize();
      redraw();
    });
  }, [redraw, syncSize]);

  React.useEffect(() => {
    syncSize();
    redraw();

    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const ro = new ResizeObserver(() => {
      syncSize();
      redraw();
    });
    ro.observe(canvas);

    // 祖先 transform: scale 变化不会触发 ResizeObserver，靠 resize 兜底
    const onResize = () => {
      requestAnimationFrame(() => {
        syncSize();
        redraw();
      });
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('lw:stage-scale', onResize);
    window.visualViewport?.addEventListener?.('resize', onResize);

    return () => {
      ro.disconnect();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('lw:stage-scale', onResize);
      window.visualViewport?.removeEventListener?.('resize', onResize);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [redraw, syncSize]);

  React.useImperativeHandle(ref, () => ({
    clear() {
      strokesRef.current = [];
      currentRef.current = null;
      redraw();
    },
    undo() {
      strokesRef.current.pop();
      redraw();
    },
    count() {
      return strokesRef.current.length;
    },
    refit() {
      syncSize();
      redraw();
    },
    hasInk() {
      const canvas = canvasRef.current;
      if (!canvas) return false;
      const ctx = canvas.getContext('2d');
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      for (let i = 3; i < data.length; i += 4) if (data[i] > 0) return true;
      return false;
    },
  }));

  /** 归一化坐标：与 DPR、祖先 scale、CSS 尺寸全部解耦 */
  const pointOf = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    return {
      nx: (e.clientX - rect.left) / rect.width,
      ny: (e.clientY - rect.top) / rect.height,
    };
  };

  const onPointerDown = (e) => {
    if (!active) return;
    e.preventDefault();
    syncSize(); // 落笔前对齐真实可视尺寸
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* 合成事件可能没有 pointerId */
    }
    const p = pointOf(e);
    if (!p) return;
    currentRef.current = { color, width, points: [p] };
    schedule();
  };

  const onPointerMove = (e) => {
    if (!active || !currentRef.current) return;
    const p = pointOf(e);
    if (!p) return;
    const pts = currentRef.current.points;
    const last = pts[pts.length - 1];
    const { w, h } = sizeRef.current;
    if (Math.abs((p.nx - last.nx) * w) + Math.abs((p.ny - last.ny) * h) < 1.1) return;
    pts.push(p);
    schedule();
  };

  const finish = (e) => {
    if (!currentRef.current) return;
    const stroke = currentRef.current;
    currentRef.current = null;
    if (stroke.points.length) strokesRef.current.push(stroke);
    try {
      if (e && e.currentTarget && e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      /* ignore */
    }
    syncSize();
    redraw();
  };

  return (
    <canvas
      ref={canvasRef}
      data-annotation-canvas
      aria-hidden={!active}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={finish}
      onPointerCancel={finish}
      onPointerLeave={(e) => {
        if (currentRef.current) finish(e);
      }}
      style={{
        position: 'absolute',
        inset: 0,
        display: 'block',
        width: '100%',
        height: '100%',
        margin: 0,
        padding: 0,
        border: 0,
        boxSizing: 'border-box',
        zIndex: 20,
        touchAction: 'none',
        pointerEvents: active ? 'auto' : 'none',
        cursor: active ? 'crosshair' : 'default',
      }}
    />
  );
});

export default AnnotationLayer;
