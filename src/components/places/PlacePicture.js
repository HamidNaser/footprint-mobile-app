/**
 * PlacePicture (077) -- one picture of the Places list, drawn from an ordered fallback list as
 * placesTree builds it (a group's `pictures.left` / `[pictures.right]`, a place's `photos`).
 *
 * The first item that has not failed is drawn. An image that fails to load is marked failed and
 * the next item is drawn instead, so a broken-image icon is never shown (FR-024). The lists end in
 * a flag or a bundled drawing, which need no network. With `optional`, a list whose every item
 * has failed draws nothing (the faded banner: the row keeps its plain tint, FR-018a).
 *
 * Item types: `flag` (an emoji flag, never a letter), `picture` / `cover` with a `url` (a URL
 * string, or a media item -- the covers are media items -- which DerivativeImage draws, reporting
 * an unavailable or failed photo through onStateChange), `drawing` (placeDrawing).
 * Sizes are fixed by the caller's style, so the list never reflows while a thumbnail loads (FR-025).
 */
import React, { memo, useCallback, useState } from 'react';
import { Image, Text, View } from 'react-native';
import DerivativeImage from '../media/DerivativeImage';
import { placeDrawing } from '../../assets/places';
import { makeStyles } from '../../theme/makeStyles';

const keyOf = (item, i) => {
  if (item.type === 'drawing') return `d:${item.drawing}`;
  if (item.type === 'flag') return `f:${item.countryCode}`;
  if (typeof item.url === 'string') return `u:${item.url}`;
  // A media item (the covers the Hub sends): keyed by its id, so a failure sticks to that photo.
  const m = item.url || {};
  return `m:${m.id || m.mediaId || m.thumbnailUrl || m.displayUrl || m.uri || i}`;
};

// DerivativeImage statuses after which the photo will not appear: draw the next picture (FR-024).
const MEDIA_FAILED = new Set(['unavailable', 'loadFailed', 'failed', 'uploadFailed']);

// An item with nothing to draw is skipped, as if it had failed.
const usable = (item) => {
  if (!item) return false;
  if (item.type === 'flag') return !!item.flag;
  if (item.type === 'drawing') return true;
  return (typeof item.url === 'string' && !!item.url) || (!!item.url && typeof item.url === 'object');
};

function PlacePicture({ items, style, testID, optional = false, flagSize = 22, faded = false }) {
  const styles = useStyles();
  const [failed, setFailed] = useState(() => new Set());
  const fail = useCallback((key) => {
    setFailed((prev) => {
      if (prev.has(key)) return prev;
      const next = new Set(prev);
      next.add(key);
      return next;
    });
  }, []);

  const list = (items || []).filter(usable);
  const index = list.findIndex((item, i) => !failed.has(keyOf(item, i)));
  if (index < 0) return optional ? null : <View testID={testID} style={[styles.frame, style]} />;
  const item = list[index];
  const key = keyOf(item, index);
  const fill = [styles.fill, faded && styles.faded];

  let content;
  if (item.type === 'flag') {
    content = (
      <Text
        style={[styles.flag, { fontSize: flagSize }]}
        accessible={false}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        {item.flag}
      </Text>
    );
  } else if (item.type === 'drawing') {
    content = <Image source={placeDrawing(item.drawing)} style={fill} resizeMode="cover" />;
  } else if (typeof item.url === 'string') {
    content = <Image key={key} source={{ uri: item.url }} style={fill} resizeMode="cover" onError={() => fail(key)} />;
  } else {
    // A cover is a media item (as `image` is); when it cannot be shown, fall to the next picture.
    content = (
      <DerivativeImage
        key={key}
        media={item.url}
        style={fill}
        onStateChange={(status) => { if (MEDIA_FAILED.has(status)) fail(key); }}
      />
    );
  }

  return (
    <View
      testID={testID}
      style={[faded ? styles.bare : styles.frame, item.type === 'flag' && styles.flagFrame, style]}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      {content}
    </View>
  );
}

export default memo(PlacePicture);

const useStyles = makeStyles((p) => ({
  frame: { overflow: 'hidden', backgroundColor: p.fillPaper },
  // A faded banner sits on the row's own tint: no plate behind it.
  bare: { overflow: 'hidden' },
  flagFrame: { alignItems: 'center', justifyContent: 'center', backgroundColor: p.fillOnPanel },
  fill: { width: '100%', height: '100%' },
  faded: { opacity: 0.35 },
  flag: { color: p.text, textAlign: 'center' },
}));
