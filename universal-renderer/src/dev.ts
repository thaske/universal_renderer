import type { Server } from "node:http";
import { resolve } from "node:path";
import { createServer } from "vite";

import { startServer, type Render } from "./server";

/**
 * Development renderer. Loads `entry` through your client Vite config on every
 * render, so an edit applies without a rebuild. `entry` default-exports the
 * render function.
 */
export async function startDevServer(entry: string): Promise<Server> {
  process.env.VITE_RUBY_ROOT ||= process.cwd();
  const vite = await createServer({
    appType: "custom",
    // No browser connects to this Vite. Its websocket would take the port that
    // the client dev server needs.
    server: { middlewareMode: true, ws: false },
  });

  const loadEntry = () => vite.ssrLoadModule(resolve(entry));

  // The first load compiles the whole app, which takes longer than a render may.
  // If it fails, the first render loads the entry again and reports the error.
  await loadEntry().catch(() => {});

  return startServer(async (url, props) => {
    try {
      const module = await loadEntry();
      return await (module.default as Render)(url, props);
    } catch (error) {
      if (error instanceof Error) vite.ssrFixStacktrace(error);
      throw error;
    }
  });
}
