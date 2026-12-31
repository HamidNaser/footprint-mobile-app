/**
 * LocationPicker Component
 * 
 * Modal for picking a location on the map.
 * Used when creating/editing journal entries.
 * 
 * Features:
 * - Map with draggable pin
 * - Current location button
 * - Reverse geocoding to show address
 * - Search for places
 */

import React, { useState, useEffect, useRef, useCallback, memo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Modal,
  TextInput,
  ActivityIndicator,
  Keyboard,
  Platform,
  Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import { Ionicons } from '@expo/vector-icons';

import LocationService, { PermissionStatus } from '../../services/LocationService';
import { locationProblemMessage, showLocationProblem } from '../../utils/locationProblem';
import { nameSpot } from '../../services/PlaceSearchService';
import { geographyFromAddress } from '../../utils/locationGeography';
import { useLook } from '../../theme/LookProvider';
import { makeStyles } from '../../theme/makeStyles';
import { inkFor } from '../../theme/palettes';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

// Default region
const DEFAULT_REGION = {
  latitude: 37.7749,
  longitude: -122.4194,
  latitudeDelta: 0.01,
  longitudeDelta: 0.01,
};

/**
 * Header component
 */
const Header = memo(({ onClose, onConfirm, canConfirm, title }) => {
  const { palette } = useLook();
  const styles = useStyles();
  return (
  <View style={styles.header}>
    <TouchableOpacity style={styles.headerButton} onPress={onClose}>
      <Ionicons name="close" size={24} color={palette.text} />
    </TouchableOpacity>
    <Text style={styles.headerTitle}>{title}</Text>
    <TouchableOpacity
      style={[styles.headerButton, !canConfirm && styles.headerButtonDisabled]}
      onPress={onConfirm}
      disabled={!canConfirm}
    >
      <Text style={[styles.confirmText, !canConfirm && styles.confirmTextDisabled]}>
        Done
      </Text>
    </TouchableOpacity>
  </View>
);
});

Header.displayName = 'Header';

/**
 * Search bar component
 */
const SearchBar = memo(({ value, onChangeText, onSubmit, loading }) => {
  const { palette } = useLook();
  const styles = useStyles();
  return (
  <View style={styles.searchContainer}>
    <View style={styles.searchBar}>
      <Ionicons name="search" size={20} color={palette.textMuted} />
      <TextInput
        style={styles.searchInput}
        placeholder="Search for a place"
        placeholderTextColor={palette.textMuted}
        value={value}
        onChangeText={onChangeText}
        onSubmitEditing={onSubmit}
        returnKeyType="search"
      />
      {loading && <ActivityIndicator size="small" color={palette.primaryText} />}
      {value.length > 0 && !loading && (
        <TouchableOpacity onPress={() => onChangeText('')}>
          <Ionicons name="close-circle" size={20} color={palette.textMuted} />
        </TouchableOpacity>
      )}
    </View>
  </View>
);
});

SearchBar.displayName = 'SearchBar';

/**
 * Location info bar: the place's name, editable, and a "Remove place" action once a place
 * is picked (FR-010).
 */
const LocationInfo = memo(({ name, onChangeName, loading, hasLocation, onRemove }) => {
  const { palette } = useLook();
  const styles = useStyles();
  return (
  <View style={styles.locationInfo}>
    <View style={styles.locationInfoRow}>
      <Ionicons name="location" size={20} color={palette.primaryText} />
      <TextInput
        testID="location-name-input"
        style={styles.locationNameInput}
        placeholder="Name this place"
        placeholderTextColor={palette.textMuted}
        value={name}
        onChangeText={onChangeName}
        numberOfLines={1}
      />
      {loading && <ActivityIndicator size="small" color={palette.primaryText} />}
    </View>
    {hasLocation && (
      <TouchableOpacity style={styles.removePlace} onPress={onRemove}>
        <Text style={styles.removePlaceText}>Remove place</Text>
      </TouchableOpacity>
    )}
  </View>
);
});

LocationInfo.displayName = 'LocationInfo';

/**
 * Map controls
 */
const MapControls = memo(({ onCenterUser, loading }) => {
  const { palette } = useLook();
  const styles = useStyles();
  return (
  <View style={styles.mapControls}>
    <TouchableOpacity style={styles.controlButton} onPress={onCenterUser} disabled={loading}>
      {loading ? (
        <ActivityIndicator size="small" color={palette.primaryText} />
      ) : (
        <Ionicons name="locate" size={22} color={palette.primaryText} />
      )}
    </TouchableOpacity>
  </View>
);
});

MapControls.displayName = 'MapControls';

/**
 * LocationPicker component
 */
export const LocationPicker = ({
  visible,
  onClose,
  onSelect,
  initialLocation,
  title = 'Pick Location',
  primaryColor: primaryColorProp,
  fullScreen = false,
  accessToken,
}) => {
  const { palette } = useLook();
  const styles = useStyles();
  const primaryColor = primaryColorProp ?? palette.primary;
  const mapRef = useRef(null);

  // State
  const [region, setRegion] = useState(null);
  const [selectedLocation, setSelectedLocation] = useState(null);
  // The editable name field (FR-010): seeded from `initialLocation.name`, a reverse-geocode's
  // formatted address, or a `places/name` lookup -- whichever last resolved -- but always
  // overridable by what the person types.
  const [name, setName] = useState('');
  // city/region/country/countryCode of the selected position (030 FR-012); empty when
  // the position has no reverse-geocode result.
  const [geography, setGeography] = useState({});
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [geocoding, setGeocoding] = useState(false);
  const [naming, setNaming] = useState(false);

  /**
   * Initialize with current or initial location. An explicit null/undefined check, not
   * truthiness -- a saved (0,0) place ("Null Island") is a real, nameable spot
   * (contracts/067-finish-editing-memories/api.md), never "missing", and `0 && 0` is falsy.
   */
  useEffect(() => {
    if (visible) {
      if (initialLocation?.lat != null && initialLocation?.lng != null) {
        const loc = {
          latitude: initialLocation.lat,
          longitude: initialLocation.lng,
        };
        setSelectedLocation(loc);
        setRegion({
          ...loc,
          latitudeDelta: 0.01,
          longitudeDelta: 0.01,
        });
        setName(initialLocation.name || '');
        reverseGeocode(loc.latitude, loc.longitude);
      } else {
        getCurrentLocation();
      }
    }
  }, [visible, initialLocation]);

  /**
   * Get current location
   */
  const getCurrentLocation = useCallback(async () => {
    setLoading(true);
    try {
      const { foreground } = await LocationService.checkPermissions();
      
      if (foreground !== PermissionStatus.GRANTED) {
        await LocationService.requestPermissions();
      }

      const location = await LocationService.getCurrentLocation();
      const loc = {
        latitude: location.latitude,
        longitude: location.longitude,
      };

      setSelectedLocation(loc);
      setRegion(LocationService.getRegion(loc.latitude, loc.longitude, 0.5));
      reverseGeocode(loc.latitude, loc.longitude);

      mapRef.current?.animateToRegion(
        LocationService.getRegion(loc.latitude, loc.longitude, 0.5),
        500
      );
    } catch (error) {
      console.error('[LocationPicker] Error getting location:', error);
      showLocationProblem(locationProblemMessage(error));
      // Fall back to default region
      setRegion(DEFAULT_REGION);
    }
    setLoading(false);
  }, []);

  /**
   * Reverse geocode coordinates -- the device's own geocoder, which supplies the
   * city/region/country geography (FR-012) and, absent any tap-driven lookup, the name shown.
   */
  const reverseGeocode = useCallback(async (latitude, longitude) => {
    setGeocoding(true);
    // The position changed, so the previous position's city must not outlive it.
    setGeography({});
    try {
      const result = await LocationService.reverseGeocode(latitude, longitude);
      if (result) {
        setName(result.formattedAddress);
        setGeography(geographyFromAddress(result));
      }
    } catch (error) {
      console.error('[LocationPicker] Geocoding error:', error);
      setName('');
    }
    setGeocoding(false);
  }, []);

  /**
   * Name a tapped spot through the Hub's `places/name` (contracts/api.md). Never throws --
   * `unavailable` or a found-nothing `name: null` both fall back to a typeable-but-empty field.
   *
   * Runs concurrently with the device's own `reverseGeocode`, which writes the same `name`
   * state, so whichever resolves second would otherwise win outright. A found name always
   * wins -- it is the more specific of the two -- but a `null`/`unavailable` answer never
   * blanks a name the device geocoder already found: it only fills the field when nothing
   * is there yet, never clears an address that is.
   */
  const lookupName = useCallback(async (latitude, longitude) => {
    setNaming(true);
    const result = await nameSpot(latitude, longitude, accessToken);
    setName((previous) => result?.name ?? previous);
    setNaming(false);
  }, [accessToken]);

  /**
   * Handle map press
   */
  const handleMapPress = useCallback((event) => {
    const { coordinate } = event.nativeEvent;
    setSelectedLocation(coordinate);
    reverseGeocode(coordinate.latitude, coordinate.longitude);
    lookupName(coordinate.latitude, coordinate.longitude);
  }, [reverseGeocode, lookupName]);

  /**
   * "Remove place" (FR-010): the same "null means removed" idiom `LocationDisplay`'s own
   * `onRemove` already uses one level up.
   */
  const handleRemovePlace = useCallback(() => {
    onSelect?.(null);
    onClose?.();
  }, [onSelect, onClose]);

  /**
   * Handle marker drag
   */
  const handleMarkerDrag = useCallback((event) => {
    const { coordinate } = event.nativeEvent;
    setSelectedLocation(coordinate);
  }, []);

  const handleMarkerDragEnd = useCallback((event) => {
    const { coordinate } = event.nativeEvent;
    setSelectedLocation(coordinate);
    reverseGeocode(coordinate.latitude, coordinate.longitude);
  }, [reverseGeocode]);

  /**
   * Handle search
   */
  const handleSearch = useCallback(async () => {
    if (!searchQuery.trim()) return;

    Keyboard.dismiss();
    setLoading(true);

    try {
      const result = await LocationService.geocodeAddress(searchQuery);
      if (result) {
        const loc = {
          latitude: result.latitude,
          longitude: result.longitude,
        };

        setSelectedLocation(loc);
        mapRef.current?.animateToRegion(
          LocationService.getRegion(loc.latitude, loc.longitude, 0.5),
          500
        );
        reverseGeocode(loc.latitude, loc.longitude);
      }
    } catch (error) {
      console.error('[LocationPicker] Search error:', error);
    }
    setLoading(false);
  }, [searchQuery, reverseGeocode]);

  /**
   * Handle confirm
   */
  const handleConfirm = useCallback(() => {
    if (selectedLocation) {
      onSelect?.({
        lat: selectedLocation.latitude,
        lng: selectedLocation.longitude,
        name,
        ...geography,
      });
    }
    onClose?.();
  }, [selectedLocation, name, geography, onSelect, onClose]);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle={fullScreen ? 'fullScreen' : 'pageSheet'}
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.container} edges={['top']}>
        <Header
          onClose={onClose}
          onConfirm={handleConfirm}
          canConfirm={!!selectedLocation}
          title={title}
        />

        <SearchBar
          value={searchQuery}
          onChangeText={setSearchQuery}
          onSubmit={handleSearch}
          loading={loading}
        />

        <View style={styles.mapContainer}>
          {region && (
            <MapView
              ref={mapRef}
              style={styles.map}
              provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
              initialRegion={region}
              onPress={handleMapPress}
              showsUserLocation={true}
              showsMyLocationButton={false}
            >
              {selectedLocation && (
                <Marker
                  coordinate={selectedLocation}
                  draggable
                  onDrag={handleMarkerDrag}
                  onDragEnd={handleMarkerDragEnd}
                >
                  <View style={styles.marker}>
                    <View style={[styles.markerPin, { backgroundColor: primaryColor }]}>
                      <Ionicons name="location" size={20} color={palette.onPrimary} />
                    </View>
                    <View style={[styles.markerShadow, { backgroundColor: primaryColor }]} />
                  </View>
                </Marker>
              )}
            </MapView>
          )}

          <MapControls onCenterUser={getCurrentLocation} loading={loading} />

          {/* Crosshair when no location selected */}
          {!selectedLocation && (
            <View style={styles.crosshair}>
              <Ionicons name="add" size={32} color={palette.pinUnknown} />
            </View>
          )}
        </View>

        <LocationInfo
          name={name}
          onChangeName={setName}
          loading={geocoding || naming}
          hasLocation={!!selectedLocation}
          onRemove={handleRemovePlace}
        />
      </SafeAreaView>
    </Modal>
  );
};

