/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        deep: '#000244',
        cyan: '#00C4CF',
        yellow: '#D9CF04',
        purple: '#7700FF',
        pink: '#FF00FF',
        void: '#05010F',
        core: '#FFF4FF',
      },
      fontFamily: {
        marquee: ['Monoton', 'cursive'],
        display: ['Orbitron', 'ui-monospace', 'monospace'],
        label: ['"Barlow Condensed"', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
