/*
 * The Ledger building blocks (D-113).
 *
 * Tyler chose "Ledger, with native-style toggles" from three directions drawn
 * on the design canvas (docs/DESIGN_REVIEW_2026-11.md). The idea is a page in
 * a bookkeeping ledger rather than a stack of cards: numbered sections under a
 * double rule, rows separated by hairlines, figures in a monospaced face so
 * they line up, and no box drawn inside another box. Switches are the iOS
 * system switch, because that is the one control everybody already knows how
 * to read.
 *
 * Every row is at least 52 points tall, over the 44 Apple asks for.
 */
import React from 'react';
import { ActivityIndicator, Pressable, ScrollView, Switch, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MONO, styled, useTheme } from '../lib/theme';
import Icon from './Icon';

export function LedgerTitle({ children }: { children: React.ReactNode }) {
  const T = useTheme();
  const s = makeStyles(T);
  return <Text style={s.title} accessibilityRole="header">{children}</Text>;
}

/**
 * A numbered section: "01  PLAN" over a double rule. `aside` is a figure at
 * the right end of the heading, such as a month's total on the receipt list.
 */
export function LedgerSection({ n, title, aside, children, style }: {
  n?: string; title?: string; aside?: string; children?: React.ReactNode; style?: StyleProp<ViewStyle>;
}) {
  const T = useTheme();
  const s = makeStyles(T);
  return (
    <View style={[s.section, style]}>
      {title != null && (
        <>
          <View style={s.heading}>
            {n != null && <Text style={s.num}>{n}</Text>}
            <Text style={[s.headText, { flex: 1 }]} accessibilityRole="header">{title.toUpperCase()}</Text>
            {aside != null && <Text style={s.aside}>{aside}</Text>}
          </View>
          {/* Two hairlines two points apart: a ledger's double rule. */}
          <View style={s.double} />
        </>
      )}
      {children}
    </View>
  );
}

type Tone = 'normal' | 'accent' | 'danger';
type ValueTone = 'normal' | 'muted' | 'good' | 'warn';

/*
 * One ledger line: a label on the left, a figure or a control on the right.
 * With onPress it is a button; without, a plain line of information. A
 * chevron means "opens something", `external` means "leaves the app".
 */
export function LedgerRow({
  label, sub, value, valueTone = 'muted', tone = 'normal', onPress, chevron, external,
  busy, right, disabled, accessibilityLabel, ruleColor, group = true, style, labelLines, mono = true,
}: {
  label: string;
  sub?: string;
  value?: string;
  /*
   * The value is a figure, set in the monospaced face so a column of amounts
   * lines up. Pass false when it is words ("10 scans a month", "None yet", an
   * email address): words in Menlo read as code (pre-launch review).
   */
  mono?: boolean;
  valueTone?: ValueTone;
  tone?: Tone;
  onPress?: () => void;
  chevron?: boolean;
  external?: boolean;
  busy?: boolean;
  right?: React.ReactNode;
  disabled?: boolean;
  accessibilityLabel?: string;
  /** Overrides the hairline under the row (the danger row is ruled in red). */
  ruleColor?: string;
  /*
   * Whether a non-pressable row reads as one element to VoiceOver. A row that
   * holds its own control (a Switch) must NOT: grouping it made the switch
   * unreachable, because the row has no tap action of its own (D-113 review).
   */
  group?: boolean;
  /** For a row laid beside something else, such as Summary's info buttons. */
  style?: StyleProp<ViewStyle>;
  /** Cap the label at this many lines (Capture's Recent: one, to fit the page). */
  labelLines?: number;
}) {
  const T = useTheme();
  const s = makeStyles(T);
  const labelColor = tone === 'danger' ? T.danger : tone === 'accent' ? T.accent : T.text;
  // 'warn' is bold text, not the warn colour: on the light ground that amber
  // measures under 4.5:1, and a figure that needs attention has to be legible.
  const valueColor = valueTone === 'good' ? T.good
    : valueTone === 'normal' || valueTone === 'warn' ? T.text : T.muted;
  const body = (
    <>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[s.label, { color: disabled ? T.muted2 : labelColor },
          tone !== 'normal' && { fontWeight: '600' }]} numberOfLines={labelLines}>{label}</Text>
        {sub ? <Text style={s.sub}>{sub}</Text> : null}
      </View>
      {busy ? <ActivityIndicator color={T.accent} /> : null}
      {!busy && value != null ? (
        <Text style={[mono ? s.value : s.valueWords, { color: valueColor }, valueTone === 'warn' && { fontWeight: '700' }]}
          numberOfLines={1}>{value}</Text>
      ) : null}
      {!busy && right}
      {!busy && chevron ? <Icon name="chevron-forward" size={16} color={T.muted2} /> : null}
      {!busy && external ? <Icon name="open-outline" size={16} color={T.muted2} /> : null}
    </>
  );
  const rowStyle = [s.row, ruleColor ? { borderBottomColor: ruleColor } : null, style];
  if (!onPress) {
    return <View style={rowStyle} accessible={group} accessibilityLabel={group ? accessibilityLabel : undefined}>{body}</View>;
  }
  return (
    <Pressable
      style={({ pressed }) => [rowStyle, pressed && { opacity: 0.6 }]}
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
    >
      {body}
    </Pressable>
  );
}

