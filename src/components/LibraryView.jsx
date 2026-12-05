import React from 'react';
import { createPortal } from 'react-dom';
import WidgetCard from './WidgetCard.jsx';
import { timeAgo } from '../lib/storage.js';
import { COVER_KEY_BY_TITLE } from '../lib/plaza.js';

/**
 * 我的教具库：与首页同一套苹果极简卡片网格
 *  - 点击秒开，继续推演；
 *  - 悬停浮出「重命名 / 删除」，删除需二次确认；
 *  - 空状态给克制的引导，不做插画堆砌。
 */

function Icon({ name, size = 20 }) {
  const common = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true };
  if (name === 'rename') {
    return (
      <svg {...common}>
        <path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17v3Z" />
        <path d="M13.5 6.5l3 3" />
      </svg>
    );
  }
  if (name === 'trash') {
    return (
      <svg {...common}>
        <path d="M4 7h16" />
        <path d="M9 7V5h6v2" />
        <path d="M6 7l1 13h10l1-13" />
      </svg>
    );
  }
  if (name === 'library') {
    return (
      <svg {...common}>
        <path d="M21 2.5H3V6.5H21V2.5Z" />
        <path d="M21 10H3V14H21V10Z" />
        <path d="M21 17.5H3V21.5H21V17.5Z" />
      </svg>
    );
  }
  return null;
}

function MiniButton({ label, onClick, children, danger }) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick(e);
      }}
      aria-label={label}
      title={label}
      className="flex items-center justify-center rounded-full transition-colors"
      style={{
        width: 34,
        height: 34,
        background: 'var(--surface)',
        border: '1px solid var(--hairline)',
        color: danger ? 'var(--warn)' : 'var(--ink-2)',
        boxShadow: '0 1px 2px rgba(15,23,42,0.06)',
      }}
    >
      {children}
    </button>
  );
}

