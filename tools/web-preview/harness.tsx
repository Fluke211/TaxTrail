/*
 * The screen harness for tools/web-preview/run.sh: one screen per ?s= query,
 * with sample receipts (invented, nothing personal: the repo is public).
 * s = capture | review | receipts | summary | settings | picker | feedback |
 * paywall | lock, and pro=1 for Pro. Also: editor (a saved receipt open),
 * receipts-empty and summary-empty (no receipts at all), feedback-general (from
 * Settings), feedback-photo (a report with its photo), and review-auto (a
 * category the classifier chose on its own). WIDTH=375 HEIGHT=667 is an SE.
 *
 * STORE CAPTURES (D-126): the store-* screens are the App Store slides'
 * captures, drawn the way an iPhone 14 screenshot looks rather than as a bare
 * layout check. Each one wraps the screen in a copy of App.tsx's header and tab
 * bar, gives it the iPhone 14 safe area (47 pt top, 34 pt bottom) so the sheets
 * pad themselves as they do on the phone, and lays an iOS status bar reading
 * 9:41 over the top. Their receipts are an invented Austin business with
 * invented merchants (no real brand appears on a store slide), and two of them
 * carry a "scan" from ./receipts. store-review is not typed in: it is what
 * the app's own parser makes of the receipt's text, so slide 1 shows the
 * parser's real output. Take them at SCALE=3 HEIGHT=844:
 *
 *   SCALE=3 HEIGHT=844 SCREENS=store-review,store-capture,store-picker,store-summary,store-export,store-split \
 *     tools/web-preview/run.sh dir
 *
 * store-capture | store-review | store-picker | store-summary | store-export
 * (Summary scrolled to its exports) | store-split (a split receipt open) |
 * store-receipts.
 */
import { registerRootComponent } from 'expo';
import React, { useEffect } from 'react';
import { Pressable, Text, View } from 'react-native';
import { MONO, useTheme } from './src/lib/theme';
import ReceiptsScreen from './src/screens/ReceiptsScreen';
import SummaryScreen from './src/screens/SummaryScreen';
import CaptureScreen from './src/screens/CaptureScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import { SafeAreaInsetsContext, SafeAreaProvider } from 'react-native-safe-area-context';
import { CategoryPicker } from './src/components/CategoryPicker';
import FeedbackComposer from './src/components/FeedbackComposer';
import { FallbackPaywall } from './src/components/FallbackPaywall';
import { LockScreen } from './src/components/LockScreen';
import Icon from './src/components/Icon';
import { SC_BY_NAME, SC_DISPLAY } from './src/lib/rows';
const C = require('./src/lib/classifier.js');
const RC = require('./src/lib/recategorize.js');
const RS = require('./src/lib/rateSource.js');

const r = (id: number, merchant: string, date: string, total: number, category: string, salesTax: number | null, createdAt: string) => ({
  id, createdAt, merchant, date, total, category, scheduleC: '', notes: '', salesTax, taxRate: 0.04712,
  allocations: [] as any[], confidence: 'high', ocrText: '', imagePath: '' as string | null, thumbPath: '' as string | null, parsedSnapshot: null,
});
const receipts: any[] = [
  r(9, 'Costco Wholesale', '2026-12-03', 132.23, 'Supplies & Materials', 5.82, '2026-12-03T10:00:00Z'),
  r(8, 'Home Depot', '2026-12-01', 75.29, 'Repairs & Maintenance', 3.39, '2026-12-02T10:00:00Z'),
  r(7, 'AutoZone', '2026-11-28', -28.88, 'Car & Truck / Fuel', -1.36, '2026-11-29T10:00:00Z'),
  r(6, 'Bell St. Landing Restaurant and Bar', '2026-11-14', 64.10, 'Business Meals', 2.88, '2026-11-15T10:00:00Z'),
  r(5, 'Safeway', '2026-10-02', 48.42, 'Personal (non-deductible)', 1.10, '2026-10-02T10:00:00Z'),
  r(4, 'Starbucks', '2025-08-12', 6.45, 'Business Meals', 0.29, '2025-08-12T10:00:00Z'),
];
const pending = {
  imagePath: '', thumbPath: '', ocrText: 'COSTCO WHOLESALE\nSUBTOTAL 126.41\nTAX 5.82\n**** TOTAL 132.41\nAMOUNT: $132.23',
  merchant: 'Costco Wholesale', date: '2026-12-03', total: '132.41', salesTax: '5.82', taxRate: 0.04712,
  rateSource: 'printed on receipt', category: 'Supplies & Materials', confidence: 'high', merchantRemembered: true,
  offeredMerchant: 'Costco Wholesale', parsedMerchant: 'COSTCO WHOLESALE', refund: false, city: 'Honolulu',
  subtotal: 126.41, offeredTotal: 132.41, totalFromStore: false, parsedSnapshot: '{}',
};
const noop = () => {};

