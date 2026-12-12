/*
 * Send feedback, with the user choosing exactly what goes with it.
 *
 * The privacy reasoning is in `src/lib/feedback.js` and D-059, and it decides
 * the shape of this screen: every attachment is off until ticked, each is named
 * in plain words, and the final Send happens in Apple's own Mail composer where
 * the user sees their own address, the body, and every attachment before it
 * goes. That is what keeps the privacy label down to purchases alone (D-022).
 *
 * The one thing this must never do is attach something the user did not tick.
 */
import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator, Alert, Modal, Pressable, ScrollView, Text, TextInput, View,
} from 'react-native';
import Icon from './Icon';
import * as FileSystem from 'expo-file-system/legacy';
import { resolveImage } from '../lib/images';
import { styled, useTheme, type Palette } from '../lib/theme';
import { Footnote, LedgerButton, LedgerSection, LedgerSheetHeader, LedgerSwitchRow } from './Ledger';
import type { Receipt } from '../lib/db';
import { writeDiagnosticsFile } from '../lib/exportShare';
import { versionStamp } from '../lib/version';
const F = require('../lib/feedback.js');

const SUPPORT_EMAIL = 'support@taxtrail.app';

/*
 * expo-mail-composer is reached through a guarded require, never a static
 * import.
 *
 * An `eas update` reaches every binary sharing this runtimeVersion, and
 * build 3 was compiled without this module. A static `import` is evaluated at
 * module load, so on build 3 it would throw before any app code ran — and
 * expo-updates has nothing to fall back to on a fresh install, which makes that
 * crash terminal (D-062). Build 4 died of exactly this shape of mistake.
 *
 * Same pattern as `isRestoreAvailable()` in exportShare.ts: ask, do not assume,
 * and hide the control rather than offering one that cannot work.
 */
function mailComposer(): any | null {
  try {
    const m = require('expo-mail-composer');
    return typeof m?.composeAsync === 'function' ? m : null;
  } catch {
    return null;
  }
}

/** Whether this binary can compose mail at all. The caller hides the entry
 *  point when it cannot, so nobody taps a button that dead-ends. */
export function isFeedbackAvailable(): boolean {
  return mailComposer() != null;
}

/*
 * Declared at module scope, not inside the render body.
 *
 * A component defined in a render is a new component TYPE on every render, so
 * React unmounts and remounts its whole subtree rather than updating it. This
 * one sits next to a multiline TextInput that calls setState on every
 * keystroke, so both checkbox rows were being torn down and rebuilt per
 * character typed.
 */
/* An attachment: the system switch, as everywhere else in the app (D-113). */
function Check({ on, onToggle, label, detail }: {
  on: boolean; onToggle: () => void; label: string; detail: string;
  T?: Palette; s?: unknown;
}) {
  return <LedgerSwitchRow label={label} sub={detail} value={on} onValueChange={onToggle} />;
}

