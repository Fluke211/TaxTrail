// The rating prompt and "Tell a friend": the side effects only (D-128).
//
// Every decision is in growth.js, where it is unit-tested; this file reads and
// writes AsyncStorage, calls StoreKit through expo-store-review, and opens the
// share sheet through React Native's own Share API. Same split as
// backupMemory.ts and backupState.js. No new native module: expo-store-review
// is in every live binary, and Share and Linking are React Native core.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Linking, Share } from 'react-native';
import * as StoreReview from 'expo-store-review';
import { runningVersion } from './version';
import {
  afterAsk, afterSave, readReviewState, shareMessage, shouldAskForReview,
  WRITE_REVIEW_URL, type ReviewState,
} from './growth';

// Namespaced like the other stored keys (see memory.ts).
const REVIEW_KEY = 'rs.review.v2';
/* 1.0.0's once-ever flag (D-043). Read so a phone already asked is not asked
 * again straight away; never written. */
const LEGACY_REVIEW_KEY = 'rs.reviewAsked.v1';
/* Set once the share has been offered after an export, or used from
 * Settings, so the export nudge appears at most once. */
const SHARE_OFFERED_KEY = 'rs.tellAFriend.v1';

async function readState(now: number): Promise<ReviewState> {
  const [raw, legacy] = await Promise.all([
    AsyncStorage.getItem(REVIEW_KEY),
    AsyncStorage.getItem(LEGACY_REVIEW_KEY),
  ]);
  return readReviewState(raw, legacy === '1', now);
}

async function writeState(state: ReviewState): Promise<void> {
  await AsyncStorage.setItem(REVIEW_KEY, JSON.stringify(state));
}

/** After a save: a clean scan extends the run of clean saves, a misread ends it. */
export async function noteSaveForReview(rough: boolean): Promise<void> {
  try {
    await writeState(afterSave(await readState(Date.now()), { rough }));
  } catch (e) {
    console.warn('review state', e);
  }
}

/**
 * Ask for a rating if growth.js says it is due, and only if the screen is
 * still quiet (`idle`). Records the ask BEFORE requesting it, so a throw or a
 * silent decline by iOS never turns into asking on every later save.
 *
 * Gated on isAvailableAsync, not hasAction: in TestFlight the prompt does
 * nothing, and hasAction would still say yes because app.json may carry a
 * store URL, spending this version's ask on a dialog nobody saw.
 */
export async function askForReviewIfDue(opts: {
  firstUsedAt: string | null;
  idle: () => boolean;
}): Promise<boolean> {
  try {
    const now = Date.now();
    const state = await readState(now);
    if (!shouldAskForReview({ state, now, firstUsedAt: opts.firstUsedAt, version: runningVersion() })) return false;
    if (!(await StoreReview.isAvailableAsync())) return false;
    // Checked last, after the awaits: the user may have started a scan since.
    if (!opts.idle()) return false;
    await writeState(afterAsk(state, { now, version: runningVersion() }));
    await StoreReview.requestReview();
    return true;
  } catch (e) {
    // requestReview throws when there is no foreground scene to present in.
    console.warn('review prompt', e);
    return false;
  }
}

/**
 * Settings' "Rate TaxTrail on the App Store": Apple's documented persistent
 * link to the write-a-review page. Counts as this version's ask, so someone
 * who went to rate on their own is not prompted again on the same version.
 */
export async function openWriteReview(): Promise<void> {
  try {
    const now = Date.now();
    await writeState(afterAsk(await readState(now), { now, version: runningVersion() }));
  } catch (e) {
    console.warn('review state', e);
  }
  await Linking.openURL(WRITE_REVIEW_URL);
}

/** Has the share been offered after an export, or used from Settings? */
export async function shareWasOffered(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(SHARE_OFFERED_KEY)) === '1';
  } catch {
    // Unreadable: say yes, so the nudge stays away rather than repeating.
    return true;
  }
}

export async function markShareOffered(): Promise<void> {
  try {
    await AsyncStorage.setItem(SHARE_OFFERED_KEY, '1');
  } catch (e) {
    console.warn('share state', e);
  }
}

/**
 * The iOS share sheet with one plain line and the App Store link. What the
 * user does in the sheet, and with whom, stays in the sheet: the result is
 * not read or stored.
 */
export async function tellAFriend(): Promise<void> {
  await markShareOffered();
  try {
    await Share.share({ message: shareMessage() }, { subject: 'TaxTrail' });
  } catch (e) {
    console.warn('share', e);
  }
}