/* ---------------------------------------------------------------------------
 * The store captures' receipts: one invented Austin business, 2026.
 * Sales tax is backed out of each total at Austin's 8.25%; fuel, phone bills,
 * software, fees, lodging and the donation carry none, as on real receipts.
 * ------------------------------------------------------------------------- */
const AUSTIN = 0.0825;
const cents = (n: number) => Math.round(n * 100) / 100;
let nextId = 100;
function s(merchant: string, category: string, taxed: boolean, rows: [string, number][]) {
  return rows.map(([date, total]) => ({
    ...r(nextId++, merchant, date, total, category, taxed ? cents(total - total / (1 + AUSTIN)) : null, `${date}T18:00:00Z`),
    scheduleC: SC_BY_NAME[category] || '', taxRate: taxed ? AUSTIN : null,
  }));
}
const JUNIPER = `JUNIPER HARDWARE & LUMBER
1420 W Main St
Austin, TX 78701
(512) 555-0142
12/21/2026  10:42 AM
2X4X8 STUD   6 @ 4.28    25.68
DRYWALL SCREWS 1LB        9.97
WOOD GLUE 16OZ            6.48
SANDPAPER ASST 5PK        7.29
SUBTOTAL                 49.42
SALES TAX 8.25%           4.08
TOTAL                    53.50
VISA                     53.50
THANK YOU FOR SHOPPING LOCAL`;
const WHOLESALE = `HILL COUNTRY WHOLESALE CLUB
8800 Research Blvd
Austin, TX 78758
12/19/2026  4:17 PM
SHOP TOWELS 12PK         21.49
CLEANING WIPES 3PK       18.99
CONTRACTOR BAGS 50CT     17.92
COPY PAPER 5 REAM        24.99
BATH TOWEL SET           31.75
SUBTOTAL                115.14
SALES TAX 8.25%           9.50
TOTAL                   124.64
VISA                    124.64
ITEMS SOLD 5`;
// The split as the review form's "Add split" builds it (CaptureScreen
// addSplit): each part's tax at the receipt's rate, the part's amount with it.
const split = (category: string, base: number) => ({
  category, scheduleC: SC_BY_NAME[category] || '', base, tax: cents(base * AUSTIN), amount: cents(base * (1 + AUSTIN)),
});
const SPLIT_ID = 99;
const storeReceipts: any[] = [
  {
    ...r(SPLIT_ID, 'Hill Country Wholesale Club', '2026-12-19', 124.64, 'Supplies & Materials', 9.50, '2026-12-19T22:17:00Z'),
    scheduleC: SC_BY_NAME['Supplies & Materials'], taxRate: AUSTIN, ocrText: WHOLESALE,
    imagePath: 'receipts/wholesale.svg', thumbPath: 'receipts/wholesale.svg',
    allocations: [split('Supplies & Materials', 58.40), split('Office Supplies', 24.99), split('Personal (non-deductible)', 31.75)],
  },
  { ...s('Bluebonnet Cafe', 'Business Meals', true, [['2026-12-18', 42.44]])[0], thumbPath: 'receipts/cafe.svg' },
  { ...s('Capitol Fuel Stop', 'Car & Truck / Fuel', false, [['2026-12-17', 40.92]])[0], thumbPath: 'receipts/fuel.svg' },
  ...s('Juniper Hardware & Lumber', 'Supplies & Materials', true, [
    ['2026-01-14', 86.40], ['2026-02-09', 142.75], ['2026-03-22', 63.18], ['2026-05-06', 218.90],
    ['2026-07-15', 97.33], ['2026-09-03', 154.60], ['2026-10-27', 71.24], ['2026-11-30', -18.94]]),
  ...s('Riverbend Paint Supply', 'Supplies & Materials', true, [['2026-04-18', 186.45], ['2026-08-21', 129.90]]),
  ...s('Parkside Office Supply', 'Office Supplies', true, [['2026-01-05', 48.70], ['2026-04-02', 36.15], ['2026-06-19', 92.40], ['2026-10-08', 27.85]]),
  ...s('Bluebonnet Cafe', 'Business Meals', true, [['2026-02-12', 38.40], ['2026-05-20', 54.10], ['2026-08-08', 41.75], ['2026-11-13', 62.30]]),
  ...s('Lamar Street Diner', 'Business Meals', true, [['2026-03-03', 29.80], ['2026-06-25', 47.15], ['2026-09-17', 33.60]]),
  ...s('Capitol Fuel Stop', 'Car & Truck / Fuel', false, [['2026-01-20', 44.10], ['2026-02-24', 39.75], ['2026-04-11', 48.20],
    ['2026-06-02', 51.30], ['2026-07-28', 46.85], ['2026-09-12', 43.90], ['2026-11-05', 47.60]]),
  ...s('Lone Oak Wireless', 'Utilities & Phone', false, [['2026-01-08', 68.40], ['2026-02-08', 68.40], ['2026-03-08', 68.40],
    ['2026-04-08', 68.40], ['2026-05-08', 68.40], ['2026-06-08', 68.40], ['2026-07-08', 71.15], ['2026-08-08', 71.15],
    ['2026-09-08', 71.15], ['2026-10-08', 71.15], ['2026-11-08', 71.15], ['2026-12-08', 71.15]]),
  ...s('Northwind Hosting', 'Software & Subscriptions', false, [['2026-03-01', 168.00]]),
  ...s('Formwell Invoicing', 'Software & Subscriptions', false, [['2026-01-10', 120.00]]),
  ...s('Eastside Print & Sign', 'Advertising & Marketing', true, [['2026-03-15', 245.00], ['2026-09-25', 180.50]]),
  ...s('Congress Ave Pack & Ship', 'Shipping & Postage', true, [['2026-02-28', 18.45], ['2026-06-11', 26.90], ['2026-10-19', 31.20]]),
  ...s('Moreno & Associates', 'Professional Services', false, [['2026-04-10', 450.00]]),
  ...s('Westlake Tool Repair', 'Repairs & Maintenance', true, [['2026-05-28', 88.00]]),
  ...s('Riverwalk Inn', 'Travel & Lodging', false, [['2026-07-09', 318.60]]),
  ...s('Barton Creek Electronics', 'Depreciation / Equipment', true, [['2026-08-14', 1406.17]]),
  ...s('Sunset Market', 'Personal (non-deductible)', false, [['2026-03-07', 64.20], ['2026-07-02', 48.95]]),
  ...s('Eastside Food Bank', 'Charitable Donation', false, [['2026-11-28', 100.00]]),
];

