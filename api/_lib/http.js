/**
 * Small HTTP helpers shared by every API function.
 *
 * Why not use Vercel's res.status().json() helpers? These helpers only use
 * plain Node APIs, so the exact same function files run on Vercel AND in our
 * local dev server (scripts/dev-server.js) without any changes.
 *
 * Files inside api/_lib start with "_" so Vercel does not turn them into routes.
 */

const MAX_BODY_BYTES = 32 * 1024; // a full Level 3 run is well under 8 KB

export class HttpError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function sendJson(res, status, body, headers = {}) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  // Default to no caching; read-only endpoints override this.
  res.setHeader('Cache-Control', headers['Cache-Control'] || 'no-store');
  for (const [name, value] of Object.entries(headers)) {
    if (name !== 'Cache-Control') res.setHeader(name, value);
  }
  res.end(JSON.stringify(body));
}

export function sendError(res, status, code, message) {
  sendJson(res, status, { error: { code, message } });
}

/** Returns false (and answers 405) when the method is not allowed. */
export function allowMethods(req, res, methods) {
  if (methods.includes(req.method)) return true;
  res.setHeader('Allow', methods.join(', '));
  sendError(res, 405, 'method_not_allowed', `Use ${methods.join(' or ')}.`);
  return false;
}

export function getQuery(req) {
  return new URL(req.url, 'http://localhost').searchParams;
}

/**
 * Read a JSON body. On Vercel, req.body is already parsed; in the local dev
 * server it is not, so we read the stream ourselves (with a size limit).
 */
export async function readJson(req) {
  let raw;
  try {
    if (req.body !== undefined) {
      if (Buffer.isBuffer(req.body)) raw = req.body.toString('utf8');
      else if (typeof req.body === 'string') raw = req.body;
      else return req.body; // already an object
    } else {
      raw = await readStream(req);
    }
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw new HttpError(400, 'bad_json', 'The request body is not valid JSON.');
  }
  if (raw.length > MAX_BODY_BYTES) throw new HttpError(413, 'too_large', 'The request is too large.');
  try {
    return raw ? JSON.parse(raw) : {};
  } catch {
    throw new HttpError(400, 'bad_json', 'The request body is not valid JSON.');
  }
}

function readStream(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new HttpError(413, 'too_large', 'The request is too large.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

/**
 * Wrap a handler so unexpected errors become a clean JSON 500 instead of a
 * crash page. Expected errors (HttpError) keep their status and message.
 */
export function withErrors(handler) {
  return async function wrapped(req, res) {
    try {
      await handler(req, res);
    } catch (err) {
      if (err instanceof HttpError) {
        sendError(res, err.status, err.code, err.message);
        return;
      }
      // Log the details for the developer; never leak them to players.
      console.error('[api] Unexpected error:', err);
      sendError(res, 500, 'server_error', 'Something went wrong on the server.');
    }
  };
}
