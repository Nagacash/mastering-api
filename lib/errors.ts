export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public hint: string,
    public headers: Record<string, string> = {},
  ) {
    super(message);
  }
}

export const docsUrl = (anchor = 'errors') =>
  `${process.env.SITE_URL ?? 'https://mastering-api.netlify.app'}/api#${anchor}`;

export function errorBody(e: ApiError) {
  return { error: { code: e.code, message: e.message, hint: e.hint, docs: docsUrl(e.code) } };
}

export function errorResponse(e: unknown): Response {
  if (e instanceof ApiError) {
    return Response.json(errorBody(e), { status: e.status, headers: e.headers });
  }
  console.error(e);
  const fallback = new ApiError(500, 'internal_error', 'Unexpected server error.', 'Retry. If it persists, contact support.');
  return Response.json(errorBody(fallback), { status: 500 });
}