/** A ledger line whose right side is an input (date, amount). */
export function LedgerField({ label, children }: { label: string; children: React.ReactNode }) {
  const T = useTheme();
  const s = makeStyles(T);
  return (
    <View style={s.row}>
      <Text style={[s.label, { color: T.text, flex: 1 }]}>{label}</Text>
      {children}
    </View>
  );
}

/** The style for an input inside a LedgerField: a right-aligned figure. */
export function useLedgerInputStyle() {
  const T = useTheme();
  return makeStyles(T).fieldInput;
}

/** A row whose control is the iOS system switch. */
export function LedgerSwitchRow({ label, sub, value, onValueChange, disabled }: {
  label: string; sub?: string; value: boolean; onValueChange: (v: boolean) => void; disabled?: boolean;
}) {
  return (
    <LedgerRow
      label={label}
      sub={sub}
      disabled={disabled}
      group={false}
      right={(
        <Switch
          value={value}
          onValueChange={onValueChange}
          disabled={disabled}
          accessibilityLabel={label}
        />
      )}
    />
  );
}

/*
 * Three or so options, divided by rules, the chosen one underlined. Past four
 * the options keep their natural width and the row scrolls sideways, rather
 * than squeezing "This year" and five years into one line (Summary's range).
 */
export function LedgerSegment<V extends string>({ options, value, onChange, label }: {
  options: [V, string][]; value: V; onChange: (v: V) => void; label: string;
}) {
  const T = useTheme();
  const s = makeStyles(T);
  const scrolls = options.length > 4;
  const buttons = options.map(([v, text], i) => {
    const on = v === value;
    return (
      <Pressable
        key={v}
        onPress={() => onChange(v)}
        style={[s.segBtn, scrolls && s.segBtnScroll, i > 0 && s.segDivider, on && { borderBottomColor: T.accent }]}
        accessibilityRole="radio"
        accessibilityState={{ selected: on }}
        accessibilityLabel={text}
      >
        <Text style={[s.segText, on && { color: T.text, fontWeight: '700' }]}>{text}</Text>
      </Pressable>
    );
  });
  if (!scrolls) {
    return (
      <View style={s.segment} accessibilityRole="radiogroup" accessibilityLabel={label}>
        {buttons}
      </View>
    );
  }
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.segment}
      accessibilityRole="radiogroup" accessibilityLabel={label}>
      {buttons}
    </ScrollView>
  );
}

/*
 * The one button style (DESIGN_REVIEW_2026-11, item 5: primary buttons came in
 * four radii, with and without a glow). Primary is filled in the accent,
 * secondary is ruled in ink; both square-cornered, like the rest of the page.
 * Only for the actions that end a task (Save, Discard); anything else is a row.
 */
export function LedgerButton({ label, onPress, kind = 'primary', disabled, style }: {
  label: string; onPress: () => void; kind?: 'primary' | 'secondary'; disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const T = useTheme();
  const s = makeStyles(T);
  const primary = kind === 'primary';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [s.button, primary ? s.buttonPrimary : s.buttonSecondary,
        (pressed || disabled) && { opacity: 0.6 }, style]}
    >
      <Text style={[s.buttonText, { color: primary ? '#fff' : T.text }]}>{label}</Text>
    </Pressable>
  );
}

