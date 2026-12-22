import { HelmetProvider } from "@dr.pogodin/react-helmet";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRoot, hydrateRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { hydrateReactQuery } from "universal-renderer/react-query";

import App from "@/App";

const root = document.getElementById("root")!;
const payload = document.getElementById("ssr-payload");
const queryClient = new QueryClient();

const app = (
  <HelmetProvider>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  </HelmetProvider>
);

if (payload) {
  hydrateReactQuery(JSON.parse(payload.textContent!), queryClient);
  hydrateRoot(root, app);
} else {
  createRoot(root).render(app);
}
