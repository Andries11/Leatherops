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

/** The database file was saved by a NEWER version of the app than the one running (#29). Nothing is changed in that case. */
export class NewerDatabaseError extends Error {
  constructor(readonly foundVersion: number, readonly supportedVersion: number) {
    super('This data was saved by a newer version of the app. Please install the newer version, or restore an older backup. Your data has not been changed.');
    this.name = 'NewerDatabaseError';
  }
}
