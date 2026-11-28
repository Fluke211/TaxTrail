// Capture flow: hero → camera/library → OCR → review form with the photo pinned
// at the top (scan controls hidden until Save or Discard — same UX as PWA v5.5).
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, Image, Platform, Pressable,
  ScrollView, Text, TextInput, View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import DocumentScanner, { ResponseType } from 'react-native-document-scanner-plugin';
import Icon from '../components/Icon';
import * as Clipboard from 'expo-clipboard';
import * as StoreReview from 'expo-store-review';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { styled, useTheme } from '../lib/theme';
import { addReceipt, updateReceipt, countAll, countThisMonth, type Allocation, type Receipt } from '../lib/db';
import { processReceiptPages } from '../lib/ocr';
import { memLookup, memLearn, memForget, taxMemLookup, taxMemLearn, MAX_LEARNABLE_RATE } from '../lib/memory';
const RS = require('../lib/rateSource.js');
import { isPro, presentPaywall } from '../lib/purchases';
import { FREE_SCANS_PER_MONTH, ASK_REVIEW_AFTER_SCANS } from '../lib/config';
const G = require('../lib/gates.js');

// Namespaced like the other stored keys (see memory.ts).
const REVIEW_ASKED_KEY = 'rs.reviewAsked.v1';
import { SC_BY_NAME } from '../lib/rows';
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
function money(v: number): string {
  return `${v < 0 ? '-' : ''}$${Math.abs(v).toFixed(2)}`;
}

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
  // What the classifier said, frozen before the merchant-memory override and
  // before the user touches anything. Saved with the receipt so a correction
  // becomes a labelled fixture rather than just a changed row (edited.js).
  parsedSnapshot: string;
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
      Alert.alert('Permission needed', 'TaxTrail needs access to scan receipts. Everything stays on this device.');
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
      const { text, imagePath, thumbPath } = await processReceiptPages(uris);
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

      // A refund parses negative (D-088). The fields hold magnitudes and the
      // flag holds the sign, so the minus survives editing on a keypad that
      // has no minus key.
      const refund = (parsed.total != null && parsed.total < 0)
        || (parsed.taxTotal != null && parsed.taxTotal < 0);
      setPending({
        imagePath, thumbPath, ocrText: text,
        merchant,
        date: parsed.date || new Date().toISOString().slice(0, 10),
        total: parsed.total != null ? Math.abs(parsed.total).toFixed(2) : '',
        salesTax: parsed.taxTotal ? Math.abs(parsed.taxTotal).toFixed(2) : '',
        taxRate, rateSource,
        category: resolved.category, confidence: resolved.confidence,
        merchantRemembered: !!remembered,
        offeredMerchant: merchant,
        parsedMerchant: parsed.merchant || '',
        refund,
        city: parsed.city,
        // `parsed`, not the values above: the merchant-memory override and the
        // tax-rate fallbacks are the app being helpful, and folding them in
        // would credit the parser with answers it did not produce.
        parsedSnapshot: JSON.stringify(E.snapshotOf(parsed)),
      });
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

  const discard = useCallback(() => { setPending(null); dupOkRef.current = false; }, []);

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

  /*
   * Correct this receipt's tax rate (D-112).
   *
   * The rate came from the paper, the city's memory, the receipt's own
   * arithmetic or the last receipt, and any of those can be wrong: a misread
   * 12% on a Costco slip that prints 4.712%, or a city that learned a bad rate
   * before r49 closed the gate. Until now the only remedy was Settings'
   * "Forget learned sales-tax rates", which clears every city to fix one.
   *
   * `null` means the editor is closed. The text is a percent, as the receipt
   * prints it; rateSource.js turns it into a fraction or a reason it cannot.
   */
  const [rateText, setRateText] = useState<string | null>(null);
  const [rateErr, setRateErr] = useState<string | null>(null);
  // A new scan, a save or a discard closes the editor. Otherwise it would open
  // on the next receipt, prefilled with nothing that receipt said.
  const pendingKey = pending ? pending.imagePath : null;
  useEffect(() => { setRateText(null); setRateErr(null); }, [pendingKey]);

  const openRateEditor = useCallback(() => {
    setRateErr(null);
    setRateText(pending && pending.taxRate != null
      ? RS.formatRate(pending.taxRate).replace(/%$/, '') : '');
  }, [pending]);

  const closeRateEditor = useCallback(() => {
    setRateText(null);
    setRateErr(null);
  }, []);

  const applyRate = useCallback(() => {
    const r = RS.parseRateInput(rateText);
    if (r.error) { setRateErr(r.error); return; }
    if (r.rate === null) { closeRateEditor(); return; }
    setPending((p) => (p ? { ...p, taxRate: r.rate, rateSource: RS.ENTERED } : p));
    closeRateEditor();
  }, [rateText, closeRateEditor]);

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
    const isoDate = DI.normalizeDateInput(pending.date);
    if (!isoDate) {
      Alert.alert(
        'That date cannot be read',
        `"${pending.date}" is not a date. Type it as 7/25/2026 or 2026-07-25.`,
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
      taxRate: pending.taxRate,
      allocations: fullAllocs,
      confidence: pending.confidence,
      ocrText: pending.ocrText,
      imagePath: pending.imagePath,
      thumbPath: pending.thumbPath,
      parsedSnapshot: pending.parsedSnapshot,
    };
    const id = await addReceipt(row);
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
    if (RS.shouldLearn(pending.rateSource, pending.taxRate)) await taxMemLearn(pending.city, pending.taxRate);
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
      Alert.alert(
        total < 0 ? 'Refund saved ✓' : 'Saved ✓',
        learned
          ? `I'll remember this store as "${merchant}"`
          : `${merchant} · ${money(total)}`,
      );
    }
    // Ratings flywheel: ask once, ever, after the Nth successful scan. Keyed on
    // the LIFETIME count with a persisted flag — the old `countThisMonth() === 3`
    // re-fired every month and could be skipped entirely (see gates.js).
    try {
      const asked = await AsyncStorage.getItem(REVIEW_ASKED_KEY);
      if (G.shouldAskForReview({
        lifetimeScans: await countAll(),
        alreadyAsked: asked === '1',
        askAfter: ASK_REVIEW_AFTER_SCANS,
      }) && (await StoreReview.hasAction())) {
        // Record BEFORE asking: if the dialog throws or iOS silently declines
        // to show it, we still do not pester on every subsequent save.
        await AsyncStorage.setItem(REVIEW_ASKED_KEY, '1');
        StoreReview.requestReview();
      }
    } catch {}
  }, [pending, notes, allocs, onSaved, duplicateOf, originalPurchaseFor, linkRefund]);

  // Declared here rather than just above the render, because addSplit needs the
  // receipt total to cap a split against it.
  const allocated = allocs.reduce((s, a) => s + a.amount, 0);
  // Signed, so the `totalNum <= 0` guard in addSplit keeps refunds unsplittable:
  // prorating a credit across categories is a question nobody has asked for yet.
  const totalNum = pending ? (parseFloat(pending.total) || 0) * (pending.refund ? -1 : 1) : 0;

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

  return (
    <ScrollView
      ref={scrollRef}
      style={s.wrap}
      contentContainerStyle={{ paddingBottom: 120 }}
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
          {/* Concept A: the rectangle IS the button. There is no second
              "Scan Receipt" control below it any more — two buttons doing the
              same thing made the big one look decorative. */}
          <Pressable
            style={({ pressed }) => [s.hero, pressed && s.heroPressed]}
            onPress={() => startScan(false)}
            accessibilityRole="button"
            accessibilityLabel="Scan a receipt with the camera"
          >
            <Icon name="scan-outline" size={56} color={T.accent} />
            <Text style={s.heroTitle}>Tap to scan</Text>
            <Text style={s.heroSub}>Read and categorized entirely on your phone. Nothing is uploaded.</Text>
          </Pressable>

          {/* No accessibilityLabel on the container: the Text below IS the
              label, and a second one there read a different sentence in the
              exhausted state than the screen actually showed. */}
          {meter && (
            <View style={s.meter}>
              <View style={s.meterTrack}>
                <View
                  style={[
                    s.meterFill,
                    { width: `${Math.round(meter.fill * 100)}%` },
                    meter.exhausted && { backgroundColor: T.danger },
                  ]}
                />
              </View>
              <Text style={[s.meterText, meter.exhausted && { color: T.danger }]}>
                {meter.exhausted ? 'No free scans left this month. Pro is unlimited.' : meter.label}
              </Text>
            </View>
          )}

          {/* Secondary, but still a button. As plain text under a big dashed
              rectangle it did not read as tappable at all. Filled inset +
              hairline border, so it is obviously pressable while staying
              clearly below the hero. */}
          <Pressable
            style={({ pressed }) => [s.uploadBtn, pressed && s.uploadBtnPressed]}
            onPress={() => startScan(true)}
            accessibilityRole="button"
            // Exactly the visible text, not a nicer sentence: Voice Control
            // matches on the label, so "Tap Choose from photo library" has to
            // hit. It is here at all only to keep the icon glyph out of it.
            accessibilityLabel="Choose from photo library"
          >
            <Icon name="images-outline" size={20} color={T.accent} />
            <Text style={s.uploadBtnText}>Choose from photo library</Text>
          </Pressable>

          {recents.length > 0 && (
            <View style={s.recents}>
              <View style={s.recentsHead}>
                <Text style={s.recentsTitle}>Recent</Text>
                <Pressable onPress={() => onSeeAll()} hitSlop={8}>
                  <Text style={s.recentsAll}>See all</Text>
                </Pressable>
              </View>
              {recents.map((r) => (
                <Pressable key={r.id} style={s.recentRow} onPress={() => onSeeAll(r.id)}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={s.recentMerchant} numberOfLines={1}>
                      {r.merchant || 'Unnamed receipt'}
                    </Text>
                    <Text style={s.recentMeta} numberOfLines={1}>
                      {r.date} · {r.category}
                    </Text>
                  </View>
                  <Text style={s.recentAmt}>${r.total.toFixed(2)}</Text>
                </Pressable>
              ))}
            </View>
          )}
          {/* One line on an iPhone 14, and it has to stay one. This sits at the
              bottom of the screen, so every line it takes is a line the page
              scrolls by. "No account, no ads, no tracking" used to follow it
              and moved into the ON-DEVICE badge, which is tappable now
              (D-084). */}
          <View style={s.privacy}>
            <Text style={s.privacyText}>Your data never leaves this device.</Text>
          </View>
        </>
      )}

      {busy && (
        <View style={s.progress}>
          <ActivityIndicator color={T.accent} size="large" />
          <Text style={s.progressLabel}>Reading receipt (on-device OCR)…</Text>
        </View>
      )}

      {pending && !busy && (
        <>
          {/* Snapped photo stays pinned at top until Save or Discard */}
          {pinnedUri && <ZoomableImage uri={pinnedUri} style={s.pinned} />}
          <View style={s.review} onLayout={(e) => { reviewY.current = e.nativeEvent.layout.y; }}>
            <Text style={s.h3}>Check the details</Text>
            <Text style={[s.conf, pending.merchantRemembered && { color: T.good }]}>
              {pending.merchantRemembered
                ? `★ Merchant remembered from a previous visit`
                : pending.category === 'Uncategorized'
                ? '⚠️ Couldn’t auto-categorize. Please pick a category.'
                : pending.confidence === RC.CHOSEN
                ? `“${pending.category}”, the category you chose`
                : pending.confidence === RC.REMEMBERED
                ? `“${pending.category}”, from a merchant name you saved`
                : `Auto-categorized as “${pending.category}” (${pending.confidence} confidence)`}
            </Text>

            <Text style={s.label}>MERCHANT</Text>
            <TextInput style={s.input} value={pending.merchant}
              onChangeText={(v) => setPending({ ...pending, merchant: v })} placeholder="Merchant name" placeholderTextColor={T.muted2} />
            {/* The way out of a wrong remembered name. Memory beats the parser
                by design, so without this a store named wrongly once stays
                wrong forever, however much the parser improves (D-091). */}
            {pending.merchantRemembered && (
              <Pressable onPress={forgetRemembered} hitSlop={8}>
                <Text style={s.fixLink} numberOfLines={2}>
                  {pending.parsedMerchant && pending.parsedMerchant !== pending.merchant
                    ? `Not this store? Use the scanned name “${pending.parsedMerchant}”`
                    : 'Not this store? Forget this name'}
                </Text>
              </Pressable>
            )}

            <View style={s.row3}>
              <View style={{ flex: 1.2 }}>
                <Text style={s.label}>DATE</Text>
                <DateInput
                  style={[s.input, !DI.isIsoDay(pending.date) && s.inputBad]}
                  placeholderTextColor={T.muted2}
                  value={pending.date}
                  onChangeText={(v) => setPending({ ...pending, date: v })} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.label}>{pending.refund ? 'REFUND ($)' : 'TOTAL ($)'}</Text>
                <TextInput style={s.input} value={pending.total} keyboardType="decimal-pad"
                  onChangeText={(v) => setPending({ ...pending, total: v })} placeholder="0.00" placeholderTextColor={T.muted2} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.label}>SALES TAX ($)</Text>
                <TextInput style={s.input} value={pending.salesTax} keyboardType="decimal-pad"
                  onChangeText={(v) => setPending({ ...pending, salesTax: v })} placeholder="0.00" placeholderTextColor={T.muted2} />
              </View>
            </View>
            <View style={s.hintRow}>
              {/* The whole line opens the editor, so the target is the width
                  of the text rather than one small word. */}
              <Pressable
                style={{ flex: 1 }}
                onPress={rateText == null ? openRateEditor : closeRateEditor}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel={`Tax rate ${pending.taxRate != null && (pending.taxRate > 0 || pending.rateSource === RS.ENTERED)
                  ? RS.formatRate(pending.taxRate) : 'unknown'}, ${pending.rateSource}. Change it.`}
              >
                <Text style={s.hint} numberOfLines={2}>
                  Tax rate: {pending.taxRate != null && (pending.taxRate > 0 || pending.rateSource === RS.ENTERED)
                    ? RS.formatRate(pending.taxRate) : 'unknown'} ({pending.rateSource}){'  '}
                  <Text style={s.fixLinkInline}>{rateText == null ? 'Change' : 'Cancel'}</Text>
                </Text>
              </Pressable>
              {/* The only way to enter a credit: decimal-pad has no minus key. */}
              <Pressable onPress={toggleRefund} hitSlop={10} style={s.refundToggle}>
                <Text style={[s.refundLabel, pending.refund && { color: T.danger, fontWeight: '700' }]}>
                  {pending.refund ? '☑' : '☐'} Refund
                </Text>
              </Pressable>
            </View>
            {rateText != null && (
              <View style={s.rateBox}>
                <View style={s.rateRow}>
                  <TextInput
                    style={[s.input, { flex: 1 }, rateErr ? s.inputBad : null]}
                    value={rateText}
                    onChangeText={(v) => { setRateText(v); setRateErr(null); }}
                    keyboardType="decimal-pad"
                    autoFocus
                    placeholder="4.712"
                    placeholderTextColor={T.muted2}
                    returnKeyType="done"
                    onSubmitEditing={applyRate}
                    accessibilityLabel="Sales tax rate, in percent"
                  />
                  <Text style={s.pct}>%</Text>
                  <Pressable style={s.rateUse} onPress={applyRate} accessibilityRole="button">
                    <Text style={s.rateUseText}>Use</Text>
                  </Pressable>
                </View>
                <Text style={[s.hint, rateErr ? { color: T.danger } : null]}>
                  {rateErr
                    ?? 'Type the rate printed on the receipt, as a percent. 0 means no sales tax.'}
                </Text>
              </View>
            )}
            {/* Said before Save, because saving is when the city learns it. */}
            {rateText == null && pending.rateSource === RS.ENTERED && (
              <Text style={s.hint}>{RS.learnNote(pending.taxRate, pending.city, MAX_LEARNABLE_RATE)}</Text>
            )}

            <Text style={s.label}>MAIN TAX CATEGORY</Text>
            <Pressable style={s.input} onPress={() => setShowCats(!showCats)}>
              <Text style={{ color: T.text }}>{pending.category} ▾</Text>
            </Pressable>
            <CategoryPicker
              visible={showCats}
              categories={CATEGORY_NAMES}
              lineFor={SC_BY_NAME}
              selected={pending.category}
              title="Main tax category"
              // The confidence goes with it. Picking a category and leaving
              // `confidence` behind made the banner call the user's own choice
              // "auto-categorized", at the parser's confidence (D-104).
              onSelect={(name) => setPending({ ...pending, category: name, confidence: RC.CHOSEN })}
              onClose={() => setShowCats(false)}
            />
            <Text style={s.hint}>{SC_BY_NAME[pending.category] || ''}</Text>

            {/* Splits */}
            <Pressable onPress={() => setShowSplits(!showSplits)}>
              <Text style={[s.label, { color: T.accent, marginTop: 14 }]}>
                {showSplits ? 'HIDE SPLITS ▴' : `SPLIT THIS RECEIPT ▾${allocs.length ? ` (${allocs.length})` : ''}`}
              </Text>
            </Pressable>
            {showSplits && (
              <View style={s.splitBox}>
                {allocs.map((a, i) => (
                  <View key={i} style={s.allocRow}>
                    <Text style={{ color: T.text, flex: 1, fontSize: T.fs.md }} numberOfLines={1}>{a.category}</Text>
                    <Text style={{ color: T.muted, fontSize: T.fs.md }}>
                      ${a.amount.toFixed(2)}{a.tax ? ` ($${a.base?.toFixed(2)} + $${a.tax.toFixed(2)} tax)` : ''}
                    </Text>
                    <Pressable onPress={() => setAllocs(allocs.filter((_, j) => j !== i))}>
                      <Text style={{ color: T.danger, paddingLeft: 10 }}>✕</Text>
                    </Pressable>
                  </View>
                ))}
                <Pressable style={s.input} onPress={() => setShowSplitCats(!showSplitCats)}>
                  <Text style={{ color: T.text, fontSize: T.fs.md }}>{splitCat} ▾</Text>
                </Pressable>
                <CategoryPicker
                  visible={showSplitCats}
                  categories={CATEGORY_NAMES}
                  lineFor={SC_BY_NAME}
                  selected={splitCat}
                  title="Split category"
                  onSelect={setSplitCat}
                  onClose={() => setShowSplitCats(false)}
                />
                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                  <TextInput style={[s.input, { flex: 1 }]} value={splitAmt} keyboardType="decimal-pad"
                    onChangeText={setSplitAmt} placeholder="Amount $" placeholderTextColor={T.muted2} />
                  <Pressable onPress={() => setSplitTax(!splitTax)} style={s.taxToggle}>
                    <Text style={{ color: splitTax ? T.accent : T.muted2, fontSize: T.fs.md }}>{splitTax ? '☑' : '☐'} + tax</Text>
                  </Pressable>
                </View>
                {splitPreview && <Text style={s.hint}>{splitPreview}</Text>}
                <Pressable style={s.ghostBtn} onPress={addSplit}>
                  <Text style={{ color: T.text, fontWeight: '600' }}>+ Add split</Text>
                </Pressable>
                {allocs.length > 0 && (
                  <Text style={s.hint}>
                    Remainder ${(Math.round((totalNum - allocated) * 100) / 100).toFixed(2)} stays
                    under “{pending.category}”.
                  </Text>
                )}
              </View>
            )}

            <View onLayout={(e) => { notesY.current = e.nativeEvent.layout.y; }}>
              <Text style={s.label}>NOTES</Text>
              <TextInput style={[s.input, { minHeight: 60 }]} value={notes} onChangeText={setNotes} multiline
                onFocus={revealNotes}
                placeholder="e.g. Materials for the Nakamura job" placeholderTextColor={T.muted2} />
            </View>

            <Pressable onPress={() => setShowRaw(!showRaw)}>
              <Text style={[s.label, { color: T.accent, marginTop: 12 }]}>{showRaw ? 'HIDE RAW TEXT ▴' : 'SHOW RAW SCANNED TEXT ▾'}</Text>
            </Pressable>
            {showRaw && (
              <View style={s.rawBox}>
                <Pressable style={s.copyBtn}
                  onPress={async () => { await Clipboard.setStringAsync(pending.ocrText); Alert.alert('Copied'); }}>
                  <Text style={{ color: T.accent, fontSize: T.fs.sm }}>Copy</Text>
                </Pressable>
                <Text style={s.rawText}>{pending.ocrText || '(no text found)'}</Text>
              </View>
            )}

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 18 }}>
              <Pressable style={[s.ghostBtn, { flex: 1 }]} onPress={discard}>
                <Text style={{ color: T.text, fontWeight: '600' }}>Discard</Text>
              </Pressable>
              <Pressable style={[s.primaryBtn, { flex: 1, marginTop: 0 }]} onPress={save}>
                <Text style={s.primaryBtnText}>Save Receipt</Text>
              </Pressable>
            </View>
          </View>
        </>
      )}
    </ScrollView>
  );
}

