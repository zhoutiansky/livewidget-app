import sushi from '../data/plaza/sushi.json';
import refraction from '../data/plaza/refraction.json';
import cell from '../data/plaza/cell.json';
import syntax from '../data/plaza/syntax.json';
import projectile from '../data/plaza/projectile.json';
import photosynthesis from '../data/plaza/photosynthesis.json';
import profit from '../data/plaza/profit.json';
import solar from '../data/plaza/solar.json';
import buoyancy from '../data/plaza/buoyancy.json';
import supply from '../data/plaza/supply.json';

/**
 * 全学科广场 · 内置静态精品库
 *
 * 全部是**已验证通过契约校验**的真实教具 JSON，打包进前端 bundle：
 * 点击秒开、零模型请求、离线可用 —— 面试演示不会因为网络或额度掉链子。
 */

export const ENGINE_LABEL = {
  timeline: '时空图谱',
  refraction: '动态画布',
  unitCircle: '动态画布',
  programmable: '可调控实验',
  anatomy: '交互解剖',
  syntax: '句式积木',
  flow: '流程图谱',
  conceptGrid: '概念积木',
};

export const PLAZA_GROUPS = ['全部', '物理', '数学', '语文·历史', '生物', '英语', '政治·地理'];

export const PLAZA = [
  { key: 'sushi', group: '语文·历史', widget: sushi },
  { key: 'refraction', group: '物理', widget: refraction },
  { key: 'cell', group: '生物', widget: cell },
  { key: 'syntax', group: '英语', widget: syntax },
  { key: 'projectile', group: '物理', widget: projectile },
  { key: 'photosynthesis', group: '生物', widget: photosynthesis },
  { key: 'profit', group: '数学', widget: profit },
  { key: 'solar', group: '政治·地理', widget: solar },
  { key: 'buoyancy', group: '物理', widget: buoyancy },
  { key: 'supply', group: '政治·地理', widget: supply },
];

export const PLAZA_BY_KEY = Object.fromEntries(PLAZA.map((p) => [p.key, p]));

/** 教具库里的记录按标题反查封面（不在广场里的教具自动回退矢量图） */
export const COVER_KEY_BY_TITLE = Object.fromEntries(PLAZA.map((p) => [p.widget.meta.title, p.key]));

export function engineOf(widget) {
  return ENGINE_LABEL[widget?.data?.kind] || ENGINE_LABEL[widget?.template] || '互动教具';
}