export default function FeedbackComposer({ visible, receipts, kind, onClose }: {
  visible: boolean;
  receipts: Receipt[];
  /** 'scan' when reporting a specific receipt, 'general' from Settings. */
  kind: 'scan' | 'general';
  onClose: () => void;
}) {
  const T = useTheme();
  const s = makeStyles(T);
  const [message, setMessage] = useState('');
  const [withDiagnostics, setWithDiagnostics] = useState(false);
  const [withImages, setWithImages] = useState(false);
  const [sending, setSending] = useState(false);

  const imageCount = useMemo(
    () => receipts.filter((r) => r.imagePath).length,
    [receipts],
  );
  // What the diagnostics cover: the one receipt being reported, or all of them.
  const whose = kind === 'scan' && receipts.length === 1
    ? 'this receipt'
    : `your ${receipts.length} receipt${receipts.length === 1 ? '' : 's'}`;

  const reset = useCallback(() => {
    setMessage(''); setWithDiagnostics(false); setWithImages(false);
    onClose();
  }, [onClose]);

  const send = useCallback(async () => {
    setSending(true);
    try {
      const MailComposer = mailComposer();
      if (!MailComposer) {
        Alert.alert(
          'Not available in this version',
          `This build of TaxTrail cannot open the Mail composer. Write to ${SUPPORT_EMAIL} instead.`,
        );
        return;
      }
      if (!(await MailComposer.isAvailableAsync())) {
        Alert.alert(
          'No mail account',
          `This device has no mail account set up. Write to ${SUPPORT_EMAIL} from wherever you read email.`,
        );
        return;
      }

      const attachments: string[] = [];
      if (withDiagnostics) attachments.push(await writeDiagnosticsFile(receipts));

      let attachedImages = 0;
      let skippedImages = 0;
      let missingImages = 0;
      // The switch is hidden when there is no photo, so a stale "on" from an
      // earlier report must not count either.
      const sendImages = withImages && imageCount > 0;
      if (sendImages) {
        // Sizes have to be read before choosing, because the cap is in bytes.
        // `resolveImage` first: a row holds `receipts/x.jpg`, which has no
        // scheme, so getInfoAsync reports it missing and every photograph is
        // silently dropped from a report that still says it attached them.
        const sized = await Promise.all(
          receipts.filter((r) => r.imagePath).map(async (r) => {
            const uri = resolveImage(r.imagePath);
            try {
              const info = uri ? await FileSystem.getInfoAsync(uri) : null;
              return { ...r, uri, size: info?.exists ? (info.size ?? 0) : 0 };
            } catch {
              return { ...r, uri, size: 0 };
            }
          }),
        );
        const picked = F.selectImages(sized);
        for (const r of picked.chosen) if (r.uri) attachments.push(r.uri);
        attachedImages = picked.chosen.length;
        // A file that could not be found is a drop too. selectImages only
        // counts what the size cap removed, so without this the report says
        // "Sent." while quietly carrying fewer pictures than were ticked.
        missingImages = sized.filter((r) => r.size === 0).length;
        skippedImages = picked.skipped;
      }

      const result = await MailComposer.composeAsync({
        recipients: [SUPPORT_EMAIL],
        subject: F.buildSubject(kind, versionStamp()),
        body: F.buildBody({
          message,
          version: versionStamp(),
          receiptCount: receipts.length,
          includeDiagnostics: withDiagnostics,
          includeImages: sendImages,
          imageCount: attachedImages,
        }),
        attachments,
      });

      // Nothing has been sent yet at the point composeAsync returns on a
      // cancel — the composer is the last gate, and the user is allowed to
      // change their mind there. Only say something on a real send.
      if (result.status === 'sent') {
        const notes = [];
        if (skippedImages > 0) {
          notes.push(`${skippedImages} image${skippedImages === 1 ? ' was' : 's were'} left out to keep the email under the size most mail providers accept.`);
        }
        if (missingImages > 0) {
          notes.push(`${missingImages} photograph${missingImages === 1 ? ' could' : 's could'} not be found on this device and ${missingImages === 1 ? 'was' : 'were'} not attached.`);
        }
        Alert.alert('Thank you', ['Sent.', ...notes].join(' '));
        reset();
      } else {
        onClose();
      }
    } catch (e) {
      console.warn('feedback failed', e);
      Alert.alert('Could not open Mail', String(e));
    } finally {
      setSending(false);
    }
  }, [kind, message, receipts, withDiagnostics, withImages, imageCount, reset, onClose]);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={s.sheet}>
        <LedgerSheetHeader
          title={kind === 'scan' ? 'Report a scanning problem' : 'Send feedback'}
          actionLabel="Cancel" onAction={onClose} />
        <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 60 }}
          keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
          <Text style={s.label}>MESSAGE</Text>
          <TextInput
            style={s.input}
            multiline
            value={message}
            onChangeText={setMessage}
            placeholder={kind === 'scan'
              ? 'What did it get wrong, and what should it have been?'
              : 'What would you like to tell us?'}
            placeholderTextColor={T.muted2}
            accessibilityLabel="Message"
          />

          <LedgerSection title="Attach (optional)">
            <Check
              on={withDiagnostics}
              onToggle={() => setWithDiagnostics(!withDiagnostics)}
              label={F.ATTACHMENT_LABELS.diagnostics}
              detail={`The text the scanner read from ${whose}, and what it made of it. With it, a receipt that read wrongly can be fixed. It includes merchant names and amounts.`}
            />
            {/*
              Not offered when there is no photo to send: a live switch beside
              "0 photos" attached nothing (pre-launch review). On the scanning
              problem sheet the title already says what the photo is for, so
              the detail does not say it again.
            */}
            {imageCount > 0 && (
              <Check
                on={withImages}
                onToggle={() => setWithImages(!withImages)}
                label={F.ATTACHMENT_LABELS.images}
                detail={kind === 'scan'
                  ? `${imageCount} photo${imageCount === 1 ? '' : 's'}. The picture usually shows why a receipt read badly when the text alone does not.`
                  : `${imageCount} photo${imageCount === 1 ? '' : 's'}. Only useful for a scanning problem. The picture usually shows why a receipt read badly when the text alone does not.`}
              />
            )}
          </LedgerSection>

          {/*
            Stated plainly, because the label depends on it being true. See D-059
            and Apple's optional-disclosure criteria.
          */}
          <Footnote>
            Nothing is attached unless you switch it on, and nothing is sent until you
            tap Send in the Mail app, where you will see your own address, the
            message, and every attachment. TaxTrail has no servers and uploads
            nothing on its own.
          </Footnote>

          <LedgerButton
            label={sending ? 'Opening Mail…' : 'Continue to Mail'}
            disabled={sending || !message.trim()}
            onPress={send}
            style={{ marginTop: 22 }}
          />
        </ScrollView>
      </View>
    </Modal>
  );
}

const makeStyles = styled((T) => ({
  sheet: { flex: 1, backgroundColor: T.bg },
  label: { color: T.muted2, fontSize: T.fs.xs, letterSpacing: 0.8, marginTop: 22, marginBottom: 6, fontWeight: '700' },
  input: {
    backgroundColor: T.bg2, borderColor: T.line, borderWidth: 1,
    color: T.text, padding: 12, fontSize: T.fs.body, minHeight: 110, textAlignVertical: 'top',
  },
}));
