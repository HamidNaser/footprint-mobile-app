// 084 T011: the New header and page. Names, targets, sizes and colours from the brief's
// "Exact look" and contract section 4; White and Dark.
import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import { CoverColourService } from '../../../services/CoverColourService';
import { screenStyleColours } from '../../../theme/screenStyleColours';

const mockNavigate = jest.fn();
let mockUser = { id: 'u-1', name: 'Reem Naser', avatarUrl: 'https://img.example/me.png' };
let mockLook = 'white';
let mockCover = '#0066ad';
let mockFamily = 'DancingScript';
const mockFocusCallbacks = [];

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
  useFocusEffect: (cb) => { mockFocusCallbacks.push(cb); },
}));
jest.mock('react-native-safe-area-context', () => {
  const { View } = require('react-native');
  return { SafeAreaView: (props) => <View {...props} testID={props.testID || 'safe-area'} /> };
});
jest.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock('../../../theme/LookProvider', () => ({ useLook: () => ({ look: mockLook }) }));
jest.mock('../../../hooks/useCoverColour', () => ({ useCoverColour: () => mockCover }));
jest.mock('@expo/vector-icons', () => {
  const { Text } = require('react-native');
  return { Ionicons: ({ name }) => <Text style={{ color: '#000' }}>{name}</Text> };
});
jest.mock('../../../theme/scriptFont', () => ({ useScriptFont: () => mockFamily }));

const { NewHeader } = require('../NewHeader');
const { NewPage } = require('../NewPage');

const mount = (el) => {
  let tree;
  act(() => { tree = renderer.create(el); });
  return tree;
};
const byLabel = (tree, label) => tree.root.findAll(
  (n) => n.props.accessibilityLabel === label && typeof n.type !== 'string',
)[0];
const flat = (style) => Object.assign({}, ...[].concat(style).flat(Infinity).filter(Boolean));
const touch = (node) => {
  const s = flat(node.props.style);
  const slop = node.props.hitSlop || {};
  return {
    w: Math.max(s.width ?? 0, s.minWidth ?? 0) + (slop.left || 0) + (slop.right || 0),
    h: Math.max(s.height ?? 0, s.minHeight ?? 0) + (slop.top || 0) + (slop.bottom || 0),
  };
};

beforeEach(() => {
  mockNavigate.mockClear();
  mockLook = 'white';
  mockCover = '#0066ad';
  mockFamily = 'DancingScript';
  mockFocusCallbacks.length = 0;
  CoverColourService.refresh.mockClear();
});

describe.each(['white', 'dark'])('NewHeader (%s)', (look) => {
  beforeEach(() => { mockLook = look; });

  // 103 T002: the title is in the fixed text colour of the look, whatever the cover.
  it('draws the title in the fixed text colour script, 34px with line height 30, whatever the cover', () => {
    const blue = screenStyleColours(look, '#0066ad').header.title;
    expect(blue).toBe(look === 'dark' ? '#f4efe7' : '#302b25');
    ['#0066ad', '#5a3a26'].forEach((cover) => {
      mockCover = cover;
      const tree = mount(<NewHeader title="Family" />);
      const style = flat(tree.root.findByProps({ testID: 'new-header-title' }).props.style);
      expect(style).toMatchObject({ fontSize: 34, lineHeight: 30, color: blue, fontFamily: 'DancingScript' });
      expect(style.fontWeight).toBeUndefined();
    });
  });

  it('uses the system font until the script font has loaded', () => {
    mockFamily = undefined;
    const tree = mount(<NewHeader title="Family" />);
    const style = flat(tree.root.findByProps({ testID: 'new-header-title' }).props.style);
    expect(style.fontFamily).toBeUndefined();
    expect(style.fontSize).toBe(34);
  });

  it('shows the calendar, the bell and the picture, each with its accessible name', () => {
    const tree = mount(<NewHeader title="Journal" />);
    ['Events', 'Notifications', 'My Profile'].forEach((name) => {
      expect(byLabel(tree, name)).toBeTruthy();
      expect(byLabel(tree, name).props.accessibilityRole).toBe('button');
    });
    expect(byLabel(tree, 'Back')).toBeUndefined();
  });

  it('every control has a touch area of at least 44', () => {
    const tree = mount(<NewHeader title="Events" onBack={() => {}} />);
    ['Back', 'Events', 'Notifications', 'My Profile'].forEach((name) => {
      const { w, h } = touch(byLabel(tree, name));
      expect(w).toBeGreaterThanOrEqual(44);
      expect(h).toBeGreaterThanOrEqual(44);
    });
  });

  it('draws the calendar and the bell in the colours of the brief', () => {
    const tree = mount(<NewHeader title="Journal" />);
    const header = screenStyleColours(look, '#0066ad').header;
    expect(header.calendar).toMatchObject({
      edge: '#d9d9de', top: '#ff4d5e', rings: '#5b3b8c', star: '#ffb300',
    });
    expect(header.bell).toMatchObject({ body: '#ffb300', clapper: '#e8890c' });
    const fills = tree.root.findAll((n) => n.props.fill).map((n) => n.props.fill);
    [header.calendar.top, header.calendar.rings, header.calendar.star, header.bell.body, header.bell.clapper]
      .forEach((c) => expect(fills).toContain(c));
    expect(tree.root.findAll((n) => n.props.stroke === header.calendar.edge).length).toBeGreaterThan(0);
  });
});

