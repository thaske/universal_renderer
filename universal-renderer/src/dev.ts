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
    server: { middlewareMode: true },
  });

  return startServer(async (url, props) => {
    try {
      const module = await vite.ssrLoadModule(resolve(entry));
      return await (module.default as Render)(url, props);
    } catch (error) {
      if (error instanceof Error) vite.ssrFixStacktrace(error);
      throw error;
    }
  });
}
