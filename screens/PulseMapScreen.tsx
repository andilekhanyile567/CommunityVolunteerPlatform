// screens/PulseMapScreen.tsx
import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Animated,
  Easing,
  Platform,
} from 'react-native';
import MapView, { Marker, Callout, PROVIDER_GOOGLE } from 'react-native-maps';
import { collection, query, where, orderBy, limit, getDocs, onSnapshot, Timestamp } from 'firebase/firestore';
import { db } from '../firebaseConfig';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';

interface PulseMapScreenProps {
  onClose: () => void;
}

export default function PulseMapScreen({ onClose }: PulseMapScreenProps) {
  const [markers, setMarkers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [region, setRegion] = useState({
    latitude: -29.8587,
    longitude: 31.0218,
    latitudeDelta: 0.1,
    longitudeDelta: 0.1,
  });

  useEffect(() => {
    // Fetch recent activity (last 6 hours)
    const sixHoursAgo = new Date();
    sixHoursAgo.setHours(sixHoursAgo.getHours() - 6);

    const q = query(
      collection(db, 'activityLogs'),
      where('timestamp', '>=', Timestamp.fromDate(sixHoursAgo)),
      orderBy('timestamp', 'desc'),
      limit(100)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const points = snapshot.docs.map(doc => {
        const data = doc.data();
        return {
          id: doc.id,
          latitude: data.coordinates.latitude,
          longitude: data.coordinates.longitude,
          title: data.opportunityTitle || 'Volunteer Activity',
          organization: data.organizationName || '',
          timestamp: data.timestamp?.toDate(),
        };
      });
      setMarkers(points);
      if (points.length > 0) {
        setRegion(prev => ({
          ...prev,
          latitude: points[0].latitude,
          longitude: points[0].longitude,
        }));
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  // Pulsing animation for a single marker
  const PulseMarker = ({ coordinate, title, organization }: any) => {
    const pulseAnim = useRef(new Animated.Value(0)).current;

    useEffect(() => {
      const animation = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 800,
            easing: Easing.out(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 0,
            duration: 800,
            easing: Easing.in(Easing.ease),
            useNativeDriver: true,
          }),
        ])
      );
      animation.start();
      return () => animation.stop();
    }, []);

    const scale = pulseAnim.interpolate({
      inputRange: [0, 1],
      outputRange: [1, 1.8],
    });
    const opacity = pulseAnim.interpolate({
      inputRange: [0, 1],
      outputRange: [0.6, 0],
    });

    return (
      <Marker coordinate={coordinate} anchor={{ x: 0.5, y: 0.5 }}>
        <View style={pulseStyles.markerContainer}>
          <Animated.View
            style={[
              pulseStyles.pulseRing,
              { transform: [{ scale }], opacity },
            ]}
          />
          <View style={pulseStyles.markerDot}>
            <Ionicons name="pulse" size={16} color="#fff" />
          </View>
        </View>
        <Callout>
          <View style={pulseStyles.callout}>
            <Text style={pulseStyles.calloutTitle}>{title}</Text>
            {organization ? (
              <Text style={pulseStyles.calloutOrg}>{organization}</Text>
            ) : null}
          </View>
        </Callout>
      </Marker>
    );
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#1F7A4D" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <LinearGradient colors={['#1F7A4D', '#081411']} style={styles.header}>
        <TouchableOpacity onPress={onClose} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Volunteer Near Me</Text>
        <View style={{ width: 24 }} />
      </LinearGradient>

      {markers.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Ionicons name="map-outline" size={64} color="#ccc" />
          <Text style={styles.emptyText}>No recent activity nearby</Text>
          <Text style={styles.emptySubtext}>
            When volunteers check in to events, their activity will appear here as a live pulse.
          </Text>
        </View>
      ) : (
        <>
          <MapView style={styles.map} region={region} showsUserLocation showsMyLocationButton>
            {markers.map(marker => (
              <PulseMarker
                key={marker.id}
                coordinate={{ latitude: marker.latitude, longitude: marker.longitude }}
                title={marker.title}
                organization={marker.organization}
              />
            ))}
          </MapView>
          <View style={styles.pulseCount}>
            <Ionicons name="pulse" size={16} color="#fff" />
            <Text style={styles.pulseCountText}>
              {markers.length} recent check‑in{markers.length !== 1 ? 's' : ''}
            </Text>
          </View>
        </>
      )}
    </View>
  );
}

const pulseStyles = StyleSheet.create({
  markerContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 30,
    height: 30,
  },
  pulseRing: {
    position: 'absolute',
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(46, 125, 50, 0.3)',
  },
  markerDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#1F7A4D',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#fff',
  },
  callout: {
    width: 160,
    padding: 6,
  },
  calloutTitle: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 4,
  },
  calloutOrg: {
    fontSize: 12,
    color: '#666',
  },
});

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#062E1C' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: {
    paddingTop: Platform.OS === 'ios' ? 58 : 48,
    paddingBottom: 20,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backButton: { padding: 4 },
  headerTitle: { fontSize: 20, fontWeight: 'bold', color: '#fff' },
  map: { flex: 1 },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 40,
  },
  emptyText: { fontSize: 20, fontWeight: '600', color: '#666', marginTop: 16 },
  emptySubtext: { fontSize: 14, color: '#888', textAlign: 'center', marginTop: 8 },
  pulseCount: {
    position: 'absolute',
    bottom: 20,
    left: 20,
    right: 20,
    backgroundColor: 'rgba(46,125,50,0.9)',
    padding: 12,
    borderRadius: 30,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
  },
  pulseCountText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 16,
    marginLeft: 6,
  },
});