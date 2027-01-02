/**
 * RequestCard (039 T023) -- one waiting request, answerable in place.
 *
 * Family with a word: "Lina Haddad" / Lina says: "You're my parent." / Lina is your: [child ▾],
 * pre-filled from `preFilledWord`, changeable to any family word or Something else with an own
 * label. Family with no word (`wordUnset`): the no-word line, the picker empty and Confirm
 * unavailable until a word is chosen (FR-012a). Friend: "Rami wants to be friends." and no picker.
 * Buttons: Confirm · Decline. Block lives in a ⋯ on the card (T034, FR-022) opening `BlockSheet` -- never a button
 * on the card itself; the ⋯ shows only when `onBlock` is given, `checkInvitation` feeds the FR-023c reminder.
 *
 * Presentational: `onConfirm(body)` gets the respond body, `onDecline()` none; the parent owns
 * the calls. Every line comes from `requestsWording.js`.
 *
 * `colours` (086 T021, FR-041; optional): the New frame's panel set, `useFrameColours().panel`.
 * Given, the card has a 1px `line` edge over the `card` gradient, its words are `text`, its answers
 * are pills (12px, 1px line, card fill, 16px corners) and the first answer is `strong` with white
 * (`palette.onPrimary`). Absent: today's look exactly. `colouredStyles` and `ColourFill` below are
 * shared with the other parts the Suggestions view draws.
 */

import React from 'react';
import { Ionicons } from '@expo/vector-icons';
import { View, Text, TextInput, TouchableOpacity } from 'react-native';
import Avatar from '../Avatar';
import BlockSheet from './BlockSheet';
import { useRequestCard, ELSE } from './useRequestCard';
import {
  CHOOSE_WORD_PLACEHOLDER,
  CLAIM_NOT_THEM_BUTTON,
  CLAIM_YES_BUTTON,
  claimLine,
  CONFIRM_BUTTON,
  WITHDRAW_REQUEST_BUTTON,
  changeMyWordButton,
  counterQuestionLine,
  DECLINE_BUTTON,
  FAMILY_WORD_CHOICES,
  OWN_WORD_LABEL,
  REQUEST_ANSWER_FAILED_TEXT,
  SOMETHING_ELSE_TEXT,
  moreOptionsLabel,
  requestLine,
  wordChangeLine,
  yourWordLabel,
} from './requestsWording';
import { makeStyles } from '../../theme/makeStyles';
import { useLook } from '../../theme/LookProvider';
import { placeholderColour } from '../../theme/placeholderColour';
import { Gradient } from '../../screenStyles/frame/Gradient';

const CARD_RADIUS = 14; // 110 FR-017 (was 8): the New look's cards, lined up with Home's
const PILL_RADIUS = 16; // FR-041

/**
 * 086 T021: the New look's style pieces from a panel set (`useFrameColours().panel`; keys used:
 * `card`, `line`, `strong`, `text`, `selected`), or null when there is none -- today's look.
 * Each piece is laid over today's style, so only colours, edges, corners and pill words change.
 */
export function colouredStyles(colours, onPrimary) {
  if (!colours) return null;
  return {
    card: { borderWidth: 1, borderColor: colours.line, borderRadius: CARD_RADIUS, backgroundColor: colours.card[0] },
    cardRadius: CARD_RADIUS - 1,
    pill: { borderWidth: 1, borderColor: colours.line, borderRadius: PILL_RADIUS, backgroundColor: colours.card[0], paddingVertical: 6 },
    pillRadius: PILL_RADIUS - 1,
    strong: { backgroundColor: colours.strong, borderColor: colours.strong },
    pillText: { fontSize: 12, color: colours.text },
    strongText: { color: onPrimary },
    disabled: { opacity: 0.4 },
    text: { color: colours.text },
    quiet: { color: colours.text, opacity: 0.75 },
    selected: { backgroundColor: colours.selected },
    iconColour: colours.text,
  };
}

/** The card gradient behind a coloured card or pill; nothing for a strong one or without colours. */
export function ColourFill({ colours, radius, hidden = false }) {
  if (!colours || hidden) return null;
  return <Gradient colors={colours.card} radius={radius} />;
}

