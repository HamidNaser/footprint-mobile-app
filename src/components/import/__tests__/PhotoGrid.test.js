/**
 * The thumbnails of "Choose photos". On iPhone a library photograph's address is `ph://…`, which
 * React Native's own Image cannot open in our builds (expo/expo#50440): every tile came up blank.
 * expo-image has its own photo-library loader.
 */
import React from 'react';
import { create, act } from 'react-test-renderer';
import { Image } from 'expo-image';
import PhotoGrid from '../PhotoGrid';

const sections = [{ key: 'm', count: 1, complete: true, assets: [{ id: 'A1', uri: 'ph://A1/L0/001' }] }];

describe('PhotoGrid thumbnails', () => {
  it('draws each photograph with expo-image, which opens iPhone library addresses', async () => {
    let tree;
    await act(async () => {
      tree = create(
        <PhotoGrid
          sections={sections}
          isChosen={() => false}
          onToggle={() => {}}
          onNeed={() => {}}
          renderHeader={() => null}
          headerHeight={10}
        />,
      );
    });
    const images = tree.root.findAllByType(Image);
    expect(images).toHaveLength(1);
    expect(images[0].props.source).toEqual({ uri: 'ph://A1/L0/001' });
    expect(images[0].props.contentFit).toBe('cover');
    await act(async () => tree.unmount());
  });
});
