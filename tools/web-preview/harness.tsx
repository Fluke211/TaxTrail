/*
 * The screen harness for tools/web-preview/run.sh: one screen per ?s= query,
 * with sample receipts (invented, nothing personal: the repo is public).
 * s = capture | review | receipts | summary | settings, and pro=1 for Pro.
 */
import { registerRootComponent } from 'expo';
import React from 'react';
import { View } from 'react-native';
import { useTheme } from './src/lib/theme';
import ReceiptsScreen from './src/screens/ReceiptsScreen';
import SummaryScreen from './src/screens/SummaryScreen';
import CaptureScreen from './src/screens/CaptureScreen';
import SettingsScreen from './src/screens/SettingsScreen';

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
  if (sc === 'summary') body = <SummaryScreen receipts={receipts} pro={pro} onChanged={noop} />;
  if (sc === 'capture') body = <CaptureScreen receipts={receipts} pro={pro} onSaved={noop} onSeeAll={noop} onProChanged={noop} />;
  if (sc === 'review') body = <CaptureScreen receipts={receipts} pro={pro} onSaved={noop} onSeeAll={noop} onProChanged={noop} initialPending={pending} />;
  if (sc === 'settings') body = <SettingsScreen receipts={receipts} pro={pro} onChanged={noop} />;
  return <View style={{ flex: 1, backgroundColor: T.bg, height: '100%' as any }}>{body}</View>;
}
registerRootComponent(Harness);
