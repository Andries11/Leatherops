/** Raised for any business-rule or input violation. Safe to show in the UI. */
export class ValidationError extends Error {
  constructor(message: string, public readonly field?: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

export class NotFoundError extends Error {
  constructor(entity: string, id: number | string) {
    super(`${entity} ${id} was not found`);
    this.name = 'NotFoundError';
  }
}