const Answer = ({ label, onPress, primary, disabled, testID, colours, look }) => {
  const styles = useStyles();
  const style = look
    ? [styles.answer, look.pill, primary && look.strong, disabled && look.disabled]
    : [styles.answer, primary && styles.answerPrimary, disabled && styles.answerDisabled];
  const textStyle = look
    ? [styles.answerText, look.pillText, primary && look.strongText]
    : [styles.answerText, primary && styles.answerTextPrimary, disabled && styles.answerTextDisabled];
  return (
  <TouchableOpacity
    style={style}
    onPress={onPress}
    disabled={disabled}
    accessibilityRole="button"
    accessibilityState={{ disabled: !!disabled }}
    testID={testID}
  >
    <ColourFill colours={colours} radius={look?.pillRadius} hidden={primary} />
    <Text style={textStyle}>{label}</Text>
  </TouchableOpacity>
  );
};

export default function RequestCard({
  item, busy = false, failed = false, onConfirm, onDecline,
  subtitle, confirmLabel = CONFIRM_BUTTON, declineLabel = DECLINE_BUTTON,
  onWithdraw, wordRequired = false, onBlock, blockBusy = false, blockFailed = false, checkInvitation,
  colours,
}) {
  const styles = useStyles();
  const { look, palette } = useLook();
  const nl = colouredStyles(colours, palette.onPrimary);
  const answerColours = { colours, look: nl };
  const id = item?.id;
  const from = item?.from ?? {};
  const {
    blockOpen, setBlockOpen, counter, claim, wordChange, fitting, quick, choiceOfTwo, unset,
    claimUnset, showPicker, choice, open, setOpen, own, setOwn, ownTrimmed, chosen, hasWord, canConfirm, shownWord,
    confirm, pick,
  } = useRequestCard({ item, busy, subtitle, onConfirm, wordRequired });

  return (
    <View style={[styles.card, nl?.card]} testID={`request-card-${id}`}>
      <ColourFill colours={colours} radius={nl?.cardRadius} />
      <View style={styles.person}>
        <Avatar src={from.avatarUrl} name={from.name} size={44} />
        <View style={styles.who}>
          {!unset && <Text style={[styles.name, nl?.text]}>{from.name}</Text>}
          <Text style={[styles.line, nl?.text]} testID={`request-line-${id}`}>
            {subtitle ?? (wordChange ? wordChangeLine(from.name, item?.proposedWord, item?.theirWord) : claim ? claimLine(from.name) : quick
              ? counterQuestionLine(from.name, item.yourWord, item.theirWord)
              : requestLine(from.name, item?.kind, unset ? null : item?.theirWord))}
          </Text>
        </View>
        {onBlock && (
          <TouchableOpacity
            style={styles.more}
            onPress={() => setBlockOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={moreOptionsLabel(from.name)}
            testID={`request-more-${id}`}
          >
            <Ionicons name="ellipsis-horizontal" size={20} color={nl ? nl.iconColour : palette.textSlateMuted} />
          </TouchableOpacity>
        )}
      </View>
      {showPicker && (
        <View style={styles.pickerRow}>
          <Text style={[styles.pickerLabel, nl?.quiet]}>{yourWordLabel(from.name)}</Text>
          <TouchableOpacity
            style={[styles.pickerButton, nl && { borderColor: colours.line }]}
            onPress={() => setOpen((o) => !o)}
            accessibilityRole="button"
            testID={`request-word-${id}`}
          >
            <Text style={[styles.pickerValue, nl?.text]}>
              {`${hasWord ? shownWord : CHOOSE_WORD_PLACEHOLDER} \u25BE`}
            </Text>
          </TouchableOpacity>
        </View>
      )}
      {showPicker && open && (
        <View style={[styles.options, nl && { backgroundColor: colours.card[0], borderWidth: 1, borderColor: colours.line }]} testID={`request-options-${id}`}>
          {FAMILY_WORD_CHOICES.map((c) => (
            <TouchableOpacity
              key={c.relationship}
              style={[styles.option, choice.key === c.relationship && (nl ? nl.selected : styles.optionSelected)]}
              onPress={() => pick(c.relationship)}
              accessibilityRole="button"
              accessibilityState={{ selected: choice.key === c.relationship }}
              testID={`request-option-${id}-${c.relationship}`}
            >
              <Text style={[styles.optionLabel, nl?.text]}>{c.label}</Text>
            </TouchableOpacity>
          ))}
          <TouchableOpacity
            style={[styles.option, choice.key === ELSE && (nl ? nl.selected : styles.optionSelected)]}
            onPress={() => pick(ELSE)}
            accessibilityRole="button"
            accessibilityState={{ selected: choice.key === ELSE }}
            testID={`request-option-${id}-else`}
          >
            <Text style={[styles.optionLabel, nl?.text]}>{SOMETHING_ELSE_TEXT}</Text>
          </TouchableOpacity>
        </View>
      )}
      {showPicker && choice.key === ELSE && (
        <TextInput
          style={styles.ownInput}
          value={own}
          onChangeText={setOwn}
          placeholder={OWN_WORD_LABEL}
          placeholderTextColor={placeholderColour({ look, palette })}
          accessibilityLabel={OWN_WORD_LABEL}
          maxLength={50}
          testID={`request-own-${id}`}
        />
      )}
      {failed && <Text style={styles.failed} testID={`request-failed-${id}`}>{REQUEST_ANSWER_FAILED_TEXT}</Text>}
      <View style={styles.answers}>
        {choiceOfTwo ? fitting.map((f) => (
          <Answer
            {...answerColours}
            key={f.relationship}
            label={changeMyWordButton(f.word)}
            disabled={busy}
            onPress={() => { if (!busy) onConfirm?.({ relationship: f.relationship }); }}
            testID={`request-change-${id}-${f.relationship}`}
          />
        )) : (
          <Answer
            {...answerColours}
            label={claim ? CLAIM_YES_BUTTON : quick ? changeMyWordButton(fitting[0].word) : confirmLabel}
            primary
            disabled={quick ? busy : !canConfirm}
            onPress={confirm}
            testID={`request-confirm-${id}`}
          />
        )}
        {counter ? (
          <Answer {...answerColours} label={WITHDRAW_REQUEST_BUTTON} disabled={busy} onPress={() => onWithdraw?.()} testID={`request-withdraw-${id}`} />
        ) : (
          <Answer {...answerColours} label={claim ? CLAIM_NOT_THEM_BUTTON : declineLabel} disabled={busy} onPress={() => onDecline?.()} testID={`request-decline-${id}`} />
        )}
      </View>
      {onBlock && (
        <BlockSheet
          visible={blockOpen}
          name={from.name}
          avatar={from.avatarUrl}
          checkInvitation={checkInvitation}
          busy={blockBusy}
          failed={blockFailed}
          onConfirm={() => onBlock()}
          onClose={() => setBlockOpen(false)}
        />
      )}
    </View>
  );
}

const useStyles = makeStyles((p) => ({
  card: { marginBottom: 12, padding: 16, borderRadius: 16, backgroundColor: p.card },
  person: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  who: { marginLeft: 12, flex: 1 },
  more: { padding: 8 },
  name: { fontSize: 16, fontWeight: '600', color: p.textInk },
  line: { fontSize: 14, color: p.text, marginTop: 2 },
  pickerRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  pickerLabel: { fontSize: 14, color: p.textSlateMuted },
  pickerButton: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10, borderWidth: 1, borderColor: p.primaryText },
  pickerValue: { fontSize: 15, fontWeight: '600', color: p.primaryText },
  options: { marginTop: 8, borderRadius: 12, backgroundColor: p.fillGroupedOnPanel, padding: 4 },
  option: { paddingVertical: 8, paddingHorizontal: 10, borderRadius: 8 },
  optionSelected: { backgroundColor: p.requestTint },
  optionLabel: { fontSize: 15, color: p.textInk },
  ownInput: { marginTop: 8, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, borderWidth: 1, borderColor: p.lineSlateStrong, fontSize: 15, color: p.textStrong },
  failed: { fontSize: 13, color: p.dangerStrong, marginTop: 8 },
  answers: { flexDirection: 'row', gap: 8, marginTop: 12 },
  answer: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 12, backgroundColor: p.fillGroupedOnPanel },
  answerPrimary: { backgroundColor: p.primary },
  answerDisabled: { backgroundColor: p.fillDisabledSlate },
  answerText: { fontSize: 15, fontWeight: '600', color: p.textSlateMuted },
  answerTextPrimary: { color: p.onPrimary },
  answerTextDisabled: { color: p.textSlateFaint },
}));
