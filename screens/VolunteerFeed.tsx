// screens/VolunteerFeed.tsx
import React, { useState, useCallback, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Modal,
  TextInput,
  ScrollView,
  Switch,
  Alert,
  Image,
  Platform,
  ImageBackground,
  Linking, // ✅ added for opening meeting links
} from 'react-native';
import {
  collection,
  query,
  where,
  getDocs,
  doc,
  getDoc,
  setDoc,
  deleteDoc,
  orderBy,
  serverTimestamp,
  onSnapshot,
  updateDoc,
  Timestamp,
} from 'firebase/firestore';
import { signOut } from 'firebase/auth';
import { auth, db } from '../firebaseConfig';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import * as Notifications from 'expo-notifications';
import ChatListScreen from './ChatListScreen';
import ChatDetailScreen from './ChatDetailScreen';
import CommunityScreen from './CommunityScreen';
import LeaderboardScreen from './LeaderboardScreen';
import AIExplanationScreen from './AIExplanationScreen';
import EventOccurrencesScreen from './EventOccurrencesScreen';
import RatingModal from '../components/RatingModal';
import OrganizationProfileView from './OrganizationProfileView';
import TeamsScreen from './TeamsScreen';
import TeamChatScreen from './TeamChatScreen';
import NotificationsScreen from './NotificationsScreen';
import LiveMapScreen from './LiveMapScreen';
import { addNotification } from '../utils/notifications';
import { getCategoryImageUrl } from './ImageMapping';
import VibeOnboarding from './VibeOnboarding';
import CommunityHeatmapScreen from './CommunityHeatmapScreen';
import EmergencyAlertWatcher from '../components/EmergencyAlertWatcher';
import ResourceHubScreen from './ResourceHubScreen';
import ReportOrganizationScreen from './ReportOrganizationScreen';
import { premiumTheme as PT } from '../utils/theme';
import { readAdminSettings } from '../utils/adminSettings';

// ==================== AI Matching Algorithm ====================
function calculateMatchScore(volunteer: any, opportunity: any): number {
  let score = 0;
  let totalWeight = 0;

  if (volunteer.vibes && volunteer.vibes.length > 0 && opportunity.vibeTags?.length > 0) {
    const matchedVibes = volunteer.vibes.filter((vibe: string) =>
      opportunity.vibeTags.some((ot: string) => ot.toLowerCase() === vibe.toLowerCase())
    ).length;
    const vibeMatchPercent = matchedVibes / volunteer.vibes.length;
    score += vibeMatchPercent * 40;
    totalWeight += 40;
  } else if (volunteer.vibes && volunteer.vibes.length > 0 && !opportunity.vibeTags) {
    totalWeight += 40;
  }

  if (volunteer.interests && opportunity.category) {
    if (volunteer.interests.includes(opportunity.category)) score += 30;
    totalWeight += 30;
  } else {
    totalWeight += 30;
  }

  if (volunteer.skills && opportunity.requiredSkills?.length > 0) {
    const matching = volunteer.skills.filter((skill: string) =>
      opportunity.requiredSkills.includes(skill)
    ).length;
    const skillMatchPercent = matching / opportunity.requiredSkills.length;
    score += skillMatchPercent * 20;
    totalWeight += 20;
  } else {
    totalWeight += 20;
  }

  let locationScore = 0;
  if (volunteer.location && opportunity.location) {
    const sameCity =
      volunteer.location.city?.toLowerCase() === opportunity.location.city?.toLowerCase();
    const sameProvince =
      volunteer.location.province?.toLowerCase() === opportunity.location.province?.toLowerCase();
    if (sameCity) locationScore = 10;
    else if (sameProvince) locationScore = 5;
  }
  score += locationScore;
  totalWeight += 10;

  const finalScore = totalWeight === 100 ? score : (score / totalWeight) * 100;
  return Math.min(Math.round(finalScore), 100);
}

// ==================== Auto-close past opportunities ====================
const autoClosePastOpportunities = async () => {
  try {
    const settings = await readAdminSettings();
    if (!settings.autoExpireOpportunities) return;

    const now = new Date();
    const q = query(collection(db, 'opportunities'), where('status', '==', 'active'));
    const snap = await getDocs(q);
    const updates: Promise<void>[] = [];
    snap.docs.forEach((docSnap) => {
      const data = docSnap.data();
      if (data.endDateTime && data.endDateTime.toDate() < now) {
        updates.push(
          updateDoc(doc(db, 'opportunities', docSnap.id), {
            status: 'completed',
            updatedAt: Timestamp.now(),
          })
        );
      }
    });
    if (updates.length > 0) await Promise.all(updates);
  } catch (e) {
    console.warn('Auto-close error:', e);
  }
};

// ==================== Filter Options ====================
const INTEREST_OPTIONS = [
  'All',
  'Education',
  'Environment',
  'Health',
  'Animal Welfare',
  'Community Development',
  'Arts & Culture',
  'Elderly Care',
  'Youth Programs',
  'Disaster Relief',
  'Hunger & Food Security',
];

const DATE_FILTERS = [
  { label: 'All Time', value: 'all' },
  { label: 'This Week', value: 'week' },
  { label: 'This Month', value: 'month' },
];

// ==================== Action button definitions ====================
const ACTION_BUTTONS = [
  { key: 'chats',       icon: 'chatbubbles',   label: 'Chats',       color: PT.sapphire, bg: PT.sapphireSoft },
  { key: 'teams',       icon: 'people-circle', label: 'Teams',       color: PT.violet, bg: PT.violetSoft },
  { key: 'nearme',      icon: 'map',           label: 'Near Me',     color: '#B98222', bg: PT.goldSoft },
  { key: 'heatmap',     icon: 'map-outline',   label: 'Heatmap',     color: PT.teal, bg: PT.tealSoft },
  { key: 'community',   icon: 'people',        label: 'Community',   color: PT.teal, bg: PT.tealSoft },
  { key: 'leaderboard', icon: 'trophy',        label: 'Board',       color: '#B98222', bg: PT.goldSoft },
  { key: 'myapps',      icon: 'document-text', label: 'My Apps',     color: PT.emerald, bg: PT.canvas2 },
  { key: 'resources',   icon: 'folder-open',   label: 'Resources',   color: PT.sapphire, bg: PT.sapphireSoft },
  { key: 'logout',      icon: 'log-out',       label: 'Logout',      color: PT.coral, bg: PT.coralSoft },
];

