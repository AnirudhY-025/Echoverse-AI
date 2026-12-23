import type { Config } from 'tailwindcss';

// ── Design tokens ─────────────────────────────────────────────
// Subject: an autonomous entertainment studio. The palette and motifs
// are pulled from a physical production set — screening-room dark,
// klieg-light gold for "greenlit" moments, a cold violet for agents
// mid-thought, a slate-red for critique/rejection — rather than a
// generic dark-mode default.
const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        void: {
          DEFAULT: '#000000',
          soft: '#0A0A0A',
          raised: '#111111',
        },
        gold: {
          DEFAULT: '#FF3333', // Repurposing gold classes to red
          dim: '#8B0000',
        },
        violet: {
          DEFAULT: '#FF6666', // Repurposing violet classes to light red
          dim: '#8B0000',
        },
        crimson: {
          DEFAULT: '#E50000',
          dim: '#660000',
        },
        ink: {
          DEFAULT: '#FFFFFF',
          muted: '#A3A3A3',
          faint: '#525252',
        },
      },
      fontFamily: {
        display: ['var(--font-display)', 'sans-serif'],
        body: ['var(--font-body)', 'sans-serif'],
        mono: ['var(--font-mono)', 'monospace'],
      },
      backgroundImage: {
        'grain': "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.035'/%3E%3C/svg%3E\")",
      },
      boxShadow: {
        glass: '0 8px 32px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.06)',
        glow: '0 0 40px rgba(232,181,79,0.25)',
      },
      keyframes: {
        'pulse-ring': {
          '0%': { boxShadow: '0 0 0 0 rgba(139,124,255,0.5)' },
          '100%': { boxShadow: '0 0 0 14px rgba(139,124,255,0)' },
        },
        'sprocket-scroll': {
          '0%': { backgroundPositionX: '0' },
          '100%': { backgroundPositionX: '160px' },
        },
        rise: {
          '0%': { opacity: '0', transform: 'translateY(12px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        'pulse-ring': 'pulse-ring 1.6s cubic-bezier(0.4,0,0.6,1) infinite',
        'sprocket-scroll': 'sprocket-scroll 6s linear infinite',
        rise: 'rise 0.5s cubic-bezier(0.16,1,0.3,1) both',
      },
    },
  },
  plugins: [],
};

export default config;
