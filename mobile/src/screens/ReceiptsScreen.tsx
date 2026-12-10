// Receipts list + detail modal (image, fields, edit, delete, raw-text copy).
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert, Image, Modal, Platform, Pressable, ScrollView, SectionList, Text, TextInput, View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MONO, styled, useTheme } from '../lib/theme';
import Icon from '../components/Icon';
import { Footnote, LedgerField, LedgerRow, LedgerSection, LedgerSwitchRow, LedgerTitle, useLedgerInputStyle } from '../components/Ledger';
import MoneyInput from '../components/MoneyInput';
import DateInput from '../components/DateInput';
import { resolveImage } from '../lib/images';
import { ZoomableImage } from '../components/ZoomableImage';
import { CategoryPicker } from '../components/CategoryPicker';
import FeedbackComposer, { isFeedbackAvailable } from '../components/FeedbackComposer';
import { deleteReceipt, updateReceipt, type Receipt } from '../lib/db';
import { deleteReceiptFiles } from '../lib/ocr';
import { SC_BY_NAME, allocationsOf } from '../lib/rows';
import TaxRateLine from '../components/TaxRateLine';
import { storeMemLearn, taxMemLearn, taxMemLookup } from '../lib/memory';
import SelfCheckLine from '../components/SelfCheckLine';
import { selfCheck } from '../lib/selfCheck';
import { worthLearning } from '../lib/storeMemory';
import { groupByMonth } from '../lib/receiptGroups';
const RS = require('../lib/rateSource.js');
const C = require('../lib/classifier.js');
const DI = require('../lib/dateInput.js');

const CATEGORY_NAMES: string[] = (require('../lib/classifier.js').CATEGORIES as { name: string }[]).map((c) => c.name);

