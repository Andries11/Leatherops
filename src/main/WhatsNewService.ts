import { ChangelogEntry, compareVersions, entriesBetween, friendlyChanges, parseChangelog } from '../domain/Changelog';
import type { AppPreferences } from './AppPreferences';

export interface WhatsNew { fromVersion: string | null; toVersion: string; entries: ChangelogEntry[] }

/**
 * "The app was updated" notice (issue #31). On start the UI asks pending(); if the running version is newer than the last one the
 * user saw, it returns the change list from the CHANGELOG that ships inside the app. acknowledge() records the version so it shows once.
 * No network involved, and missing or unreadable notes never break the app.
 */
export class WhatsNewService {
  /**
   * @param readChangelog the text of CHANGELOG.md, or null if unavailable
   * @param isExistingInstall true if a database already existed before this start (so a missing recorded version means "upgraded from a
   *        release that did not record versions", not "brand new install")
   */
  constructor(
    private readonly prefs: AppPreferences,
    private readonly readChangelog: () => string | null,
    private readonly currentVersion: string,
    private readonly isExistingInstall: boolean,
  ) {}

  pending(): WhatsNew | null {
    const last = this.prefs.get().lastSeenVersion;
    const current = this.currentVersion;
    if (last === null) {
      if (!this.isExistingInstall) { this.prefs.update({ lastSeenVersion: current }); return null; }   // fresh install: nothing to announce
      return { fromVersion: null, toVersion: current, entries: this.entries(null, current).filter(e => e.version === current) };
    }
    const order = compareVersions(current, last);
    if (order === 0) return null;
    if (order < 0) { this.prefs.update({ lastSeenVersion: current }); return null; }                // rolled back: say nothing, remember where we are
    return { fromVersion: last, toVersion: current, entries: this.entries(last, current) };
  }

  /** The user has seen the notice (or dismissed it): record this version so it is not shown again. */
  acknowledge(): void { this.prefs.update({ lastSeenVersion: this.currentVersion }); }

  private entries(from: string | null, to: string): ChangelogEntry[] {
    let text: string | null = null;
    try { text = this.readChangelog(); } catch { text = null; }
    // What the user sees is the friendly text (#33): plain-language notes if the release has them, otherwise cleaned-up lines.
    return text ? entriesBetween(parseChangelog(text), from, to).map(e => ({ version: e.version, date: e.date, changes: friendlyChanges(e) })) : [];
  }
}
