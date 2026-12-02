/**
 * 生成意图判定：决定这次生成要不要带「当前教具」作为微调基准。
 *
 * 铁律（沿用上一轮已验证的行为，只抽出复用）：
 *  - 输入点名了别的学科 → 立刻脱离基准，避免旧结构污染新学科；
 *  - 输入是「新建 / 重新生成 / 演示一下」这类意图 → 脱离基准；
 *  - 输入是「改一下 / 调大 / 换成」这类微调 → 保留基准。
 */

const SUBJECTS = ['语文', '数学', '英语', '物理', '化学', '生物', '政治', '历史', '地理', '信息', '科学', '逻辑'];

const EDIT = /(改一下|改成|调大|调小|加一个|去掉|换成|替换|微调|再.{0,3}一点|补一个|调整)/;
const NEW = /(演示|讲解|讲一下|生成|新建|重新|制作|做一个|设计|直观讲|给我讲)/;

export function shouldKeepBase(prompt, model) {
  const p = (prompt || '').trim();
  if (!p) return true;
  const hit = SUBJECTS.find((x) => p.includes(x));
  const edit = EDIT.test(p);
  const create = NEW.test(p);
  if (hit && model && hit !== model.meta.subject) return false;
  if (edit && !create) return true;
  if (create) return false;
  return true;
}
