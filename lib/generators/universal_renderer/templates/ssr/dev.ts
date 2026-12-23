import "./globals";

const { startDevServer } = await import("universal-renderer/dev");

await startDevServer("<%= frontend_dir %>/ssr/render.tsx");
