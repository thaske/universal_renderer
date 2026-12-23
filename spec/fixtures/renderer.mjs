import { startServer } from "../../universal-renderer/dist/index.mjs";

await startServer(async (url, props) => {
  const { pathname } = new URL(url);

  if (pathname === "/broken") throw new Error("window is not defined");
  if (pathname === "/slow") await new Promise((done) => setTimeout(done, 500));

  return {
    head: `<style>/* ${props.theme} */</style>`,
    body: `<p>${pathname} ${props.react_query[0].query_key} é</p>`,
  };
});
