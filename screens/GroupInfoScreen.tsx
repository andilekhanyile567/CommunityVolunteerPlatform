// screens/GroupInfoScreen.tsx
import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  Platform,
  Image,
  TextInput,
  Animated,
  ScrollView,
  StatusBar,
} from 'react-native';
import { doc, updateDoc, arrayUnion, arrayRemove, deleteDoc } from 'firebase/firestore';
import { auth, db } from '../firebaseConfig';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';

// ─── Design Tokens ────────────────────────────────────────────────────────────
const COLORS = {
  bg:            '#0A0F0D',
  surface:       '#111916',
  surfaceHigh:   '#172118',
  border:        '#1E2E21',
  borderStrong:  '#2A3E2D',
  emerald:       '#22C55E',
  emeraldDim:    '#16A34A',
  emeraldGlow:   'rgba(34,197,94,0.15)',
  emeraldSubtle: 'rgba(34,197,94,0.08)',
  gold:          '#F59E0B',
  goldDim:       'rgba(245,158,11,0.15)',
  danger:        '#EF4444',
  dangerDim:     'rgba(239,68,68,0.12)',
  textPrimary:   '#F0FDF4',
  textSecondary: '#6B7E6D',
  textMuted:     '#3D4F3F',
  white:         '#FFFFFF',
};

// ─── Animated Member Card ──────────────────────────────────────────────────────
function MemberCard({
  item,
  index,
  currentUserId,
  creatorId,
  isCreator,
  isAdmin,
  loadingAction,
  onToggleAdmin,
  onRemove,
}: any) {
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(16)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 320,
        delay: index * 55,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 320,
        delay: index * 55,
        useNativeDriver: true,
      }),
    ]).start();
  }, []);

  const isSelf      = item.uid === currentUserId;
  const isOwner     = item.uid === creatorId;
  const canRemove   = isAdmin && !isOwner && !isSelf;
  const canLeave    = isSelf && !isOwner;
  const initials    = item.name?.charAt(0).toUpperCase() ?? '?';

  // Deterministic avatar color from uid
  const AVATAR_COLORS = ['#16A34A','#0D9488','#2563EB','#7C3AED','#DB2777','#EA580C'];
  const avatarColor   = AVATAR_COLORS[
    item.uid.split('').reduce((a: number, c: string) => a + c.charCodeAt(0), 0) % AVATAR_COLORS.length
  ];

  return (
    <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}>
      <View style={styles.memberCard}>
        {/* Avatar */}
        <View style={[styles.memberAvatar, { backgroundColor: avatarColor + '22' }]}>
          <Text style={[styles.memberAvatarText, { color: avatarColor }]}>{initials}</Text>
          {isOwner && (
            <View style={styles.crownBadge}>
              <Text style={styles.crownText}>👑</Text>
            </View>
          )}
        </View>

        {/* Info */}
        <View style={styles.memberInfo}>
          <View style={styles.memberNameRow}>
            <Text style={styles.memberName} numberOfLines={1}>
              {item.name}
            </Text>
            {isSelf && <Text style={styles.selfTag}>YOU</Text>}
          </View>
          <View style={styles.badgeRow}>
            {isOwner && (
              <View style={[styles.roleBadge, styles.ownerBadge]}>
                <Text style={styles.ownerBadgeText}>OWNER</Text>
              </View>
            )}
            {!isOwner && item.isAdmin && (
              <View style={[styles.roleBadge, styles.adminBadgePill]}>
                <Ionicons name="shield-checkmark" size={10} color={COLORS.gold} style={{ marginRight: 3 }} />
                <Text style={styles.adminBadgeText}>ADMIN</Text>
              </View>
            )}
          </View>
        </View>

        {/* Actions */}
        <View style={styles.memberActions}>
          {isCreator && !isOwner && (
            <TouchableOpacity
              style={[styles.actionIcon, item.isAdmin && styles.actionIconActive]}
              onPress={() => onToggleAdmin(item.uid)}
              disabled={loadingAction === item.uid}
            >
              <Ionicons
                name={item.isAdmin ? 'shield-checkmark' : 'shield-outline'}
                size={18}
                color={item.isAdmin ? COLORS.gold : COLORS.textSecondary}
              />
            </TouchableOpacity>
          )}
          {(canRemove || canLeave) && (
            <TouchableOpacity
              style={[styles.actionIcon, styles.actionIconDanger]}
              onPress={() => onRemove(item.uid)}
              disabled={loadingAction === item.uid}
            >
              {loadingAction === item.uid ? (
                <ActivityIndicator size="small" color={COLORS.danger} />
              ) : (
                <Ionicons
                  name={canLeave ? 'exit-outline' : 'remove-circle-outline'}
                  size={18}
                  color={COLORS.danger}
                />
              )}
            </TouchableOpacity>
          )}
        </View>
      </View>
    </Animated.View>
  );
}