/**
 * Compact location display component
 * Shows selected location with edit button
 */
export const LocationDisplay = memo(({
  location,
  onPress,
  onRemove,
  placeholder = 'Add location',
  primaryColor: primaryColorProp,
}) => {
  const { palette } = useLook();
  const styles = useStyles();
  const primaryColor = primaryColorProp ?? palette.primary;
  if (!location) {
    return (
      <TouchableOpacity style={styles.locationDisplay} onPress={onPress}>
        <Ionicons name="location-outline" size={20} color={palette.textMuted} />
        <Text style={styles.locationPlaceholder}>{placeholder}</Text>
      </TouchableOpacity>
    );
  }

  return (
    <View style={styles.locationDisplayFilled}>
      <TouchableOpacity style={styles.locationDisplayContent} onPress={onPress}>
        <Ionicons name="location" size={20} color={inkFor(palette, primaryColor)} />
        <Text style={styles.locationDisplayText} numberOfLines={1}>
          {location.name || `${location.lat.toFixed(4)}, ${location.lng.toFixed(4)}`}
        </Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.locationRemove} onPress={onRemove}>
        <Ionicons name="close-circle" size={20} color={palette.textMuted} />
      </TouchableOpacity>
    </View>
  );
});

LocationDisplay.displayName = 'LocationDisplay';

