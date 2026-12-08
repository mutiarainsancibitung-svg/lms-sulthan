/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,jsx}"
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
      },
      colors: {
        mint: {
          50: '#ecfdf5',
          100: '#d1fae5',
          200: '#a7f3d0',
          400: '#3fcf8e',
          500: '#2ec985',
          600: '#10b981',
          700: '#059669',
        },
        canvas: '#f6faf8',
      },
      boxShadow: {
        soft: '0 6px 26px rgba(15, 23, 42, 0.04)',
        card: '0 10px 32px rgba(46, 201, 133, 0.10)',
      },
    },
  },
  plugins: [],
};
