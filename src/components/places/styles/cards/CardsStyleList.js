/**
 * 082 T010 (US4; FR-006, FR-010, FR-011, FR-014, FR-016, FR-017, FR-019): the Cards style list
 * ("Picture 1" in the drawings, design record 5.2) for the phone Places screen.
 *
 * Receives the PlacesStyleListProps of styles/registry.js and draws `rows` (the open path, in
 * order) as bordered rows: country / state / city rows with their pictures (CardsGroupRow) and
 * addresses (CardsPlaceCard), several of which may be open at once. It sits inside the screen's
 * own scroll view and does not scroll by itself; loading, error, empty states and the credits link
 * stay in PlacesScreen. Each row is memoised on its own node and open state, with the screen's
 * stable callbacks, so opening one address re-renders only that address.
 */
import React, { memo } from 'react';
import { View } from 'react-native';
import CardsGroupRow from './CardsGroupRow';
import CardsPlaceCard from './CardsPlaceCard';
import { cardsLook } from './cardsLook';

const NO_IDS = new Set();

function CardsStyleList({
  rows,
  openKeys,
  onToggleGroup,
  searching = false,
  openPlaceIds = NO_IDS,
  onTogglePlaceOpen,
  onPlacePress,
  onYearPress,
  themeName,
}) {
  const { styles } = cardsLook(themeName);
  return (
    <View testID="cards-list" style={styles.list}>
      {(rows || []).map((row) => {
        if (row.kind === 'group') {
          return (
            <CardsGroupRow
              key={row.key}
              node={row.node}
              open={searching || !!(openKeys && openKeys.has(row.key))}
              searching={searching}
              onToggleGroup={onToggleGroup}
              themeName={themeName}
            />
          );
        }
        if (row.kind !== 'place') return null;
        return (
          <CardsPlaceCard
            key={row.key}
            node={row.node}
            open={openPlaceIds.has(row.node.place.id)}
            onTogglePlaceOpen={onTogglePlaceOpen}
            onPlacePress={onPlacePress}
            onYearPress={onYearPress}
            themeName={themeName}
          />
        );
      })}
    </View>
  );
}

export default memo(CardsStyleList);
