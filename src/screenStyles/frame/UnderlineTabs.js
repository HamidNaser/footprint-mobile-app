/**
 * 084 T012: underline tabs (contract section 4; brief "Tabs and heading row").
 *
 * Equal-width tabs with 13px text and padding 7, no box or fill, a 1px line rule under the row;
 * the chosen tab has a 2.5px underline in strong and bold text. A count badge (10px bold white on
 * strong, radius 9, padding 0 5) shows only when the count is above 0. Roles are `tab` with a
 * `selected` state. `trailing` is an optional round button `{label, renderIcon, onPress}`.
 *
 * The line rule is `panel.line`; `paleLine` draws it in the paler `panel.tabLine` instead. Only New
 * Events and New Timeline pass it (096-Q1, the owner's answer B); Family, Friends and Requests keep
 * `panel.line`.
 */
import React from 'react';
import { Pressable, Text, View } from 'react-native';

import { useFrameColours } from './useFrameColours';
import { RoundIconButton } from './RoundIconButton';

const TAB_SLOP = 6; // about 32 high (13px text, padding 7, 2.5 line) + 6 + 6 = 44
const HIT_SLOP = { top: TAB_SLOP, bottom: TAB_SLOP };

const layout = {
  row: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1 },
  tabs: { flex: 1, flexDirection: 'row' },
  tab: { flex: 1, minHeight: 32, paddingVertical: 7, paddingHorizontal: 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  label: { fontSize: 13 },
  badge: { borderRadius: 9, paddingHorizontal: 5, minWidth: 18, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontSize: 10, fontWeight: '700' },
  trailing: { paddingHorizontal: 8 },
};

export function UnderlineTabs({ tabs, activeId, onChange, trailing, paleLine = false }) {
  const { panel, te, transparent } = useFrameColours();
  return (
    <View testID="underline-tabs" style={[layout.row, { borderBottomColor: paleLine ? panel.tabLine : panel.line }]}>
      <View style={layout.tabs} accessibilityRole="tablist">
        {tabs.map((tab) => {
          const chosen = tab.id === activeId;
          return (
            <Pressable
              key={tab.id}
              testID={`underline-tab-${tab.id}`}
              hitSlop={HIT_SLOP}
              accessibilityRole="tab"
              accessibilityState={{ selected: chosen }}
              onPress={() => onChange(tab.id)}
              style={[
                layout.tab,
                chosen
                  ? { borderBottomWidth: 2.5, borderBottomColor: panel.strong }
                  : { borderBottomWidth: 2.5, borderBottomColor: transparent },
              ]}
            >
              <Text
                testID={`underline-tab-label-${tab.id}`}
                style={[layout.label, { color: panel.text, fontWeight: chosen ? '700' : '400' }]}
              >
                {tab.label}
              </Text>
              {tab.count > 0 ? (
                <View testID={`underline-tab-badge-${tab.id}`} style={[layout.badge, { backgroundColor: panel.strong }]}>
                  <Text testID={`underline-tab-badge-text-${tab.id}`} style={[layout.badgeText, { color: te.onFilledPill }]}>
                    {String(tab.count)}
                  </Text>
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </View>
      {trailing ? (
        <View testID="underline-tabs-trailing" style={layout.trailing}>
          <RoundIconButton label={trailing.label} renderIcon={trailing.renderIcon} onPress={trailing.onPress} />
        </View>
      ) : null}
    </View>
  );
}

export default UnderlineTabs;
