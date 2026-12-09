export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: { sans: ['Sora', 'system-ui', 'sans-serif'], shop: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'] },
      colors: {
        ink: { 950: '#0a0818', 900: '#100d26', 800: '#17133a', 700: '#1f1a4d' },
        accent: { DEFAULT: '#a78bfa', soft: '#c4b5fd', strong: '#7c3aed', deep: '#6d28d9' },
        neon: { DEFAULT: '#2ee6a6', dim: '#22d3ee' },
        gold: '#fbbf24',
        // customer shop (light theme): brand = violet, sun = mango accent
        brand: { 50: '#f5f3ff', 100: '#ede9fe', 200: '#ddd6fe', 300: '#c4b5fd', 400: '#a78bfa', 500: '#8b5cf6', 600: '#7c3aed', 700: '#6d28d9', 800: '#5b21b6', 900: '#4c1d95' },
        sun: { 300: '#fde68a', 400: '#fcd34d', 500: '#fbbf24' },
        cream: '#f8f6ff',
      },
      boxShadow: { glow: '0 0 24px rgba(139,92,246,.40)', card: '0 1px 2px rgba(40,20,90,.05), 0 8px 22px -10px rgba(76,29,149,.22)', nav: '0 -6px 24px -10px rgba(16,24,40,.25)' },
    },
  },
  plugins: [],
}