// ==================== OPPORTUNITY DETAIL SCREEN ====================
function OpportunityDetailScreen({
  opportunity,
  onClose,
  onApplySuccess,
  isSaved,
  onToggleSave,
  onStartChat,
  onStartChatWithOrg,
  volunteerSkills,
}: any) {
  const [loading, setLoading] = useState(false);
  const [applicationStatus, setApplicationStatus] = useState<string | null>(null);
  const [showAIExplanation, setShowAIExplanation] = useState(false);
  const [showOccurrencesLocal, setShowOccurrencesLocal] = useState(false);
  const [showOrgProfile, setShowOrgProfile] = useState(false);
  const [showReminderPicker, setShowReminderPicker] = useState(false);
  const [showAbsenceModal, setShowAbsenceModal] = useState(false);
  const [absenceReason, setAbsenceReason] = useState('');
  const [absenceData, setAbsenceData] = useState<any>(null);
  const [showReportScreen, setShowReportScreen] = useState(false);

  React.useEffect(() => {
    const checkApplication = async () => {
      if (!auth.currentUser) return;
      try {
        const appDoc = await getDoc(
          doc(db, 'applications', `${auth.currentUser.uid}_${opportunity.id}`)
        );
        if (appDoc.exists()) {
          setApplicationStatus(appDoc.data().status);
          setAbsenceData(appDoc.data().absence || null);
        } else {
          setApplicationStatus(null);
          setAbsenceData(null);
        }
      } catch (error) {}
    };
    checkApplication();
  }, [opportunity.id]);

  const handleApply = async () => {
    if (!auth.currentUser) return;
    setLoading(true);
    try {
      const applicationId = `${auth.currentUser.uid}_${opportunity.id}`;
      const applicationRef = doc(db, 'applications', applicationId);
      const userDoc = await getDoc(doc(db, 'users', auth.currentUser.uid));
      const volunteer = userDoc.data();
      await setDoc(applicationRef, {
        volunteerId: auth.currentUser.uid,
        volunteerName: volunteer?.displayName || 'Volunteer',
        opportunityId: opportunity.id,
        opportunityTitle: opportunity.title,
        organizationId: opportunity.organizationId,
        organizationName: opportunity.organizationName,
        status: 'pending',
        appliedAt: new Date(),
      });
      setApplicationStatus('pending');
      Alert.alert('✅ Success', 'Application submitted successfully!');
      if (onApplySuccess) onApplySuccess();
    } catch (error: any) {
      Alert.alert('❌ Error', error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleAbsence = async () => {
    if (!auth.currentUser) return;
    try {
      const appRef = doc(
        db,
        'applications',
        `${auth.currentUser.uid}_${opportunity.id}`
      );
      await updateDoc(appRef, {
        absence: {
          reportedAt: new Date(),
          reason: absenceReason.trim() || 'No reason provided',
        },
      });
      setAbsenceReason('');
      setShowAbsenceModal(false);
      const appDoc = await getDoc(appRef);
      if (appDoc.exists()) setAbsenceData(appDoc.data().absence || null);
      Alert.alert('Absence Reported', 'Your absence has been noted.');
    } catch (error: any) {
      Alert.alert('Error', error.message);
    }
  };

  const handleSetReminder = async (minutesBefore: number) => {
    const eventDate = opportunity.startDateTime.toDate();
    const now = new Date();
    const triggerDate = new Date(eventDate.getTime() - minutesBefore * 60 * 1000);
    if (triggerDate <= now) {
      Alert.alert('Cannot set reminder', 'The event is too soon for that lead time.');
      return;
    }
    await Notifications.scheduleNotificationAsync({
      content: {
        title: '⏰ Event Reminder',
        body: `${opportunity.title} starts in ${
          minutesBefore >= 60 ? `${minutesBefore / 60} hour(s)` : `${minutesBefore} minute(s)`
        }!`,
        data: { opportunityId: opportunity.id },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: triggerDate,
      },
    });
    setShowReminderPicker(false);
    Alert.alert(
      '✅ Reminder Set',
      `You will be notified ${minutesBefore} minute(s) before the event.`
    );
  };

  const getStatusDisplay = () => {
    switch (applicationStatus) {
      case 'pending':   return { text: '⏳ Pending Review', color: '#FFA000', bgColor: '#FFF3E0' };
      case 'approved':  return { text: '✅ Approved',       color: '#1F7A4D', bgColor: '#EEF6EF' };
      case 'attended':  return { text: '🎉 Attended',       color: '#1976D2', bgColor: '#E3F2FD' };
      case 'completed': return { text: '🏆 Completed',      color: '#1976D2', bgColor: '#E3F2FD' };
      case 'rejected':  return { text: '❌ Not Selected',   color: '#d32f2f', bgColor: '#FFEBEE' };
      case 'noshow':    return { text: '⚠️ No-Show',        color: '#FF5722', bgColor: '#FBE9E7' };
      default:          return null;
    }
  };

  const statusInfo = getStatusDisplay();
  const matchingSkills = (volunteerSkills || []).filter((skill: string) =>
    opportunity.requiredSkills?.includes(skill)
  );

  // ✅ Join meeting link handler
  const handleJoinMeeting = () => {
    if (opportunity.meetingLink) {
      Linking.openURL(opportunity.meetingLink).catch(() =>
        Alert.alert('Error', 'Could not open the meeting link.')
      );
    } else {
      Alert.alert('No meeting link', 'The organisation has not provided a meeting link for this opportunity.');
    }
  };

  // ✅ Determine if volunteer can see the meeting button
  const canJoinMeeting = opportunity.location?.isRemote === true &&
                         opportunity.meetingLink &&
                         (applicationStatus === 'approved' || applicationStatus === 'attended');

  return (
    <LinearGradient
      colors={['#0A3D1F', '#081411', '#1F7A4D', '#1F7A4D']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={detailStyles.container}
    >
      {/* ── Hero Header ── */}
      <View style={detailStyles.heroWrapper}>
        <Image
          source={{ uri: getCategoryImageUrl(opportunity.category || 'Community Development', 0) }}
          style={detailStyles.heroImage}
        />
        <LinearGradient
          colors={['rgba(0,0,0,0.05)', 'rgba(20,60,20,0.82)']}
          style={detailStyles.heroGradient}
        />
        <View style={detailStyles.heroActions}>
          <TouchableOpacity onPress={onClose} style={detailStyles.heroBtn}>
            <Ionicons name="arrow-back" size={22} color="#fff" />
          </TouchableOpacity>
          <TouchableOpacity onPress={onToggleSave} style={detailStyles.heroBtn}>
            <Ionicons
              name={isSaved ? 'heart' : 'heart-outline'}
              size={22}
              color={isSaved ? '#FF5252' : '#fff'}
            />
          </TouchableOpacity>
        </View>
        <View style={detailStyles.heroContent}>
          {opportunity.category ? (
            <View style={detailStyles.categoryPill}>
              <Text style={detailStyles.categoryPillText}>{opportunity.category}</Text>
            </View>
          ) : null}
          <Text style={detailStyles.heroTitle}>{opportunity.title}</Text>
          <TouchableOpacity onPress={() => setShowOrgProfile(true)} activeOpacity={0.8}>
            <View style={detailStyles.orgRow}>
              <View style={detailStyles.orgDot} />
              <Text style={detailStyles.heroOrg}>{opportunity.organizationName}</Text>
              <Ionicons
                name="chevron-forward"
                size={14}
                color="rgba(255,255,255,0.75)"
                style={{ marginLeft: 2 }}
              />
            </View>
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        style={detailStyles.scroll}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 48 }}
      >
        {/* ── Status Banner ── */}
        {statusInfo && (
          <View style={[detailStyles.statusBanner, { backgroundColor: statusInfo.bgColor }]}>
            <Text style={[detailStyles.statusBannerText, { color: statusInfo.color }]}>
              {statusInfo.text}
            </Text>
          </View>
        )}

        {/* ── Info Cards ── */}
        <View style={detailStyles.infoGrid}>
          <View style={detailStyles.infoTile}>
            <Ionicons name="location" size={18} color="#1F7A4D" />
            <Text style={detailStyles.infoTileLabel}>Location</Text>
            <Text style={detailStyles.infoTileValue} numberOfLines={2}>
              {opportunity.location?.city}, {opportunity.location?.province}
            </Text>
            {opportunity.location?.isRemote && (
              <View style={detailStyles.remotePill}>
                <Text style={detailStyles.remotePillText}>Remote ✓</Text>
              </View>
            )}
          </View>
          <View style={detailStyles.infoTile}>
            <Ionicons name="people" size={18} color="#1565C0" />
            <Text style={detailStyles.infoTileLabel}>Capacity</Text>
            <Text style={detailStyles.infoTileValue}>
              {opportunity.spotsFilled} / {opportunity.capacity || '∞'}
            </Text>
            <View style={detailStyles.capacityBarSmall}>
              <View
                style={[
                  detailStyles.capacityBarFill,
                  {
                    width: `${Math.min(
                      (opportunity.spotsFilled / (opportunity.capacity || 1)) * 100,
                      100
                    )}%`,
                  },
                ]}
              />
            </View>
          </View>
        </View>

        {/* ── Description ── */}
        <View style={detailStyles.card}>
          <View style={detailStyles.cardLabelRow}>
            <Ionicons name="document-text-outline" size={16} color="#1F7A4D" />
            <Text style={detailStyles.cardLabel}>About This Opportunity</Text>
          </View>
          <Text style={detailStyles.bodyText}>{opportunity.description}</Text>
        </View>

        {/* ── Address ── */}
        {opportunity.location?.address ? (
          <View style={detailStyles.card}>
            <View style={detailStyles.cardLabelRow}>
              <Ionicons name="navigate-outline" size={16} color="#1F7A4D" />
              <Text style={detailStyles.cardLabel}>Address</Text>
            </View>
            <Text style={detailStyles.bodyText}>{opportunity.location.address}</Text>
          </View>
        ) : null}

        {/* ── Date & Time ── */}
        <View style={detailStyles.card}>
          <View style={detailStyles.cardLabelRow}>
            <Ionicons name="calendar-outline" size={16} color="#1F7A4D" />
            <Text style={detailStyles.cardLabel}>Date &amp; Time</Text>
          </View>
          <View style={detailStyles.dateBlock}>
            <View style={detailStyles.dateItem}>
              <Text style={detailStyles.dateItemLabel}>START</Text>
              <Text style={detailStyles.dateItemValue}>
                {opportunity.startDateTime?.toDate().toLocaleString()}
              </Text>
            </View>
            <View style={detailStyles.dateDivider} />
            <View style={detailStyles.dateItem}>
              <Text style={detailStyles.dateItemLabel}>END</Text>
              <Text style={detailStyles.dateItemValue}>
                {opportunity.endDateTime?.toDate().toLocaleString()}
              </Text>
            </View>
          </View>
        </View>

        {/* ── Required Skills ── */}
        {opportunity.requiredSkills?.length > 0 && (
          <View style={detailStyles.card}>
            <View style={detailStyles.cardLabelRow}>
              <Ionicons name="star-outline" size={16} color="#1F7A4D" />
              <Text style={detailStyles.cardLabel}>Required Skills</Text>
            </View>
            <View style={detailStyles.skillsWrap}>
              {opportunity.requiredSkills.map((skill: string) => {
                const isMatch = matchingSkills.includes(skill);
                return (
                  <View
                    key={skill}
                    style={[detailStyles.skillChip, isMatch && detailStyles.skillChipMatch]}
                  >
                    {isMatch && (
                      <Ionicons
                        name="checkmark-circle"
                        size={13}
                        color="#1F7A4D"
                        style={{ marginRight: 4 }}
                      />
                    )}
                    <Text
                      style={[detailStyles.skillChipText, isMatch && detailStyles.skillChipTextMatch]}
                    >
                      {skill}
                    </Text>
                  </View>
                );
              })}
            </View>
            {matchingSkills.length > 0 && (
              <View style={detailStyles.matchInsight}>
                <Ionicons name="flash" size={14} color="#F57F17" />
                <Text style={detailStyles.matchInsightText}>
                  Your <Text style={{ fontWeight: '800' }}>{matchingSkills.join(', ')}</Text>{' '}
                  skill{matchingSkills.length > 1 ? 's are' : ' is'} a great match!
                </Text>
              </View>
            )}
          </View>
        )}

        {/* ✅ NEW: Video Call Section (only for remote & approved/attended) */}
        {canJoinMeeting && (
          <View style={detailStyles.card}>
            <View style={detailStyles.cardLabelRow}>
              <Ionicons name="videocam" size={16} color="#69F0AE" />
              <Text style={detailStyles.cardLabel}>Video Call</Text>
            </View>
            <TouchableOpacity
              style={detailStyles.meetingBtn}
              onPress={handleJoinMeeting}
              activeOpacity={0.85}
            >
              <LinearGradient
                colors={['#D9A441', '#081411']}
                style={detailStyles.meetingGradient}
              >
                <Ionicons name="videocam" size={20} color="#fff" />
                <Text style={detailStyles.meetingBtnText}>Join Meeting</Text>
                <Ionicons name="open-outline" size={16} color="#fff" style={{ opacity: 0.8 }} />
              </LinearGradient>
            </TouchableOpacity>
            <Text style={detailStyles.meetingHint}>
              Click the button to open the video call in your browser.
            </Text>
          </View>
        )}

        {/* ── Actions ── */}
        <View style={detailStyles.actionsBlock}>
          {/* Apply / Status */}
          {!applicationStatus ? (
            <TouchableOpacity
              style={detailStyles.applyBtn}
              onPress={handleApply}
              disabled={loading}
              activeOpacity={0.88}
            >
              <LinearGradient colors={['#D9A441', '#081411']} style={detailStyles.applyGrad}>
                {loading ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <>
                    <Ionicons name="checkmark-circle-outline" size={20} color="#fff" />
                    <Text style={detailStyles.applyBtnText}>Apply Now</Text>
                  </>
                )}
              </LinearGradient>
            </TouchableOpacity>
          ) : (
            <View style={[detailStyles.statusPill, { backgroundColor: statusInfo?.bgColor }]}>
              <Text style={[detailStyles.statusPillText, { color: statusInfo?.color }]}>
                {statusInfo?.text || '✓ Applied'}
              </Text>
            </View>
          )}

          {/* Can't Attend */}
          {applicationStatus === 'approved' &&
            !absenceData &&
            !opportunity.isRecurring &&
            (() => {
              const now = new Date();
              const start = opportunity.startDateTime?.toDate();
              if (start && start > now) {
                return (
                  <TouchableOpacity
                    style={detailStyles.purpleBtn}
                    onPress={() => setShowAbsenceModal(true)}
                  >
                    <Ionicons name={'calendar-remove-outline' as any} size={18} color="#fff" />
                    <Text style={detailStyles.purpleBtnText}>I Can't Attend</Text>
                  </TouchableOpacity>
                );
              }
              return null;
            })()}

          {absenceData && (
            <View style={detailStyles.absenceReportedRow}>
              <Ionicons name={'checkmark-done-circle-outline' as any} size={16} color="#6A1B9A" />
              <Text style={detailStyles.absenceReportedText}>Absence reported</Text>
            </View>
          )}

          {/* Message */}
          <TouchableOpacity style={detailStyles.outlineBtn} onPress={onStartChat} activeOpacity={0.85}>
            <Ionicons name="chatbubble-ellipses-outline" size={18} color="#1F7A4D" />
            <Text style={detailStyles.outlineBtnText}>Message Organisation</Text>
          </TouchableOpacity>

          {/* Report Organisation */}
          <TouchableOpacity
            style={detailStyles.reportBtn}
            onPress={() => setShowReportScreen(true)}
            activeOpacity={0.85}
          >
            <View style={detailStyles.reportBtnInner}>
              <View style={detailStyles.reportIconWrap}>
                <Ionicons name="flag" size={16} color="#fff" />
              </View>
              <Text style={detailStyles.reportBtnText}>Report Organisation</Text>
              <Ionicons name="chevron-forward" size={16} color="#C62828" />
            </View>
          </TouchableOpacity>

          {/* View Sessions */}
          {opportunity.isRecurring && (
            <TouchableOpacity
              style={detailStyles.ghostBtn}
              onPress={() => setShowOccurrencesLocal(true)}
            >
              <Ionicons name="calendar-outline" size={18} color="#1F7A4D" />
              <Text style={detailStyles.ghostBtnText}>View Sessions</Text>
            </TouchableOpacity>
          )}

          {/* Set Reminder */}
          {applicationStatus === 'approved' && (
            <TouchableOpacity
              style={detailStyles.ghostBtn}
              onPress={() => setShowReminderPicker(true)}
            >
              <Ionicons name="alarm-outline" size={18} color="#1F7A4D" />
              <Text style={detailStyles.ghostBtnText}>Set Reminder</Text>
            </TouchableOpacity>
          )}

          {/* AI Explain */}
          <TouchableOpacity
            style={detailStyles.aiBtn}
            onPress={() => setShowAIExplanation(true)}
          >
            <Ionicons name="bulb-outline" size={18} color="#F57F17" />
            <Text style={detailStyles.aiBtnText}>Explain with AI</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* ── Reminder Picker Modal ── */}
      <Modal visible={showReminderPicker} transparent animationType="fade">
        <View style={detailStyles.sheet}>
          <View style={detailStyles.sheetCard}>
            <View style={detailStyles.sheetHandle} />
            <Text style={detailStyles.sheetTitle}>⏰ Remind me before</Text>
            {[
              { minutes: 180, label: '3 hours before', icon: 'time-outline' },
              { minutes: 120, label: '2 hours before', icon: 'time-outline' },
              { minutes: 30,  label: '30 minutes before', icon: 'notifications-outline' },
            ].map(({ minutes, label, icon }) => (
              <TouchableOpacity
                key={minutes}
                style={detailStyles.sheetOption}
                onPress={() => handleSetReminder(minutes)}
              >
                <Ionicons name={icon as any} size={18} color="#1F7A4D" />
                <Text style={detailStyles.sheetOptionText}>{label}</Text>
                <Ionicons name="chevron-forward" size={16} color="#bbb" />
              </TouchableOpacity>
            ))}
            <TouchableOpacity
              style={detailStyles.sheetCancelBtn}
              onPress={() => setShowReminderPicker(false)}
            >
              <Text style={detailStyles.sheetCancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ── Absence Modal ── */}
      <Modal visible={showAbsenceModal} transparent animationType="fade">
        <View style={detailStyles.sheet}>
          <View style={detailStyles.sheetCard}>
            <View style={detailStyles.sheetHandle} />
            <Text style={detailStyles.sheetTitle}>Report Absence</Text>
            <Text style={detailStyles.sheetSubtitle}>
              Why can't you attend? (optional)
            </Text>
            <TextInput
              style={detailStyles.absenceInput}
              placeholder="e.g. I have a scheduling conflict..."
              placeholderTextColor="#bbb"
              value={absenceReason}
              onChangeText={setAbsenceReason}
              multiline
              numberOfLines={3}
            />
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <TouchableOpacity
                style={[detailStyles.sheetCancelBtn, { flex: 1, marginTop: 0 }]}
                onPress={() => setShowAbsenceModal(false)}
              >
                <Text style={detailStyles.sheetCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[detailStyles.sheetOption, { flex: 1, justifyContent: 'center', backgroundColor: '#6A1B9A', borderRadius: 18 }]}
                onPress={handleAbsence}
              >
                <Text style={[detailStyles.sheetOptionText, { color: '#fff', fontWeight: '700' }]}>
                  Submit
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ── Sub-screens ── */}
      <Modal visible={showOrgProfile} animationType="slide">
        <OrganizationProfileView
          organizationId={opportunity.organizationId}
          onClose={() => setShowOrgProfile(false)}
          onStartChat={(orgId: string, orgName: string) => {
            setShowOrgProfile(false);
            if (onStartChatWithOrg) onStartChatWithOrg(orgId, orgName);
          }}
        />
      </Modal>

      <Modal visible={showOccurrencesLocal} animationType="slide">
        <EventOccurrencesScreen
          opportunity={opportunity}
          onClose={() => setShowOccurrencesLocal(false)}
        />
      </Modal>

      <Modal visible={showAIExplanation} animationType="slide">
        <AIExplanationScreen opportunity={opportunity} onClose={() => setShowAIExplanation(false)} />
      </Modal>

      <Modal visible={showReportScreen} animationType="slide">
        <ReportOrganizationScreen
          organizationId={opportunity.organizationId}
          organizationName={opportunity.organizationName}
          opportunityId={opportunity.id}
          opportunityTitle={opportunity.title}
          onClose={() => setShowReportScreen(false)}
        />
      </Modal>
    </LinearGradient>
  );
}

