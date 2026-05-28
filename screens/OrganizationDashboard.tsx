// screens/OrganizationDashboard.tsx
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Modal,
  Alert,
  ScrollView,
  Image,
  ImageBackground,
  Platform,
  FlatList,
} from 'react-native';
import {
  collection,
  query,
  where,
  getDocs,
  orderBy,
  doc,
  deleteDoc,
  updateDoc,
  onSnapshot,
  setDoc,
  getDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { signOut } from 'firebase/auth';
import { auth, db } from '../firebaseConfig';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import CreateOpportunityScreen from './CreateOpportunityScreen';
import ManageApplicationsScreen from './ManageApplicationsScreen';
import OrganizationProfileScreen from './OrganizationProfileScreen';
import ChatListScreen from './ChatListScreen';
import ChatDetailScreen from './ChatDetailScreen';
import NotificationsScreen from './NotificationsScreen';
import CommunityScreen from './CommunityScreen';
import VolunteerProfileView from './VolunteerProfileView';
import CommunityHeatmapScreen from './CommunityHeatmapScreen';
import CreateEmergencyAlertScreen from './CreateEmergencyAlertScreen';
import UploadResourceScreen from './UploadResourceScreen';
import OrganizationAnalyticsScreen from './OrganizationAnalyticsScreen';   // ✅ NEW
import { getCategoryImageUrl } from './ImageMapping';
import { premiumTheme as PT } from '../utils/theme';

// ── Shared stats utility ──────────────────────────────────────────
import { fetchOrgStats, autoClosePastOpportunities, OrgStats } from '../utils/orgStats';

// ==================== Colour Palette ====================
const C = {
  primary:    PT.ink,
  mid:        PT.forest,
  light:      PT.emerald,
  accent:     PT.gold,
  blue:       PT.sapphire,
  blueSoft:   PT.sapphireSoft,
  orange:     '#B98222',
  orangeSoft: PT.goldSoft,
  purple:     PT.violet,
  purpleSoft: PT.violetSoft,
  red:        PT.coral,
  redSoft:    PT.coralSoft,
  teal:       PT.teal,
  tealSoft:   PT.tealSoft,
  white:      PT.white,
  bg:         PT.canvas,
  card:       PT.surface,
  text:       PT.text,
  sub:        PT.sub,
  muted:      PT.muted,
};

export default function OrganizationDashboard() {
  const [opportunities,       setOpportunities]       = useState<any[]>([]);
  const [loading,             setLoading]             = useState(true);
  const [showCreate,          setShowCreate]          = useState(false);
  const [editingOpportunity,  setEditingOpportunity]  = useState<any>(null);
  const [selectedOpportunity, setSelectedOpportunity] = useState<any>(null);
  const [showProfile,         setShowProfile]         = useState(false);
  const [showChats,           setShowChats]           = useState(false);
  const [selectedChat,        setSelectedChat]        = useState<any>(null);
  const [showHeatmap,         setShowHeatmap]         = useState(false);
  const [showEmergencyAlert,  setShowEmergencyAlert]  = useState(false);
  const [showResourceUpload,  setShowResourceUpload]  = useState(false);
  const [showAnalytics,       setShowAnalytics]       = useState(false);   // ✅ NEW

  const [filteredApplicationsView, setFilteredApplicationsView] = useState<{
    oppId: string; oppTitle: string; filterStatus?: string;
  } | null>(null);
  const [opportunityPickerVisible, setOpportunityPickerVisible] = useState(false);
  const [pendingFilterStatus,      setPendingFilterStatus]      = useState<string | undefined>(undefined);

  const [stats, setStats] = useState<OrgStats>({
    totalOpportunities:  0,
    activeOpportunities: 0,
    totalApplicants:     0,
    totalVolunteers:     0,
    totalHours:          0,
    pendingApps:         0,
    completedOpps:       0,
    avgRating:           0,
    totalRatings:        0,
  });

  const [unreadNotifications,    setUnreadNotifications]    = useState(0);
  const [showNotificationsModal, setShowNotificationsModal] = useState(false);
  const [selectedVolunteerId,    setSelectedVolunteerId]    = useState<string | null>(null);
  const [showVolunteerProfile,   setShowVolunteerProfile]   = useState(false);
  const [showCommunity,          setShowCommunity]          = useState(false);

  // ✅ Emergency alerts management
  const [emergencyAlerts, setEmergencyAlerts] = useState<any[]>([]);

  useEffect(() => { fetchData(); fetchEmergencyAlerts(); }, []);

  // Real-time unread notification counter
  useEffect(() => {
    if (!auth.currentUser) return;
    const q = query(
      collection(db, 'users', auth.currentUser.uid, 'notifications'),
      where('read', '==', false),
      where('pushOnly', '==', false)
    );
    const unsub = onSnapshot(q, (snap) => setUnreadNotifications(snap.size));
    return () => unsub();
  }, []);

  const fetchData = async () => {
    if (!auth.currentUser) return;
    setLoading(true);
    try {
      await autoClosePastOpportunities();

      const [oppsSnap, computedStats] = await Promise.all([
        getDocs(
          query(
            collection(db, 'opportunities'),
            where('organizationId', '==', auth.currentUser.uid),
            orderBy('createdAt', 'desc')
          )
        ),
        fetchOrgStats(auth.currentUser.uid),
      ]);

      const opps: any[] = oppsSnap.docs.map(d => ({ id: d.id, ...d.data() }));
      setOpportunities(opps);
      setStats(computedStats);
    } catch (error) {
      console.error('Error fetching data:', error);
    } finally {
      setLoading(false);
    }
  };

  // ✅ Fetch active emergency alerts
  const fetchEmergencyAlerts = async () => {
    if (!auth.currentUser) return;
    try {
      const q = query(
        collection(db, 'emergencyAlerts'),
        where('organizationId', '==', auth.currentUser.uid),
        where('status', '==', 'active'),
        orderBy('createdAt', 'desc')
      );
      const snap = await getDocs(q);
      const alerts = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      setEmergencyAlerts(alerts);
    } catch (error) {
      console.error('Error fetching emergency alerts:', error);
    }
  };

  // ✅ Cancel an emergency alert
  const handleCancelAlert = async (alertId: string) => {
    Alert.alert('Cancel Alert', 'Are you sure you want to cancel this emergency alert?', [
      { text: 'No', style: 'cancel' },
      {
        text: 'Yes, Cancel It',
        style: 'destructive',
        onPress: async () => {
          try {
            await updateDoc(doc(db, 'emergencyAlerts', alertId), {
              status: 'cancelled',
              cancelledAt: new Date(),
            });
            fetchEmergencyAlerts(); // refresh list
          } catch (error: any) {
            Alert.alert('Error', error.message);
          }
        },
      },
    ]);
  };

  // ── Chat helpers ──────────────────────────────────────────────────────────
  const startChatWithUser = async (userId: string, userName: string) => {
    if (!auth.currentUser) return;
    const participants = [auth.currentUser.uid, userId].sort();
    const chatId   = participants.join('_');
    const chatRef  = doc(db, 'chats', chatId);
    const chatSnap = await getDoc(chatRef);
    if (!chatSnap.exists()) {
      await setDoc(chatRef, {
        participants,
        participantNames: {
          [auth.currentUser.uid]: auth.currentUser.displayName || 'Organization',
          [userId]: userName,
        },
        createdAt:       serverTimestamp(),
        lastMessage:     '',
        lastMessageTime: serverTimestamp(),
      });
    }
    setShowCommunity(false);
    setSelectedChat({ chatId, otherUserName: userName, opportunityTitle: undefined });
  };

  const handleCommunityChat = (chatId: string, userName: string) => {
    setShowCommunity(false);
    setSelectedChat({ chatId, otherUserName: userName, opportunityTitle: undefined });
  };

  // ── Opportunity status management (with emergency alert sync) ────────────
  const handleUpdateStatus = async (
    opportunity: any,
    newStatus: 'active' | 'completed' | 'cancelled'
  ) => {
    const labels: Record<string, string> = {
      active:    'Reactivate this opportunity? It will be visible to volunteers again.',
      completed: 'Mark this opportunity as completed? It will no longer appear in feeds.',
      cancelled: 'Cancel this opportunity? It will no longer appear in feeds.',
    };
    const titles: Record<string, string> = {
      active:    'Reactivate Opportunity',
      completed: 'Mark as Completed',
      cancelled: 'Cancel Opportunity',
    };
    Alert.alert(titles[newStatus], labels[newStatus], [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Confirm',
        onPress: async () => {
          try {
            await updateDoc(doc(db, 'opportunities', opportunity.id), {
              status:    newStatus,
              updatedAt: new Date(),
            });

            // ✅ Also update emergency alert if it exists with same ID
            if (newStatus === 'completed' || newStatus === 'cancelled') {
              const alertSnap = await getDoc(doc(db, 'emergencyAlerts', opportunity.id));
              if (alertSnap.exists()) {
                await updateDoc(doc(db, 'emergencyAlerts', opportunity.id), {
                  status: newStatus,
                });
                fetchEmergencyAlerts(); // refresh the emergency alerts list
              }
            }

            Alert.alert('Success', `Opportunity marked as ${newStatus}`);
            fetchData();
          } catch (error: any) {
            Alert.alert('Error', error.message);
          }
        },
      },
    ]);
  };

  const handleDeleteOpportunity = (opportunity: any) => {
    Alert.alert('Delete Opportunity', `Permanently delete "${opportunity.title}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteDoc(doc(db, 'opportunities', opportunity.id));
            Alert.alert('Success', 'Opportunity deleted');
            fetchData();
          } catch (error: any) {
            Alert.alert('Error', error.message);
          }
        },
      },
    ]);
  };

  const handleLogout = () => {
    Alert.alert('Logout', 'Are you sure?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Logout', style: 'destructive', onPress: () => signOut(auth) },
    ]);
  };

  const statusConfig: Record<string, { color: string; bg: string; label: string }> = {
    active:    { color: C.mid,  bg: '#EEF6EF', label: 'ACTIVE'    },
    completed: { color: C.blue, bg: C.blueSoft, label: 'COMPLETED' },
    cancelled: { color: C.red,  bg: C.redSoft,  label: 'CANCELLED' },
  };

  const activeOpps = opportunities.filter(o => o.status === 'active');

  // ── Stat card press handlers ───────────────────────────────────────────────
  const handleOppsPress = () => {
    if (!activeOpps.length) {
      Alert.alert('No active opportunities', 'Create an opportunity first.');
      return;
    }
    setPendingFilterStatus(undefined);
    setOpportunityPickerVisible(true);
  };

  const handleApplicantsPress = () => {
    if (!activeOpps.length) {
      Alert.alert('No active opportunities', 'Create an opportunity first.');
      return;
    }
    const opp = activeOpps[0];
    setFilteredApplicationsView({ oppId: opp.id, oppTitle: opp.title, filterStatus: undefined });
  };

  const handleFilteredPress = (filterStatus: string) => {
    if (!activeOpps.length) {
      Alert.alert('No active opportunities', 'Create an opportunity first.');
      return;
    }
    const opp = activeOpps[0];
    setFilteredApplicationsView({ oppId: opp.id, oppTitle: opp.title, filterStatus });
  };

  const handleSelectOpportunityForApplications = (opp: any) => {
    setOpportunityPickerVisible(false);
    setFilteredApplicationsView({
      oppId: opp.id,
      oppTitle: opp.title,
      filterStatus: pendingFilterStatus,
    });
  };

  // ── Redirect screens ───────────────────────────────────────────────────────
  if (showCreate) {
    return (
      <CreateOpportunityScreen
        onSuccess={() => { setShowCreate(false); fetchData(); }}
        onCancel={() => setShowCreate(false)}
      />
    );
  }
  if (editingOpportunity) {
    return (
      <CreateOpportunityScreen
        existingOpportunity={editingOpportunity}
        onSuccess={() => { setEditingOpportunity(null); fetchData(); }}
        onCancel={() => setEditingOpportunity(null)}
      />
    );
  }

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <ImageBackground
      source={{ uri: 'https://images.unsplash.com/photo-1559027615-cd4628902d4a?w=800&q=80' }}
      style={s.bgImage}
      imageStyle={s.bgImageStyle}
    >
      <View style={s.bgOverlay} />
      <View style={s.root}>

        {/* ── Header with scrollable action icons ── */}
        <LinearGradient
          colors={PT.headerGradient}
          style={s.header}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
        >
          <View>
            <Text style={s.headerTitle}>Dashboard</Text>
            <Text style={s.headerSub}>Manage your opportunities</Text>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={s.headerActionsScroll}
          >
            <TouchableOpacity style={s.notificationIcon} onPress={() => setShowNotificationsModal(true)}>
              <Ionicons name="notifications-outline" size={26} color="#fff" />
              {unreadNotifications > 0 && (
                <View style={s.notifBadge}>
                  <Text style={s.notifBadgeText}>{unreadNotifications}</Text>
                </View>
              )}
            </TouchableOpacity>
            <TouchableOpacity style={s.headerIconBtn} onPress={() => setShowEmergencyAlert(true)}>
              <Ionicons name="warning" size={20} color={C.red} />
            </TouchableOpacity>
            <TouchableOpacity style={s.headerIconBtn} onPress={() => setShowResourceUpload(true)}>
              <Ionicons name="cloud-upload-outline" size={20} color={C.blue} />
            </TouchableOpacity>
            {/* ✅ Analytics Button */}
            <TouchableOpacity style={s.headerIconBtn} onPress={() => setShowAnalytics(true)}>
              <Ionicons name="stats-chart" size={20} color={C.purple} />
            </TouchableOpacity>
            <TouchableOpacity style={s.headerIconBtn} onPress={() => setShowHeatmap(true)}>
              <Ionicons name="map-outline" size={20} color={C.mid} />
            </TouchableOpacity>
            <TouchableOpacity style={s.headerIconBtn} onPress={() => setShowCommunity(true)}>
              <Ionicons name="people" size={20} color={C.mid} />
            </TouchableOpacity>
            <TouchableOpacity style={s.headerIconBtn} onPress={() => setShowChats(true)}>
              <Ionicons name="chatbubbles" size={20} color={C.mid} />
            </TouchableOpacity>
            <TouchableOpacity style={s.headerIconBtn} onPress={() => setShowProfile(true)}>
              <Ionicons name="person" size={20} color={C.mid} />
            </TouchableOpacity>
            <TouchableOpacity style={s.headerIconBtn} onPress={handleLogout}>
              <Ionicons name="log-out-outline" size={20} color={C.red} />
            </TouchableOpacity>
          </ScrollView>
        </LinearGradient>

        <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>

          {/* ── Stats Row ── */}
          <View style={s.statsRow}>
            {([
              {
                icon: 'briefcase',
                color: C.mid,
                bg: '#EEF6EF',
                label: 'Opps',
                value: stats.totalOpportunities,
                sub: `${stats.activeOpportunities} active`,
                onPress: handleOppsPress,
              },
              {
                icon: 'people',
                color: C.blue,
                bg: C.blueSoft,
                label: 'Applicants',
                value: stats.totalApplicants,
                sub: 'all time',
                onPress: handleApplicantsPress,
              },
              {
                icon: 'person-add',
                color: C.purple,
                bg: C.purpleSoft,
                label: 'Volunteers',
                value: stats.totalVolunteers,
                sub: 'placed',
                onPress: () => handleFilteredPress('approved'),
              },
              {
                icon: 'document-text',
                color: C.orange,
                bg: C.orangeSoft,
                label: 'Pending',
                value: stats.pendingApps,
                sub: 'to review',
                onPress: () => handleFilteredPress('pending'),
              },
            ] as const).map((item, idx) => (
              <TouchableOpacity
                key={idx}
                style={[s.statCard, { backgroundColor: item.bg }]}
                onPress={item.onPress}
                activeOpacity={0.8}
              >
                <Ionicons name={item.icon as any} size={20} color={item.color} />
                <Text style={[s.statNum, { color: item.color }]}>{item.value ?? 0}</Text>
                <Text style={s.statLbl}>{item.label}</Text>
                <Text style={s.statSub}>{item.sub}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* ── Rating strip ── */}
          {stats.totalRatings > 0 && (
            <View style={s.ratingStrip}>
              <Ionicons name="star" size={15} color={C.accent} />
              <Text style={s.ratingStripText}>
                {(stats.avgRating ?? 0).toFixed(1)} avg rating from {stats.totalRatings ?? 0} review{(stats.totalRatings ?? 0) !== 1 ? 's' : ''}
              </Text>
            </View>
          )}

          {/* ✅ Active Emergency Alerts Section (with Manage button) */}
          {emergencyAlerts.length > 0 && (
            <View style={s.section}>
              <View style={s.sectionHeaderRow}>
                <Text style={s.sectionTitle}>🚨 Active Emergency Alerts</Text>
                <Text style={s.sectionCount}>{emergencyAlerts.length} active</Text>
              </View>
              {emergencyAlerts.map((alert: any) => (
                <View key={alert.id} style={s.alertCard}>
                  <View style={s.alertHeader}>
                    <Ionicons name="warning" size={18} color="#D32F2F" />
                    <Text style={s.alertTitle} numberOfLines={2}>{alert.title}</Text>
                  </View>
                  <Text style={s.alertDesc}>{alert.description}</Text>
                  <Text style={s.alertMeta}>
                    Created: {alert.createdAt?.toDate().toLocaleString()} | Expires: {alert.expiresAt?.toDate().toLocaleString()}
                  </Text>

                  {/* Row of action buttons */}
                  <View style={s.alertActions}>
                    <TouchableOpacity
                      style={s.cancelAlertBtn}
                      onPress={() => handleCancelAlert(alert.id)}
                    >
                      <Text style={s.cancelAlertBtnText}>Cancel Alert</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={s.manageBtn}
                      onPress={() => {
                        setSelectedOpportunity({
                          id: alert.id,
                          title: alert.title,
                          status: 'active',
                        });
                      }}
                    >
                      <Ionicons name="people-outline" size={14} color={C.white} />
                      <Text style={s.manageBtnText}>Manage</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </View>
          )}

          {/* ── Active Opportunities horizontal scroll ── */}
          {activeOpps.length > 0 && (
            <View style={s.section}>
              <View style={s.sectionHeaderRow}>
                <Text style={s.sectionTitle}>✨ Active Opportunities</Text>
                <Text style={s.sectionCount}>{activeOpps.length} live</Text>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {activeOpps.slice(0, 5).map((item: any, idx: number) => (
                  <TouchableOpacity
                    key={item.id}
                    style={s.featuredCard}
                    onPress={() => setSelectedOpportunity(item)}
                    activeOpacity={0.9}
                  >
                    <Image
                      source={{ uri: getCategoryImageUrl(item.category || 'Community Development', idx) }}
                      style={s.featuredImg}
                    />
                    <LinearGradient colors={['transparent', 'rgba(0,0,0,0.75)']} style={s.featuredGrad}>
                      <Text style={s.featuredTitle} numberOfLines={1}>{item.title}</Text>
                      <View style={s.featuredFooter}>
                        <Text style={s.featuredSub}>📍 {item.location?.city}</Text>
                        <View style={s.spotsBadge}>
                          <Ionicons name="people" size={11} color={C.white} />
                          <Text style={s.spotsText}>{item.spotsFilled || 0}/{item.capacity || '∞'}</Text>
                        </View>
                      </View>
                    </LinearGradient>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          )}

          {/* ── All Opportunities List ── */}
          <View style={s.section}>
            <Text style={s.sectionTitle}>All Opportunities</Text>
            {loading ? (
              <ActivityIndicator size="large" color={C.mid} style={{ marginTop: 20 }} />
            ) : opportunities.length === 0 ? (
              <View style={s.emptyState}>
                <Ionicons name="briefcase-outline" size={56} color="#ccc" />
                <Text style={s.emptyText}>No opportunities yet.</Text>
                <Text style={s.emptySub}>Tap the + button to create one.</Text>
              </View>
            ) : (
              opportunities.map((item: any) => {
                const sc = statusConfig[item.status] || {
                  color: C.muted, bg: '#f0f0f0', label: item.status?.toUpperCase(),
                };
                const fillPct = item.capacity
                  ? Math.min((item.spotsFilled || 0) / item.capacity, 1) * 100
                  : 0;
                return (
                  <View key={item.id} style={s.oppCard}>
                    <View style={[s.cardAccent, { backgroundColor: sc.color }]} />
                    <View style={s.cardBody}>
                      <View style={s.cardTopRow}>
                        <Text style={s.cardTitle} numberOfLines={2}>{item.title}</Text>
                        <View style={[s.statusPill, { backgroundColor: sc.bg }]}>
                          <Text style={[s.statusPillText, { color: sc.color }]}>{sc.label}</Text>
                        </View>
                      </View>
                      <View style={s.cardMetaRow}>
                        <View style={s.metaChip}>
                          <Ionicons name="location-outline" size={12} color={C.mid} />
                          <Text style={s.metaChipText}>
                            {item.location?.city}, {item.location?.province}
                          </Text>
                        </View>
                        {item.startDateTime?.toDate && (
                          <View style={s.metaChip}>
                            <Ionicons name="calendar-outline" size={12} color={C.blue} />
                            <Text style={s.metaChipText}>
                              {item.startDateTime.toDate().toLocaleDateString()}
                            </Text>
                          </View>
                        )}
                      </View>
                      {!!item.capacity && (
                        <View style={s.capacityRow}>
                          <View style={s.capacityTrack}>
                            <View
                              style={[
                                s.capacityFill,
                                {
                                  width: `${fillPct}%`,
                                  backgroundColor: fillPct >= 90 ? C.red : C.mid,
                                },
                              ]}
                            />
                          </View>
                          <Text style={s.capacityLabel}>{item.spotsFilled || 0}/{item.capacity}</Text>
                        </View>
                      )}
                      <View style={s.cardActions}>
                        {item.status === 'active' && (
                          <>
                            <ActionBtn
                              icon="checkmark-circle-outline"
                              color={C.blue} bg={C.blueSoft}
                              onPress={() => handleUpdateStatus(item, 'completed')}
                              label="Complete"
                            />
                            <ActionBtn
                              icon="close-circle-outline"
                              color={C.red} bg={C.redSoft}
                              onPress={() => handleUpdateStatus(item, 'cancelled')}
                              label="Cancel"
                            />
                          </>
                        )}
                        {(item.status === 'completed' || item.status === 'cancelled') && (
                          <ActionBtn
                            icon="refresh-circle-outline"
                            color={C.mid} bg="#EEF6EF"
                            onPress={() => handleUpdateStatus(item, 'active')}
                            label="Reactivate"
                          />
                        )}
                        <ActionBtn
                          icon="pencil-outline"
                          color={C.teal} bg={C.tealSoft}
                          onPress={() => setEditingOpportunity(item)}
                          label="Edit"
                        />
                        <ActionBtn
                          icon="trash-outline"
                          color={C.red} bg={C.redSoft}
                          onPress={() => handleDeleteOpportunity(item)}
                          label="Delete"
                        />
                        <TouchableOpacity
                          style={s.manageBtn}
                          onPress={() => setSelectedOpportunity(item)}
                        >
                          <Ionicons name="people-outline" size={14} color={C.white} />
                          <Text style={s.manageBtnText}>Manage</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  </View>
                );
              })
            )}
          </View>

          <View style={{ height: 100 }} />
        </ScrollView>

        {/* ── FAB ── */}
        <TouchableOpacity style={s.fab} onPress={() => setShowCreate(true)} activeOpacity={0.9}>
          <LinearGradient
            colors={PT.buttonGradient}
            style={s.fabGrad}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
          >
            <Ionicons name="add" size={32} color={C.white} />
          </LinearGradient>
        </TouchableOpacity>

        {/* ── Modals ── */}
        <Modal
          visible={showNotificationsModal}
          animationType="slide"
          onRequestClose={() => setShowNotificationsModal(false)}
        >
          <NotificationsScreen onClose={() => setShowNotificationsModal(false)} />
        </Modal>

        <Modal visible={showCommunity} animationType="slide">
          <CommunityScreen
            onClose={() => setShowCommunity(false)}
            onStartChat={handleCommunityChat}
          />
        </Modal>

        <Modal visible={showProfile} animationType="slide">
          <OrganizationProfileScreen onClose={() => setShowProfile(false)} />
        </Modal>

        <Modal visible={showChats} animationType="slide">
          <ChatListScreen
            onClose={() => setShowChats(false)}
            onSelectChat={(chatId, otherUserName, opportunityTitle) => {
              setShowChats(false);
              setSelectedChat({ chatId, otherUserName, opportunityTitle });
            }}
          />
        </Modal>

        <Modal visible={selectedChat !== null} animationType="slide">
          {selectedChat && (
            <ChatDetailScreen
              chatId={selectedChat.chatId}
              otherUserName={selectedChat.otherUserName}
              opportunityTitle={selectedChat.opportunityTitle}
              onClose={() => setSelectedChat(null)}
            />
          )}
        </Modal>

        <Modal visible={selectedOpportunity !== null} animationType="slide">
          {selectedOpportunity && (
            <ManageApplicationsScreen
              opportunityId={selectedOpportunity.id}
              opportunityTitle={selectedOpportunity.title}
              opportunityStatus={selectedOpportunity.status}
              onClose={() => { setSelectedOpportunity(null); fetchData(); fetchEmergencyAlerts(); }}
              onViewVolunteer={(volunteerId: string) => {
                setSelectedVolunteerId(volunteerId);
                setShowVolunteerProfile(true);
              }}
            />
          )}
        </Modal>

        <Modal visible={filteredApplicationsView !== null} animationType="slide">
          {filteredApplicationsView && (
            <ManageApplicationsScreen
              opportunityId={filteredApplicationsView.oppId}
              opportunityTitle={filteredApplicationsView.oppTitle}
              opportunityStatus="active"
              onClose={() => setFilteredApplicationsView(null)}
              initialFilter={filteredApplicationsView.filterStatus}
              onViewVolunteer={(volunteerId: string) => {
                setSelectedVolunteerId(volunteerId);
                setShowVolunteerProfile(true);
              }}
            />
          )}
        </Modal>

        <Modal visible={opportunityPickerVisible} animationType="slide" transparent>
          <View style={s.modalOverlay}>
            <View style={s.pickerContainer}>
              <Text style={s.pickerTitle}>Select Opportunity</Text>
              <Text style={s.pickerSubtitle}>Choose which opportunity's applications to view</Text>
              <FlatList
                data={activeOpps}
                keyExtractor={item => item.id}
                renderItem={({ item }) => (
                  <TouchableOpacity
                    style={s.pickerItem}
                    onPress={() => handleSelectOpportunityForApplications(item)}
                  >
                    <Text style={s.pickerItemTitle}>{item.title}</Text>
                    <Text style={s.pickerItemSub}>
                      {item.spotsFilled || 0} / {item.capacity || '∞'} spots filled
                    </Text>
                  </TouchableOpacity>
                )}
                ItemSeparatorComponent={() => <View style={s.separator} />}
                ListEmptyComponent={
                  <Text style={s.emptyPickerText}>No active opportunities available.</Text>
                }
              />
              <TouchableOpacity
                style={s.pickerCancelButton}
                onPress={() => setOpportunityPickerVisible(false)}
              >
                <Text style={s.pickerCancelText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        <Modal
          visible={showVolunteerProfile}
          animationType="slide"
          onRequestClose={() => setShowVolunteerProfile(false)}
        >
          {selectedVolunteerId && (
            <VolunteerProfileView
              volunteerId={selectedVolunteerId}
              onClose={() => setShowVolunteerProfile(false)}
              onStartChat={(volunteerId: string, volunteerName: string) => {
                startChatWithUser(volunteerId, volunteerName);
              }}
            />
          )}
        </Modal>

        {/* Community Heatmap Modal */}
        <Modal visible={showHeatmap} animationType="slide">
          <CommunityHeatmapScreen onClose={() => setShowHeatmap(false)} />
        </Modal>

        {/* Emergency Alert Modal */}
        <Modal visible={showEmergencyAlert} animationType="slide">
          <CreateEmergencyAlertScreen onClose={() => { setShowEmergencyAlert(false); fetchEmergencyAlerts(); }} />
        </Modal>

        {/* ✅ Resource Upload Modal */}
        <Modal visible={showResourceUpload} animationType="slide">
          <UploadResourceScreen onClose={() => setShowResourceUpload(false)} />
        </Modal>

        {/* ✅ Analytics Modal */}
        <Modal visible={showAnalytics} animationType="slide">
          <OrganizationAnalyticsScreen onClose={() => setShowAnalytics(false)} />
        </Modal>
      </View>
    </ImageBackground>
  );
}

// ── Action Button ─────────────────────────────────────────────────────────────
function ActionBtn({
  icon, color, bg, onPress, label,
}: {
  icon: string; color: string; bg: string; onPress: () => void; label: string;
}) {
  return (
    <TouchableOpacity style={[s.actionBtn, { backgroundColor: bg }]} onPress={onPress} activeOpacity={0.85}>
      <Ionicons name={icon as any} size={17} color={color} />
      <Text style={[s.actionBtnText, { color }]}>{label}</Text>
    </TouchableOpacity>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  bgImage:      { flex: 1 },
  bgImageStyle: { opacity: 0.11 },
  bgOverlay:    { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(6,46,28,0.94)' },
  root:         { flex: 1, backgroundColor: 'transparent' },

  header: {
    paddingTop: Platform.OS === 'ios' ? 58 : 48,
    paddingBottom: 24,
    paddingHorizontal: 22,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    shadowColor: C.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.28,
    shadowRadius: 12,
    elevation: 8,
  },
  headerTitle:   { fontSize: 26, fontWeight: '900', color: C.white, letterSpacing: 0 },
  headerSub:     { fontSize: 13, color: 'rgba(255,255,255,0.8)', marginTop: 2 },
  headerActionsScroll: {
    alignItems: 'center',
    gap: 10,
  },
  headerIconBtn: {
    width: 38, height: 38, borderRadius: 19,
    backgroundColor: 'rgba(255,254,250,0.96)',
    justifyContent: 'center', alignItems: 'center',
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1, shadowRadius: 4, elevation: 3,
    marginLeft: 10,
  },

  notificationIcon: { marginRight: 10, padding: 4 },
  notifBadge: {
    position: 'absolute', top: -4, right: -6,
    backgroundColor: '#D32F2F', borderRadius: 10,
    minWidth: 18, height: 18,
    justifyContent: 'center', alignItems: 'center', paddingHorizontal: 4,
  },
  notifBadgeText: { color: '#fff', fontSize: 10, fontWeight: 'bold' },

  content: { paddingHorizontal: 16, paddingTop: 16 },

  statsRow: { flexDirection: 'row', gap: 6, marginBottom: 6 },
  statCard: {
    flex: 1, alignItems: 'center', paddingVertical: 12,
    borderRadius: 18,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06, shadowRadius: 6, elevation: 2,
  },
  statNum: { fontSize: 18, fontWeight: '800', marginTop: 4 },
  statLbl: { fontSize: 9, color: C.muted, marginTop: 1, fontWeight: '700', textAlign: 'center', textTransform: 'uppercase' },
  statSub: { fontSize: 8, color: C.muted, marginTop: 1, textAlign: 'center' },

  ratingStrip: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: PT.goldSoft, borderRadius: 12,
    paddingHorizontal: 14, paddingVertical: 8,
    marginBottom: 4,
  },
  ratingStripText: { fontSize: 13, color: '#795548', fontWeight: '600' },

  section:          { marginTop: 20 },
  sectionHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 12 },
  sectionTitle:     { fontSize: 18, fontWeight: '900', color: C.text },
  sectionCount:     { fontSize: 13, color: PT.emerald, fontWeight: '700' },

  // ✅ Emergency alert cards
  alertCard: {
    backgroundColor: '#FFF3E0',
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    borderLeftWidth: 4,
    borderLeftColor: '#D32F2F',
  },
  alertHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  alertTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: C.text,
    marginLeft: 8,
    flex: 1,
  },
  alertDesc: {
    fontSize: 13,
    color: C.sub,
    marginBottom: 8,
  },
  alertMeta: {
    fontSize: 11,
    color: C.muted,
    marginBottom: 10,
  },
  alertActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  cancelAlertBtn: {
    backgroundColor: '#D32F2F',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 18,
    marginRight: 10,
  },
  cancelAlertBtnText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '700',
  },

  featuredCard: {
    width: 220, height: 138, marginRight: 14,
    borderRadius: 22, overflow: 'hidden',
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12, shadowRadius: 10, elevation: 5,
  },
  featuredImg:    { width: '100%', height: '100%', position: 'absolute' },
  featuredGrad:   { padding: 14, justifyContent: 'flex-end', flex: 1 },
  featuredTitle:  { fontSize: 15, fontWeight: '700', color: C.white, marginBottom: 6 },
  featuredFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  featuredSub:    { fontSize: 12, color: 'rgba(255,255,255,0.9)' },
  spotsBadge: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.25)',
    paddingHorizontal: 8, paddingVertical: 3,
    borderRadius: 20, gap: 4,
  },
  spotsText: { fontSize: 11, color: C.white, fontWeight: '700' },

  oppCard: {
    flexDirection: 'row',
    backgroundColor: C.card,
    borderRadius: 20,
    marginBottom: 14,
    shadowColor: '#000', shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.07, shadowRadius: 10, elevation: 3,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: PT.border,
  },
  cardAccent: { width: 6, borderTopLeftRadius: 20, borderBottomLeftRadius: 20 },
  cardBody:   { flex: 1, padding: 14 },
  cardTopRow: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'flex-start', marginBottom: 8,
  },
  cardTitle:      { fontSize: 16, fontWeight: '800', color: C.text, flex: 1, marginRight: 8, lineHeight: 22 },
  statusPill:     { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  statusPillText: { fontSize: 11, fontWeight: '800' },

  cardMetaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  metaChip: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: '#DDEEDB', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 20,
  },
  metaChipText: { fontSize: 12, color: C.sub, fontWeight: '500' },

  capacityRow:   { flexDirection: 'row', alignItems: 'center', marginBottom: 12, gap: 10 },
  capacityTrack: { flex: 1, height: 6, backgroundColor: '#e0e0e0', borderRadius: 3, overflow: 'hidden' },
  capacityFill:  { height: '100%', borderRadius: 3 },
  capacityLabel: { fontSize: 12, color: C.muted, fontWeight: '600', minWidth: 40, textAlign: 'right' },

  cardActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  actionBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: 10, paddingVertical: 7, borderRadius: 14,
  },
  actionBtnText: { fontSize: 12, fontWeight: '700' },
  manageBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    backgroundColor: C.primary,
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 14,
    shadowColor: C.mid, shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25, shadowRadius: 4, elevation: 3,
  },
  manageBtnText: { color: C.white, fontWeight: '700', fontSize: 13 },

  emptyState: { alignItems: 'center', paddingTop: 40, paddingBottom: 20 },
  emptyText:  { fontSize: 18, fontWeight: '700', color: '#aaa', marginTop: 14 },
  emptySub:   { fontSize: 14, color: '#ccc', marginTop: 4 },

  fab: {
    position: 'absolute', bottom: 28, right: 24,
    width: 64, height: 64, borderRadius: 32,
    shadowColor: C.primary, shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35, shadowRadius: 10, elevation: 8,
  },
  fabGrad: { width: 64, height: 64, borderRadius: 32, justifyContent: 'center', alignItems: 'center' },

  modalOverlay: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center', alignItems: 'center', padding: 20,
  },
  pickerContainer: {
    backgroundColor: C.white, borderRadius: 22,
    width: '100%', maxHeight: '80%', padding: 20,
    shadowColor: '#000', shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.2, shadowRadius: 20, elevation: 10,
  },
  pickerTitle:        { fontSize: 20, fontWeight: '800', color: C.text, marginBottom: 4 },
  pickerSubtitle:     { fontSize: 14, color: C.sub, marginBottom: 16 },
  pickerItem:         { paddingVertical: 14, paddingHorizontal: 4 },
  pickerItemTitle:    { fontSize: 16, fontWeight: '600', color: C.text, marginBottom: 4 },
  pickerItemSub:      { fontSize: 13, color: C.muted },
  separator:          { height: 1, backgroundColor: '#f0f0f0' },
  pickerCancelButton: { marginTop: 16, paddingVertical: 12, alignItems: 'center', borderRadius: 14, backgroundColor: '#DDEEDB' },
  pickerCancelText:   { fontSize: 16, fontWeight: '600', color: C.muted },
  emptyPickerText:    { textAlign: 'center', padding: 20, color: C.muted },
});
