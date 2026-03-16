/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        void:           '#030508',
        dark:           '#080c12',
        panel:          '#0b1520',
        silver:         '#c0c0c0',
        'silver-bright':'#e8e8e8',
        'silver-dim':   '#7a7a7a',
        'silver-deep':  '#3a3a3a',
        cyan:           '#00e5ff',
        teal:           '#00bfa5',
        warning:        '#ff6f00',
        danger:         '#f44336',
        success:        '#00e676',
        'accent-blue':  '#1565c0',
      },
      fontFamily: {
        mono:    ['"Share Tech Mono"', 'monospace'],
        display: ['Orbitron', 'monospace'],
        body:    ['Rajdhani', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
