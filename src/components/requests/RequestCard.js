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
 */

import React, { useState } from 'react';
import { useBusyWhile } from '../../services/busyRegistry';
import { Ionicons } from '@expo/vector-icons';
import { View, Text, TextInput, TouchableOpacity } from 'react-native';
import Avatar from '../Avatar';
import BlockSheet from './BlockSheet';
import { fittingWords, fitsWord } from './wordFit';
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
  relationshipNameOf,
  requestLine,
  wordChangeLine,
  yourWordLabel,
} from './requestsWording';
import { makeStyles } from '../../theme/makeStyles';
import { useLook } from '../../theme/LookProvider';
import { placeholderColour } from '../../theme/placeholderColour';

const ELSE = 'else';

/**
 * The picker's opening choice for a pre-filled word (an enum name, ruling E-1): a listed relationship, else the
 * custom word as an own word.
 */
function initialChoice(word) {
  if (typeof word !== 'string' || !word.trim()) return { key: null, own: '' };
  const name = relationshipNameOf(word);
  const match = name && FAMILY_WORD_CHOICES.find((c) => c.relationship === name);
  return match ? { key: match.relationship, own: '' } : { key: ELSE, own: word.trim() };
}

const Answer = ({ label, onPress, primary, disabled, testID }) => {
  const styles = useStyles();
  return (
  <TouchableOpacity
    style={[styles.answer, primary && styles.answerPrimary, disabled && styles.answerDisabled]}
    onPress={onPress}
    disabled={disabled}
    accessibilityRole="button"
    accessibilityState={{ disabled: !!disabled }}
    testID={testID}
  >
    <Text style={[styles.answerText, primary && styles.answerTextPrimary, disabled && styles.answerTextDisabled]}>{label}</Text>
  </TouchableOpacity>
  );
};

