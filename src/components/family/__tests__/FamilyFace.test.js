/** 078 T015: the Family face (photo, or a fixed hand-drawn face, never letters). */
import React from 'react';
import { Image, Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import FamilyFace from '../FamilyFace';
import { faceIndexFor } from '../FamilyFace';
import FACES from '../../../../assets/family-faces';

global.IS_REACT_ACT_ENVIRONMENT = true;
const mount = (props) => { let r; act(() => { r = renderer.create(<FamilyFace name="Mira Sample" ringColor="#405de4" {...props} />); }); return r; };
const img = (r) => r.root.findByType(Image);
const flat = (s) => Object.assign({}, ...[].concat(s).flat(5).filter(Boolean));
const outer = (r) => r.root.findAll((n) => n.props?.accessibilityLabel)[0];

describe('FamilyFace', () => {
  it('shows the photo when there is one', () => {
    const r = mount({ id: 'p1', photo: 'https://x.test/a.jpg' });
    expect(img(r).props.source).toEqual({ uri: 'https://x.test/a.jpg' });
  });

  it('shows a hand-drawn face from the set when there is no photo, never letters', () => {
    const r = mount({ id: 'p1' });
    expect(FACES).toContain(img(r).props.source);
    expect(r.root.findAllByType(Text)).toHaveLength(0);
    expect(JSON.stringify(r.toJSON().children)).not.toMatch(/"MS"|Mira/);
  });

  it('gives the same id the same face every time, and uses the whole set', () => {
    expect(FACES.length).toBeGreaterThanOrEqual(12);
    expect(img(mount({ id: 'abc' })).props.source).toBe(img(mount({ id: 'abc' })).props.source);
    expect(faceIndexFor('abc')).toBe(faceIndexFor('abc'));
    const seen = new Set(Array.from({ length: 200 }, (_, i) => faceIndexFor(`person-${i}`)));
    expect(seen.size).toBe(FACES.length);
    seen.forEach((i) => { expect(i).toBeGreaterThanOrEqual(0); expect(i).toBeLessThan(FACES.length); });
  });

  it('falls back to a drawn face when the photo fails to load', () => {
    const r = mount({ id: 'p2', photo: 'https://x.test/broken.jpg' });
    act(() => { img(r).props.onError(); });
    expect(img(r).props.source).toBe(FACES[faceIndexFor('p2')]);
  });

  it('treats an empty photo as no photo', () => {
    expect(FACES).toContain(img(mount({ id: 'p3', photo: '' })).props.source);
  });

  it('is round and clamps the size to 48..64', () => {
    const sizeOf = (size) => flat(outer(mount({ id: 'p1', size })).props.style);
    expect(sizeOf(20).width).toBe(48);
    expect(sizeOf(100).width).toBe(64);
    expect(sizeOf(56).width).toBe(56);
    expect(sizeOf(undefined).width).toBeGreaterThanOrEqual(48);
    const s = sizeOf(56);
    expect(s.height).toBe(56);
    expect(s.borderRadius).toBe(28);
  });

  it('draws a ring in the colour it is given', () => {
    const s = flat(outer(mount({ id: 'p1', ringColor: '#c33742' })).props.style);
    expect(s.borderColor).toBe('#c33742');
    expect(s.borderWidth).toBeGreaterThan(0);
  });

  it('is labelled with the person name', () => {
    expect(outer(mount({ id: 'p1', name: 'Aunt Rana' })).props.accessibilityLabel).toBe('Aunt Rana');
  });
});
