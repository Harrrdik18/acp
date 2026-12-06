// Vercel serverless entry: the whole Express app runs as one function.
// Local development still uses src/server.ts (app.listen).
import { createApp } from "../src/app.js";

export default createApp();
