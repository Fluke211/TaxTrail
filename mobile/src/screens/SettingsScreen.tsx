// Settings: subscription, restore, about, developer options, and the one
// destructive control in the app. Each card's explanation folds away under
// "Details" (D-111).
//
// This tab exists mostly to get things OFF the Summary screen. Manage
// Subscription sat in the EXPORT card, between "Full JSON backup" and a note
// about QuickBooks date formats, which is not where anybody looks for it —
// Tyler said so directly. Export is a workflow; subscription, restore and
// deletion are settings, and mixing them made both harder to scan.
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Updates from 'expo-updates';
import { styled, useTheme } from '../lib/theme';
import { deleteAllData, type Receipt } from '../lib/db';
import { taxMemForgetAll } from '../lib/memory';
import { manageSubscription, presentPaywall, restorePurchases } from '../lib/purchases';
import { exportBackup, exportDiagnostics, restoreArchive, isRestoreAvailable } from '../lib/exportShare';
import { APP_BUILD, versionStamp } from '../lib/version';
import { setThemeChoice, useThemeChoice, type ThemeChoice } from '../lib/appearance';
import { isLockAvailable, isLockEnabled, setLockEnabled } from '../lib/appLockNative';
import Icon from '../components/Icon';
import FeedbackComposer, { isFeedbackAvailable } from '../components/FeedbackComposer';
import { readArchiveMark } from '../lib/backupMemory';
const DM = require('../lib/devMode.js');
const BS = require('../lib/backupState.js');

// Namespaced like the other stored keys (see memory.ts).
const DEV_MODE_KEY = 'rs.devMode.v1';

const SUPPORT_EMAIL = 'support@taxtrail.app';
const SITE = 'https://taxtrail.app';

