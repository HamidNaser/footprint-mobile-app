/**
 * 084 T011: the tinted page every New screen sits on (contract section 4).
 *
 * Live: the page colour and the top safe area. `preview`: the same page with no safe area, so the
 * picker can draw it scaled and inert. The colour is fixed per look (103), with no cover to load.
 */
import React from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useFrameColours } from './useFrameColours';

const fill = { flex: 1 };

function LivePage({ children, testID }) {
  const colours = useFrameColours();

  return (
    <SafeAreaView style={[fill, { backgroundColor: colours.page }]} edges={['top']} testID={testID}>
      {children}
    </SafeAreaView>
  );
}

function PreviewPage({ children, testID }) {
  const colours = useFrameColours();
  return (
    <View style={[fill, { backgroundColor: colours.page }]} testID={testID}>
      {children}
    </View>
  );
}

export function NewPage({ children, preview = false, testID }) {
  return preview
    ? <PreviewPage testID={testID}>{children}</PreviewPage>
    : <LivePage testID={testID}>{children}</LivePage>;
}

export default NewPage;
