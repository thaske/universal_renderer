// Dynamic imports: static ones would load the app before ./globals has run.
import "./globals";

const { default: render } = await import("./render");
const { startServer } = await import("universal-renderer");

await startServer(render);
