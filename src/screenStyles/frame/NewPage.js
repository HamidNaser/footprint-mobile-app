/**
 * 084 T011: the tinted page every New screen sits on (contract section 4).
 *
 * Live: the page colour, the top safe area, and the cover colour refreshed whenever the screen
 * gains focus (the signed-in account's own colour). `preview`: the same tint with no safe area and
 * no requests, no focus hook and no refresh (it reads only the local colour cache), so the picker can draw it scaled and inert.
 */
import React, { useCallback } from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';

import { useAuth } from '../../context/AuthContext';
import { CoverColourService } from '../../services/CoverColourService';
import { useFrameColours } from './useFrameColours';

const fill = { flex: 1 };

function LivePage({ children, testID }) {
  const colours = useFrameColours();
  const { user } = useAuth();
  const ownerUserId = user?.id ?? null;

  useFocusEffect(
    useCallback(() => {
      if (ownerUserId) CoverColourService.refresh(ownerUserId);
    }, [ownerUserId]),
  );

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
