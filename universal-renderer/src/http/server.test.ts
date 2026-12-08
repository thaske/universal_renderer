import type { Server } from "node:http";
import { afterEach, describe, expect, it, vi } from "vitest";

import { startServer, warnIfDevelopmentBuild } from "./server";

const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);

afterEach(() => warn.mockClear());

describe("warnIfDevelopmentBuild", () => {
  it("stays quiet for a production build", () => {
    warnIfDevelopmentBuild("production");

    expect(warn).not.toHaveBeenCalled();
  });

  it.each([
    [undefined, "unset"],
    ["development", '"development"'],
  ])(
    "warns that the logs will fill up when NODE_ENV is %s",
    (nodeEnv, shown) => {
      warnIfDevelopmentBuild(nodeEnv);

      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining(`process.env.NODE_ENV is ${shown}`),
      );
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining("fills production logs"),
      );
    },
  );
});

describe("startServer", () => {
  let server: Server | undefined;

  afterEach(async () => {
    if (server) await new Promise((resolve) => server!.close(resolve));
    server = undefined;
  });

  const start = async (options: { warnDevelopmentBuild?: boolean }) => {
    // Vitest runs with NODE_ENV=test, which is a development build.
    ({ server } = await startServer({
      setup: () => ({}),
      render: () => ({ body: "" }),
      port: 32000 + Math.floor(Math.random() * 2000),
      log: false,
      ...options,
    }));
  };

  it("warns at startup when it runs a development build", async () => {
    await start({});

    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('NODE_ENV is "test"'),
    );
  });

  it("stays quiet when the development renderer turns the warning off", async () => {
    await start({ warnDevelopmentBuild: false });

    expect(warn).not.toHaveBeenCalled();
  });

  it("refuses a form-encoded render, which a browser can send cross-origin without a preflight", async () => {
    await start({ warnDevelopmentBuild: false });
    const { port } = server!.address() as { port: number };

    const response = await fetch(`http://127.0.0.1:${port}/`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: "url=http%3A%2F%2Fexample.test%2F",
    });

    expect(response.status).toBe(400);
  });
});
