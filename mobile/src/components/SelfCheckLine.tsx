/*
 * One line under a receipt's amounts: does it add up? (D-114)
 *
 * Three looks, on purpose. "Check this" is bold, because in the measurements
 * it fired on every money mistake ever shipped and almost never on a correct
 * receipt. "Adds up" is quiet and green. "Not confirmed" is quieter still,
 * because a third of correct receipts land there and a line that cries wolf
 * gets ignored.
 *
 * The verdict is recomputed from the figures on screen, so correcting the
 * total re-checks it immediately.
 */
import React from 'react';
import { Text, type StyleProp, type TextStyle } from 'react-native';
import { styled, useTheme } from '../lib/theme';
import type { SelfCheckResult } from '../lib/selfCheck';

export default function SelfCheckLine({ result, style }: {
  result: SelfCheckResult | null;
  style?: StyleProp<TextStyle>;
}) {
  const T = useTheme();
  const s = makeStyles(T);
  if (!result) return null;
  if (result.tier === 'check') {
    return (
      <Text style={[s.line, s.check, style]} accessibilityRole="text">
        Check this: {result.message}
      </Text>
    );
  }
  return (
    <Text style={[s.line, result.tier === 'adds-up' ? s.good : s.quiet, style]} accessibilityRole="text">
      {result.message}
    </Text>
  );
}

const makeStyles = styled((T) => ({
  line: { fontSize: T.fs.sm, lineHeight: T.lh.sm, marginTop: 8 },
  check: { color: T.text, fontWeight: '700' },
  good: { color: T.good },
  quiet: { color: T.muted2 },
}));
