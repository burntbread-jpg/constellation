// Vercel's generic API fallback does not reach this nested path on production.
// Keep request handling in the shared Worker; this adapter only exposes the route.
import worker from '../../dist/server/index.js';
import {waitUntil} from '@vercel/functions';

const handle = request => worker.fetch(request, process.env, {waitUntil});

export {
  handle as GET,
  handle as POST,
  handle as PATCH,
  handle as DELETE
};
