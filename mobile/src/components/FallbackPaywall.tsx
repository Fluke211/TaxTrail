// Compliant fallback paywall.
//
// The primary paywall is RevenueCat's remote-configured template. This shows
// only when that fails to load — but "only in an edge case" is not a defence at
// review time: if it renders for a reviewer, it is the paywall.
//
// Apple Guideline 3.1.2 requires any screen offering a subscription to state the
// title, length, and price of each period, disclose auto-renewal, and link to
// both a EULA and a privacy policy. The Alert this replaces had none of that.
import React from 'react';
import { Linking, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { styled, useTheme } from '../lib/theme';
import { LedgerButton, LedgerRow, LedgerSection, LedgerTitle } from './Ledger';

// Apple's standard EULA, which applies unless a custom one is supplied in
// App Store Connect. Linking to it satisfies the "terms of use" requirement.
const EULA_URL = 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';
const PRIVACY_URL = 'https://taxtrail.app/privacy';

export interface PaywallPackage {
  id: string;
  title: string;
  priceString: string;
  /** e.g. "per month", "per year", "one-time" */
  periodLabel: string;
  /** e.g. "7-day free trial, then" */
  introLabel?: string;
  autoRenewing: boolean;
}

interface Props {
  visible: boolean;
  packages: PaywallPackage[];
  onPurchase: (id: string) => void;
  onRestore: () => void;
  onClose: () => void;
}

export function FallbackPaywall({ visible, packages, onPurchase, onRestore, onClose }: Props) {
  const T = useTheme();
  const s = makeStyles(T);
  const anyAutoRenewing = packages.some((p) => p.autoRenewing);
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={s.sheet}>
        <ScrollView contentContainerStyle={[s.body, { paddingTop: insets.top + 12 }]}>
          <LedgerTitle>TaxTrail Pro</LedgerTitle>
          <Text style={s.sub}>
            Unlimited scans, plus Excel, TXF and QuickBooks exports. Everything
            still stays on your device.
          </Text>

          {/* Each plan is a ledger line: the price on the right, and the full
              terms (trial, then price per period) spelled out under the name,
              so nothing about what is charged is left to the figure alone. */}
          <LedgerSection title="Choose a plan">
            {packages.map((p) => (
              <LedgerRow
                key={p.id}
                label={p.title}
                sub={`${p.introLabel ? `${p.introLabel} ` : ''}${p.priceString} ${p.periodLabel}`}
                value={p.priceString}
                valueTone="normal"
                chevron
                onPress={() => onPurchase(p.id)}
                accessibilityLabel={`${p.title}, ${p.introLabel ? `${p.introLabel} ` : ''}${p.priceString} ${p.periodLabel}`}
              />
            ))}
          </LedgerSection>

          {/* Required disclosure — must be visible on the offer screen itself. */}
          {anyAutoRenewing && (
            <Text style={s.legal}>
              Subscriptions renew automatically unless auto-renew is turned off at
              least 24 hours before the end of the current period. Your account is
              charged for renewal within 24 hours of the end of the current period.
              Manage or cancel in your Apple Account settings after purchase. Any unused
              portion of a free trial is forfeited when a subscription is purchased.
              The lifetime option is a one-time purchase and does not renew.
            </Text>
          )}

          <View style={s.links}>
            <Pressable onPress={() => Linking.openURL(EULA_URL)} hitSlop={10}>
              <Text style={s.link}>Terms of Use</Text>
            </Pressable>
            <Text style={s.dot}>·</Text>
            <Pressable onPress={() => Linking.openURL(PRIVACY_URL)} hitSlop={10}>
              <Text style={s.link}>Privacy Policy</Text>
            </Pressable>
          </View>
          {/* On its own line: at 390 pt the three links wrapped, leaving a
              stray dot and Restore alone below (pre-launch review). */}
          <Pressable onPress={onRestore} style={s.restore} accessibilityRole="button">
            <Text style={s.link}>Restore purchases</Text>
          </Pressable>

          <LedgerButton label="Not now" kind="secondary" onPress={onClose} style={{ marginTop: 26 }} />
        </ScrollView>
      </View>
    </Modal>
  );
}

const makeStyles = styled((T) => ({
  sheet: { flex: 1, backgroundColor: T.bg },
  body: { paddingHorizontal: 20, paddingBottom: 40 },
  sub: { color: T.muted, fontSize: T.fs.body, marginTop: 4, lineHeight: T.lh.body },
  legal: { color: T.muted2, fontSize: T.fs.xs, lineHeight: T.lh.xs, marginTop: 16 },
  restore: { alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
  links: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', marginTop: 20, gap: 8 },
  link: { color: T.accent, fontSize: T.fs.md },
  dot: { color: T.muted2, fontSize: T.fs.md },
}));
