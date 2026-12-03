const P = 'D:/agent工作区/livewidget-sandbox/src/components/PromptBar.jsx';

export default [
  /* 导入工具与图标 */
  {
    file: P,
    old: `import { IconVoice, IconArrowUp, IconStop } from '../lib/icons.jsx';`,
    new: `import { IconVoice, IconArrowUp, IconStop, IconImage } from '../lib/icons.jsx';
import { compressImage, pickImageFile, isImageFile } from '../utils/imageCompress.js';`,
  },
  /* props：受控图片 */
  {
    file: P,
    old: `  onToast,
  autoFocus = false,
}) {`,
    new: `  onToast,
  autoFocus = false,
  image = null,
  onImageChange,
}) {`,
  },
  /* 状态与交互 */
  {
    file: P,
    old: `  const inputRef = React.useRef(null);
  const baseRef = React.useRef('');
  const home = variant === 'home';`,
    new: `  const inputRef = React.useRef(null);
  const baseRef = React.useRef('');
  const fileRef = React.useRef(null);
  const home = variant === 'home';
  const [dragOver, setDragOver] = React.useState(false);
  const [imageBusy, setImageBusy] = React.useState(false);

  /** 收图 → 压缩 → 回传；任何失败都给居中 Toast，绝不静默 */
  const attachImage = React.useCallback(
    async (file) => {
      if (!file) return;
      if (!isImageFile(file)) {
        onToast?.({ kind: 'error', text: '只支持图片文件（PNG / JPG / WebP）' });
        return;
      }
      setImageBusy(true);
      try {
        const shot = await compressImage(file);
        onImageChange?.(shot);
        onToast?.({ kind: 'ok', text: \`已添加图片 \${shot.width}×\${shot.height}\` });
      } catch (e) {
        onToast?.({ kind: 'error', text: e.message || '图片处理失败' });
      } finally {
        setImageBusy(false);
      }
    },
    [onImageChange, onToast],
  );

  /* 主区域粘贴：剪贴板里有图片就直接挂载（不影响文本粘贴） */
  React.useEffect(() => {
    const onPaste = (e) => {
      const file = pickImageFile(e.clipboardData);
      if (!file) return;
      e.preventDefault();
      attachImage(file);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [attachImage]);`,
  },
  /* 根容器：相对定位（预览浮层）+ 拖拽投放 */
  {
    file: P,
    old: `      className="lw-dock-input flex items-center"
      data-prompt-bar={variant}`,
    new: `      className="lw-dock-input flex items-center"
      data-prompt-bar={variant}
      onDragOver={(e) => {
        if (![...(e.dataTransfer?.types || [])].includes('Files')) return;
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        const file = pickImageFile(e.dataTransfer);
        setDragOver(false);
        if (!file) return;
        e.preventDefault();
        attachImage(file);
      }}`,
  },
  {
    file: P,
    old: `        flexShrink: home ? 0 : 0,
        height: home ? 72 : 74,`,
    new: `        flexShrink: home ? 0 : 0,
        position: 'relative',
        outline: dragOver ? '2px dashed var(--accent)' : 'none',
        outlineOffset: dragOver ? -4 : 0,
        height: home ? 72 : 74,`,
  },
];
