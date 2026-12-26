/** An error whose message is safe to show to the user. */
export class AppError extends Error {
  constructor(message: string, readonly status = 400, readonly field?: string) { super(message); }
}