// ─── Stat Pill ─────────────────────────────────────────────────────────────────
function StatPill({ icon, value, label }: { icon: string; value: string | number; label: string }) {
  return (
    <View style={styles.statPill}>
      <Ionicons name={icon as any} size={16} color={COLORS.emerald} />
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

// ─── Main Component ────────────────────────────────────────────────────────────
interface GroupInfoScreenProps {
  team: any;
  onClose: () => void;
  onDeleted: () => void;
  onLeft: () => void;
}

export default function GroupInfoScreen({
  team: initialTeam,
  onClose,
  onDeleted,
  onLeft,
}: GroupInfoScreenProps) {
  const [team, setTeam]               = useState(initialTeam);
  const [membersList, setMembersList] = useState<{ uid: string; name: string; isAdmin: boolean }[]>([]);
  const [loadingAction, setLoadingAction] = useState<string | null>(null);
  const [isCreator, setIsCreator]     = useState(false);
  const [isAdmin, setIsAdmin]         = useState(false);

  const [editingName, setEditingName] = useState(false);
  const [editingDesc, setEditingDesc] = useState(false);
  const [newName, setNewName]         = useState(team.name);
  const [newDescription, setNewDescription] = useState(team.description || '');

  const headerFade = useRef(new Animated.Value(0)).current;

  const currentUserId = auth.currentUser?.uid;
  const admins        = team.admins || [team.createdBy];
  const creatorId     = team.createdBy;
  const isEditor      = isCreator || isAdmin;
  const adminCount    = membersList.filter(m => m.isAdmin).length;

  useEffect(() => {
    if (!currentUserId) return;
    setIsCreator(currentUserId === creatorId);
    setIsAdmin(admins.includes(currentUserId));

    const list = (team.members || []).map((uid: string) => ({
      uid,
      name: team.memberNames?.[uid] || team.creatorName || 'Member',
      isAdmin: admins.includes(uid),
    }));
    setMembersList(list);

    Animated.timing(headerFade, {
      toValue: 1,
      duration: 500,
      useNativeDriver: true,
    }).start();
  }, [team]);

  // ── Save name ──────────────────────────────────────────────────────────────
  const saveName = async () => {
    if (!newName.trim()) {
      Alert.alert('Required', 'Group name cannot be empty.');
      return;
    }
    try {
      await updateDoc(doc(db, 'teams', team.id), { name: newName.trim() });
      setTeam({ ...team, name: newName.trim() });
      setEditingName(false);
    } catch (e: any) {
      Alert.alert('Error', e.message);
    }
  };

  const saveDescription = async () => {
    try {
      await updateDoc(doc(db, 'teams', team.id), { description: newDescription.trim() });
      setTeam({ ...team, description: newDescription.trim() });
      setEditingDesc(false);
    } catch (e: any) {
      Alert.alert('Error', e.message);
    }
  };

  const pickAvatar = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission Required', 'Camera roll access is needed to change the group photo.');
      return;
    }
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });
      if (!result.canceled && result.assets[0].uri) {
        await updateDoc(doc(db, 'teams', team.id), { avatarUrl: result.assets[0].uri });
        setTeam({ ...team, avatarUrl: result.assets[0].uri });
      }
    } catch {
      Alert.alert('Error', 'Could not change photo.');
    }
  };

  // ── Member actions ─────────────────────────────────────────────────────────
  const handleRemoveMember = async (uid: string) => {
    if (!isAdmin && uid !== currentUserId) {
      Alert.alert('Permission Denied', 'Only admins can remove members.');
      return;
    }
    Alert.alert(
      uid === currentUserId ? 'Leave Workspace' : 'Remove Member',
      uid === currentUserId
        ? 'You will lose access to this workspace and all its messages.'
        : `Remove ${team.memberNames?.[uid] || 'this member'} from the workspace?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: uid === currentUserId ? 'Leave' : 'Remove',
          style: 'destructive',
          onPress: async () => {
            setLoadingAction(uid);
            try {
              await updateDoc(doc(db, 'teams', team.id), {
                members: arrayRemove(uid),
                [`memberNames.${uid}`]: null,
                ...(admins.includes(uid) ? { admins: arrayRemove(uid) } : {}),
              });
              if (uid === currentUserId) {
                onLeft();
              } else {
                setMembersList(prev => prev.filter(m => m.uid !== uid));
              }
            } catch (e: any) {
              Alert.alert('Error', e.message);
            } finally {
              setLoadingAction(null);
            }
          },
        },
      ]
    );
  };

  const handleToggleAdmin = async (uid: string) => {
    if (!isCreator) {
      Alert.alert('Permission Denied', 'Only the workspace owner can manage admins.');
      return;
    }
    const wasAdmin = admins.includes(uid);
    Alert.alert(
      wasAdmin ? 'Remove Admin' : 'Make Admin',
      wasAdmin
        ? `Remove admin privileges from ${team.memberNames?.[uid]}?`
        : `Promote ${team.memberNames?.[uid]} to admin?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm',
          onPress: async () => {
            setLoadingAction(uid);
            try {
              await updateDoc(doc(db, 'teams', team.id), {
                admins: wasAdmin ? arrayRemove(uid) : arrayUnion(uid),
              });
              setMembersList(prev =>
                prev.map(m => (m.uid === uid ? { ...m, isAdmin: !wasAdmin } : m))
              );
            } catch (e: any) {
              Alert.alert('Error', e.message);
            } finally {
              setLoadingAction(null);
            }
          },
        },
      ]
    );
  };

  const handleDeleteGroup = () => {
    if (!isCreator) {
      Alert.alert('Permission Denied', 'Only the workspace owner can delete this workspace.');
      return;
    }
    Alert.alert(
      'Delete Workspace',
      'This action is permanent. All messages and data will be lost forever.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete Forever',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteDoc(doc(db, 'teams', team.id));
              onDeleted();
            } catch (e: any) {
              Alert.alert('Error', e.message);
            }
          },
        },
      ]
    );
  };

  // ── Avatar initials ─────────────────────────────────────────────────────────
  const initials = team.name?.charAt(0).toUpperCase() ?? '?';

  // ── Render ──────────────────────────────────────────────────────────────────
  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />

      {/* ── Header ── */}
      <LinearGradient
        colors={['#0A0F0D', '#111916']}
        style={styles.header}
      >
        <TouchableOpacity onPress={onClose} style={styles.backButton} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <View style={styles.backButtonInner}>
            <Ionicons name="arrow-back" size={18} color={COLORS.textPrimary} />
          </View>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Workspace Info</Text>
        {isEditor && (
          <TouchableOpacity style={styles.headerAction}>
            <Ionicons name="ellipsis-horizontal" size={20} color={COLORS.textSecondary} />
          </TouchableOpacity>
        )}
        {!isEditor && <View style={{ width: 36 }} />}
      </LinearGradient>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Hero Section ── */}
        <Animated.View style={[styles.heroSection, { opacity: headerFade }]}>
          {/* Ambient glow */}
          <View style={styles.ambientGlow} />

          {/* Avatar */}
          <TouchableOpacity
            onPress={isEditor ? pickAvatar : undefined}
            disabled={!isEditor}
            activeOpacity={0.85}
            style={styles.avatarContainer}
          >
            <View style={styles.avatarRing}>
              <View style={styles.avatarRingInner}>
                {team.avatarUrl ? (
                  <Image source={{ uri: team.avatarUrl }} style={styles.avatar} />
                ) : (
                  <LinearGradient
                    colors={['#16A34A', '#065F46']}
                    style={styles.avatar}
                  >
                    <Text style={styles.avatarText}>{initials}</Text>
                  </LinearGradient>
                )}
              </View>
            </View>
            {isEditor && (
              <View style={styles.cameraOverlay}>
                <Ionicons name="camera" size={13} color="#fff" />
              </View>
            )}
          </TouchableOpacity>

          {/* Name */}
          {editingName ? (
            <View style={styles.editField}>
              <TextInput
                style={styles.editInput}
                value={newName}
                onChangeText={setNewName}
                autoFocus
                placeholderTextColor={COLORS.textMuted}
                selectionColor={COLORS.emerald}
              />
              <TouchableOpacity onPress={saveName} style={styles.confirmBtn}>
                <Ionicons name="checkmark" size={16} color={COLORS.emerald} />
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setEditingName(false)} style={styles.cancelBtn}>
                <Ionicons name="close" size={16} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity
              onPress={isEditor ? () => setEditingName(true) : undefined}
              disabled={!isEditor}
              activeOpacity={isEditor ? 0.7 : 1}
              style={styles.nameTouchable}
            >
              <Text style={styles.groupName}>{team.name}</Text>
              {isEditor && (
                <Ionicons name="pencil" size={13} color={COLORS.textSecondary} style={{ marginLeft: 6, marginTop: 2 }} />
              )}
            </TouchableOpacity>
          )}

          {/* Description */}
          {editingDesc ? (
            <View style={[styles.editField, styles.descEditField]}>
              <TextInput
                style={[styles.editInput, styles.descInput]}
                value={newDescription}
                onChangeText={setNewDescription}
                placeholder="Add a description…"
                placeholderTextColor={COLORS.textMuted}
                multiline
                numberOfLines={3}
                selectionColor={COLORS.emerald}
                autoFocus
              />
              <View style={styles.descActions}>
                <TouchableOpacity onPress={saveDescription} style={styles.confirmBtn}>
                  <Ionicons name="checkmark" size={16} color={COLORS.emerald} />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setEditingDesc(false)} style={styles.cancelBtn}>
                  <Ionicons name="close" size={16} color={COLORS.textSecondary} />
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <TouchableOpacity
              onPress={isEditor ? () => { setNewDescription(team.description || ''); setEditingDesc(true); } : undefined}
              disabled={!isEditor}
              activeOpacity={isEditor ? 0.7 : 1}
            >
              <Text style={[styles.descText, !team.description && styles.descPlaceholder]}>
                {team.description || (isEditor ? 'Add a workspace description…' : 'No description')}
              </Text>
            </TouchableOpacity>
          )}

          {/* Stats Row */}
          <View style={styles.statsRow}>
            <StatPill icon="people" value={team.members?.length ?? 0} label="Members" />
            <View style={styles.statsDivider} />
            <StatPill icon="shield-checkmark" value={adminCount} label="Admins" />
            <View style={styles.statsDivider} />
            <StatPill icon="time-outline" value="Active" label="Status" />
          </View>
        </Animated.View>

        {/* ── Members Section ── */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Members</Text>
            <View style={styles.memberCountBadge}>
              <Text style={styles.memberCountText}>{membersList.length}</Text>
            </View>
          </View>

          {membersList.map((item, index) => (
            <MemberCard
              key={item.uid}
              item={item}
              index={index}
              currentUserId={currentUserId}
              creatorId={creatorId}
              isCreator={isCreator}
              isAdmin={isAdmin}
              loadingAction={loadingAction}
              onToggleAdmin={handleToggleAdmin}
              onRemove={handleRemoveMember}
            />
          ))}
        </View>

        {/* ── Danger Zone ── */}
        {isCreator && (
          <View style={styles.dangerSection}>
            <Text style={styles.dangerLabel}>DANGER ZONE</Text>
            <TouchableOpacity style={styles.deleteButton} onPress={handleDeleteGroup} activeOpacity={0.8}>
              <View style={styles.deleteButtonContent}>
                <View style={styles.deleteIconWrap}>
                  <Ionicons name="trash-outline" size={18} color={COLORS.danger} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.deleteButtonTitle}>Delete Workspace</Text>
                  <Text style={styles.deleteButtonSubtitle}>Permanently remove this workspace and all its data</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={COLORS.danger} style={{ opacity: 0.6 }} />
              </View>
            </TouchableOpacity>
          </View>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },

  // Header
  header: {
    paddingTop: Platform.OS === 'ios' ? 58 : 44,
    paddingBottom: 16,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  backButton: { padding: 2 },
  backButtonInner: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: COLORS.surfaceHigh,
    borderWidth: 1,
    borderColor: COLORS.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textPrimary,
    letterSpacing: 0.3,
    fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif',
  },
  headerAction: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: COLORS.surfaceHigh,
    borderWidth: 1,
    borderColor: COLORS.border,
    justifyContent: 'center',
    alignItems: 'center',
  },

  // Scroll
  scroll: { flex: 1 },
  scrollContent: { paddingBottom: 20 },

  // Hero
  heroSection: {
    alignItems: 'center',
    paddingTop: 36,
    paddingBottom: 28,
    paddingHorizontal: 24,
    position: 'relative',
    overflow: 'hidden',
  },
  ambientGlow: {
    position: 'absolute',
    top: -60,
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: COLORS.emeraldGlow,
    opacity: 0.5,
  },

  // Avatar
  avatarContainer: { position: 'relative', marginBottom: 20 },
  avatarRing: {
    width: 104,
    height: 104,
    borderRadius: 52,
    padding: 3,
    borderWidth: 1.5,
    borderColor: COLORS.emeraldDim,
    backgroundColor: 'transparent',
  },
  avatarRingInner: {
    flex: 1,
    borderRadius: 48,
    overflow: 'hidden',
  },
  avatar: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 48,
  },
  avatarText: {
    fontSize: 40,
    fontWeight: '700',
    color: '#fff',
    fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif',
  },
  cameraOverlay: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 28,
    height: 28,
    borderRadius: 9,
    backgroundColor: COLORS.emeraldDim,
    borderWidth: 2,
    borderColor: COLORS.bg,
    justifyContent: 'center',
    alignItems: 'center',
  },

  // Name / Description editing
  nameTouchable: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  groupName: {
    fontSize: 24,
    fontWeight: '700',
    color: COLORS.textPrimary,
    letterSpacing: -0.4,
    fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif',
  },
  descText: {
    fontSize: 14,
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    maxWidth: 280,
    marginBottom: 20,
  },
  descPlaceholder: {
    color: COLORS.textMuted,
    fontStyle: 'italic',
  },
  editField: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '90%',
    marginBottom: 10,
  },
  descEditField: {
    flexDirection: 'column',
    alignItems: 'stretch',
  },
  editInput: {
    flex: 1,
    backgroundColor: COLORS.surfaceHigh,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 16,
    color: COLORS.textPrimary,
    fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif',
  },
  descInput: {
    minHeight: 70,
    textAlignVertical: 'top',
    marginBottom: 8,
  },
  descActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
  confirmBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: COLORS.emeraldSubtle,
    borderWidth: 1,
    borderColor: COLORS.emeraldDim,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 8,
  },
  cancelBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: COLORS.surfaceHigh,
    borderWidth: 1,
    borderColor: COLORS.border,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 6,
  },

  // Stats
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surfaceHigh,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 20,
    marginTop: 4,
  },
  statPill: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  statValue: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textPrimary,
    letterSpacing: -0.3,
  },
  statLabel: {
    fontSize: 11,
    color: COLORS.textSecondary,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  statsDivider: {
    width: 1,
    height: 32,
    backgroundColor: COLORS.border,
  },

  // Section
  section: {
    paddingHorizontal: 16,
    marginTop: 8,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    paddingHorizontal: 4,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  memberCountBadge: {
    marginLeft: 8,
    backgroundColor: COLORS.surfaceHigh,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 1,
  },
  memberCountText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },

  // Member card
  memberCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 16,
    padding: 14,
    marginBottom: 8,
  },
  memberAvatar: {
    width: 44,
    height: 44,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  memberAvatarText: {
    fontSize: 18,
    fontWeight: '700',
    fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif',
  },
  crownBadge: {
    position: 'absolute',
    top: -8,
    right: -8,
  },
  crownText: { fontSize: 14 },
  memberInfo: { flex: 1, marginLeft: 12 },
  memberNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  memberName: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.textPrimary,
    flex: 1,
  },
  selfTag: {
    fontSize: 9,
    fontWeight: '800',
    color: COLORS.emerald,
    letterSpacing: 0.8,
    backgroundColor: COLORS.emeraldSubtle,
    borderWidth: 1,
    borderColor: COLORS.emeraldDim,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  badgeRow: {
    flexDirection: 'row',
    gap: 6,
  },
  roleBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  ownerBadge: {
    backgroundColor: 'rgba(34,197,94,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(34,197,94,0.25)',
  },
  ownerBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.emerald,
    letterSpacing: 0.6,
  },
  adminBadgePill: {
    backgroundColor: COLORS.goldDim,
    borderWidth: 1,
    borderColor: 'rgba(245,158,11,0.25)',
  },
  adminBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.gold,
    letterSpacing: 0.6,
  },
  memberActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  actionIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: COLORS.surfaceHigh,
    borderWidth: 1,
    borderColor: COLORS.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  actionIconActive: {
    backgroundColor: COLORS.goldDim,
    borderColor: 'rgba(245,158,11,0.3)',
  },
  actionIconDanger: {
    backgroundColor: COLORS.dangerDim,
    borderColor: 'rgba(239,68,68,0.2)',
  },

  // Danger zone
  dangerSection: {
    marginHorizontal: 16,
    marginTop: 28,
  },
  dangerLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.danger,
    letterSpacing: 1.5,
    marginBottom: 10,
    opacity: 0.6,
    paddingHorizontal: 4,
  },
  deleteButton: {
    backgroundColor: COLORS.dangerDim,
    borderWidth: 1,
    borderColor: 'rgba(239,68,68,0.2)',
    borderRadius: 16,
    overflow: 'hidden',
  },
  deleteButtonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    gap: 14,
  },
  deleteIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(239,68,68,0.15)',
    borderWidth: 1,
    borderColor: 'rgba(239,68,68,0.25)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  deleteButtonTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.danger,
    marginBottom: 2,
  },
  deleteButtonSubtitle: {
    fontSize: 12,
    color: COLORS.textSecondary,
    lineHeight: 16,
  },
});