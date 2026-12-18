// Vercel serverless function: POST /api/analyze
import { analyzeDocument, HttpError } from '../shared/analyze-core.js';

export default async function handler(request) {
  if (request.method !== 'POST') {
    return Response.json({ error: 'Method not allowed' }, { status: 405 });
  }
  try {
    const userKey = request.headers.get('x-user-api-key');
    const apiKey = (userKey && userKey.trim()) || process.env.GEMINI_API_KEY || '';
    const body = await request.json();
    const output = await analyzeDocument({
      payload: body,
      apiKey,
      model: process.env.GEMINI_MODEL,
    });
    return Response.json(output, { status: 200 });
  } catch (err) {
    if (err instanceof HttpError) {
      return Response.json({ error: err.message, code: err.code }, { status: err.status });
    }
    return Response.json(
      { error: 'Unexpected server error while analyzing document.' },
      { status: 500 }
    );
  }
}
