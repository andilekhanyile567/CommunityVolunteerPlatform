// screens/OrganizationProfileView.tsx
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Image,
  TouchableOpacity,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { doc, getDoc, collection, query, where, getDocs } from 'firebase/firestore';
import { db } from '../firebaseConfig';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { premiumTheme as PT } from '../utils/theme';

// ── Colour palette ───────────────────────────────────────────────────────────
const C = {
  primary:    PT.ink,
  mid:        PT.forest,
  light:      PT.emerald,
  accent:     PT.gold,
  blue:       PT.sapphire,
  blueSoft:   PT.sapphireSoft,
  orange:     '#B98222',
  orangeSoft: PT.goldSoft,
  white:      PT.white,
  bg:         PT.canvas,
  card:       PT.surface,
  text:       PT.text,
  sub:        PT.sub,
  muted:      PT.muted,
};

interface OrganizationProfileViewProps {
  organizationId: string;
  onClose: () => void;
  onStartChat?: (organizationId: string, organizationName: string) => void;
}

export default function OrganizationProfileView({ organizationId, onClose, onStartChat }: OrganizationProfileViewProps) {
  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [avgRating, setAvgRating] = useState(0);
  const [totalRatings, setTotalRatings] = useState(0);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const docSnap = await getDoc(doc(db, 'users', organizationId));
      if (docSnap.exists()) {
        setProfile(docSnap.data());
      }
      // Fetch ratings for star display only
      const ratingsQuery = query(collection(db, 'ratings'), where('organizationId', '==', organizationId));
      const ratingsSnap = await getDocs(ratingsQuery);
      const ratings = ratingsSnap.docs.map(doc => doc.data().rating);
      if (ratings.length > 0) {
        const sum = ratings.reduce((a, b) => a + b, 0);
        setAvgRating(sum / ratings.length);
        setTotalRatings(ratings.length);
      }
    } catch (error) {
      console.error('Error fetching profile:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <View style={s.loadingContainer}>
        <ActivityIndicator size="large" color={C.mid} />
        <Text style={s.loadingText}>Loading profile…</Text>
      </View>
    );
  }

  if (!profile) {
    return (
      <View style={s.loadingContainer}>
        <Text style={s.errorText}>Organization not found</Text>
        <TouchableOpacity onPress={onClose} style={s.closeBtn}>
          <Text style={s.closeBtnText}>Close</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const address = profile.location || {};
  const focusAreas = profile.focusAreas || [];

  return (
    <View style={s.root}>
      <ScrollView style={s.scroll} contentContainerStyle={s.scrollContent} showsVerticalScrollIndicator={false}>
        {/* ── Hero Header ── */}
        <LinearGradient
          colors={[C.primary, C.mid, C.light]}
          style={s.hero}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
        >
          <TouchableOpacity onPress={onClose} style={s.heroBackBtn}>
            <View style={s.heroBackCircle}>
              <Ionicons name="arrow-back" size={20} color={C.mid} />
            </View>
          </TouchableOpacity>

          <View style={s.avatarWrapper}>
            {profile.profileImage ? (
              <Image source={{ uri: profile.profileImage }} style={s.avatar} />
            ) : (
              <LinearGradient colors={[C.light, C.primary]} style={s.avatarPlaceholder}>
                <Text style={s.avatarInitial}>
                  {(profile.displayName || profile.orgName || 'O').charAt(0).toUpperCase()}
                </Text>
              </LinearGradient>
            )}
          </View>

          <Text style={s.heroName}>{profile.displayName || profile.orgName || 'Organization'}</Text>
          {address.city && (
            <View style={s.heroLocRow}>
              <Ionicons name="location-outline" size={13} color="rgba(255,255,255,0.8)" />
              <Text style={s.heroLocText}>
                {[address.city, address.province].filter(Boolean).join(', ')}
              </Text>
            </View>
          )}

          <View style={s.heroRatingRow}>
            {totalRatings > 0 ? (
              <>
                {[1, 2, 3, 4, 5].map(star => (
                  <Ionicons
                    key={star}
                    name={star <= Math.round(avgRating) ? 'star' : 'star-outline'}
                    size={16}
                    color={C.accent}
                  />
                ))}
                <Text style={s.heroRatingText}>{avgRating.toFixed(1)} ({totalRatings})</Text>
              </>
            ) : (
              <Text style={s.heroNoRating}>No ratings yet</Text>
            )}
          </View>
        </LinearGradient>

        {/* ── About ── */}
        <View style={s.card}>
          <View style={s.cardHeader}>
            <Ionicons name="information-circle-outline" size={20} color={C.mid} />
            <Text style={s.cardTitle}>About</Text>
          </View>
          <Text style={s.description}>{profile.description || 'No description provided.'}</Text>

          {focusAreas.length > 0 && (
            <View style={s.focusWrap}>
              <Text style={s.focusLabel}>Focus areas:</Text>
              <View style={s.focusChips}>
                {focusAreas.map((area: string, idx: number) => (
                  <View key={idx} style={s.focusChip}>
                    <Text style={s.focusChipText}>{area}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}
        </View>

        {/* ── Message Button ── */}
        <TouchableOpacity
          style={s.messageBtn}
          onPress={() => {
            if (onStartChat) {
              onStartChat(organizationId, profile.displayName || profile.orgName || 'Organization');
            }
            onClose(); // close after initiating chat
          }}
          activeOpacity={0.85}
        >
          <LinearGradient colors={[C.mid, C.primary]} style={s.messageGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
            <Ionicons name="chatbubble-outline" size={20} color="#fff" />
            <Text style={s.messageBtnText}>Message</Text>
          </LinearGradient>
        </TouchableOpacity>

        <View style={{ height: 40 }} />
      </ScrollView>
    </View>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  scroll: { flex: 1 },
  scrollContent: { paddingBottom: 20 },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: C.bg },
  loadingText: { marginTop: 12, color: C.muted, fontSize: 14 },
  errorText: { fontSize: 16, color: '#C62828', marginBottom: 20 },
  closeBtn: { backgroundColor: C.mid, paddingHorizontal: 24, paddingVertical: 12, borderRadius: 8 },
  closeBtnText: { color: C.white, fontWeight: '600' },

  // ── Hero ────────────────────────────────────────────────
  hero: {
    paddingTop: Platform.OS === 'ios' ? 58 : 48,
    paddingBottom: 32,
    paddingHorizontal: 20,
    alignItems: 'center',
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
    shadowColor: C.primary,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 16,
    elevation: 10,
  },
  heroBackBtn: { position: 'absolute', top: Platform.OS === 'ios' ? 58 : 48, left: 20 },
  heroBackCircle: { width: 36, height: 36, borderRadius: 18, backgroundColor: C.white, justifyContent: 'center', alignItems: 'center' },
  avatarWrapper: { marginBottom: 14 },
  avatar: { width: 100, height: 100, borderRadius: 50, borderWidth: 4, borderColor: C.white },
  avatarPlaceholder: { width: 100, height: 100, borderRadius: 50, justifyContent: 'center', alignItems: 'center', borderWidth: 4, borderColor: C.white },
  avatarInitial: { fontSize: 42, color: C.white, fontWeight: '900' },
  heroName: { fontSize: 22, fontWeight: '900', color: C.white, textAlign: 'center', letterSpacing: 0.3 },
  heroLocRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4, gap: 4 },
  heroLocText: { fontSize: 13, color: 'rgba(255,255,255,0.85)' },
  heroRatingRow: { flexDirection: 'row', alignItems: 'center', marginTop: 10, gap: 3 },
  heroRatingText: { fontSize: 13, color: C.white, marginLeft: 6, fontWeight: '600' },
  heroNoRating: { fontSize: 13, color: 'rgba(255,255,255,0.7)', fontStyle: 'italic' },

  // ── Card ────────────────────────────────────────────────
  card: {
    backgroundColor: C.card,
    marginHorizontal: 16,
    marginTop: 16,
    padding: 18,
    borderRadius: 22,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.07,
    shadowRadius: 10,
    elevation: 3,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    gap: 8,
  },
  cardTitle: { fontSize: 17, fontWeight: '800', color: C.text },
  description: { fontSize: 15, lineHeight: 22, color: C.sub, marginBottom: 12 },

  focusWrap: { marginTop: 8 },
  focusLabel: { fontSize: 13, fontWeight: '600', color: C.muted, marginBottom: 6 },
  focusChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  focusChip: {
    backgroundColor: '#EEF6EF',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
  },
  focusChipText: {
    fontSize: 13,
    color: C.mid,
    fontWeight: '600',
  },

  // ── Message button ──────────────────────────────────────
  messageBtn: {
    marginHorizontal: 16,
    marginTop: 20,
    borderRadius: 18,
    overflow: 'hidden',
    shadowColor: C.mid,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  messageGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    gap: 8,
  },
  messageBtnText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
});