// ==================== My Applications Component ====================
function MyApplicationsScreen({ onClose }: { onClose: () => void }) {
  const [applications, setApplications] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showRatingModal, setShowRatingModal] = useState(false);
  const [selectedApp, setSelectedApp] = useState<any>(null);
  const [hasRatedMap, setHasRatedMap] = useState<Record<string, boolean>>({});

  useEffect(() => {
    fetchApplications();
  }, []);

  const checkExistingRatings = async (apps: any[]) => {
    if (!auth.currentUser) return;
    const map: Record<string, boolean> = {};
    for (const app of apps) {
      const ratingId = `${auth.currentUser.uid}_${app.opportunityId}`;
      const snap = await getDoc(doc(db, 'ratings', ratingId));
      map[app.id] = snap.exists();
    }
    setHasRatedMap(map);
  };

  const fetchApplications = async () => {
    if (!auth.currentUser) return;
    try {
      const q = query(
        collection(db, 'applications'),
        where('volunteerId', '==', auth.currentUser.uid),
        orderBy('appliedAt', 'desc')
      );
      const snapshot = await getDocs(q);
      const apps = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
      setApplications(apps);
      await checkExistingRatings(apps);
    } catch (error) {
      console.error('Error fetching applications:', error);
    } finally {
      setLoading(false);
    }
  };

  const STATUS_MAP: Record<string, { label: string; color: string; bg: string }> = {
    pending:   { label: 'Pending',   color: '#FFA000', bg: '#FFF3E0' },
    approved:  { label: 'Approved',  color: '#1F7A4D', bg: '#EEF6EF' },
    rejected:  { label: 'Rejected',  color: '#d32f2f', bg: '#FFEBEE' },
    attended:  { label: 'Attended',  color: '#1976D2', bg: '#E3F2FD' },
    completed: { label: 'Completed', color: '#1976D2', bg: '#E3F2FD' },
    noshow:    { label: 'No-Show',   color: '#FF5722', bg: '#FBE9E7' },
  };

  const renderApplication = ({ item }: { item: any }) => {
    const alreadyRated = hasRatedMap[item.id] === true;
    const s = STATUS_MAP[item.status] || { label: item.status, color: '#888', bg: '#f5f5f5' };

    return (
      <View style={appStyles.card}>
        <View style={[appStyles.cardStripe, { backgroundColor: s.color }]} />
        <View style={appStyles.cardBody}>
          <Text style={appStyles.cardTitle}>{item.opportunityTitle}</Text>
          <Text style={appStyles.cardOrg}>{item.organizationName}</Text>
          <View style={[appStyles.badge, { backgroundColor: s.bg }]}>
            <Text style={[appStyles.badgeText, { color: s.color }]}>{s.label}</Text>
          </View>
          <Text style={appStyles.cardDate}>
            Applied: {item.appliedAt?.toDate().toLocaleDateString()}
          </Text>
          {item.status === 'rejected' && item.rejectionReason && (
            <View style={appStyles.reasonBox}>
              <Text style={appStyles.reasonLabel}>Rejection Reason</Text>
              <Text style={appStyles.reasonText}>{item.rejectionReason}</Text>
            </View>
          )}
          {(item.status === 'attended' || item.status === 'completed') && !alreadyRated && (
            <TouchableOpacity
              style={appStyles.rateBtn}
              onPress={() => {
                setSelectedApp(item);
                setShowRatingModal(true);
              }}
            >
              <Text style={appStyles.rateBtnText}>⭐  Rate Organisation</Text>
            </TouchableOpacity>
          )}
          {alreadyRated && (
            <View style={appStyles.ratedBadge}>
              <Ionicons name="checkmark-circle" size={14} color="#1F7A4D" />
              <Text style={appStyles.ratedText}>Rated</Text>
            </View>
          )}
        </View>
      </View>
    );
  };

  if (loading)
    return (
      <View style={appStyles.center}>
        <ActivityIndicator size="large" color="#1F7A4D" />
      </View>
    );

  return (
    <View style={appStyles.container}>
      <LinearGradient colors={PT.headerGradient} style={appStyles.header}>
        <TouchableOpacity onPress={onClose} style={appStyles.backBtn}>
          <Ionicons name="arrow-back" size={22} color="#fff" />
        </TouchableOpacity>
        <Text style={appStyles.headerTitle}>My Applications</Text>
        <View style={{ width: 38 }} />
      </LinearGradient>

      <FlatList
        data={applications}
        keyExtractor={(item) => item.id}
        renderItem={renderApplication}
        contentContainerStyle={appStyles.listPad}
        ListEmptyComponent={
          <View style={appStyles.emptyWrap}>
            <Ionicons name="document-outline" size={56} color="#ccc" />
            <Text style={appStyles.emptyText}>No applications yet.</Text>
          </View>
        }
      />

      <RatingModal
        visible={showRatingModal}
        onClose={() => setShowRatingModal(false)}
        onSubmit={() => {
          setShowRatingModal(false);
          if (selectedApp)
            setHasRatedMap((prev) => ({ ...prev, [selectedApp.id]: true }));
        }}
        organizationId={selectedApp?.organizationId || ''}
        organizationName={selectedApp?.organizationName || ''}
        opportunityId={selectedApp?.opportunityId || ''}
      />
    </View>
  );
}

