/*
 * One line under a receipt's amounts, shown ONLY when the receipt contradicts
 * a figure or one is missing: "Check this: ..." with the figure and why
 * (D-114, D-115).
 *
 * It never says a receipt adds up. Two independent reviews broke that claim,
 * fourteen ways in the second round alone: a wrong total can look consistent
 * in more ways than rules written against forty receipts can foresee, and an
 * app that vouches for a wrong number on a tax record does more harm than one
 * that says nothing. A missed warning leaves the user exactly where the app
 * was before this line existed. So the positive verdicts stay inside
 * selfCheck.js, where the OCR bench can measure them on receipts they were
 * never written against, and come back to the screen only if those numbers
 * earn it.
 *
 * Recomputed from the figures on screen, so correcting the total clears it.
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
  if (!result || result.tier !== 'check') return null;
  return (
    <Text style={[s.line, style]} accessibilityRole="text">
      Check this: {result.message}
    </Text>
  );
}

const makeStyles = styled((T) => ({
  line: { color: T.text, fontWeight: '700', fontSize: T.fs.sm, lineHeight: T.lh.sm, marginTop: 8 },
}));
