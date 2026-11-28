import { NewerDatabaseError } from '../domain/errors';

/** What the start-up error dialog says. Only a known, safe-to-show reason is spelled out; anything else stays in the log. */
export function startupFailureMessage(e: unknown): string {
  if (e instanceof NewerDatabaseError) return e.message;
  return 'The local database could not be opened. Your data has not been changed. See the log file in the application data folder.';
}
