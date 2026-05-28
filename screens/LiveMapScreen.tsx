// screens/LiveMapScreen.tsx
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
import {
  collection,
  query,
  where,
  orderBy,
  limit,
  getDocs,
  onSnapshot,
  Timestamp,
} from 'firebase/firestore';
import { db } from '../firebaseConfig';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';

interface LiveMapScreenProps {
  onClose: () => void;
  onSelectOpportunity?: (opportunity: any) => void;
}

export default function LiveMapScreen({ onClose, onSelectOpportunity }: LiveMapScreenProps) {
  const [activeTab, setActiveTab] = useState<0 | 1>(0);
  const [pulseMarkers, setPulseMarkers] = useState<any[]>([]);
  const [opportunityMarkers, setOpportunityMarkers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [region, setRegion] = useState({
    latitude: -29.8587,
    longitude: 31.0218,
    latitudeDelta: 0.1,
    longitudeDelta: 0.1,
  });

  // ---- Pulse markers (unchanged) ----
  useEffect(() => {
    const sixHoursAgo = new Date();
    sixHoursAgo.setHours(sixHoursAgo.getHours() - 6);
    const q = query(
      collection(db, 'activityLogs'),
      where('timestamp', '>=', Timestamp.fromDate(sixHoursAgo)),
      orderBy('timestamp', 'desc'),
      limit(100)
    );
    const unsub = onSnapshot(q, snapshot => {
      const points = snapshot.docs.map(doc => {
        const data = doc.data();
        return {
          id: doc.id,
          latitude: data.coordinates.latitude,
          longitude: data.coordinates.longitude,
          title: data.opportunityTitle || 'Volunteer Activity',
          organization: data.organizationName || '',
        };
      });
      setPulseMarkers(points);
      if (points.length > 0) {
        setRegion(prev => ({
          ...prev,
          latitude: points[0].latitude,
          longitude: points[0].longitude,
        }));
      }
    });
    return () => unsub();
  }, []);

  // ---- Opportunity markers (with safe filter) ----
  useEffect(() => {
    fetchOpportunities();
  }, []);

  const fetchOpportunities = async () => {
    try {
      const now = new Date();
      const oppsSnap = await getDocs(
        query(collection(db, 'opportunities'), where('status', '==', 'active'))
      );

      const allOpps = oppsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as any));
      console.log('📦 Total active opportunities:', allOpps.length);

      const opps = allOpps.filter(opp => {
        const loc = opp.location;
        if (!loc || typeof loc !== 'object') return false;
        if (typeof loc.latitude !== 'number' || typeof loc.longitude !== 'number') return false;
        if (opp.endDateTime && opp.endDateTime.toDate() <= now) return false;
        return true;
      });

      console.log('✅ Opportunities with valid coords:', opps.length);
      setOpportunityMarkers(opps);

      if (opps.length > 0) {
        setRegion(prev => ({
          ...prev,
          latitude: opps[0].location.latitude,
          longitude: opps[0].location.longitude,
        }));
      }
    } catch (err) {
      console.warn('Error fetching opportunities:', err);
    } finally {
      setLoading(false);
    }
  };

  // ---- PulseMarker (unchanged) ----
  const PulseMarker = ({ coordinate, title, organization }: any) => {
    const pulseAnim = useRef(new Animated.Value(0)).current;
    useEffect(() => {
      const animation = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, { toValue: 1, duration: 800, easing: Easing.out(Easing.ease), useNativeDriver: true }),
          Animated.timing(pulseAnim, { toValue: 0, duration: 800, easing: Easing.in(Easing.ease), useNativeDriver: true }),
        ])
      );
      animation.start();
      return () => animation.stop();
    }, []);

    const scale = pulseAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 1.8] });
    const opacity = pulseAnim.interpolate({ inputRange: [0, 1], outputRange: [0.6, 0] });

    return (
      <Marker coordinate={coordinate} anchor={{ x: 0.5, y: 0.5 }}>
        <View style={styles.markerContainer}>
          <Animated.View style={[styles.pulseRing, { transform: [{ scale }], opacity }]} />
          <View style={styles.markerDot}>
            <Ionicons name="pulse" size={16} color="#fff" />
          </View>
        </View>
        <Callout>
          <View style={styles.callout}>
            <Text style={styles.calloutTitle}>{title}</Text>
            {organization ? <Text style={styles.calloutOrg}>{organization}</Text> : null}
          </View>
        </Callout>
      </Marker>
    );
  };

  // ---- Opportunity marker ----
  const OppMarker = ({ opportunity }: any) => (
    <Marker
      coordinate={{
        latitude: opportunity.location.latitude,
        longitude: opportunity.location.longitude,
      }}
      pinColor="#1F7A4D"
      onCalloutPress={() => onSelectOpportunity?.(opportunity)}
    >
      <Callout>
        <View style={styles.callout}>
          <Text style={styles.calloutTitle}>{opportunity.title}</Text>
          <Text style={styles.calloutOrg}>{opportunity.organizationName}</Text>
          <Text style={styles.calloutDate}>
            {opportunity.startDateTime?.toDate().toLocaleDateString()}
          </Text>
          <Text style={styles.calloutTapHint}>Tap to view details</Text>
        </View>
      </Callout>
    </Marker>
  );

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#1F7A4D" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Header */}
      <LinearGradient colors={['#1F7A4D', '#081411']} style={styles.header}>
        <TouchableOpacity onPress={onClose} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Live Map</Text>
        <View style={{ width: 24 }} />
      </LinearGradient>

      {/* Tab switcher */}
      <View style={styles.tabsRow}>
        <TouchableOpacity
          style={[styles.tab, activeTab === 0 && styles.tabActive]}
          onPress={() => setActiveTab(0)}
        >
          <Ionicons name="pulse" size={16} color={activeTab === 0 ? '#fff' : '#666'} />
          <Text style={[styles.tabText, activeTab === 0 && styles.tabTextActive]}>Activity</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeTab === 1 && styles.tabActive]}
          onPress={() => setActiveTab(1)}
        >
          <Ionicons name="briefcase-outline" size={16} color={activeTab === 1 ? '#fff' : '#666'} />
          <Text style={[styles.tabText, activeTab === 1 && styles.tabTextActive]}>Opportunities</Text>
        </TouchableOpacity>
      </View>

      {/* Debug badge */}
      <View style={styles.debugBadge}>
        <Text style={styles.debugBadgeText}>
          Opps: {opportunityMarkers.length}
        </Text>
      </View>

      {/* Map area – now wrapped in a flex:1 container to fill remaining space */}
      <View style={{ flex: 1 }}>
        {activeTab === 0 ? (
          pulseMarkers.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Ionicons name="map-outline" size={64} color="#ccc" />
              <Text style={styles.emptyText}>No recent activity nearby</Text>
              <Text style={styles.emptySubtext}>Activity appears when volunteers check in to events.</Text>
            </View>
          ) : (
            <MapView style={styles.map} provider={PROVIDER_GOOGLE} region={region} showsUserLocation showsMyLocationButton>
              {pulseMarkers.map(m => (
                <PulseMarker key={m.id} coordinate={{ latitude: m.latitude, longitude: m.longitude }} title={m.title} organization={m.organization} />
              ))}
            </MapView>
          )
        ) : opportunityMarkers.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Ionicons name="briefcase-outline" size={64} color="#ccc" />
            <Text style={styles.emptyText}>No opportunities with locations</Text>
            <Text style={styles.emptySubtext}>Opportunities appear here when they have a map pin set.</Text>
          </View>
        ) : (
          <MapView style={styles.map} provider={PROVIDER_GOOGLE} region={region} showsUserLocation showsMyLocationButton>
            {opportunityMarkers.map(opp => (
              <OppMarker key={opp.id} opportunity={opp} />
            ))}
          </MapView>
        )}
      </View>
    </View>
  );
}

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
  tabsRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: '#f8f9fa',
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
    marginRight: 12,
    backgroundColor: '#fff',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 2,
  },
  tabActive: { backgroundColor: '#1F7A4D' },
  tabText: { fontSize: 14, color: '#666', marginLeft: 6, fontWeight: '600' },
  tabTextActive: { color: '#fff' },
  map: { flex: 1 },
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 40 },
  emptyText: { fontSize: 20, fontWeight: '600', color: '#666', marginTop: 16 },
  emptySubtext: { fontSize: 14, color: '#888', textAlign: 'center', marginTop: 8 },
  markerContainer: { alignItems: 'center', justifyContent: 'center', width: 30, height: 30 },
  pulseRing: { position: 'absolute', width: 30, height: 30, borderRadius: 15, backgroundColor: 'rgba(46, 125, 50, 0.3)' },
  markerDot: { width: 14, height: 14, borderRadius: 7, backgroundColor: '#1F7A4D', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#fff' },
  callout: { width: 160, padding: 6 },
  calloutTitle: { fontSize: 13, fontWeight: '600', marginBottom: 4 },
  calloutOrg: { fontSize: 12, color: '#666' },
  calloutDate: { fontSize: 12, color: '#1F7A4D', marginTop: 4 },
  calloutTapHint: { fontSize: 11, color: '#aaa', marginTop: 4 },
  debugBadge: {
    backgroundColor: 'rgba(255,193,7,0.9)',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 6,
    alignSelf: 'center',
    marginBottom: 4,
  },
  debugBadgeText: {
    color: '#000',
    fontWeight: '700',
    fontSize: 14,
  },
});