export default function ReceiptsScreen({ receipts, onChanged, openId, onOpened }: {
  receipts: Receipt[];
  onChanged: () => void;
  /** A receipt to open on arrival — set when the Capture tab's Recent list is tapped. */
  openId?: number | null;
  /** Called once the request has been honoured, so it cannot re-fire. */
  onOpened?: () => void;
}) {
  const T = useTheme();
  const s = makeStyles(T);
  const ledgerInput = useLedgerInputStyle();
  const insets = useSafeAreaInsets();
  const [selected, setSelected] = useState<Receipt | null>(null);
  const [showCats, setShowCats] = useState(false);
  // The receipt being reported, or null. Held separately from `selected` so the
  // detail modal stays open behind it and comes back if the user cancels.
  const [reporting, setReporting] = useState<Receipt | null>(null);
  /*
   * The tax rate on a saved receipt (D-112). Tyler looked for the rate editor
   * here first, so it is here too. The city is not stored on a receipt, but
   * the OCR text is, and the parser reads the city back out of it, so a
   * corrected rate can still fix that city's memory. `rateEdited` is what
   * marks the rate as the user's own until the sheet closes.
   */
  const [rateEdited, setRateEdited] = useState(false);
  const selectedId = selected ? selected.id : null;
  useEffect(() => { setRateEdited(false); dateDraft.current = null; }, [selectedId]);
  // What Save must read that state may not hold yet: the date as typed (the
  // field reports it only on blur) and a rate typed but not confirmed.
  const dateDraft = useRef<string | null>(null);
  const ratePending = useRef<(() => { ok: boolean; rate?: number; error?: string }) | null>(null);
  // What the parser reads back out of the stored OCR text: the city, for the
  // rate memory, and the subtotal, for the self-check. Neither is stored.
  const reread: { city: string | null; subtotal: number | null } = useMemo(() => {
    if (!selected || !selected.ocrText) return { city: null, subtotal: null };
    try {
      const p = C.parseReceipt(selected.ocrText);
      return { city: p.city || null, subtotal: p.subtotal ?? null };
    } catch { return { city: null, subtotal: null }; }
    // Keyed on the receipt, not the object: every keystroke makes a new one.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);
  const rateCity = reread.city;

  /*
   * Does it add up? (D-114) A saved receipt does not record where its rate came
   * from, so the saved rate is not evidence: it may have been derived from this
   * very receipt and would prove itself. The city's remembered rate is, and so
   * is a rate the user types in this sheet.
   */
  const [cityRate, setCityRate] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    setCityRate(null);
    if (rateCity) {
      taxMemLookup(rateCity)
        .then((m) => { if (live && m && m.fromCity) setCityRate(m.rate); })
        .catch(() => {});
    }
    return () => { live = false; };
  }, [selectedId, rateCity]);
  const verdict = useMemo(() => {
    if (!selected || !selected.ocrText) return null;
    return selfCheck(selected.ocrText, {
      total: selected.total,
      subtotal: reread.subtotal,
      taxTotal: selected.salesTax,
    }, { rate: rateEdited ? selected.taxRate : cityRate });
  }, [selected, reread, rateEdited, cityRate]);

  // Arriving from the Capture tab's Recent list with a receipt to open. Cleared
  // through onOpened so dismissing the modal does not immediately reopen it.
  useEffect(() => {
    if (openId == null) return;
    const found = receipts.find((r) => r.id === openId);
    if (found) setSelected({ ...found });
    onOpened?.();
  }, [openId, receipts, onOpened]);

  const remove = useCallback((r: Receipt) => {
    Alert.alert('Delete receipt?', `${r.merchant} · ${money(r.total)}`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive',
        onPress: async () => {
          if (r.id != null) await deleteReceipt(r.id);
          await deleteReceiptFiles(r);
          setSelected(null);
          onChanged();
        },
      },
    ]);
  }, [onChanged]);

  // Resolved once, and the render branches on the result: a row can hold a path
  // this launch cannot open.
  const detailUri = selected ? resolveImage(selected.imagePath) : null;

  const saveEdits = useCallback(async () => {
    if (!selected) return;
    /*
     * Save sits in the top bar and can be tapped with the keyboard up, and on
     * iOS that does not blur the field being typed in (D-113 review). So read
     * what the fields hold rather than what state has caught up with: the date
     * as typed, and a tax rate typed but not yet confirmed with Use.
     */
    const pending = ratePending.current ? ratePending.current() : { ok: true };
    // The rate box shows why, but it may be off screen behind the keyboard,
    // and a Save that does nothing looks broken (r58 review).
    if (!pending.ok) {
      Alert.alert('Check the tax rate',
        `${pending.error || 'That rate cannot be used.'} Fix it on the Tax rate line, or tap the line to close it.`);
      return;
    }
    const taxRate = pending.rate != null ? pending.rate : selected.taxRate;
    const rateIsUsers = rateEdited || pending.rate != null;
    const rawDate = dateDraft.current != null ? dateDraft.current : selected.date;
    // Normalized here as well as on blur: no path may write a non-ISO date,
    // because nothing downstream would report it (D-100).
    const iso = DI.normalizeDateInput(rawDate);
    if (!iso) {
      Alert.alert(
        'That date cannot be read',
        `"${rawDate}" is not a date. Type it as 7/25/2026 or 2026-07-25.`,
      );
      return;
    }
    await updateReceipt({ ...selected, date: iso, taxRate });
    // Same rule as a fresh scan: a rate the user typed teaches the city.
    if (rateIsUsers && RS.shouldLearn(RS.ENTERED, taxRate)) {
      await taxMemLearn(rateCity, taxRate);
    }
    /*
     * A total corrected here teaches the store's memory on the same terms as
     * a fresh scan: only when the receipt vouches for the new figure
     * (storeMemory.js). Compared with the total as it was saved before.
     */
    try {
      const before = receipts.find((r) => r.id === selected.id);
      if (before && selected.ocrText && selected.total > 0 && worthLearning(selected.ocrText, before.total,
        { total: selected.total, subtotal: reread.subtotal, taxTotal: selected.salesTax },
        { rate: rateIsUsers ? taxRate : cityRate })) {
        await storeMemLearn(selected.ocrText, selected.total);
      }
    } catch (e) { console.warn('store memory', e); }
    dateDraft.current = null;
    setSelected(null);
    onChanged();
  }, [selected, onChanged, rateEdited, rateCity, receipts, reread, cityRate]);

  /*
   * A page per month, headed by the month's total (D-113, js r58): the cards
   * this list used to be made of were the last boxes on the receipt side of
   * the app, and "what did I spend in March" is now read off a heading.
   */
  const sections = useMemo(() => groupByMonth(receipts), [receipts]);

  return (
    <View style={{ flex: 1 }}>
      <SectionList
        sections={sections}
        keyExtractor={(r) => String(r.id)}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 120 }}
        // Headers scroll with their month. Sticky ones would sit over the rows
        // on a page with no card behind them.
        stickySectionHeadersEnabled={false}
        ListHeaderComponent={<LedgerTitle>Receipts</LedgerTitle>}
        ListEmptyComponent={
          <Footnote>No receipts yet. Scan your first one on the Capture tab.</Footnote>
        }
        renderSectionHeader={({ section }) => (
          <LedgerSection title={section.title} aside={money(section.total)} />
        )}
        renderItem={({ item }) => {
          const allocs = allocationsOf(item);
          const refund = item.total < 0;
          // Branch on the RESOLVED path, not the stored one: a row can hold a
          // path this launch cannot open, and the placeholder is the honest
          // answer to that.
          const thumb = resolveImage(item.thumbPath);
          return (
            <Pressable
              style={({ pressed }) => [s.row, pressed && { opacity: 0.6 }]}
              onPress={() => setSelected({ ...item })}
              accessibilityRole="button"
              accessibilityLabel={`${item.merchant}, ${refund ? 'refund ' : ''}${money(item.total)}, ${item.date}`}
            >
              {thumb
                ? <Image source={{ uri: thumb }} style={s.thumb} />
                : <View style={[s.thumb, s.noPhoto]}><Icon name="receipt-outline" size={18} color={T.muted2} /></View>}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={s.rowMerchant} numberOfLines={1}>{item.merchant}</Text>
                <Text style={s.rowSub} numberOfLines={1}>
                  {refund ? 'Refund · ' : ''}{item.date} · {item.category}
                  {allocs.length > 1 ? ` +${allocs.length - 1} split${allocs.length > 2 ? 's' : ''}` : ''}
                </Text>
              </View>
              <Text style={s.rowAmt}>{money(item.total)}</Text>
            </Pressable>
          );
        }}
      />

      <Modal visible={!!selected} animationType="slide" onRequestClose={() => setSelected(null)}>
        {selected && (
          <View style={s.detail}>
          {/*
            Close and Save are pinned in one bar at the top (D-113). Save used
            to sit in a pinned footer beside Delete, which put the everyday
            action and the destructive one side by side; Delete is now the last
            line of the form, ruled in red, where it takes intent to reach.
            The bar is pinned for the same reason the footer was: on a long
            receipt with splits and a note, the way out never scrolls away.
          */}
          <View style={[s.titleBar, { paddingTop: insets.top + 8 }]}>
            <Pressable onPress={() => setSelected(null)} hitSlop={6} style={s.barBtn}
              accessibilityRole="button" accessibilityLabel="Close without saving">
              <Icon name="close" size={22} color={T.text} />
            </Pressable>
            <Text style={s.barTitle}>RECEIPT</Text>
            <Pressable onPress={saveEdits} hitSlop={6} style={[s.barBtn, { alignItems: 'flex-end' }]}
              accessibilityRole="button">
              <Text style={s.saveText}>Save</Text>
            </Pressable>
          </View>
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 18, paddingBottom: 48 }}
            // Keeps the focused field above the keyboard. The ScrollView's own
            // inset, not a KeyboardAvoidingView: padding behaviour around a
            // ScrollView does not work (D-092).
            automaticallyAdjustKeyboardInsets
            keyboardDismissMode="interactive"
          >
            {/* The merchant is the page's heading and is edited in place, so
                the name no longer appears twice (a title over a MERCHANT
                field). The photo sits beside it, small, and opens full screen. */}
            <View style={s.top}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={s.overline}>MERCHANT</Text>
                <TextInput style={s.merchant} value={selected.merchant}
                  onChangeText={(v) => setSelected({ ...selected, merchant: v })}
                  accessibilityLabel="Merchant" />
                <Text style={s.bigTotal}>{money(selected.total)}</Text>
              </View>
              {detailUri
                ? <ZoomableImage uri={detailUri} style={s.thumbBig} hint={false} />
                : <View style={[s.thumbBig, s.noPhoto]}><Text style={s.noPhotoText}>No photo</Text></View>}
            </View>

            <LedgerSection style={{ marginTop: 22 }} title="Amounts">
              <LedgerField label="Date">
                <DateInput
                  style={[ledgerInput, !DI.isIsoDay(selected.date) && { color: T.danger }]}
                  placeholderTextColor={T.muted}
                  value={selected.date}
                  onDraft={(raw) => { dateDraft.current = raw; }}
                  onChangeText={(v) => setSelected({ ...selected, date: v })} />
              </LedgerField>
              {/*
                An unreadable date is said out loud rather than stored quietly.
                Everything downstream assumes ISO: a date in any other shape drops
                the receipt out of every per-year export and sorts it to the top
                of the list, and all of that happens without a symptom (D-100).
              */}
              {!DI.isIsoDay(selected.date) && (
                <Text style={s.badHint}>
                  That date cannot be read. Type it as 7/25/2026 or 2026-07-25.
                </Text>
              )}
              <LedgerField label={selected.total < 0 ? 'Refund' : 'Total'}>
                <MoneyInput style={ledgerInput} value={selected.total}
                  onChangeValue={(v) => setSelected({ ...selected, total: v ?? 0 })} />
              </LedgerField>
              <LedgerField label="Sales tax">
                <MoneyInput style={ledgerInput} value={selected.salesTax}
                  onChangeValue={(v) => setSelected({ ...selected, salesTax: v })} />
              </LedgerField>
              <TaxRateLine
                layout="row"
                rate={selected.taxRate}
                source={rateEdited ? RS.ENTERED : 'as saved'}
                city={rateCity}
                resetKey={selectedId}
                pendingRef={ratePending}
                onChange={(rate) => { setSelected({ ...selected, taxRate: rate }); setRateEdited(true); }}
              />
              {/* The only way to turn a receipt into a credit by hand: the money
                  fields are decimal-pads and iOS gives them no minus key. Flips
                  the sales tax with the total, because a return takes the tax
                  back out too. */}
              <LedgerSwitchRow
                label="Refund"
                sub="Money back, recorded as a negative amount"
                value={selected.total < 0}
                onValueChange={() => setSelected({
                  ...selected,
                  total: -selected.total,
                  salesTax: selected.salesTax == null ? null : -selected.salesTax,
                })}
              />
              <SelfCheckLine result={verdict} />
            </LedgerSection>

            <LedgerSection title="Tax category">
              <LedgerRow label={selected.category} sub={SC_BY_NAME[selected.category] || undefined}
                chevron onPress={() => setShowCats(true)}
                accessibilityLabel={`Tax category, ${selected.category}. Change it`} />
              <CategoryPicker
                visible={showCats}
                categories={CATEGORY_NAMES}
                lineFor={SC_BY_NAME}
                selected={selected.category}
                title="Tax category"
                onSelect={(name) => setSelected({ ...selected, category: name, scheduleC: SC_BY_NAME[name] || '' })}
                onClose={() => setShowCats(false)}
              />
              {allocationsOf(selected).length > 1 && (
                <Text style={[s.overline, { marginTop: 18, marginBottom: 2 }]}>SPLITS</Text>
              )}
              {allocationsOf(selected).length > 1 && allocationsOf(selected).map((a, i) => (
                <LedgerRow key={i} label={a.category}
                  sub={a.tax ? `${money(a.base ?? 0)} + ${money(a.tax)} tax` : undefined}
                  value={money(a.amount)} valueTone="normal" />
              ))}
              <Text style={[s.overline, { marginTop: 18 }]}>NOTES</Text>
              <TextInput style={s.notes} multiline value={selected.notes}
                placeholder="e.g. Materials for the Nakamura job" placeholderTextColor={T.muted2}
                onChangeText={(v) => setSelected({ ...selected, notes: v })}
                accessibilityLabel="Notes" />
            </LedgerSection>

            {/*
              Reporting from HERE rather than from Settings is what makes the
              report useful: it carries this one receipt's text and photo, which
              is the pair that fixes a parser bug, instead of every receipt on
              the device, most of which scanned fine.
            */}
            <View style={{ marginTop: 28, borderTopWidth: 1, borderTopColor: T.text }}>
              <LedgerRow label="Copy the scanned text"
                onPress={async () => { await Clipboard.setStringAsync(selected.ocrText || ''); Alert.alert('Scanned text copied'); }} />
              {isFeedbackAvailable() && (
                <LedgerRow label="Report a scanning problem" chevron onPress={() => setReporting(selected)} />
              )}
              <LedgerRow label="Delete this receipt" tone="danger" ruleColor={T.danger}
                onPress={() => remove(selected)} />
            </View>
          </ScrollView>
          </View>
        )}
      </Modal>

      <FeedbackComposer
        visible={reporting != null}
        receipts={reporting ? [reporting] : []}
        kind="scan"
        onClose={() => setReporting(null)}
      />
    </View>
  );
}

