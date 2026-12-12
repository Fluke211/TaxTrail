/*
 * "Tax rate: 4.712% (printed on receipt)  Change", and the editor behind it.
 *
 * One component for both places a rate is corrected (D-112): the review screen
 * after a scan, and a saved receipt's edit screen. It started on the review
 * screen only, and the first thing Tyler did was look for it on a saved
 * receipt, so it lives in both and cannot drift between them.
 *
 * The rules (what a typed rate means, what is refused, what will be
 * remembered) are in rateSource.js and unit-tested; this file is only the UI.
 */
import React, { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { MONO, styled, useTheme } from '../lib/theme';
import Icon from './Icon';
import { MAX_LEARNABLE_RATE } from '../lib/memory';
const RS = require('../lib/rateSource.js');

export default function TaxRateLine({ rate, source, city, onChange, resetKey, trailing, layout = 'hint', pendingRef }: {
  rate: number | null;
  /** One of rateSource.js's labels, shown in brackets. */
  source: string;
  /** The city a typed rate would be remembered for, if any. */
  city: string | null;
  onChange: (rate: number) => void;
  /** Closes the editor when it changes, e.g. a different receipt. */
  resetKey?: string | number | null;
  /** Drawn at the right end of the line (the review screen's Refund toggle). */
  trailing?: React.ReactNode;
  /** 'hint': one line of small text (the review screen). 'row': a ledger
   *  line, "Tax rate" with its source underneath and the figure on the right
   *  (a saved receipt, D-113). */
  layout?: 'hint' | 'row';
  /*
   * Set by this component to a function the parent's Save calls first. It
   * applies a rate that was typed but not confirmed with Use, and returns
   * { ok: false } (showing the reason) when the text cannot be a rate. Without
   * it a Save tapped with the box still open dropped the typed rate (D-113).
   */
  pendingRef?: MutableRefObject<(() => { ok: boolean; rate?: number; error?: string }) | null>;
}) {
  const T = useTheme();
  const s = makeStyles(T);
  // `null` means the editor is closed.
  const [text, setText] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  // What open() filled in. Save leaves an untouched box alone (rateAtSave).
  const openedWith = useRef<string | null>(null);

  useEffect(() => { setText(null); setErr(null); }, [resetKey]);

  const shown = rate != null && (rate > 0 || source === RS.ENTERED) ? RS.formatRate(rate) : 'unknown';

  const open = useCallback(() => {
    setErr(null);
    const filled = rate != null ? RS.formatRate(rate).replace(/%$/, '') : '';
    openedWith.current = filled;
    setText(filled);
  }, [rate]);
  const close = useCallback(() => { setText(null); setErr(null); }, []);
  const apply = useCallback(() => {
    const r = RS.parseRateInput(text);
    if (r.error) { setErr(r.error); return; }
    if (r.rate === null) { close(); return; }
    onChange(r.rate);
    close();
  }, [text, onChange, close]);

  if (pendingRef) {
    pendingRef.current = () => {
      const r = RS.rateAtSave(text, openedWith.current);
      if (r.error) { setErr(r.error); return { ok: false, error: r.error }; }
      if (!r.apply) { if (text != null) close(); return { ok: true }; }
      onChange(r.rate);
      close();
      return { ok: true, rate: r.rate };
    };
  }

  // The words for where the rate came from (rateSource.sourceText): "Worked
  // out from the tax and subtotal", not "Derived from receipt".
  const sourceLine = RS.sourceText(source);
  const head = layout === 'row' ? (
    <Pressable
      style={({ pressed }) => [s.ledgerRow, pressed && { opacity: 0.6 }]}
      onPress={text == null ? open : close}
      accessibilityRole="button"
      accessibilityLabel={`Tax rate ${shown}, ${sourceLine}. ${text == null ? 'Change it.' : 'Cancel.'}`}
    >
      <View style={{ flex: 1 }}>
        <Text style={s.ledgerLabel}>Tax rate</Text>
        <Text style={s.ledgerSub}>{sourceLine}</Text>
      </View>
      <Text style={s.ledgerValue}>{shown}</Text>
      <Icon name={text == null ? 'chevron-forward' : 'chevron-down'} size={16} color={T.muted2} />
    </Pressable>
  ) : null;

  return (
    <View>
      {head}
      {layout === 'hint' && <View style={s.row}>
        {/* The whole line is the target, not one small word. */}
        <Pressable
          style={{ flex: 1 }}
          onPress={text == null ? open : close}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={`Tax rate ${shown}, ${sourceLine}. ${text == null ? 'Change it.' : 'Cancel.'}`}
        >
          <Text style={s.hint} numberOfLines={2}>
            Tax rate: {shown} ({sourceLine.toLowerCase()}){'  '}
            <Text style={s.link}>{text == null ? 'Change' : 'Cancel'}</Text>
          </Text>
        </Pressable>
        {trailing}
      </View>}
      {text != null && (
        <View style={s.box}>
          <View style={s.editRow}>
            <TextInput
              style={[s.input, { flex: 1 }, err ? s.inputBad : null]}
              value={text}
              onChangeText={(v) => { setText(v); setErr(null); }}
              keyboardType="decimal-pad"
              autoFocus
              placeholder="4.712"
              placeholderTextColor={T.muted2}
              returnKeyType="done"
              onSubmitEditing={apply}
              accessibilityLabel="Sales tax rate, in percent"
            />
            <Text style={s.pct}>%</Text>
            <Pressable style={s.use} onPress={apply} accessibilityRole="button">
              <Text style={s.useText}>Use</Text>
            </Pressable>
          </View>
          <Text style={[s.hint, err ? { color: T.danger } : null]}>
            {err ?? 'Type the rate printed on the receipt, as a percent. 0 means no sales tax.'}
          </Text>
        </View>
      )}
      {/* Said before Save, because saving is when the city learns it. */}
      {text == null && source === RS.ENTERED && (
        <Text style={s.hint}>{RS.learnNote(rate, city, MAX_LEARNABLE_RATE)}</Text>
      )}
    </View>
  );
}

const makeStyles = styled((T) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  hint: { color: T.muted2, fontSize: T.fs.sm, marginTop: 6 },
  link: { color: T.accent, fontWeight: '600' },
  box: { marginTop: 6, gap: 2 },
  editRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  // Square and mono since r59, like every other figure on a Ledger page.
  input: {
    backgroundColor: T.bg2, borderColor: T.line, borderWidth: 1,
    color: T.text, paddingHorizontal: 12, paddingVertical: 11, fontSize: T.fs.body, fontFamily: MONO,
  },
  inputBad: { borderColor: T.dangerLine },
  pct: { color: T.muted, fontSize: T.fs.body, fontWeight: '600' },
  use: {
    backgroundColor: T.accentSolid, paddingHorizontal: 18,
    minHeight: 44, justifyContent: 'center',
  },
  useText: { color: '#fff', fontSize: T.fs.body, fontWeight: '700' },
  ledgerRow: {
    minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8,
    borderBottomWidth: 1, borderBottomColor: T.line,
  },
  ledgerLabel: { color: T.text, fontSize: T.fs.body, lineHeight: T.lh.body },
  ledgerSub: { color: T.muted2, fontSize: T.fs.xs, lineHeight: T.lh.xs, marginTop: 2 },
  ledgerValue: { color: T.text, fontFamily: MONO, fontSize: T.fs.md },
}));
