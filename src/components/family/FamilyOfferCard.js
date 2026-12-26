/**
 * FamilyOfferCard (066 T018) -- on the Family screen: "<Name> doesn't have N memories you shared
 * with Family", with Share all, Choose and No thanks. Share all shows how many were shared and how
 * many were not, with Try again for the ones that were not. Nothing is shared until a button is
 * pressed (FR-012); a failure or no connection changes nothing and says so.
 */

import React, { memo } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { useOfferShare } from './useOfferShare';
import { makeStyles } from '../../theme/makeStyles';

const memories = (n) => (n === 1 ? '1 memory' : `${n} memories`);

// `personal` (066 T021): the card as it sits on one person's journal -- worded for that person, no
// No thanks (the offer simply stays), and Choose alone when only "others" are left to choose from.
const FamilyOfferCard = memo(({ offer, name, accessToken, personal, onChoose, onShared, onEngaged, onDone }) => {
  const styles = useStyles();
  const { phase, total, shared, failedIds, notice, unfinished, run, dismiss } = useOfferShare({
    offer, name, accessToken, onShared, onEngaged,
  });

  if (phase === 'shared') {
    return (
      <View style={styles.wrap}>
        <View style={[styles.box, styles.good]}>
          <Text style={styles.text}>{`Shared ${memories(shared)} with ${name}.`}</Text>
        </View>
        <View style={styles.actions}>
          <Button testID="family-offer-done" label="Done" onPress={onDone} />
        </View>
      </View>
    );
  }

  if (phase === 'dismissed') {
    return (
      <View style={styles.wrap}>
        <View style={[styles.box, styles.offer]}>
          <Text style={styles.text}>{`Card removed for good. You can still share from ${name}'s row.`}</Text>
        </View>
        <View style={styles.actions}>
          <Button testID="family-offer-ok" label="OK" onPress={onDone} />
        </View>
      </View>
    );
  }

  if (phase === 'problem') {
    const left = Math.max(total - shared, 0);
    const notShared = failedIds ? Math.min(failedIds.length + unfinished, left) : left;
    return (
      <View style={styles.wrap}>
        <View style={[styles.box, styles.warn]}>
          <Text style={styles.text}>
            {`Shared ${shared} of ${total} with ${name}. ${notShared} could not be shared.`}
          </Text>
          {notice ? <Text style={styles.notice}>{notice}</Text> : null}
        </View>
        <View style={styles.actions}>
          <Button primary testID="family-offer-retry" label="Try again" onPress={() => run(failedIds)} />
          <Button testID="family-offer-close" label="Close" onPress={onDone} />
        </View>
      </View>
    );
  }

  const busy = phase === 'busy';
  return (
    <View style={styles.wrap}>
      <View style={[styles.box, styles.offer]}>
        <Text style={styles.text}>
          {personal
            ? (total > 0 ? `${total} of your Family memories are not shared with ${name}.` : `You have other memories you can share with ${name}.`)
            : `${name} doesn't have ${memories(total)} you shared with Family.`}
        </Text>
        {notice ? <Text style={styles.notice}>{notice}</Text> : null}
        <View style={styles.actions}>
          {total > 0 ? (
            <Button
              primary
              disabled={busy}
              testID="family-offer-share-all"
              label={busy ? 'Sharing…' : `Share all ${total}`}
              onPress={() => run(null)}
            />
          ) : null}
          <Button disabled={busy} testID="family-offer-choose" label="Choose" onPress={() => onChoose?.(offer)} />
          {personal ? null : <Button plain disabled={busy} testID="family-offer-dismiss" label="No thanks" onPress={dismiss} />}
        </View>
      </View>
    </View>
  );
});

const Button = ({ label, onPress, testID, primary, plain, disabled }) => {
  const styles = useStyles();
  return (
  <TouchableOpacity
    testID={testID}
    style={[styles.button, primary && styles.primary, plain && styles.plainButton, disabled && styles.disabled]}
    onPress={onPress}
    disabled={disabled}
    accessibilityRole="button"
    accessibilityLabel={label}
  >
    {primary ? <Text style={styles.primaryLabel}>{label}</Text> : null}
    {plain ? <Text style={styles.plainLabel}>{label}</Text> : null}
    {!primary && !plain ? <Text style={styles.buttonLabel}>{label}</Text> : null}
  </TouchableOpacity>
  );
};

FamilyOfferCard.displayName = 'FamilyOfferCard';

const useStyles = makeStyles((p) => ({
  wrap: { marginBottom: 12 },
  box: { borderRadius: 12, padding: 14 },
  offer: { backgroundColor: p.card, borderWidth: 1, borderColor: p.line },
  good: { backgroundColor: p.successTint, borderWidth: 1, borderColor: p.successGreen },
  warn: { backgroundColor: p.warningWash, borderWidth: 1, borderColor: p.warning },
  text: { fontSize: 15, fontWeight: '600', color: p.textPaper },
  notice: { marginTop: 6, fontSize: 13, color: p.textPaperMuted },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', marginTop: 10, gap: 8 },
  button: {
    paddingVertical: 8, paddingHorizontal: 14, borderRadius: 8,
    borderWidth: 1, borderColor: p.line,
  },
  primary: { backgroundColor: p.primary, borderColor: p.primary },
  plainButton: { borderWidth: 0 },
  disabled: { opacity: 0.5 },
  buttonLabel: { fontSize: 15, fontWeight: '600', color: p.accentText },
  primaryLabel: { fontSize: 15, fontWeight: '600', color: p.onPrimary },
  plainLabel: { fontSize: 15, fontWeight: '400', color: p.textPaperMuted },
}));

export default FamilyOfferCard;
