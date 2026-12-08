/**
 * Errors the data layer can raise that the API turns into friendly answers.
 * 'taken'     -> nickname already belongs to someone else (409)
 * 'duplicate' -> this run id was already saved (409, protects against double submits)
 */
export class RepoError extends Error {
  constructor(code, message = code) {
    super(message);
    this.code = code;
  }
}
