import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['"Space Grotesk"', 'Inter', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      colors: {
        void: '#06070d',
        obsidian: '#0b0e18',
        panel: '#101524',
        solanaPurple: '#9945FF',
        solanaCyan: '#00E5FF',
        solanaGreen: '#14F195',
      },
      boxShadow: {
        glowPurple: '0 0 32px rgba(153, 69, 255, 0.22)',
        glowCyan: '0 0 32px rgba(0, 229, 255, 0.18)',
        glowGreen: '0 0 28px rgba(20, 241, 149, 0.18)',
      },
    },
  },
  plugins: [],
} satisfies Config;
