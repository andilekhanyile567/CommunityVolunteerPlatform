// components/FullScreenMapPicker.tsx
import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
  Platform,
  Modal,
  StatusBar,
} from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';

interface PickedLocation {
  latitude: number;
  longitude: number;
  address: string;
  city: string;
  province: string;
}

export default function FullScreenMapPicker({
  visible,
  onClose,
  onConfirm,
  initialRegion,
}: {
  visible: boolean;
  onClose: () => void;
  onConfirm: (location: PickedLocation) => void;
  initialRegion?: { latitude: number; longitude: number };
}) {
  const [region, setRegion] = useState({
    latitude: initialRegion?.latitude ?? -29.8587,
    longitude: initialRegion?.longitude ?? 31.0218,
    latitudeDelta: 0.05,
    longitudeDelta: 0.05,
  });
  const [markerCoord, setMarkerCoord] = useState({
    latitude: initialRegion?.latitude ?? -29.8587,
    longitude: initialRegion?.longitude ?? 31.0218,
  });
  const [resolvedAddress, setResolvedAddress] = useState('Tap the map or search for a place');
  const [loadingGeo, setLoadingGeo] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);

  const reverseGeocode = useCallback(async (lat: number, lng: number) => {
    setLoadingGeo(true);
    try {
      const results = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng });
      if (results.length > 0) {
        const r = results[0];
        const street = [r.streetNumber, r.street].filter(Boolean).join(' ');
        const city = r.city || r.subregion || '';
        const province = r.region || '';
        const display = [street, city, province].filter(Boolean).join(', ') || 'Selected location';
        setResolvedAddress(display);
        return { street, city, province };
      }
    } catch {
      setResolvedAddress('Could not resolve address');
    } finally {
      setLoadingGeo(false);
    }
    return { street: '', city: '', province: '' };
  }, []);

  const handleSearch = async () => {
    if (!searchQuery.trim()) {
      Alert.alert('Enter a location', 'Please type a place name or address.');
      return;
    }
    setSearching(true);
    try {
      const geocodeResults = await Location.geocodeAsync(searchQuery.trim());
      if (geocodeResults.length > 0) {
        const { latitude, longitude } = geocodeResults[0];
        setMarkerCoord({ latitude, longitude });
        setRegion(r => ({ ...r, latitude, longitude, latitudeDelta: 0.01, longitudeDelta: 0.01 }));
        await reverseGeocode(latitude, longitude);
      } else {
        Alert.alert('No results', 'No location found for the given search.');
      }
    } catch {
      Alert.alert('Search failed', 'Could not search for the location. Check your internet connection.');
    } finally {
      setSearching(false);
    }
  };

  const handleMapPress = async (e: any) => {
    const { latitude, longitude } = e.nativeEvent.coordinate;
    setMarkerCoord({ latitude, longitude });
    await reverseGeocode(latitude, longitude);
  };

  const handleMyLocation = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Denied', 'Location permission is required.');
        return;
      }
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const { latitude, longitude } = loc.coords;
      setMarkerCoord({ latitude, longitude });
      setRegion(r => ({ ...r, latitude, longitude, latitudeDelta: 0.01, longitudeDelta: 0.01 }));
      await reverseGeocode(latitude, longitude);
    } catch {
      Alert.alert('Error', 'Could not get your current location.');
    }
  };

  const handleConfirm = async () => {
    const { latitude, longitude } = markerCoord;
    setLoadingGeo(true);
    try {
      const geo = await reverseGeocode(latitude, longitude);
      onConfirm({
        latitude,
        longitude,
        address: geo.street,
        city: geo.city,
        province: geo.province,
      });
    } catch {
      onConfirm({ latitude, longitude, address: '', city: '', province: '' });
    } finally {
      setLoadingGeo(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <StatusBar barStyle="light-content" />
      <View style={styles.container}>
        <LinearGradient colors={['#081411', '#1F7A4D']} style={styles.header}>
          <TouchableOpacity onPress={onClose} style={styles.headerBack}>
            <Ionicons name="arrow-back" size={24} color="#fff" />
          </TouchableOpacity>
          <View style={styles.headerCenter}>
            <Text style={styles.headerTitle}>Pin Location</Text>
          </View>
          <TouchableOpacity style={styles.myLocationBtn} onPress={handleMyLocation}>
            <Ionicons name="locate" size={22} color="#fff" />
          </TouchableOpacity>
        </LinearGradient>

        <View style={styles.searchRow}>
          <TextInput
            style={styles.searchInput}
            placeholder="Search for a place or address"
            placeholderTextColor="#888"
            value={searchQuery}
            onChangeText={setSearchQuery}
            returnKeyType="search"
            onSubmitEditing={handleSearch}
          />
          <TouchableOpacity style={styles.searchBtn} onPress={handleSearch} disabled={searching}>
            {searching ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Ionicons name="search" size={20} color="#fff" />
            )}
          </TouchableOpacity>
        </View>

        <MapView
          style={styles.map}
          provider={PROVIDER_GOOGLE}
          region={region}
          onRegionChangeComplete={setRegion}
          onPress={handleMapPress}
          showsUserLocation
          showsMyLocationButton={false}
        >
          <Marker
            coordinate={markerCoord}
            draggable
            onDragEnd={async (e) => {
              const { latitude, longitude } = e.nativeEvent.coordinate;
              setMarkerCoord({ latitude, longitude });
              await reverseGeocode(latitude, longitude);
            }}
          />
        </MapView>

        <View style={styles.addressCard}>
          <View style={styles.addressIconWrap}>
            <Ionicons name="location" size={20} color="#1F7A4D" />
          </View>
          <View style={styles.addressTextWrap}>
            {loadingGeo ? (
              <ActivityIndicator size="small" color="#1F7A4D" />
            ) : (
              <Text style={styles.addressText} numberOfLines={2}>{resolvedAddress}</Text>
            )}
            <Text style={styles.addressHint}>Drag the pin to adjust precisely</Text>
          </View>
        </View>

        <TouchableOpacity style={styles.confirmBtn} onPress={handleConfirm} disabled={loadingGeo}>
          <LinearGradient colors={['#1F7A4D', '#081411']} style={styles.confirmGradient}>
            <Ionicons name="checkmark-circle" size={22} color="#fff" style={{ marginRight: 8 }} />
            <Text style={styles.confirmText}>Confirm This Location</Text>
          </LinearGradient>
        </TouchableOpacity>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#062E1C' },
  header: {
    paddingTop: Platform.OS === 'ios' ? 58 : 48,
    paddingBottom: 12,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerBack: { padding: 6, marginRight: 8 },
  headerCenter: { flex: 1 },
  headerTitle: { fontSize: 20, fontWeight: '800', color: '#fff' },
  myLocationBtn: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center', justifyContent: 'center',
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: '#f5f5f5',
  },
  searchInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: Platform.OS === 'ios' ? 12 : 8,
    backgroundColor: '#fff',
    fontSize: 15,
    marginRight: 10,
  },
  searchBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#1F7A4D',
    justifyContent: 'center',
    alignItems: 'center',
  },
  map: { flex: 1 },
  addressCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    marginHorizontal: 16,
    marginTop: -28,
    borderRadius: 16,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 6,
  },
  addressIconWrap: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: '#EEF6EF',
    alignItems: 'center', justifyContent: 'center',
    marginRight: 12,
  },
  addressTextWrap: { flex: 1 },
  addressText: { fontSize: 14, fontWeight: '600', color: '#1a1a1a', lineHeight: 20 },
  addressHint: { fontSize: 12, color: '#888', marginTop: 2 },
  confirmBtn: { margin: 16 },
  confirmGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    borderRadius: 16,
  },
  confirmText: { fontSize: 16, fontWeight: '700', color: '#fff' },
});