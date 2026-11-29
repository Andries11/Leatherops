import { ForeignDatabaseError, NewerDatabaseError } from '../domain/errors';

/** What the start-up error dialog says. Only a known, safe-to-show reason is spelled out; anything else stays in the log. */
export function startupFailureMessage(e: unknown): string {
  if (e instanceof NewerDatabaseError || e instanceof ForeignDatabaseError) return e.message;
  return 'The local database could not be opened. Your data has not been changed. See the log file in the application data folder.';
}

/**
 * What the dialog says when the previous run did not close properly (crash, power cut, forced close). Ticket #99.
 * @returns the dialog title and the plain-language message, which points to Settings > Diagnostics
 */
export function previousRunCrashedMessage(): { title: string; message: string; detail: string } {
  return {
    title: 'Leather Quoting System',
    message: 'The app did not close properly last time.',
    detail: 'Your quotes and customers are safe. If something went wrong, open Settings, then Diagnostics, and choose "Save diagnostics file", then send that file to your developer.',
  };
}
