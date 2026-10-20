import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "var(--background)",
        foreground: "var(--foreground)",
        livia: {
          50: "#fbf8f5",
          100: "#f4ebe2",
          200: "#ead5c4",
          300: "#deb99f",
          400: "#ce9674",
          500: "#c27d53",
          600: "#b56947",
          700: "#97533c",
          800: "#7a4435",
          900: "#643a2f",
          950: "#361c16",
        },
      },
    },
  },
  plugins: [],
};
export default config;
