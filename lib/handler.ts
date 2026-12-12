import { ApiError, errorResponse } from './errors';

// Wraps a route handler: rejects browser requests (Origin header) before anything else, and turns
// thrown ApiErrors into the standard envelope.
export function api<C = unknown>(fn: (req: Request, ctx: C) => Promise<Response>) {
  return async (req: Request, ctx: C): Promise<Response> => {
    try {
      if (req.headers.get('origin')) {
        throw new ApiError(
          403,
          'forbidden',
          'Browser requests are not allowed on the API.',
          'Call the API from your server. Never ship bwb_live_ keys to frontend code.',
        );
      }
      return await fn(req, ctx);
    } catch (e) {
      return errorResponse(e);
    }
  };
}
