// screens/LeaderboardScreen.tsx
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  Image,
  Platform,
} from 'react-native';
import { collection, query, where, getDocs, orderBy, limit } from 'firebase/firestore';
import { db } from '../firebaseConfig';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';

interface LeaderboardScreenProps {
  onClose: () => void;
}

export default function LeaderboardScreen({ onClose }: LeaderboardScreenProps) {
  const [volunteers, setVolunteers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [sortBy, setSortBy] = useState<'hours' | 'points'>('hours');

  useEffect(() => {
    fetchLeaderboard();
  }, [sortBy]);

  const fetchLeaderboard = async () => {
    try {
      const q = query(
        collection(db, 'users'),
        where('role', '==', 'volunteer'),
        orderBy(sortBy === 'hours' ? 'stats.totalHours' : 'stats.totalPoints', 'desc'),
        limit(50)
      );
      const snapshot = await getDocs(q);
      const data: any[] = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setVolunteers(data);
    } catch (error) {
      console.error('Error fetching leaderboard:', error);
      // Fallback: client-side sorting if index missing
      const q = query(collection(db, 'users'), where('role', '==', 'volunteer'));
      const snapshot = await getDocs(q);
      const data: any[] = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      data.sort((a, b) => {
        const aVal = sortBy === 'hours' ? (a.stats?.totalHours || 0) : (a.stats?.totalPoints || 0);
        const bVal = sortBy === 'hours' ? (b.stats?.totalHours || 0) : (b.stats?.totalPoints || 0);
        return bVal - aVal;
      });
      setVolunteers(data);
    } finally {
      setLoading(false);
    }
  };

  const getMedalColor = (index: number) => {
    if (index === 0) return '#FFD700';
    if (index === 1) return '#C0C0C0';
    if (index === 2) return '#CD7F32';
    return '#1F7A4D';
  };

  const renderItem = ({ item, index }: { item: any; index: number }) => (
    <View style={styles.leaderboardItem}>
      <View style={[styles.rankBadge, { backgroundColor: getMedalColor(index) }]}>
        <Text style={styles.rankText}>{index + 1}</Text>
      </View>
      <View style={styles.avatarContainer}>
        {item.profileImage ? (
          <Image source={{ uri: item.profileImage }} style={styles.avatar} />
        ) : (
          <View style={styles.avatarPlaceholder}>
            <Text style={styles.avatarText}>{item.displayName?.charAt(0)?.toUpperCase() || 'V'}</Text>
          </View>
        )}
      </View>
      <View style={styles.userInfo}>
        <Text style={styles.userName}>{item.displayName || 'Volunteer'}</Text>
        <Text style={styles.userLocation}>{item.location?.city || 'Unknown'}</Text>
      </View>
      <View style={styles.statsContainer}>
        <Text style={styles.statValue}>
          {sortBy === 'hours' ? `${item.stats?.totalHours || 0}h` : `${item.stats?.totalPoints || 0} pts`}
        </Text>
        {index < 3 && <Text style={styles.medal}>{index === 0 ? '🥇' : index === 1 ? '🥈' : '🥉'}</Text>}
      </View>
    </View>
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
      {/* Modern Gradient Header */}
      <LinearGradient
        colors={['#081411', '#1F7A4D', '#D9A441']}
        style={styles.header}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
      >
        <TouchableOpacity onPress={onClose} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Leaderboard</Text>
        <View style={{ width: 24 }} />
      </LinearGradient>

      {/* Sort Toggle */}
      <View style={styles.sortContainer}>
        <TouchableOpacity
          style={[styles.sortButton, sortBy === 'hours' && styles.sortButtonActive]}
          onPress={() => setSortBy('hours')}
        >
          <Text style={[styles.sortButtonText, sortBy === 'hours' && styles.sortButtonTextActive]}>Hours</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.sortButton, sortBy === 'points' && styles.sortButtonActive]}
          onPress={() => setSortBy('points')}
        >
          <Text style={[styles.sortButtonText, sortBy === 'points' && styles.sortButtonTextActive]}>Points</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={volunteers}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={<Text style={styles.emptyText}>No volunteers yet.</Text>}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#062E1C' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  // Header (matches VolunteerFeed)
  header: {
    paddingTop: Platform.OS === 'ios' ? 58 : 48,
    paddingBottom: 22,
    paddingHorizontal: 22,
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
  backButton: { padding: 4 },
  headerTitle: { fontSize: 20, fontWeight: '800', color: '#fff', letterSpacing: 0.5 },
  sortContainer: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingTop: 20,
    paddingBottom: 12,
  },
  sortButton: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderRadius: 30,
    marginHorizontal: 6,
    backgroundColor: '#fff',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  sortButtonActive: { backgroundColor: '#1F7A4D' },
  sortButtonText: { fontSize: 15, color: '#666', fontWeight: '600' },
  sortButtonTextActive: { color: '#fff', fontWeight: '700' },
  listContent: { paddingHorizontal: 16, paddingBottom: 30, paddingTop: 8 },
  emptyText: { textAlign: 'center', color: '#888', marginTop: 40, fontSize: 16 },
  leaderboardItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 14,
    borderRadius: 20,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 3,
  },
  rankBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  rankText: { fontSize: 16, fontWeight: '800', color: '#fff' },
  avatarContainer: { marginRight: 14 },
  avatar: { width: 48, height: 48, borderRadius: 24, borderWidth: 2, borderColor: '#1F7A4D' },
  avatarPlaceholder: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#1F7A4D',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#1F7A4D',
  },
  avatarText: { fontSize: 20, fontWeight: 'bold', color: '#fff' },
  userInfo: { flex: 1 },
  userName: { fontSize: 16, fontWeight: '700', color: '#1a1a1a', marginBottom: 2 },
  userLocation: { fontSize: 13, color: '#666' },
  statsContainer: { alignItems: 'flex-end' },
  statValue: { fontSize: 18, fontWeight: '800', color: '#1F7A4D' },
  medal: { fontSize: 20, marginTop: 2 },
});