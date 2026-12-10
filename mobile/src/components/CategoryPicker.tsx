// Full-screen category picker.
//
// Replaces an inline dropdown that set maxHeight on a plain View — which in
// React Native does not clip or scroll its children, so all 29 categories
// rendered and painted over the notes field and the Save/Discard buttons.
//
// A modal is also the better shape here regardless of that bug: 29 options do
// not fit a cramped inline box, and a nested vertical ScrollView inside the
// form's own ScrollView fights it for gestures on iOS. Full height also means
// the keyboard is dismissed rather than competing for space.
//
// In the Ledger look since r59 (D-113): the 29 categories sit in the seven
// groups the classifier already defines (Everyday Operations, Vehicle &
// Travel...), each a ruled section, so the one you want is found by its kind
// before it is found by scrolling.
import React, { useMemo } from 'react';
import { Modal, SectionList, View } from 'react-native';
import Icon from './Icon';
import { LedgerRow, LedgerSection, LedgerSheetHeader } from './Ledger';
import { useTheme } from '../lib/theme';
const C = require('../lib/classifier.js');

// name -> group, in the classifier's own order.
const GROUP_OF: Record<string, string> = {};
(C.CATEGORIES as { name: string; group: string }[]).forEach((c) => { GROUP_OF[c.name] = c.group; });

interface Props {
  visible: boolean;
  categories: string[];
  /** name -> Schedule C line description */
  lineFor: Record<string, string>;
  selected: string;
  title?: string;
  onSelect: (name: string) => void;
  onClose: () => void;
}

export function CategoryPicker({
  visible, categories, lineFor, selected, title = 'Tax category', onSelect, onClose,
}: Props) {
  const T = useTheme();
  const sections = useMemo(() => {
    const order: string[] = [];
    const byGroup: Record<string, string[]> = {};
    categories.forEach((name) => {
      const g = GROUP_OF[name] || 'Other';
      if (!byGroup[g]) { byGroup[g] = []; order.push(g); }
      byGroup[g].push(name);
    });
    return order.map((g) => ({ title: g, data: byGroup[g] }));
  }, [categories]);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: T.bg }}>
        <LedgerSheetHeader title={title} actionLabel="Cancel" onAction={onClose} />
        <SectionList
          sections={sections}
          keyExtractor={(name) => name}
          initialNumToRender={40}
          stickySectionHeadersEnabled={false}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}
          renderSectionHeader={({ section }) => <LedgerSection title={section.title} style={{ marginTop: 22 }} />}
          renderItem={({ item }) => {
            const active = item === selected;
            return (
              <LedgerRow
                label={item}
                sub={lineFor[item] || undefined}
                tone={active ? 'accent' : 'normal'}
                onPress={() => { onSelect(item); onClose(); }}
                right={active ? <Icon name="checkmark" size={20} color={T.accent} /> : undefined}
                accessibilityLabel={active ? `${item}, chosen` : item}
              />
            );
          }}
        />
      </View>
    </Modal>
  );
}
