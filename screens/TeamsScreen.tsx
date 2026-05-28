// screens/TeamsScreen.tsx
import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Modal,
  TextInput,
  Alert,
  ActivityIndicator,
  ScrollView,
  Switch,
  Animated,
  Platform,
  StatusBar,
} from 'react-native';
import {
  collection,
  query,
  getDocs,
  addDoc,
  updateDoc,
  arrayUnion,
  arrayRemove,
  doc,
  getDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { auth, db } from '../firebaseConfig';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';

// ─── Design Tokens (shared with GroupInfoScreen) ──────────────────────────────
const C = {
  bg:            '#0A0F0D',
  surface:       '#111916',
  surfaceHigh:   '#172118',
  surfaceRaised: '#1C2A1F',
  border:        '#1E2E21',
  borderStrong:  '#2A3E2D',
  emerald:       '#22C55E',
  emeraldDim:    '#16A34A',
  emeraldGlow:   'rgba(34,197,94,0.12)',
  emeraldSubtle: 'rgba(34,197,94,0.08)',
  gold:          '#F59E0B',
  goldSubtle:    'rgba(245,158,11,0.1)',
  sky:           '#38BDF8',
  skySubtle:     'rgba(56,189,248,0.08)',
  danger:        '#EF4444',
  dangerSubtle:  'rgba(239,68,68,0.1)',
  textPrimary:   '#F0FDF4',
  textSecondary: '#6B7E6D',
  textMuted:     '#3D4F3F',
  overlay:       'rgba(0,0,0,0.72)',
};

const SERIF = Platform.OS === 'ios' ? 'Georgia' : 'serif';

const INTEREST_TAGS = ['Environment', 'Education', 'Health', 'Animal Welfare', 'Community', 'Youth'];

// Tag → color mapping
const TAG_COLORS: Record<string, string> = {
  Environment:    C.emerald,
  Education:      C.sky,
  Health:         '#F472B6',
  'Animal Welfare':'#FB923C',
  Community:      C.gold,
  Youth:          '#A78BFA',
};

// ─── Avatar color (deterministic) ─────────────────────────────────────────────
const AVATAR_PALETTE = ['#16A34A','#0D9488','#2563EB','#7C3AED','#DB2777','#EA580C','#D97706'];
function avatarColor(str: string) {
  const sum = str.split('').reduce((a, c) => a + c.charCodeAt(0), 0);
  return AVATAR_PALETTE[sum % AVATAR_PALETTE.length];
}

// ─── Team Card ────────────────────────────────────────────────────────────────
const TeamCard = ({ item, isMember, index, onJoin, onLeave, onPress }: any) => {
  const fade  = useRef(new Animated.Value(0)).current;
  const slide = useRef(new Animated.Value(22)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fade,  { toValue: 1, duration: 380, delay: index * 60, useNativeDriver: true }),
      Animated.timing(slide, { toValue: 0, duration: 380, delay: index * 60, useNativeDriver: true }),
    ]).start();
  }, []);

  const color    = avatarColor(item.id || item.name);
  const initials = item.name?.charAt(0).toUpperCase() ?? '?';
  const memberCount = item.members?.length ?? 0;
  const adminCount  = item.admins?.length ?? 1;

  return (
    <Animated.View style={{ opacity: fade, transform: [{ translateY: slide }] }}>
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={() => isMember && onPress(item)}
        style={styles.card}
      >
        {/* Left accent line */}
        <View style={[styles.cardAccent, { backgroundColor: color }]} />

        <View style={styles.cardInner}>
          {/* Row 1: Avatar + title + badge */}
          <View style={styles.cardTop}>
            <View style={[styles.teamAvatarWrap, { backgroundColor: color + '22' }]}>
              <Text style={[styles.teamAvatarText, { color }]}>{initials}</Text>
            </View>

            <View style={styles.cardTitleGroup}>
              <Text style={styles.teamName} numberOfLines={1}>{item.name}</Text>
              <View style={styles.metaRow}>
                <Ionicons name="people-outline" size={12} color={C.textSecondary} />
                <Text style={styles.metaText}>{memberCount} member{memberCount !== 1 ? 's' : ''}</Text>
                <View style={styles.metaDot} />
                <Ionicons name="shield-checkmark-outline" size={11} color={C.textSecondary} />
                <Text style={styles.metaText}>{adminCount} admin{adminCount !== 1 ? 's' : ''}</Text>
              </View>
            </View>

            {isMember ? (
              <View style={styles.memberPill}>
                <View style={[styles.memberPillDot, { backgroundColor: C.emerald }]} />
                <Text style={styles.memberPillText}>Joined</Text>
              </View>
            ) : item.openToJoin ? (
              <View style={styles.openPill}>
                <Text style={styles.openPillText}>Open</Text>
              </View>
            ) : (
              <View style={styles.closedPill}>
                <Ionicons name="lock-closed" size={10} color={C.textSecondary} />
              </View>
            )}
          </View>

          {/* Description */}
          {!!item.description && (
            <Text style={styles.teamDesc} numberOfLines={2}>{item.description}</Text>
          )}

          {/* Tags */}
          {item.tags?.length > 0 && (
            <View style={styles.tagsRow}>
              {item.tags.slice(0, 3).map((tag: string) => {
                const tc = TAG_COLORS[tag] ?? C.emerald;
                return (
                  <View key={tag} style={[styles.tagChip, { backgroundColor: tc + '15', borderColor: tc + '30' }]}>
                    <Text style={[styles.tagText, { color: tc }]}>{tag}</Text>
                  </View>
                );
              })}
              {item.tags.length > 3 && (
                <View style={[styles.tagChip, { backgroundColor: C.surfaceRaised, borderColor: C.border }]}>
                  <Text style={[styles.tagText, { color: C.textSecondary }]}>+{item.tags.length - 3}</Text>
                </View>
              )}
            </View>
          )}

          {/* Footer */}
          <View style={styles.cardFooter}>
            <View style={styles.creatorRow}>
              <View style={styles.creatorDot} />
              <Text style={styles.creatorText}>{item.creatorName}</Text>
            </View>

            {isMember ? (
              <View style={styles.footerActions}>
                <TouchableOpacity
                  style={styles.chatBtn}
                  onPress={() => onPress(item)}
                >
                  <Ionicons name="chatbubble-ellipses-outline" size={14} color={C.emerald} />
                  <Text style={styles.chatBtnText}>Open</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.leaveBtn} onPress={() => onLeave(item.id)}>
                  <Ionicons name="exit-outline" size={14} color={C.danger} />
                </TouchableOpacity>
              </View>
            ) : item.openToJoin ? (
              <TouchableOpacity style={styles.joinBtn} onPress={() => onJoin(item.id)}>
                <Text style={styles.joinBtnText}>Join</Text>
                <Ionicons name="arrow-forward" size={13} color={C.bg} />
              </TouchableOpacity>
            ) : null}
          </View>
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
};

