import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { installViewportAdaptation } from './lib/viewport.js';
import './index.css';

/* 安卓大屏壳：320DPI 横屏下把视口锁定到 1440 设计宽，避免整体放大与元素重叠 */
installViewportAdaptation();

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

