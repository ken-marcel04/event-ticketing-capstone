// Expected failures for the website. Same shape as src/domain/errors.js.
// The browser cannot import the domain package: that package pulls in node:crypto.

export class AppError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.details = details;
  }
}
