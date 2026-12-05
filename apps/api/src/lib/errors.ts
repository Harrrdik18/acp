export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** Used for anything the caller may not see — never reveals that it exists. */
export const notFound = (what = "Not found") => new HttpError(404, what);
export const forbidden = (what = "Forbidden") => new HttpError(403, what);
export const badRequest = (what = "Bad request") => new HttpError(400, what);
export const unauthorized = () => new HttpError(401, "Not signed in");