/*
 * Money as people write it. A refund is "-$28.88", never "$-28.88", which
 * is what toFixed after a dollar sign produced (DESIGN_REVIEW_2026-11, item 10).
 */
function money(n: number | null | undefined): string {
  const v = Number(n || 0);
  return `${v < 0 ? '-' : ''}$${Math.abs(v).toFixed(2)}`;
}

const makeStyles = styled((T) => ({
  // One ledger line per receipt: hairline under it, no card around it (D-113).
  row: {
    minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8,
    borderBottomWidth: 1, borderBottomColor: T.line,
  },
  // Receipt-shaped (taller than wide) and framed in ink, like the editor's.
  thumb: { width: 38, height: 50, borderWidth: 1, borderColor: T.line, backgroundColor: T.bg2 },
  rowMerchant: { color: T.text, fontSize: T.fs.body, fontWeight: '600' },
  rowSub: { color: T.muted2, fontSize: T.fs.sm, marginTop: 2 },
  rowAmt: { color: T.text, fontFamily: MONO, fontSize: T.fs.md },
  detail: { flex: 1, backgroundColor: T.bg },
  // Pinned above the scroll area: close, a mono label, Save (D-113). The top
  // padding, which clears the notch, comes from the safe area (r59).
  titleBar: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 10, paddingBottom: 6,
    borderBottomColor: T.text, borderBottomWidth: 1, backgroundColor: T.bg,
  },
  barBtn: { minWidth: 64, minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
  barTitle: { color: T.muted, fontFamily: MONO, fontSize: T.fs.xs, letterSpacing: 1 },
  saveText: { color: T.accent, fontSize: T.fs.lg, fontWeight: '700' },
  top: { flexDirection: 'row', gap: 16, alignItems: 'flex-start' },
  overline: { color: T.muted2, fontSize: T.fs.xs, letterSpacing: 0.8, fontWeight: '700' },
  merchant: {
    color: T.text, fontSize: 24, fontWeight: '700', letterSpacing: -0.3,
    paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: T.line,
  },
  bigTotal: { color: T.text, fontFamily: MONO, fontSize: 26, marginTop: 12 },
  thumbBig: { width: 96, height: 136, borderWidth: 1, borderColor: T.text, backgroundColor: T.bg2 },
  noPhoto: { alignItems: 'center', justifyContent: 'center' },
  noPhotoText: { color: T.muted2, fontSize: T.fs.xs },
  // A date the app cannot read is shown as wrong, in the same red the Delete
  // control uses, rather than looking like any other filled-in field.
  badHint: { color: T.danger, fontSize: T.fs.sm, marginTop: 6, fontWeight: '600' },
  notes: {
    color: T.text, fontSize: T.fs.body, minHeight: 72, marginTop: 6, padding: 10,
    borderWidth: 1, borderColor: T.line, backgroundColor: T.bg2, textAlignVertical: 'top',
  },
}));