// ==================== Filter Modal Component ====================
function FilterModal({ visible, onClose, filters, setFilters }: any) {
  const [tempFilters, setTempFilters] = useState(filters);

  const applyFilters = () => {
    setFilters(tempFilters);
    onClose();
  };
  const resetFilters = () => {
    setTempFilters({
      category: 'All',
      city: '',
      dateRange: 'all',
      remoteOnly: false,
      showSaved: false,
      skillGapOnly: false,
    });
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <BlurView intensity={80} tint="dark" style={filterStyles.overlay}>
        <View style={filterStyles.container}>
          <View style={filterStyles.handle} />
          <View style={filterStyles.header}>
            <Text style={filterStyles.title}>Filter Opportunities</Text>
            <TouchableOpacity onPress={onClose} style={filterStyles.closeBtn}>
              <Ionicons name="close" size={20} color="#666" />
            </TouchableOpacity>
          </View>

          <ScrollView style={filterStyles.scroll} showsVerticalScrollIndicator={false}>
            <Text style={filterStyles.sectionLabel}>Category</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={filterStyles.chipRow}
            >
              {INTEREST_OPTIONS.map((cat) => (
                <TouchableOpacity
                  key={cat}
                  style={[
                    filterStyles.chip,
                    tempFilters.category === cat && filterStyles.chipActive,
                  ]}
                  onPress={() => setTempFilters({ ...tempFilters, category: cat })}
                >
                  <Text
                    style={[
                      filterStyles.chipText,
                      tempFilters.category === cat && filterStyles.chipTextActive,
                    ]}
                  >
                    {cat}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <Text style={filterStyles.sectionLabel}>City</Text>
            <TextInput
              style={filterStyles.input}
              placeholder="e.g., Durban"
              placeholderTextColor="#bbb"
              value={tempFilters.city}
              onChangeText={(text) => setTempFilters({ ...tempFilters, city: text })}
            />

            <Text style={filterStyles.sectionLabel}>Date Range</Text>
            <View style={filterStyles.dateRow}>
              {DATE_FILTERS.map((opt) => (
                <TouchableOpacity
                  key={opt.value}
                  style={[
                    filterStyles.dateChip,
                    tempFilters.dateRange === opt.value && filterStyles.dateChipActive,
                  ]}
                  onPress={() => setTempFilters({ ...tempFilters, dateRange: opt.value })}
                >
                  <Text
                    style={[
                      filterStyles.dateChipText,
                      tempFilters.dateRange === opt.value && filterStyles.dateChipTextActive,
                    ]}
                  >
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {[
              { key: 'remoteOnly',   label: '🌐  Remote Only' },
              { key: 'showSaved',    label: '❤️  Saved Only' },
              { key: 'skillGapOnly', label: '🛠️  Skill Match' },
            ].map(({ key, label }) => (
              <View style={filterStyles.switchRow} key={key}>
                <Text style={filterStyles.switchLabel}>{label}</Text>
                <Switch
                  value={tempFilters[key]}
                  onValueChange={(val) => setTempFilters({ ...tempFilters, [key]: val })}
                  trackColor={{ false: '#e0e0e0', true: '#1F7A4D' }}
                  thumbColor={tempFilters[key] ? '#fff' : '#f4f3f4'}
                />
              </View>
            ))}
          </ScrollView>

          <View style={filterStyles.footer}>
            <TouchableOpacity style={filterStyles.resetBtn} onPress={resetFilters}>
              <Text style={filterStyles.resetText}>Reset</Text>
            </TouchableOpacity>
            <TouchableOpacity style={filterStyles.applyBtn} onPress={applyFilters}>
              <LinearGradient colors={PT.buttonGradient} style={filterStyles.applyGrad}>
                <Text style={filterStyles.applyText}>Apply Filters</Text>
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </View>
      </BlurView>
    </Modal>
  );
}

// ==================== Main Component ====================
interface VolunteerFeedProps {
  onProfilePress?: () => void;
}

export default function VolunteerFeed({ onProfilePress }: VolunteerFeedProps) {
  const [opportunities, setOpportunities] = useState<any[]>([]);
  const [filteredOpportunities, setFilteredOpportunities] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedOpportunity, setSelectedOpportunity] = useState<any>(null);
  const [showApplications, setShowApplications] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [showChats, setShowChats] = useState(false);
  const [showCommunity, setShowCommunity] = useState(false);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [selectedChat, setSelectedChat] = useState<any>(null);
  const [volunteerData, setVolunteerData] = useState<any>(null);
  const [savedOpportunityIds, setSavedOpportunityIds] = useState<Set<string>>(new Set());
  const [showTeams, setShowTeams] = useState(false);
  const [selectedTeam, setSelectedTeam] = useState<any>(null);
  const [unreadChats, setUnreadChats] = useState(0);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showLiveMap, setShowLiveMap] = useState(false);
  const [showVibeOnboarding, setShowVibeOnboarding] = useState(false);
  const [showHeatmap, setShowHeatmap] = useState(false);
  const [showResources, setShowResources] = useState(false);

  const [emergencyAlerts, setEmergencyAlerts] = useState<any[]>([]);
  const [dismissedEmergencyIds, setDismissedEmergencyIds] = useState<Set<string>>(new Set());
  const [selectedEmergencyAlert, setSelectedEmergencyAlert] = useState<any>(null);
  const [showEmergencyModal, setShowEmergencyModal] = useState(false);

  const [filters, setFilters] = useState({
    category: 'All',
    city: '',
    dateRange: 'all',
    remoteOnly: false,
    showSaved: false,
    skillGapOnly: false,
  });

  // ── Real-time unread chats ──
  useEffect(() => {
    if (!auth.currentUser) return;
    const q = query(
      collection(db, 'chats'),
      where('participants', 'array-contains', auth.currentUser.uid)
    );
    const unsub = onSnapshot(q, (snap) => {
      let count = 0;
      snap.docs.forEach((docSnap) => {
        const data = docSnap.data();
        const lastRead = data[`lastRead_${auth.currentUser?.uid}`]?.toMillis?.() || 0;
        const lastMsgTime = data.lastMessageTime?.toMillis?.() || 0;
        if (lastMsgTime > lastRead && data.lastMessageSenderId !== auth.currentUser?.uid) count++;
      });
      setUnreadChats(count);
    });
    return () => unsub();
  }, []);

  // ── Real-time unread notifications ──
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

  // ── Emergency alerts ──
  useEffect(() => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    let unsub: (() => void) | undefined;
    const init = async () => {
      const userSnap = await getDoc(doc(db, 'users', uid));
      const city = userSnap.data()?.location?.city?.trim().toLowerCase();
      if (!city) return;
      const q = query(collection(db, 'emergencyAlerts'), where('city', '==', city));
      unsub = onSnapshot(q, (snap) => {
        const alerts: any[] = [];
        snap.forEach((docSnap) => {
          const data = docSnap.data();
          if (data.status === 'active' && data.expiresAt?.toDate() > new Date()) {
            alerts.push({ id: docSnap.id, ...data });
          }
        });
        setEmergencyAlerts(alerts);
      });
    };
    init();
    return () => { if (unsub) unsub(); };
  }, []);

  const fetchRecommendations = useCallback(async () => {
    if (!auth.currentUser) return;
    try {
      setError(null);
      await autoClosePastOpportunities();

      const userId = auth.currentUser.uid;
      const userSnap = await getDoc(doc(db, 'users', userId));
      if (!userSnap.exists()) throw new Error('Volunteer profile not found');
      const volunteer = userSnap.data();
      setVolunteerData(volunteer);

      if (!volunteer.vibes || volunteer.vibes.length === 0) setShowVibeOnboarding(true);

      const savedSnap = await getDocs(collection(db, 'users', userId, 'saved_opportunities'));
      const savedIds = new Set<string>();
      savedSnap.forEach((d) => savedIds.add(d.id));
      setSavedOpportunityIds(savedIds);

      const oppsSnap = await getDocs(
        query(collection(db, 'opportunities'), where('status', '==', 'active'))
      );
      const scored: any[] = oppsSnap.docs.map((d) => {
        const opp = d.data();
        return { id: d.id, ...opp, matchScore: calculateMatchScore(volunteer, opp) };
      });
      scored.sort((a, b) => b.matchScore - a.matchScore);
      setOpportunities(scored);

      const threshold = 70;
      const batchSize = 10;
      let sent = 0;
      for (const opp of scored) {
        if (sent >= batchSize) break;
        if (opp.matchScore < threshold) continue;
        const seenRef = doc(db, 'users', userId, 'seenOpportunities', opp.id);
        if ((await getDoc(seenRef)).exists()) continue;
        setDoc(seenRef, { seenAt: new Date(), matchScore: opp.matchScore }).catch(() => {});
        await addNotification({
          userId,
          title: '✨ You might like this!',
          body: `"${opp.title}" by ${opp.organizationName} matches your profile (${opp.matchScore}% match).`,
          data: { screen: 'opportunity', opportunityId: opp.id },
        });
        sent++;
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load opportunities');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { fetchRecommendations(); }, [fetchRecommendations]);

  // ── Filtering ──
  useEffect(() => {
    let filtered = [...opportunities];
    if (filters.showSaved) filtered = filtered.filter((o) => savedOpportunityIds.has(o.id));
    if (filters.category !== 'All') filtered = filtered.filter((o) => o.category === filters.category);
    if (filters.city.trim())
      filtered = filtered.filter((o) =>
        o.location?.city?.toLowerCase().includes(filters.city.toLowerCase())
      );
    if (filters.dateRange !== 'all') {
      const now = new Date();
      const limit = new Date(
        now.getTime() + (filters.dateRange === 'week' ? 7 : 30) * 24 * 60 * 60 * 1000
      );
      filtered = filtered.filter((o) => o.startDateTime?.toDate() <= limit);
    }
    if (filters.remoteOnly) filtered = filtered.filter((o) => o.location?.isRemote === true);
    if (filters.skillGapOnly && volunteerData?.skills)
      filtered = filtered.filter(
        (o) =>
          o.requiredSkills?.length > 0 &&
          o.requiredSkills.some((s: string) => volunteerData.skills.includes(s))
      );
    setFilteredOpportunities(filtered);
  }, [opportunities, filters, savedOpportunityIds, volunteerData]);

  const onRefresh = () => { setRefreshing(true); fetchRecommendations(); };

  const handleLogout = () => {
    Alert.alert('Logout', 'Are you sure you want to log out?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Logout', style: 'destructive', onPress: () => signOut(auth) },
    ]);
  };

  const toggleSave = async (opportunityId: string) => {
    if (!auth.currentUser) return;
    const ref = doc(db, 'users', auth.currentUser.uid, 'saved_opportunities', opportunityId);
    try {
      if (savedOpportunityIds.has(opportunityId)) {
        await deleteDoc(ref);
        setSavedOpportunityIds((prev) => {
          const next = new Set(prev);
          next.delete(opportunityId);
          return next;
        });
      } else {
        await setDoc(ref, { savedAt: new Date(), opportunityId });
        setSavedOpportunityIds((prev) => new Set(prev).add(opportunityId));
      }
    } catch {
      Alert.alert('Error', 'Could not update saved status');
    }
  };

  const startChat = async (opportunity: any) => {
    if (!auth.currentUser) return;
    const participants = [auth.currentUser.uid, opportunity.organizationId].sort();
    const chatId = participants.join('_');
    const chatRef = doc(db, 'chats', chatId);
    if (!(await getDoc(chatRef)).exists()) {
      await setDoc(chatRef, {
        participants,
        participantNames: {
          [auth.currentUser.uid]: auth.currentUser.displayName || 'Volunteer',
          [opportunity.organizationId]: opportunity.organizationName,
        },
        opportunityId: opportunity.id,
        opportunityTitle: opportunity.title,
        createdAt: serverTimestamp(),
        lastMessage: '',
        lastMessageTime: serverTimestamp(),
      });
    }
    setSelectedOpportunity(null);
    setSelectedChat({
      chatId,
      otherUserName: opportunity.organizationName,
      opportunityTitle: opportunity.title,
    });
  };

  const startChatWithOrg = async (orgId: string, orgName: string) => {
    if (!auth.currentUser) return;
    const participants = [auth.currentUser.uid, orgId].sort();
    const chatId = participants.join('_');
    const chatRef = doc(db, 'chats', chatId);
    if (!(await getDoc(chatRef)).exists()) {
      await setDoc(chatRef, {
        participants,
        participantNames: {
          [auth.currentUser.uid]: auth.currentUser.displayName || 'Volunteer',
          [orgId]: orgName,
        },
        createdAt: serverTimestamp(),
        lastMessage: '',
        lastMessageTime: serverTimestamp(),
      });
    }
    setSelectedChat({ chatId, otherUserName: orgName, opportunityTitle: undefined });
  };

  const handleActionPress = (key: string) => {
    switch (key) {
      case 'chats':       setShowChats(true);       break;
      case 'teams':       setShowTeams(true);        break;
      case 'nearme':      setShowLiveMap(true);      break;
      case 'heatmap':     setShowHeatmap(true);      break;
      case 'community':   setShowCommunity(true);    break;
      case 'leaderboard': setShowLeaderboard(true);  break;
      case 'myapps':      setShowApplications(true); break;
      case 'resources':   setShowResources(true);    break;
      case 'logout':      handleLogout();            break;
    }
  };

  const handleDismissEmergency = (id: string) =>
    setDismissedEmergencyIds((prev) => new Set(prev).add(id));

  const handleRespondEmergency = (alert: any) => {
    setSelectedEmergencyAlert(alert);
    setShowEmergencyModal(true);
  };

  const handleEmergencyModalRespond = async () => {
    if (!auth.currentUser || !selectedEmergencyAlert) return;
    try {
      const appId = `${auth.currentUser.uid}_${selectedEmergencyAlert.id}`;
      const appRef = doc(db, 'applications', appId);
      if (!(await getDoc(appRef)).exists()) {
        await setDoc(appRef, {
          volunteerId: auth.currentUser.uid,
          volunteerName: auth.currentUser.displayName || 'Volunteer',
          opportunityId: selectedEmergencyAlert.id,
          opportunityTitle: selectedEmergencyAlert.title,
          organizationId: selectedEmergencyAlert.organizationId,
          organizationName: selectedEmergencyAlert.organizationName,
          status: 'pending',
          appliedAt: new Date(),
        });
      }
      Alert.alert('✅ Response Sent', 'The organisation has been notified of your availability.');
    } catch (error: any) {
      Alert.alert('Error', error.message);
    } finally {
      if (selectedEmergencyAlert) handleDismissEmergency(selectedEmergencyAlert.id);
      setShowEmergencyModal(false);
      setSelectedEmergencyAlert(null);
    }
  };

  const visibleEmergencyAlerts = emergencyAlerts.filter(
    (a) => !dismissedEmergencyIds.has(a.id)
  );

  const featuredOpportunities = useMemo(
    () => filteredOpportunities.filter((o) => o.matchScore >= 60).slice(0, 5),
    [filteredOpportunities]
  );

  // ── Render opportunity card ──
  const renderOpportunity = ({ item }: { item: any }) => {
    const isHighMatch = item.matchScore >= 80;
    const vibeMatches =
      volunteerData?.vibes?.filter((v: string) => item.vibeTags?.includes(v))?.length || 0;

    return (
      <TouchableOpacity
        style={feedStyles.card}
        activeOpacity={0.92}
        onPress={() => setSelectedOpportunity(item)}
      >
        <View
          style={[
            feedStyles.cardStripe,
            { backgroundColor: isHighMatch ? '#1F7A4D' : '#B0BEC5' },
          ]}
        />
        <View style={feedStyles.cardBody}>
          {/* Top row */}
          <View style={feedStyles.cardTopRow}>
            <Text style={feedStyles.cardTitle} numberOfLines={2}>
              {item.title}
            </Text>
            <View style={feedStyles.cardBadges}>
              <TouchableOpacity
                onPress={() => toggleSave(item.id)}
                style={feedStyles.heartBtn}
              >
                <Ionicons
                  name={savedOpportunityIds.has(item.id) ? 'heart' : 'heart-outline'}
                  size={20}
                  color={savedOpportunityIds.has(item.id) ? '#FF5252' : '#ccc'}
                />
              </TouchableOpacity>
              {item.matchScore !== undefined && (
                <View style={[feedStyles.matchBadge, isHighMatch && feedStyles.matchBadgeHigh]}>
                  <Text
                    style={[feedStyles.matchText, isHighMatch && feedStyles.matchTextHigh]}
                  >
                    {item.matchScore}%
                  </Text>
                </View>
              )}
            </View>
          </View>

          {/* Org */}
          <Text style={feedStyles.cardOrg}>{item.organizationName}</Text>

          {/* Description */}
          <Text style={feedStyles.cardDesc} numberOfLines={2}>
            {item.description}
          </Text>

          {/* Chips row */}
          <View style={feedStyles.chipsRow}>
            <View style={feedStyles.chip}>
              <Ionicons name="location-outline" size={12} color="#1F7A4D" />
              <Text style={feedStyles.chipText}>
                {item.location?.city}, {item.location?.province}
              </Text>
            </View>
            <View style={[feedStyles.chip, { backgroundColor: '#E3F2FD' }]}>
              <Ionicons name="people-outline" size={12} color="#1565C0" />
              <Text style={[feedStyles.chipText, { color: '#1565C0' }]}>
                {item.spotsFilled}/{item.capacity || '∞'}
              </Text>
            </View>
            {vibeMatches > 0 && (
              <View style={[feedStyles.chip, { backgroundColor: '#F3E5F5' }]}>
                <Ionicons name="happy-outline" size={12} color="#6A1B9A" />
                <Text style={[feedStyles.chipText, { color: '#6A1B9A' }]}>
                  {vibeMatches} vibe{vibeMatches > 1 ? 's' : ''}
                </Text>
              </View>
            )}
            {volunteerData?.skills?.some((s: string) => item.requiredSkills?.includes(s)) && (
              <View style={[feedStyles.chip, { backgroundColor: '#FFF3E0' }]}>
                <Ionicons name="construct-outline" size={12} color="#E65100" />
                <Text style={[feedStyles.chipText, { color: '#E65100' }]}>Skill match</Text>
              </View>
            )}
          </View>

          {/* Skills pills */}
          {item.requiredSkills?.length > 0 && (
            <View style={feedStyles.skillsRow}>
              {item.requiredSkills.slice(0, 3).map((skill: string) => (
                <View key={skill} style={feedStyles.skillPill}>
                  <Text style={feedStyles.skillPillText}>{skill}</Text>
                </View>
              ))}
              {item.requiredSkills.length > 3 && (
                <View style={feedStyles.skillPill}>
                  <Text style={feedStyles.skillPillText}>+{item.requiredSkills.length - 3}</Text>
                </View>
              )}
            </View>
          )}
        </View>
      </TouchableOpacity>
    );
  };

  const renderEmergencyAlert = ({ item }: { item: any }) => (
    <TouchableOpacity
      style={feedStyles.emergencyCard}
      activeOpacity={0.9}
      onPress={() => handleRespondEmergency(item)}
    >
      <LinearGradient colors={['#D32F2F', '#B71C1C']} style={feedStyles.emergencyGrad}>
        <Ionicons name="warning" size={20} color="#fff" />
        <View style={{ flex: 1, marginLeft: 10 }}>
          <Text style={feedStyles.emergencyTitle} numberOfLines={1}>{item.title}</Text>
          <Text style={feedStyles.emergencyOrg}>{item.organizationName}</Text>
        </View>
        <TouchableOpacity onPress={() => handleDismissEmergency(item.id)} style={{ padding: 4 }}>
          <Ionicons name="close-circle" size={22} color="rgba(255,255,255,0.8)" />
        </TouchableOpacity>
      </LinearGradient>
    </TouchableOpacity>
  );

  if (loading)
    return (
      <View style={feedStyles.center}>
        <ActivityIndicator size="large" color="#1F7A4D" />
      </View>
    );

  if (error)
    return (
      <View style={feedStyles.center}>
        <Ionicons name="cloud-offline-outline" size={56} color="#ccc" />
        <Text style={feedStyles.errorText}>{error}</Text>
        <TouchableOpacity style={feedStyles.retryBtn} onPress={fetchRecommendations}>
          <Text style={feedStyles.retryText}>Try Again</Text>
        </TouchableOpacity>
        <TouchableOpacity style={feedStyles.logoutBtn} onPress={handleLogout}>
          <Text style={feedStyles.logoutText}>Logout</Text>
        </TouchableOpacity>
      </View>
    );

  return (
    <LinearGradient
      colors={PT.rootGradient}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={feedStyles.root}
    >
      {/* ── Header ── */}
      <LinearGradient
        colors={['rgba(0,0,0,0.25)', 'rgba(0,0,0,0.05)']}
        style={feedStyles.header}
      >
        <View>
          <Text style={feedStyles.headerTitle}>Discover</Text>
          <Text style={feedStyles.headerSub}>Find your next impact ✨</Text>
        </View>
        <View style={feedStyles.headerRight}>
          <TouchableOpacity
            style={feedStyles.headerIconBtn}
            onPress={() => setShowNotifications(true)}
          >
            <Ionicons name="notifications-outline" size={24} color="#fff" />
            {unreadNotifications > 0 && (
              <View style={feedStyles.notifDot}>
                <Text style={feedStyles.notifDotText}>{unreadNotifications}</Text>
              </View>
            )}
          </TouchableOpacity>
          <TouchableOpacity onPress={onProfilePress} style={feedStyles.avatarBtn}>
            <View style={feedStyles.avatarCircle}>
              <Ionicons name="person" size={20} color={PT.emerald} />
            </View>
          </TouchableOpacity>
        </View>
      </LinearGradient>

      {/* ── Emergency Alerts ── */}
      {visibleEmergencyAlerts.length > 0 && (
        <View style={feedStyles.emergencySection}>
          <Text style={feedStyles.emergencySectionTitle}>🚨 Emergency Alerts</Text>
          <FlatList
            data={visibleEmergencyAlerts}
            keyExtractor={(item) => item.id}
            renderItem={renderEmergencyAlert}
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 16 }}
          />
        </View>
      )}

      {/* ── Search Bar ── */}
      <View style={feedStyles.searchRow}>
        <View style={feedStyles.searchBox}>
          <Ionicons name="search-outline" size={18} color="#aaa" style={{ marginRight: 8 }} />
          <TextInput
            style={feedStyles.searchInput}
            placeholder="Search by city..."
            placeholderTextColor="#bbb"
            value={filters.city}
            onChangeText={(text) => setFilters({ ...filters, city: text })}
          />
          {filters.city.length > 0 && (
            <TouchableOpacity onPress={() => setFilters({ ...filters, city: '' })}>
              <Ionicons name="close-circle" size={16} color="#bbb" />
            </TouchableOpacity>
          )}
        </View>
        <TouchableOpacity style={feedStyles.filterBtn} onPress={() => setShowFilters(true)}>
          <Ionicons name="options-outline" size={20} color="#1F7A4D" />
        </TouchableOpacity>
      </View>

      {/* ── Vibe Banner ── */}
      {!showVibeOnboarding &&
        volunteerData &&
        (!volunteerData.vibes || volunteerData.vibes.length === 0) && (
          <TouchableOpacity
            style={feedStyles.vibeBanner}
            onPress={() => setShowVibeOnboarding(true)}
            activeOpacity={0.9}
          >
            <Ionicons name="happy-outline" size={18} color="#FFD700" />
            <Text style={feedStyles.vibeBannerText}>
              ✨ Set your vibes for better matches
            </Text>
            <Ionicons name="chevron-forward" size={16} color="rgba(255,255,255,0.7)" />
          </TouchableOpacity>
        )}

      {/* ── Action Buttons ── */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={feedStyles.actionsRow}
        style={{ marginTop: 10, marginBottom: 2 }}
      >
        {ACTION_BUTTONS.map((btn) => (
          <TouchableOpacity
            key={btn.key}
            style={[feedStyles.actionBtn, { backgroundColor: btn.bg }]}
            onPress={() => handleActionPress(btn.key)}
            activeOpacity={0.85}
          >
            <View style={feedStyles.actionIconWrap}>
              <Ionicons name={btn.icon as any} size={20} color={btn.color} />
              {btn.key === 'chats' && unreadChats > 0 && (
                <View style={feedStyles.chatDot}>
                  <Text style={feedStyles.chatDotText}>{unreadChats}</Text>
                </View>
              )}
            </View>
            <Text style={[feedStyles.actionLabel, { color: btn.color }]} numberOfLines={1}>
              {btn.label}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* ── Featured: Top Picks ── */}
      {featuredOpportunities.length > 0 && (
        <View style={feedStyles.featuredSection}>
          <View style={feedStyles.featuredHeader}>
            <Text style={feedStyles.featuredTitle}>✨ Top Picks</Text>
            <View style={feedStyles.featuredBadge}>
              <Text style={feedStyles.featuredBadgeText}>60%+ match</Text>
            </View>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingLeft: 16, paddingRight: 4 }}
          >
            {featuredOpportunities.map((item, index) => (
              <TouchableOpacity
                key={item.id}
                style={feedStyles.featuredCard}
                onPress={() => setSelectedOpportunity(item)}
                activeOpacity={0.9}
              >
                <Image
                  source={{
                    uri: getCategoryImageUrl(item.category || 'Community Development', index),
                  }}
                  style={feedStyles.featuredImage}
                />
                <LinearGradient
                  colors={['transparent', 'rgba(0,0,0,0.78)']}
                  style={feedStyles.featuredOverlay}
                >
                  <Text style={feedStyles.featuredCardTitle} numberOfLines={1}>
                    {item.title}
                  </Text>
                  <Text style={feedStyles.featuredCardOrg} numberOfLines={1}>
                    {item.organizationName}
                  </Text>
                  <View style={feedStyles.featuredFooter}>
                    <Text style={feedStyles.featuredCity}>📍 {item.location?.city}</Text>
                    <View style={feedStyles.featuredScore}>
                      <Text style={feedStyles.featuredScoreText}>{item.matchScore}%</Text>
                    </View>
                  </View>
                </LinearGradient>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      )}

      {/* ── Active Filters Banner ── */}
      {(filters.category !== 'All' ||
        filters.city ||
        filters.dateRange !== 'all' ||
        filters.remoteOnly ||
        filters.showSaved ||
        filters.skillGapOnly) && (
        <View style={feedStyles.activeFilters}>
          <Text style={feedStyles.activeFiltersText}>
            {filteredOpportunities.length} results
          </Text>
          <TouchableOpacity
            onPress={() =>
              setFilters({
                category: 'All',
                city: '',
                dateRange: 'all',
                remoteOnly: false,
                showSaved: false,
                skillGapOnly: false,
              })
            }
          >
            <Text style={feedStyles.clearFilters}>Clear filters ✕</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* ── Opportunity Feed ── */}
      <FlatList
        data={filteredOpportunities}
        keyExtractor={(item) => item.id}
        renderItem={renderOpportunity}
        contentContainerStyle={feedStyles.listPad}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={['#1F7A4D']}
            tintColor="#fff"
          />
        }
        ListEmptyComponent={
          <View style={feedStyles.emptyState}>
            <Ionicons name="search-outline" size={56} color="rgba(255,255,255,0.4)" />
            <Text style={feedStyles.emptyText}>
              {opportunities.length === 0
                ? 'No opportunities found. Check back later!'
                : 'No opportunities match your current filters.'}
            </Text>
          </View>
        }
        showsVerticalScrollIndicator={false}
      />

      {/* ── Modals ── */}
      <FilterModal
        visible={showFilters}
        onClose={() => setShowFilters(false)}
        filters={filters}
        setFilters={setFilters}
      />

      <Modal
        visible={selectedOpportunity !== null}
        animationType="slide"
        onRequestClose={() => setSelectedOpportunity(null)}
      >
        {selectedOpportunity && (
          <OpportunityDetailScreen
            opportunity={selectedOpportunity}
            onClose={() => setSelectedOpportunity(null)}
            onApplySuccess={() => {
              setSelectedOpportunity(null);
              fetchRecommendations();
            }}
            isSaved={savedOpportunityIds.has(selectedOpportunity.id)}
            onToggleSave={() => toggleSave(selectedOpportunity.id)}
            onStartChat={() => startChat(selectedOpportunity)}
            onStartChatWithOrg={startChatWithOrg}
            volunteerSkills={volunteerData?.skills}
          />
        )}
      </Modal>

      <Modal visible={showApplications} animationType="slide">
        <MyApplicationsScreen onClose={() => setShowApplications(false)} />
      </Modal>
      <Modal visible={showChats} animationType="slide">
        <ChatListScreen
          onClose={() => setShowChats(false)}
          onSelectChat={(chatId: string, otherUserName: string, opportunityTitle?: string) => {
            setShowChats(false);
            setSelectedChat({ chatId, otherUserName, opportunityTitle });
          }}
        />
      </Modal>
      <Modal visible={showCommunity} animationType="slide">
        <CommunityScreen
          onClose={() => setShowCommunity(false)}
          onStartChat={(chatId: string, otherUserName: string) => {
            setShowCommunity(false);
            setSelectedChat({ chatId, otherUserName, opportunityTitle: undefined });
          }}
        />
      </Modal>
      <Modal visible={showLeaderboard} animationType="slide">
        <LeaderboardScreen onClose={() => setShowLeaderboard(false)} />
      </Modal>
      <Modal visible={selectedChat !== null} animationType="slide">
        {selectedChat && (
          <ChatDetailScreen
            chatId={selectedChat.chatId}
            otherUserName={selectedChat.otherUserName}
            opportunityTitle={selectedChat.opportunityTitle}
            onClose={() => {
              setSelectedChat(null);
              setShowChats(true);
            }}
          />
        )}
      </Modal>
      <Modal visible={showTeams} animationType="slide">
        <TeamsScreen
          onClose={() => setShowTeams(false)}
          onOpenTeamChat={(team: any) => {
            setShowTeams(false);
            setSelectedTeam(team);
          }}
        />
      </Modal>
      <Modal visible={selectedTeam !== null} animationType="slide">
        {selectedTeam && (
          <TeamChatScreen team={selectedTeam} onClose={() => setSelectedTeam(null)} />
        )}
      </Modal>
      <Modal visible={showNotifications} animationType="slide">
        <NotificationsScreen onClose={() => setShowNotifications(false)} />
      </Modal>
      <Modal visible={showLiveMap} animationType="slide">
        {showLiveMap && (
          <LiveMapScreen
            onClose={() => setShowLiveMap(false)}
            onSelectOpportunity={(opp: any) => {
              setShowLiveMap(false);
              setSelectedOpportunity(opp);
            }}
          />
        )}
      </Modal>
      <Modal visible={showHeatmap} animationType="slide">
        <CommunityHeatmapScreen onClose={() => setShowHeatmap(false)} />
      </Modal>
      <Modal visible={showResources} animationType="slide">
        <ResourceHubScreen onClose={() => setShowResources(false)} />
      </Modal>

      {showVibeOnboarding && (
        <Modal visible={showVibeOnboarding} animationType="slide">
          <VibeOnboarding
            onComplete={async () => {
              setShowVibeOnboarding(false);
              await fetchRecommendations();
            }}
          />
        </Modal>
      )}

      {/* ── Emergency Detail Modal ── */}
      <Modal visible={showEmergencyModal} transparent animationType="slide">
        {selectedEmergencyAlert && (
          <View style={feedStyles.emergencyModalOverlay}>
            <View style={feedStyles.emergencyModalCard}>
              <LinearGradient
                colors={['#D32F2F', '#B71C1C']}
                style={feedStyles.emergencyModalHeader}
              >
                <Ionicons name="warning" size={28} color="#fff" />
                <Text style={feedStyles.emergencyModalTitle}>Emergency Alert</Text>
              </LinearGradient>
              <View style={feedStyles.emergencyModalBody}>
                <Text style={feedStyles.emergencyModalOrg}>
                  {selectedEmergencyAlert.organizationName}
                </Text>
                <Text style={feedStyles.emergencyModalAlertTitle}>
                  {selectedEmergencyAlert.title}
                </Text>
                <Text style={feedStyles.emergencyModalDesc}>
                  {selectedEmergencyAlert.description}
                </Text>
                <Text style={feedStyles.emergencyModalExpiry}>
                  Expires: {selectedEmergencyAlert.expiresAt?.toDate().toLocaleString()}
                </Text>
              </View>
              <View style={feedStyles.emergencyModalActions}>
                <TouchableOpacity
                  style={feedStyles.emergencyDismissBtn}
                  onPress={() => {
                    if (selectedEmergencyAlert)
                      handleDismissEmergency(selectedEmergencyAlert.id);
                    setShowEmergencyModal(false);
                    setSelectedEmergencyAlert(null);
                  }}
                >
                  <Text style={feedStyles.emergencyDismissText}>Dismiss</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={feedStyles.emergencyRespondBtn}
                  onPress={handleEmergencyModalRespond}
                >
                  <LinearGradient
                    colors={['#D9A441', '#081411']}
                    style={feedStyles.emergencyRespondGrad}
                  >
                    <Text style={feedStyles.emergencyRespondText}>Respond</Text>
                  </LinearGradient>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        )}
      </Modal>

      <EmergencyAlertWatcher />
    </LinearGradient>
  );
}

// ============================================================
//  STYLES
// ============================================================

// ── Detail Screen ──
const detailStyles = StyleSheet.create({
  container:       { flex: 1 },
  heroWrapper:     { height: 300, position: 'relative', overflow: 'hidden' },
  heroImage:       { width: '100%', height: '100%', position: 'absolute' },
  heroGradient:    { ...StyleSheet.absoluteFillObject },
  heroActions:     {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 52 : 32,
    left: 16,
    right: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    zIndex: 10,
  },
  heroBtn: {
    backgroundColor: 'rgba(0,0,0,0.35)',
    width: 42,
    height: 42,
    borderRadius: 21,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
  },
  heroContent:      { position: 'absolute', bottom: 0, left: 0, right: 0, padding: 20, paddingBottom: 24 },
  categoryPill:     {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.22)',
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 4,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  categoryPillText: { fontSize: 11, color: '#fff', fontWeight: '700', letterSpacing: 0.5 },
  heroTitle:        { fontSize: 26, fontWeight: '800', color: '#fff', lineHeight: 32, marginBottom: 8 },
  orgRow:           { flexDirection: 'row', alignItems: 'center' },
  orgDot:           { width: 6, height: 6, borderRadius: 3, backgroundColor: '#69F0AE', marginRight: 8 },
  heroOrg:          { fontSize: 14, color: 'rgba(255,255,255,0.9)', fontWeight: '600' },

  scroll:           { flex: 1 },

  // Status banner uses its own passed-in bgColor, keep it
  statusBanner:     { marginHorizontal: 16, marginTop: 16, borderRadius: 16, paddingVertical: 14, alignItems: 'center' },
  statusBannerText: { fontSize: 15, fontWeight: '800' },

  // Info tiles — frosted glass on green
  infoGrid:         { flexDirection: 'row', marginHorizontal: 16, marginTop: 14, gap: 12 },
  infoTile:         {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.13)',
    borderRadius: 20,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  infoTileLabel:    { fontSize: 11, color: 'rgba(255,255,255,0.65)', fontWeight: '700', marginTop: 6, marginBottom: 4, letterSpacing: 0.5 },
  infoTileValue:    { fontSize: 14, color: '#fff', fontWeight: '700' },
  remotePill:       { backgroundColor: 'rgba(105,240,174,0.25)', borderRadius: 12, paddingHorizontal: 8, paddingVertical: 4, marginTop: 8, alignSelf: 'flex-start' },
  remotePillText:   { fontSize: 11, color: '#69F0AE', fontWeight: '700' },
  capacityBarSmall: { height: 4, backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 2, marginTop: 8, overflow: 'hidden' },
  capacityBarFill:  { height: 4, backgroundColor: '#69F0AE', borderRadius: 2 },

  // Content cards — frosted glass
  card:             {
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 20,
    padding: 16,
    marginHorizontal: 16,
    marginTop: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  cardLabelRow:     { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  cardLabel:        { fontSize: 13, fontWeight: '800', color: '#fff', marginLeft: 8, letterSpacing: 0.3 },
  bodyText:         { fontSize: 14, color: 'rgba(255,255,255,0.85)', lineHeight: 22 },

  dateBlock:        { flexDirection: 'row', alignItems: 'center' },
  dateItem:         { flex: 1 },
  dateDivider:      { width: 1, height: 36, backgroundColor: 'rgba(255,255,255,0.2)', marginHorizontal: 12 },
  dateItemLabel:    { fontSize: 10, color: 'rgba(255,255,255,0.55)', fontWeight: '800', letterSpacing: 1, marginBottom: 4 },
  dateItemValue:    { fontSize: 13, color: '#fff', fontWeight: '600' },

  skillsWrap:       { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  skillChip:        {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.15)',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  skillChipMatch:   { backgroundColor: 'rgba(105,240,174,0.25)', borderWidth: 1, borderColor: '#69F0AE' },
  skillChipText:    { fontSize: 12, color: 'rgba(255,255,255,0.85)', fontWeight: '600' },
  skillChipTextMatch: { color: '#69F0AE' },
  matchInsight:     {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,215,0,0.15)',
    borderRadius: 14,
    padding: 10,
    marginTop: 12,
    gap: 6,
    borderWidth: 1,
    borderColor: 'rgba(255,215,0,0.3)',
  },
  matchInsightText: { fontSize: 13, color: '#FFD54F', flex: 1, lineHeight: 18 },

  // ✅ Meeting button styles
  meetingBtn: {
    borderRadius: 30,
    overflow: 'hidden',
    marginVertical: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 5,
  },
  meetingGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    gap: 10,
  },
  meetingBtnText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#fff',
  },
  meetingHint: {
    fontSize: 11,
    color: 'rgba(255,255,255,0.6)',
    textAlign: 'center',
    marginTop: 8,
  },

  actionsBlock:     { marginHorizontal: 16, marginTop: 20, gap: 12, paddingBottom: 8 },
  applyBtn:         {
    borderRadius: 28,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 6,
  },
  applyGrad:        { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', paddingVertical: 16, gap: 10 },
  applyBtnText:     { color: '#fff', fontSize: 17, fontWeight: '800' },
  statusPill:       { paddingVertical: 16, borderRadius: 28, alignItems: 'center' },
  statusPillText:   { fontSize: 15, fontWeight: '800' },

  outlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.15)',
    paddingVertical: 14,
    borderRadius: 28,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.4)',
    gap: 8,
  },
  outlineBtnText:   { color: '#fff', fontSize: 15, fontWeight: '700' },

  reportBtn: {
    backgroundColor: 'rgba(198,40,40,0.15)',
    borderRadius: 28,
    borderWidth: 1.5,
    borderColor: 'rgba(198,40,40,0.4)',
    overflow: 'hidden',
  },
  reportBtnInner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    paddingHorizontal: 18,
    gap: 10,
  },
  reportIconWrap: {
    backgroundColor: '#C62828',
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  reportBtnText:    { flex: 1, color: '#FF8A80', fontSize: 14, fontWeight: '700' },

  ghostBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.12)',
    paddingVertical: 13,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    gap: 8,
  },
  ghostBtnText:     { color: '#fff', fontSize: 14, fontWeight: '700' },

  aiBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,215,0,0.15)',
    paddingVertical: 13,
    borderRadius: 28,
    borderWidth: 1.5,
    borderColor: 'rgba(255,215,0,0.35)',
    gap: 8,
  },
  aiBtnText:        { color: '#FFD54F', fontSize: 14, fontWeight: '800' },

  purpleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(123,31,162,0.7)',
    paddingVertical: 14,
    borderRadius: 28,
    gap: 8,
  },
  purpleBtnText:    { color: '#fff', fontSize: 14, fontWeight: '700' },
  absenceReportedRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: 'rgba(123,31,162,0.2)', paddingVertical: 12, borderRadius: 28, borderWidth: 1, borderColor: 'rgba(206,147,216,0.4)' },
  absenceReportedText: { color: '#CE93D8', fontWeight: '600', fontSize: 13 },

  sheet:            { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' },
  sheetCard:        { backgroundColor: '#081411', borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 24, paddingBottom: Platform.OS === 'ios' ? 40 : 24, borderTopWidth: 1, borderColor: 'rgba(255,255,255,0.15)' },
  sheetHandle:      { width: 40, height: 4, backgroundColor: 'rgba(255,255,255,0.3)', borderRadius: 2, alignSelf: 'center', marginBottom: 20 },
  sheetTitle:       { fontSize: 18, fontWeight: '800', color: '#fff', textAlign: 'center', marginBottom: 6 },
  sheetSubtitle:    { fontSize: 13, color: 'rgba(255,255,255,0.65)', textAlign: 'center', marginBottom: 16 },
  sheetOption:      { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.12)', paddingVertical: 14, paddingHorizontal: 16, borderRadius: 16, marginBottom: 10, gap: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)' },
  sheetOptionText:  { flex: 1, fontSize: 15, color: '#fff', fontWeight: '600' },
  sheetCancelBtn:   { alignItems: 'center', paddingVertical: 14, marginTop: 4 },
  sheetCancelText:  { fontSize: 15, color: 'rgba(255,255,255,0.55)', fontWeight: '600' },
  absenceInput:     {
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.25)',
    borderRadius: 16,
    padding: 14,
    fontSize: 14,
    minHeight: 80,
    textAlignVertical: 'top',
    marginBottom: 16,
    color: '#fff',
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
});