/* A user who has made an archive, so Summary's export rows are not headed by
   the "no archive made yet" nudge: the slide is about the exports. The mark
   is in localStorage, where AsyncStorage keeps it on the web. */
if ((new URLSearchParams((globalThis as any).location.search).get('s') || '').startsWith('store-')) {
  try {
    (globalThis as any).localStorage.setItem('rs.archiveMark.v1',
      JSON.stringify({ at: '2026-12-20T20:00:00Z', newest: '2026-12-19T22:17:00Z', count: storeReceipts.length }));
  } catch {}
}

/* What the app's own scan pipeline makes of the slide-1 receipt (CaptureScreen,
   after OCR), with no memory of the store: a first scan. */
function scanned(text: string, imagePath: string) {
  const parsed = C.parseReceipt(text);
  const resolved = RC.resolveCategory(parsed, null, (name: string) => C.classify(text, name));
  const { taxRate, rateSource } = RS.pickRate(parsed, null);
  return {
    imagePath, thumbPath: imagePath, ocrText: text,
    merchant: parsed.merchant || '', date: parsed.date,
    total: parsed.total != null ? Math.abs(parsed.total).toFixed(2) : '',
    salesTax: parsed.taxTotal ? Math.abs(parsed.taxTotal).toFixed(2) : '',
    taxRate, rateSource, category: resolved.category, confidence: resolved.confidence,
    merchantRemembered: false, offeredMerchant: parsed.merchant || '', parsedMerchant: parsed.merchant || '',
    refund: false, city: parsed.city, subtotal: parsed.subtotal ?? null,
    offeredTotal: parsed.total ?? null, totalFromStore: false, parsedSnapshot: '{}',
  };
}

