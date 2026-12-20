/**
 * JournalLookScreen -- feature 073-journal-looks (specs/073-journal-looks).
 *
 * Settings -> "Journal look" (FR-009): one full screen (no popup) with a live preview, Journal
 * type, Background, Font, Text size and Text colour, and Cancel and Save at the bottom.
 *
 * T012 (this task) only registers the route and gives it somewhere real to land -- the body below
 * is a placeholder. T013 builds the actual screen and replaces everything below the header (and
 * may replace the header too, if its own layout calls for something different). The route name
 * ('JournalLook') and its registration in `AppNavigator.js` are not expected to change.
 */
import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { useLook } from '../theme/LookProvider';
import { makeStyles } from '../theme/makeStyles';

export default function JournalLookScreen({ navigation }) {
  const { palette } = useLook();
  const styles = useStyles();

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color={palette.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Journal look</Text>
        <View style={{ width: 24 }} />
      </View>
      <View style={styles.body}>
        <Text style={styles.bodyText}>Journal look is coming soon.</Text>
      </View>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((p) => ({
  container: {
    flex: 1,
    backgroundColor: p.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: p.surface,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: p.textStrong,
  },
  body: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  bodyText: {
    fontSize: 15,
    color: p.textMuted,
    textAlign: 'center',
  },
}));
