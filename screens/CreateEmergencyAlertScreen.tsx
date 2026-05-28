// screens/CreateEmergencyAlertScreen.tsx
import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
  ScrollView,
  Platform,
  Modal,
  StatusBar,
} from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import * as Location from 'expo-location';
import { collection, doc, setDoc, serverTimestamp, Timestamp } from 'firebase/firestore';
import { auth, db } from '../firebaseConfig';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';

// ── Reusable Map Picker (with Nominatim fallback) ─────────────────────────────
interface PickedLocation {
  latitude: number;
  longitude: number;
  address: string;
  city: string;
  province: string;
}

function MapLocationPicker({ visible, onClose, onConfirm, initialRegion }: any) {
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

  // 🔧 Improved search – falls back to Nominatim
  const handleSearch = async () => {
    if (!searchQuery.trim()) {
      Alert.alert('Enter a location', 'Please type a place name or address.');
      return;
    }
    setSearching(true);
    try {
      let geocodeResults = await Location.geocodeAsync(searchQuery.trim());

      if (!geocodeResults || geocodeResults.length === 0) {
        const response = await fetch(
          `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(searchQuery.trim())}&format=json&limit=1`
        );
        const data = await response.json();
        if (data.length > 0) {
          geocodeResults = [{ latitude: parseFloat(data[0].lat), longitude: parseFloat(data[0].lon) }];
        }
      }

      if (geocodeResults && geocodeResults.length > 0) {
        const { latitude, longitude } = geocodeResults[0];
        setMarkerCoord({ latitude, longitude });
        setRegion(prev => ({ ...prev, latitude, longitude, latitudeDelta: 0.01, longitudeDelta: 0.01 }));
        await reverseGeocode(latitude, longitude);
      } else {
        Alert.alert('No results', 'No location found for the given search.');
      }
    } catch {
      try {
        const response = await fetch(
          `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(searchQuery.trim())}&format=json&limit=1`
        );
        const data = await response.json();
        if (data.length > 0) {
          const { lat, lon } = data[0];
          const latitude = parseFloat(lat);
          const longitude = parseFloat(lon);
          setMarkerCoord({ latitude, longitude });
          setRegion(prev => ({ ...prev, latitude, longitude, latitudeDelta: 0.01, longitudeDelta: 0.01 }));
          await reverseGeocode(latitude, longitude);
        } else {
          Alert.alert('Search failed', 'Could not search for the location. Check your internet connection.');
        }
      } catch {
        Alert.alert('Search failed', 'Could not search for the location. Check your internet connection.');
      }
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
      const loc = await Location.getCurrentPositionAsync({});
      const { latitude, longitude } = loc.coords;
      setMarkerCoord({ latitude, longitude });
      setRegion(prev => ({ ...prev, latitude, longitude, latitudeDelta: 0.01, longitudeDelta: 0.01 }));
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
      <View style={mapStyles.container}>
        <LinearGradient colors={['#081411', '#1F7A4D']} style={mapStyles.header}>
          <TouchableOpacity onPress={onClose} style={mapStyles.headerBack}>
            <Ionicons name="arrow-back" size={24} color="#fff" />
          </TouchableOpacity>
          <View style={mapStyles.headerCenter}>
            <Text style={mapStyles.headerTitle}>Pin Location</Text>
          </View>
          <TouchableOpacity style={mapStyles.myLocationBtn} onPress={handleMyLocation}>
            <Ionicons name="locate" size={22} color="#fff" />
          </TouchableOpacity>
        </LinearGradient>

        <View style={mapStyles.searchRow}>
          <TextInput
            style={mapStyles.searchInput}
            placeholder="Search for a place or address"
            placeholderTextColor="#888"
            value={searchQuery}
            onChangeText={setSearchQuery}
            returnKeyType="search"
            onSubmitEditing={handleSearch}
          />
          <TouchableOpacity style={mapStyles.searchBtn} onPress={handleSearch} disabled={searching}>
            {searching ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Ionicons name="search" size={20} color="#fff" />
            )}
          </TouchableOpacity>
        </View>

        <MapView
          style={mapStyles.map}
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

        <View style={mapStyles.addressCard}>
          <View style={mapStyles.addressIconWrap}>
            <Ionicons name="location" size={20} color="#1F7A4D" />
          </View>
          <View style={mapStyles.addressTextWrap}>
            {loadingGeo ? (
              <ActivityIndicator size="small" color="#1F7A4D" />
            ) : (
              <Text style={mapStyles.addressText} numberOfLines={2}>{resolvedAddress}</Text>
            )}
            <Text style={mapStyles.addressHint}>Drag the pin to adjust precisely</Text>
          </View>
        </View>

        <TouchableOpacity style={mapStyles.confirmBtn} onPress={handleConfirm} disabled={loadingGeo}>
          <LinearGradient colors={['#1F7A4D', '#081411']} style={mapStyles.confirmGradient}>
            <Ionicons name="checkmark-circle" size={22} color="#fff" style={{ marginRight: 8 }} />
            <Text style={mapStyles.confirmText}>Confirm This Location</Text>
          </LinearGradient>
        </TouchableOpacity>
      </View>
    </Modal>
  );
}

