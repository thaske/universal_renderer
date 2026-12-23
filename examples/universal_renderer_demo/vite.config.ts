import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import RubyPlugin from "vite-plugin-ruby";

export default defineConfig({
  // The Babel plugin gives styled components the same class names on the server
  // and in the browser, also after an edit reloads one side.
  plugins: [RubyPlugin(), react({ babel: { plugins: ["babel-plugin-styled-components"] } })],
});
