/**
 * 086 T018 (research R7): the credits for the state seals the To write list draws -- the same
 * link and the same panel Places shows for the pictures on its screen (077 FR-022, 082 FR-016):
 * "Place pictures: credits", then who made each Wikimedia picture, its licence (a link when the
 * licence has a web address) and its source page. Drawn only while a seal is on screen.
 *
 * Kept beside the list because PlacesScreen's own panel is inline in that screen (not a part to
 * reuse) and that screen is not this feature's to change. Colours from the frame.
 */
import React, { useState } from 'react';
import { Linking, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useLook } from '../../../theme/LookProvider';
import { useFrameColours } from '../../frame/useFrameColours';

// The same rules PlacesScreen uses.
const WIKIMEDIA = /^https?:\/\/([^/]+\.)?(wikimedia|wikipedia)\.org\//i;
const WEB_URL = /^https?:\/\//i;

const layout = {
  link: { minHeight: 44, justifyContent: 'center', alignSelf: 'center', paddingHorizontal: 12 },
  linkText: { fontSize: 11, textDecorationLine: 'underline', opacity: 0.72 },
  backdrop: { flex: 1, justifyContent: 'center', padding: 24 },
  panel: { borderRadius: 11, borderWidth: 1, maxHeight: '70%', padding: 14 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 13, fontWeight: '600' },
  close: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  row: { paddingVertical: 8 },
  creator: { fontSize: 13, fontWeight: '600' },
  small: { fontSize: 11, opacity: 0.72, marginTop: 2 },
  linkLine: { fontSize: 11, marginTop: 2, textDecorationLine: 'underline' },
};

/** The seals to credit: Wikimedia ones only, once each (by source page), in the order drawn. */
export function sealCredits(seals) {
  const seen = new Set();
  const out = [];
  for (const seal of seals || []) {
    const source = seal && seal.sourceUrl;
    if (!source || !WIKIMEDIA.test(String(source)) || seen.has(source)) continue;
    seen.add(source);
    out.push(seal);
  }
  return out;
}

const open = (url) => Linking.openURL(url).catch(() => {});

/** `seals`: the seal pictures drawn on screen now; nothing is drawn when there are none. */
export function ToWriteCredits({ seals }) {
  const { panel } = useFrameColours();
  const { palette } = useLook();
  const [visible, setVisible] = useState(false);
  if (!seals || seals.length === 0) return null;
  const credits = sealCredits(seals);
  const text = { color: panel.text };

  return (
    <>
      <Pressable testID="to-write-credits-link" style={layout.link} onPress={() => setVisible(true)} accessibilityRole="link">
        <Text style={[layout.linkText, text]}>Place pictures: credits</Text>
      </Pressable>
      <Modal visible={visible} transparent animationType="fade" onRequestClose={() => setVisible(false)}>
        <View style={[layout.backdrop, { backgroundColor: palette.overlayLight }]}>
          <View testID="to-write-credits" style={[layout.panel, { backgroundColor: panel.card[0], borderColor: panel.line }]}>
            <View style={layout.header}>
              <Text style={[layout.title, text]}>Place pictures</Text>
              <Pressable
                testID="to-write-credits-close"
                style={layout.close}
                onPress={() => setVisible(false)}
                accessibilityRole="button"
                accessibilityLabel="Close"
              >
                <Ionicons name="close" size={22} color={panel.text} />
              </Pressable>
            </View>
            <ScrollView>
              {credits.length === 0 ? (
                <Text style={[layout.small, text]}>No Wikimedia pictures are shown right now.</Text>
              ) : credits.map((c, i) => (
                <View key={c.sourceUrl} style={layout.row}>
                  <Text style={[layout.creator, text]}>{c.creator || 'Unknown creator'}</Text>
                  {c.licenseName && WEB_URL.test(String(c.licenseUrl || '')) ? (
                    <Pressable testID={`to-write-credit-licence-${i}`} onPress={() => open(c.licenseUrl)} accessibilityRole="link">
                      <Text style={[layout.linkLine, text]}>{c.licenseName}</Text>
                    </Pressable>
                  ) : (
                    <Text style={[layout.small, text]}>{c.licenseName || 'Licence not recorded'}</Text>
                  )}
                  <Pressable testID={`to-write-credit-source-${i}`} onPress={() => open(c.sourceUrl)} accessibilityRole="link">
                    <Text style={[layout.linkLine, text]}>Source page</Text>
                  </Pressable>
                </View>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

export default ToWriteCredits;