export default function RequestCard({
  item, busy = false, failed = false, onConfirm, onDecline,
  subtitle, confirmLabel = CONFIRM_BUTTON, declineLabel = DECLINE_BUTTON,
  onWithdraw, wordRequired = false, onBlock, blockBusy = false, blockFailed = false, checkInvitation,
}) {
  const styles = useStyles();
  const { look, palette } = useLook();
  const [blockOpen, setBlockOpen] = useState(false);
  const id = item?.id;
  const from = item?.from ?? {};
  const isFamily = item?.kind === 'family';
  // `subtitle` (a declined row) replaces the "says" line; the word picker is then always pre-filled, never withheld.
  // Counter-question (T044): I am the sender and the two words do not fit. With my word and a word that fits
  // theirs, one button changes it; where two fit (their aunt / uncle, niece / nephew -- 039 Q1), two equal buttons, so
  // the person picks rather than the card guessing a gender. Otherwise (no word of mine yet) the picker offers words
  // and Confirm waits for a fitting one.
  const counter = item?.type === 'counter_question';
  const claim = item?.type === 'claim';
  // A word change (T056): Confirm . Decline; once the server says my word is needed (400 word_required), my own word list.
  const wordChange = item?.type === 'word_change';
  const fitting = counter ? fittingWords(item?.theirWord) : [];
  const quick = counter && !!item?.yourWord && fitting.length > 0;
  const choiceOfTwo = quick && fitting.length > 1;
  const unset = !subtitle && isFamily && !claim && !wordChange && (item?.wordUnset === true || !item?.theirWord);
  // A claim (T065): the sender's own word; with none on a family link, the word list on the same card (FR-007a).
  const claimUnset = claim && isFamily && (item?.wordUnset === true || !item?.theirWord);
  const showPicker = isFamily && !quick && (wordChange ? wordRequired : (!claim || claimUnset));
  const needsWord = isFamily && (wordChange ? wordRequired : (!claim || claimUnset));
  const [choice, setChoice] = useState(() => initialChoice(unset ? null : item?.preFilledWord));
  const [open, setOpen] = useState(false);
  const [own, setOwn] = useState(() => choice.own);
  // 049 T015 (FR-007): held while it holds a typed word not yet sent, so the 20-hour link refresh never remounts the screens over it.
  const [initialOwn] = useState(own);
  useBusyWhile(own.trim().length > 0 && own !== initialOwn, 'typing');

  const ownTrimmed = own.trim();
  const chosen = FAMILY_WORD_CHOICES.find((c) => c.relationship === choice.key);
  const hasWord = choice.key === ELSE ? ownTrimmed.length > 0 : !!chosen;
  const canConfirm = !busy && (!needsWord || hasWord)
    && (!counter || fitsWord(item?.theirWord, chosen?.relationship, choice.key === ELSE ? ownTrimmed : null))
    && (!(wordChange && wordRequired) || fitsWord(item?.proposedWord, chosen?.relationship, choice.key === ELSE ? ownTrimmed : null));
  const shownWord = choice.key === ELSE ? ownTrimmed : chosen?.word;

  const confirm = () => {
    if (quick) {
      if (!busy) onConfirm?.({ relationship: fitting[0].relationship });
      return;
    }
    if (!canConfirm) return;
    if (wordChange) {
      if (!wordRequired) onConfirm?.({});
      else onConfirm?.(choice.key === ELSE ? { relationship: 'Other', customLabel: ownTrimmed } : { relationship: chosen.relationship });
    } else if (claim) {
      if (!claimUnset) onConfirm?.({});
      else onConfirm?.(choice.key === ELSE ? { relationship: 'Other', customLabel: ownTrimmed } : { relationship: chosen.relationship });
    } else if (counter) {
      onConfirm?.(choice.key === ELSE ? { relationship: 'Other', customLabel: ownTrimmed } : { relationship: chosen.relationship });
    } else if (!isFamily) {
      onConfirm?.({ accept: true });
    } else if (choice.key === ELSE) {
      onConfirm?.({ accept: true, relationship: 'Other', customLabel: ownTrimmed });
    } else {
      onConfirm?.({ accept: true, relationship: chosen.relationship });
    }
  };

  const pick = (key) => {
    setChoice({ key, own });
    setOpen(key === ELSE ? true : false);
  };

  return (
    <View style={styles.card} testID={`request-card-${id}`}>
      <View style={styles.person}>
        <Avatar src={from.avatarUrl} name={from.name} size={44} />
        <View style={styles.who}>
          {!unset && <Text style={styles.name}>{from.name}</Text>}
          <Text style={styles.line} testID={`request-line-${id}`}>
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
            <Ionicons name="ellipsis-horizontal" size={20} color={palette.textSlateMuted} />
          </TouchableOpacity>
        )}
      </View>
      {showPicker && (
        <View style={styles.pickerRow}>
          <Text style={styles.pickerLabel}>{yourWordLabel(from.name)}</Text>
          <TouchableOpacity
            style={styles.pickerButton}
            onPress={() => setOpen((o) => !o)}
            accessibilityRole="button"
            testID={`request-word-${id}`}
          >
            <Text style={styles.pickerValue}>
              {`${hasWord ? shownWord : CHOOSE_WORD_PLACEHOLDER} \u25BE`}
            </Text>
          </TouchableOpacity>
        </View>
      )}
      {showPicker && open && (
        <View style={styles.options} testID={`request-options-${id}`}>
          {FAMILY_WORD_CHOICES.map((c) => (
            <TouchableOpacity
              key={c.relationship}
              style={[styles.option, choice.key === c.relationship && styles.optionSelected]}
              onPress={() => pick(c.relationship)}
              accessibilityRole="button"
              accessibilityState={{ selected: choice.key === c.relationship }}
              testID={`request-option-${id}-${c.relationship}`}
            >
              <Text style={styles.optionLabel}>{c.label}</Text>
            </TouchableOpacity>
          ))}
          <TouchableOpacity
            style={[styles.option, choice.key === ELSE && styles.optionSelected]}
            onPress={() => pick(ELSE)}
            accessibilityRole="button"
            accessibilityState={{ selected: choice.key === ELSE }}
            testID={`request-option-${id}-else`}
          >
            <Text style={styles.optionLabel}>{SOMETHING_ELSE_TEXT}</Text>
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
            key={f.relationship}
            label={changeMyWordButton(f.word)}
            disabled={busy}
            onPress={() => { if (!busy) onConfirm?.({ relationship: f.relationship }); }}
            testID={`request-change-${id}-${f.relationship}`}
          />
        )) : (
          <Answer
            label={claim ? CLAIM_YES_BUTTON : quick ? changeMyWordButton(fitting[0].word) : confirmLabel}
            primary
            disabled={quick ? busy : !canConfirm}
            onPress={confirm}
            testID={`request-confirm-${id}`}
          />
        )}
        {counter ? (
          <Answer label={WITHDRAW_REQUEST_BUTTON} disabled={busy} onPress={() => onWithdraw?.()} testID={`request-withdraw-${id}`} />
        ) : (
          <Answer label={claim ? CLAIM_NOT_THEM_BUTTON : declineLabel} disabled={busy} onPress={() => onDecline?.()} testID={`request-decline-${id}`} />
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
