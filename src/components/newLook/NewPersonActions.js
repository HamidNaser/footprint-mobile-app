/**
 * 088 T009: the three-dots actions in the New look. Without `sheet` they draw under a person's row
 * (no Modal, no dim), as Branch, Friends and requests use them; with `sheet` (126 T004) they are the
 * content of Everyone's bottom sheet (`EveryoneActionsSheet`, which owns the Modal and the dim): each
 * row has its outline icon in the accent, and Cancel is centred, 48 high on Android and 44 on iOS.
 * Rows, labels and greyed reasons are PersonSheet's (`labelFor` is its own); a disabled row does nothing.
 * `view` is 'list' | 'details' | 'word' | 'remove' | 'block'; the host owns it and `onView` changes it.
 * View profile, Show family, Edit, Suggest and Joined call `handlers`; details, word, remove and block
 * call `onView(view)` and draw in place. Cancel and Close call `onClose`, as today's sheet does.
 *
 * Beyond the contract's five handlers, `handlers` may carry the results the inline parts report:
 * `onRemove(reason)`, `onBlocked`, `onProposed`. The person may carry `linkId` (remove, word),
 * `pendingWord`, and `userId` or `linkedUserId` (block).
 */
import React from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useFrameColours } from '../../screenStyles/frame/useFrameColours';
import { useLook } from '../../theme/LookProvider';
import { labelFor } from '../family/PersonSheet';
import { NewInitialsCircle } from './NewInitialsCircle';
import { NewInlineBlock } from './NewInlineBlock';
import { NewInlineChangeWord } from './NewInlineChangeWord';
import { NewInlineRemove } from './NewInlineRemove';
import { InlineArea, InlineButton, InlineSheetContext, InlineText, InlineTitle, inlineLayout } from './inlineKit';

const VIEW_OF_ROW = { viewDetails: 'details', changeWord: 'word', removeFamily: 'remove', removeFriend: 'remove', block: 'block' };
const HANDLER_OF_ROW = {
  viewProfile: 'onViewProfile', showFamily: 'onShowFamily', editBox: 'onEdit', suggestBox: 'onSuggest', joinedInto: 'onJoined',
};

// 126 T004: the outline icon of each action row, drawn only with `sheet`.
const ICON_OF_ROW = {
  viewProfile: 'person-circle-outline',
  viewDetails: 'information-circle-outline',
  editBox: 'create-outline',
  suggestBox: 'chatbox-ellipses-outline',
  joinedInto: 'git-merge-outline',
  showFamily: 'people-outline',
  changeWord: 'pricetag-outline',
  removeFamily: 'person-remove-outline',
  removeFriend: 'person-remove-outline',
  block: 'ban-outline',
};
const SHEET_ROW = { borderRadius: 12, paddingVertical: 13, flexDirection: 'row', alignItems: 'center', gap: 12 };
const SHEET_LABEL = { fontSize: 16, lineHeight: 21, fontWeight: '600', flexShrink: 1 };

function yearsLabel(birthYear, deathYear) {
  if (birthYear && deathYear) return `${birthYear} – ${deathYear}`;
  if (deathYear) return `Died ${deathYear}`;
  if (birthYear) return `Born ${birthYear}`;
  return null;
}

function Details({ person, details, onClose }) {
  const years = yearsLabel(details?.birthYear, details?.deathYear);
  const recordedBy = details?.recordedByFirstName;
  return (
    <InlineArea testID="person-actions-details">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <NewInitialsCircle name={person?.name} uri={person?.avatar} />
        <View style={{ flex: 1 }}>
          <InlineTitle testID="person-actions-details-name">{person?.name}</InlineTitle>
          {years ? <InlineText testID="person-actions-details-years">{years}</InlineText> : null}
        </View>
      </View>
      {recordedBy ? <InlineText testID="person-actions-details-recorded-by">{`Recorded by ${recordedBy}`}</InlineText> : null}
      <View style={inlineLayout.buttonRow}>
        <InlineButton testID="person-actions-details-close" label="Close" onPress={onClose} />
      </View>
    </InlineArea>
  );
}

export function NewPersonActions({ person, kind, rows = [], view = 'list', onView, details, handlers = {}, onClose, sheet = false }) {
  const { panel } = useFrameColours();
  const { palette } = useLook();

  // A follow-up step is the same step as today; under `sheet` it takes the sheet's look (inlineKit).
  const followUp = () => {
    if (view === 'details') return <Details person={person} details={details} onClose={onClose} />;
    if (view === 'remove') {
      const target = { linkId: person?.linkId, name: person?.name, avatar: person?.avatar };
      return <NewInlineRemove kind={kind} target={target} onRemove={handlers.onRemove} onClose={onClose} />;
    }
    if (view === 'block') {
      const blockee = { userId: person?.userId ?? person?.linkedUserId, name: person?.name, avatar: person?.avatar };
      return <NewInlineBlock person={blockee} onBlocked={handlers.onBlocked} onClose={onClose} />;
    }
    if (view === 'word') {
      const target = { linkId: person?.linkId, name: person?.name, avatar: person?.avatar };
      return <NewInlineChangeWord target={target} pendingWord={person?.pendingWord} onProposed={handlers.onProposed} onClose={onClose} />;
    }
    return null;
  };
  const step = followUp();
  if (step) return sheet ? <InlineSheetContext.Provider value>{step}</InlineSheetContext.Provider> : step;

  return (
    <InlineArea testID="person-actions">
      {rows.map((row) => {
        const label = labelFor(row.kind, person);
        const id = `person-actions-row-${row.kind}`;
        const press = () => {
          if (!row.enabled) return;
          const next = VIEW_OF_ROW[row.kind];
          if (next) onView?.(next);
          else handlers[HANDLER_OF_ROW[row.kind]]?.();
        };
        return (
          <View key={row.kind}>
            <Pressable
              testID={id}
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityState={{ disabled: !row.enabled }}
              disabled={!row.enabled}
              onPress={press}
              style={[inlineLayout.choice, sheet && SHEET_ROW, { borderColor: panel.line, backgroundColor: panel.card[0] }, !row.enabled && { opacity: 0.5 }]}
            >
              {sheet && ICON_OF_ROW[row.kind] ? <Ionicons name={ICON_OF_ROW[row.kind]} size={22} color={panel.accent} /> : null}
              <Text style={[inlineLayout.title, sheet && SHEET_LABEL, { color: panel.text }]}>{label}</Text>
            </Pressable>
            {row.reason ? <InlineText testID={`${id}-reason`}>{row.reason}</InlineText> : null}
          </View>
        );
      })}
      {sheet ? (
        <Pressable
          testID="person-actions-cancel"
          accessibilityRole="button"
          accessibilityLabel="Cancel"
          onPress={onClose}
          style={{ minHeight: Platform.OS === 'android' ? 48 : 44, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text style={[SHEET_LABEL, { color: palette.textSecondary }]}>Cancel</Text>
        </Pressable>
      ) : (
        <View style={inlineLayout.buttonRow}>
          <InlineButton testID="person-actions-cancel" label="Cancel" onPress={onClose} />
        </View>
      )}
    </InlineArea>
  );
}

export default NewPersonActions;