/* App.tsx's header and tab bar, copied (App.tsx renders them inside Root,
   which needs the database and purchases). Keep in step with App.tsx. */
type Tab = 'capture' | 'receipts' | 'summary' | 'settings';
function AppChrome({ tab, children }: { tab: Tab; children: React.ReactNode }) {
  const T = useTheme();
  const top = 47, bottom = 34;
  return (
    <View style={{ flex: 1, backgroundColor: T.bg, paddingTop: top }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, borderBottomColor: T.line, borderBottomWidth: 1 }}>
        <Text style={{ color: T.text, fontSize: 22, fontWeight: '700', letterSpacing: -0.4 }}>
          Tax<Text style={{ color: T.accent }}>Trail</Text>
        </Text>
        <Pressable style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: T.card, borderColor: T.line, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 5, minHeight: 30 }}>
          <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: T.good }} />
          <Text style={{ color: T.muted, fontSize: T.fs.xs, fontWeight: '600', letterSpacing: 0.6, fontFamily: MONO }}>ON-DEVICE</Text>
        </Pressable>
      </View>
      <View style={{ flex: 1 }}>{children}</View>
      <View style={{ flexDirection: 'row', borderTopColor: T.line, borderTopWidth: 1, backgroundColor: T.bg2, paddingTop: 8, paddingBottom: Math.max(bottom, 10) }}>
        {([['capture', 'camera', 'Capture'], ['receipts', 'receipt', 'Receipts'], ['summary', 'stats-chart', 'Summary'], ['settings', 'settings', 'Settings']] as [Tab, any, string][])
          .map(([key, icon, label]) => {
            const active = tab === key;
            return (
              <View key={key} style={{ flex: 1, alignItems: 'center', gap: 2 }}>
                <Icon name={active ? icon : `${icon}-outline`} size={23} color={active ? T.accent : T.muted2} />
                <Text style={{ color: active ? T.accent : T.muted2, fontSize: T.fs.xs, fontWeight: '600' }}>{label}</Text>
              </View>
            );
          })}
      </View>
    </View>
  );
}

/* The iOS status bar a screenshot carries, over everything (the sheets are
   portals, so it cannot live in the React tree), and no browser focus rings or
   scrollbars, which iOS does not draw. */
