# 安装 / 挂载说明

本 Skill 是一个目录型技能包（`<name>/SKILL.md` + `schema.json` + `fixtures/` + `scripts/`）。
DSH 的技能发现规则是扫描技能根目录下的 `SKILL.md`，dsh-skill-hub 也是按同一规则索引。

## 1. 挂载到 DSH 用户技能库

在本机 `cmd`（**不要**用管理员）执行一次目录联接，避免复制副本漂移：

```bat
mkdir "%USERPROFILE%\.dsh\skills" 2>nul
mklink /J "%USERPROFILE%\.dsh\skills\livewidget-pedagogy-skill" "D:\agent工作区\livewidget-pedagogy-skill"
```

然后：

1. 重启 DSH（或打开设置页的 skill-hub 面板刷新一次）；
2. 在 skill-hub 里应能看到 `livewidget-pedagogy-skill`，可查看 frontmatter、诊断、启停。

> 为什么不让 agent 直接写 `~/.dsh/skills`：当前会话的文件沙箱只放开工作区，往用户目录写会被拒绝。

## 2. 校验契约

```bash
node livewidget-pedagogy-skill/scripts/validate-fixtures.mjs
```

输出示例：

```
PASS  cell-anatomy.json          AnatomyBlockStage · 标题「真核细胞交互解剖台」9字 · 底部控件 1 个
PASS  light-refraction.json      InteractiveCanvasStage · 标题「光的折射与全反射」8字 · 底部控件 3 个
PASS  sushi-timeline.json        TimelineMapStage · 标题「苏轼行迹与情绪图谱」9字 · 底部控件 1 个
PASS  unit-circle.json           InteractiveCanvasStage · 标题「单位圆与三角函数」8字 · 底部控件 3 个

4/4 份夹具通过 Schema + 语义校验
```

也可校验任意一份 JSON：

```bash
node livewidget-pedagogy-skill/scripts/validate-fixtures.mjs some-widget.json
```

## 3. 契约的三层防线

1. `schema.json`：结构约束（枚举、长度、数量、数值区间、`additionalProperties: false`）。
2. `scripts/contract.mjs` 的 `semanticCheck`：Schema 表达不了的跨字段规则（模板↔kind、控件总数 ≤3、读数键白名单、年份单调、id 唯一）。
3. 渲染器：即使前两层被绕过，渲染器也只认已知 `kind` 与结构键，未知字段一律丢弃。

## 4. 触发方式

教师侧不需要知道 JSON。DSH 会话里出现「帮我把某个知识点做成大屏教具 / 这个需求该用哪个模板 / 校验这份教具 JSON」时命中该 Skill；模型只输出一个 JSON 对象，禁止 HTML/CSS。
