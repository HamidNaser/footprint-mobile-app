/** 062 T020 fix round 1 -- the non-owner "couldn't be prepared" words stay readable (FR-009). */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import { LookProvider } from '../../../theme/LookProvider';
import { palettes } from '../../../theme/palettes';
import { VideoPlaybackNotice } from '../VideoPlaybackNotice';

global.IS_REACT_ACT_ENVIRONMENT = true;

const MEDIA = { id: 'v1', kind: 'video', url: 'https://cdn/v1/original.mp4' };

describe.each(['white', 'dark'])('VideoPlaybackNotice, non-owner failed (%s)', (look) => {
  it('puts the words on the plate, not bare text over the black backdrop', () => {
    let tree;
    act(() => {
      tree = renderer.create(
        <LookProvider initialLook={look}>
          <VideoPlaybackNotice playback={{ state: 'failed', isOwner: false }} media={MEDIA} />
        </LookProvider>,
      );
    });
    const box = tree.root.findAll((n) => n.type === View && n.props.testID === 'media-failed')[0];
    const label = tree.root.findAllByType(Text)[0];
    expect(label.props.children).toMatch(/couldn't be prepared/);
    const bg = StyleSheet.flatten(box.props.style).backgroundColor;
    const colour = StyleSheet.flatten(label.props.style).color;
    expect(bg).toBe(palettes[look].fillPlateOnPanel);
    expect(colour).toBe(palettes[look].textDark);
    expect(bg).not.toBe('#000000');
  });
});
