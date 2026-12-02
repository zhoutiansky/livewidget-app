import React from 'react';

/**
 * 遥测栏底部插槽（RailSlot）
 *
 * 「原题条件卡」必须落在主白卡内部、右侧遥测栏的**文档流底端**（mt-auto 贴底），
 * 而不是浮在页面右下角去和底部三胶囊抢位置。
 *
 * 为了不破坏已验证的 6 个 stage 内核，这里用 Context 注入：
 * App 提供节点 → 每个 stage 只在自己的 <aside> 末尾加一行 <RailFooter />。
 * stage 的渲染 / 布局 / 事件逻辑一行未改。
 */
const RailSlotContext = React.createContext(null);

export function RailSlotProvider({ value, children }) {
  return <RailSlotContext.Provider value={value || null}>{children}</RailSlotContext.Provider>;
}

export function useRailSlot() {
  return React.useContext(RailSlotContext);
}

/** 放在每个 stage 遥测栏最末尾；无内容时渲染 null，零占位、零重排 */
export function RailFooter() {
  const node = React.useContext(RailSlotContext);
  if (!node) return null;
  return (
    <div className="shrink-0 pt-5" data-rail-footer>
      {node}
    </div>
  );
}