function useIosFrame(scheme: 'light' | 'dark', on: boolean) {
  useEffect(() => {
    if (!on) return;
    const d = (globalThis as any).document;
    const ink = scheme === 'light' ? '#000' : '#fff';
    const css = d.createElement('style');
    css.textContent = '*:focus,*:focus-visible{outline:none!important}::-webkit-scrollbar{display:none}*{scrollbar-width:none}';
    d.head.appendChild(css);
    const bar = d.createElement('div');
    bar.style.cssText = `position:fixed;top:0;left:0;right:0;height:47px;z-index:2147483647;pointer-events:none;color:${ink};font-family:Inter,-apple-system,system-ui,sans-serif`;
    bar.innerHTML = `<span style="position:absolute;left:0;width:112px;top:14px;text-align:center;font-size:17px;font-weight:600;letter-spacing:-0.3px">9:41</span>`
      + `<svg style="position:absolute;right:24px;top:19px" width="68" height="12" viewBox="0 0 68 12" fill="${ink}">`
      + '<rect x="0" y="7.5" width="3" height="4.5" rx="1"/><rect x="4.5" y="5" width="3" height="7" rx="1"/>'
      + '<rect x="9" y="2.5" width="3" height="9.5" rx="1"/><rect x="13.5" y="0" width="3" height="12" rx="1"/>'
      + `<path d="M28.5 2.2c2.9 0 5.5 1.1 7.5 2.9l1.3-1.4C35 1.6 31.9.3 28.5.3S22 1.6 19.7 3.7L21 5.1c2-1.8 4.6-2.9 7.5-2.9z"/>`
      + `<path d="M28.5 5.9c1.9 0 3.6.7 4.9 1.9l1.3-1.4c-1.6-1.5-3.8-2.4-6.2-2.4s-4.6.9-6.2 2.4l1.3 1.4c1.3-1.2 3-1.9 4.9-1.9z"/>`
      + `<path d="M28.5 9.5c.8 0 1.6.3 2.2.9l-2.2 2.3-2.2-2.3c.6-.6 1.4-.9 2.2-.9z"/>`
      + `<rect x="41.5" y="0.5" width="23" height="11" rx="3.2" fill="none" stroke="${ink}" stroke-opacity="0.4"/>`
      + '<rect x="43.5" y="2.5" width="19" height="7" rx="1.8"/><path d="M66 4v4c.8-.3 1.3-1 1.3-2s-.5-1.7-1.3-2z" fill-opacity="0.4"/>'
      + '</svg>';
    d.body.appendChild(bar);
    return () => { css.remove(); bar.remove(); };
  }, [scheme, on]);
}

/* Scroll the page so the element reading `text` sits `y` points from the top,
   as a thumb would leave it. Finds the scroller by walking up from the text,
   so it works inside a sheet as well as on a tab. */
function useScrollTo(target: [string, number] | null) {
  useEffect(() => {
    if (!target) return;
    const [text, y] = target;
    const t = setTimeout(() => {
      const d = (globalThis as any).document;
      // Any element: a numbered section's title is an <h1>. The last match is
      // the deepest, since a parent precedes its children in document order.
      const all = [...d.querySelectorAll('*')].filter((e: any) => e.textContent.trim().toLowerCase() === text.toLowerCase());
      const el: any = all[all.length - 1];
      if (!el) return;
      let sc = el.parentElement;
      while (sc && !(sc.scrollHeight > sc.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(sc).overflowY))) sc = sc.parentElement;
      if (sc) sc.scrollTop += el.getBoundingClientRect().top - y;
    }, 600);
    return () => clearTimeout(t);
  }, [target && target[0], target && target[1]]);
}

