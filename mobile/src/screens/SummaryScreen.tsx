// Summary: totals by tax form/category, sales-tax tracking, and exports
// (CSV free; XLSX/TXF/QBO are Pro).
//
// Subscription, restore, developer options and deletion moved to the Settings
// tab. They were never export steps, and having Manage Subscription sit between
// "Full JSON backup" and a note about QuickBooks date formats meant nobody
// could find it.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import Icon from '../components/Icon';
import { Footnote, LedgerRow, LedgerSection, LedgerSegment, LedgerTitle } from '../components/Ledger';
import { MONO, styled, useTheme } from '../lib/theme';
import { money } from '../lib/receiptGroups';
import type { Receipt } from '../lib/db';
import { isBusiness, allocationsOf } from '../lib/rows';
const P = require('../lib/prorate.js');
import { exportCSV, exportTXF, exportQBO, exportXLSX, exportArchive } from '../lib/exportShare';
import { makeRange, filterByRange, nothingToExport, yearsPresent, type ExportRange } from '../lib/exportRange';
import { formHeading } from '../lib/labels';
import { presentPaywall } from '../lib/purchases';
import { versionStamp } from '../lib/version';
import { readArchiveMark } from '../lib/backupMemory';
import { shouldOfferShare } from '../lib/growth';
import { markShareOffered, shareWasOffered, tellAFriend } from '../lib/growthActions';
const BS = require('../lib/backupState.js');
const C = require('../lib/classifier.js');

/*
 * What each format is for, in the words of somebody deciding which to tap.
 *
 * Seven buttons with no explanation is a guessing game, and the wrong guess is
 * expensive here: a user who picks "Full JSON backup" thinking it is a backup
 * loses their images on the next reinstall. Tyler asked for an info control on
 * each one; these are the answers.
 */
/*
 * Each format's row says what it is for in one line, so the list is readable
 * without opening anything; the info button keeps the longer answer Tyler
 * asked for, because the wrong guess here is expensive (a JSON "backup" that
 * leaves the photos behind).
 */
const EXPORTS: { key: string; label: string; sub: string; pro: boolean }[] = [
  { key: 'csv', label: 'CPA spreadsheet (CSV)', sub: 'Grouped by IRS form, to send an accountant', pro: false },
  { key: 'xlsx', label: 'Excel workbook', sub: 'Totals by form, with sheets to sort and filter', pro: true },
  { key: 'txf', label: 'Tax software (TXF)', sub: 'For TurboTax Desktop and H&R Block software', pro: true },
  { key: 'qbo', label: 'QuickBooks Online', sub: 'A bank-transaction CSV for its importer', pro: true },
  { key: 'archive', label: 'Receipt archive (.zip)', sub: 'Every photo and the data, the copy you keep', pro: false },
];

const EXPORT_HELP: Record<string, { title: string; body: string }> = {
  csv: {
    title: 'CPA CSV',
    body: 'One row per receipt, grouped by IRS form and Schedule C line, with a '
      + 'sales-tax column that sums to exactly the tax you paid.\n\n'
      + 'This is the one to send an accountant. It opens in Excel, Numbers or '
      + 'Google Sheets, and it is readable by a human without any software.',
  },
  xlsx: {
    title: 'Excel workbook',
    body: 'The same data as the CPA CSV, as a real .xlsx with three sheets: a '
      + 'summary of category totals by tax form, then Schedule C entries and '
      + 'other-form entries on their own filterable tabs.\n\n'
      + 'Choose this over the CSV when you want to sort and filter rather than '
      + 'hand the file to somebody else.',
  },
  txf: {
    title: 'TXF for tax software',
    body: 'The interchange format the downloaded versions of TurboTax and '
      + 'H&R Block import, so category totals land on Schedule C lines '
      + 'without retyping. TurboTax Online cannot import it.\n\n'
      + 'It carries totals, not individual receipts. Keep the archive for '
      + 'substantiation.',
  },
  qbo: {
    title: 'QuickBooks Online',
    body: 'A three-column CSV (date, description, amount) in the shape QBO\'s '
      + 'bank-transaction importer expects.\n\n'
      + 'At the column-mapping step, set the date format to MM/DD/YYYY. It '
      + 'defaults to day-first, which files anything before the 13th of a '
      + 'month under the wrong month and reports no error.\n\n'
      + 'QuickBooks Desktop cannot import transactions from CSV at all.',
  },
  archive: {
    title: 'Receipt archive (.zip)',
    body: 'Everything: the receipt photographs, the data as JSON, and a CSV, in '
      + 'one file.\n\n'
      + 'This is the one that lets you throw away the paper. The IRS accepts '
      + 'electronic records provided you can produce legible copies on demand, '
      + 'which means the images have to be able to leave the phone.\n\n'
      + 'It is also the only export TaxTrail can read back in, from Settings → '
      + 'Restore from a receipt archive.',
  },
};

