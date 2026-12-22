// @vitest-environment node
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createRenderServer, type Render } from "./server";

let server: Server;

const serve = async (render: Render) => {
  server = createRenderServer(render);
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
};

const post = (origin: string, body: unknown, init: RequestInit = {}) =>
  fetch(origin, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    ...init,
  });

const page = (path: string) => ({ url: `https://app.test${path}`, props: {} });

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  server.closeAllConnections();
  server.close();
});

describe("createRenderServer", () => {
  it("renders the page Rails posts", async () => {
    const origin = await serve((url, props) => ({
      head: "<style></style>",
      body: `${new URL(url).pathname} ${props.name}`,
    }));

    const response = await post(origin, {
      url: "https://app.test/a",
      props: { name: "Ada" },
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      head: "<style></style>",
      body: "/a Ada",
    });
  });

  it("never interleaves two renders", async () => {
    const events: string[] = [];
    const origin = await serve(async (url) => {
      const { pathname } = new URL(url);
      events.push(`start ${pathname}`);
      await new Promise((done) => setTimeout(done, 10));
      events.push(`end ${pathname}`);
      return { body: "" };
    });

    await Promise.all(
      ["/a", "/b", "/c"].map((path) => post(origin, page(path))),
    );

    for (let i = 0; i < events.length; i += 2) {
      expect(events[i + 1]).toBe(events[i]!.replace("start", "end"));
    }
    expect(events).toHaveLength(6);
  });

  it("reports why a render failed and keeps serving", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const origin = await serve((url) => {
      if (url.endsWith("/bad")) throw new Error("window is not defined");
      return { body: "ok" };
    });

    const failed = await post(origin, page("/bad"));

    expect(failed.status).toBe(500);
    expect(await failed.json()).toEqual({
      error: "Error: window is not defined",
    });
    expect((await post(origin, page("/good"))).status).toBe(200);
  });

  it("skips a queued render that Rails gave up on", async () => {
    const rendered: string[] = [];
    let finishFirst!: () => void;
    const origin = await serve(async (url) => {
      rendered.push(new URL(url).pathname);
      if (url.endsWith("/slow"))
        await new Promise<void>((done) => (finishFirst = done));
      return { body: "" };
    });

    const slow = post(origin, page("/slow"));
    await vi.waitFor(() => expect(rendered).toEqual(["/slow"]));
    const abort = new AbortController();
    const abandoned = post(origin, page("/abandoned"), {
      signal: abort.signal,
    });
    await new Promise((done) => setTimeout(done, 30));
    abort.abort();
    await expect(abandoned).rejects.toThrow();
    await new Promise((done) => setTimeout(done, 30));
    finishFirst();
    await slow;
    await post(origin, page("/next"));

    expect(rendered).toEqual(["/slow", "/next"]);
  });

  it("reports a stuck render through /health and refuses pages at once", async () => {
    let started = false;
    const origin = await serve(() => {
      started = true;
      return new Promise(() => undefined);
    });
    expect((await fetch(`${origin}/health`)).status).toBe(200);

    post(origin, page("/stuck")).catch(() => undefined);
    await vi.waitFor(() => expect(started).toBe(true));
    expect((await fetch(`${origin}/health`)).status).toBe(200);

    const now = Date.now();
    vi.spyOn(Date, "now").mockReturnValue(now + 11_000);
    expect((await fetch(`${origin}/health`)).status).toBe(503);
    expect((await post(origin, page("/next"))).status).toBe(503);
  });

  it("ignores requests a web page could send without a preflight", async () => {
    const render = vi.fn(() => ({ body: "" }));
    const origin = await serve(render);

    const response = await post(origin, page("/a"), {
      headers: { "content-type": "text/plain" },
    });

    expect(response.status).toBe(404);
    expect(render).not.toHaveBeenCalled();
  });
});
