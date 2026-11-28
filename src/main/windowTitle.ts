export const APP_NAME = 'Leather Quoting System';

/**
 * The text for the window's title bar: the page's own title (for example "Quotes · Leather Quoting System")
 * with the app version placed right after the app name. Kept free of Electron so it can be tested on its own.
 */
export function windowTitle(version: string, pageTitle: string = APP_NAME): string {
  const v = `v${version.replace(/^v/i, '')}`;
  if (pageTitle.endsWith(` ${v}`)) return pageTitle;
  return pageTitle.endsWith(APP_NAME) ? `${pageTitle} ${v}` : `${pageTitle} · ${APP_NAME} ${v}`;
}
