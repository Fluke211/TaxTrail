/*
 * The screen harness for tools/web-preview/run.sh: one screen per ?s= query,
 * with sample receipts (invented, nothing personal: the repo is public).
 * s = capture | review | receipts | summary | settings | picker | feedback |
 * paywall | lock, and pro=1 for Pro. Also: editor (a saved receipt open),
 * receipts-empty and summary-empty (no receipts at all), feedback-general (from
 * Settings), feedback-photo (a report with its photo), and review-auto (a
 * category the classifier chose on its own). WIDTH=375 HEIGHT=667 is an SE.
 */
import { registerRootComponent } from 'expo';
import React from 'react';
import { View } from 'react-native';
import { useTheme } from './src/lib/theme';
import ReceiptsScreen from './src/screens/ReceiptsScreen';
import SummaryScreen from './src/screens/SummaryScreen';
import CaptureScreen from './src/screens/CaptureScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { CategoryPicker } from './src/components/CategoryPicker';
import FeedbackComposer from './src/components/FeedbackComposer';
import { FallbackPaywall } from './src/components/FallbackPaywall';
import { LockScreen } from './src/components/LockScreen';
import { SC_DISPLAY } from './src/lib/rows';
const C = require('./src/lib/classifier.js');

const r = (id: number, merchant: string, date: string, total: number, category: string, salesTax: number | null, createdAt: string) => ({
  id, createdAt, merchant, date, total, category, scheduleC: '', notes: '', salesTax, taxRate: 0.04712,
  allocations: [], confidence: 'high', ocrText: '', imagePath: '', thumbPath: '', parsedSnapshot: null,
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

function Harness() {
  const T = useTheme();
  const q = new URLSearchParams((globalThis as any).location.search);
  const sc = q.get('s') || 'receipts';
  const pro = q.get('pro') === '1';
  let body: React.ReactNode = null;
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
  return <SafeAreaProvider><View style={{ flex: 1, backgroundColor: T.bg, height: '100%' as any }}>{body}</View></SafeAreaProvider>;
}
registerRootComponent(Harness);