// ── Main Screen ─────────────────────────────────────────────────────────────
export default function CreateEmergencyAlertScreen({ onClose }: { onClose: () => void }) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState<PickedLocation | null>(null);
  const [mapVisible, setMapVisible] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleCreate = async () => {
    if (!title.trim() || !description.trim() || !location) {
      Alert.alert('Fill all fields', 'Please enter a title, description, and pick a location.');
      return;
    }
    setLoading(true);
    try {
      const alertRef = doc(collection(db, 'emergencyAlerts'));
      await setDoc(alertRef, {
        organizationId: auth.currentUser!.uid,
        organizationName: auth.currentUser!.displayName || 'Organization',
        title: title.trim(),
        description: description.trim(),
        city: location.city.trim().toLowerCase(),
        province: location.province.trim(),
        latitude: location.latitude,
        longitude: location.longitude,
        status: 'active',
        createdAt: serverTimestamp(),
        expiresAt: Timestamp.fromDate(new Date(Date.now() + 24 * 60 * 60 * 1000)),
      });
      Alert.alert('Alert Sent', `Volunteers in ${location.city} will see this alert.`);
      onClose();
    } catch (error: any) {
      Alert.alert('Error', error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.stickyHeader}>
        <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
          <Ionicons name="close" size={28} color="#D32F2F" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>🚨 Emergency Alert</Text>
        <View style={{ width: 28 }} />
      </View>

      <ScrollView
        style={styles.scrollArea}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.label}>Alert Title</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g., Flood relief help needed"
          placeholderTextColor="#999"
          value={title}
          onChangeText={setTitle}
        />

        <Text style={styles.label}>Description & Instructions</Text>
        <TextInput
          style={[styles.input, { minHeight: 100 }]}
          placeholder="Describe what volunteers need to do..."
          placeholderTextColor="#999"
          value={description}
          onChangeText={setDescription}
          multiline
        />

        <Text style={styles.label}>📍 Location (City)</Text>
        <TouchableOpacity
          style={styles.mapPickerBtn}
          onPress={() => setMapVisible(true)}
          activeOpacity={0.9}
        >
          <LinearGradient
            colors={['#EEF6EF', '#C8E6C9']}
            style={styles.mapPickerGradient}
          >
            <View style={styles.mapPickerIcon}>
              <Ionicons name="map" size={24} color="#1F7A4D" />
            </View>
            <View style={styles.mapPickerText}>
              <Text style={styles.mapPickerTitle}>
                {location ? '✅ City Selected' : '📌 Pick City on Map'}
              </Text>
              <Text style={styles.mapPickerSub}>
                {location
                  ? `${location.city}, ${location.province}`
                  : 'Pin a city to target volunteers there'}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#1F7A4D" />
          </LinearGradient>
        </TouchableOpacity>

        <TouchableOpacity style={styles.createBtn} onPress={handleCreate} disabled={loading}>
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.createBtnText}>Send Emergency Alert</Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity style={styles.cancelBtn} onPress={onClose}>
          <Text style={styles.cancelBtnText}>Cancel</Text>
        </TouchableOpacity>

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Map picker modal */}
      <MapLocationPicker
        visible={mapVisible}
        onClose={() => setMapVisible(false)}
        onConfirm={(loc: PickedLocation) => {
          setLocation(loc);
          setMapVisible(false);
        }}
        initialRegion={location ? { latitude: location.latitude, longitude: location.longitude } : undefined}
      />
    </View>
  );
}

// ── Styles ──────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#062E1C' },
  stickyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: Platform.OS === 'ios' ? 58 : 48,
    paddingBottom: 16,
    paddingHorizontal: 20,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  closeBtn: { padding: 4 },
  headerTitle: { fontSize: 22, fontWeight: '800', color: '#D32F2F', textAlign: 'center' },
  scrollArea: { flex: 1 },
  scrollContent: { padding: 20, paddingTop: 8 },
  label: { fontSize: 15, fontWeight: '600', color: '#333', marginBottom: 8, marginTop: 16 },
  input: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 12,
    padding: 12,
    fontSize: 16,
    color: '#1a1a1a',
    marginBottom: 12,
  },
  mapPickerBtn: { borderRadius: 16, overflow: 'hidden', marginBottom: 16 },
  mapPickerGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#A5D6A7',
  },
  mapPickerIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(46,125,50,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  mapPickerText: { flex: 1 },
  mapPickerTitle: { fontSize: 15, fontWeight: '700', color: '#081411' },
  mapPickerSub: { fontSize: 12, color: '#558B2F', marginTop: 3 },
  createBtn: {
    backgroundColor: '#1F7A4D',
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 12,
  },
  createBtnText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  cancelBtn: {
    marginTop: 14,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#ddd',
    backgroundColor: '#f5f5f5',
  },
  cancelBtnText: { color: '#888', fontWeight: '600', fontSize: 16 },
});

// ── Map styles (same as used in other screens) ──────────────────────────────
const mapStyles = StyleSheet.create({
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