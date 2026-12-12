/*
 * The two receipt modules of our own (D-114), reached the only safe way.
 *
 * Builds 7 and earlier do not contain them, and every OTA update reaches every
 * build of 1.0.0, so a static import would take those builds down at launch
 * (check-ota-safety.js). `requireOptionalNativeModule` returns null instead,
 * and every caller carries on with the path it has always used.
 *
 * They ship switched off in build 8 and are switched on over the air after a
 * test on a phone. After r61 the scan calls receiptOcr() when the developer
 * switch "Read with positions" is on (positions.js, D-124), and only through
 * this loader. Nothing calls the referee yet.
 */
import { requireOptionalNativeModule } from 'expo';

export type Quad = [number, number][];
export interface Fragment { text: string; confidence: number; quad: Quad }
export interface PositionedText { width: number; height: number; fragments: Fragment[] }

interface ReceiptOcrNative {
  version: number;
  recognize(uri: string): Promise<PositionedText>;
}

export type RefereeAvailability =
  | 'available' | 'deviceNotEligible' | 'appleIntelligenceNotEnabled' | 'modelNotReady'
  | 'osTooOld' | 'notInThisBuild' | 'unavailable' | 'noModule';

export interface RefereeMarks { total: number; subtotal: number; tax: number; tip: number; merchantLine: number }

interface ReceiptRefereeNative {
  version: number;
  compiled: boolean;
  availability(): string;
  judge(instructions: string, prompt: string): Promise<RefereeMarks>;
}

let ocr: ReceiptOcrNative | null | undefined;
let referee: ReceiptRefereeNative | null | undefined;

function load<T>(name: string): T | null {
  try {
    return requireOptionalNativeModule<T>(name);
  } catch {
    return null;
  }
}

/** The positions module, or null on a binary that does not have it. */
export function receiptOcr(): ReceiptOcrNative | null {
  if (ocr === undefined) ocr = load<ReceiptOcrNative>('ReceiptOcr');
  return ocr;
}

/** The on-device referee, or null on a binary that does not have it. */
export function receiptReferee(): ReceiptRefereeNative | null {
  if (referee === undefined) referee = load<ReceiptRefereeNative>('ReceiptReferee');
  return referee;
}

/** Whether Apple's on-device model can be asked right now, and if not, why. */
export function refereeAvailability(): RefereeAvailability {
  const r = receiptReferee();
  if (!r) return 'noModule';
  try {
    return r.availability() as RefereeAvailability;
  } catch {
    return 'unavailable';
  }
}

/** One line for the developer screen: what this binary can do. */
export function nativeReceiptSummary(): string {
  const o = receiptOcr();
  const a = refereeAvailability();
  const positions = o ? `positions v${o.version}` : 'positions: not in this build';
  const words: Record<RefereeAvailability, string> = {
    available: 'on-device AI ready',
    deviceNotEligible: 'on-device AI: this device cannot run it',
    appleIntelligenceNotEnabled: 'on-device AI: Apple Intelligence is off',
    modelNotReady: 'on-device AI: still downloading',
    osTooOld: 'on-device AI: needs iOS 26',
    notInThisBuild: 'on-device AI: not compiled into this build',
    unavailable: 'on-device AI: unavailable',
    noModule: 'on-device AI: not in this build',
  };
  return `${positions} · ${words[a]}`;
}
