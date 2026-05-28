// screens/VolunteerPublicProfileView.tsx
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Image,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../firebaseConfig';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';

interface VolunteerPublicProfileViewProps {
  volunteerId: string;
  onClose: () => void;
}

export default function VolunteerPublicProfileView({ volunteerId, onClose }: VolunteerPublicProfileViewProps) {
  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchProfile();
  }, []);

  const fetchProfile = async () => {
    try {
      const docSnap = await getDoc(doc(db, 'users', volunteerId));
      if (docSnap.exists()) {
        setProfile(docSnap.data());
      }
    } catch (error) {
      console.error('Error fetching volunteer profile:', error);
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

  if (!profile) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>Profile not found</Text>
        <TouchableOpacity onPress={onClose} style={styles.closeButton}>
          <Text style={styles.closeButtonText}>Close</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const stats = profile.stats || {};
  const location = profile.location || {};
  const skills = profile.skills || [];
  const interests = profile.interests || [];

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer}>
      <View style={styles.header}>
        <TouchableOpacity onPress={onClose}>
          <Ionicons name="arrow-back" size={24} color="#1F7A4D" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Volunteer Profile</Text>
        <View style={{ width: 24 }} />
      </View>

      <View style={styles.profileSection}>
        {profile.profileImage ? (
          <Image source={{ uri: profile.profileImage }} style={styles.profileImage} />
        ) : (
          <View style={styles.profileImagePlaceholder}>
            <Text style={styles.profileImageText}>
              {profile.displayName?.charAt(0)?.toUpperCase() || 'V'}
            </Text>
          </View>
        )}
        <Text style={styles.displayName}>{profile.displayName || 'Volunteer'}</Text>
        {location.city ? (
          <View style={styles.locationRow}>
            <Ionicons name="location-outline" size={14} color="#666" />
            <Text style={styles.locationText}>{location.city}, {location.province}</Text>
          </View>
        ) : null}
        {profile.bio ? (
          <Text style={styles.bio}>{profile.bio}</Text>
        ) : null}
      </View>

      <View style={styles.statsGrid}>
        <View style={styles.statCard}>
          <Ionicons name="time-outline" size={24} color="#1F7A4D" />
          <Text style={styles.statValue}>{stats.totalHours || 0}</Text>
          <Text style={styles.statLabel}>Hours</Text>
        </View>
        <View style={styles.statCard}>
          <Ionicons name="calendar-outline" size={24} color="#1F7A4D" />
          <Text style={styles.statValue}>{stats.completedOpportunities || 0}</Text>
          <Text style={styles.statLabel}>Events</Text>
        </View>
        <View style={styles.statCard}>
          <MaterialIcons name="volunteer-activism" size={24} color="#1F7A4D" />
          <Text style={styles.statValue}>{interests.length}</Text>
          <Text style={styles.statLabel}>Causes</Text>
        </View>
      </View>

      {skills.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Skills</Text>
          <View style={styles.chipContainer}>
            {skills.map((skill: string) => (
              <View key={skill} style={styles.skillChip}>
                <Text style={styles.chipText}>{skill}</Text>
              </View>
            ))}
          </View>
        </View>
      )}

      {interests.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Causes</Text>
          <View style={styles.chipContainer}>
            {interests.map((interest: string) => (
              <View key={interest} style={styles.interestChip}>
                <Text style={styles.chipText}>{interest}</Text>
              </View>
            ))}
          </View>
        </View>
      )}

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Achievements</Text>
        <View style={styles.achievementsRow}>
          <AchievementBadge label="Streak" value={stats.currentStreak || 0} icon="flame" />
          <AchievementBadge label="Level" value={Math.floor((stats.totalPoints || 0) / 1000) + 1} icon="ribbon" />
          <AchievementBadge label="Points" value={stats.totalPoints || 0} icon="star" />
        </View>
      </View>
    </ScrollView>
  );
}

const AchievementBadge = ({ label, value, icon }: any) => (
  <View style={styles.achievementBadge}>
    <Ionicons name={icon} size={22} color="#FFD700" />
    <Text style={styles.achievementValue}>{value}</Text>
    <Text style={styles.achievementLabel}>{label}</Text>
  </View>
);

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#062E1C' },
  contentContainer: { paddingBottom: 30 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
  errorText: { fontSize: 16, color: '#d32f2f', marginBottom: 20 },
  closeButton: { backgroundColor: '#1F7A4D', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 8 },
  closeButtonText: { color: '#fff', fontWeight: '600' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 50,
    paddingBottom: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  headerTitle: { fontSize: 20, fontWeight: '700', color: '#1a1a1a' },
  profileSection: { alignItems: 'center', paddingVertical: 20, paddingHorizontal: 20 },
  profileImage: { width: 100, height: 100, borderRadius: 50, borderWidth: 3, borderColor: '#1F7A4D' },
  profileImagePlaceholder: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: '#1F7A4D',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: '#1F7A4D',
  },
  profileImageText: { fontSize: 40, color: '#fff', fontWeight: 'bold' },
  displayName: { fontSize: 24, fontWeight: 'bold', marginTop: 12 },
  locationRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  locationText: { fontSize: 14, color: '#666', marginLeft: 4 },
  bio: { fontSize: 14, color: '#444', textAlign: 'center', marginTop: 12, paddingHorizontal: 20 },
  statsGrid: { flexDirection: 'row', justifyContent: 'space-around', paddingHorizontal: 16, marginTop: 16 },
  statCard: { alignItems: 'center', backgroundColor: '#f8f9fa', paddingVertical: 14, paddingHorizontal: 12, borderRadius: 16, width: '30%' },
  statValue: { fontSize: 18, fontWeight: '700', marginTop: 4 },
  statLabel: { fontSize: 12, color: '#888', marginTop: 2 },
  section: { paddingHorizontal: 20, marginTop: 24 },
  sectionTitle: { fontSize: 18, fontWeight: '700', marginBottom: 12, color: '#1a1a1a' },
  chipContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  skillChip: { backgroundColor: '#EEF6EF', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20 },
  interestChip: { backgroundColor: '#FFF3E0', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20 },
  chipText: { fontSize: 14, color: '#333' },
  achievementsRow: { flexDirection: 'row', justifyContent: 'space-around' },
  achievementBadge: { alignItems: 'center', backgroundColor: '#f8f9fa', padding: 14, borderRadius: 20, minWidth: 90 },
  achievementValue: { fontSize: 18, fontWeight: '800', color: '#1F7A4D', marginTop: 4 },
  achievementLabel: { fontSize: 12, color: '#666', marginTop: 2 },
});