describe('NewHeader behaviour', () => {
  it('the calendar opens Events and the picture opens Profile; the bell does nothing', () => {
    const tree = mount(<NewHeader title="Journal" />);
    act(() => { byLabel(tree, 'Events').props.onPress(); });
    expect(mockNavigate).toHaveBeenLastCalledWith('Events');
    act(() => { byLabel(tree, 'My Profile').props.onPress(); });
    expect(mockNavigate).toHaveBeenLastCalledWith('Profile');
    mockNavigate.mockClear();
    expect(byLabel(tree, 'Notifications').props.onPress).toBeUndefined();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('onBack draws the back arrow and calls it', () => {
    const onBack = jest.fn();
    const tree = mount(<NewHeader title="Events" onBack={onBack} showCalendar={false} />);
    act(() => { byLabel(tree, 'Back').props.onPress(); });
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(byLabel(tree, 'Events')).toBeUndefined();
    expect(byLabel(tree, 'Notifications')).toBeTruthy();
  });

  it('showIcons=false hides the bell and the picture', () => {
    const tree = mount(<NewHeader title="Screen styles" onBack={() => {}} showCalendar={false} showIcons={false} />);
    ['Events', 'Notifications', 'My Profile'].forEach((n) => expect(byLabel(tree, n)).toBeUndefined());
    expect(byLabel(tree, 'Back')).toBeTruthy();
  });

  it('bellDot draws a dot on the bell only when asked', () => {
    expect(mount(<NewHeader title="Home" />).root.findAllByProps({ testID: 'new-header-bell-dot' })).toHaveLength(0);
    expect(mount(<NewHeader title="Home" bellDot />).root.findAllByProps({ testID: 'new-header-bell-dot' }).length).toBeGreaterThan(0);
  });

  it('extraItems come before the calendar; below comes under the row', () => {
    const tree = mount(
      <NewHeader title="Home" extraItems={<Text style={{ color: '#000' }} testID="extra">+</Text>} below={<Text style={{ color: '#000' }} testID="below">tabs</Text>} />,
    );
    const ids = tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID).map((n) => n.props.testID);
    expect(ids.indexOf('extra')).toBeLessThan(ids.indexOf('new-header-events'));
    expect(ids.indexOf('below')).toBeGreaterThan(ids.indexOf('new-header-profile'));
  });

  it('uses 9px between items and 8px below the row', () => {
    const tree = mount(<NewHeader title="Home" />);
    const rows = tree.root.findAll((n) => typeof n.type === 'string' && n.props.style);
    const styles = rows.map((n) => flat(n.props.style));
    expect(styles.some((s) => s.gap === 9)).toBe(true);
    expect(styles.some((s) => s.marginBottom === 8)).toBe(true);
  });

  it('has no date control', () => {
    const tree = mount(<NewHeader title="Journal" />);
    const labels = tree.root.findAll((n) => n.props.accessibilityLabel).map((n) => n.props.accessibilityLabel);
    expect(labels.filter((l) => /date|calendar/i.test(l))).toEqual([]);
  });
});

describe.each(['white', 'dark'])('NewPage (%s)', (look) => {
  beforeEach(() => { mockLook = look; });

  it('is tinted with the page colour and keeps the top safe area', () => {
    const tree = mount(<NewPage testID="page"><Text style={{ color: '#000' }}>x</Text></NewPage>);
    const page = tree.root.findAll((n) => n.props.testID === 'page' && n.props.style)[0];
    expect(flat(page.props.style).backgroundColor).toBe(screenStyleColours(look, '#0066ad').page);
    expect(page.props.edges).toEqual(['top']);
  });

  it('preview has the tint, no safe area, no focus hook and makes no request', () => {
    const tree = mount(<NewPage preview testID="page"><Text style={{ color: '#000' }}>x</Text></NewPage>);
    const page = tree.root.findAll((n) => n.props.testID === 'page' && n.props.style)[0];
    expect(flat(page.props.style).backgroundColor).toBe(screenStyleColours(look, '#0066ad').page);
    expect(page.props.edges).toBeUndefined();
    expect(mockFocusCallbacks).toHaveLength(0);
    expect(CoverColourService.refresh).not.toHaveBeenCalled();
  });
});

describe('NewPage refresh', () => {
  it('refreshes the signed-in account\'s cover colour when focused', () => {
    mount(<NewPage><Text style={{ color: '#000' }}>x</Text></NewPage>);
    expect(CoverColourService.refresh).not.toHaveBeenCalled();
    mockFocusCallbacks[mockFocusCallbacks.length - 1]();
    expect(CoverColourService.refresh).toHaveBeenCalledWith('u-1');
  });

  it('asks for nothing when nobody is signed in', () => {
    mockUser = null;
    try {
      mount(<NewPage><Text style={{ color: '#000' }}>x</Text></NewPage>);
      mockFocusCallbacks[mockFocusCallbacks.length - 1]();
      expect(CoverColourService.refresh).not.toHaveBeenCalled();
    } finally {
      mockUser = { id: 'u-1', name: 'Reem Naser', avatarUrl: 'https://img.example/me.png' };
    }
  });
});

describe('102 T007: titleColour', () => {
  it('draws the title in the given colour when titleColour is passed', () => {
    const tree = mount(<NewHeader title="Journal" titleColour="#123456" />);
    const style = flat(tree.root.findByProps({ testID: 'new-header-title' }).props.style);
    expect(style.color).toBe('#123456');
    expect(style).toMatchObject({ fontSize: 34, lineHeight: 30, fontFamily: 'DancingScript' });
  });

  it.each(['white', 'dark'])('keeps today\'s fixed blue when titleColour is absent (%s)', (look) => {
    mockLook = look;
    const tree = mount(<NewHeader title="Family" />);
    const style = flat(tree.root.findByProps({ testID: 'new-header-title' }).props.style);
    expect(style.color).toBe(screenStyleColours(look, '#0066ad').header.title);
  });
});

describe('the frame does not import the registry', () => {
  const fs = require('fs');
  const path = require('path');
  it('nothing under frame/ imports registry, a stub or withScreenStyle', () => {
    const dir = path.join(__dirname, '..');
    fs.readdirSync(dir).filter((f) => f.endsWith('.js')).forEach((f) => {
      const src = fs.readFileSync(path.join(dir, f), 'utf8');
      expect(src).not.toMatch(/from ['"][^'"]*(registry|withScreenStyle|screenStyles\/screens|\/screens\/(home|journal|family|friends|timeline|events))['"]/);
    });
  });
});

describe('Gradient', () => {
  it('draws the two colours top to bottom with the given radius, and takes no touches', () => {
    const { Gradient } = require('../Gradient');
    const tree = mount(<Gradient colors={['#111111', '#222222']} radius={8} />);
    const stops = tree.root.findAll((n) => n.props.stopColor).map((n) => n.props.stopColor);
    expect(stops).toEqual(['#111111', '#222222']);
    expect(tree.root.findAll((n) => n.props.rx === 8).length).toBeGreaterThan(0);
    expect(tree.root.findByProps({ testID: 'frame-gradient' }).props.pointerEvents).toBe('none');
  });
});
