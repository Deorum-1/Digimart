// Compatibility entrypoint for hosts that run the start command from the
// repository root (e.g. Render without a Root Directory set). The real app
// lives in backend/src/server.ts.
import "../backend/src/server.js";
