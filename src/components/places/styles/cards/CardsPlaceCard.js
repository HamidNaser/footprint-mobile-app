/**
 * 082 T010 (FR-010, FR-011, FR-014, FR-017, design record 5.2, 7): one address of the Cards style.
 *
 * Closed: a bordered row -- the address photo (66 x 45), the name (wrapping, never cut off), the
 * memory count and the round chevron (down). No circles, as drawn.
 * Open: a card -- the large photo (108 x 86), the name, the count; then, on its own line at the
 * card's FULL width under that block (beside the photo only ~54 points are left on a phone, which
 * cut an ordinary city off), ONE row: circles (24) | pin "City, State" (the city shortened with
 * "..." only when very long, the row never wraps); under it the
 * years box (newest first) and "View all memories from this place". The chevron is up.
 *
 * The arrow has its own 44-point target and only opens or closes this address; the rest of the
 * card (and "View all") opens the detail view, as today. Photo order is today's: memory photo,
 * approved place picture, drawing (node.photos through PlacePicture).
 */
import React, { memo, useCallback, useMemo } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ViewportTile } from '../../../media/ViewportLists';
import PlacePicture from '../../PlacePicture';
import IWasHereIndicator from '../../IWasHereIndicator';
import { memoriesLabel } from '../../PlaceCard';
import { newestFirst, visibleCircles } from '../../../../utils/placesTree';
import CardsCircles from './CardsCircles';
import CardsYearRow from './CardsYearRow';
import { cardsLook } from './cardsLook';

/** "City, State" (or as much of it as the place has). */
export const cityLine = (place) => {
  const geo = (place && place.geography) || {};
  const parts = [geo.city, geo.region].filter(Boolean);
  return parts.length ? parts.join(', ') : geo.country || '';
};

function CardsPlaceCard({ node, open, onTogglePlaceOpen, onPlacePress, onYearPress, themeName }) {
  const { colours, styles } = cardsLook(themeName);
  const { place, count, photos = [], contributors } = node;
  const id = place.id;
  const pressCard = useCallback(() => onPlacePress(place), [onPlacePress, place]);
  const toggle = useCallback(() => onTogglePlaceOpen(id), [onTogglePlaceOpen, id]);
  const years = useMemo(() => (open ? newestFirst(node.years) : []), [open, node.years]);
  const city = open ? cityLine(place) : '';
  const people = contributors ? contributors.people || contributors.shown : [];
  const peopleTotal = (contributors && contributors.total) || 0;
  const peopleLabel = `${peopleTotal} ${peopleTotal === 1 ? 'person' : 'people'}`;
  const hasCircles = open && visibleCircles(people).shown.length > 0;

  return (
    <ViewportTile>
    <View testID={`cards-card-${id}`} style={[styles.card, open ? styles.cardOpen : styles.cardClosed]}>
      <View style={[styles.cardHead, open && styles.cardHeadOpen]}>
        <TouchableOpacity
          testID={`cards-place-${id}`}
          style={[styles.placePress, open && styles.placePressOpen]}
          onPress={pressCard}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel={`${place.name}, ${memoriesLabel(count)}${open ? `, ${peopleLabel}` : ''}`}
        >
          <View style={styles.photoWrap}>
            <PlacePicture testID={`cards-photo-${id}`} items={photos} style={open ? styles.photoOpen : styles.photo} />
            {place.iWasHere ? (
              <View style={styles.iWasHere}>
                <IWasHereIndicator iWasHere size="small" />
              </View>
            ) : null}
          </View>
          <View style={styles.textColumn}>
            <Text style={[styles.placeName, open && styles.placeNameOpen, { color: colours.text }]}>{place.name}</Text>
            <Text style={[styles.placeCount, { color: colours.textSecondary }]}>{memoriesLabel(count)}</Text>
          </View>
        </TouchableOpacity>
        <TouchableOpacity
          testID={`cards-arrow-${id}`}
          style={[styles.arrow, open && styles.arrowOpen]}
          onPress={toggle}
          accessibilityRole="button"
          accessibilityState={{ expanded: !!open }}
          accessibilityLabel={`${open ? 'Close' : 'Open'} ${place.name}`}
        >
          <View style={styles.chevronCircle}>
            <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={colours.text} />
          </View>
        </TouchableOpacity>
      </View>

      {open && (hasCircles || city) ? (
        <TouchableOpacity
          testID={`cards-meta-${id}`}
          style={styles.meta}
          onPress={pressCard}
          activeOpacity={0.7}
          accessible={false}
        >
          <CardsCircles testID={`cards-faces-${id}`} people={people} themeName={themeName} />
          {city ? (
            <>
              {hasCircles ? <View testID={`cards-bar-${id}`} style={styles.bar} /> : null}
              <View testID={`cards-city-${id}`} style={styles.city}>
                <Ionicons name="location-outline" size={14} color={colours.textSecondary} />
                <Text style={[styles.cityText, { color: colours.text }]} numberOfLines={1} ellipsizeMode="tail">{city}</Text>
              </View>
            </>
          ) : null}
        </TouchableOpacity>
      ) : null}

      {open && years.length ? (
        <View testID={`cards-years-${id}`} style={styles.years}>
          {years.map((view, i) => (
            <CardsYearRow
              key={view.year}
              place={place}
              view={view}
              first={i === 0}
              last={i === years.length - 1}
              onYearPress={onYearPress}
              themeName={themeName}
            />
          ))}
        </View>
      ) : null}
      {open ? (
        <TouchableOpacity
          testID={`cards-viewall-${id}`}
          style={styles.viewAll}
          onPress={pressCard}
          accessibilityRole="button"
        >
          <Ionicons name="image-outline" size={16} color={colours.onViewAll} />
          <Text style={[styles.viewAllText, { color: colours.onViewAll }]}>View all memories from this place</Text>
        </TouchableOpacity>
      ) : null}
    </View>
    </ViewportTile>
  );
}

export default memo(CardsPlaceCard);
