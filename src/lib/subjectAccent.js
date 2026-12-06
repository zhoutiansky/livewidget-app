/**
 * 学科 → 点缀色映射（全局唯一来源）
 *
 * 数理化（数学 / 物理 / 化学）统一用主题蓝紫 `indigo`，与「物理 · 光学」保持一致；
 * 生物用 `sage`，语文 / 英语保留各自的暖色。教具自身 meta.accent 仅在学科未收录时兜底，
 * 避免模型随机给色导致同学科不同色。
 */

const SUBJECT_ACCENT = {
  数学: 'indigo',
  物理: 'indigo',
  化学: 'indigo',
  生物: 'sage',
  语文: 'terracotta',
  英语: 'inkTeal',
};

const KNOWN = new Set(['indigo', 'inkTeal', 'sage', 'terracotta']);

/** 从「数学 · 几何」这类标签里取出学科名 */
function subjectOf(subject) {
  return String(subject || '').split(/[·•・/\s]/).filter(Boolean)[0] || '';
}

export function accentForSubject(subject, fallback = 'inkTeal') {
  const key = subjectOf(subject);
  const mapped = SUBJECT_ACCENT[key];
  if (mapped) return mapped;
  return KNOWN.has(fallback) ? fallback : 'inkTeal';
}
