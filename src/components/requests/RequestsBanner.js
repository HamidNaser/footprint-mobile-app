/**
 * RequestsBanner (039 T041, FR-026) -- "Requests n ›" at the top of Family; opens the Requests
 * screen. With none waiting (or unreadable) there is no number.
 */
import React, { memo } from 'react';
import { Text, TouchableOpacity } from 'react-native';
import { requestsBannerLabel } from './requestsWording';
import { makeStyles } from '../../theme/makeStyles';

const RequestsBanner = memo(({ count, onPress }) => {
  const styles = useStyles();
  return (
  <TouchableOpacity
    style={styles.banner}
    onPress={onPress}
    accessibilityRole="button"
    testID="family-requests-banner"
  >
    <Text style={styles.text}>{requestsBannerLabel(count)}</Text>
  </TouchableOpacity>
  );
});

RequestsBanner.displayName = 'RequestsBanner';

const useStyles = makeStyles((p) => ({
  banner: {
    marginHorizontal: 16,
    marginBottom: 8,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: p.surface,
  },
  text: { fontSize: 15, fontWeight: '600', color: p.accentText },
}));

export default RequestsBanner;
