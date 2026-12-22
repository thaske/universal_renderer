import react from "@vitejs/plugin-react";
import { resolve } from "node:path";
import { defineSsrConfig } from "universal-renderer/vite";

export default defineSsrConfig({
  entry: "app/frontend/ssr/server.ts",
  plugins: [react({ babel: { plugins: ["babel-plugin-styled-components"] } })],
  resolve: { alias: { "@": resolve("app/frontend") } },
});
