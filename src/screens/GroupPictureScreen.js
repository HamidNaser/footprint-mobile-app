/**
 * GroupPictureScreen (075 T018, FR-004, FR-005, FR-016; screen 12) -- the full-screen chooser for a
 * group's picture, opened by Change picture on the Edit group screen.
 *
 * Route params: `{ name, picture }` -- the group's name (initials are worked out from it) and its
 * current key ('' or null = initials). It shows the 30 pictures, the 16 icons, Use initials, the
 * line that only the owner sees a group's picture, and Cancel and Save at the bottom.
 *
 * It holds no server state. Save hands the chosen key back to the Edit screen (`chosenPicture`,
 * '' = initials), which sends it with the group's own Save in one call: the picture changes only
 * when the server confirms (FR-014). Cancel or back hands nothing back.
 */

import React, { useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import GroupPicture from '../components/groups/GroupPicture';
import { EMOJI_PICTURES, ICON_PICTURES, parsePicture } from '../components/groups/groupPictures';
import { useLook } from '../theme/LookProvider';
import { makeStyles } from '../theme/makeStyles';

/** Draft wording; only the only-you line and Use initials are the spec's (FR-004, FR-016). */
export const GROUP_PICTURE_LINES = {
  title: 'Group picture',
  onlyYou: "Only you see a group's picture.",
  useInitials: 'Use initials',
  pictures: 'Pictures',
  icons: 'Icons',
  cancel: 'Cancel',
  save: 'Save',
  back: 'Back, without changing the picture',
};

const BIG = 88;
const CELL = 48;

export default function GroupPictureScreen({ navigation, route }) {
  const styles = useStyles();
  const { palette } = useLook();
  const name = route?.params?.name || '';
  const start = route?.params?.picture;
  // An unknown or missing key means initials, as everywhere else.
  const [chosen, setChosen] = useState(parsePicture(start) ? start : '');

  const save = () => navigation.navigate({ name: 'GroupEdit', params: { chosenPicture: chosen }, merge: true });
  const close = () => navigation.goBack();

  const cell = (key, label) => (
    <TouchableOpacity
      key={key}
      testID={`picture-${key}`}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: chosen === key }}
      style={[styles.cell, chosen === key && styles.cellOn]}
      onPress={() => setChosen(key)}
    >
      <GroupPicture picture={key} name={name} size={CELL - 8} />
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container} testID="group-picture-screen">
      <View style={styles.header}>
        <TouchableOpacity
          testID="picture-back"
          accessibilityRole="button"
          accessibilityLabel={GROUP_PICTURE_LINES.back}
          onPress={close}
          style={styles.headerSide}
        >
          <Ionicons name="arrow-back" size={24} color={palette.textStrong} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{GROUP_PICTURE_LINES.title}</Text>
        <View style={styles.headerSide} />
      </View>

      <ScrollView style={styles.flex} contentContainerStyle={styles.content}>
        <View style={styles.preview}>
          <GroupPicture picture={chosen} name={name} size={BIG} />
          <Text style={styles.note}>{GROUP_PICTURE_LINES.onlyYou}</Text>
        </View>

        <TouchableOpacity
          testID="picture-use-initials"
          accessibilityRole="button"
          accessibilityLabel={GROUP_PICTURE_LINES.useInitials}
          accessibilityState={{ selected: chosen === '' }}
          style={[styles.initialsRow, chosen === '' && styles.cellOn]}
          onPress={() => setChosen('')}
        >
          <GroupPicture picture="" name={name} size={32} />
          <Text style={styles.initialsLabel}>{GROUP_PICTURE_LINES.useInitials}</Text>
        </TouchableOpacity>

        <Text style={styles.sectionLabel}>{GROUP_PICTURE_LINES.pictures}</Text>
        <View style={styles.grid}>{EMOJI_PICTURES.map((e) => cell(e.key, e.key.replace('emoji:', '')))}</View>

        <Text style={styles.sectionLabel}>{GROUP_PICTURE_LINES.icons}</Text>
        <View style={styles.grid}>{ICON_PICTURES.map((i) => cell(i.key, i.key.replace('icon:', '')))}</View>
      </ScrollView>

      <View style={styles.footer}>
        <TouchableOpacity
          testID="picture-cancel"
          accessibilityRole="button"
          accessibilityLabel={GROUP_PICTURE_LINES.cancel}
          style={[styles.button, styles.cancel]}
          onPress={close}
        >
          <Text style={styles.cancelLabel}>{GROUP_PICTURE_LINES.cancel}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          testID="picture-save"
          accessibilityRole="button"
          accessibilityLabel={GROUP_PICTURE_LINES.save}
          style={[styles.button, styles.save]}
          onPress={save}
        >
          <Text style={styles.saveLabel}>{GROUP_PICTURE_LINES.save}</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((p) => ({
  container: { flex: 1, backgroundColor: p.background },
  flex: { flex: 1 },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingVertical: 12, backgroundColor: p.surface,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: p.line,
  },
  headerSide: { width: 40 },
  headerTitle: { fontSize: 17, fontWeight: '600', color: p.textStrong },
  content: { padding: 16, paddingBottom: 24 },
  preview: { alignItems: 'center', marginBottom: 16 },
  note: { fontSize: 13, color: p.textMuted, marginTop: 8, textAlign: 'center' },
  initialsRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 12,
    borderWidth: 1, borderColor: p.line, backgroundColor: p.card,
  },
  initialsLabel: { fontSize: 16, fontWeight: '600', color: p.textStrong },
  sectionLabel: { fontSize: 13, fontWeight: '600', color: p.textMuted, textTransform: 'uppercase', marginTop: 16, marginBottom: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  cell: {
    width: CELL, height: CELL, borderRadius: CELL / 2, alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, borderColor: 'transparent',
  },
  cellOn: { borderColor: p.brand, backgroundColor: p.selectedTint },
  footer: {
    flexDirection: 'row', gap: 12, padding: 16, backgroundColor: p.surface,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: p.line,
  },
  button: { flex: 1, borderRadius: 14, paddingVertical: 14, alignItems: 'center', justifyContent: 'center' },
  cancel: { borderWidth: 1, borderColor: p.line, backgroundColor: p.card },
  cancelLabel: { fontSize: 16, fontWeight: '600', color: p.textMuted },
  save: { backgroundColor: p.primary },
  saveLabel: { fontSize: 16, fontWeight: '700', color: p.onPrimary },
}));
