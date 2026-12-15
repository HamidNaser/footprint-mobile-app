import React from 'react';
import VoicePlayer from './VoicePlayer';
import { useFreshMedia } from '../../hooks/useFreshMediaUrl';

/**
 * 049 T016: a VoicePlayer for a stored voice note; for the owner's own it asks for a fresh address
 * first (useFreshMediaUrl) and is an inert "loading" control until that settles.
 */
export default function FreshVoicePlayer({ audio, mediaId, storedUrl, localUri, isOwn, ...rest }) {
  const { uri, pending } = useFreshMedia({
    mediaId: mediaId ?? audio?.id ?? audio?.mediaId,
    storedUrl: storedUrl ?? audio?.serverUrl,
    localUri: localUri ?? audio?.localPath,
    isOwn,
  });
  return <VoicePlayer uri={uri} loading={pending} {...rest} />;
}
