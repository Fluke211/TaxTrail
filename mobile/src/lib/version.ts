// Version stamp, shown in the Summary footer and carried in feedback reports.
//
// APP_VERSION and APP_BUILD name the newest native build this JS was prepared
// for; they change only with a native build. JS_REVISION bumps with every OTA
// (EAS Update) push so Tyler can verify which JS he's running.
//
// The stamp itself names the binary it is RUNNING ON, read from the binary
// (D-129). An over-the-air update reaches every binary on its runtime, and from
// build 9 builds 8 and 9 share one, so a stamp built from these constants alone
// would tell a build 8 phone it was build 9: the misdirection D-070 paid four
// days for. `ExponentConstants` (expo-constants, in every build this app has
// shipped) exposes the binary's own CFBundleVersion as platform.ios.buildNumber.
import { requireOptionalNativeModule } from 'expo';

export const APP_VERSION = '1.0.1';
export const APP_BUILD = 9;
export const JS_REVISION = 63;

/** The marketing version each native build was submitted with. */
const VERSION_OF_BUILD: Record<number, string> = {
  3: '1.0.0', 4: '1.0.0', 5: '1.0.0', 6: '1.0.0', 7: '1.0.0', 8: '1.0.0',
  9: '1.0.1',
};

/** The native build number of the running binary, or null when it cannot be read. */
export function nativeBuild(): number | null {
  try {
    const C = requireOptionalNativeModule<{ platform?: { ios?: { buildNumber?: string | null } } }>(
      'ExponentConstants');
    const n = Number(C?.platform?.ios?.buildNumber);
    return Number.isInteger(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

/** The build this JS is running on: the binary's own number, else the one it was prepared for. */
export function runningBuild(): number {
  return nativeBuild() ?? APP_BUILD;
}

/**
 * The marketing version of the binary this JS is running on. The rating
 * prompt asks at most once per version (D-128), and that has to be the
 * version the App Store sees, not APP_VERSION: an update prepared for 1.0.1
 * also runs on 1.0.0 phones (D-129).
 */
export function runningVersion(): string {
  return VERSION_OF_BUILD[runningBuild()] ?? APP_VERSION;
}

export function versionStamp(): string {
  return `TaxTrail v${runningVersion()} (build ${runningBuild()}) · js r${JS_REVISION}`;
}
