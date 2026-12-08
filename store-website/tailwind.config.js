/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#eff6ff',
          100: '#dbeafe',
          500: '#0d9488',
          600: '#0f766e',
          700: '#115e59'
        }
      }
    }
  },
  plugins: []
};
