// Vercel serverless function: GET /api/health
import { getHealthPayload } from '../shared/analyze-core.js';

export default async function handler(request) {
  if (request.method !== 'GET') {
    return Response.json({ error: 'Method not allowed' }, { status: 405 });
  }
  return Response.json(
    getHealthPayload({
      hasServerKey: Boolean(process.env.GEMINI_API_KEY),
      model: process.env.GEMINI_MODEL,
    }),
    { status: 200 }
  );
}
