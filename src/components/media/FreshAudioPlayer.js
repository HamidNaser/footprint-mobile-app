import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { AudioPlayer } from './AudioPlayer';
import { useFreshMediaUrl } from '../../hooks/useFreshMediaUrl';
import { makeStyles } from '../../theme/makeStyles';

/**
 * 049 T016: an AudioPlayer for a stored voice note that asks for a fresh address first when it is
 * the owner's own (see useFreshMediaUrl). For the moment the fetch takes it draws a same-size,
 * inert "Loading..." pill (the player's own container style) so nothing jumps when it arrives.
 */
export function FreshAudioPlayer({ audio, isOwn, style, ...rest }) {
  const styles = useStyles();
  const uri = useFreshMediaUrl({
    mediaId: audio?.id || audio?.mediaId,
    storedUrl: audio?.serverUrl,
    localUri: audio?.localPath,
    isOwn,
  });
  if (!uri) {
    return (
      <View testID="fresh-audio-loading" style={[styles.pill, style]}>
        <Text style={styles.text}>Loading...</Text>
      </View>
    );
  }
  return <AudioPlayer uri={uri} style={style} {...rest} />;
}

const useStyles = makeStyles((p) => ({
  pill: { minHeight: 48, borderRadius: 12, backgroundColor: p.fillGroupedOnPanel, justifyContent: 'center', paddingHorizontal: 12 },
  text: { color: p.textFaint, fontSize: 13 },
}));

export default FreshAudioPlayer;
