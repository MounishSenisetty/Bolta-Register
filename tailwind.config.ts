/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Register ink — a deep fountain-pen indigo. The app's structure and every primary action.
        brand: {
          50: '#f1eef9', 100: '#e2dcf3', 200: '#c7bce9', 300: '#a593da', 400: '#7e65c4',
          500: '#5e47a8', 600: '#4a368c', 700: '#3a2a70', 800: '#2e2257', 900: '#241b45',
        },
        // The ASHA's sari — a warm rose-magenta. Used sparingly, for identity and "due today". Never for danger.
        rose: {
          50: '#fdf1f5', 100: '#fadce7', 200: '#f4b6ce', 300: '#ec84ac', 400: '#e05487',
          500: '#ce2f68', 600: '#b01f53', 700: '#8e1844', 800: '#721639', 900: '#5b152f',
        },
        ink: '#211b2e',       // text: an indigo-black, warmer than slate-black
        canvas: '#fbf7f0',    // app background: warm register paper
        // Warm taupe neutrals (override cold slate) so greys sit on the paper, not against it.
        slate: {
          50: '#f7f4ef', 100: '#ede8e0', 200: '#ddd5c9', 300: '#c3b9a9', 400: '#9c9284',
          500: '#6e655a', 600: '#574f45', 700: '#423c34', 800: '#302b25', 900: '#211d19',
        },
      },
      fontFamily: {
        // One family for Devanagari + Latin (Ek Type's Mukta), so every bilingual label reads as one voice.
        sans: ['Mukta', '"Noto Sans Devanagari"', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 1px 2px rgba(33,27,46,0.05), 0 10px 26px -12px rgba(33,27,46,0.16)',
        lift: '0 12px 30px -10px rgba(58,42,112,0.42)',
        rose: '0 12px 30px -10px rgba(176,31,83,0.45)',
      },
      borderRadius: { '4xl': '2rem' },
    },
  },
  plugins: [],
}
