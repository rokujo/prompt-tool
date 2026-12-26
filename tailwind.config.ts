import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#1a1a1a",
        "ink-sub": "#4a4a4a",
        "ink-meta": "#595959",
        rule: "#1a1a1a",
        "rule-soft": "#d4d4d4",
        "rule-faint": "#e5e5e5",
        accent: "#1f3a5f",
      },
      fontFamily: {
        serif: ['"Hiragino Mincho ProN"', '"Yu Mincho"', '"Noto Serif JP"', "Georgia", "serif"],
        sans: ['"Hiragino Kaku Gothic ProN"', '"Hiragino Sans"', '"Yu Gothic UI"', '"Yu Gothic"', "Meiryo", '"Noto Sans JP"', "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
