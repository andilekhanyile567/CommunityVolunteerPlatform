// screens/VolunteerProfileView.tsx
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
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../firebaseConfig';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { premiumTheme as PT } from '../utils/theme';

// ── Colour palette (matching the app design) ─────────────────────────────────
const C = {
  primary:    PT.ink,
  mid:        PT.forest,
  light:      PT.emerald,
  white:      PT.white,
  bg:         PT.canvas,
  card:       PT.surface,
  text:       PT.text,
  sub:        PT.sub,
  muted:      PT.muted,
  purpleSoft: PT.violetSoft,
  purple:     PT.violet,
  orangeSoft: PT.goldSoft,
  orange:     '#B98222',
};

interface VolunteerProfileViewProps {
  volunteerId: string;
  onClose: () => void;
  /** Callback to start a chat with this volunteer */
  onStartChat?: (volunteerId: string, volunteerName: string) => void;
}

export default function VolunteerProfileView({
  volunteerId,
  onClose,
  onStartChat,
}: VolunteerProfileViewProps) {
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
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <View style={s.center}>
        <ActivityIndicator size="large" color={C.mid} />
        <Text style={s.loadingText}>Loading profile…</Text>
      </View>
    );
  }

  if (!profile) {
    return (
      <View style={s.center}>
        <Text style={s.errorText}>Volunteer not found</Text>
        <TouchableOpacity onPress={onClose} style={s.closeBtn}>
          <Text style={s.closeBtnText}>Close</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const location = profile.location || {};

  return (
    <View style={s.root}>
      <ScrollView contentContainerStyle={s.scrollContent} showsVerticalScrollIndicator={false}>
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
                  {(profile.displayName || 'V').charAt(0).toUpperCase()}
                </Text>
              </LinearGradient>
            )}
          </View>

          <Text style={s.heroName}>{profile.displayName || 'Volunteer'}</Text>
          {location.city && (
            <View style={s.heroLocRow}>
              <Ionicons name="location-outline" size={13} color="rgba(255,255,255,0.8)" />
              <Text style={s.heroLocText}>
                {[location.city, location.province].filter(Boolean).join(', ')}
              </Text>
            </View>
          )}
        </LinearGradient>

        {/* ── About / Bio ── */}
        <View style={s.card}>
          <View style={s.cardHeader}>
            <Ionicons name="information-circle-outline" size={20} color={C.mid} />
            <Text style={s.cardTitle}>About</Text>
          </View>
          <Text style={s.bio}>{profile.bio || 'No bio provided.'}</Text>
        </View>

        {/* ── Skills ── */}
        <View style={s.card}>
          <View style={s.cardHeader}>
            <Ionicons name="construct-outline" size={20} color={C.purple} />
            <Text style={s.cardTitle}>Skills</Text>
          </View>
          {profile.skills?.length > 0 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.chipScroll}>
              {profile.skills.map((skill: string) => (
                <View key={skill} style={[s.chip, { backgroundColor: C.purpleSoft }]}>
                  <Text style={[s.chipText, { color: C.purple }]}>{skill}</Text>
                </View>
              ))}
            </ScrollView>
          ) : (
            <Text style={s.emptyText}>No skills listed</Text>
          )}
        </View>

        {/* ── Interests ── */}
        <View style={s.card}>
          <View style={s.cardHeader}>
            <Ionicons name="heart-outline" size={20} color={C.orange} />
            <Text style={s.cardTitle}>Interests</Text>
          </View>
          {profile.interests?.length > 0 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.chipScroll}>
              {profile.interests.map((interest: string) => (
                <View key={interest} style={[s.chip, { backgroundColor: C.orangeSoft }]}>
                  <Text style={[s.chipText, { color: C.orange }]}>{interest}</Text>
                </View>
              ))}
            </ScrollView>
          ) : (
            <Text style={s.emptyText}>No interests listed</Text>
          )}
        </View>

        {/* ── Message Button ── */}
        <TouchableOpacity
          style={s.messageBtn}
          onPress={() => {
            if (onStartChat) {
              onStartChat(volunteerId, profile.displayName || 'Volunteer');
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
  scrollContent: { paddingBottom: 20 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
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
  bio: { fontSize: 15, lineHeight: 22, color: C.sub },

  // ── Chips ────────────────────────────────────────────────
  chipScroll: { marginTop: 4 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    marginRight: 10,
    marginBottom: 4,
  },
  chipText: { fontSize: 13, fontWeight: '600' },
  emptyText: { fontSize: 14, color: C.muted, fontStyle: 'italic' },

  // ── Message button ──────────────────────────────────────
  messageBtn: {
    marginHorizontal: 16,
    marginTop: 24,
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