const makeStyles = styled((T) => ({
  wrap: { flex: 1, paddingHorizontal: 16 },
  // The dashed border is doing real work: it reads as "put something here"
  // rather than as a card that happens to be tappable.
  hero: {
    marginTop: 14, backgroundColor: T.card, borderColor: T.accent, borderWidth: 2,
    borderStyle: 'dashed', borderRadius: T.radiusLg, alignItems: 'center',
    // 56 -> 40 to pay for the type raise (D-082). This page has to fit an
    // iPhone 14 without scrolling and the bigger text costs it roughly 20
    // points; the hero is where the comment below always said to find them.
    paddingVertical: 40, paddingHorizontal: 24, gap: 10,
  },
  heroPressed: { opacity: 0.7 },
  heroTitle: { color: T.text, fontSize: 24, fontWeight: '700' },
  heroSub: { color: T.muted, fontSize: T.fs.md, textAlign: 'center', maxWidth: 260, lineHeight: T.lh.md },

  meter: { marginTop: 12, gap: 6 },
  meterTrack: { height: 4, borderRadius: 2, backgroundColor: T.line, overflow: 'hidden' },
  meterFill: { height: 4, borderRadius: 2, backgroundColor: T.accent },
  meterText: { color: T.muted, fontSize: T.fs.sm, textAlign: 'center' },

  recents: {
    marginTop: 16, backgroundColor: T.card, borderColor: T.line, borderWidth: 1,
    borderRadius: T.radius, paddingHorizontal: 14, paddingVertical: 4,
  },
  recentsHead: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingTop: 10, paddingBottom: 6,
  },
  recentsTitle: { color: T.muted, fontSize: T.fs.xs, fontWeight: '700', letterSpacing: 0.8 },
  recentsAll: { color: T.accent, fontSize: T.fs.md, fontWeight: '600' },
  recentRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingVertical: 9, borderTopColor: T.line, borderTopWidth: 1,
  },
  recentMerchant: { color: T.text, fontSize: T.fs.body, fontWeight: '600' },
  recentMeta: { color: T.muted, fontSize: T.fs.sm, marginTop: 2 },
  recentAmt: { color: T.text, fontSize: T.fs.body, fontWeight: '700', fontVariant: ['tabular-nums'] },

  // Still used by "Save Receipt" in the review form. The capture hero no
  // longer uses it — there the rectangle is the button.
  primaryBtn: {
    marginTop: 14, backgroundColor: T.accent, borderRadius: 12, paddingVertical: 16,
    alignItems: 'center', shadowColor: T.accent, shadowOpacity: 0.4, shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
  },
  primaryBtnText: { color: '#fff', fontSize: T.fs.lg, fontWeight: '600' },
  uploadBtn: {
    marginTop: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 8, backgroundColor: T.card2, borderColor: T.line, borderWidth: 1,
    borderRadius: 12, paddingVertical: 14,
  },
  uploadBtnPressed: { opacity: 0.7 },
  uploadBtnText: { color: T.text, fontSize: T.fs.body, fontWeight: '600' },
  /*
   * One line since D-084, and that is where the last of the height came from.
   *
   * The type raise (D-082) cost this page about 20 points, the hero's padding
   * gave back 16, and Tyler reported the result as fitting "but barely", with
   * this card's bottom edge under the tab bar. Dropping the second sentence
   * takes the wrap with it: 21 points of line, plus 3 of margin and padding.
   *
   * The first sentence stays. It is the product's claim, and someone opening
   * the app for the first time reads this screen and may never tap a badge.
   */
  privacy: {
    marginTop: 12, backgroundColor: T.card, borderColor: T.line, borderWidth: 1,
    borderRadius: T.radius, padding: 12,
  },
  privacyText: { color: T.text, fontSize: T.fs.md, lineHeight: T.lh.md, fontWeight: '600' },
  progress: { marginTop: 40, alignItems: 'center', gap: 14 },
  progressLabel: { color: T.muted, fontSize: T.fs.md },
  pinned: {
    marginTop: 10, width: '100%', height: 170, borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.3)',
  },
  review: {
    marginTop: 12, backgroundColor: T.card, borderColor: T.line, borderWidth: 1,
    borderRadius: T.radius, padding: 16, marginBottom: 20,
  },
  h3: { color: T.text, fontSize: T.fs.lg, fontWeight: '700', marginBottom: 4 },
  conf: { color: T.muted, fontSize: T.fs.md, marginBottom: 12 },
  label: { color: T.muted2, fontSize: T.fs.xs, letterSpacing: 0.6, marginTop: 12, marginBottom: 5, fontWeight: '600' },
  input: {
    backgroundColor: T.bg2, borderColor: T.line, borderWidth: 1, borderRadius: 10,
    color: T.text, paddingHorizontal: 12, paddingVertical: 11, fontSize: T.fs.body,
  },
  // A date the app cannot read is shown as wrong rather than looking like
  // any other filled-in field. Same treatment as the receipt edit screen.
  inputBad: { borderColor: T.dangerLine },
  /* flex-end, because "SALES TAX ($)" wraps to two lines in a third of the
     screen and stretch then pushed its box a line below the other two. Bottom
     alignment keeps the three inputs on one line whatever the labels do. */
  row3: { flexDirection: 'row', gap: 8, alignItems: 'flex-end' },
  hint: { color: T.muted2, fontSize: T.fs.sm, marginTop: 6 },
  hintRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  refundToggle: { paddingVertical: 4, marginTop: 6 },
  refundLabel: { color: T.muted2, fontSize: T.fs.sm, fontWeight: '600' },
  fixLink: { color: T.accent, fontSize: T.fs.sm, marginTop: 6, fontWeight: '600' },
  fixLinkInline: { color: T.accent, fontWeight: '600' },
  // The rate editor (D-112). One row: the field, a % sign, and Use.
  rateBox: { marginTop: 6, gap: 2 },
  rateRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pct: { color: T.muted, fontSize: T.fs.body, fontWeight: '600' },
  rateUse: {
    backgroundColor: T.accent, borderRadius: 10, paddingHorizontal: 18,
    minHeight: 44, justifyContent: 'center',
  },
  rateUseText: { color: '#fff', fontSize: T.fs.body, fontWeight: '700' },
  splitBox: { backgroundColor: T.bg2, borderRadius: 10, padding: 10, gap: 8, borderColor: T.line, borderWidth: 1 },
  allocRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4 },
  taxToggle: { paddingHorizontal: 10, paddingVertical: 10 },
  ghostBtn: {
    backgroundColor: T.card2, borderColor: T.line, borderWidth: 1, borderRadius: 12,
    paddingVertical: 13, alignItems: 'center',
  },
  rawBox: { backgroundColor: T.bg2, borderRadius: 10, padding: 10, borderColor: T.line, borderWidth: 1 },
  copyBtn: { alignSelf: 'flex-end', padding: 4 },
  rawText: { color: T.muted, fontSize: T.fs.xs, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' },
}));