function Harness() {
  const T = useTheme();
  const q = new URLSearchParams((globalThis as any).location.search);
  const sc = q.get('s') || 'receipts';
  const pro = q.get('pro') === '1';
  const store = sc.startsWith('store-');
  useIosFrame(T.scheme, store);
  let body: React.ReactNode = null;
  let tab: Tab | null = null;
  let scrollTo: [string, number] | null = null;
  if (sc === 'receipts') body = <ReceiptsScreen receipts={receipts} onChanged={noop} />;
  if (sc === 'receipts-empty') body = <ReceiptsScreen receipts={[]} onChanged={noop} onCapture={noop} />;
  if (sc === 'editor') body = <ReceiptsScreen receipts={receipts} onChanged={noop} openId={9} onOpened={noop} />;
  if (sc === 'summary') body = <SummaryScreen receipts={receipts} pro={pro} onChanged={noop} />;
  if (sc === 'summary-empty') body = <SummaryScreen receipts={[]} pro={pro} onChanged={noop} />;
  if (sc === 'capture') body = <CaptureScreen receipts={receipts} pro={pro} onSaved={noop} onSeeAll={noop} onProChanged={noop} />;
  if (sc === 'review') body = <CaptureScreen receipts={receipts} pro={pro} onSaved={noop} onSeeAll={noop} onProChanged={noop} initialPending={pending} />;
  // Not remembered, a rate worked out from the receipt, and General
  // Merchandise: the lines a first scan most often shows.
  if (sc === 'review-auto') body = <CaptureScreen receipts={receipts} pro={pro} onSaved={noop} onSeeAll={noop} onProChanged={noop}
    initialPending={{ ...pending, merchantRemembered: false, rateSource: 'derived from receipt', category: 'General Merchandise', confidence: 'low' }} />;
  if (sc === 'settings') body = <SettingsScreen receipts={receipts} pro={pro} onChanged={noop} />;
  if (sc === 'picker') body = <CategoryPicker visible categories={C.CATEGORIES.map((c: any) => c.name)}
    lineFor={SC_DISPLAY} selected="Supplies & Materials" onSelect={noop} onClose={noop} />;
  if (sc === 'feedback') body = <FeedbackComposer visible receipts={receipts.slice(0, 1)} kind="scan" onClose={noop} />;
  if (sc === 'feedback-general') body = <FeedbackComposer visible receipts={receipts} kind="general" onClose={noop} />;
  if (sc === 'feedback-photo') body = <FeedbackComposer visible receipts={[{ ...receipts[0], imagePath: 'receipts/sample.jpg' }]} kind="scan" onClose={noop} />;
  if (sc === 'paywall') body = <FallbackPaywall visible onPurchase={noop} onRestore={noop} onClose={noop} packages={[
    { id: 'annual', title: 'Pro Annual', priceString: '$39.99', periodLabel: 'per year', introLabel: '7-day free trial, then', autoRenewing: true },
    { id: 'monthly', title: 'Pro Monthly', priceString: '$6.99', periodLabel: 'per month', autoRenewing: true },
    { id: 'lifetime', title: 'Pro Lifetime', priceString: '$99.99', periodLabel: 'one-time', autoRenewing: false },
  ]} />;
  if (sc === 'lock') body = <LockScreen onUnlock={noop} busy={false} />;

  // The App Store slides' captures (D-126). See the note at the top.
  if (sc === 'store-capture') { tab = 'capture'; body = <CaptureScreen receipts={storeReceipts} pro={pro} onSaved={noop} onSeeAll={noop} onProChanged={noop} />; }
  if (sc === 'store-review') {
    tab = 'capture'; scrollTo = [q.get('at') || 'Tax category', Number(q.get('y') || 640)];
    body = <CaptureScreen receipts={storeReceipts} pro={pro} onSaved={noop} onSeeAll={noop} onProChanged={noop}
      initialPending={scanned(JUNIPER, 'receipts/juniper.svg')} />;
  }
  if (sc === 'store-picker') body = <CategoryPicker visible categories={C.CATEGORIES.map((c: any) => c.name)}
    lineFor={SC_DISPLAY} selected="Supplies & Materials" onSelect={noop} onClose={noop} />;
  if (sc === 'store-receipts') { tab = 'receipts'; body = <ReceiptsScreen receipts={storeReceipts} onChanged={noop} />; }
  if (sc === 'store-summary') { tab = 'summary'; body = <SummaryScreen receipts={storeReceipts} pro={pro} onChanged={noop} />; }
  if (sc === 'store-export') {
    tab = 'summary'; scrollTo = [q.get('at') || 'Export', Number(q.get('y') || 350)];
    body = <SummaryScreen receipts={storeReceipts} pro={pro} onChanged={noop} />;
  }
  if (sc === 'store-split') {
    tab = 'receipts'; scrollTo = [q.get('at') || 'Amounts', Number(q.get('y') || 118)];
    body = <ReceiptsScreen receipts={storeReceipts} onChanged={noop} openId={SPLIT_ID} onOpened={noop} />;
  }
  useScrollTo(scrollTo);

  const inner = tab ? <AppChrome tab={tab}>{body}</AppChrome> : body;
  const page = <View style={{ flex: 1, backgroundColor: T.bg, height: '100%' as any }}>{inner}</View>;
  return (
    <SafeAreaProvider>
      {store
        ? <SafeAreaInsetsContext.Provider value={{ top: 47, bottom: 34, left: 0, right: 0 }}>{page}</SafeAreaInsetsContext.Provider>
        : page}
    </SafeAreaProvider>
  );
}
registerRootComponent(Harness);
