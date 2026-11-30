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
   * @param prefs where the last seen version is kept
   * @param readChangelog gives the text of CHANGELOG.md, or null
   * @param currentVersion the version that is running
   * @param isExistingInstall true if a database existed before this start
   */
  constructor(
    private readonly prefs: AppPreferences,
    private readonly readChangelog: () => string | null,
    private readonly currentVersion: string,
    private readonly isExistingInstall: boolean,
  ) {}

  /**
   * What to tell the user on this start: every release since the last version they saw, or nothing.
   * @returns the notice (from version, to version, entries newest first), or null when there is nothing to show
   */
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

  /**
   * The change entries between two versions, in the friendly form.
   * @param from the last version seen, or null for "everything up to `to`"
   * @param to the running version
   * @returns the entries, newest first; empty when the changelog is missing
   */
  private entries(from: string | null, to: string): ChangelogEntry[] {
    let text: string | null = null;
    try { text = this.readChangelog(); } catch { text = null; }
    // What the user sees is the friendly text (#33): plain-language notes if the release has them, otherwise cleaned-up lines.
    return text ? entriesBetween(parseChangelog(text), from, to).map(e => ({ version: e.version, date: e.date, changes: friendlyChanges(e) })) : [];
  }
}