export default function SummaryScreen({ receipts, pro, onChanged }: {
  receipts: Receipt[]; pro: boolean; onChanged: () => void;
}) {
  const T = useTheme();
  const s = makeStyles(T);
  const [busyExport, setBusyExport] = useState<string | null>(null);

  /*
   * How many receipts no archive holds, shown where the archive button is.
   *
   * The same line appears in Settings, but a warning is only useful next to the
   * thing that answers it. Settings explains what is protected; this is the
   * nudge at the moment of action (D-097).
   */
  const [archiveMark, setArchiveMark] = useState<Awaited<ReturnType<typeof readArchiveMark>> | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    readArchiveMark().then((m) => { if (alive) setArchiveMark(m); }).catch(() => { if (alive) setArchiveMark(null); });
    return () => { alive = false; };
  }, [receipts.length, busyExport]);


  /*
   * Which receipts the export covers.
   *
   * Every export used to take all of them while being NAMED for the current
   * year — so `taxtrail-2026.csv` could hold three years of receipts, and last
   * year's return could not be exported at all. Tyler asked for "export all, or
   * year to date, or an entire year"; the options are built from the years that
   * actually have receipts, so nobody is offered an empty 2027 in January.
   */
  const [range, setRange] = useState<ExportRange>(() => makeRange('all'));
  const rangeOptions = useMemo(() => {
    const opts: ExportRange[] = [makeRange('all'), makeRange('ytd')];
    for (const y of yearsPresent(receipts)) {
      // "Year to date" already covers the current year up to today; a whole-year
      // option for it as well would be two buttons that differ only in December.
      if (y !== new Date().getFullYear()) opts.push(makeRange('year', { year: y }));
    }
    return opts;
  }, [receipts]);

  // What the current range actually selects, so the button can say so before
  // the user taps it and so undated receipts are declared rather than dropped.
  const scoped = useMemo(() => filterByRange(receipts, range), [receipts, range]);


  /*
   * Over the chosen range, not every receipt. The range used to sit inside
   * Export, under totals that ignored it, so choosing 2025 changed the file
   * and not the figures above it (DESIGN_REVIEW_2026-11, item 11). It is at
   * the top now and applies to the whole page; "All" is the default, which is
   * what the totals always showed.
   */
  const stats = useMemo(() => {
    const byForm = new Map<string, Map<string, number>>();
    let bizTotal = 0, personalTotal = 0, taxBiz = 0, taxPersonal = 0;
    for (const r of scoped.receipts) {
      const allocs = allocationsOf(r);
      const tot = r.total || allocs.reduce((s, a) => s + a.amount, 0) || 1;
      // Same split the exports use, so summing the CSV's "Sales Tax Portion"
      // column gives exactly the figure shown here. Accumulating unrounded
      // shares would be defensible on its own, but it would disagree with the
      // file by a cent — and the CPA reconciling the two has no way to tell
      // which is right.
      const taxParts: (number | null)[] = P.splitSalesTax(
        r.salesTax,
        allocs.map((a) => Math.round((a.amount || 0) * 100)),
        Math.round(tot * 100)
      );
      allocs.forEach((a, ai) => {
        const form = C.taxFormOf(a.category);
        if (!byForm.has(form)) byForm.set(form, new Map());
        const m = byForm.get(form)!;
        m.set(a.category, (m.get(a.category) || 0) + a.amount);
        if (isBusiness(a.category)) bizTotal += a.amount; else personalTotal += a.amount;
        const portion = taxParts[ai];
        if (portion != null) {
          if (isBusiness(a.category)) taxBiz += portion; else taxPersonal += portion;
        }
      });
    }
    const formOrder = ['Schedule C', 'Schedule C Part III (COGS)', 'Form 8829 (Home Office)', 'Form 4562 (Depreciation)', 'Schedule A (Itemized)', 'Review needed', 'None (personal)'];
    const forms = [...byForm.entries()].sort((a, b) => {
      const ia = formOrder.indexOf(a[0]); const ib = formOrder.indexOf(b[0]);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });
    return { forms, bizTotal, personalTotal, taxBiz, taxPersonal };
  }, [scoped]);

  /*
   * "Know someone who does their own taxes?" (D-128). One quiet line under the
   * exports, after the first tax export that worked, and never again: it is
   * recorded as offered the moment it appears, and sharing from Settings
   * counts too. Not a dialog, so it never stands between the user and the
   * file they just made; the cross puts it away.
   */
  const [offerShare, setOfferShare] = useState(false);
  const maybeOfferShare = useCallback(async (key: string) => {
    if (!shouldOfferShare({ exportKey: key, succeeded: true, offered: await shareWasOffered() })) return;
    await markShareOffered();
    setOfferShare(true);
  }, []);

  const gated = async (name: string, fn: () => Promise<void>, needsPro: boolean) => {
    if (needsPro && !pro) {
      const unlocked = await presentPaywall();
      if (!unlocked) return;
      onChanged();
    }
    setBusyExport(name);
    let done = false;
    try { await fn(); done = true; }
    catch (e) { console.warn(e); Alert.alert('Export failed', String(e)); }
    finally { setBusyExport(null); }
    if (done) void maybeOfferShare(name);
  };

  const showHelp = useCallback((key: string) => {
    const h = EXPORT_HELP[key];
    if (h) Alert.alert(h.title, h.body);
  }, []);

  const rangeLabel = (r: ExportRange) => (r.kind === 'all' ? 'All' : r.kind === 'ytd' ? 'This year' : String(r.slug));
  const hasTax = stats.taxBiz > 0 || stats.taxPersonal > 0;
  // Numbered in the order they appear; Sales tax only shows when there is some.
  let nth = 0;
  const num = () => String(++nth).padStart(2, '0');

  // The archive nudge, next to the button that answers it (D-097). Silence is
  // correct when every receipt is already in an archive.
  const nudge = (() => {
    if (archiveMark === undefined) return null;
    const advice = BS.backupAdvice({
      createdAts: receipts.map((r) => r.createdAt).filter(Boolean),
      lastExportAt: archiveMark ? archiveMark.at : null,
      lastExportNewest: archiveMark ? archiveMark.newest : null,
    });
    if (advice.level !== 'never' && advice.level !== 'behind') return null;
    return BS.backupSummary(advice) || null;
  })();

  /*
   * Nothing in the range, or nothing at all: the export rows are off and this
   * says why, where they are. They used to run anyway and share a file with
   * headers and no rows (pre-launch review). Off rather than an Alert, so the
   * reason is in view before anybody taps, as Settings does for its lock.
   */
  const emptyNote = nothingToExport(receipts.length, scoped.receipts.length);

  const exportFns: Record<string, (r: ExportRange) => Promise<void>> = {
    csv: (r) => exportCSV(receipts, r),
    xlsx: (r) => exportXLSX(receipts, r),
    txf: (r) => exportTXF(receipts, r),
    qbo: (r) => exportQBO(receipts, r),
    archive: (r) => exportArchive(receipts, r),
  };

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 120 }}>
      <LedgerTitle>Summary</LedgerTitle>

      {/* Which receipts everything below covers: the totals and every export. */}
      <LedgerSegment
        label="Which receipts"
        options={rangeOptions.map((r) => [r.slug, rangeLabel(r)] as [string, string])}
        value={range.slug}
        onChange={(slug) => { const r = rangeOptions.find((o) => o.slug === slug); if (r) setRange(r); }}
      />
      <Footnote>
        {range.kind === 'all' ? '' : `${range.label} · `}{scoped.receipts.length} receipt{scoped.receipts.length === 1 ? '' : 's'}
        {scoped.undated.length > 0
          ? `. ${scoped.undated.length} undated receipt${scoped.undated.length === 1 ? '' : 's'} cannot be placed in a date range and ${scoped.undated.length === 1 ? 'is' : 'are'} left out. Choose All to include ${scoped.undated.length === 1 ? 'it' : 'them'}.`
          : '.'}
      </Footnote>

      <LedgerSection n={num()} title="Totals">
        <LedgerRow label="Business" value={money(stats.bizTotal)} valueTone="good" />
        <LedgerRow label="Personal" value={money(stats.personalTotal)} valueTone="normal" />
      </LedgerSection>

      {stats.forms.length > 0 && (
        <LedgerSection n={num()} title="By tax form">
          {stats.forms.map(([form, cats]) => (
            <View key={form}>
              {/* The words, not the export's key: "Personal, not deductible"
                  rather than "None (personal)" (labels.js). */}
              <Text style={s.formName}>{formHeading(form).toUpperCase()}</Text>
              {[...cats.entries()].sort((a, b) => b[1] - a[1]).map(([cat, amt]) => (
                <LedgerRow key={cat} label={cat} value={money(amt)} valueTone="normal" />
              ))}
            </View>
          ))}
        </LedgerSection>
      )}

      {hasTax && (
        <LedgerSection n={num()} title="Sales tax paid">
          <LedgerRow label="On business purchases" value={money(stats.taxBiz)} valueTone="normal" />
          <LedgerRow label="On personal purchases" sub="Schedule A, line 5a"
            value={money(stats.taxPersonal)} valueTone="normal" />
        </LedgerSection>
      )}

      <LedgerSection n={num()} title="Export">
        {nudge && !emptyNote && <Text style={s.nudge}>{nudge} The archive below is the copy you keep.</Text>}
        {emptyNote && <Text style={s.nudge}>{emptyNote}</Text>}
        {EXPORTS.map((x) => {
          const locked = x.pro && !pro;
          /*
           * The info button sits BESIDE the row, not inside it: a pressable row
           * is one element to VoiceOver, and a button inside it could not be
           * reached at all (r58 review). The pair shares one hairline.
           */
          return (
            <View key={x.key} style={s.exportLine}>
              <LedgerRow
                style={{ flex: 1, borderBottomWidth: 0 }}
                label={x.label}
                sub={x.sub}
                value={locked ? 'PRO' : undefined}
                mono={false}
                busy={busyExport === x.key}
                disabled={emptyNote != null || (busyExport != null && busyExport !== x.key)}
                onPress={() => gated(x.key, () => exportFns[x.key](range), x.pro)}
                accessibilityLabel={`Export ${x.label}. ${x.sub}${locked ? '. Pro' : ''}`}
              />
              <Pressable onPress={() => showHelp(x.key)} hitSlop={10} style={s.infoBtn}
                accessibilityRole="button" accessibilityLabel={`What is ${x.label}?`}>
                <Icon name="information-circle-outline" size={20} color={T.muted} />
              </Pressable>
            </View>
          );
        })}
        {offerShare && (
          <View style={s.tellLine}>
            <Pressable style={s.tellBody} onPress={() => { setOfferShare(false); void tellAFriend(); }}
              accessibilityRole="button"
              accessibilityLabel="Know someone who does their own taxes? Tell them about TaxTrail">
              <Text style={s.tellText}>
                Know someone who does their own taxes?{'\n'}
                <Text style={s.tellLink}>Tell them about TaxTrail</Text>
              </Text>
            </Pressable>
            <Pressable onPress={() => setOfferShare(false)} hitSlop={10} style={s.infoBtn}
              accessibilityRole="button" accessibilityLabel="Dismiss">
              <Icon name="close" size={18} color={T.muted} />
            </Pressable>
          </View>
        )}
        {!pro && (
          <LedgerRow label="Upgrade to TaxTrail Pro" tone="accent" chevron
            sub="Unlimited scans and every export"
            onPress={async () => { if (await presentPaywall()) onChanged(); }} />
        )}
      </LedgerSection>

      {/*
        The version stamp stays in the Summary footer. It is one of Tyler's
        standing rules ("the Expo app shows it in the Summary footer via
        version.ts"), and it silently drifted once already (D-039), so it is not
        a thing to relocate on a tidiness argument.

        Settings has a second copy, because that is where the tap-to-unlock
        gesture and the update check live. Both call versionStamp(), so they
        cannot disagree.
      */}
      <Text style={s.version}>{versionStamp()}</Text>
      <Text style={[s.version, { marginTop: 2 }]}>
        {pro ? 'Pro' : 'Free plan'} · {receipts.length} receipt{receipts.length === 1 ? '' : 's'}
      </Text>
    </ScrollView>
  );
}

