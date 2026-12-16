/**
 * TemplateCard — a selectable themed invitation template in the create flow's
 * horizontal carousel (wedding / birthday / party).
 */

import React, { memo } from 'react';
import { View, Text, Image, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { makeStyles } from '../../theme/makeStyles';
import { useLook } from '../../theme/LookProvider';

const TemplateCard = memo(({ template, selected, onPress }) => {
  const styles = useStyles();
  const { look, palette } = useLook();
  return (
  <TouchableOpacity
    style={[
      styles.card,
      // The template's own pale tint is a light-look colour; on Dark the card is a panel so its text reads.
      { backgroundColor: look === 'dark' ? palette.card : template.accentSoft },
      selected && { borderColor: template.accent },
    ]}
    onPress={() => onPress?.(template)}
    activeOpacity={0.85}
  >
    <View style={styles.coverWrap}>
      <Image source={{ uri: template.cover }} style={styles.cover} />
      {selected && (
        <View style={[styles.check, { backgroundColor: template.accent }]}>
          <Ionicons name="checkmark" size={16} color={palette.onPrimary} />
        </View>
      )}
    </View>
    <View style={styles.info}>
      <View style={[styles.iconChip, { backgroundColor: template.accent }]}>
        <Ionicons name={template.icon} size={14} color={palette.onPrimary} />
      </View>
      <View style={styles.textCol}>
        <Text style={styles.name} numberOfLines={1}>
          {template.name}
        </Text>
        <Text style={styles.tagline} numberOfLines={1}>
          {template.tagline}
        </Text>
      </View>
    </View>
  </TouchableOpacity>
  );
});

TemplateCard.displayName = 'TemplateCard';

const useStyles = makeStyles((p) => ({
  card: {
    width: 160,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: p.transparent,
    padding: 8,
    marginRight: 12,
  },
  coverWrap: {
    borderRadius: 12,
    overflow: 'hidden',
    height: 140,
  },
  cover: {
    width: '100%',
    height: '100%',
  },
  check: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
    gap: 8,
  },
  iconChip: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textCol: {
    flex: 1,
  },
  name: {
    fontSize: 13,
    fontWeight: '700',
    color: p.textSlate,
  },
  tagline: {
    fontSize: 11,
    color: p.textSlateMuted,
  },
}));

export default TemplateCard;
