/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: { 50: '#e8f6f6', 100: '#c9ebeb', 500: '#0d8a8a', 600: '#0a7373', 700: '#085d5d', 900: '#06393b' },
        ink: '#12262b',
      },
      fontFamily: { sans: ['"Noto Sans"', '"Noto Sans Devanagari"', 'system-ui', 'sans-serif'] },
    },
  },
  plugins: [],
}
