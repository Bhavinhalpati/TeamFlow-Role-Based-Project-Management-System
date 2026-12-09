/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        ink: 'var(--color-ink)',
        muted: 'var(--color-muted)',
        brand: { DEFAULT: '#285e9b', dark: '#19497e', pale: 'var(--color-brand-pale)' },
        canvas: 'var(--color-canvas)',
        'navy-rail': '#172b43',
      },
      boxShadow: {
        elevated: '0 18px 48px rgba(16, 24, 40, 0.16), 0 3px 10px rgba(16, 24, 40, 0.06)',
      },
      fontFamily: { sans: ["'Segoe UI Variable'", "'Segoe UI'", 'ui-sans-serif', 'system-ui'] },
    },
  },
  plugins: [],
}
