// screens/OpportunityDetailScreen.tsx
// ✅ Correct when using hooks
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  Modal,
  Alert,
  Image,
  Linking,
  Platform,
  ScrollView,
  ViewStyle,
  TextStyle,
  ImageStyle,
} from 'react-native';
import {
  doc,
  getDoc,
  setDoc,
  Timestamp,
} from 'firebase/firestore';
import { auth, db } from '../firebaseConfig';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as Notifications from 'expo-notifications';

// Import this function from your ImageMapping.ts file
import { getCategoryImageUrl } from './ImageMapping';

function OpportunityDetailScreen({
  opportunity,
  onClose,
  onApplySuccess,
  isSaved,
  onToggleSave,
  onStartChat,
}: any) {
  const [loading, setLoading] = React.useState(false);
  const [applicationStatus, setApplicationStatus] = React.useState<string | null>(null);
  const [showAIExplanation, setShowAIExplanation] = React.useState(false);
  const [showOccurrencesLocal, setShowOccurrencesLocal] = React.useState(false);
  const [showOrgProfile, setShowOrgProfile] = React.useState(false);
  const [showReminderPicker, setShowReminderPicker] = React.useState(false);

  React.useEffect(() => {
    const checkApplication = async () => {
      if (!auth.currentUser) return;
      try {
        const appDoc = await getDoc(doc(db, 'applications', `${auth.currentUser.uid}_${opportunity.id}`));
        if (appDoc.exists()) {
          setApplicationStatus(appDoc.data().status);
        } else {
          setApplicationStatus(null);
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
    Alert.alert('✅ Reminder Set', `You will be notified ${minutesBefore} minute(s) before the event.`);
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
  const canJoinMeeting =
    opportunity.location?.isRemote === true &&
    !!opportunity.meetingLink &&
    (applicationStatus === 'approved' || applicationStatus === 'attended' || applicationStatus === 'completed');

  const handleJoinMeeting = () => {
    if (!opportunity.meetingLink) {
      Alert.alert('No meeting link', 'The organisation has not provided a meeting link for this opportunity yet.');
      return;
    }
    Linking.openURL(opportunity.meetingLink).catch(() => {
      Alert.alert('Error', 'Could not open the online session link.');
    });
  };

  return (
    <View style={detailStyles.container}>
      {/* BEAUTIFUL HERO IMAGE HEADER */}
      <View style={detailStyles.headerWithImage}>
        <Image
          source={{ uri: getCategoryImageUrl(opportunity.category || 'Community Development', 0) }}
          style={detailStyles.headerBackgroundImage}
        />
        <View style={detailStyles.headerOverlay} />
        
        {/* Back and Save buttons at top */}
        <View style={detailStyles.headerActions}>
          <TouchableOpacity onPress={onClose} style={detailStyles.headerButton}>
            <Ionicons name="arrow-back" size={24} color="#fff" />
          </TouchableOpacity>
          <TouchableOpacity onPress={onToggleSave} style={detailStyles.headerButton}>
            <Ionicons name={isSaved ? 'heart' : 'heart-outline'} size={24} color={isSaved ? '#FF5252' : '#fff'} />
          </TouchableOpacity>
        </View>
        
        {/* Title and org at bottom */}
        <View style={detailStyles.headerContent}>
          <Text style={detailStyles.headerTitle}>{opportunity.title}</Text>
          <Text style={detailStyles.headerOrg}>{opportunity.organizationName}</Text>
        </View>
      </View>

      {/* CONTENT SECTIONS */}
      <ScrollView style={detailStyles.scrollContent} showsVerticalScrollIndicator={false}>
        
        {/* DESCRIPTION */}
        <View style={detailStyles.sectionCard}>
          <View style={detailStyles.sectionHeader}>
            <Ionicons name="document-text-outline" size={20} color="#1F7A4D" />
            <Text style={detailStyles.sectionTitle}>Description</Text>
          </View>
          <Text style={detailStyles.description}>{opportunity.description}</Text>
        </View>

        {/* LOCATION */}
        <View style={detailStyles.sectionCard}>
          <View style={detailStyles.sectionHeader}>
            <Ionicons name="location-outline" size={20} color="#1F7A4D" />
            <Text style={detailStyles.sectionTitle}>Location</Text>
          </View>
          <Text style={detailStyles.infoText}>
            📍 {opportunity.location?.address || 'Not specified'} {opportunity.location?.city}, {opportunity.location?.province}
          </Text>
          {opportunity.location?.isRemote && (
            <>
              <View style={detailStyles.remoteTag}>
                <Ionicons name="globe-outline" size={14} color="#1F7A4D" />
                <Text style={detailStyles.remoteTagText}>Remote Available</Text>
              </View>
              {canJoinMeeting ? (
                <TouchableOpacity style={detailStyles.joinOnlineButton} onPress={handleJoinMeeting} activeOpacity={0.85}>
                  <LinearGradient colors={['#1F7A4D', '#081411']} style={detailStyles.joinOnlineGradient}>
                    <Ionicons name="videocam" size={18} color="#fff" />
                    <Text style={detailStyles.joinOnlineText}>Join Online Session</Text>
                    <Ionicons name="open-outline" size={15} color="#fff" />
                  </LinearGradient>
                </TouchableOpacity>
              ) : (
                <View style={detailStyles.remoteLockedBox}>
                  <Ionicons name="lock-closed-outline" size={14} color="#1B5E20" />
                  <Text style={detailStyles.remoteLockedText}>Meeting link unlocks after approval.</Text>
                </View>
              )}
            </>
          )}
        </View>

        {/* DATE & TIME */}
        <View style={detailStyles.sectionCard}>
          <View style={detailStyles.sectionHeader}>
            <Ionicons name="calendar-outline" size={20} color="#1F7A4D" />
            <Text style={detailStyles.sectionTitle}>Date & Time</Text>
          </View>
          <View style={detailStyles.dateRow}>
            <Ionicons name="time-outline" size={16} color="#666" />
            <Text style={detailStyles.infoText}>
              Start: {opportunity.startDateTime?.toDate().toLocaleString()}
            </Text>
          </View>
          <View style={detailStyles.dateRow}>
            <Ionicons name="time-outline" size={16} color="#666" />
            <Text style={detailStyles.infoText}>
              End: {opportunity.endDateTime?.toDate().toLocaleString()}
            </Text>
          </View>
        </View>

        {/* REQUIRED SKILLS */}
        {opportunity.requiredSkills?.length > 0 && (
          <View style={detailStyles.sectionCard}>
            <View style={detailStyles.sectionHeader}>
              <Ionicons name="star-outline" size={20} color="#1F7A4D" />
              <Text style={detailStyles.sectionTitle}>Required Skills</Text>
            </View>
            <View style={detailStyles.skillsContainer}>
              {opportunity.requiredSkills?.map((skill: string) => (
                <View key={skill} style={detailStyles.skillChip}>
                  <Text style={detailStyles.skillText}>{skill}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* CAPACITY */}
        <View style={detailStyles.sectionCard}>
          <View style={detailStyles.sectionHeader}>
            <Ionicons name="people-outline" size={20} color="#1F7A4D" />
            <Text style={detailStyles.sectionTitle}>Capacity</Text>
          </View>
          <View style={detailStyles.capacityBar}>
            <View 
              style={[
                detailStyles.capacityProgress, 
                { width: `${(opportunity.spotsFilled / (opportunity.capacity || 1)) * 100}%` }
              ]} 
            />
          </View>
          <Text style={detailStyles.capacityText}>
            {opportunity.spotsFilled} / {opportunity.capacity || '∞'} spots filled
          </Text>
        </View>

        {/* ACTION BUTTONS */}
        <View style={detailStyles.actionSection}>
          {!applicationStatus ? (
            <TouchableOpacity
              style={[detailStyles.applyButton, loading && detailStyles.buttonDisabled]}
              onPress={handleApply}
              disabled={loading}
              activeOpacity={0.85}
            >
              <LinearGradient
                colors={['#1F7A4D', '#081411']}
                style={detailStyles.applyGradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
              >
                {loading ? (
                  <ActivityIndicator color="#fff" size="large" />
                ) : (
                  <Text style={detailStyles.applyButtonText}>Apply Now</Text>
                )}
              </LinearGradient>
            </TouchableOpacity>
          ) : (
            <View style={[detailStyles.appliedBadge, { backgroundColor: statusInfo?.bgColor || '#EEF6EF' }]}>
              <Text style={[detailStyles.appliedText, { color: statusInfo?.color || '#1F7A4D' }]}>
                {statusInfo?.text || '✓ Applied'}
              </Text>
            </View>
          )}

          <TouchableOpacity style={detailStyles.messageButton} onPress={onStartChat}>
            <Ionicons name="chatbubble-outline" size={20} color="#1F7A4D" />
            <Text style={detailStyles.messageButtonText}>Message Organization</Text>
          </TouchableOpacity>

          {opportunity.isRecurring && (
            <TouchableOpacity style={detailStyles.secondaryButton} onPress={() => setShowOccurrencesLocal(true)}>
              <Ionicons name="calendar-outline" size={18} color="#1F7A4D" />
              <Text style={detailStyles.secondaryButtonText}>View Sessions</Text>
            </TouchableOpacity>
          )}

          {applicationStatus === 'approved' && (
            <TouchableOpacity style={detailStyles.secondaryButton} onPress={() => setShowReminderPicker(true)}>
              <Ionicons name="alarm-outline" size={18} color="#1F7A4D" />
              <Text style={detailStyles.secondaryButtonText}>Set Reminder</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity style={detailStyles.aiButton} onPress={() => setShowAIExplanation(true)}>
            <Ionicons name="bulb-outline" size={18} color="#FFD700" />
            <Text style={detailStyles.aiButtonText}>Explain with AI</Text>
          </TouchableOpacity>
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* REMINDER PICKER MODAL */}
      <Modal visible={showReminderPicker} transparent animationType="fade">
        <View style={detailStyles.reminderOverlay}>
          <View style={detailStyles.reminderBox}>
            <Text style={detailStyles.reminderTitle}>⏰ Remind me before the event</Text>
            {[
              { minutes: 180, label: '3 hours before' },
              { minutes: 120, label: '2 hours before' },
              { minutes: 30, label: '30 minutes before' },
            ].map(({ minutes, label }) => (
              <TouchableOpacity
                key={minutes}
                style={detailStyles.reminderOption}
                onPress={() => handleSetReminder(minutes)}
              >
                <Ionicons name="notifications-outline" size={18} color="#fff" />
                <Text style={detailStyles.reminderOptionText}>{label}</Text>
              </TouchableOpacity>
            ))}
            <TouchableOpacity
              style={[detailStyles.reminderOption, detailStyles.reminderOptionCancel]}
              onPress={() => setShowReminderPicker(false)}
            >
              <Text style={detailStyles.reminderOptionCancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

// ==================== PREMIUM STYLES ====================
const detailStyles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f0f8f5',
  } as ViewStyle,

  headerWithImage: {
    position: 'relative',
    height: 300,
    backgroundColor: '#081411',
    overflow: 'hidden',
    paddingTop: Platform.OS === 'ios' ? 40 : 20,
  } as ViewStyle,

  headerBackgroundImage: {
    width: '100%',
    height: '100%',
    position: 'absolute',
  } as ImageStyle,

  headerOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(27, 94, 32, 0.58)',
  } as ViewStyle,

  headerActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    position: 'absolute',
    top: Platform.OS === 'ios' ? 50 : 30,
    left: 20,
    right: 20,
    zIndex: 10,
  } as ViewStyle,

  headerButton: {
    backgroundColor: 'rgba(0,0,0,0.3)',
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
  } as ViewStyle,

  headerContent: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: 20,
    paddingBottom: 24,
  } as ViewStyle,

  headerTitle: {
    fontSize: 28,
    fontWeight: '800',
    color: '#fff',
    marginBottom: 6,
    lineHeight: 34,
  } as TextStyle,

  headerOrg: {
    fontSize: 16,
    color: 'rgba(255,255,255,0.92)',
    fontWeight: '600',
  } as TextStyle,

  scrollContent: {
    flex: 1,
    paddingTop: 16,
  } as ViewStyle,

  sectionCard: {
    backgroundColor: '#fff',
    borderRadius: 18,
    paddingHorizontal: 18,
    paddingVertical: 16,
    marginHorizontal: 16,
    marginBottom: 12,
    shadowColor: '#1F7A4D',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 3,
    borderLeftWidth: 5,
    borderLeftColor: '#1F7A4D',
  } as ViewStyle,

  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  } as ViewStyle,

  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#1a1a1a',
    marginLeft: 10,
    letterSpacing: 0.3,
  } as TextStyle,

  description: {
    fontSize: 15,
    lineHeight: 24,
    color: '#444',
  } as TextStyle,

  infoText: {
    fontSize: 15,
    color: '#555',
    marginBottom: 4,
    marginLeft: 6,
  } as TextStyle,

  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    paddingLeft: 6,
  } as ViewStyle,

  remoteTag: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EEF6EF',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    marginTop: 10,
  } as ViewStyle,

  remoteTagText: {
    fontSize: 13,
    color: '#1F7A4D',
    marginLeft: 6,
    fontWeight: '600',
  } as TextStyle,

  joinOnlineButton: {
    borderRadius: 14,
    overflow: 'hidden',
    marginTop: 12,
    shadowColor: '#1F7A4D',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 8,
    elevation: 4,
  } as ViewStyle,

  joinOnlineGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    gap: 8,
  } as ViewStyle,

  joinOnlineText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '800',
  } as TextStyle,

  remoteLockedBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F8EF',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 10,
    gap: 8,
  } as ViewStyle,

  remoteLockedText: {
    color: '#1B5E20',
    fontSize: 12,
    fontWeight: '700',
  } as TextStyle,

  skillsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  } as ViewStyle,

  skillChip: {
    backgroundColor: '#EDE7F6',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#D1C4E9',
  } as ViewStyle,

  skillText: {
    fontSize: 13,
    color: '#4527A0',
    fontWeight: '600',
  } as TextStyle,

  capacityBar: {
    backgroundColor: '#f0f0f0',
    height: 10,
    borderRadius: 10,
    overflow: 'hidden',
    marginBottom: 8,
  } as ViewStyle,

  capacityProgress: {
    height: 10,
    backgroundColor: '#1F7A4D',
    borderRadius: 10,
  } as ViewStyle,

  capacityText: {
    fontSize: 13,
    color: '#666',
    fontWeight: '600',
  } as TextStyle,

  actionSection: {
    paddingHorizontal: 16,
    gap: 10,
  } as ViewStyle,

  applyButton: {
    borderRadius: 18,
    overflow: 'hidden',
    shadowColor: '#1F7A4D',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 8,
  } as ViewStyle,

  applyGradient: {
    paddingVertical: 18,
    alignItems: 'center',
    justifyContent: 'center',
  } as ViewStyle,

  applyButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: 0.5,
  } as TextStyle,

  appliedBadge: {
    paddingVertical: 16,
    borderRadius: 16,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#1F7A4D',
  } as ViewStyle,

  appliedText: {
    fontSize: 15,
    fontWeight: '700',
  } as TextStyle,

  messageButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
    paddingVertical: 16,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: '#1F7A4D',
    gap: 8,
  } as ViewStyle,

  messageButtonText: {
    color: '#1F7A4D',
    fontSize: 15,
    fontWeight: '700',
  } as TextStyle,

  secondaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EEF6EF',
    paddingVertical: 14,
    borderRadius: 14,
    gap: 8,
  } as ViewStyle,

  secondaryButtonText: {
    color: '#1F7A4D',
    fontSize: 14,
    fontWeight: '700',
  } as TextStyle,

  aiButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFF8E1',
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#FFD700',
    gap: 8,
  } as ViewStyle,

  aiButtonText: {
    color: '#F57F17',
    fontSize: 14,
    fontWeight: '800',
  } as TextStyle,

  buttonDisabled: {
    opacity: 0.6,
  } as ViewStyle,

  reminderOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  } as ViewStyle,

  reminderBox: {
    backgroundColor: '#fff',
    borderRadius: 24,
    padding: 24,
    width: '100%',
  } as ViewStyle,

  reminderTitle: {
    fontSize: 20,
    fontWeight: '800',
    marginBottom: 20,
    textAlign: 'center',
    color: '#1a1a1a',
  } as TextStyle,

  reminderOption: {
    backgroundColor: '#1F7A4D',
    padding: 16,
    borderRadius: 14,
    marginBottom: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 10,
  } as ViewStyle,

  reminderOptionText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  } as TextStyle,

  reminderOptionCancel: {
    backgroundColor: '#f5f5f5',
  } as ViewStyle,

  reminderOptionCancelText: {
    color: '#666',
    fontSize: 16,
    fontWeight: '600',
  } as TextStyle,
});

export default OpportunityDetailScreen;
