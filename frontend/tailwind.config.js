/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#182230',
        muted: '#667085',
        brand: { DEFAULT: '#6258e8', dark: '#5045d2', pale: '#f0efff' },
        canvas: '#f7f8fc',
      },
      boxShadow: { card: '0 4px 20px rgba(27, 38, 68, 0.045)' },
      fontFamily: { sans: ['Inter', 'ui-sans-serif', 'system-ui'] },
    },
  },
  plugins: [],
}