// ── My Applications ──
const appStyles = StyleSheet.create({
  container:   { flex: 1, backgroundColor: PT.ink },
  center:      { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: PT.ink },
  header:      {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: Platform.OS === 'ios' ? 56 : 44,
    paddingBottom: 20,
  },
  backBtn:     { backgroundColor: 'rgba(255,255,255,0.2)', width: 38, height: 38, borderRadius: 19, justifyContent: 'center', alignItems: 'center' },
  headerTitle: { fontSize: 18, fontWeight: '800', color: '#fff' },
  listPad:     { padding: 16, paddingBottom: 40 },
  emptyWrap:   { alignItems: 'center', paddingTop: 60 },
  emptyText:   { color: 'rgba(255,255,255,0.5)', fontSize: 15, marginTop: 12 },
  card:        {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 20,
    marginBottom: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  cardStripe:  { width: 5 },
  cardBody:    { flex: 1, padding: 14 },
  cardTitle:   { fontSize: 16, fontWeight: '800', color: '#fff', marginBottom: 3 },
  cardOrg:     { fontSize: 13, color: 'rgba(255,255,255,0.7)', marginBottom: 10, fontWeight: '500' },
  badge:       { alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 5, borderRadius: 16, marginBottom: 8 },
  badgeText:   { fontSize: 12, fontWeight: '800' },
  cardDate:    { fontSize: 12, color: 'rgba(255,255,255,0.5)', marginBottom: 4 },
  reasonBox:   { backgroundColor: 'rgba(198,40,40,0.2)', borderRadius: 12, padding: 12, marginTop: 8, borderLeftWidth: 3, borderLeftColor: '#EF9A9A' },
  reasonLabel: { fontSize: 12, fontWeight: '800', color: '#EF9A9A', marginBottom: 4 },
  reasonText:  { fontSize: 13, color: 'rgba(255,255,255,0.8)' },
  rateBtn:     { marginTop: 12, backgroundColor: '#FFD700', paddingVertical: 12, borderRadius: 24, alignItems: 'center' },
  rateBtnText: { color: '#1a1a1a', fontWeight: '800', fontSize: 13 },
  ratedBadge:  { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 12, gap: 6, backgroundColor: 'rgba(105,240,174,0.2)', paddingVertical: 10, borderRadius: 24, borderWidth: 1, borderColor: 'rgba(105,240,174,0.4)' },
  ratedText:   { color: '#69F0AE', fontWeight: '700', fontSize: 13 },
});

// ── Filter Modal ──
const filterStyles = StyleSheet.create({
  overlay:          { flex: 1, justifyContent: 'flex-end' },
  container:        { backgroundColor: '#062E1C', borderTopLeftRadius: 32, borderTopRightRadius: 32, maxHeight: '88%' },
  handle:           { width: 40, height: 4, backgroundColor: '#e0e0e0', borderRadius: 2, alignSelf: 'center', marginTop: 12, marginBottom: 4 },
  header:           { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 24, paddingVertical: 16 },
  closeBtn:         { backgroundColor: '#f5f5f5', width: 34, height: 34, borderRadius: 17, justifyContent: 'center', alignItems: 'center' },
  title:            { fontSize: 20, fontWeight: '800', color: '#1a1a1a' },
  scroll:           { paddingHorizontal: 24, maxHeight: '72%' },
  sectionLabel:     { fontSize: 13, fontWeight: '700', color: '#888', marginTop: 16, marginBottom: 10, letterSpacing: 0.5 },
  chipRow:          { marginBottom: 8 },
  chip:             { paddingHorizontal: 16, paddingVertical: 9, borderRadius: 24, borderWidth: 1.5, borderColor: '#e8e8e8', marginRight: 8, backgroundColor: '#fff' },
  chipActive:       { backgroundColor: '#1F7A4D', borderColor: '#1F7A4D' },
  chipText:         { fontSize: 13, color: '#666' },
  chipTextActive:   { color: '#fff', fontWeight: '700' },
  input:            { borderWidth: 1.5, borderColor: '#e8e8e8', borderRadius: 16, padding: 14, fontSize: 14, backgroundColor: '#fafafa', color: '#1a1a1a', marginBottom: 4 },
  dateRow:          { flexDirection: 'row', marginBottom: 8 },
  dateChip:         { flex: 1, paddingVertical: 11, borderWidth: 1.5, borderColor: '#e8e8e8', alignItems: 'center', marginHorizontal: 4, borderRadius: 24 },
  dateChipActive:   { backgroundColor: '#1F7A4D', borderColor: '#1F7A4D' },
  dateChipText:     { fontSize: 13, color: '#666', fontWeight: '500' },
  dateChipTextActive: { color: '#fff', fontWeight: '700' },
  switchRow:        { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10, borderTopWidth: 1, borderTopColor: '#f5f5f5' },
  switchLabel:      { fontSize: 14, color: '#333', fontWeight: '500' },
  footer:           { flexDirection: 'row', padding: 20, borderTopWidth: 1, borderTopColor: '#f5f5f5' },
  resetBtn:         { flex: 1, paddingVertical: 15, borderRadius: 28, alignItems: 'center', borderWidth: 1.5, borderColor: '#e8e8e8', marginRight: 10 },
  resetText:        { fontSize: 14, color: '#888', fontWeight: '700' },
  applyBtn:         { flex: 2, borderRadius: 28, overflow: 'hidden', marginLeft: 10 },
  applyGrad:        { paddingVertical: 15, alignItems: 'center' },
  applyText:        { fontSize: 15, color: '#fff', fontWeight: '800' },
});

// ── Main Feed ──
const feedStyles = StyleSheet.create({
  root:         { flex: 1 },
  center:       { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, backgroundColor: PT.canvas },
  errorText:    { color: PT.sub, fontSize: 15, textAlign: 'center', marginTop: 12, marginBottom: 20 },
  retryBtn:     { backgroundColor: PT.gold, paddingHorizontal: 28, paddingVertical: 14, borderRadius: 28, marginBottom: 12 },
  retryText:    { color: '#fff', fontSize: 15, fontWeight: '700' },
  logoutBtn:    { paddingHorizontal: 28, paddingVertical: 14, borderRadius: 28, borderWidth: 1.5, borderColor: PT.border },
  logoutText:   { color: PT.coral, fontSize: 15, fontWeight: '700' },

  header:       {
    paddingHorizontal: 22,
    paddingTop: Platform.OS === 'ios' ? 58 : 48,
    paddingBottom: 22,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    shadowColor: PT.shadow,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 8,
  },
  headerTitle:  { fontSize: 30, fontWeight: '900', color: '#fff', letterSpacing: 0 },
  headerSub:    { fontSize: 13, color: 'rgba(255,255,255,0.85)', marginTop: 2 },
  headerRight:  { flexDirection: 'row', alignItems: 'center', gap: 10 },
  headerIconBtn:{ padding: 6, position: 'relative' },
  notifDot:     { position: 'absolute', top: 2, right: 2, backgroundColor: '#d32f2f', borderRadius: 9, minWidth: 16, height: 16, justifyContent: 'center', alignItems: 'center' },
  notifDotText: { color: '#fff', fontSize: 9, fontWeight: 'bold' },
  avatarBtn:    {},
  avatarCircle: { width: 40, height: 40, borderRadius: 20, backgroundColor: PT.surface, justifyContent: 'center', alignItems: 'center', shadowColor: PT.shadow, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 4, elevation: 2 },

  emergencySection:      { marginTop: 14 },
  emergencySectionTitle: { fontSize: 16, fontWeight: '800', color: '#FF8A80', paddingHorizontal: 20, marginBottom: 10 },
  emergencyCard:         { width: 280, marginRight: 14, borderRadius: 20, overflow: 'hidden' },
  emergencyGrad:         { flexDirection: 'row', alignItems: 'center', padding: 14, paddingVertical: 16 },
  emergencyTitle:        { fontSize: 14, fontWeight: '800', color: '#fff' },
  emergencyOrg:          { fontSize: 12, color: 'rgba(255,255,255,0.85)', marginTop: 3 },

  searchRow:        { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, marginTop: 16, marginBottom: 4 },
  searchBox:        {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: PT.surfaceGlass,
    borderRadius: 28,
    paddingHorizontal: 16,
    paddingVertical: Platform.OS === 'ios' ? 10 : 4,
    marginRight: 10,
    shadowColor: PT.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.07,
    shadowRadius: 6,
    elevation: 2,
  },
  searchInput:      { flex: 1, fontSize: 14, color: PT.text, paddingVertical: 6 },
  filterBtn:        { backgroundColor: PT.surfaceGlass, padding: 12, borderRadius: 28, shadowColor: PT.shadow, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.07, shadowRadius: 6, elevation: 2 },

  vibeBanner:       { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.2)', marginHorizontal: 16, marginTop: 10, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 28, gap: 8, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
  vibeBannerText:   { flex: 1, color: '#fff', fontWeight: '600', fontSize: 13 },

  actionsRow:       { paddingHorizontal: 16, paddingVertical: 4, alignItems: 'center' },
  actionBtn:        {
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 5,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 22,
    minWidth: 66,
    shadowColor: PT.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
  },
  actionIconWrap:   { position: 'relative', marginBottom: 5 },
  actionLabel:      { fontSize: 11, fontWeight: '700', textAlign: 'center' },
  chatDot:          { position: 'absolute', top: -5, right: -10, backgroundColor: '#d32f2f', borderRadius: 10, minWidth: 16, height: 16, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 3 },
  chatDotText:      { color: '#fff', fontSize: 9, fontWeight: 'bold' },

  featuredSection:  { marginTop: 14, marginBottom: 4 },
  featuredHeader:   { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, marginBottom: 12, gap: 10 },
  featuredTitle:    { fontSize: 18, fontWeight: '800', color: '#fff' },
  featuredBadge:    { backgroundColor: 'rgba(255,255,255,0.2)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  featuredBadgeText:{ fontSize: 12, color: '#fff', fontWeight: '700' },
  featuredCard:     { width: 230, height: 145, marginRight: 12, borderRadius: 22, overflow: 'hidden', backgroundColor: '#ddd' },
  featuredImage:    { width: '100%', height: '100%', position: 'absolute' },
  featuredOverlay:  { flex: 1, justifyContent: 'flex-end', padding: 12 },
  featuredCardTitle:{ fontSize: 14, fontWeight: '800', color: '#fff', marginBottom: 2 },
  featuredCardOrg:  { fontSize: 11, color: 'rgba(255,255,255,0.85)', marginBottom: 8 },
  featuredFooter:   { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  featuredCity:     { fontSize: 11, color: '#fff' },
  featuredScore:    { backgroundColor: '#FFD700', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 16 },
  featuredScoreText:{ fontSize: 11, fontWeight: '800', color: '#1a1a1a' },

  activeFilters:    { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginHorizontal: 16, marginTop: 10, marginBottom: 4, backgroundColor: 'rgba(255,255,255,0.15)', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 28, borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)' },
  activeFiltersText:{ fontSize: 13, color: '#fff', fontWeight: '700' },
  clearFilters:     { fontSize: 12, color: '#FF8A80', fontWeight: '700' },

  listPad:          { paddingHorizontal: 16, paddingBottom: 40, paddingTop: 10 },
  emptyState:       { alignItems: 'center', paddingTop: 60 },
  emptyText:        { textAlign: 'center', color: 'rgba(255,255,255,0.7)', marginTop: 12, fontSize: 15, lineHeight: 22 },

  // Feed card
  card:             {
    marginBottom: 14,
    borderRadius: 22,
    backgroundColor: PT.surface,
    flexDirection: 'row',
    shadowColor: PT.shadow,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.07,
    shadowRadius: 10,
    elevation: 4,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: PT.border,
  },
  cardStripe:       { width: 5 },
  cardBody:         { flex: 1, padding: 14 },
  cardTopRow:       { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 4 },
  cardTitle:        { fontSize: 15, fontWeight: '800', color: PT.text, flex: 1, marginRight: 8, lineHeight: 21 },
  cardBadges:       { flexDirection: 'row', alignItems: 'center', gap: 6 },
  heartBtn:         { padding: 2 },
  matchBadge:       { backgroundColor: PT.canvas2, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 20 },
  matchBadgeHigh:   { backgroundColor: PT.gold },
  matchText:        { fontSize: 11, fontWeight: '800', color: PT.emerald },
  matchTextHigh:    { color: '#fff' },
  cardOrg:          { fontSize: 12, color: PT.emerald, fontWeight: '700', marginBottom: 6 },
  cardDesc:         { fontSize: 13, color: PT.sub, lineHeight: 18, marginBottom: 10 },
  chipsRow:         { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 },
  chip:             { flexDirection: 'row', alignItems: 'center', backgroundColor: '#DDEEDB', paddingHorizontal: 9, paddingVertical: 4, borderRadius: 20, gap: 4 },
  chipText:         { fontSize: 11, color: PT.text, fontWeight: '500' },
  skillsRow:        { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  skillPill:        { backgroundColor: PT.violetSoft, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 18 },
  skillPillText:    { fontSize: 11, color: PT.violet, fontWeight: '600' },

  // Emergency modal
  emergencyModalOverlay:  { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  emergencyModalCard:     { width: '100%', maxWidth: 400, backgroundColor: '#fff', borderRadius: 28, overflow: 'hidden', shadowColor: '#000', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.18, shadowRadius: 20, elevation: 10 },
  emergencyModalHeader:   { flexDirection: 'row', alignItems: 'center', padding: 20, gap: 10 },
  emergencyModalTitle:    { fontSize: 18, fontWeight: '800', color: '#fff' },
  emergencyModalBody:     { padding: 20 },
  emergencyModalOrg:      { fontSize: 13, color: '#999', marginBottom: 6 },
  emergencyModalAlertTitle: { fontSize: 18, fontWeight: '800', color: '#1a1a1a', marginBottom: 10 },
  emergencyModalDesc:     { fontSize: 14, color: '#444', lineHeight: 21, marginBottom: 14 },
  emergencyModalExpiry:   { fontSize: 12, color: '#bbb' },
  emergencyModalActions:  { flexDirection: 'row', borderTopWidth: 1, borderTopColor: '#f0f0f0' },
  emergencyDismissBtn:    { flex: 1, paddingVertical: 16, alignItems: 'center' },
  emergencyDismissText:   { fontSize: 15, fontWeight: '600', color: '#888' },
  emergencyRespondBtn:    { flex: 1, overflow: 'hidden' },
  emergencyRespondGrad:   { paddingVertical: 16, alignItems: 'center' },
  emergencyRespondText:   { fontSize: 15, fontWeight: '800', color: '#fff' },
});