export default function SettingsScreen({ receipts, pro, onChanged }: {
  receipts: Receipt[]; pro: boolean; onChanged: () => void;
}) {
  const T = useTheme();
  const s = makeStyles(T);
  const [busy, setBusy] = useState<string | null>(null);
  const [dev, setDev] = useState(false);
  const [tapState, setTapState] = useState({ count: 0, lastAt: 0 });
  const [hint, setHint] = useState<string | null>(null);
  const [updateState, setUpdateState] = useState<'idle' | 'checking' | 'none' | 'error'>('idle');
  const [feedback, setFeedback] = useState(false);

  /*
   * What the user's receipts are actually protected by.
   *
   * The thing that makes this app worth trusting, that nothing leaves the
   * device, is also the thing that makes a lost phone frightening. Most of the
   * answer already existed and nobody was ever told, so this says it plainly
   * instead of adding a cloud (D-097).
   */
  const [mark, setMark] = useState<Awaited<ReturnType<typeof readArchiveMark>> | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    readArchiveMark().then((m) => { if (alive) setMark(m); }).catch(() => { if (alive) setMark(null); });
    return () => { alive = false; };
    // Keyed on the count so a save, or an export made since this screen last
    // mounted, is picked up.
  }, [receipts.length]);

  const backup = mark === undefined ? null : BS.backupAdvice({
    createdAts: receipts.map((r) => r.createdAt).filter(Boolean),
    lastExportAt: mark ? mark.at : null,
    lastExportNewest: mark ? mark.newest : null,
  });
  const backupLine = backup ? BS.backupSummary(backup) : null;
  const theme = useThemeChoice();
  const [lockOn, setLockOn] = useState<boolean | null>(null);
  const [lockAvailable, setLockAvailable] = useState<boolean | null>(null);

  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(DEV_MODE_KEY)
      .then((v) => { if (alive) setDev(v === '1'); })
      .catch(() => {});
    Promise.all([isLockEnabled(), isLockAvailable()])
      .then(([on, can]) => { if (alive) { setLockOn(on); setLockAvailable(can); } })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  const run = useCallback(async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    try { await fn(); }
    catch (e) { console.warn(e); Alert.alert('That did not work', String(e)); }
    finally { setBusy(null); }
  }, []);

  // Seven taps on the version stamp. The counting rules are in devMode.js so
  // "seven taps unlocks it" is a unit test rather than something you verify by
  // tapping a phone seven times.
  const tapVersion = useCallback(() => {
    if (dev) return;
    const next = DM.tap(tapState, Date.now());
    setTapState({ count: next.count, lastAt: next.lastAt });
    setHint(next.message);
    // Clears itself. Nothing else ever resets it, so it used to sit under the
    // version stamp for the rest of the visit, next to the card it announced.
    if (next.message) setTimeout(() => setHint(null), 4000);
    if (next.unlocked) {
      setDev(true);
      AsyncStorage.setItem(DEV_MODE_KEY, '1').catch(() => {});
    }
  }, [dev, tapState]);

  const disableDev = useCallback(() => {
    setDev(false);
    setHint(null);
    AsyncStorage.removeItem(DEV_MODE_KEY).catch(() => {});
  }, []);

  const checkForUpdate = useCallback(async () => {
    if (!Updates.isEnabled) {
      Alert.alert('Not available', 'This build loads JS from a dev server, so there is nothing to fetch.');
      return;
    }
    setUpdateState('checking');
    try {
      const result = await Updates.checkForUpdateAsync();
      if (result.isAvailable) {
        await Updates.fetchUpdateAsync();
        await Updates.reloadAsync();   // does not return
      } else {
        setUpdateState('none');
      }
    } catch (e) {
      console.warn('update check failed', e);
      setUpdateState('error');
    }
  }, []);

  const canRestore = isRestoreAvailable();

  const runRestoreArchive = useCallback(() => {
    Alert.alert(
      'Restore from archive',
      'Pick a TaxTrail archive (.zip). Receipts it contains that are not already '
      + 'here will be added, with their images. Nothing is deleted or overwritten, '
      + 'and restoring the same archive twice changes nothing.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Choose file',
          onPress: () => run('archive', async () => {
            const r = await restoreArchive();
            if (!r) return;
            onChanged();
            const parts = [`${r.imported} receipt${r.imported === 1 ? '' : 's'} added`];
            if (r.images) parts.push(`${r.images} image${r.images === 1 ? '' : 's'} restored`);
            if (r.skipped) parts.push(`${r.skipped} already here, skipped`);
            if (r.imagesMissing) parts.push(`${r.imagesMissing} image${r.imagesMissing === 1 ? '' : 's'} could not be read`);
            Alert.alert(r.imported ? 'Restored' : 'Nothing to add', parts.join('\n'));
          }),
        },
      ],
    );
  }, [run, onChanged]);

  /*
   * Delete everything. Two taps, and the second one names the number.
   *
   * The confirmation deliberately mentions the archive export, because that is
   * the difference between a user who meant it and a user about to lose a year
   * of tax records. Destructive and irreversible: there is no server-side copy
   * to recover from, by design.
   */
  const confirmForgetRates = useCallback(() => {
    Alert.alert(
      'Forget learned tax rates?',
      'TaxTrail remembers a sales-tax rate per city and reuses it on later '
      + 'receipts there. Forgetting them changes no receipt you have already '
      + 'saved: the next receipt in each place simply reads its rate off the '
      + 'receipt again.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Forget them',
          onPress: () => {
            void run('rates', async () => {
              const n = await taxMemForgetAll();
              Alert.alert(
                'Forgotten',
                n === 0
                  ? 'There were no learned rates to forget.'
                  : `Forgot ${n} remembered rate${n === 1 ? '' : 's'}.`,
              );
            });
          },
        },
      ],
    );
  }, [run]);

  const confirmDeleteAll = useCallback(() => {
    if (!receipts.length) {
      Alert.alert('Nothing to delete', 'There are no receipts on this device.');
      return;
    }
    const n = receipts.length;
    Alert.alert(
      `Delete all ${n} receipt${n === 1 ? '' : 's'}?`,
      'This removes every receipt and every photograph from this device. '
      + 'It cannot be undone. TaxTrail has no servers, so there is no copy to '
      + 'restore from.\n\n'
      + 'If you have not exported a receipt archive (.zip), cancel and do that first.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete everything',
          style: 'destructive',
          onPress: () => {
            // A second confirmation, because the first one is the tap people
            // make while reading. Standard for anything irreversible.
            Alert.alert(
              'Last chance',
              `Permanently delete ${n} receipt${n === 1 ? '' : 's'} and all images?`,
              [
                { text: 'Keep my data', style: 'cancel' },
                {
                  text: 'Delete',
                  style: 'destructive',
                  onPress: () => run('delete', async () => {
                    const res = await deleteAllData();
                    onChanged();
                    Alert.alert(
                      'Deleted',
                      `${res.receipts} receipt${res.receipts === 1 ? '' : 's'} removed`
                      + (res.imagesRemoved ? ', along with every image.' : '. Some image files could not be removed.'),
                    );
                  }),
                },
              ],
            );
          },
        },
      ],
    );
  }, [receipts.length, run, onChanged]);

  const Row = ({ label, onPress, k, tone }: {
    label: string; onPress: () => void; k?: string; tone?: 'normal' | 'accent' | 'danger';
  }) => (
    <Pressable style={s.row} disabled={busy != null} onPress={onPress}>
      {busy === k
        ? <ActivityIndicator color={T.accent} />
        : (
          <Text style={{
            color: tone === 'danger' ? T.danger : tone === 'accent' ? T.accent : T.text,
            fontSize: T.fs.body,
          }}>{label}</Text>
        )}
    </Pressable>
  );

  return (
    <ScrollView style={{ flex: 1, paddingHorizontal: 16 }} contentContainerStyle={{ paddingBottom: 120 }}>
      {/*
        Order, top to bottom: the account, the safety of the receipts, the lock
        on the app, how it looks, what it has learned, where to get help, and
        the one destructive control last. Each card keeps its controls, its
        status line and any warning in view; only the explanation behind them
        folds away (D-111).
      */}
      <Section title="SUBSCRIPTION">
        <Text style={s.status}>{pro ? '★ TaxTrail Pro is active' : 'Free plan · 10 scans a month'}</Text>
        {pro
          ? <Row label="Manage subscription" tone="accent" onPress={() => { void manageSubscription(); }} />
          : <Row label="Upgrade to Pro" tone="accent" onPress={async () => { if (await presentPaywall()) onChanged(); }} />}
        {/*
          Apple requires a restore control for any app selling a subscription or
          non-consumable (Guideline 3.1.1). Until now the only one was inside the
          fallback paywall, which appears only when RevenueCat's remote template
          fails to load — so in the normal case there was none at all.
        */}
        <Row label="Restore purchases" k="restore"
          onPress={() => run('restore', async () => { await restorePurchases(); onChanged(); })} />
      </Section>

      {/*
        What survives losing the phone, stated plainly.

        Every claim here was checked rather than assumed. Nothing in this app
        marks its files NSURLIsExcludedFromBackupKey, the database sits at
        Documents/SQLite (expo-sqlite's own Swift source) and the images in
        Documents, and Apple's support page says iCloud Backup "includes app
        data for the apps you've downloaded on your device". So the device
        backup already covers it.

        What it deliberately does NOT say is that anything is "backed up". iOS
        does not tell us whether the user has iCloud Backup on, whether they
        turned it off for this app, or where the share sheet put an archive, or
        even whether they cancelled out of it. Telling someone their tax records
        are safe when we cannot see that is the worst thing in this app to be
        wrong about (D-097).

        The count line stays in view; it is the one fact here that changes.
      */}
      <Section
        title="KEEPING YOUR RECEIPTS"
        details={(
          <>
            <Text style={s.note}>
              Receipts are read and kept on this device. TaxTrail has no servers and
              uploads nothing, which is the point, and also the catch.
            </Text>
            <Text style={s.note}>
              <Text style={{ fontWeight: '700' }}>iOS backs them up for you, if you let it.</Text>{' '}
              Apple includes an app's data in iCloud Backup, so setting up a
              replacement phone from a backup brings your receipts and their photos
              back with it. That is iOS doing it, not us: we cannot see whether your
              backup is on, and you can switch it off per app in your iCloud
              settings.
            </Text>
            <Text style={s.note}>
              <Text style={{ fontWeight: '700' }}>Deleting the app deletes them.</Text>{' '}
              That is not a backup situation, it is a delete, and nothing brings them
              back.
            </Text>
            <Text style={s.note}>
              <Text style={{ fontWeight: '700' }}>An archive is the copy you control.</Text>{' '}
              The Summary tab makes one as a .zip holding every receipt and every
              photo, and hands it to the usual share sheet, so it can go to iCloud
              Drive, Dropbox, Google Drive, Files or anywhere else you keep things.
              Restore it here afterwards. Set the range to "All receipts": a single
              year is substantiation for that year, not a backup.
            </Text>
          </>
        )}
      >
        {canRestore && (
          <Row label="Restore from a receipt archive (.zip)" k="archive" onPress={runRestoreArchive} />
        )}
        {backupLine && <Text style={s.backupLine}>{backupLine}</Text>}
      </Section>

      {/* When the lock cannot be used, the reason stays in view: it explains a
          control that does nothing, which a folded paragraph would hide. */}
      <Section
        title="PRIVACY"
        details={lockAvailable ? (
          <Text style={s.note}>
            Face ID, Touch ID or your passcode is needed to open the app, and again
            after a minute away. Your receipts are on this device, so this is the
            only thing between them and whoever picks up your phone.
          </Text>
        ) : undefined}
      >
        <Pressable
          style={[s.row, s.toggleRow]}
          onPress={() => {
            if (!lockAvailable || lockOn == null) return;
            const next = !lockOn;
            setLockOn(next);
            void setLockEnabled(next);
          }}
          disabled={!lockAvailable || lockOn == null}
          accessibilityRole="switch"
          accessibilityLabel="Require Face ID to open TaxTrail"
          accessibilityState={{ checked: lockOn === true, disabled: !lockAvailable }}
        >
          <Text style={{ color: lockAvailable ? T.text : T.muted2, fontSize: T.fs.body, flex: 1 }}>
            Require Face ID to open
          </Text>
          <Icon
            name={lockOn && lockAvailable ? 'checkbox' : 'square-outline'}
            size={22}
            color={lockAvailable ? (lockOn ? T.accent : T.muted) : T.muted2}
          />
        </Pressable>
        {lockAvailable == null && <Text style={s.note}>Checking what this phone can use.</Text>}
        {lockAvailable === false && (
          <Text style={s.note}>
            Unavailable: this phone has no Face ID, Touch ID or passcode set, so there
            would be no way back in.
          </Text>
        )}
      </Section>

      <Section title="APPEARANCE">
        <View style={s.segment}>
          {([
            ['system', 'System'],
            ['light', 'Light'],
            ['dark', 'Dark'],
          ] as [ThemeChoice, string][]).map(([value, label]) => {
            const on = theme === value;
            return (
              <Pressable
                key={value}
                style={[s.segmentBtn, on && s.segmentBtnOn]}
                onPress={() => { void setThemeChoice(value); }}
                accessibilityRole="button"
                accessibilityLabel={label}
                accessibilityState={{ selected: on }}
              >
                {/* The selected label is `text`, not `accent`: accent on
                    accentSoft flattens to about 4.1:1, under the AA bar this
                    project holds every other label to. The accent border
                    carries the selection instead.

                    SummaryScreen's range chips do recolour their label and sit
                    at 3.47:1 because of it. That is older, it is Tyler's brand
                    colour, and it belongs with the four baselined ratios he
                    still has to rule on, not with a silent change here. */}
                <Text style={[s.segmentText, on && { color: T.text, fontWeight: '700' }]}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
        {/* "System" explains itself on a build that honours it. Only an older
            binary, where it cannot follow the phone yet, needs a sentence. */}
        {APP_BUILD < 7 && (
          <Text style={s.note}>
            Light and Dark work now. System will follow your phone's setting after
            the next app update from the App Store.
          </Text>
        )}
      </Section>

      {/*
        The app learns a sales-tax rate per city and uses it on every later
        receipt there, so one misread percentage keeps being wrong long after
        the parser stopped making that mistake. D-095 and D-096 each fixed a
        SOURCE of that; nothing let the user undo one that had already
        happened, and deleting every receipt did not clear it either, because
        the rates live under their own key (D-105).
      */}
      <Section
        title="WHAT TAXTRAIL REMEMBERS"
        details={(
          <Text style={s.note}>
            A rate learned from one receipt is reused for later receipts in the
            same city. If a rate looks wrong, forget them all: the next receipt
            in each place reads its own rate again, which it prefers anyway.
          </Text>
        )}
      >
        <Row label="Forget learned sales-tax rates" k="rates" onPress={confirmForgetRates} />
      </Section>

      <Section
        title="HELP AND ABOUT"
        details={(
          <Text style={s.note}>
            Every receipt is read and stored on this device. TaxTrail has no
            servers, no account, and nothing to upload.
          </Text>
        )}
      >
        {/*
          Goes through the composer rather than a bare mailto:, so the user can
          attach the diagnostics that make a parser bug fixable — and can see
          exactly what they are attaching. See D-059.
        */}
        {isFeedbackAvailable() && (
          <Row label="Send feedback" tone="accent" onPress={() => setFeedback(true)} />
        )}
        <Row label={`Email ${SUPPORT_EMAIL}`}
          onPress={() => { void Linking.openURL(`mailto:${SUPPORT_EMAIL}`); }} />
        <Row label="Privacy policy" tone="accent"
          onPress={() => { void Linking.openURL(`${SITE}/privacy`); }} />
      </Section>

      {dev && (
        <Section title="DEVELOPER">
          {/*
            Both of these are useful to Tyler and misleading to everyone else.
            The JSON backup records image PATHS, which go stale on reinstall —
            it looks like a backup and is not one; the archive export is. The
            diagnostics dump is raw OCR text, useful only to somebody fixing the
            parser. Hidden rather than removed, because they are how parser bugs
            get fixed at all (D-057).
          */}
          <Row label="Parser diagnostics (raw OCR text)" k="diag"
            onPress={() => run('diag', () => exportDiagnostics(receipts))} />
          <Row label="Full JSON backup (data only, no images)" k="backup"
            onPress={() => run('backup', () => exportBackup(receipts))} />
          <Row label={
            updateState === 'checking' ? 'Checking…'
              : updateState === 'none' ? 'Up to date · tap to check again'
              : updateState === 'error' ? 'Check failed · tap to retry'
              : 'Check for updates'
          } tone="accent" onPress={checkForUpdate} />
          <Row label="Turn off developer options" onPress={disableDev} />
          <Text style={s.note}>
            Channel {String(Updates.channel ?? 'none')} · runtime {String(Updates.runtimeVersion ?? 'unknown')}
          </Text>
        </Section>
      )}

      {/* The warning is not folded: it is the sentence that has to be read
          before the button is pressed, not after. */}
      <Section title="DANGER ZONE" danger>
        <Row label="Delete all receipts and images" k="delete" tone="danger" onPress={confirmDeleteAll} />
        <Text style={s.note}>
          Irreversible. Export a receipt archive first if you might want any of
          it back.
        </Text>
      </Section>

      <FeedbackComposer
        visible={feedback}
        receipts={receipts}
        kind="general"
        onClose={() => setFeedback(false)}
      />

      <Pressable onPress={tapVersion} hitSlop={10}>
        <Text style={s.version}>{versionStamp()}</Text>
      </Pressable>
      {/* No `!dev` guard: it batches with setDev(true), so the seventh tap's
          confirmation could never render. Nothing shows before the unlock now,
          so this line only ever carries the confirmation itself. */}
      {hint && <Text style={[s.version, { color: T.muted }]}>{hint}</Text>}
      <Text style={s.version}>
        {receipts.length} receipt{receipts.length === 1 ? '' : 's'} · 100% on-device
      </Text>
    </ScrollView>
  );
}

/*
 * One settings card (D-111).
 *
 * Tyler, 2026-11-07: the screen was "cluttered and not well organized", and he
 * asked for each section's text and details to collapse. So a card shows its
 * title, its controls and anything that changes or warns; the explanation
 * behind them sits under "Details", closed until asked for.
 *
 * Defined outside SettingsScreen on purpose. A component declared inside a
 * render function is a new type every render, so React would remount it and
 * the open/closed state would snap shut whenever anything else on the screen
 * changed, such as the busy spinner on a row.
 */
function Section({ title, danger, details, children }: {
  title: string; danger?: boolean; details?: React.ReactNode; children?: React.ReactNode;
}) {
  const T = useTheme();
  const s = makeStyles(T);
  const [open, setOpen] = useState(false);
  return (
    <View style={[s.card, danger ? { borderColor: T.dangerLine } : null]}>
      <Text style={[s.title, danger ? { color: T.danger } : null]}>{title}</Text>
      {children}
      {details != null && (
        <>
          <Pressable
            style={s.detailsToggle}
            onPress={() => setOpen((o) => !o)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityState={{ expanded: open }}
            accessibilityLabel={`${open ? 'Hide' : 'Show'} details, ${title.toLowerCase()}`}
          >
            <Text style={s.detailsToggleText}>{open ? 'Hide details' : 'Details'}</Text>
            <Icon name={open ? 'chevron-up' : 'chevron-down'} size={16} color={T.accent} />
          </Pressable>
          {open && details}
        </>
      )}
    </View>
  );
}

const makeStyles = styled((T) => ({
  card: {
    backgroundColor: T.card, borderColor: T.line, borderWidth: 1, borderRadius: T.radius,
    padding: 14, marginTop: 12,
  },
  title: { color: T.accent, fontSize: T.fs.xs, letterSpacing: 0.8, fontWeight: '700', marginBottom: 8 },
  status: { color: T.muted, fontSize: T.fs.md, marginBottom: 10 },
  row: {
    backgroundColor: T.card2, borderColor: T.line, borderWidth: 1, borderRadius: 10,
    paddingVertical: 12, paddingHorizontal: 12, marginBottom: 8,
  },
  /* The one factual line: how many receipts no archive holds. Accent rather
     than danger, because this is information and not an alarm. */
  backupLine: { color: T.accent, fontSize: T.fs.sm, fontWeight: '600', marginTop: 8 },
  note: { color: T.muted2, fontSize: T.fs.sm, lineHeight: T.lh.sm, marginTop: 4 },
  // card2, not bg2: LIGHT.bg2 and LIGHT.card are both #ffffff, so an inset
  // drawn with bg2 vanishes into the card it sits on. card2 is the inset
  // colour in both palettes.
  segment: {
    flexDirection: 'row', gap: 6, backgroundColor: T.card2, borderRadius: 10,
    borderColor: T.line, borderWidth: 1, padding: 4,
  },
  segmentBtn: {
    flex: 1, alignItems: 'center', paddingVertical: 9, borderRadius: 7,
    borderColor: 'transparent', borderWidth: 1,
  },
  segmentBtnOn: { backgroundColor: T.accentSoft, borderColor: T.accentLine },
  segmentText: { color: T.muted, fontSize: T.fs.body, fontWeight: '600' },
  // Composed with `row`, which has no flexDirection, so a label and a control
  // laid out with it alone stack vertically. Only the difference lives here.
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  version: { color: T.muted2, fontSize: T.fs.xs, textAlign: 'center', marginTop: 14, letterSpacing: 0.3 },
  // A text link rather than a row: it reveals reading, it does not do anything.
  // paddingVertical plus hitSlop keeps the target near 44pt for a 15pt label.
  detailsToggle: {
    flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start',
    paddingVertical: 8, marginTop: 2,
  },
  detailsToggleText: { color: T.accent, fontSize: T.fs.sm, fontWeight: '600' },
}));
