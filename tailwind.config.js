/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        canvas: 'var(--canvas)',
        surface: 'var(--surface)',
        ink: 'var(--ink)',
        'ink-2': 'var(--ink-2)',
        'ink-3': 'var(--ink-3)',
        accent: 'var(--accent)',
        hairline: 'var(--hairline)',
      },
      fontFamily: {
        ui: 'var(--font-ui)',
        num: 'var(--font-num)',
      },
      borderRadius: { xl2: '20px' },
    },
  },
  plugins: [],
};
