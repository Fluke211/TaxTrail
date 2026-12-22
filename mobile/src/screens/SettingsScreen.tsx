// Settings: subscription, restore, about, developer options, and the one
// destructive control in the app. Laid out as a ledger (D-113): numbered
// sections, hairline rows, figures in a monospaced face, native switches.
//
// This tab exists mostly to get things OFF the Summary screen. Manage
// Subscription sat in the EXPORT card, between "Full JSON backup" and a note
// about QuickBooks date formats, which is not where anybody looks for it —
// Tyler said so directly. Export is a workflow; subscription, restore and
// deletion are settings, and mixing them made both harder to scan.
import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Updates from 'expo-updates';
import { MONO, styled, useTheme } from '../lib/theme';
import { FREE_SCANS_PER_MONTH } from '../lib/config';
import { deleteAllData, type Receipt } from '../lib/db';
import { taxMemCityCount, taxMemForgetAll } from '../lib/memory';
import { manageSubscription, presentPaywall, restorePurchases } from '../lib/purchases';
import { exportArchive, exportBackup, exportDiagnostics, restoreArchive, isRestoreAvailable } from '../lib/exportShare';
import { runningBuild, versionStamp } from '../lib/version';
import { setThemeChoice, useThemeChoice, type ThemeChoice } from '../lib/appearance';
import { isLockAvailable, isLockEnabled, setLockEnabled } from '../lib/appLockNative';
import { Footnote, LedgerRow, LedgerSection, LedgerSegment, LedgerSwitchRow, LedgerTitle } from '../components/Ledger';
import FeedbackComposer, { isFeedbackAvailable } from '../components/FeedbackComposer';
import { readArchiveMark } from '../lib/backupMemory';
import { openWriteReview, tellAFriend } from '../lib/growthActions';
import { nativeReceiptSummary } from '../lib/nativeReceipt';
import {
  DEV_MODE_KEY, READ_WITH_POSITIONS_DEFAULT, positionsUnavailableReason,
  readWithPositions, resetReadWithPositions, setReadWithPositions,
} from '../lib/devSettings';
const DM = require('../lib/devMode.js');
const BS = require('../lib/backupState.js');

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
  // Bumped after an archive is made here, so "Last archive" updates at once.
  const [markNonce, setMarkNonce] = useState(0);
  useEffect(() => {
    let alive = true;
    readArchiveMark().then((m) => { if (alive) setMark(m); }).catch(() => { if (alive) setMark(null); });
    return () => { alive = false; };
    // Keyed on the count so a save, or an export made since this screen last
    // mounted, is picked up.
  }, [receipts.length, markNonce]);

  // How many cities have a learned sales-tax rate. Re-read after a forget.
  const [cities, setCities] = useState<number | null>(null);
  const [citiesNonce, setCitiesNonce] = useState(0);
  useEffect(() => {
    let alive = true;
    taxMemCityCount().then((n) => { if (alive) setCities(n); }).catch(() => {});
    return () => { alive = false; };
  }, [citiesNonce, receipts.length]);

  // The four backup paragraphs, behind "How backups work".
  const [backupHelp, setBackupHelp] = useState(false);

  const backup = mark === undefined ? null : BS.backupAdvice({
    createdAts: receipts.map((r) => r.createdAt).filter(Boolean),
    lastExportAt: mark ? mark.at : null,
    lastExportNewest: mark ? mark.newest : null,
  });
  const lastArchive = mark ? shortDate(mark.at) : null;
  const theme = useThemeChoice();
  const [lockOn, setLockOn] = useState<boolean | null>(null);
  const [lockAvailable, setLockAvailable] = useState<boolean | null>(null);
  // "Read with positions" (D-124): null until storage answers.
  const [positionsOn, setPositionsOn] = useState<boolean | null>(null);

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

  // The positions switch is read, and the module looked for, only once the
  // Developer section is showing; nobody else pays for either.
  useEffect(() => {
    if (!dev) return;
    let alive = true;
    readWithPositions().then((on) => { if (alive) setPositionsOn(on); });
    return () => { alive = false; };
  }, [dev]);
  // Null when this binary carries a positions module this JS can use. It
  // cannot change while the app runs, and nativeReceipt.ts caches it.
  const positionsReason = dev ? positionsUnavailableReason() : null;
  const positionsReady = dev && positionsReason === null;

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
    // Leaving developer options puts the scan path back to what everyone
    // gets, so no switch keeps acting from a section nobody can see.
    setPositionsOn(READ_WITH_POSITIONS_DEFAULT);
    resetReadWithPositions().catch(() => {});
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
              setCitiesNonce((x) => x + 1);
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

  /*
   * Make an archive from here, beside the line that says whether one exists.
   * It used to live only on Summary, and this screen told the user to go there
   * to fix what it was reporting. Always the whole library: a single year is
   * substantiation, not a backup (exportShare.ts), and only a full archive is
   * recorded as one.
   */
  const makeArchive = useCallback(() => run('archive-make', async () => {
    if (!receipts.length) {
      Alert.alert('Nothing to archive', 'There are no receipts on this device yet.');
      return;
    }
    await exportArchive(receipts);
    setMarkNonce((x) => x + 1);
  }), [run, receipts]);

  const unarchived = backup && backup.level === 'behind' ? backup.unexported : 0;

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 120 }}>
      <LedgerTitle>Settings</LedgerTitle>

      {/*
        Order, top to bottom (D-113): the plan, the safety of the receipts, the
        lock on the app, how it looks, what it has learned, where to get help,
        a way to pass it on (D-128), and the one destructive control last. Each section keeps its controls
        and status in view; explanation is a one-line footnote, and anything
        longer sits behind a link.
      */}
      <LedgerSection n="01" title="Plan" style={{ marginTop: 18 }}>
        {pro ? (
          <>
            <LedgerRow label="TaxTrail Pro" value="Active" valueTone="good" mono={false} />
            <LedgerRow label="Manage subscription" chevron disabled={busy != null}
              onPress={() => { void manageSubscription(); }} />
          </>
        ) : (
          <>
            <LedgerRow label="Free plan" value={`${FREE_SCANS_PER_MONTH} scans a month`} mono={false} />
            <LedgerRow label="Upgrade to TaxTrail Pro" tone="accent" chevron disabled={busy != null}
              onPress={async () => { if (await presentPaywall()) onChanged(); }} />
          </>
        )}
        {/*
          Apple requires a restore control for any app selling a subscription or
          non-consumable (Guideline 3.1.1). Until now the only one was inside the
          fallback paywall, which appears only when RevenueCat's remote template
          fails to load, so in the normal case there was none at all.
        */}
        <LedgerRow label="Restore purchases" busy={busy === 'restore'} disabled={busy != null}
          onPress={() => run('restore', async () => { await restorePurchases(); onChanged(); })} />
      </LedgerSection>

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
      */}
      <LedgerSection n="02" title="Your receipts">
        <LedgerRow label="On this phone" value={String(receipts.length)} valueTone="normal" />
        <LedgerRow label="Last archive"
          value={mark === undefined ? '' : lastArchive ?? 'None yet'}
          // A date is a figure; "None yet" is words, set in the system face.
          mono={!!lastArchive}
          valueTone={lastArchive ? 'normal' : receipts.length ? 'warn' : 'muted'} />
        {unarchived > 0 && (
          <LedgerRow label="Added since then" value={String(unarchived)} valueTone="warn" />
        )}
        <LedgerRow label="Make an archive" sub="Every receipt and photo, as one .zip" tone="accent"
          busy={busy === 'archive-make'} disabled={busy != null} onPress={makeArchive} />
        {canRestore && (
          <LedgerRow label="Restore from an archive" chevron busy={busy === 'archive'}
            disabled={busy != null} onPress={runRestoreArchive} />
        )}
        <Footnote>
          Kept only on this phone. iCloud Backup includes them if it is on; an
          archive is the copy you control.
        </Footnote>
        {/* A Pressable of its own, not a link nested in the sentence: nested
            text cannot take a hit slop, and this one was a small target. */}
        <Pressable onPress={() => setBackupHelp((v) => !v)} hitSlop={8}
          style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}
          accessibilityRole="button" accessibilityState={{ expanded: backupHelp }}>
          <Text style={{ color: T.accent, fontWeight: '600', fontSize: T.fs.sm }}>
            {backupHelp ? 'Hide how backups work' : 'How backups work'}
          </Text>
        </Pressable>
        {backupHelp && (
          <View style={{ gap: 8, marginTop: 4 }}>
            <Footnote>
              <Text style={{ fontWeight: '700' }}>iOS backs them up for you, if you let it.</Text>{' '}
              Apple includes an app's data in iCloud Backup, so setting up a
              replacement phone from a backup brings your receipts and their photos
              back with it. That is iOS doing it, not us: we cannot see whether your
              backup is on, and you can switch it off per app in your iCloud
              settings.
            </Footnote>
            <Footnote>
              <Text style={{ fontWeight: '700' }}>Deleting the app deletes them.</Text>{' '}
              That is not a backup situation, it is a delete, and nothing brings them
              back.
            </Footnote>
            <Footnote>
              <Text style={{ fontWeight: '700' }}>An archive is the copy you control.</Text>{' '}
              It holds every receipt and every photo and goes to the share sheet, so
              it can go to iCloud Drive, Dropbox, Google Drive, Files or anywhere else
              you keep things. Restore it here afterwards.
            </Footnote>
          </View>
        )}
      </LedgerSection>

      <LedgerSection n="03" title="Lock">
        <LedgerSwitchRow
          label="Require unlock to open"
          sub="Face ID, Touch ID or your passcode"
          value={lockOn === true}
          disabled={!lockAvailable || lockOn == null}
          onValueChange={(next) => {
            if (!lockAvailable || lockOn == null) return;
            setLockOn(next);
            void setLockEnabled(next);
          }}
        />
        {/* When the lock cannot be used, the reason stays in view: it explains
            a switch that does nothing. */}
        <Footnote>
          {lockAvailable == null
            ? 'Checking what this phone can use.'
            : lockAvailable
              ? 'Asked when TaxTrail opens, and again after a minute away.'
              : 'Unavailable: this phone has no Face ID, Touch ID or passcode set, so there would be no way back in.'}
        </Footnote>
      </LedgerSection>

      <LedgerSection n="04" title="Appearance">
        <LedgerSegment<ThemeChoice>
          label="Appearance"
          options={[['system', 'System'], ['light', 'Light'], ['dark', 'Dark']]}
          value={theme}
          onChange={(v) => { void setThemeChoice(v); }}
        />
        {/* "System" explains itself on a build that honours it. Only an older
            binary, where it cannot follow the phone yet, needs a sentence. */}
        {runningBuild() < 7 && (
          <Footnote>
            Light and Dark work now. System will follow your phone's setting after
            the next app update from the App Store.
          </Footnote>
        )}
      </LedgerSection>

      {/*
        The app learns a sales-tax rate per city and uses it on every later
        receipt there, so one misread percentage keeps being wrong long after
        the parser stopped making that mistake (D-105). Since r52/r53 one city
        is fixed by changing the rate on any of its receipts, so forgetting them
        all is the blunt tool, not the only one (D-112).
      */}
      <LedgerSection n="05" title="Sales tax rates">
        <LedgerRow label="Learned"
          value={cities == null ? '' : cities === 0 ? 'None' : `${cities} ${cities === 1 ? 'city' : 'cities'}`}
          mono={false} />
        {/* Off while there is nothing to forget: the Learned line above says
            None, and an Alert offering to forget it was a question with no
            answer (pre-launch review). */}
        <LedgerRow label="Forget learned rates" busy={busy === 'rates'} disabled={busy != null || !cities}
          onPress={confirmForgetRates} />
        <Footnote>To fix one city, change the rate on any of its receipts.</Footnote>
      </LedgerSection>

      <LedgerSection n="06" title="Help">
        {/*
          Goes through the composer rather than a bare mailto:, so the user can
          attach the diagnostics that make a parser bug fixable, and can see
          exactly what they are attaching. See D-059.
        */}
        {isFeedbackAvailable() && (
          <LedgerRow label="Send feedback" chevron disabled={busy != null} onPress={() => setFeedback(true)} />
        )}
        <LedgerRow label="Email support" value={SUPPORT_EMAIL} mono={false} disabled={busy != null}
          onPress={() => { void Linking.openURL(`mailto:${SUPPORT_EMAIL}`); }} />
        <LedgerRow label="Privacy policy" external disabled={busy != null}
          onPress={() => { void Linking.openURL(`${SITE}/privacy`); }} />
      </LedgerSection>

      {/*
        The two ways a person who likes the app can help it, both theirs to
        start (D-128). The share sheet gets one line and the plain App Store
        link: no referral code, no tracking parameter, and the app never learns
        whether or to whom it went. The rating row is Apple's documented
        persistent link to the write-a-review page, which is the allowed way to
        offer a rating from a button; the system prompt itself never is.
      */}
      <LedgerSection n="07" title="Pass it on">
        <LedgerRow label="Tell a friend about TaxTrail" chevron disabled={busy != null}
          onPress={() => { void tellAFriend(); }} />
        <LedgerRow label="Rate TaxTrail on the App Store" external disabled={busy != null}
          onPress={() => { void openWriteReview(); }} />
        <Footnote>Tell a friend shares one line and the App Store link. Nothing about you or your receipts goes with it.</Footnote>
      </LedgerSection>

      {dev && (
        <LedgerSection n="08" title="Developer">
          {/*
            Both exports are useful to Tyler and misleading to everyone else.
            The JSON backup records image PATHS, which go stale on reinstall:
            it looks like a backup and is not one; the archive is. The
            diagnostics dump is the scanned text, useful only to somebody fixing the
            parser. Hidden rather than removed, because they are how parser bugs
            get fixed at all (D-057).
          */}
          {/* "Scanned text", not "raw OCR text": a receipt read with positions
              keeps the rebuilt lines (D-124). */}
          <LedgerRow label="Parser diagnostics (scanned text)" busy={busy === 'diag'} disabled={busy != null}
            onPress={() => run('diag', () => exportDiagnostics(receipts))} />
          <LedgerRow label="Full JSON backup (data only, no images)" busy={busy === 'backup'} disabled={busy != null}
            onPress={() => run('backup', () => exportBackup(receipts))} />
          <LedgerRow tone="accent" label={
            updateState === 'checking' ? 'Checking…'
              : updateState === 'none' ? 'Up to date · tap to check again'
              : updateState === 'error' ? 'Check failed · tap to retry'
              : 'Check for updates'
          } disabled={busy != null} onPress={checkForUpdate} />
          {/*
            Reads each scan a second way, from where Vision found each word
            (D-114, D-124). Off by default; the default is one constant in
            positions.js. A binary without the module shows the switch off
            and disabled, with the reason, as the lock switch does.
          */}
          <LedgerSwitchRow
            label="Read with positions"
            sub="Puts each price back on the line with its label"
            value={positionsReady && positionsOn === true}
            disabled={!positionsReady || positionsOn == null}
            onValueChange={(next) => {
              if (!positionsReady || positionsOn == null) return;
              setPositionsOn(next);
              setReadWithPositions(next).catch(() => {});
            }}
          />
          <Footnote>
            {positionsReason
              ?? 'Each scan is read both ways, and the rebuilt lines are kept only when the receipt disputes the usual reading but not theirs. Parser diagnostics record which was kept.'}
          </Footnote>
          <LedgerRow label="Turn off developer options" disabled={busy != null} onPress={disableDev} />
          <Footnote>
            Channel {String(Updates.channel ?? 'none')} · runtime {String(Updates.runtimeVersion ?? 'unknown')}
          </Footnote>
          {/* What this binary can do for scanning (D-114): whether it carries
              the positions module and whether Apple's on-device model can run. */}
          <Footnote>{nativeReceiptSummary()}</Footnote>
        </LedgerSection>
      )}

      {/* Unnumbered and ruled in red. Its warning is not folded: it is the
          sentence that has to be read before the button is pressed. */}
      <View style={{ marginTop: 32, borderTopWidth: 1, borderTopColor: T.danger }}>
        <LedgerRow label="Delete all receipts" tone="danger" ruleColor={T.danger}
          busy={busy === 'delete'} disabled={busy != null} onPress={confirmDeleteAll} />
        <Footnote>Cannot be undone. Make an archive first.</Footnote>
      </View>

      <FeedbackComposer
        visible={feedback}
        receipts={receipts}
        kind="general"
        onClose={() => setFeedback(false)}
      />

      {/* The version stamp, once. Summary carries it too; the receipt count
          and "100% on-device" line that sat under it here repeated the header
          badge and the receipts section, and are gone (D-113). */}
      <Pressable onPress={tapVersion} hitSlop={10} style={{ marginTop: 28 }}>
        <Text style={s.version}>{versionStamp()}</Text>
      </Pressable>
      {/* No `!dev` guard: it batches with setDev(true), so the seventh tap's
          confirmation could never render. Nothing shows before the unlock now,
          so this line only ever carries the confirmation itself. */}
      {hint && <Text style={[s.version, { color: T.muted }]}>{hint}</Text>}
    </ScrollView>
  );
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Nov 21, 2026" from an ISO timestamp, in local time. No Intl needed. */
function shortDate(iso: string): string | null {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return null;
  return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

const makeStyles = styled((T) => ({
  version: { color: T.muted2, fontSize: T.fs.xs, textAlign: 'center', marginTop: 6, letterSpacing: 0.3, fontFamily: MONO },
}));
