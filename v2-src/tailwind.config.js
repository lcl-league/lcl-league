/** @type {import('tailwindcss').Config} */
const v = n => `rgb(var(--${n}) / <alpha-value>)`;
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: ['class'],
  theme: {
    extend: {
      colors: {
        bg: v('bg'), deep: v('deep'), card: v('card'), card2: v('card2'), line: v('line'),
        ink: v('ink'), sub: v('sub'), mute: v('mute'),
        gold: v('gold'), blue: v('blue'), pitch: v('pitch'), red: v('red')
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        disp: ['"Barlow Condensed"', 'Inter', 'sans-serif'],
        ml: ['"Noto Sans Malayalam"', 'Inter', 'sans-serif'],
        mlh: ['"Baloo Chettan 2"', '"Noto Sans Malayalam"', 'sans-serif'],
      },
      boxShadow: { glass: '0 20px 60px -20px rgba(0,0,0,.55)', card: '0 10px 30px -12px rgba(0,0,0,.45)', glow: '0 0 0 1px rgb(var(--gold) / .35), 0 10px 40px -10px rgb(var(--gold) / .45)' },
      borderRadius: { xl2: '1.25rem' },
      keyframes: {
        fadeUp: { from: { opacity: 0, transform: 'translateY(10px)' }, to: { opacity: 1, transform: 'none' } },
        pulseDot: { '0%,100%': { opacity: 1 }, '50%': { opacity: .35 } },
        shimmer: { from: { backgroundPosition: '-400px 0' }, to: { backgroundPosition: '400px 0' } },
        sweep: { '0%,100%': { transform: 'rotate(-6deg)' }, '50%': { transform: 'rotate(6deg)' } }
      },
      animation: { fadeUp: 'fadeUp .45s cubic-bezier(.2,.7,.2,1) both', pulseDot: 'pulseDot 1.4s ease-in-out infinite', shimmer: 'shimmer 1.4s linear infinite', sweep: 'sweep 9s ease-in-out infinite' }
    }
  },
  plugins: []
};
