/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#eef8f7', 100: '#d3eeeb', 200: '#a7ddd7', 300: '#6fc4bb', 400: '#3aa79c',
          500: '#178b81', 600: '#0d756d', 700: '#0b5f59', 800: '#0a4b47', 900: '#083a37',
        },
        ink: '#10231f',
        canvas: '#f3f6f5',
      },
      fontFamily: { sans: ['"Noto Sans"', '"Noto Sans Devanagari"', 'system-ui', 'sans-serif'] },
      boxShadow: {
        soft: '0 1px 2px rgba(16,35,31,0.06), 0 6px 20px -6px rgba(16,35,31,0.12)',
        lift: '0 8px 24px -6px rgba(11,95,89,0.45)',
      },
    },
  },
  plugins: [],
}
