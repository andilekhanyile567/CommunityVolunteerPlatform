// screens/ImpactMapScreen.tsx
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Modal,
} from 'react-native';
import MapView, { Marker, Callout } from 'react-native-maps';
import { collection, query, where, getDocs, doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../firebaseConfig';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';

interface ImpactMapScreenProps {
  onClose: () => void;
}

export default function ImpactMapScreen({ onClose }: ImpactMapScreenProps) {
  const [loading, setLoading] = useState(true);
  const [markers, setMarkers] = useState<any[]>([]);
  const [selectedMarker, setSelectedMarker] = useState<any>(null);
  const [initialRegion, setInitialRegion] = useState({
    latitude: -26.195246,
    longitude: 28.034088,
    latitudeDelta: 10,
    longitudeDelta: 10,
  });

  useEffect(() => {
    fetchCompletedEvents();
  }, []);

  const fetchCompletedEvents = async () => {
    if (!auth.currentUser) return;
    try {
      const appsQuery = query(
        collection(db, 'applications'),
        where('volunteerId', '==', auth.currentUser.uid),
        where('status', 'in', ['attended', 'completed'])
      );
      const appsSnapshot = await getDocs(appsQuery);
      
      const markerData: any[] = [];
      for (const appDoc of appsSnapshot.docs) {
        const app = appDoc.data();
        if (app.opportunityId) {
          const oppSnap = await getDoc(doc(db, 'opportunities', app.opportunityId));
          if (oppSnap.exists()) {
            const opp = oppSnap.data();
            // Use stored coordinates if available
            if (opp.location?.latitude && opp.location?.longitude) {
              markerData.push({
                id: appDoc.id,
                title: opp.title,
                organization: opp.organizationName,
                latitude: opp.location.latitude,
                longitude: opp.location.longitude,
                date: opp.startDateTime?.toDate(),
                city: opp.location.city,
              });
            }
          }
        }
      }

      setMarkers(markerData);
      if (markerData.length > 0) {
        setInitialRegion({
          latitude: markerData[0].latitude,
          longitude: markerData[0].longitude,
          latitudeDelta: 5,
          longitudeDelta: 5,
        });
      }
    } catch (error) {
      console.error('Error fetching map data:', error);
    } finally {
      setLoading(false);
    }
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
        <Text style={styles.headerTitle}>Your Impact Map</Text>
        <View style={{ width: 24 }} />
      </LinearGradient>

      {markers.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Ionicons name="map-outline" size={64} color="#ccc" />
          <Text style={styles.emptyText}>No completed events yet</Text>
          <Text style={styles.emptySubtext}>Your impact map will show all the places you've volunteered!</Text>
        </View>
      ) : (
        <>
          <MapView style={styles.map} initialRegion={initialRegion}>
            {markers.map(marker => (
              <Marker
                key={marker.id}
                coordinate={{ latitude: marker.latitude, longitude: marker.longitude }}
                pinColor="#1F7A4D"
                onPress={() => setSelectedMarker(marker)}
              >
                <Callout>
                  <View style={styles.callout}>
                    <Text style={styles.calloutTitle}>{marker.title}</Text>
                    <Text style={styles.calloutOrg}>{marker.organization}</Text>
                    <Text style={styles.calloutDate}>
                      {marker.date?.toLocaleDateString()}
                    </Text>
                  </View>
                </Callout>
              </Marker>
            ))}
          </MapView>
          <View style={styles.markerCount}>
            <Text style={styles.markerCountText}>{markers.length} location{markers.length !== 1 ? 's' : ''} impacted</Text>
          </View>
        </>
      )}

      <Modal visible={selectedMarker !== null} transparent animationType="fade" onRequestClose={() => setSelectedMarker(null)}>
        <TouchableOpacity style={styles.modalOverlay} onPress={() => setSelectedMarker(null)}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>{selectedMarker?.title}</Text>
            <Text style={styles.modalOrg}>{selectedMarker?.organization}</Text>
            <Text style={styles.modalDate}>{selectedMarker?.date?.toLocaleDateString()}</Text>
            <TouchableOpacity style={styles.closeModalButton} onPress={() => setSelectedMarker(null)}>
              <Text style={styles.closeModalText}>Close</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#062E1C' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: { paddingTop: 50, paddingBottom: 20, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  backButton: { padding: 4 },
  headerTitle: { fontSize: 20, fontWeight: 'bold', color: '#fff' },
  map: { flex: 1 },
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 40 },
  emptyText: { fontSize: 20, fontWeight: '700', color: '#fff', marginTop: 16 },
  emptySubtext: { fontSize: 14, color: 'rgba(255,255,255,0.78)', textAlign: 'center', marginTop: 8 },
  markerCount: { position: 'absolute', bottom: 20, left: 20, right: 20, backgroundColor: 'rgba(46,125,50,0.9)', padding: 12, borderRadius: 30, alignItems: 'center' },
  markerCountText: { color: '#fff', fontWeight: '600', fontSize: 16 },
  callout: { width: 180, padding: 8 },
  calloutTitle: { fontSize: 14, fontWeight: '600', marginBottom: 4 },
  calloutOrg: { fontSize: 12, color: '#666', marginBottom: 4 },
  calloutDate: { fontSize: 11, color: '#1F7A4D' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  modalContent: { backgroundColor: '#fff', borderRadius: 16, padding: 24, width: '80%', alignItems: 'center' },
  modalTitle: { fontSize: 20, fontWeight: 'bold', marginBottom: 8, textAlign: 'center' },
  modalOrg: { fontSize: 16, color: '#666', marginBottom: 8 },
  modalDate: { fontSize: 14, color: '#1F7A4D', marginBottom: 20 },
  closeModalButton: { backgroundColor: '#1F7A4D', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 8 },
  closeModalText: { color: '#fff', fontWeight: '600' },
});
