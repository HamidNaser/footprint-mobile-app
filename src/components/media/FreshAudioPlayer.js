import React from 'react';
import { AudioPlayer } from './AudioPlayer';
import { useFreshMediaUrl } from '../../hooks/useFreshMediaUrl';

/**
 * 049 T016: an AudioPlayer for a stored voice note that asks for a fresh address first when it is
 * the owner's own (see useFreshMediaUrl). Renders nothing for the moment the fetch takes.
 */
export function FreshAudioPlayer({ audio, isOwn, ...rest }) {
  const uri = useFreshMediaUrl({
    mediaId: audio?.id || audio?.mediaId,
    storedUrl: audio?.serverUrl,
    localUri: audio?.localPath,
    isOwn,
  });
  if (!uri) return null;
  return <AudioPlayer uri={uri} {...rest} />;
}

export default FreshAudioPlayer;
