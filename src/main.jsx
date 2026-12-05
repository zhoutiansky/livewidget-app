import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { installAndroidScale } from './lib/androidScale.js';
import './index.css';

/* 安卓大屏壳：320DPI 横屏下用 CSS zoom 等比缩放到 1440 设计宽（Chromium 100% 生效） */
installAndroidScale();

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