// ─── Create Modal Field ────────────────────────────────────────────────────────
function ModalField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={styles.fieldGroup}>
      <Text style={styles.fieldLabel}>{label}</Text>
      {children}
    </View>
  );
}

// ─── Main Screen ───────────────────────────────────────────────────────────────
export default function TeamsScreen({ onClose, onOpenTeamChat }: any) {
  const [teams, setTeams]           = useState<any[]>([]);
  const [loading, setLoading]       = useState(true);
  const [showModal, setShowModal]   = useState(false);
  const [newName, setNewName]       = useState('');
  const [newDesc, setNewDesc]       = useState('');
  const [openToJoin, setOpenToJoin] = useState(true);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [userTeams, setUserTeams]   = useState<Set<string>>(new Set());
  const [submitting, setSubmitting] = useState(false);
  const [tab, setTab]               = useState<'mine' | 'discover'>('mine');

  const headerFade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    fetchTeams();
    Animated.timing(headerFade, { toValue: 1, duration: 600, useNativeDriver: true }).start();
  }, []);

  const fetchTeams = async () => {
    if (!auth.currentUser) return;
    try {
      const snapshot = await getDocs(query(collection(db, 'teams')));
      const data: any[] = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
      setTeams(data);
      const memberSet = new Set<string>();
      data.forEach(t => { if (t.members?.includes(auth.currentUser?.uid)) memberSet.add(t.id); });
      setUserTeams(memberSet);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async () => {
    if (!newName.trim()) { Alert.alert('Required', 'Workspace name cannot be empty.'); return; }
    const user = auth.currentUser;
    if (!user) return;
    setSubmitting(true);
    try {
      const userDoc  = await getDoc(doc(db, 'users', user.uid));
      const name     = userDoc.data()?.displayName || 'Member';
      await addDoc(collection(db, 'teams'), {
        name:        newName.trim(),
        description: newDesc.trim(),
        createdBy:   user.uid,
        creatorName: name,
        createdAt:   serverTimestamp(),
        members:     [user.uid],
        memberNames: { [user.uid]: name },
        admins:      [user.uid],
        openToJoin,
        tags:        selectedTags,
      });
      setShowModal(false);
      resetForm();
      fetchTeams();
    } catch (e: any) {
      Alert.alert('Error', e.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoin = async (teamId: string) => {
    const user = auth.currentUser;
    if (!user) return;
    try {
      const uDoc  = await getDoc(doc(db, 'users', user.uid));
      const uName = uDoc.data()?.displayName || 'Member';
      await updateDoc(doc(db, 'teams', teamId), {
        members: arrayUnion(user.uid),
        [`memberNames.${user.uid}`]: uName,
      });
      setUserTeams(prev => new Set(prev).add(teamId));
    } catch (e: any) {
      Alert.alert('Error', e.message);
    }
  };

  const handleLeave = async (teamId: string) => {
    const user = auth.currentUser;
    if (!user) return;
    Alert.alert('Leave Workspace', 'Are you sure you want to leave?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Leave', style: 'destructive',
        onPress: async () => {
          try {
            await updateDoc(doc(db, 'teams', teamId), {
              members:  arrayRemove(user.uid),
              [`memberNames.${user.uid}`]: null,
              admins:   arrayRemove(user.uid),
            });
            setUserTeams(prev => { const n = new Set(prev); n.delete(teamId); return n; });
          } catch (e: any) {
            Alert.alert('Error', e.message);
          }
        },
      },
    ]);
  };

  const resetForm = () => { setNewName(''); setNewDesc(''); setOpenToJoin(true); setSelectedTags([]); };
  const toggleTag = (tag: string) =>
    setSelectedTags(prev => prev.includes(tag) ? prev.filter(t => t !== tag) : [...prev, tag]);

  const myTeams       = teams.filter(t => userTeams.has(t.id));
  const discoverTeams = teams.filter(t => !userTeams.has(t.id));
  const displayed     = tab === 'mine' ? myTeams : discoverTeams;

  if (loading) {
    return (
      <View style={styles.loadingWrap}>
        <ActivityIndicator size="large" color={C.emerald} />
        <Text style={styles.loadingText}>Loading workspaces…</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={C.bg} />

      {/* ── Header ── */}
      <Animated.View style={{ opacity: headerFade }}>
        <View style={styles.header}>
          {/* Decorative glow */}
          <View style={styles.headerGlow} />
          <View style={styles.headerRow}>
            <TouchableOpacity onPress={onClose} style={styles.iconBtn}>
              <Ionicons name="arrow-back" size={18} color={C.textPrimary} />
            </TouchableOpacity>
            <View style={styles.headerCenter}>
              <Text style={styles.headerTitle}>Workspaces</Text>
              <Text style={styles.headerSub}>{teams.length} active</Text>
            </View>
            <TouchableOpacity onPress={() => setShowModal(true)} style={[styles.iconBtn, styles.iconBtnActive]}>
              <Ionicons name="add" size={20} color={C.emerald} />
            </TouchableOpacity>
          </View>

          {/* Tabs */}
          <View style={styles.tabs}>
            {(['mine', 'discover'] as const).map(t => (
              <TouchableOpacity
                key={t}
                style={[styles.tab, tab === t && styles.tabActive]}
                onPress={() => setTab(t)}
              >
                <Text style={[styles.tabText, tab === t && styles.tabTextActive]}>
                  {t === 'mine' ? `My Workspaces` : 'Discover'}
                </Text>
                {t === 'mine' && myTeams.length > 0 && (
                  <View style={styles.tabBadge}>
                    <Text style={styles.tabBadgeText}>{myTeams.length}</Text>
                  </View>
                )}
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </Animated.View>

      {/* ── List ── */}
      <FlatList
        data={displayed}
        keyExtractor={item => item.id}
        renderItem={({ item, index }) => (
          <TeamCard
            item={item}
            index={index}
            isMember={userTeams.has(item.id)}
            onJoin={handleJoin}
            onLeave={handleLeave}
            onPress={onOpenTeamChat}
          />
        )}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View style={styles.empty}>
            <View style={styles.emptyIcon}>
              <Ionicons name="people-outline" size={28} color={C.textSecondary} />
            </View>
            <Text style={styles.emptyTitle}>
              {tab === 'mine' ? 'No workspaces yet' : 'Nothing to discover'}
            </Text>
            <Text style={styles.emptySub}>
              {tab === 'mine'
                ? 'Create a workspace or join one from Discover.'
                : 'All available workspaces have been joined.'}
            </Text>
          </View>
        }
      />

      {/* ── Create Modal ── */}
      <Modal visible={showModal} animationType="slide" transparent onRequestClose={() => setShowModal(false)}>
        <View style={styles.overlay}>
          <View style={styles.sheet}>
            {/* Sheet handle */}
            <View style={styles.sheetHandle} />

            {/* Sheet Header */}
            <View style={styles.sheetHeader}>
              <View>
                <Text style={styles.sheetTitle}>New Workspace</Text>
                <Text style={styles.sheetSub}>Set up your collaboration space</Text>
              </View>
              <TouchableOpacity onPress={() => setShowModal(false)} style={styles.sheetClose}>
                <Ionicons name="close" size={18} color={C.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.sheetBody} showsVerticalScrollIndicator={false}>

              <ModalField label="WORKSPACE NAME *">
                <TextInput
                  style={styles.input}
                  placeholder="e.g., Green Warriors"
                  placeholderTextColor={C.textMuted}
                  value={newName}
                  onChangeText={setNewName}
                  selectionColor={C.emerald}
                />
              </ModalField>

              <ModalField label="DESCRIPTION">
                <TextInput
                  style={[styles.input, styles.textArea]}
                  placeholder="What is this workspace about?"
                  placeholderTextColor={C.textMuted}
                  value={newDesc}
                  onChangeText={setNewDesc}
                  multiline
                  numberOfLines={3}
                  selectionColor={C.emerald}
                />
              </ModalField>

              <ModalField label="FOCUS AREAS">
                <View style={styles.tagGrid}>
                  {INTEREST_TAGS.map(tag => {
                    const tc      = TAG_COLORS[tag] ?? C.emerald;
                    const active  = selectedTags.includes(tag);
                    return (
                      <TouchableOpacity
                        key={tag}
                        onPress={() => toggleTag(tag)}
                        style={[
                          styles.tagOption,
                          active
                            ? { backgroundColor: tc + '20', borderColor: tc + '60' }
                            : { backgroundColor: C.surfaceRaised, borderColor: C.border },
                        ]}
                      >
                        <Text style={[styles.tagOptionText, { color: active ? tc : C.textSecondary }]}>
                          {tag}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </ModalField>

              {/* Open to join toggle */}
              <View style={styles.toggleRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.toggleLabel}>Open Workspace</Text>
                  <Text style={styles.toggleSub}>Anyone can join without an invite</Text>
                </View>
                <Switch
                  value={openToJoin}
                  onValueChange={setOpenToJoin}
                  trackColor={{ false: C.border, true: C.emeraldDim }}
                  thumbColor={openToJoin ? C.emerald : C.textMuted}
                  ios_backgroundColor={C.border}
                />
              </View>

              {/* Create button */}
              <TouchableOpacity
                style={[styles.createBtn, submitting && { opacity: 0.6 }]}
                onPress={handleCreate}
                disabled={submitting}
                activeOpacity={0.85}
              >
                <LinearGradient
                  colors={[C.emeraldDim, '#14532D']}
                  style={styles.createBtnGradient}
                  start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
                >
                  {submitting ? (
                    <ActivityIndicator color="#fff" size="small" />
                  ) : (
                    <>
                      <Ionicons name="checkmark-circle" size={18} color="#fff" />
                      <Text style={styles.createBtnText}>Create Workspace</Text>
                    </>
                  )}
                </LinearGradient>
              </TouchableOpacity>

              <View style={{ height: 40 }} />
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const TOP = Platform.OS === 'ios' ? 56 : (StatusBar.currentHeight ?? 24) + 12;

const styles = StyleSheet.create({
  container:   { flex: 1, backgroundColor: C.bg },
  loadingWrap: { flex: 1, backgroundColor: C.bg, justifyContent: 'center', alignItems: 'center', gap: 14 },
  loadingText: { fontSize: 14, color: C.textSecondary, letterSpacing: 0.3 },

  // Header
  header: {
    paddingTop: TOP,
    paddingBottom: 0,
    paddingHorizontal: 20,
    backgroundColor: C.surface,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
    overflow: 'hidden',
  },
  headerGlow: {
    position: 'absolute', top: -80, right: -60,
    width: 220, height: 220, borderRadius: 110,
    backgroundColor: C.emeraldGlow,
  },
  headerRow:    { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  headerCenter: { flex: 1, alignItems: 'center' },
  headerTitle:  { fontSize: 17, fontWeight: '700', color: C.textPrimary, fontFamily: SERIF, letterSpacing: 0.2 },
  headerSub:    { fontSize: 11, color: C.textSecondary, marginTop: 1, letterSpacing: 0.4 },
  iconBtn: {
    width: 36, height: 36, borderRadius: 11,
    backgroundColor: C.surfaceHigh, borderWidth: 1, borderColor: C.border,
    justifyContent: 'center', alignItems: 'center',
  },
  iconBtnActive: { borderColor: C.emeraldDim, backgroundColor: C.emeraldSubtle },

  // Tabs
  tabs: { flexDirection: 'row', marginTop: 4 },
  tab: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    paddingVertical: 12, gap: 6,
    borderBottomWidth: 2, borderBottomColor: 'transparent',
  },
  tabActive:     { borderBottomColor: C.emerald },
  tabText:       { fontSize: 13, fontWeight: '600', color: C.textSecondary, letterSpacing: 0.2 },
  tabTextActive: { color: C.textPrimary },
  tabBadge: {
    backgroundColor: C.emeraldSubtle, borderWidth: 1, borderColor: C.emeraldDim,
    paddingHorizontal: 6, paddingVertical: 1, borderRadius: 8,
  },
  tabBadgeText: { fontSize: 10, fontWeight: '700', color: C.emerald },

  // List
  list: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 40 },

  // Card
  card: {
    flexDirection: 'row',
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 18,
    marginBottom: 10,
    overflow: 'hidden',
  },
  cardAccent: { width: 3, borderRadius: 2 },
  cardInner:  { flex: 1, padding: 15, gap: 10 },
  cardTop:    { flexDirection: 'row', alignItems: 'center', gap: 12 },
  teamAvatarWrap: {
    width: 44, height: 44, borderRadius: 13,
    justifyContent: 'center', alignItems: 'center',
  },
  teamAvatarText: { fontSize: 20, fontWeight: '700', fontFamily: SERIF },
  cardTitleGroup: { flex: 1 },
  teamName:   { fontSize: 15, fontWeight: '700', color: C.textPrimary, letterSpacing: -0.2, fontFamily: SERIF },
  metaRow:    { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3 },
  metaText:   { fontSize: 11, color: C.textSecondary },
  metaDot:    { width: 3, height: 3, borderRadius: 1.5, backgroundColor: C.textMuted, marginHorizontal: 2 },

  // Badges
  memberPill: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    backgroundColor: C.emeraldSubtle, borderWidth: 1, borderColor: C.emeraldDim,
    paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8,
  },
  memberPillDot: { width: 5, height: 5, borderRadius: 2.5 },
  memberPillText: { fontSize: 10, fontWeight: '700', color: C.emerald, letterSpacing: 0.4 },
  openPill: {
    backgroundColor: C.skySubtle, borderWidth: 1, borderColor: 'rgba(56,189,248,0.3)',
    paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8,
  },
  openPillText: { fontSize: 10, fontWeight: '700', color: C.sky, letterSpacing: 0.4 },
  closedPill: {
    width: 26, height: 26, borderRadius: 8,
    backgroundColor: C.surfaceRaised, borderWidth: 1, borderColor: C.border,
    justifyContent: 'center', alignItems: 'center',
  },

  teamDesc: { fontSize: 13, color: C.textSecondary, lineHeight: 18 },

  tagsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tagChip: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 7, borderWidth: 1 },
  tagText: { fontSize: 11, fontWeight: '600', letterSpacing: 0.2 },

  cardFooter:    { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 },
  creatorRow:    { flexDirection: 'row', alignItems: 'center', gap: 6 },
  creatorDot:    { width: 5, height: 5, borderRadius: 2.5, backgroundColor: C.textMuted },
  creatorText:   { fontSize: 11, color: C.textMuted },
  footerActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  chatBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    backgroundColor: C.emeraldSubtle, borderWidth: 1, borderColor: C.emeraldDim,
    paddingHorizontal: 10, paddingVertical: 6, borderRadius: 9,
  },
  chatBtnText: { fontSize: 12, fontWeight: '700', color: C.emerald },
  leaveBtn: {
    width: 30, height: 30, borderRadius: 9,
    backgroundColor: 'rgba(239,68,68,0.08)', borderWidth: 1, borderColor: 'rgba(239,68,68,0.2)',
    justifyContent: 'center', alignItems: 'center',
  },
  joinBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    backgroundColor: C.emerald, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 9,
  },
  joinBtnText: { fontSize: 12, fontWeight: '700', color: C.bg },

  // Empty
  empty:      { alignItems: 'center', paddingTop: 72, gap: 10 },
  emptyIcon: {
    width: 60, height: 60, borderRadius: 18,
    backgroundColor: C.surfaceHigh, borderWidth: 1, borderColor: C.border,
    justifyContent: 'center', alignItems: 'center', marginBottom: 4,
  },
  emptyTitle: { fontSize: 17, fontWeight: '700', color: C.textSecondary, fontFamily: SERIF },
  emptySub:   { fontSize: 13, color: C.textMuted, textAlign: 'center', maxWidth: 240, lineHeight: 18 },

  // Modal
  overlay: { flex: 1, backgroundColor: C.overlay, justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: C.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    maxHeight: '88%',
    borderTopWidth: 1,
    borderColor: C.borderStrong,
  },
  sheetHandle: {
    width: 36, height: 4, borderRadius: 2,
    backgroundColor: C.borderStrong, alignSelf: 'center', marginTop: 12, marginBottom: 4,
  },
  sheetHeader: {
    flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between',
    paddingHorizontal: 22, paddingVertical: 18,
    borderBottomWidth: 1, borderBottomColor: C.border,
  },
  sheetTitle: { fontSize: 20, fontWeight: '700', color: C.textPrimary, fontFamily: SERIF },
  sheetSub:   { fontSize: 13, color: C.textSecondary, marginTop: 3 },
  sheetClose: {
    width: 32, height: 32, borderRadius: 10,
    backgroundColor: C.surfaceHigh, borderWidth: 1, borderColor: C.border,
    justifyContent: 'center', alignItems: 'center',
  },
  sheetBody:  { padding: 22 },

  fieldGroup: { marginBottom: 20 },
  fieldLabel: {
    fontSize: 10, fontWeight: '800', color: C.textSecondary,
    letterSpacing: 1.2, marginBottom: 10,
  },
  input: {
    backgroundColor: C.surfaceHigh, borderWidth: 1, borderColor: C.borderStrong,
    borderRadius: 13, paddingHorizontal: 16, paddingVertical: 13,
    fontSize: 15, color: C.textPrimary,
  },
  textArea: { minHeight: 88, textAlignVertical: 'top' },

  tagGrid:       { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tagOption: {
    paddingHorizontal: 14, paddingVertical: 8,
    borderRadius: 10, borderWidth: 1,
  },
  tagOptionText: { fontSize: 13, fontWeight: '600' },

  toggleRow: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: C.surfaceHigh, borderWidth: 1, borderColor: C.border,
    borderRadius: 14, padding: 16, marginBottom: 24, gap: 12,
  },
  toggleLabel: { fontSize: 14, fontWeight: '700', color: C.textPrimary, marginBottom: 2 },
  toggleSub:   { fontSize: 12, color: C.textSecondary },

  createBtn: {
    borderRadius: 14, overflow: 'hidden',
    shadowColor: C.emerald, shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25, shadowRadius: 12, elevation: 6,
  },
  createBtnGradient: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    paddingVertical: 16, gap: 10,
  },
  createBtnText: { color: '#fff', fontSize: 15, fontWeight: '800', letterSpacing: 0.2 },
});