/*
 * The top of a full-screen sheet (category picker, feedback, the receipt
 * editor): a title and its one way out, over a rule in ink. The notch is read
 * from the safe area, not guessed: five sheets used to pad it by hand, 54 to
 * 64 points, and none of them was right on every phone
 * (DESIGN_REVIEW_2026-11, item 13).
 */
export function LedgerSheetHeader({ title, actionLabel, onAction, left }: {
  title: string; actionLabel: string; onAction: () => void; left?: React.ReactNode;
}) {
  const T = useTheme();
  const s = makeStyles(T);
  const insets = useSafeAreaInsets();
  return (
    <View style={[s.sheetHeader, { paddingTop: insets.top + 8 }]}>
      {left}
      <Text style={s.sheetTitle} accessibilityRole="header" numberOfLines={1}>{title}</Text>
      <Pressable onPress={onAction} hitSlop={12} style={s.sheetAction} accessibilityRole="button">
        <Text style={s.sheetActionText}>{actionLabel}</Text>
      </Pressable>
    </View>
  );
}

/** One or two lines under a section. Anything longer belongs behind a link. */
export function Footnote({ children }: { children: React.ReactNode }) {
  const T = useTheme();
  const s = makeStyles(T);
  return <Text style={s.foot}>{children}</Text>;
}

const makeStyles = styled((T) => ({
  title: { color: T.text, fontSize: 34, fontWeight: '700', letterSpacing: -0.8, marginTop: 10, marginBottom: 6 },
  section: { marginTop: 28 },
  heading: { flexDirection: 'row', alignItems: 'baseline', gap: 10, paddingBottom: 6 },
  num: { color: T.muted2, fontFamily: MONO, fontSize: T.fs.xs },
  headText: { color: T.text, fontSize: T.fs.xs, fontWeight: '700', letterSpacing: 0.8 },
  aside: { color: T.muted, fontFamily: MONO, fontSize: T.fs.sm },
  double: { height: 4, borderTopWidth: 1, borderBottomWidth: 1, borderColor: T.text },
  row: {
    minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8,
    borderBottomWidth: 1, borderBottomColor: T.line,
  },
  label: { fontSize: T.fs.body, lineHeight: T.lh.body },
  sub: { color: T.muted2, fontSize: T.fs.xs, lineHeight: T.lh.xs, marginTop: 2 },
  value: { fontFamily: MONO, fontSize: T.fs.md, maxWidth: '55%' },
  // Words on the right ("None yet"): the system face, same size and width.
  valueWords: { fontSize: T.fs.md, maxWidth: '55%' },
  segment: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: T.line },
  segBtn: {
    flex: 1, minHeight: 50, alignItems: 'center', justifyContent: 'center',
    borderBottomWidth: 3, borderBottomColor: 'transparent',
  },
  // flexGrow/flexShrink, not flex: 0, which the web preview reads as "may
  // shrink to nothing" and iOS as "natural width" (r58 review).
  segBtnScroll: { flexGrow: 0, flexShrink: 0, paddingHorizontal: 18 },
  segDivider: { borderLeftWidth: 1, borderLeftColor: T.line },
  button: { minHeight: 52, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  buttonPrimary: { backgroundColor: T.accentSolid },
  buttonSecondary: { borderWidth: 1, borderColor: T.text },
  buttonText: { fontSize: T.fs.lg, fontWeight: '700' },
  segText: { color: T.muted, fontSize: T.fs.md },
  foot: { color: T.muted2, fontSize: T.fs.sm, lineHeight: T.lh.sm, marginTop: 8 },
  sheetHeader: {
    flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingBottom: 10,
    borderBottomWidth: 1, borderBottomColor: T.text, backgroundColor: T.bg,
  },
  sheetTitle: { flex: 1, color: T.text, fontSize: 20, fontWeight: '700', letterSpacing: -0.3 },
  sheetAction: { minHeight: 44, justifyContent: 'center' },
  sheetActionText: { color: T.accent, fontSize: T.fs.lg, fontWeight: '600' },
  fieldInput: {
    fontFamily: MONO, fontSize: T.fs.body, color: T.text, textAlign: 'right',
    minWidth: 140, paddingVertical: 8, paddingHorizontal: 0,
  },
}));
