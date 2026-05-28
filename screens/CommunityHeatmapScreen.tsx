// screens/CommunityHeatmapScreen.tsx
import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Platform,
} from 'react-native';
import MapView, { PROVIDER_GOOGLE, Circle, Marker } from 'react-native-maps';
import { collection, query, where, getDocs, Timestamp } from 'firebase/firestore';
import { db } from '../firebaseConfig';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';

interface HeatmapPoint {
  latitude: number;
  longitude: number;
  intensity: number;
  title?: string;
  id?: string;
  openSpots?: number;
}

export default function CommunityHeatmapScreen({ onClose }: { onClose: () => void }) {
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<'needs' | 'activity'>('needs');
  const [points, setPoints] = useState<HeatmapPoint[]>([]);
  const mapRef = useRef<MapView>(null);

  useEffect(() => {
    fetchData();
  }, [mode]);

  const fetchData = async () => {
    setLoading(true);
    try {
      if (mode === 'needs') {
        await fetchNeeds();
      } else {
        await fetchActivity();
      }
    } catch (error) {
      console.error('Error fetching heatmap data:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchNeeds = async () => {
    const q = query(collection(db, 'opportunities'), where('status', '==', 'active'));
    const snap = await getDocs(q);
    const pts: HeatmapPoint[] = [];

    snap.forEach(doc => {
      const data = doc.data();
      const coords = data.location;
      if (coords?.latitude && coords?.longitude) {
        const capacity = data.capacity || 0;
        const spotsFilled = data.spotsFilled || 0;
        const openSpots = capacity - spotsFilled;
        let intensity = 0.3;
        if (capacity > 0) {
          intensity = Math.min(0.3 + (openSpots / capacity) * 0.5, 0.8);
        } else {
          intensity = 0.5;
        }
        pts.push({
          latitude: coords.latitude,
          longitude: coords.longitude,
          intensity,
          title: data.title || 'Opportunity',   // ✅ always a string
          id: doc.id,
          openSpots: capacity === 0 ? Infinity : openSpots,
        });
      }
    });
    setPoints(pts);
  };

  const fetchActivity = async () => {
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    const sevenDaysAgoTimestamp = Timestamp.fromDate(sevenDaysAgo);

    const q = query(
      collection(db, 'activityLogs'),
      where('timestamp', '>=', sevenDaysAgoTimestamp),
      where('type', 'in', ['checkin', 'attended'])
    );
    const snap = await getDocs(q);
    const pts: HeatmapPoint[] = [];

    snap.forEach(doc => {
      const data = doc.data();
      const coords = data.coordinates;
      if (coords?.latitude && coords?.longitude) {
        pts.push({
          latitude: coords.latitude,
          longitude: coords.longitude,
          intensity: 0.4,
          title: data.opportunityTitle || 'Check-in',   // ✅ always a string
        });
      }
    });
    setPoints(pts);
  };

  const getCircleColor = () => {
    return mode === 'needs' ? 'rgba(255, 0, 0, 0.5)' : 'rgba(0, 255, 0, 0.5)';
  };

  const getCircleStrokeColor = () => {
    return mode === 'needs' ? '#d32f2f' : '#1F7A4D';
  };

  const getRadius = (intensity: number) => {
    return 500 + intensity * 2500;
  };

  return (
    <View style={styles.container}>
      <LinearGradient colors={['#081411', '#1F7A4D', '#D9A441']} style={styles.header}>
        <TouchableOpacity onPress={onClose} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>
          {mode === 'needs' ? '🔥 Help Needed' : '💚 Volunteer Activity'}
        </Text>
        <View style={{ width: 40 }} />
      </LinearGradient>

      <View style={styles.toggleContainer}>
        <TouchableOpacity
          style={[styles.toggleButton, mode === 'needs' && styles.toggleActive]}
          onPress={() => setMode('needs')}
        >
          <Ionicons name="flame" size={18} color={mode === 'needs' ? '#fff' : '#d32f2f'} />
          <Text style={[styles.toggleText, mode === 'needs' && styles.toggleTextActive]}>Needs</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.toggleButton, mode === 'activity' && styles.toggleActiveGreen]}
          onPress={() => setMode('activity')}
        >
          <Ionicons name="leaf" size={18} color={mode === 'activity' ? '#fff' : '#1F7A4D'} />
          <Text style={[styles.toggleText, mode === 'activity' && styles.toggleTextActive]}>Activity</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#1F7A4D" />
        </View>
      ) : (
        <MapView
          ref={mapRef}
          provider={PROVIDER_GOOGLE}
          style={styles.map}
          initialRegion={{
            latitude: -29.8587,
            longitude: 31.0218,
            latitudeDelta: 5,
            longitudeDelta: 5,
          }}
          showsUserLocation
          showsMyLocationButton
        >
          {points.map((point, index) => (
            <Circle
              key={`circle-${index}`}
              center={{ latitude: point.latitude, longitude: point.longitude }}
              radius={getRadius(point.intensity)}
              fillColor={getCircleColor()}
              strokeColor={getCircleStrokeColor()}
              strokeWidth={1}
              zIndex={10}
            />
          ))}
          {points.map((point, index) => (
            <Marker
              key={`marker-${index}`}
              coordinate={{ latitude: point.latitude, longitude: point.longitude }}
              title={point.title || (mode === 'needs' ? 'Help needed' : 'Activity')}  // ✅ always a string
              pinColor={mode === 'needs' ? 'red' : 'green'}
            />
          ))}
        </MapView>
      )}

      <View style={styles.legend}>
        <View style={styles.legendRow}>
          <View style={[styles.legendColor, { backgroundColor: 'rgba(255,0,0,0.5)', borderColor: '#d32f2f' }]} />
          <Text style={styles.legendText}>Needs (larger circle = more open spots)</Text>
        </View>
        <View style={styles.legendRow}>
          <View style={[styles.legendColor, { backgroundColor: 'rgba(0,255,0,0.5)', borderColor: '#1F7A4D' }]} />
          <Text style={styles.legendText}>Activity (each check‑in)</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#062E1C' },
  header: {
    paddingTop: Platform.OS === 'ios' ? 58 : 48,
    paddingBottom: 20,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  backButton: { padding: 4 },
  headerTitle: { fontSize: 18, fontWeight: '800', color: '#fff', textAlign: 'center' },
  toggleContainer: { flexDirection: 'row', justifyContent: 'center', marginVertical: 12, gap: 16 },
  toggleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderRadius: 30,
    backgroundColor: '#f0f0f0',
    gap: 8,
  },
  toggleActive: { backgroundColor: '#d32f2f' },
  toggleActiveGreen: { backgroundColor: '#1F7A4D' },
  toggleText: { fontSize: 14, fontWeight: '600', color: '#666' },
  toggleTextActive: { color: '#fff' },
  map: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  legend: {
    position: 'absolute',
    bottom: 20,
    left: 20,
    backgroundColor: 'rgba(255,255,255,0.9)',
    borderRadius: 12,
    padding: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  legendRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  legendColor: { width: 20, height: 20, borderRadius: 10, borderWidth: 1, marginRight: 8 },
  legendText: { fontSize: 12, color: '#333' },
});