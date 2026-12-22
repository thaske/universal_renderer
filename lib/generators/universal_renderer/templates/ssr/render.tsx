import { renderToString } from "react-dom/server";
import type { Render } from "universal-renderer";

import { setBrowserLocation } from "./globals";

// Renders run one at a time, so it is safe to set module state here. Restore it
// in `finally`: the next render is another visitor's.
const render: Render = async (url, props) => {
  setBrowserLocation(url);

  try {
    // hydrateReactQuery(props, queryClient);
    return { body: renderToString(null) };
  } finally {
    // queryClient.clear();
  }
};

export default render;
