/**
 * 预设注册表：直接引用仓库内 skill/fixtures 下的真实夹具，
 * 保证「沙盒里看到的就是 Skill 契约文件」，不做副本。
 */
import sushi from '../../skill/fixtures/sushi-timeline.json';
import refraction from '../../skill/fixtures/light-refraction.json';
import cell from '../../skill/fixtures/cell-anatomy.json';
import unitCircle from '../../skill/fixtures/unit-circle.json';
import handshake from '../../skill/fixtures/handshake.json';
import syntax from '../data/plaza/syntax.json';

export const PRESETS = [
  {
    key: 'sushi',
    label: '苏轼行迹与诗词情绪图谱',
    hint: '语文 · TimelineMapStage',
    model: sushi,
  },
  {
    key: 'refraction',
    label: '光的折射与全反射',
    hint: '物理 · InteractiveCanvasStage',
    model: refraction,
  },
  {
    key: 'cell',
    label: '真核细胞交互解剖台',
    hint: '生物 · AnatomyBlockStage',
    model: cell,
  },
  {
    key: 'syntax',
    label: '长难句成分拆解',
    hint: '英语 · AnatomyBlockStage · syntax',
    model: syntax,
  },
  {
    key: 'unitcircle',
    label: '单位圆与三角函数',
    hint: '数学 · InteractiveCanvasStage',
    model: unitCircle,
  },
  {
    key: 'handshake',
    label: '手拉手全等模型',
    hint: '数学 · InteractiveCanvasStage · programmable',
    model: handshake,
  },
];

export const STAGE_BY_TEMPLATE = {
  TimelineMapStage: 'timeline',
  InteractiveCanvasStage: 'canvas',
  AnatomyBlockStage: 'anatomy',
};

export function findPresetKey(model) {
  return (PRESETS.find((p) => p.model.meta.title === model.meta.title) || {}).key || null;
}
