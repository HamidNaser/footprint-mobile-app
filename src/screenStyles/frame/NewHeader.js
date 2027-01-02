/**
 * 084 T011: the header every New screen draws (contract section 4; common.md section 5).
 *
 * The screen's name at the top left in the blue script (34px, line 30; the colour is fixed per look); at the right the calendar ("Events", opens Events), the
 * bell ("Notifications", no action, as today) and the person's own picture ("My Profile", opens
 * Profile). `onBack` puts a back arrow ("Back") before the title. `extraItems` is drawn before the
 * calendar; `below` under the row. 9px between items, 8px below. Each item is 32px with a hit
 * slop that makes its touch area 44. There is no date control here (common.md section 10).
 * 102 T007: an optional `titleColour` replaces the title's fixed blue; absent, it is unchanged.
 * 110 T008 (FR-013, FR-015, FR-016): the calendar and bell are brown outline icons (`icons.js`),
 * the unread dot is in the accent, and a long press on any item shows its name (`IconName`) for
 * as long as it is held; a short tap and the 44 touch area are as before. The bell and the
 * picture hold their name to their right edge so it stays on screen.
 */
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';

import Avatar from '../../components/Avatar';
import { useAuth } from '../../context/AuthContext';
import { useScriptFont } from '../../theme/scriptFont';
import { useFrameColours } from './useFrameColours';
import { CalendarStarIcon, GoldBellIcon } from './icons';
import { IconName, useIconName } from './IconName';

const ITEM = 32;
const TOUCH_SLOP = 6; // 32 + 6 + 6 = 44
const HIT_SLOP = { top: TOUCH_SLOP, bottom: TOUCH_SLOP, left: TOUCH_SLOP, right: TOUCH_SLOP };

const layout = {
  // 110 T008 fix round 1: the long-press name hangs below the row; the header stacks above the
  // screen's later siblings (tabs, Filter, date bar) so they don't paint over it.
  root: { zIndex: 10 },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 4, marginBottom: 8 },
  title: { flex: 1, fontSize: 34, lineHeight: 30 },
  back: { width: ITEM, height: ITEM, marginRight: 9, alignItems: 'center', justifyContent: 'center' },
  right: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  item: { width: ITEM, height: ITEM, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: 2, right: 2, width: 9, height: 9, borderRadius: 5 },
};

// One header control: today's Pressable (style, 44 touch area, tap, name) plus the long-press name.
function HeaderItem({ style, label, onPress, testID, align, children }) {
  const { visible, handlers } = useIconName();
  return (
    <Pressable
      style={style}
      hitSlop={HIT_SLOP}
      onPress={onPress}
      {...handlers}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
    >
      {children}
      <IconName visible={visible} label={label} align={align} />
    </Pressable>
  );
}

export function NewHeader({
  title,
  onBack,
  showCalendar = true,
  showIcons = true,
  bellDot = false,
  extraItems,
  below,
  titleColour,
}) {
  const navigation = useNavigation();
  const colours = useFrameColours();
  const scriptFont = useScriptFont();
  const { user } = useAuth();

  return (
    <View testID="new-header" style={layout.root}>
      <View style={layout.row}>
        {onBack ? (
          <HeaderItem style={layout.back} onPress={onBack} label="Back" testID="new-header-back">
            <Ionicons name="arrow-back" size={24} color={colours.panel.text} />
          </HeaderItem>
        ) : null}
        <Text
          numberOfLines={1}
          accessibilityRole="header"
          testID="new-header-title"
          style={[layout.title, { color: titleColour || colours.header.title, fontFamily: scriptFont }]}
        >
          {title}
        </Text>
        <View style={layout.right}>
          {extraItems}
          {showCalendar ? (
            <HeaderItem
              style={layout.item}
              onPress={() => navigation.navigate('Events')}
              label="Events"
              testID="new-header-events"
            >
              <CalendarStarIcon />
            </HeaderItem>
          ) : null}
          {showIcons ? (
            <>
              <HeaderItem style={layout.item} label="Notifications" testID="new-header-bell" align="end">
                <GoldBellIcon />
                {bellDot ? (
                  <View
                    style={[layout.dot, { backgroundColor: colours.panel.strong }]}
                    testID="new-header-bell-dot"
                  />
                ) : null}
              </HeaderItem>
              <HeaderItem
                style={layout.item}
                onPress={() => navigation.navigate('Profile')}
                label="My Profile"
                testID="new-header-profile"
                align="end"
              >
                <Avatar src={user?.avatarUrl} name={user?.name || ''} size={ITEM} />
              </HeaderItem>
            </>
          ) : null}
        </View>
      </View>
      {below}
    </View>
  );
}

export default NewHeader;
