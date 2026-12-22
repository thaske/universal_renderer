import { HelmetProvider, type HelmetServerState } from "@dr.pogodin/react-helmet";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToString } from "react-dom/server";
import { StaticRouter } from "react-router";
import { ServerStyleSheet } from "styled-components";
import type { Render } from "universal-renderer";
import { hydrateReactQuery } from "universal-renderer/react-query";

import App from "@/App";

const render: Render = (url, props) => {
  const { pathname, search } = new URL(url);
  const queryClient = new QueryClient();
  let helmet: HelmetServerState | undefined;
  const sheet = new ServerStyleSheet();

  hydrateReactQuery(props, queryClient);

  try {
    const body = renderToString(
      sheet.collectStyles(
        <HelmetProvider onServerState={(state) => (helmet = state)}>
          <QueryClientProvider client={queryClient}>
            <StaticRouter location={`${pathname}${search}`}>
              <App />
            </StaticRouter>
          </QueryClientProvider>
        </HelmetProvider>,
      ),
    );

    return {
      head: `${helmet?.title}${helmet?.meta}${sheet.getStyleTags()}`,
      body,
    };
  } finally {
    sheet.seal();
    queryClient.clear();
  }
};

export default render;
