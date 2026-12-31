/**
 * 088 T016 (FR-020): the people placed by a word, with no line, in the New look: below the
 * households. On your own family a "probably" person is a question, "First, probably your W?", with
 * a tick and a cross (and Aunt / Uncle or Niece / Nephew with a back arrow), "Born Y" and "worked
 * out from Z's family", and today's two error lines; everyone else is a row with their word.
 * The answers and failures are `useProbableAnswer`'s, so New makes Classic's requests. The three
 * dots open the person actions inline under the row (`inlineActions`), as Classic's PersonSheet.
 */
import React from 'react';
import { Pressable, Text, View } from 'react-native';

import { Card } from '../frame/Card';
import { useFrameColours } from '../frame/useFrameColours';
import { NewPersonRow } from '../../components/newLook/NewPersonRow';
import { BackArrowIcon } from '../../components/newLook/icons';
import { InlineButton, InlineFailed } from '../../components/newLook/inlineKit';
import { displayName } from '../../components/family/households';
import { yearsLine } from '../../components/family/yearsLine';
import { wordText } from '../../components/requests/requestsWording';
import { useProbableAnswer } from '../../hooks/useProbableAnswer';
import { shortName } from '../../utils/shortName';
import { rowKeyOf, useInlineActions } from './inlineActions';

// The person actions' row key for these rows (household plus person, as Branch and Everyone).
const BYWORD_KEY = 'byword';

const PROBABLE_WORDS = { AuntOrUncle: 'aunt or uncle', NieceOrNephew: 'niece or nephew' };
const NEUTRAL_CHOICES = { AuntOrUncle: ['Aunt', 'Uncle'], NieceOrNephew: ['Niece', 'Nephew'] };
const probableWordText = (word) => PROBABLE_WORDS[word] || wordText(word);

const layout = {
  card: { paddingVertical: 6, paddingHorizontal: 8, marginBottom: 5 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 8, paddingBottom: 4 },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  iconText: { fontSize: 20, fontWeight: '600' },
  failure: { paddingBottom: 4 },
};

// The star's own touch area, at least 44.
const STAR_TARGET = { minWidth: 44, minHeight: 44 };

function IconButton({ testID, label, glyph, disabled, onPress }) {
  const { panel } = useFrameColours();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[layout.icon, disabled && { opacity: 0.5 }]}
    >
      <Text style={[layout.iconText, { color: panel.text }]}>{glyph}</Text>
    </Pressable>
  );
}

function ProbableBox({ member, accessToken }) {
  const { panel } = useFrameColours();
  const { first } = shortName(member.name);
  const { word, viaName } = member.probable;
  const choices = NEUTRAL_CHOICES[word];
  const { busy, choosing, failure, send, setChoosing, setFailure } = useProbableAnswer(accessToken, member.id);
  return (
    <Card style={layout.card}>
      <View testID="probable-box">
        <NewPersonRow
          name={member.name || ''}
          displayName={`${first}, probably your ${probableWordText(word)}?`}
          uri={member.avatar ?? null}
          lines={[member.birthYear ? `Born ${member.birthYear}` : null, viaName ? `worked out from ${viaName}'s family` : null]}
        >
          {choosing && choices ? (
            <View style={layout.actions}>
              {choices.map((c) => (
                <InlineButton
                  key={c}
                  testID={`probable-word-${c}`}
                  label={c}
                  accessibilityLabel={`${first} is my ${c.toLowerCase()}`}
                  disabled={busy}
                  onPress={() => send('confirmed', c)}
                />
              ))}
              <Pressable
                testID="probable-back"
                accessibilityRole="button"
                accessibilityLabel="Back"
                disabled={busy}
                onPress={() => { setChoosing(false); setFailure(null); }}
                style={layout.icon}
              >
                <BackArrowIcon size={20} color={panel.text} />
              </Pressable>
            </View>
          ) : (
            <View style={layout.actions}>
              <IconButton
                testID="probable-tick"
                glyph={'\u2713'}
                label={`Yes, ${first} is my ${probableWordText(word)}`}
                disabled={busy}
                onPress={() => (choices ? setChoosing(true) : send('confirmed'))}
              />
              <IconButton
                testID="probable-cross"
                glyph={'\u2715'}
                label={`No, ${first} is not my ${probableWordText(word)}`}
                disabled={busy}
                onPress={() => send('dismissed')}
              />
            </View>
          )}
        </NewPersonRow>
        {failure ? <View style={layout.failure}><InlineFailed testID="probable-failure">{failure}</InlineFailed></View> : null}
      </View>
    </Card>
  );
}

function linesOf(member, role) {
  return [
    role ? `(${role})` : null,
    member.with ? `with ${member.with}` : null,
    member.addedByHand ? (yearsLine(member) || null) : null,
    member.addedByHand ? 'Added by hand, no account' : null,
  ];
}

export default function NewByWord({ model }) {
  const { panel } = useFrameColours();
  const { branchData } = model.tree;
  const { isFamilyOf, accessToken } = model.who;
  const { selectedId, starFor, onMemberPress } = model.people;
  const glyphStyle = React.useMemo(() => ({ fontSize: 17, color: panel.text }), [panel.text]);
  const actions = useInlineActions(model);
  const keyOf = (m) => rowKeyOf(BYWORD_KEY, m.id);
  const byWord = branchData?.byWord || [];
  if (byWord.length === 0) return null;
  return (
    <View testID="new-by-word">
      {byWord.map((m) => (m.probable && !isFamilyOf ? (
        <ProbableBox key={m.id} member={m} accessToken={accessToken} />
      ) : (
        <Card key={m.id} style={layout.card}>
          <NewPersonRow
            name={m.name || ''}
            displayName={displayName(m.name || '')}
            uri={m.avatar ?? null}
            lines={linesOf(m, m.relationWord ? wordText(m.relationWord) : null)}
            star={!m.isMe && starFor ? starFor(m.linkedUserId, m.name, STAR_TARGET, glyphStyle) : null}
            onDots={m.isMe ? undefined : actions.dotsFor(keyOf(m), m)}
            selected={selectedId != null && selectedId === m.id}
            onPress={() => onMemberPress(m)}
          >
            {m.isMe ? null : actions.panelFor(keyOf(m))}
          </NewPersonRow>
        </Card>
      )))}
    </View>
  );
}
