// What the hidden Developer section stores (seven taps on the version stamp),
// read from more than one screen. The rules are in devMode.js and positions.js;
// this is the AsyncStorage side.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { receiptOcr } from './nativeReceipt';
import * as P from './positions';

// Namespaced like the other stored keys (see memory.ts).
export const DEV_MODE_KEY = 'rs.devMode.v1';

export async function isDevMode(): Promise<boolean> {
  try { return (await AsyncStorage.getItem(DEV_MODE_KEY)) === '1'; } catch { return false; }
}

/*
 * "Read with positions" (D-124): the switch as set, or the default in
 * positions.js when nobody has set it. Never throws: a scan must not fail
 * because a preference could not be read.
 */
export async function readWithPositions(): Promise<boolean> {
  try { return P.settingFrom(await AsyncStorage.getItem(P.SETTING_KEY)); } catch { return P.settingFrom(null); }
}

export async function setReadWithPositions(on: boolean): Promise<void> {
  await AsyncStorage.setItem(P.SETTING_KEY, on ? '1' : '0');
}

/** Back to the default, for when developer options are turned off. */
export async function resetReadWithPositions(): Promise<void> {
  await AsyncStorage.removeItem(P.SETTING_KEY);
}

/** The default, for a screen showing the switch before storage answers. */
export const READ_WITH_POSITIONS_DEFAULT: boolean = P.READ_WITH_POSITIONS_DEFAULT;

/** Whether this binary carries a positions module this JS can use. */
export function positionsAvailable(): boolean {
  return P.usableModule(receiptOcr()) != null;
}

/** Why it cannot be used, for the line under the switch; null when it can. */
export function positionsUnavailableReason(): string | null {
  const m = receiptOcr();
  if (!m) return 'Unavailable: this build cannot read positions. Build 8 and later can.';
  if (!P.usableModule(m)) return 'Unavailable: this build reads positions in a newer way than this version of the app understands.';
  return null;
}
