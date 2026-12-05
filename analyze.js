// Vercel adapter: reuses the shared web-standard handler.
import handler from "../netlify/functions/analyze.js";
export const GET = handler;
export const POST = handler;
