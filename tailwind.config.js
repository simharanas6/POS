/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        cream: {
          DEFAULT: '#FCF0CF',
          dark: '#F5E3B8',
        },
        brand: {
          DEFAULT: '#8C271C',
          dark: '#6E1D14',
          light: '#A94A3F',
          pale: '#F3D9D5',
        },
        gold: {
          DEFAULT: '#F8C54B',
          dark: '#E0A825',
          pale: '#FBE3AC',
        },
        ink: {
          DEFAULT: '#2B2B2A',
          soft: '#55554F',
          faint: '#8B8B82',
        },
      },
      fontFamily: {
        display: ['Fraunces', 'Georgia', 'serif'],
        body: ['Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 3px rgba(43,43,42,0.08), 0 4px 16px rgba(140,39,28,0.06)',
        lift: '0 8px 24px rgba(140,39,28,0.14)',
      },
    },
  },
  plugins: [],
};