function Dialog({ open, title, children, onClose }) {
  if (!open) return null;
  const ui = (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center" style={{ background: 'rgba(15,23,42,0.28)' }} onClick={onClose}>
      <div
        className="rounded-[20px]"
        style={{ width: 460, padding: '26px 28px', background: 'var(--surface)', boxShadow: '0 24px 80px rgba(15,23,42,0.24)' }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        data-library-dialog
      >
        <div style={{ fontSize: 20, fontWeight: 600, color: 'var(--ink)' }}>{title}</div>
        <div style={{ marginTop: 14 }}>{children}</div>
      </div>
    </div>
  );
  return typeof document === 'undefined' ? ui : createPortal(ui, document.body);
}

export default function LibraryView({ items, onOpen, onRename, onDelete, onGoHome, theme = 'paper' }) {
  const [renaming, setRenaming] = React.useState(null);
  const [draft, setDraft] = React.useState('');
  const [deleting, setDeleting] = React.useState(null);

  const list = items || [];
  const loading = items === null;

  return (
    <div className="flex h-full flex-col">
      <div style={{ paddingTop: 'clamp(28px, 6vh, 72px)', paddingInline: 'clamp(32px, 4vw, 64px)' }}>
        <h1 style={{ margin: 0, fontSize: 32, fontWeight: 700, lineHeight: 1.35, color: 'var(--ink)' }}>
          我的教具库
          <span style={{ marginLeft: 12, fontSize: 16, fontWeight: 500, color: 'var(--ink-3)' }} data-library-count>
            {loading ? '读取中…' : `${list.length} 件`}
          </span>
        </h1>
        <p style={{ margin: '10px 0 0', fontSize: 16, lineHeight: 1.6, color: 'var(--ink-2)' }}>每次生成或微调都会自动留档，点开即可接着推演。</p>
      </div>

      {!loading && list.length === 0 && (
        <div className="flex flex-1 flex-col items-center justify-center" style={{ minHeight: 320 }} data-library-empty>
          <span className="flex items-center justify-center" style={{ width: 64, height: 64, borderRadius: 20, background: 'var(--subtle)', color: 'var(--ink-3)' }}>
            <Icon name="library" size={30} />
          </span>
          <p style={{ margin: '20px 0 0', fontSize: 18, fontWeight: 500, color: 'var(--ink)' }}>教具库还是空的</p>
          <p style={{ margin: '8px 0 0', fontSize: 15, lineHeight: 1.7, color: 'var(--ink-2)' }}>回到首页写一句教学灵感，生成后会自动出现在这里。</p>
          <button
            type="button"
            onClick={onGoHome}
            className="transition-transform active:scale-95"
            style={{ marginTop: 22, height: 48, padding: '0 24px', borderRadius: 999, background: 'var(--action-primary)', color: 'var(--action-ink)', fontSize: 16, fontWeight: 500 }}
          >
            去首页生成一个
          </button>
        </div>
      )}

      {/* 滚动区：自适应列数（280px 起），2K/4K 下卡片不被拉扁，1280 下不挤字 */}
      {list.length > 0 && (
        <div
          className="lw-thin overflow-y-auto"
          style={{
            flex: 1,
            minHeight: 0,
            marginTop: 12,
            /* 横向安全边距放在滚动容器本身：卡片阴影（含 hover 抬升）不会被裁切 */
            paddingInline: 'clamp(32px, 4vw, 64px)',
            paddingBlock: '20px 24px',
          }}
          data-library-scroll
        >
          <div className="lw-fluid-grid">
            {list.map((it) => (
              <WidgetCard
                key={it.id}
                testId={`library-${it.id}`}
                dataAttrs={{ 'data-library-item': it.id }}
                title={it.title}
                subject={`${it.subject}${it.grade ? ` · ${it.grade}` : ''}`}
                kind={it.cover?.kind || it.kind}
                accent={it.cover?.accent || 'inkTeal'}
                coverKey={COVER_KEY_BY_TITLE[it.title]}
                thumb={it.thumb || undefined}
                theme={theme}
                footnote={timeAgo(it.updatedAt)}
                onOpen={() => onOpen(it)}
                actions={
                  <>
                    <MiniButton
                      label="重命名"
                      onClick={() => {
                        setRenaming(it);
                        setDraft(it.title);
                      }}
                    >
                      <Icon name="rename" size={17} />
                    </MiniButton>
                    <MiniButton label="删除" danger onClick={() => setDeleting(it)}>
                      <Icon name="trash" size={17} />
                    </MiniButton>
                  </>
                }
              />
            ))}
          </div>
        </div>
      )}

      <Dialog open={!!renaming} title="重命名教具" onClose={() => setRenaming(null)}>
        <input
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && draft.trim()) {
              onRename(renaming, draft.trim());
              setRenaming(null);
            }
            if (e.key === 'Escape') setRenaming(null);
          }}
          data-rename-input
          style={{ width: '100%', height: 52, padding: '0 16px', borderRadius: 14, border: '1px solid var(--hairline)', background: 'var(--surface-2)', color: 'var(--ink)', fontSize: 17, outline: 'none' }}
        />
        <div className="mt-5 flex justify-end gap-3">
          <button type="button" onClick={() => setRenaming(null)} style={{ height: 44, padding: '0 20px', borderRadius: 999, color: 'var(--ink-2)', fontSize: 15 }}>
            取消
          </button>
          <button
            type="button"
            data-confirm-rename
            onClick={() => {
              if (draft.trim()) onRename(renaming, draft.trim());
              setRenaming(null);
            }}
            style={{ height: 44, padding: '0 22px', borderRadius: 999, background: 'var(--action-primary)', color: 'var(--action-ink)', fontSize: 15, fontWeight: 500 }}
          >
            保存
          </button>
        </div>
      </Dialog>

      <Dialog open={!!deleting} title="删除这件教具？" onClose={() => setDeleting(null)}>
        <p style={{ margin: 0, fontSize: 15, lineHeight: 1.7, color: 'var(--ink-2)' }}>
          「{deleting?.title}」会从本机教具库移除，广场里的内置教具不受影响。
        </p>
        <div className="mt-5 flex justify-end gap-3">
          <button type="button" onClick={() => setDeleting(null)} style={{ height: 44, padding: '0 20px', borderRadius: 999, color: 'var(--ink-2)', fontSize: 15 }}>
            取消
          </button>
          <button
            type="button"
            data-confirm-delete
            onClick={() => {
              onDelete(deleting);
              setDeleting(null);
            }}
            style={{ height: 44, padding: '0 22px', borderRadius: 999, background: 'var(--warn-weak)', color: 'var(--warn)', border: '1px solid var(--warn-line)', fontSize: 15, fontWeight: 500 }}
          >
            删除
          </button>
        </div>
      </Dialog>
    </div>
  );
}
