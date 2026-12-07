// tailwind.config.js
/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      screens: {
        // A wide screen with a mouse or trackpad. Touch screens, even wide
        // ones like an unfolded phone, are left out: their browsers float
        // toolbars over the page.
        desk: { raw: "(min-width: 640px) and (pointer: fine)" },
      },
      colors: {
        paper: "var(--color-paper)",
        "paper-muted": "var(--color-paper-muted)",
        ink: "var(--color-ink)",
        "ink-muted": "var(--color-ink-muted)",
        line: "var(--color-line)",
        "line-muted": "var(--color-line-muted)",
        surface: "var(--color-surface)",
        "surface-raised": "var(--color-surface-raised)",
        accent: "var(--color-accent)",
        "accent-soft": "var(--color-accent-soft)",
        "accent-ink": "var(--color-accent-ink)",
      },
    },
    fontFamily: {
      'display': ['"Instrument Serif"', 'serif'],
      'body': ['"Space Grotesk"', 'sans-serif'],
      'mono': ['"IBM Plex Mono"', 'monospace'],
    }
  },
  plugins: [],
  darkMode: 'class',
}
