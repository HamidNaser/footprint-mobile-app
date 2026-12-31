/**
 * 088 T009: the three-dots actions, drawn under a person in the New look (no Modal, no sheet, no dim).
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
import { Pressable, Text, View } from 'react-native';

import { useFrameColours } from '../../screenStyles/frame/useFrameColours';
import { labelFor } from '../family/PersonSheet';
import { NewInitialsCircle } from './NewInitialsCircle';
import { NewInlineBlock } from './NewInlineBlock';
import { NewInlineChangeWord } from './NewInlineChangeWord';
import { NewInlineRemove } from './NewInlineRemove';
import { InlineArea, InlineButton, InlineText, InlineTitle, inlineLayout } from './inlineKit';

const VIEW_OF_ROW = { viewDetails: 'details', changeWord: 'word', removeFamily: 'remove', removeFriend: 'remove', block: 'block' };
const HANDLER_OF_ROW = {
  viewProfile: 'onViewProfile', showFamily: 'onShowFamily', editBox: 'onEdit', suggestBox: 'onSuggest', joinedInto: 'onJoined',
};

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

export function NewPersonActions({ person, kind, rows = [], view = 'list', onView, details, handlers = {}, onClose }) {
  const { panel } = useFrameColours();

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
              style={[inlineLayout.choice, { borderColor: panel.line, backgroundColor: panel.card[0] }, !row.enabled && { opacity: 0.5 }]}
            >
              <Text style={[inlineLayout.title, { color: panel.text }]}>{label}</Text>
            </Pressable>
            {row.reason ? <InlineText testID={`${id}-reason`}>{row.reason}</InlineText> : null}
          </View>
        );
      })}
      <View style={inlineLayout.buttonRow}>
        <InlineButton testID="person-actions-cancel" label="Cancel" onPress={onClose} />
      </View>
    </InlineArea>
  );
}

export default NewPersonActions;
