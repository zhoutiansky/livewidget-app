import React from 'react';

/**
 * Figma 图标集（1:1 取自「灵境教具台」设计稿的矢量路径）。
 * 设计稿导出的是固定色 #333 / #111827 / #525B6B；这里统一改成 currentColor，
 * 否则暖黑板主题下图标会「黑底黑线」直接消失。Logo 保留品牌双色，不随主题变化。
 */

function Svg({ size = 24, viewBox = '0 0 24 24', children, className, style, strokeWidth = 1.5, ...rest }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox={viewBox}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={style}
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      {children}
    </svg>
  );
}

export const Logo = ({ size = 32, className, style }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 32 32"
    fill="none"
    className={className}
    style={style}
    aria-label="灵境教具台 Logo"
    role="img"
  >
    <path d="M7.04 4.48V18.56C7.04 23.5085 11.0515 27.52 16 27.52C20.9485 27.52 24.96 23.5085 24.96 18.56V17.92" stroke="#95BAA9" strokeWidth="5.12" strokeLinecap="round" />
    <path d="M7.04 4.48V18.56C7.04 23.5085 11.0515 27.52 16 27.52" stroke="#5F68E1" strokeWidth="5.12" strokeLinecap="round" />
    <circle cx="24.96" cy="9.28" r="2.88" fill="#5F68E1" />
    <circle cx="25.76" cy="8.48" r="0.9" fill="white" fillOpacity="0.35" />
  </svg>
);

export const IconPlus = (p) => (
  <Svg {...p}>
    <path d="M12.0302 5L12.0119 19" />
    <path d="M5 12H19" />
  </Svg>
);

export const IconLibrary = (p) => (
  <Svg {...p}>
    <path d="M21 2.5H3V6.5H21V2.5Z" strokeLinejoin="round" />
    <path d="M21 10H3V14H21V10Z" strokeLinejoin="round" />
    <path d="M21 17.5H3V21.5H21V17.5Z" strokeLinejoin="round" />
  </Svg>
);

export const IconHat = (p) => (
  <Svg {...p}>
    <path d="M1 8.7L11.5111 4.5L22.0222 8.7L11.5111 12.9L1 8.7Z" strokeLinejoin="round" />
    <path d="M22.0222 8.755V13.3666" />
    <path d="M5.77785 10.9126V17.1333C5.77785 17.1333 8.1829 19.5 11.5112 19.5C14.8395 19.5 17.2446 17.1333 17.2446 17.1333V10.9126" />
  </Svg>
);

export const IconSun = (p) => (
  <Svg {...p}>
    <path d="M4.57519 4.57544L5.6889 5.68915" />
    <path d="M1.5 12H3.075" />
    <path d="M4.57519 19.4247L5.6889 18.3111" />
    <path d="M19.4247 19.4247L18.3111 18.3111" />
    <path d="M22.4998 12H20.9248" />
    <path d="M19.4247 4.57544L18.3111 5.68915" />
    <path d="M12 1.5V3.075" />
    <path d="M12 22.5V20.9251" />
    <circle cx="12" cy="12" r="5.4" fill="currentColor" stroke="none" />
  </Svg>
);

export const IconMoon = (p) => (
  <Svg {...p}>
    <path d="M14.0264 2.20543C11.2914 2.91848 9.27275 5.4053 9.27275 8.36365C9.27275 11.8782 12.1218 14.7273 15.6363 14.7273C18.5947 14.7273 21.0815 12.7086 21.7945 9.97365C21.9292 10.628 22 11.3058 22 12C22 17.5229 17.5229 22 12 22C6.47715 22 2 17.5229 2 12C2 6.47715 6.47715 2 12 2C12.6942 2 13.372 2.07075 14.0264 2.20543Z" strokeLinejoin="round" />
  </Svg>
);

