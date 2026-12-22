# universal-renderer

The JavaScript half of [UniversalRenderer](https://github.com/thaske/universal_renderer#readme),
server-side rendering for Rails apps with a React front end. Use it with the
`universal_renderer` gem of the same version. Setup, deployment and the upgrade
guide are in the project README.

```ts
import { startServer, type Render } from "universal-renderer";

const render: Render = async (url, props) => ({
  head: "<title>Hello</title>", // optional
  body: "<h1>Hello</h1>",
});

await startServer(render);
```

| Import                           | Exports                                                                                                                                                 |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `universal-renderer`             | `startServer(render)` listens on `127.0.0.1` at `SSR_PORT` or 3001. `createRenderServer(render)` returns the `node:http` server without listening.      |
| `universal-renderer/dev`         | `startDevServer(entry)` loads the module that default-exports `render` through Vite, so edits apply without a rebuild.                                  |
| `universal-renderer/vite`        | `defineSsrConfig(options)` returns the Vite config for the production bundle.                                                                           |
| `universal-renderer/react-query` | `hydrateReactQuery(props, client)` seeds a cache with the data from Rails. `queriesWithoutData(client)` lists the queries a page rendered without data. |

## HTTP

- `POST /` takes `{ url, props }` as JSON. It answers 200 with `{ head, body }`,
  or 500 with `{ error }` when the render throws.
- `GET /health` answers 200.
- Both answer 503 once a render has run for more than 10 seconds.

Renders run one at a time. A queued render is skipped if its caller disconnects.

## License

MIT
