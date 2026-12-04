/**
 * 033 T008 -- `YearMedia`: the current photo/video, the strip, the position line, the empty
 * text, and the default (highlight-order) gallery (FR-007, FR-008's "by default" half).
 *
 * The Photos|Map toggle and the full-screen tap are T022's; T012's row-tap `focus` wiring is
 * not exercised here beyond the seam itself (one test below), per this task's own brief.
 *
 * `DerivativeImage` and `VideoThumbnail` are stood in for, the same way
 * `PieceList.test.js` (013 T072) already does for this app's own media tiles: no media hook,
 * poller or thumbnail generator runs, and the stand-in keeps the exact props it was given so
 * the tests can read which gallery item reached which tile.
 */

import React from 'react';
import { Text, TouchableOpacity } from 'react-native';
import renderer, { act } from 'react-test-renderer';

jest.mock('../../media/DerivativeImage', () => {
  const R = require('react');
  return { __esModule: true, default: (props) => R.createElement('DerivativeImage', props) };
});
jest.mock('../../media/VideoThumbnail', () => {
  const R = require('react');
  return { __esModule: true, VideoThumbnail: (props) => R.createElement('VideoThumbnail', props) };
});

import YearMedia from '../YearMedia';
import { TIMELINE_MEDIA_EMPTY_TEXT } from '../timelineWording';

global.IS_REACT_ACT_ENVIRONMENT = true;

const render = (props) => {
  let tree;
  act(() => {
    tree = renderer.create(<YearMedia {...props} />);
  });
  return tree;
};

/** One memory highlight, carrying one photo moment with however many media items wanted. */
const momentHighlight = (momentId, mediaItems) => ({
  kind: 'moment',
  moment: {
    entryId: momentId,
    title: `Moment ${momentId}`,
    date: '2019-06-01',
    media: mediaItems,
  },
});

const photo = (id) => ({ id, url: `https://cdn/${id}.jpg`, kind: 'photo' });
const video = (id) => ({ id, url: `https://cdn/${id}.mp4`, kind: 'video', durationSeconds: 12 });

const currentTile = (tree) => tree.root.findByProps({ testID: 'year-media-current' });
const stripImages = (tree) => tree.root.findAll((n) => n.type === 'DerivativeImage' || n.type === 'VideoThumbnail');
const position = (tree) => tree.root.findByProps({ testID: 'year-media-position' }).props.children;
const stripItems = (tree) => tree.root.findAllByType(TouchableOpacity);

describe('YearMedia', () => {
  it('shows the current photo large', () => {
    const tree = render({ highlights: [momentHighlight('m1', [photo('p1')])] });
    const tile = currentTile(tree).findByType('DerivativeImage');
    expect(tile.props.media.id).toBe('p1');
    expect(tile.props.variant).toBe('display');
  });

  it('shows the current video large, through VideoThumbnail', () => {
    const tree = render({ highlights: [momentHighlight('m1', [video('v1')])] });
    const tile = currentTile(tree).findByType('VideoThumbnail');
    expect(tile.props.media.id).toBe('v1');
  });

  it('strip shows every current photo and video', () => {
    const tree = render({
      highlights: [momentHighlight('m1', [photo('p1'), photo('p2'), video('v1')])],
    });
    // One tile renders large (the current item) and also appears once in the strip.
    expect(stripImages(tree)).toHaveLength(4);
    expect(stripItems(tree)).toHaveLength(3);
  });

  it('shows the position line, and updates it when a strip item is tapped', () => {
    const tree = render({
      highlights: [momentHighlight('m1', [photo('p1'), photo('p2'), photo('p3')])],
    });
    expect(position(tree)).toBe('1 of 3');

    act(() => {
      tree.root.findByProps({ testID: 'year-media-strip-item-1' }).props.onPress();
    });
    expect(position(tree)).toBe('2 of 3');
    expect(currentTile(tree).findByType('DerivativeImage').props.media.id).toBe('p2');
  });

  it('shows the empty-year text when there is no media', () => {
    const tree = render({ highlights: [] });
    expect(tree.root.findAllByType('DerivativeImage')).toHaveLength(0);
    expect(tree.root.findAllByType('VideoThumbnail')).toHaveLength(0);
    expect(tree.root.findByType(Text).props.children).toBe(TIMELINE_MEDIA_EMPTY_TEXT);
    expect(TIMELINE_MEDIA_EMPTY_TEXT).toBe('Nothing was photographed this year.');
  });

  it('also shows the empty text when highlights carry no media at all', () => {
    const tree = render({
      highlights: [{ kind: 'moment', moment: { entryId: 'm1', title: 'No photos here' } }],
    });
    expect(tree.root.findByType(Text).props.children).toBe(TIMELINE_MEDIA_EMPTY_TEXT);
  });

  it('by default holds the highlight photos in highlight order, across several highlights', () => {
    const tree = render({
      highlights: [
        momentHighlight('m1', [photo('p1')]),
        momentHighlight('m2', [photo('p2'), photo('p3')]),
      ],
    });
    const ids = stripItems(tree).map((item) => item.findByType('DerivativeImage').props.media.id);
    expect(ids).toEqual(['p1', 'p2', 'p3']);
  });

  it('a trip highlight contributes its tripMembers, in order, after a moment highlight', () => {
    const tree = render({
      highlights: [
        momentHighlight('m1', [photo('p1')]),
        {
          kind: 'event',
          event: { type: 'trip', title: 'Lake District' },
          tripMembers: [
            { entryId: 'm2', date: '2019-07-01', media: [photo('p2')] },
            { entryId: 'm3', date: '2019-07-02', media: [photo('p3')] },
          ],
        },
      ],
    });
    const ids = stripItems(tree).map((item) => item.findByType('DerivativeImage').props.media.id);
    expect(ids).toEqual(['p1', 'p2', 'p3']);
  });

  it('a `focus` override replaces the highlight-derived gallery with its own moments', () => {
    const tree = render({
      highlights: [momentHighlight('m1', [photo('p1')])],
      focus: { moments: [{ entryId: 'm2', date: '2019-08-01', media: [photo('focused-1'), photo('focused-2')] }] },
    });
    const ids = stripItems(tree).map((item) => item.findByType('DerivativeImage').props.media.id);
    expect(ids).toEqual(['focused-1', 'focused-2']);
  });

  it('resets to the first item when the gallery itself changes', () => {
    const tree = render({
      highlights: [momentHighlight('m1', [photo('p1'), photo('p2')])],
    });
    act(() => {
      tree.root.findByProps({ testID: 'year-media-strip-item-1' }).props.onPress();
    });
    expect(position(tree)).toBe('2 of 2');

    act(() => {
      tree.update(
        <YearMedia highlights={[momentHighlight('m9', [photo('q1'), photo('q2'), photo('q3')])]} />,
      );
    });
    expect(position(tree)).toBe('1 of 3');
    expect(currentTile(tree).findByType('DerivativeImage').props.media.id).toBe('q1');
  });
});
