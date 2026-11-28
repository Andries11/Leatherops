import type { Scenario } from '../lib/types.ts';
import type { AppSession } from '../lib/Session.ts';
import { s01, s02, s03, s04 } from './s01-s04.ts';
import { s05, s06, s07, s08 } from './s05-s08.ts';
import { s09, s10, s11 } from './s09-s11.ts';
import { s12, s13, s14 } from './s12-s14.ts';

/** All smoke scenarios, in the order they run. Each is self-contained and starts the app on a fresh, empty data folder. */
export const SCENARIOS: Scenario<AppSession>[] = [s01, s02, s03, s04, s05, s06, s07, s08, s09, s10, s11, s12, s13, s14];