const useStyles = makeStyles((p) => ({
  container: {
    flex: 1,
    backgroundColor: p.surface,
  },

  // Header
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: p.line,
  },
  headerButton: {
    padding: 8,
    minWidth: 60,
  },
  headerButtonDisabled: {
    opacity: 0.5,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: p.textLabel,
  },
  confirmText: {
    fontSize: 17,
    fontWeight: '600',
    color: p.primaryText,
    textAlign: 'right',
  },
  confirmTextDisabled: {
    color: p.textMuted,
  },

  // Search
  searchContainer: {
    padding: 12,
    backgroundColor: p.chipFill,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: p.surface,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 44,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    color: p.textLabel,
  },

  // Map
  mapContainer: {
    flex: 1,
    position: 'relative',
  },
  map: {
    flex: 1,
  },
  mapControls: {
    position: 'absolute',
    top: 16,
    right: 16,
  },
  controlButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: p.surface,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 4,
    shadowColor: p.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
  },
  crosshair: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    marginLeft: -16,
    marginTop: -16,
    opacity: 0.5,
  },

  // Marker
  marker: {
    alignItems: 'center',
  },
  markerPin: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: p.onMedia,
    elevation: 4,
    shadowColor: p.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
  },
  markerShadow: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginTop: -5,
    opacity: 0.3,
  },

  // Location info
  locationInfo: {
    padding: 16,
    backgroundColor: p.surface,
    borderTopWidth: 1,
    borderTopColor: p.line,
    minHeight: 60,
  },
  locationInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  locationNameInput: {
    flex: 1,
    fontSize: 15,
    color: p.textLabel,
    paddingVertical: 4,
  },
  removePlace: {
    marginTop: 8,
    marginLeft: 32,
    alignSelf: 'flex-start',
  },
  removePlaceText: {
    fontSize: 14,
    fontWeight: '600',
    color: p.dangerStrong,
  },

  // Location display (compact)
  locationDisplay: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    backgroundColor: p.chipFill,
    borderRadius: 8,
    gap: 8,
  },
  locationPlaceholder: {
    fontSize: 15,
    color: p.textMuted,
  },
  locationDisplayFilled: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: p.chipFill,
    borderRadius: 8,
  },
  locationDisplayContent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    gap: 8,
  },
  locationDisplayText: {
    flex: 1,
    fontSize: 15,
    color: p.textLabel,
  },
  locationRemove: {
    padding: 12,
  },
}));

export default LocationPicker;
