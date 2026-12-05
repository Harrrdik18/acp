import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // Same-origin in dev too: the browser only talks to Vite, which forwards /api.
    proxy: { "/api": "http://localhost:4000" },
  },
});
