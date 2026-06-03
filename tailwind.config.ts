import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        surface: "#0f1220",
        panel: "#161a2e",
        muted: "#8d95b8"
      },
      boxShadow: {
        glow: "0 0 40px rgba(124, 58, 237, 0.18)"
      }
    }
  },
  plugins: []
};

export default config;
