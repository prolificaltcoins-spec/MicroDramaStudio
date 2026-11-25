/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        app: {
          bg: '#050505',
          panel: '#0a0a0a',
          card: '#141414',
          glass: 'rgba(10, 10, 10, 0.8)',
        },
        primary: {
          DEFAULT: '#10b981',
          hover: '#059669',
          foreground: '#051c12',
        },
        accent: {
          DEFAULT: '#34d399',
          hover: '#6ee7b7',
        },
        success: '#10b981',
        warning: '#f59e0b',
        danger: '#ef4444',
        secondary: '#a1a1aa',
        muted: '#52525b',
        border: '#27272a',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
      borderRadius: {
        sm: '6px',
        md: '10px',
        lg: '16px',
        xl: '24px',
        '2xl': '32px',
        '3xl': '40px',
      },
      boxShadow: {
        glow: '0 0 20px rgba(16, 185, 129, 0.35)',
        'glow-sm': '0 0 12px rgba(16, 185, 129, 0.25)',
        'glow-accent': '0 0 20px rgba(52, 211, 153, 0.3)',
        '3xl': '0 25px 50px -12px rgba(0, 0, 0, 0.8)',
        '4xl': '0 35px 60px -15px rgba(0, 0, 0, 0.9)',
      },
      animation: {
        'fade-in-up': 'fade-in-up 0.6s cubic-bezier(0.23, 1, 0.32, 1) forwards',
        'fade-in': 'fade-in 0.4s ease forwards',
        'slide-in-right': 'slide-in-right 0.3s cubic-bezier(0.23, 1, 0.32, 1) forwards',
        'scale-in': 'scale-in 0.3s cubic-bezier(0.23, 1, 0.32, 1) forwards',
        'skeleton-pulse': 'skeleton-pulse 1.5s ease-in-out infinite',
      },
      keyframes: {
        'fade-in-up': {
          from: { opacity: '0', transform: 'translateY(20px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        'fade-in': {
          from: { opacity: '0' },
          to: { opacity: '1' },
        },
        'slide-in-right': {
          from: { opacity: '0', transform: 'translateX(20px)' },
          to: { opacity: '1', transform: 'translateX(0)' },
        },
        'scale-in': {
          from: { opacity: '0', transform: 'scale(0.95)' },
          to: { opacity: '1', transform: 'scale(1)' },
        },
        'skeleton-pulse': {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.4' },
        },
      },
      transitionTimingFunction: {
        smooth: 'cubic-bezier(0.4, 0, 0.2, 1)',
      },
    },
  },
  plugins: [],
};
