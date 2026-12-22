// Capture flow: hero → camera/library → OCR → review form with the photo pinned
// at the top (scan controls hidden until Save or Discard — same UX as PWA v5.5).
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, AppState, Image, Linking, Platform, Pressable,
  ScrollView, Text, TextInput, View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import DocumentScanner, { ResponseType } from 'react-native-document-scanner-plugin';
import Icon from '../components/Icon';
import * as Clipboard from 'expo-clipboard';
import { styled, useTheme } from '../lib/theme';
import { Footnote, LedgerButton, LedgerField, LedgerRow, LedgerSection, LedgerTitle, LedgerSwitchRow, useLedgerInputStyle } from '../components/Ledger';
import { addReceipt, updateReceipt, countThisMonth, type Allocation, type Receipt } from '../lib/db';
import { processReceiptPages } from '../lib/ocr';
import { isDevMode, readWithPositions } from '../lib/devSettings';
import { withReading } from '../lib/positions';
import { memLookup, memLearn, memForget, taxMemLookup, taxMemLearn, storeMemCues, storeMemLearn } from '../lib/memory';
import TaxRateLine from '../components/TaxRateLine';
import SelfCheckLine from '../components/SelfCheckLine';
import { selfCheck } from '../lib/selfCheck';
import { offerTotal, worthLearning } from '../lib/storeMemory';
const RS = require('../lib/rateSource.js');
import { isPro, presentPaywall } from '../lib/purchases';
import { FREE_SCANS_PER_MONTH } from '../lib/config';
import { REVIEW, firstUsedAt, isRoughScan } from '../lib/growth';
import { askForReviewIfDue, noteSaveForReview } from '../lib/growthActions';
const G = require('../lib/gates.js');
import { SC_BY_NAME, SC_DISPLAY } from '../lib/rows';
import { dayLabel, money, spokenDay } from '../lib/receiptGroups';
import { categoryNote } from '../lib/labels';
import ReceiptLine from '../components/ReceiptLine';
import { resolveImage } from '../lib/images';
import { ZoomableImage } from '../components/ZoomableImage';
import { CategoryPicker } from '../components/CategoryPicker';
import DateInput from '../components/DateInput';
const C = require('../lib/classifier.js');
const E = require('../lib/edited.js');
const DI = require('../lib/dateInput.js');
const RC = require('../lib/recategorize.js');

const CATEGORY_NAMES: string[] = (C.CATEGORIES as { name: string }[]).map((c) => c.name);

/* Rows in the capture screen's Recent list. Short on purpose: this screen is
 * for scanning, and the Receipts tab is where a list belongs. */
const RECENT_ROWS = 3;

/*
 * Ask what a multi-page scan actually is.
 *
 * Apple's document scanner reopens the camera after every page and there is no
 * way to stop it: `maxNumDocuments` is Android only in
 * react-native-document-scanner-plugin@2.0.4 (checked in its own type
 * definitions, not assumed), and the iOS side is VNDocumentCameraViewController,
 * which is multi-page by design. Tyler asked for a one-page default and it
 * cannot be configured.
 *
 * What can be fixed is the damage, which is worse than the annoyance: two
 * different receipts get concatenated into one block of text and parsed as a
 * single purchase, silently. One of the 24 receipts he sent has an entire
 * second receipt inside it and nothing said so. So ask.
 */
/* "-$130.87", never "$-130.87". A minus inside the amount reads as a typo. */

function askPages(n: number): Promise<'all' | 'first' | null> {
  return new Promise((resolve) => {
    Alert.alert(
      `Scanned ${n} pages`,
      'Is this one receipt, or did the camera keep going?',
      [
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(null) },
        { text: 'Keep the first page only', onPress: () => resolve('first') },
        { text: `One receipt, ${n} pages`, onPress: () => resolve('all') },
      ],
      { cancelable: false },
    );
  });
}

interface Pending {
  imagePath: string;
  thumbPath: string;
  ocrText: string;
  merchant: string;
  date: string;
  total: string;
  salesTax: string;
  taxRate: number | null;
  rateSource: string;
  category: string;
  confidence: string;
  merchantRemembered: boolean;
  /*
   * The merchant name as first shown, before the user touched anything.
   *
   * Needed because the app used to learn the name on EVERY save, edited or
   * not, so a parser guess was cached as though it were a correction (D-091).
   * Two consequences Tyler hit: the app claimed "I'll remember this store as
   * ..." when he had not named anything, and once a wrong guess was learned no
   * improvement to the parser could ever reach that store again, because
   * memory wins over the parser by design.
   */
  offeredMerchant: string;
  /* What the parser read, kept even when merchant memory overrode it. It is
   * what "use the scanned name instead" offers, and without it there is no way
   * back from a wrong remembered name. */
  parsedMerchant: string;
  /* `total` and `salesTax` are held as unsigned magnitudes and this carries the
   * sign, rather than a minus living in the text. The field is a decimal-pad,
   * which on iOS has no minus key, so a minus typed into the string could never
   * be put back once edited away. A flag also carries the sales tax back out
   * with the total, which a sign on one field would not. */
  refund: boolean;
  city: string | null;
  /* The parser's subtotal. Not shown or edited; the self-check needs it to
   * test subtotal + tax = total (D-114). */
  subtotal: number | null;
  /* The total as first offered, signed, before the user touched it: what a
   * saved total is compared with to tell a correction from acceptance, for
   * the store memory (D-114, step 4). */
  offeredTotal: number | null;
  /* That offer came from the line this store's total was on last time, not
   * from the parser. Said on screen, so a figure is never unexplained. */
  totalFromStore: boolean;
  // What the classifier said, frozen before the merchant-memory override and
  // before the user touches anything. Saved with the receipt so a correction
  // becomes a labelled fixture rather than just a changed row (edited.js).
  parsedSnapshot: string;
}

/*
 * The five figures edited.js compares, as save() would store them from this
 * form. Taken once when a scan lands, so the save can tell what the user had
 * to correct, which decides whether this was a misread (D-128).
 */
function figuresOf(p: Pending) {
  const sign = p.refund ? -1 : 1;
  const tax = Math.abs(parseFloat(p.salesTax)) * sign;
  return {
    merchant: p.merchant.trim() || 'Unknown merchant',
    date: p.date,
    total: (parseFloat(p.total) || 0) * sign,
    salesTax: Number.isFinite(tax) && tax !== 0 ? Math.round(tax * 100) / 100 : null,
    category: p.category,
  };
}

