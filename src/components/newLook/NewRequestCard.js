/**
 * 088 T010: one request card in the New look (request, claim, word change, counter question; also a declined
 * one through `subtitle`). Props are RequestCard's, and the logic is `useRequestCard`'s, so the two answer alike.
 * The three dots (only with `onBlock`) open "Block [first]" inside the card, and Block confirms there; the
 * parent's `onBlock()` does the blocking, `blockBusy` / `blockFailed` are its state. No sheet.
 */
import React, { useState } from 'react';
import { Text, TextInput, View } from 'react-native';

import { Card } from '../../screenStyles/frame/Card';
import { useFrameColours } from '../../screenStyles/frame/useFrameColours';
import { useLook } from '../../theme/LookProvider';
import { placeholderColour } from '../../theme/placeholderColour';
import {
  BLOCK_CONFIRM_BUTTON, BLOCK_FAILED_TEXT, BLOCK_INVITATION_REMINDER, CANCEL_BUTTON, CHOOSE_WORD_PLACEHOLDER,
  CLAIM_NOT_THEM_BUTTON, CLAIM_YES_BUTTON, CONFIRM_BUTTON, DECLINE_BUTTON, FAMILY_WORD_CHOICES, OWN_WORD_LABEL,
  REQUEST_ANSWER_FAILED_TEXT, SOMETHING_ELSE_TEXT, WITHDRAW_REQUEST_BUTTON,
  blockConfirmBody, blockConfirmTitle, changeMyWordButton, claimLine, counterQuestionLine, requestLine,
  wordChangeLine, yourWordLabel,
} from '../requests/requestsWording';
import { ELSE, useRequestCard } from '../requests/useRequestCard';
import { useBlockPerson } from '../requests/useBlockPerson';
import { InlineArea, InlineButton, InlineChoice, InlineFailed, InlineText, InlineTitle, inlineLayout } from './inlineKit';
import { NewPersonRow } from './NewPersonRow';

const first = (name) => (typeof name === 'string' && name.trim() ? name.trim().split(/\s+/)[0] : 'this person');

function InlineBlockConfirm({ name, checkInvitation, busy, failed, onConfirm, onClose }) {
  const { step, setStep, reminder, canConfirm } = useBlockPerson({ startAt: 'menu', checkInvitation, busy });
  return (
    <InlineArea testID="request-block-area">
      {step === 'menu' ? (
        <InlineChoice testID="request-block-row" label={`Block ${first(name)}`} onPress={() => setStep('confirm')}>
          <InlineTitle>{`Block ${first(name)}`}</InlineTitle>
        </InlineChoice>
      ) : (
        <>
          <InlineTitle>{blockConfirmTitle(name)}</InlineTitle>
          <InlineText>{blockConfirmBody(name)}</InlineText>
          {reminder && <InlineText testID="request-block-reminder">{BLOCK_INVITATION_REMINDER}</InlineText>}
          {failed && <InlineFailed testID="request-block-failed">{BLOCK_FAILED_TEXT}</InlineFailed>}
        </>
      )}
      <View style={inlineLayout.buttonRow}>
        <InlineButton testID="request-block-cancel" label={CANCEL_BUTTON} onPress={onClose} />
        {step === 'confirm' && (
          <InlineButton
            testID="request-block-confirm"
            label={BLOCK_CONFIRM_BUTTON}
            primary
            disabled={!canConfirm}
            onPress={() => { if (canConfirm) onConfirm?.(); }}
          />
        )}
      </View>
    </InlineArea>
  );
}

