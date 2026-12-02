/**
 * 学段 · 学科级联选择器（软兜底上下文 curriculumAnchor）
 *
 * 设计原则：
 *  - 默认「自动识别」= null，绝不强行给模型塞锚点；
 *  - 锚点只是**软兜底**：输入本身带明确跨学科特征（英文句子 / 化学方程式 / 朝代）时，
 *    以输入文本为准，锚点不得串台（这条规则同时写在 livewidget-pedagogy-skill/SKILL.md 里）；
 *  - 首页与教具页共享同一份状态，并持久化到 localStorage。
 */

export const STORAGE_KEY = 'livewidget.curriculumAnchor';

export const GRADES = ['小学', '初中', '高中', '大学'];

/**
 * 每个学段给 6 个学科，保证弹层右栏恒定为 6 行（464×250，与设计稿同高）。
 * 小学刻意不含物理 / 化学 —— 课标上不存在，选了就是串台。
 */
export const SUBJECTS_BY_GRADE = {
  小学: ['语文', '数学', '英语', '科学', '音乐', '其他'],
  初中: ['语文', '数学', '英语', '物理', '化学', '其他'],
  高中: ['语文', '数学', '英语', '物理', '化学', '生物'],
  大学: ['数学', '英语', '物理', '计算机', '经济', '其他'],
};

export const AUTO_ANCHOR = Object.freeze({ grade: null, subject: null });

export function isAnchor(v) {
  return !!v && typeof v === 'object' && !!v.grade && !!v.subject;
}

export function labelOf(anchor) {
  return isAnchor(anchor) ? `${anchor.grade}${anchor.subject}` : '自动识别';
}

export function loadAnchor() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...AUTO_ANCHOR };
    const v = JSON.parse(raw);
    // 只接受当前枚举内的组合，避免旧数据把选择器顶到非法态
    if (isAnchor(v) && (SUBJECTS_BY_GRADE[v.grade] || []).includes(v.subject)) return { grade: v.grade, subject: v.subject };
  } catch {
    /* localStorage 被禁用 / JSON 坏了都直接回到自动识别 */
  }
  return { ...AUTO_ANCHOR };
}

export function saveAnchor(anchor) {
  try {
    if (isAnchor(anchor)) window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ grade: anchor.grade, subject: anchor.subject }));
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* 隐私模式下忽略 */
  }
}

/** 传给服务端的最小载荷：自动识别时返回 null，不占 token */
export function toPayload(anchor) {
  return isAnchor(anchor) ? { grade: anchor.grade, subject: anchor.subject } : null;
}