export default function CaptureScreen({ onSaved, onSeeAll, receipts, pro, onProChanged }: {
  onSaved: () => void;
  /** Opens the Receipts tab. With an id, that receipt's detail opens too. */
  onSeeAll: (highlightId?: number) => void;
  receipts: Receipt[];
  pro: boolean;
  /** Called after a paywall purchase so the meter stops showing the free tier. */
  onProChanged: () => void;
}) {
  const T = useTheme();
  const s = makeStyles(T);
  const ledgerInput = useLedgerInputStyle();
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const [notes, setNotes] = useState('');
  const [showRaw, setShowRaw] = useState(false);
  const [showCats, setShowCats] = useState(false);
  const [allocs, setAllocs] = useState<Allocation[]>([]);
  const [splitCat, setSplitCat] = useState('Personal (non-deductible)');
  const [splitAmt, setSplitAmt] = useState('');
  const [splitTax, setSplitTax] = useState(true);
  const [showSplits, setShowSplits] = useState(false);
  const [showSplitCats, setShowSplitCats] = useState(false);

  /* Notes sits at the bottom of a long form, so the keyboard covers it unless
   * the page is scrolled to it. Both offsets are needed: onLayout reports a
   * position relative to the parent, and the notes field's parent is the review
   * card, which itself sits below the pinned photo. */
  const scrollRef = useRef<ScrollView>(null);
  const reviewY = useRef(0);
  const notesY = useRef(0);
  /*
   * What Save must read that state may not hold yet (D-113, as on a saved
   * receipt): the date as typed, since DateInput reports only on blur and Save
   * can be tapped with the keyboard up, and a tax rate typed but not confirmed
   * with Use. `typedRate` keeps a rate applied by Save itself, so the
   * "Save anyway" re-run after the duplicate question still has it.
   */
  const dateDraft = useRef<string | null>(null);
  const ratePending = useRef<(() => { ok: boolean; rate?: number; error?: string }) | null>(null);
  const typedRate = useRef<number | null>(null);
  /*
   * For the rating prompt (D-128): what the form first showed, and whether the
   * self-check's "Check this" line appeared at any point. Refs, because only
   * save() reads them and nothing renders them.
   */
  const shownAtScan = useRef<ReturnType<typeof figuresOf> | null>(null);
  const sawCheck = useRef(false);
  const reviewTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const revealNotes = useCallback(() => {
    // After the keyboard's own inset animation, or the scroll is computed
    // against the pre-keyboard content size and lands short.
    setTimeout(() => {
      scrollRef.current?.scrollTo({ y: Math.max(0, reviewY.current + notesY.current - 24), animated: true });
    }, 180);
  }, []);

  // Scans used this calendar month, for the free-tier meter. Recomputed
  // whenever the receipt list changes, which is what a save does.
  const [scansThisMonth, setScansThisMonth] = useState<number | null>(null);
  useEffect(() => {
    let alive = true;
    countThisMonth().then((n) => { if (alive) setScansThisMonth(n); }).catch(() => {});
    return () => { alive = false; };
  }, [receipts.length]);

  // null for Pro, and that is deliberate — the meter is a free-tier thing.
  // Held back until the count arrives so the bar cannot flash a wrong width.
  const meter = useMemo(
    () => (scansThisMonth === null
      ? null
      : G.freeScanMeter({ isPro: pro, scansThisMonth, limit: FREE_SCANS_PER_MONTH })),
    [pro, scansThisMonth],
  );

  // For Recent's dates: "Dec 3" this year, "Dec 3, 2025" otherwise.
  const thisYear = new Date().getFullYear();

  // Sorted by createdAt, NOT by the list's own order. allReceipts() orders by
  // `date`, which is a field the user can type into — so a receipt scanned just
  // now but dated last June sorts to the bottom and never shows up here, which
  // reads as a failed save. "Recent" means recently scanned.
  const recents = useMemo(
    () => receipts.slice()
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : (b.id ?? 0) - (a.id ?? 0)))
      .slice(0, RECENT_ROWS),
    [receipts],
  );

  const runScan = useCallback(async (fromLibrary: boolean) => {
    // Free-tier gate before the camera opens. The decision itself lives in
    // gates.js so the boundary is unit-tested rather than only reachable by
    // scanning eleven receipts on a phone.
    // Re-read Pro live rather than trusting the `pro` prop: the prop is for
    // display, this decides whether a paywall appears.
    const proNow = await isPro();
    if (G.isOverFreeLimit({ isPro: proNow, scansThisMonth: await countThisMonth(), limit: FREE_SCANS_PER_MONTH })) {
      const unlocked = await presentPaywall();
      if (!unlocked) return;
      // Tell App.tsx to re-read entitlement. Without this the `pro` prop stays
      // false and a user who just paid keeps looking at a full red meter that
      // says they have no scans left.
      onProChanged();
    }
    const perm = fromLibrary
      ? await ImagePicker.requestMediaLibraryPermissionsAsync()
      : await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      // Once "Don't Allow" is tapped, iOS never asks again, so OK alone was a
      // dead end: offer the way back (pre-launch review).
      if (perm.canAskAgain) {
        Alert.alert('Permission needed', 'TaxTrail needs access to scan receipts. Everything stays on this device.');
      } else {
        Alert.alert(
          'Permission needed',
          'TaxTrail needs access to scan receipts. Turn it on in Settings. Everything stays on this device.',
          [{ text: 'Not now', style: 'cancel' }, { text: 'Open Settings', onPress: () => { void Linking.openSettings(); } }],
        );
      }
      return;
    }
    // Camera path goes through VisionKit's document scanner: it finds the
    // receipt's edges, corrects perspective and boosts contrast before Apple
    // Vision ever sees the image. A flat, deskewed scan is worth far more than
    // any amount of parser tuning on a photo of a curled receipt. It also
    // captures multiple pages, which a single frame cannot do for long receipts.
    // The library path stays on ImagePicker — the scanner is camera-only.
    let uris: string[] = [];
    if (fromLibrary) {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
      if (result.canceled || !result.assets?.length) return;
      uris = [result.assets[0].uri];
    } else {
      try {
        const { scannedImages } = await DocumentScanner.scanDocument({
          croppedImageQuality: 100,
          responseType: ResponseType.ImageFilePath,
        });
        // Empty means the user backed out of the scanner.
        if (!scannedImages?.length) return;
        uris = scannedImages;
        // More than one page is ambiguous, and guessing wrong fuses two
        // receipts into one. See askPages.
        if (uris.length > 1) {
          const choice = await askPages(uris.length);
          if (!choice) return;
          if (choice === 'first') uris = [uris[0]];
        }
      } catch (e) {
        // Never let a scanner problem block capture — fall back to a plain photo.
        console.warn('document scanner unavailable, falling back to camera', e);
        const result = await ImagePicker.launchCameraAsync({ quality: 1 });
        if (result.canceled || !result.assets?.length) return;
        uris = [result.assets[0].uri];
      }
    }

    setBusy(true);
    try {
      /*
       * "Read with positions" (D-124), a developer switch, off by default.
       * Off, this is exactly the scan r61 made. On, each page is read a second
       * way and `text` is whichever reading the receipt allows; `reading`
       * records which, for the diagnostics export, and nothing else uses it.
       */
      const positions = await readWithPositions();
      const { text, imagePath, thumbPath, reading } = await processReceiptPages(uris,
        positions ? { positions, keepPositions: await isDevMode() } : undefined);
      const parsed = C.parseReceipt(text);
      const remembered = await memLookup(text);
      const merchant = remembered || parsed.merchant || '';
      /*
       * Category AND confidence from the same classification. Taking only the
       * category left the confidence behind from the pass that had just
       * returned Uncategorized, so a high-scoring match on a remembered name
       * was reported to the user as "low confidence" (D-102).
       */
      const resolved = RC.resolveCategory(parsed, remembered, (name: string) => C.classify(text, name));
      // Tax-rate priority: printed on receipt > saved city rate > derived > last used.
      // The rule lives in rateSource.js so it can be tested (D-043, D-109).
      const mem = await taxMemLookup(parsed.city);
      const { taxRate, rateSource } = RS.pickRate(parsed, mem);
      /*
       * A store the user has corrected before (D-114, step 4). The line its
       * total was on last time is offered only when this receipt contradicts
       * the parser's total and not that line's figure, so the memory can never
       * replace a total the receipt does not itself dispute.
       */
      let offered: { total: number | null; fromStore: boolean } = { total: parsed.total ?? null, fromStore: false };
      try {
        offered = offerTotal(text, parsed, await storeMemCues(text),
          { rate: rateSource === RS.REMEMBERED ? taxRate : null });
      } catch (e) { console.warn('store memory', e); }

      // A refund parses negative (D-088). The fields hold magnitudes and the
      // flag holds the sign, so the minus survives editing on a keypad that
      // has no minus key.
      const refund = (parsed.total != null && parsed.total < 0)
        || (parsed.taxTotal != null && parsed.taxTotal < 0);
      dateDraft.current = null;
      typedRate.current = null;
      const next: Pending = {
        imagePath, thumbPath, ocrText: text,
        merchant,
        date: parsed.date || new Date().toISOString().slice(0, 10),
        total: offered.total != null ? Math.abs(offered.total).toFixed(2) : '',
        salesTax: parsed.taxTotal ? Math.abs(parsed.taxTotal).toFixed(2) : '',
        taxRate, rateSource,
        category: resolved.category, confidence: resolved.confidence,
        merchantRemembered: !!remembered,
        offeredMerchant: merchant,
        parsedMerchant: parsed.merchant || '',
        refund,
        city: parsed.city,
        subtotal: parsed.subtotal ?? null,
        offeredTotal: offered.total,
        totalFromStore: offered.fromStore,
        // `parsed`, not the values above: the merchant-memory override and the
        // tax-rate fallbacks are the app being helpful, and folding them in
        // would credit the parser with answers it did not produce. With the
        // positions switch on, how the text was read rides along (D-124);
        // edited.js compares named fields only, so it changes nothing there.
        parsedSnapshot: JSON.stringify(withReading(E.snapshotOf(parsed), reading)),
      };
      shownAtScan.current = figuresOf(next);
      sawCheck.current = false;
      setPending(next);
      setNotes(''); setAllocs([]); setShowRaw(false); setShowSplits(false);
    } catch (e) {
      console.warn(e);
      Alert.alert('Scan failed', 'Could not read that photo. Try again with more light and the receipt flat.');
    } finally {
      setBusy(false);
    }
  }, [onProChanged]);

  /*
   * One scan at a time.
   *
   * `busy` is what hides the controls, and it is not set until the paywall and
   * the picker have both resolved — several seconds during which the hero and
   * the library button are still live. Two taps meant two paywalls, or two
   * pickers. It mattered less when the library control was 13pt of muted text;
   * it is a 48pt button now.
   */
  const scanning = useRef(false);
  const startScan = useCallback(async (fromLibrary: boolean) => {
    if (scanning.current) return;
    scanning.current = true;
    try {
      await runScan(fromLibrary);
    } finally {
      scanning.current = false;
    }
  }, [runScan]);

  /* Set when the user answers "Save anyway" to the duplicate question, so the
   * re-entered save does not ask again. A ref rather than state: it is read on
   * the very next call and must not wait for a render. */
  const dupOkRef = useRef(false);

  const discard = useCallback(() => {
    setPending(null); dupOkRef.current = false; dateDraft.current = null; typedRate.current = null;
    shownAtScan.current = null; sawCheck.current = false;
  }, []);

  /*
   * The rating prompt, if it is due, after a save (D-128).
   *
   * Apple's own sample asks only once the person has paused on the completion
   * screen for a couple of seconds, and Apple says never to ask "in response
   * to a button tap". So closing "Saved" asks for nothing: it starts a quiet
   * period, and the prompt is requested at its end only if nothing has started
   * meanwhile (no scan under way, no receipt on the form, the app in front).
   * Leaving the tab unmounts this screen and the timer goes with it, so
   * nothing is asked or recorded. Whether it is due at all is growth.js.
   */
  const pendingNow = useRef<Pending | null>(null);
  useEffect(() => { pendingNow.current = pending; }, [pending]);
  useEffect(() => () => { if (reviewTimer.current) clearTimeout(reviewTimer.current); }, []);
  const reviewAfterPause = useCallback((firstUse: string | null) => {
    if (reviewTimer.current) clearTimeout(reviewTimer.current);
    reviewTimer.current = setTimeout(() => {
      reviewTimer.current = null;
      void askForReviewIfDue({
        firstUsedAt: firstUse,
        idle: () => !scanning.current && pendingNow.current == null && AppState.currentState === 'active',
      });
    }, REVIEW.PAUSE_MS);
  }, []);

  /*
   * Drop a remembered name and fall back to what the receipt actually says.
   *
   * Merchant memory beats the parser by design, so before this there was no way
   * out of a wrong name: the store was wrong on every future scan and no parser
   * improvement could reach it (D-091). Tyler's gas station reads correctly now
   * and was never getting asked.
   */
  const forgetRemembered = useCallback(async () => {
    if (!pending) return;
    const dropped = await memForget(pending.ocrText);
    const next = pending.parsedMerchant;
    /*
     * The CATEGORY goes back too, not just the name.
     *
     * A category reached through a remembered name is only as good as that
     * name. Keeping it after the name is forgotten left the app showing
     * "Auto-categorized as Business Meals (high confidence)" using the very
     * name it had just been told was wrong, with nothing on screen saying
     * where it came from. Restored from the parser's own frozen output, so
     * forgetting a name returns exactly what the receipt alone says, which on
     * a receipt headed "Mobile order" is Uncategorized and a prompt to pick
     * one (D-103).
     */
    let was: { category?: string; confidence?: string } = {};
    try { was = JSON.parse(pending.parsedSnapshot || '{}'); } catch {}
    // offeredMerchant moves with it: accepting the parser's name is still not a
    // correction, so leaving it alone must not re-learn it.
    setPending({
      ...pending,
      merchant: next,
      offeredMerchant: next,
      merchantRemembered: false,
      category: was.category || 'Uncategorized',
      confidence: was.confidence || 'low',
    });
    Alert.alert(
      dropped ? `Forgot “${dropped}”` : 'Nothing was remembered',
      next
        ? `Reading the receipt instead: “${next}”. Change it if that is wrong and the new name is what gets remembered.`
        : 'This receipt does not print a name the app can read. Type the right one and it will be remembered.',
    );
  }, [pending]);

  /*
   * Refunds.
   *
   * The parser reads a credit (D-088) but the total field is a decimal-pad,
   * which on iOS has no minus key, so a refund could never be typed or
   * corrected by hand. Tyler had two AutoZone returns and stored both as zero,
   * dropping $172.75 of returned money out of his books.
   *
   * A named checkbox rather than a bare "±", because the sign is not the point:
   * this is a thing the receipt IS, and saying so also carries the sales tax
   * back out, which a minus on one field would not.
   */
  const toggleRefund = useCallback(() => {
    setPending((p) => (p ? { ...p, refund: !p.refund } : p));
  }, []);

  // A typed tax rate replaces whatever the receipt arrived with (D-112). The
  // editor itself is TaxRateLine, shared with a saved receipt's edit screen.
  const setEnteredRate = useCallback((rate: number) => {
    // A rate confirmed with Use supersedes one Save applied earlier.
    typedRate.current = null;
    setPending((p) => (p ? { ...p, taxRate: rate, rateSource: RS.ENTERED } : p));
  }, []);

  /*
   * Was this receipt already scanned?
   *
   * Tyler asked for this and his own data proves the need: of 24 receipts in
   * one session, two pairs were the same slip scanned twice (D-091). Nothing
   * warned him, and a duplicated expense is a wrong deduction.
   *
   * Merchant, date and total together. Any two of those match by coincidence
   * constantly — two $4.99 coffees on the same day are not a duplicate — but
   * all three agreeing is a re-scan often enough to be worth one question. It
   * asks rather than refuses, because two genuinely identical purchases on one
   * day are possible and the user is the one who knows.
   */
  const duplicateOf = useCallback((merchant: string, date: string, total: number) => {
    const cents = Math.round(total * 100);
    return receipts.find((r) =>
      Math.round((r.total || 0) * 100) === cents
      && r.date === date
      && (r.merchant || '').trim().toLowerCase() === merchant.trim().toLowerCase());
  }, [receipts]);

  /*
   * The purchase a refund most likely cancels: same merchant, on or before the
   * refund's date, big enough to cover it, most recent first. Deliberately
   * loose on amount — a partial return is the common case, and returning one
   * item from a five-item receipt is still that receipt's refund.
   */
  const originalPurchaseFor = useCallback((merchant: string, date: string, total: number) => {
    const owed = Math.abs(total);
    const name = merchant.trim().toLowerCase();
    return receipts
      .filter((r) => (r.merchant || '').trim().toLowerCase() === name
        && r.total > 0
        && Math.round(r.total * 100) >= Math.round(owed * 100) - 1
        && r.date <= date)
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))[0];
  }, [receipts]);

  /* Written into the note on both rows rather than a new column: the link is
   * for the human reading the CPA export, and a schema change would have to
   * migrate every receipt already stored to gain nothing they would see. */
  const linkRefund = useCallback(async (refundRow: Receipt, origin: Receipt) => {
    const join = (existing: string | undefined, add: string) =>
      (existing && existing.trim() ? existing.trim() + ' · ' : '') + add;
    try {
      await updateReceipt({
        ...refundRow,
        notes: join(refundRow.notes, `Refund against ${origin.merchant} ${origin.date} ${money(origin.total)}`),
      });
      await updateReceipt({
        ...origin,
        notes: join(origin.notes, `Refunded ${refundRow.date} ${money(Math.abs(refundRow.total))}`),
      });
      onSaved();
    } catch (e) {
      console.warn('could not link refund', e);
    }
  }, [onSaved]);

  const save = useCallback(async () => {
    if (!pending) return;
    const typed = ratePending.current ? ratePending.current() : { ok: true };
    // The rate box shows why, but it may be off screen behind the keyboard,
    // and a Save that does nothing looks broken (r58 review).
    if (!typed.ok) {
      Alert.alert('Check the tax rate',
        `${typed.error || 'That rate cannot be used.'} Fix it on the Tax rate line, or tap the line to close it.`);
      return;
    }
    if (typed.rate != null) typedRate.current = typed.rate;
    const taxRate = typedRate.current != null ? typedRate.current : pending.taxRate;
    const rateSource = typedRate.current != null ? RS.ENTERED : pending.rateSource;
    const rawDate = dateDraft.current != null ? dateDraft.current : pending.date;
    const sign = pending.refund ? -1 : 1;
    const total = (parseFloat(pending.total) || 0) * sign;
    const salesTax = Math.abs(parseFloat(pending.salesTax)) * sign;
    const merchant = pending.merchant.trim() || 'Unknown merchant';

    /*
     * A date that is not ISO must never be stored. Everything downstream
     * assumes it: a receipt dated "7-25-2026" drops out of every per-year
     * export, matches no year filter, and sorts above everything, with no
     * symptom anywhere (D-100). Checked BEFORE the duplicate test below,
     * which compares dates and would otherwise compare a date to a non-date.
     */
    const isoDate = DI.normalizeDateInput(rawDate);
    if (!isoDate) {
      Alert.alert(
        'That date cannot be read',
        `“${rawDate}” is not a date. Type it as 7/25/2026 or 2026-07-25.`,
      );
      return;
    }

    const dup = duplicateOf(merchant, isoDate, total);
    if (dup && !dupOkRef.current) {
      Alert.alert(
        'Already scanned?',
        `${merchant} on ${isoDate} for ${money(total)} is already saved. Save it again anyway?`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Save anyway',
            onPress: () => { dupOkRef.current = true; void save(); },
          },
        ],
      );
      return;
    }
    dupOkRef.current = false;

    // Splits are capped at the receipt total (D-049), so the leftover cannot be
    // negative. It CAN be exactly zero when the splits account for the whole
    // receipt — and a $0.00 allocation would then become a $0.00 line in the
    // CPA export, which is clutter a human has to read past and decide is
    // nothing. Nothing left over means nothing to file under the base category.
    const remainder = Math.round((total - allocs.reduce((s, a) => s + a.amount, 0)) * 100) / 100;
    const fullAllocs: Allocation[] = allocs.length
      ? (remainder > 0
        ? [{ category: pending.category, scheduleC: SC_BY_NAME[pending.category] || '', amount: remainder }, ...allocs]
        : [...allocs])
      : [];
    const row: Receipt = {
      createdAt: new Date().toISOString(),
      merchant,
      date: isoDate,
      total,
      category: pending.category,
      scheduleC: SC_BY_NAME[pending.category] || '',
      notes: notes.trim(),
      // Not `> 0`: a refund's sales tax comes back out too, and the old test
      // silently dropped it, so a return recorded the money but not the tax.
      salesTax: Number.isFinite(salesTax) && salesTax !== 0 ? Math.round(salesTax * 100) / 100 : null,
      taxRate,
      allocations: fullAllocs,
      confidence: pending.confidence,
      ocrText: pending.ocrText,
      imagePath: pending.imagePath,
      thumbPath: pending.thumbPath,
      parsedSnapshot: pending.parsedSnapshot,
    };
    const id = await addReceipt(row);
    /*
     * Was this a misread? What the form first showed against what was saved,
     * and whether "Check this" ever appeared (D-128). It feeds the rating
     * prompt's run of clean saves and nothing else: asking for a rating right
     * after the app got a receipt wrong is the worst moment there is.
     */
    const rough = isRoughScan({
      checkShown: sawCheck.current,
      changed: E.changedFields(shownAtScan.current, row),
    });
    shownAtScan.current = null;
    sawCheck.current = false;
    await noteSaveForReview(rough);
    /*
     * Learn the name ONLY when the user changed it.
     *
     * Accepting what was offered is not a correction, and storing it as one did
     * real damage. A parser guess became a permanent answer, and since
     * `memLookup` wins over the parser on the next scan, a store scanned once
     * with a bad guess could never be read correctly again however much the
     * parser improved. Tyler hit exactly that: rescanning a gas station after
     * the merchant fix still returned the old wrong name (D-091).
     *
     * It also fixes the thing he reported as a separate annoyance, which turns
     * out to be the same bug seen from the front: the app announced "I'll
     * remember this store as ..." when he had typed nothing.
     */
    const edited = merchant !== pending.offeredMerchant.trim();
    const learned = edited ? await memLearn(pending.ocrText, merchant) : false;
    // Printed rates only. A derived rate is a floor, not a rate, and a stored
    // one outranks every later receipt's own evidence (D-109).
    if (RS.shouldLearn(rateSource, taxRate)) await taxMemLearn(pending.city, taxRate);
    /*
     * Which line held the total, learned ONLY from a correction the receipt
     * vouches for: the new total adds up, or clears a contradiction the old
     * one raised (storeMemory.js). Saving the business share of a bill is a
     * deliberate edit that does not add up, so it is never learned. The
     * receipt is already saved, so a failure here must not stop the screen.
     */
    try {
      const independent = rateSource === RS.REMEMBERED || rateSource === RS.ENTERED;
      if (total > 0 && worthLearning(pending.ocrText, pending.offeredTotal,
        { total, subtotal: pending.subtotal, taxTotal: row.salesTax },
        { rate: independent ? taxRate : null })) {
        await storeMemLearn(pending.ocrText, total);
      }
    } catch (e) { console.warn('store memory', e); }
    dateDraft.current = null;
    typedRate.current = null;
    setPending(null);
    onSaved();
    /*
     * A refund belongs to a purchase, and pairing them is the difference
     * between books that balance and two rows a CPA has to reconcile by hand.
     * Offered rather than automatic, and written into the note rather than a
     * new column: the link is for a human reading the export, and a schema
     * change here would have to migrate every existing receipt.
     */
    const origin = total < 0 ? originalPurchaseFor(merchant, row.date, total) : undefined;
    if (origin) {
      Alert.alert(
        'Refund saved ✓',
        `Is this a return against ${origin.merchant} on ${origin.date} for ${money(origin.total)}?`,
        [
          { text: 'Not related', style: 'cancel' },
          {
            text: 'Yes, link them',
            onPress: () => { void linkRefund({ ...row, id }, origin); },
          },
        ],
      );
    } else {
      /*
       * A purchase is the one save the rating prompt may follow, and only once
       * this confirmation is closed and the screen has then stayed quiet
       * (D-128). Never after a refund, and never on top of a question. The
       * first receipt's date comes from the list as it was before this save,
       * so the very first save has none and is never asked after.
       */
      const firstUse = firstUsedAt(receipts.map((r) => r.createdAt));
      Alert.alert(
        total < 0 ? 'Refund saved ✓' : 'Saved ✓',
        // The app's own voice, not "I", and curly quotes like every other
        // quoted name on screen (pre-launch review).
        learned
          ? `TaxTrail will remember this store as “${merchant}”.`
          : `${merchant} · ${money(total)}`,
        [{ text: 'OK', onPress: total > 0 ? () => reviewAfterPause(firstUse) : undefined }],
      );
    }
  }, [pending, notes, allocs, onSaved, duplicateOf, originalPurchaseFor, linkRefund, receipts, reviewAfterPause]);

  // Declared here rather than just above the render, because addSplit needs the
  // receipt total to cap a split against it.
  const allocated = allocs.reduce((s, a) => s + a.amount, 0);
  // Signed, so the `totalNum <= 0` guard in addSplit keeps refunds unsplittable:
  // prorating a credit across categories is a question nobody has asked for yet.
  const totalNum = pending ? (parseFloat(pending.total) || 0) * (pending.refund ? -1 : 1) : 0;

  /*
   * Does it add up? Recomputed from the figures on screen, so a corrected
   * total re-checks at once (D-114). A rate counts as evidence only when it is
   * independent of this receipt: remembered for the city, or typed by the
   * user. A derived rate is this receipt's tax over its subtotal and would
   * prove itself.
   */
  const verdict = useMemo(() => {
    if (!pending) return null;
    const independent = pending.rateSource === RS.REMEMBERED || pending.rateSource === RS.ENTERED;
    return selfCheck(pending.ocrText, {
      total: pending.total.trim() === '' ? null : totalNum,
      subtotal: pending.subtotal,
      taxTotal: pending.salesTax.trim() === '' ? null : pending.salesTax,
    }, { rate: independent ? pending.taxRate : null });
  }, [pending, totalNum]);

  // Remembered for the rating prompt: a receipt that showed "Check this" at
  // any point is not a moment to ask for a rating (D-128).
  useEffect(() => { if (verdict && verdict.tier === 'check') sawCheck.current = true; }, [verdict]);

  const addSplit = useCallback(() => {
    if (!pending) return;
    const amt = parseFloat(splitAmt);
    if (!amt || amt <= 0) return;
    const rate = pending.taxRate || 0;
    const withTax = splitTax && rate > 0;
    const amount = Math.round(amt * (withTax ? 1 + rate : 1) * 100) / 100;

    // Splits must not exceed the receipt. Nothing used to stop them: save()
    // stores the leftover as total - sum(allocations), so two $30 splits on a
    // $50 receipt saved a -$10 allocation. That negative flowed into every
    // export — the TXF file got a malformed "$--10.00" record — and the
    // remainder hint clamped itself to $0.00, so the screen said the split
    // balanced when it did not.
    // A blank or unparsed total is a different problem from an over-split one,
    // and saying "the whole receipt is already split" when no total was read
    // sends the user looking for splits that are not there.
    if (totalNum <= 0) {
      Alert.alert('Set the receipt total first',
        'Splits are measured against the total, so enter it above before splitting.');
      return;
    }
    const left = Math.round((totalNum - allocated) * 100) / 100;
    if (amount > left) {
      Alert.alert(
        'That is more than the receipt',
        left <= 0
          ? 'The whole receipt is already split. Remove a split first.'
          : `Only $${left.toFixed(2)} of this $${totalNum.toFixed(2)} receipt is left to split.`
      );
      return;
    }

    const alloc: Allocation = {
      category: splitCat,
      scheduleC: SC_BY_NAME[splitCat] || '',
      amount,
      ...(withTax ? { base: amt, tax: Math.round(amt * rate * 100) / 100 } : {}),
    };
    setAllocs((a) => [...a, alloc]);
    setSplitAmt('');
  }, [pending, splitAmt, splitCat, splitTax, allocated, totalNum]);

  // Resolved once. A stored path is not openable and `resolveImage` can return
  // null, so the render branches on the result rather than on the row's field.
  const pinnedUri = pending ? resolveImage(pending.imagePath) : null;

  const splitPreview = useMemo(() => {
    const amt = parseFloat(splitAmt);
    if (!pending || !amt || amt <= 0) return null;
    const rate = pending.taxRate || 0;
    if (!splitTax || rate <= 0) return `$${amt.toFixed(2)}`;
    const tax = amt * rate;
    return `$${amt.toFixed(2)} + $${tax.toFixed(2)} tax = $${(amt + tax).toFixed(2)}`;
  }, [pending, splitAmt, splitTax]);

  // Where the category came from, in words rather than the parser's
  // "high/low confidence" (labels.js; pre-launch review).
  const confidenceLine = pending == null ? '' : categoryNote(pending.category, pending.confidence);

  return (
    <ScrollView
      ref={scrollRef}
      style={s.wrap}
      contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 120 }}
      keyboardShouldPersistTaps="handled"
      /*
       * Replaces a KeyboardAvoidingView with behavior="padding", which does not
       * work around a ScrollView: it pads the scroll container, and the content
       * inside just scrolls under the keyboard anyway. Tyler could not see the
       * notes field at all while typing in it.
       *
       * This is UIScrollView's own keyboard inset, so the content above the
       * keyboard is genuinely reachable. `revealNotes` then scrolls to it,
       * because iOS only auto-scrolls far enough to show the caret and the
       * notes field is the last thing on a long form.
       */
      automaticallyAdjustKeyboardInsets
    >
      {!pending && !busy && (
        <>
          <LedgerTitle>Capture</LedgerTitle>
          {/* The rectangle IS the button; there is no second "Scan" control.
              Ruled in ink rather than dashed in a rounded card (D-113), and it
              carries the one privacy line this screen keeps: the badge says it
              too, and the card that repeated it at the bottom is gone
              (DESIGN_REVIEW_2026-11, item 1). */}
          <Pressable
            style={({ pressed }) => [s.hero, pressed && { opacity: 0.6 }]}
            onPress={() => startScan(false)}
            accessibilityRole="button"
            accessibilityLabel="Scan a receipt with the camera"
          >
            <Icon name="scan-outline" size={48} color={T.accent} />
            <Text style={s.heroTitle}>Tap to scan</Text>
            <Text style={s.heroSub}>Read and categorized entirely on your phone. Nothing is uploaded.</Text>
          </Pressable>

          {/* No accessibilityLabel on the container: the Text below IS the
              label, and a second one there read a different sentence in the
              exhausted state than the screen actually showed. */}
          {meter && (
            <View style={s.meter}>
              <Text style={[s.meterText, meter.exhausted && { color: T.danger, fontWeight: '700' }]}>
                {meter.exhausted ? 'No free scans left this month. Pro is unlimited.' : meter.label}
              </Text>
              <View style={s.meterTrack}>
                <View
                  style={[
                    s.meterFill,
                    { width: `${Math.round(meter.fill * 100)}%` },
                    meter.exhausted && { backgroundColor: T.danger },
                  ]}
                />
              </View>
            </View>
          )}

          {/* Exactly the visible text as the label: Voice Control matches on it,
              so "Tap Choose from photo library" has to hit. */}
          <View style={{ marginTop: 6 }}>
            <LedgerRow label="Choose from photo library" tone="accent" chevron
              onPress={() => startScan(true)} accessibilityLabel="Choose from photo library" />
          </View>

          {/*
            Drawn exactly as on the receipt list, photo and all (pre-launch
            review: the two lists drew a receipt two ways). Compact: one line
            for the date and category and a smaller photo, so the page still
            fits an iPhone 14 without scrolling (D-082, D-084).
          */}
          {recents.length > 0 && (
            <LedgerSection title="Recent">
              {recents.map((r) => (
                <ReceiptLine key={r.id} receipt={r} compact
                  dateText={dayLabel(r.date, thisYear)}
                  spokenDate={spokenDay(r.date)}
                  onPress={() => onSeeAll(r.id)} />
              ))}
              <LedgerRow label="All receipts" chevron onPress={() => onSeeAll()} />
            </LedgerSection>
          )}
        </>
      )}

      {busy && (
        <View style={s.progress}>
          <ActivityIndicator color={T.accent} size="large" />
          <Text style={s.progressLabel}>Reading the receipt…</Text>
        </View>
      )}

      {pending && !busy && (
        <>
          {/* The photo stays at the top until Save or Discard, to check the
              figures against. */}
          {pinnedUri && <ZoomableImage uri={pinnedUri} style={s.pinned} />}
          {/* Laid out like a saved receipt's editor (D-113), so the form you
              fill in on a scan and the one you correct later are the same
              form (DESIGN_REVIEW_2026-11, item 9). */}
          <View onLayout={(e) => { reviewY.current = e.nativeEvent.layout.y; }}>
            <Text style={[s.overline, { marginTop: 18 }]}>MERCHANT</Text>
            <TextInput style={s.merchant} value={pending.merchant}
              onChangeText={(v) => setPending({ ...pending, merchant: v })}
              placeholder="Merchant name" placeholderTextColor={T.muted2}
              accessibilityLabel="Merchant" />
            {pending.merchantRemembered && (
              <Text style={[s.note, { color: T.good }]}>Remembered from a previous visit</Text>
            )}
            {/* The way out of a wrong remembered name. Memory beats the parser
                by design, so without this a store named wrongly once stays
                wrong forever, however much the parser improves (D-091). */}
            {pending.merchantRemembered && (
              <Pressable onPress={forgetRemembered} hitSlop={8} accessibilityRole="button">
                <Text style={s.fixLink} numberOfLines={2}>
                  {pending.parsedMerchant && pending.parsedMerchant !== pending.merchant
                    ? `Not this store? Use the scanned name “${pending.parsedMerchant}”`
                    : 'Not this store? Forget this name'}
                </Text>
              </Pressable>
            )}

            <LedgerSection title="Amounts">
              <LedgerField label="Date">
                <DateInput
                  style={[ledgerInput, !DI.isIsoDay(pending.date) && { color: T.danger }]}
                  placeholderTextColor={T.muted2}
                  value={pending.date}
                  onDraft={(raw) => { dateDraft.current = raw; }}
                  onChangeText={(v) => setPending({ ...pending, date: v })} />
              </LedgerField>
              {!DI.isIsoDay(pending.date) && (
                <Text style={s.badHint}>That date cannot be read. Type it as 7/25/2026 or 2026-07-25.</Text>
              )}
              <LedgerField label={pending.refund ? 'Refund' : 'Total'}>
                <TextInput style={ledgerInput} value={pending.total} keyboardType="decimal-pad"
                  onChangeText={(v) => setPending({ ...pending, total: v })}
                  placeholder="0.00" placeholderTextColor={T.muted2}
                  accessibilityLabel={pending.refund ? 'Refund amount' : 'Total'} />
              </LedgerField>
              <LedgerField label="Sales tax">
                <TextInput style={ledgerInput} value={pending.salesTax} keyboardType="decimal-pad"
                  onChangeText={(v) => setPending({ ...pending, salesTax: v })}
                  placeholder="0.00" placeholderTextColor={T.muted2}
                  accessibilityLabel="Sales tax" />
              </LedgerField>
              <TaxRateLine
                layout="row"
                rate={pending.taxRate}
                source={pending.rateSource}
                city={pending.city}
                onChange={setEnteredRate}
                resetKey={pending.imagePath}
                pendingRef={ratePending}
              />
              {/* The only way to enter a credit: decimal-pad has no minus key.
                  It carries the sales tax back out with the total. */}
              <LedgerSwitchRow
                label="Refund"
                sub="Money back, recorded as a negative amount"
                value={pending.refund}
                onValueChange={toggleRefund}
              />
              <SelfCheckLine result={verdict} />
              {pending.totalFromStore && pending.offeredTotal != null && !pending.refund
                && Math.abs((parseFloat(pending.total) || 0) - Math.abs(pending.offeredTotal)) < 0.005 && (
                <Footnote>Total read from where you corrected it at this store before.</Footnote>
              )}
            </LedgerSection>

            <LedgerSection title="Tax category">
              <LedgerRow label={pending.category} sub={SC_DISPLAY[pending.category] || undefined}
                chevron onPress={() => setShowCats(true)}
                accessibilityLabel={`Tax category, ${pending.category}. Change it`} />
              <Text style={[s.note, pending.category === 'Uncategorized' && { color: T.text, fontWeight: '700' }]}>
                {confidenceLine}
              </Text>
              <CategoryPicker
                visible={showCats}
                categories={CATEGORY_NAMES}
                lineFor={SC_DISPLAY}
                selected={pending.category}
                title="Tax category"
                // The confidence goes with it. Picking a category and leaving
                // `confidence` behind made the banner call the user's own choice
                // "auto-categorized", at the parser's confidence (D-104).
                onSelect={(name) => setPending({ ...pending, category: name, confidence: RC.CHOSEN })}
                onClose={() => setShowCats(false)}
              />

              <LedgerRow
                label={showSplits ? 'Hide splits' : 'Split this receipt'}
                value={allocs.length ? String(allocs.length) : undefined}
                chevron={!showSplits}
                onPress={() => setShowSplits(!showSplits)}
              />
              {showSplits && (
                <View>
                  {allocs.map((a, i) => (
                    <LedgerRow key={i} label={a.category}
                      sub={a.tax ? `${money(a.base ?? 0)} + ${money(a.tax)} tax` : undefined}
                      value={money(a.amount)} valueTone="normal" group={false}
                      right={(
                        <Pressable onPress={() => setAllocs(allocs.filter((_, j) => j !== i))} hitSlop={10}
                          accessibilityRole="button" accessibilityLabel={`Remove the ${a.category} split`}>
                          <Icon name="close-circle-outline" size={20} color={T.danger} />
                        </Pressable>
                      )} />
                  ))}
                  <LedgerRow label={splitCat} sub="Category for the next split" chevron
                    onPress={() => setShowSplitCats(true)}
                    accessibilityLabel={`Split category, ${splitCat}. Change it`} />
                  <CategoryPicker
                    visible={showSplitCats}
                    categories={CATEGORY_NAMES}
                    lineFor={SC_DISPLAY}
                    selected={splitCat}
                    title="Split category"
                    onSelect={setSplitCat}
                    onClose={() => setShowSplitCats(false)}
                  />
                  <LedgerField label="Amount">
                    <TextInput style={ledgerInput} value={splitAmt} keyboardType="decimal-pad"
                      onChangeText={setSplitAmt} placeholder="0.00" placeholderTextColor={T.muted2}
                      accessibilityLabel="Split amount" />
                  </LedgerField>
                  <LedgerSwitchRow label="Add sales tax" sub="At this receipt's tax rate"
                    value={splitTax} onValueChange={setSplitTax} />
                  {splitPreview && <Footnote>{splitPreview}</Footnote>}
                  <LedgerRow label="Add split" tone="accent" onPress={addSplit} />
                  {allocs.length > 0 && (
                    <Footnote>
                      The remaining {money(Math.round((totalNum - allocated) * 100) / 100)} stays under “{pending.category}”.
                    </Footnote>
                  )}
                </View>
              )}
            </LedgerSection>

            <View onLayout={(e) => { notesY.current = e.nativeEvent.layout.y; }}>
              <Text style={[s.overline, { marginTop: 24 }]}>NOTES</Text>
              <TextInput style={s.notes} value={notes} onChangeText={setNotes} multiline
                onFocus={revealNotes}
                placeholder="e.g. Materials for the Nakamura job" placeholderTextColor={T.muted2}
                accessibilityLabel="Notes" />
            </View>

            <View style={{ marginTop: 24, borderTopWidth: 1, borderTopColor: T.text }}>
              <LedgerRow label={showRaw ? 'Hide the scanned text' : 'Show the scanned text'}
                chevron={!showRaw} onPress={() => setShowRaw(!showRaw)} />
              {showRaw && (
                <>
                  <Text style={s.rawText} selectable>{pending.ocrText || '(no text found)'}</Text>
                  <LedgerRow label="Copy the scanned text"
                    onPress={async () => { await Clipboard.setStringAsync(pending.ocrText); Alert.alert('Scanned text copied'); }} />
                </>
              )}
            </View>

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 24 }}>
              <LedgerButton label="Discard" kind="secondary" onPress={discard} style={{ flex: 1 }} />
              <LedgerButton label="Save receipt" onPress={save} style={{ flex: 1 }} />
            </View>
          </View>
        </>
      )}
    </ScrollView>
  );
}

