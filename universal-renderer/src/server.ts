import { createServer, type IncomingMessage, type Server } from "node:http";
import { json } from "node:stream/consumers";

export type RenderOutput = {
  /** HTML for `<head>`, such as the styles the render collected. */
  head?: string;
  /** HTML for the mount node. */
  body: string;
};

export type Render = (
  url: string,
  props: Record<string, any>,
) => RenderOutput | Promise<RenderOutput>;

// Rails stops waiting after 3 seconds, so a render this old is stuck. The Puma
// plugin polls /health and restarts the renderer when it answers 503.
const STUCK_AFTER_MS = 10_000;

/**
 * Serves `render` to Rails: `POST /` renders a page, `GET /health` reports
 * whether renders are moving.
 *
 * Renders run one at a time. A client-first app keeps request state in module
 * singletons (stores, query clients, feature flags), so two interleaved renders
 * can put one visitor's data in another visitor's HTML.
 */
export function createRenderServer(render: Render): Server {
  let queue: Promise<unknown> = Promise.resolve();
  let renderStartedAt: number | undefined;

  const enqueue = <T>(task: () => Promise<T>): Promise<T> => {
    const result = queue.then(task);
    queue = result.catch(() => undefined);
    return result;
  };

  const isStuck = () =>
    renderStartedAt !== undefined &&
    Date.now() - renderStartedAt > STUCK_AFTER_MS;

  return createServer(async (req, res) => {
    const reply = (status: number, body: object) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(body));
    };

    if (req.method === "GET" && req.url === "/health") {
      return isStuck()
        ? reply(503, { status: "STUCK" })
        : reply(200, { status: "OK" });
    }

    if (req.method !== "POST" || !isJson(req)) {
      return reply(404, { error: "Not found" });
    }

    // Queued behind it, this page would wait for Rails to time out.
    if (isStuck()) return reply(503, { error: "An earlier render is stuck" });

    let railsGaveUp = false;
    res.once("close", () => (railsGaveUp = true));

    try {
      const { url, props } = (await json(req)) as {
        url: string;
        props: Record<string, any>;
      };

      await enqueue(async () => {
        if (railsGaveUp) return;

        renderStartedAt = Date.now();
        try {
          reply(200, await render(url, props));
        } finally {
          renderStartedAt = undefined;
        }
      });
    } catch (error) {
      console.error("[SSR]", error);
      if (!res.headersSent) reply(500, { error: String(error) });
    }
  });
}

// A web page cannot send this content type cross-origin without a CORS
// preflight, so it cannot drive a renderer running on a developer's machine.
const isJson = (req: IncomingMessage) =>
  req.headers["content-type"]?.startsWith("application/json") ?? false;

/** Listens on loopback only, at `SSR_PORT` or 3001. */
export async function startServer(render: Render): Promise<Server> {
  const port = Number(process.env.SSR_PORT || 3001);
  const server = createRenderServer(render);

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", resolve);
  });
  console.log(`[SSR] listening on http://127.0.0.1:${port}`);

  return server;
}
