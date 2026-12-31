/**
 * 084 T011: the header every New screen draws (contract section 4; common.md section 5).
 *
 * The screen's name at the top left in the blue script (34px, line 30; the blue is fixed and does
 * not follow the cover); at the right the calendar with a star ("Events", opens Events), the gold
 * bell ("Notifications", no action, as today) and the person's own picture ("My Profile", opens
 * Profile). `onBack` puts a back arrow ("Back") before the title. `extraItems` is drawn before the
 * calendar; `below` under the row. 9px between items, 8px below. Each item is 32px with a hit
 * slop that makes its touch area 44. There is no date control here (common.md section 10).
 * 102 T007: an optional `titleColour` replaces the title's fixed blue; absent, it is unchanged.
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

const ITEM = 32;
const TOUCH_SLOP = 6; // 32 + 6 + 6 = 44
const HIT_SLOP = { top: TOUCH_SLOP, bottom: TOUCH_SLOP, left: TOUCH_SLOP, right: TOUCH_SLOP };

const layout = {
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 4, marginBottom: 8 },
  title: { flex: 1, fontSize: 34, lineHeight: 30 },
  back: { width: ITEM, height: ITEM, marginRight: 9, alignItems: 'center', justifyContent: 'center' },
  right: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  item: { width: ITEM, height: ITEM, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: 2, right: 2, width: 9, height: 9, borderRadius: 5 },
};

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
    <View testID="new-header">
      <View style={layout.row}>
        {onBack ? (
          <Pressable
            style={layout.back}
            hitSlop={HIT_SLOP}
            onPress={onBack}
            accessibilityRole="button"
            accessibilityLabel="Back"
            testID="new-header-back"
          >
            <Ionicons name="arrow-back" size={24} color={colours.panel.text} />
          </Pressable>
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
            <Pressable
              style={layout.item}
              hitSlop={HIT_SLOP}
              onPress={() => navigation.navigate('Events')}
              accessibilityRole="button"
              accessibilityLabel="Events"
              testID="new-header-events"
            >
              <CalendarStarIcon />
            </Pressable>
          ) : null}
          {showIcons ? (
            <>
              <Pressable
                style={layout.item}
                hitSlop={HIT_SLOP}
                accessibilityRole="button"
                accessibilityLabel="Notifications"
                testID="new-header-bell"
              >
                <GoldBellIcon />
                {bellDot ? (
                  <View
                    style={[layout.dot, { backgroundColor: colours.header.calendar.top }]}
                    testID="new-header-bell-dot"
                  />
                ) : null}
              </Pressable>
              <Pressable
                style={layout.item}
                hitSlop={HIT_SLOP}
                onPress={() => navigation.navigate('Profile')}
                accessibilityRole="button"
                accessibilityLabel="My Profile"
                testID="new-header-profile"
              >
                <Avatar src={user?.avatarUrl} name={user?.name || ''} size={ITEM} />
              </Pressable>
            </>
          ) : null}
        </View>
      </View>
      {below}
    </View>
  );
}

export default NewHeader;