const makeStyles = styled((T) => ({
  wrap: { flex: 1 },
  hero: {
    marginTop: 18, borderWidth: 1, borderColor: T.text, alignItems: 'center',
    // 34 -> 24: the page title (r58) has to come from somewhere, and this
    // page must fit an iPhone 14 without scrolling (D-082, D-084).
    paddingVertical: 24, paddingHorizontal: 24, gap: 10,
  },
  heroTitle: { color: T.text, fontSize: 24, fontWeight: '700' },
  heroSub: { color: T.muted, fontSize: T.fs.md, textAlign: 'center', maxWidth: 260, lineHeight: T.lh.md },

  meter: { marginTop: 14, gap: 6 },
  meterTrack: { height: 2, backgroundColor: T.line, overflow: 'hidden' },
  meterFill: { height: 2, backgroundColor: T.accent },
  meterText: { color: T.muted, fontSize: T.fs.sm },

  progress: { marginTop: 60, alignItems: 'center', gap: 14 },
  progressLabel: { color: T.muted, fontSize: T.fs.md },
  pinned: {
    marginTop: 14, width: '100%', height: 170,
    borderWidth: 1, borderColor: T.line, backgroundColor: T.bg2,
  },
  overline: { color: T.muted2, fontSize: T.fs.xs, letterSpacing: 0.8, fontWeight: '700' },
  merchant: {
    color: T.text, fontSize: 24, fontWeight: '700', letterSpacing: -0.3,
    paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: T.line,
  },
  note: { color: T.muted2, fontSize: T.fs.sm, lineHeight: T.lh.sm, marginTop: 6 },
  fixLink: { color: T.accent, fontSize: T.fs.sm, marginTop: 6, fontWeight: '600' },
  // A date the app cannot read is shown as wrong, in red, as on a saved receipt.
  badHint: { color: T.danger, fontSize: T.fs.sm, marginTop: 6, fontWeight: '600' },
  notes: {
    color: T.text, fontSize: T.fs.body, minHeight: 72, marginTop: 6, padding: 10,
    borderWidth: 1, borderColor: T.line, backgroundColor: T.bg2, textAlignVertical: 'top',
  },
  rawText: {
    color: T.muted, fontSize: T.fs.xs, lineHeight: T.lh.xs, paddingVertical: 10,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
}));
