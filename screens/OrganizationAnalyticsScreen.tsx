// screens/OrganizationAnalyticsScreen.tsx
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  Platform,
} from 'react-native';
import {
  collection,
  query,
  where,
  getDocs,
  doc,
  getDoc,
} from 'firebase/firestore';
import { auth, db } from '../firebaseConfig';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';

interface VolunteerStat {
  volunteerId: string;
  volunteerName: string;
  totalHours: number;
  eventsCompleted: number;
}

export default function OrganizationAnalyticsScreen({ onClose }: { onClose: () => void }) {
  const [loading, setLoading] = useState(true);
  const [totalHours, setTotalHours] = useState(0);
  const [totalEvents, setTotalEvents] = useState(0);
  const [uniqueVolunteers, setUniqueVolunteers] = useState(0);
  const [topVolunteers, setTopVolunteers] = useState<VolunteerStat[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchAnalytics();
  }, []);

  const fetchVolunteerName = async (uid: string): Promise<string> => {
    try {
      const snap = await getDoc(doc(db, 'users', uid));
      if (snap.exists()) {
        return snap.data().displayName || 'Volunteer';
      }
    } catch {}
    return 'Volunteer';
  };

  const fetchAnalytics = async () => {
    if (!auth.currentUser) return;
    setLoading(true);
    setError(null);
    try {
      const orgId = auth.currentUser.uid;

      // 1. Fetch all completed applications for this organization
      const appsQuery = query(
        collection(db, 'applications'),
        where('organizationId', '==', orgId),
        where('status', '==', 'completed')
      );
      const appsSnap = await getDocs(appsQuery);
      const completedApps = appsSnap.docs.map(d => ({ id: d.id, ...d.data() }));

      // 2. Aggregate hours per volunteer, and fetch opportunity hours
      const volunteerMap: Record<string, { totalHours: number; eventsCompleted: number }> = {};
      const opportunityCache: Record<string, number> = {}; // opportunityId -> hours

      for (const app of completedApps) {
        const vid = (app as any).volunteerId;   // ✅ cast to avoid TS error
        if (!volunteerMap[vid]) {
          volunteerMap[vid] = { totalHours: 0, eventsCompleted: 0 };
        }
        volunteerMap[vid].eventsCompleted += 1;

        // Calculate hours from opportunity
        const oid = (app as any).opportunityId;   // ✅ cast to avoid TS error
        if (opportunityCache[oid] === undefined) {
          try {
            const oppSnap = await getDoc(doc(db, 'opportunities', oid));
            if (oppSnap.exists()) {
              const opp = oppSnap.data();
              let hours = 2; // default
              if (opp.startDateTime?.seconds && opp.endDateTime?.seconds) {
                hours = (opp.endDateTime.seconds - opp.startDateTime.seconds) / 3600;
              }
              opportunityCache[oid] = hours;
            } else {
              // maybe it's an emergency alert
              const alertSnap = await getDoc(doc(db, 'emergencyAlerts', oid));
              if (alertSnap.exists()) {
                // emergency alerts don't have fixed hours, use default 2
                opportunityCache[oid] = 2;
              } else {
                opportunityCache[oid] = 2;
              }
            }
          } catch {
            opportunityCache[oid] = 2;
          }
        }
        volunteerMap[vid].totalHours += opportunityCache[oid];
      }

      // 3. Build volunteer list with names
      const volunteerIds = Object.keys(volunteerMap);
      const namedVolunteers: VolunteerStat[] = [];
      for (const vid of volunteerIds) {
        const name = await fetchVolunteerName(vid);
        namedVolunteers.push({
          volunteerId: vid,
          volunteerName: name,
          totalHours: volunteerMap[vid].totalHours,
          eventsCompleted: volunteerMap[vid].eventsCompleted,
        });
      }
      namedVolunteers.sort((a, b) => b.totalHours - a.totalHours);

      setTotalHours(namedVolunteers.reduce((sum, v) => sum + v.totalHours, 0));
      setTotalEvents(completedApps.length);
      setUniqueVolunteers(volunteerIds.length);
      setTopVolunteers(namedVolunteers);
    } catch (err: any) {
      console.error('Analytics error:', err);
      setError(err.message || 'Failed to load analytics');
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

  if (error) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>{error}</Text>
        <TouchableOpacity style={styles.retryBtn} onPress={fetchAnalytics}>
          <Text style={styles.retryBtnText}>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <LinearGradient colors={['#081411', '#1F7A4D', '#D9A441']} style={styles.header}>
        <TouchableOpacity onPress={onClose} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Impact Analytics</Text>
        <View style={{ width: 24 }} />
      </LinearGradient>

      {/* Summary Cards */}
      <View style={styles.summaryRow}>
        <View style={[styles.summaryCard, { backgroundColor: '#EEF6EF' }]}>
          <Ionicons name="time-outline" size={24} color="#1F7A4D" />
          <Text style={styles.summaryValue}>{totalHours.toFixed(1)}</Text>
          <Text style={styles.summaryLabel}>Total Hours</Text>
        </View>
        <View style={[styles.summaryCard, { backgroundColor: '#E3F2FD' }]}>
          <Ionicons name="people-outline" size={24} color="#1565C0" />
          <Text style={styles.summaryValue}>{uniqueVolunteers}</Text>
          <Text style={styles.summaryLabel}>Volunteers</Text>
        </View>
        <View style={[styles.summaryCard, { backgroundColor: '#FFF3E0' }]}>
          <Ionicons name="checkmark-circle-outline" size={24} color="#E65100" />
          <Text style={styles.summaryValue}>{totalEvents}</Text>
          <Text style={styles.summaryLabel}>Events</Text>
        </View>
      </View>

      {/* Top Volunteers List */}
      <Text style={styles.sectionTitle}>🏆 Most Active Volunteers</Text>
      <FlatList
        data={topVolunteers}
        keyExtractor={item => item.volunteerId}
        contentContainerStyle={styles.list}
        renderItem={({ item, index }) => (
          <View style={styles.volunteerCard}>
            <View style={styles.rankBadge}>
              <Text style={styles.rankText}>{index + 1}</Text>
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={styles.volunteerName}>{item.volunteerName}</Text>
              <View style={styles.volunteerMeta}>
                <Text style={styles.metaText}>🕒 {item.totalHours.toFixed(1)} hrs</Text>
                <Text style={styles.metaText}>📋 {item.eventsCompleted} events</Text>
              </View>
            </View>
          </View>
        )}
        ListEmptyComponent={
          <Text style={styles.emptyText}>No completed events yet.</Text>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#062E1C' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
  errorText: { color: '#D32F2F', fontSize: 16, marginBottom: 12, textAlign: 'center' },
  retryBtn: { backgroundColor: '#1F7A4D', paddingHorizontal: 20, paddingVertical: 10, borderRadius: 20 },
  retryBtnText: { color: '#fff', fontWeight: '600' },
  header: {
    paddingTop: Platform.OS === 'ios' ? 58 : 48,
    paddingBottom: 20,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    shadowColor: '#081411',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 8,
  },
  backBtn: { padding: 4 },
  headerTitle: { fontSize: 22, fontWeight: '800', color: '#fff' },
  summaryRow: { flexDirection: 'row', paddingHorizontal: 16, marginTop: 20, gap: 10 },
  summaryCard: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 16,
    borderRadius: 18,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  summaryValue: { fontSize: 22, fontWeight: '800', color: '#1a1a1a', marginTop: 4 },
  summaryLabel: { fontSize: 12, color: '#555', marginTop: 4, fontWeight: '600' },
  sectionTitle: { fontSize: 18, fontWeight: '800', color: '#1a1a1a', paddingHorizontal: 20, marginTop: 24, marginBottom: 12 },
  list: { paddingHorizontal: 16, paddingBottom: 30 },
  volunteerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  rankBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#1F7A4D',
    justifyContent: 'center',
    alignItems: 'center',
  },
  rankText: { color: '#fff', fontWeight: '800', fontSize: 14 },
  volunteerName: { fontSize: 16, fontWeight: '700', color: '#1a1a1a' },
  volunteerMeta: { flexDirection: 'row', marginTop: 4, gap: 12 },
  metaText: { fontSize: 13, color: '#666' },
  emptyText: { textAlign: 'center', color: '#888', marginTop: 40, fontSize: 16 },
});