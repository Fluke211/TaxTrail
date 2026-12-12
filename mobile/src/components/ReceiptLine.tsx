/*
 * One receipt as a ledger line: its photo, the merchant, the date and
 * category under it, and the amount on the right.
 *
 * The receipt list and Capture's Recent list drew the same receipt two ways,
 * one in regular weight with no photo, the other semibold with a thumbnail
 * (pre-launch review). Both use this now. A caller chooses how the date
 * reads, because the receipt list sits under month headings and Recent does
 * not, and whether the line is compact.
 */
import React from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import Icon from './Icon';
import { resolveImage } from '../lib/images';
import { money } from '../lib/receiptGroups';
import { allocationsOf } from '../lib/rows';
import { MONO, styled, useTheme } from '../lib/theme';
import type { Receipt } from '../lib/db';

export default function ReceiptLine({ receipt, dateText, spokenDate, onPress, compact = false }: {
  receipt: Receipt;
  /** The date as this list shows it ("Dec 3" under a month heading). */
  dateText: string;
  /** The same date for VoiceOver ("December 3, 2026"). */
  spokenDate: string;
  onPress: () => void;
  /*
   * Capture's Recent: the date and category on one line and a smaller photo,
   * so the row is no taller than the one it replaced and the page still fits
   * an iPhone 14 without scrolling (D-082, D-084). At full size the three rows
   * added 24 points to a page with 22 to spare. The receipt list keeps two
   * lines, because the category is the fact its rows are for (D-122).
   */
  compact?: boolean;
}) {
  const T = useTheme();
  const s = makeStyles(T);
  const allocs = allocationsOf(receipt);
  const refund = receipt.total < 0;
  const merchant = receipt.merchant || 'Unnamed receipt';
  // Branch on the RESOLVED path, not the stored one: a row can hold a path
  // this launch cannot open, and the placeholder is the honest answer to that.
  const thumb = resolveImage(receipt.thumbPath);
  return (
    <Pressable
      style={({ pressed }) => [s.row, compact && s.rowCompact, pressed && { opacity: 0.6 }]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${merchant}, ${refund ? 'refund ' : ''}${money(receipt.total)}, ${spokenDate}`}
    >
      {thumb
        ? <Image source={{ uri: thumb }} style={[s.thumb, compact && s.thumbCompact]} />
        : (
          <View style={[s.thumb, compact && s.thumbCompact, s.noPhoto]}>
            <Icon name="receipt-outline" size={compact ? 16 : 18} color={T.muted2} />
          </View>
        )}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={s.merchant} numberOfLines={1}>{merchant}</Text>
        <Text style={s.sub} numberOfLines={compact ? 1 : 2}>
          {refund ? 'Refund · ' : ''}{dateText} · {receipt.category}
          {allocs.length > 1 ? ` +${allocs.length - 1} split${allocs.length > 2 ? 's' : ''}` : ''}
        </Text>
      </View>
      <Text style={s.amount}>{money(receipt.total)}</Text>
    </Pressable>
  );
}

const makeStyles = styled((T) => ({
  // One ledger line per receipt: hairline under it, no card around it (D-113).
  row: {
    minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8,
    borderBottomWidth: 1, borderBottomColor: T.line,
  },
  rowCompact: { minHeight: 58 },
  // Receipt-shaped (taller than wide) and framed, like the editor's.
  thumb: { width: 38, height: 50, borderWidth: 1, borderColor: T.line, backgroundColor: T.bg2 },
  // The same shape, smaller.
  thumbCompact: { width: 32, height: 42 },
  noPhoto: { alignItems: 'center', justifyContent: 'center' },
  merchant: { color: T.text, fontSize: T.fs.body, fontWeight: '600' },
  sub: { color: T.muted2, fontSize: T.fs.sm, marginTop: 2 },
  amount: { color: T.text, fontFamily: MONO, fontSize: T.fs.md },
}));