export const IconSpark = ({ size = 16, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={className} style={style} aria-hidden="true" focusable="false">
    <path d="M8 1.2 9.4 5.1 13.3 6.5 9.4 7.9 8 11.8 6.6 7.9 2.7 6.5 6.6 5.1 8 1.2Z" fill="currentColor" />
    <path d="M12.6 10.4 13.2 12 14.8 12.6 13.2 13.2 12.6 14.8 12 13.2 10.4 12.6 12 12 12.6 10.4Z" fill="currentColor" opacity="0.75" />
  </svg>
);

export const IconDown = (p) => (
  <Svg {...p}>
    <path d="M18 9L12 15L6 9" />
  </Svg>
);

export const IconUp = (p) => (
  <Svg {...p}>
    <path d="M18 15L12 9L6 15" />
  </Svg>
);

export const IconVoice = ({ size = 32, className, style }) => (
  <Svg size={size} viewBox="0 0 32 32" strokeWidth={2} className={className} style={style}>
    <path d="M16 2.66667C18.5773 2.66667 20.6667 4.756 20.6667 7.33333V16C20.6667 18.5773 18.5773 20.6667 16 20.6667C13.4227 20.6667 11.3333 18.5773 11.3333 16V7.33333C11.3333 4.756 13.4227 2.66667 16 2.66667Z" strokeLinejoin="round" />
    <path d="M6 15.3333C6 20.8562 10.4771 25.3333 16 25.3333C21.5229 25.3333 26 20.8562 26 15.3333" />
    <path d="M16 25.3333V29.3333" />
  </Svg>
);

export const IconArrowUp = ({ size = 32, className, style }) => (
  <Svg size={size} viewBox="0 0 32 32" strokeWidth={2} className={className} style={style}>
    <path d="M16 4V28" />
    <path d="M8 12L16 4L24 12" />
  </Svg>
);

export const IconArrowLeft = (p) => (
  <Svg {...p} strokeWidth={2}>
    <path d="M2.89945 12H20.8995" />
    <path d="M8.8994 18L2.89942 12L8.8994 6" />
  </Svg>
);

export const IconPencil = (p) => (
  <Svg {...p} strokeWidth={2}>
    <path d="M15.4998 4.49951L19.4998 8.4995" />
    <path d="M3.99976 15.9995L17.9997 2L21.9998 5.9995L7.99975 19.9995L2.99975 20.9995L3.99976 15.9995Z" />
    <path d="M4.49975 15.9995L7.99975 19.4995" />
  </Svg>
);

export const IconUndo = (p) => (
  <Svg {...p} strokeWidth={2}>
    <path d="M5.63605 18.364C7.2647 19.9927 9.5147 21 12 21C16.9706 21 21 16.9706 21 12C21 7.02945 16.9706 3 12 3C9.5147 3 7.2647 4.00736 5.63605 5.63605C4.80704 6.46505 3 8.5 3 8.5" />
    <path d="M3 4.5V8.5H7" />
  </Svg>
);

export const IconWindow = (p) => (
  <Svg {...p} strokeWidth={2}>
    <path d="M9.26315 21L4.5 21C3.67155 21 3 20.3284 3 19.5L3 4.5C3 3.67157 3.67155 3 4.5 3L19.5 3C20.3284 3 21 3.67158 21 4.5L21 9" />
    <path d="M13 21h5a3 3 0 0 0 3-3v-5" />
  </Svg>
);

export const IconRight = ({ size = 16, className, style }) => (
  <Svg size={size} viewBox="0 0 16 16" className={className} style={style}>
    <path d="M6.33333 4L10.3333 8L6.33333 12" />
  </Svg>
);

export const IconStop = ({ size = 20, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" className={className} style={style} aria-hidden="true">
    <rect x="5" y="5" width="10" height="10" rx="2.4" fill="currentColor" />
  </svg>
);

/** 上传图片：32 视口相框 + 太阳 + 山峰（与麦克风同规格，走 currentColor） */
export const IconImage = ({ size = 32, ...rest }) => (
  <Svg size={size} viewBox="0 0 32 32" strokeWidth={2} {...rest}>
    <path d="M3.33337 6.66671C3.33337 5.93033 3.93033 5.33337 4.66671 5.33337H27.3334C28.0698 5.33337 28.6667 5.93033 28.6667 6.66671V25.3334C28.6667 26.0698 28.0698 26.6667 27.3334 26.6667H4.66671C3.93033 26.6667 3.33337 26.0698 3.33337 25.3334V6.66671Z" />
    <path d="M9.66663 12C10.2189 12 10.6666 11.5523 10.6666 11C10.6666 10.4477 10.2189 10 9.66663 10C9.11436 10 8.66663 10.4477 8.66663 11C8.66663 11.5523 9.11436 12 9.66663 12Z" />
    <path d="M10 16L13.3334 18.6667L17.3334 14L28.6667 22.6667V25.3333C28.6667 26.0697 28.0698 26.6667 27.3334 26.6667H4.66671C3.93033 26.6667 3.33337 26.0697 3.33337 25.3333V22.6667L10 16Z" />
  </Svg>
);