export function NewRequestCard({
  item, busy = false, failed = false, onConfirm, onDecline,
  subtitle, confirmLabel = CONFIRM_BUTTON, declineLabel = DECLINE_BUTTON,
  onWithdraw, wordRequired = false, onBlock, blockBusy = false, blockFailed = false, checkInvitation,
}) {
  const { panel } = useFrameColours();
  const { look, palette } = useLook();
  const id = item?.id;
  const from = item?.from ?? {};
  const {
    blockOpen, setBlockOpen, counter, claim, wordChange, fitting, quick, choiceOfTwo, unset,
    showPicker, choice, open, setOpen, own, setOwn, hasWord, canConfirm, shownWord, confirm, pick,
  } = useRequestCard({ item, busy, subtitle, onConfirm, wordRequired });

  const line = subtitle ?? (wordChange ? wordChangeLine(from.name, item?.proposedWord, item?.theirWord) : claim
    ? claimLine(from.name) : quick
      ? counterQuestionLine(from.name, item.yourWord, item.theirWord)
      : requestLine(from.name, item?.kind, unset ? null : item?.theirWord));

  return (
    <Card style={{ marginBottom: 5, paddingVertical: 6, paddingHorizontal: 8 }}>
      <View testID={`request-card-${id}`}>
        <NewPersonRow
          name={from.name || ''}
          uri={from.avatarUrl}
          lines={[line]}
          onDots={onBlock ? () => setBlockOpen((o) => !o) : undefined}
        >
          {showPicker && (
            <View style={{ gap: 6, marginTop: 6 }}>
              <Text style={{ fontSize: 11.5, color: panel.text }}>{yourWordLabel(from.name)}</Text>
              <InlineChoice testID={`request-word-${id}`} onPress={() => setOpen((o) => !o)}>
                <Text style={{ fontSize: 13, fontWeight: '600', color: panel.text }}>
                  {`${hasWord ? shownWord : CHOOSE_WORD_PLACEHOLDER} \u25BE`}
                </Text>
              </InlineChoice>
              {open && (
                <View testID={`request-options-${id}`} style={{ gap: 4 }}>
                  {FAMILY_WORD_CHOICES.map((c) => (
                    <InlineChoice
                      key={c.relationship}
                      testID={`request-option-${id}-${c.relationship}`}
                      selected={choice.key === c.relationship}
                      onPress={() => pick(c.relationship)}
                    >
                      <Text style={{ fontSize: 13, color: panel.text }}>{c.label}</Text>
                    </InlineChoice>
                  ))}
                  <InlineChoice testID={`request-option-${id}-else`} selected={choice.key === ELSE} onPress={() => pick(ELSE)}>
                    <Text style={{ fontSize: 13, color: panel.text }}>{SOMETHING_ELSE_TEXT}</Text>
                  </InlineChoice>
                </View>
              )}
              {choice.key === ELSE && (
                <TextInput
                  testID={`request-own-${id}`}
                  style={[inlineLayout.input, { color: panel.text, borderColor: panel.line, backgroundColor: panel.card[0] }]}
                  value={own}
                  onChangeText={setOwn}
                  placeholder={OWN_WORD_LABEL}
                  placeholderTextColor={placeholderColour({ look, palette })}
                  accessibilityLabel={OWN_WORD_LABEL}
                  maxLength={50}
                />
              )}
            </View>
          )}
          {failed && <InlineFailed testID={`request-failed-${id}`}>{REQUEST_ANSWER_FAILED_TEXT}</InlineFailed>}
          <View style={inlineLayout.buttonRow}>
            {choiceOfTwo ? fitting.map((f) => (
              <InlineButton
                key={f.relationship}
                testID={`request-change-${id}-${f.relationship}`}
                label={changeMyWordButton(f.word)}
                disabled={busy}
                onPress={() => { if (!busy) onConfirm?.({ relationship: f.relationship }); }}
              />
            )) : (
              <InlineButton
                testID={`request-confirm-${id}`}
                label={claim ? CLAIM_YES_BUTTON : quick ? changeMyWordButton(fitting[0].word) : confirmLabel}
                primary
                disabled={quick ? busy : !canConfirm}
                onPress={confirm}
              />
            )}
            {counter ? (
              <InlineButton testID={`request-withdraw-${id}`} label={WITHDRAW_REQUEST_BUTTON} disabled={busy} onPress={() => onWithdraw?.()} />
            ) : (
              <InlineButton
                testID={`request-decline-${id}`}
                label={claim ? CLAIM_NOT_THEM_BUTTON : declineLabel}
                disabled={busy}
                onPress={() => onDecline?.()}
              />
            )}
          </View>
          {onBlock && blockOpen && (
            <InlineBlockConfirm
              name={from.name}
              checkInvitation={checkInvitation}
              busy={blockBusy}
              failed={blockFailed}
              onConfirm={() => onBlock()}
              onClose={() => setBlockOpen(false)}
            />
          )}
        </NewPersonRow>
      </View>
    </Card>
  );
}

export default NewRequestCard;
