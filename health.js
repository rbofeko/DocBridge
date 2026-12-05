// Vercel adapter: reuses the shared web-standard handler.
import handler from "../netlify/functions/health.js";
export const GET = handler;
export const POST = handler;
