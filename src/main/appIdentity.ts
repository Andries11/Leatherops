import { join } from 'node:path';

/** The name users see: window title, page titles, dialogs, installer, shortcuts (ticket #111, owner: "Quote.ED"). */
export const APP_NAME = 'Quote.ED';

/**
 * The name of the data folder under AppData that EXISTING installs already use. Electron derives the data folder from the product name,
 * so renaming the product would silently move it and make an existing install look empty. It is therefore pinned to this old name (#111).
 * Backups and exports also keep their old folder and file names.
 */
export const LEGACY_DATA_FOLDER = 'Leather Quoting System';

/**
 * Where the app's data folder must be, so a rename of the product never moves existing data.
 * @param appData the user's AppData folder (Electron's `appData` path)
 * @param hasUserDataSwitch true when the app was started with `--user-data-dir` (the tests do this); that choice always wins
 * @returns the folder to use, or null to leave Electron's own choice alone
 */
export function userDataOverride(appData: string, hasUserDataSwitch: boolean): string | null {
  return hasUserDataSwitch ? null : join(appData, LEGACY_DATA_FOLDER);
}