const makeStyles = styled((T) => ({
  // A form's name over its categories, inside "By tax form".
  formName: { color: T.muted, fontSize: T.fs.xs, fontWeight: '700', letterSpacing: 0.8, marginTop: 16, marginBottom: 2 },
  /* Ink, not danger: this is information. An alarm every time somebody opens
     Summary would train them to ignore it. Not the accent either, which on
     this page means "tap me" and this line does nothing when tapped
     (pre-launch review). Bold, as Settings' "None yet" is, for a fact that
     wants attention. */
  nudge: { color: T.text, fontSize: T.fs.sm, lineHeight: T.lh.sm, fontWeight: '600', marginTop: 10, marginBottom: 2 },
  exportLine: { flexDirection: 'row', alignItems: 'center', gap: 4, borderBottomWidth: 1, borderBottomColor: T.line },
  infoBtn: { padding: 8 },
  // The one-time share line: secondary text with one link in it, ruled like
  // the export rows above it so it reads as part of the list, not a banner.
  tellLine: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 52, borderBottomWidth: 1, borderBottomColor: T.line },
  tellBody: { flex: 1, paddingVertical: 8 },
  tellText: { color: T.muted, fontSize: T.fs.sm, lineHeight: T.lh.sm },
  tellLink: { color: T.accent, fontWeight: '600' },
  version: { color: T.muted2, fontSize: T.fs.xs, textAlign: 'center', marginTop: 24, letterSpacing: 0.3, fontFamily: MONO },
}));
