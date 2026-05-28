// screens/EventOccurrencesScreen.tsx
import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, Alert, ActivityIndicator, Modal, TextInput, Platform
} from 'react-native';
import { collection, query, where, getDocs, doc, updateDoc, arrayUnion, getDoc } from 'firebase/firestore';
import { auth, db } from '../firebaseConfig';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import * as Notifications from 'expo-notifications';
import RatingModal from '../components/RatingModal';

export default function EventOccurrencesScreen({ opportunity, onClose }: any) {
  const [occurrences, setOccurrences] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [applicationStatus, setApplicationStatus] = useState<string | null>(null);

  const [showRatingModal, setShowRatingModal] = useState(false);
  const [ratedOrganizationId, setRatedOrganizationId] = useState('');
  const [ratedOrganizationName, setRatedOrganizationName] = useState('');
  const [ratedOpportunityId, setRatedOpportunityId] = useState('');
  const [ratedOccurrenceId, setRatedOccurrenceId] = useState('');

  // Single‑rating guard
  const [hasRatedOpportunity, setHasRatedOpportunity] = useState(false);

  // Reminder states
  const [reminderOccurrenceId, setReminderOccurrenceId] = useState<string | null>(null);
  const [reminderDate, setReminderDate] = useState<Date | null>(null);

  // Absence modal states
  const [absenceModalVisible, setAbsenceModalVisible] = useState(false);
  const [absenceOccurrenceId, setAbsenceOccurrenceId] = useState<string | null>(null);
  const [absenceReason, setAbsenceReason] = useState('');

  useEffect(() => {
    fetchOccurrences();
    checkApplicationStatus();
    checkIfAlreadyRated();
  }, []);

  const fetchOccurrences = async () => {
    const q = query(collection(db, 'event_occurrences'), where('opportunityId', '==', opportunity.id));
    const snap = await getDocs(q);
    const docs: any[] = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    docs.sort((a, b) => a.occurrenceDate.seconds - b.occurrenceDate.seconds);
    setOccurrences(docs);
    setLoading(false);
  };

  const checkApplicationStatus = async () => {
    if (!auth.currentUser) return;
    const appDoc = await getDoc(doc(db, 'applications', `${auth.currentUser.uid}_${opportunity.id}`));
    if (appDoc.exists()) {
      setApplicationStatus(appDoc.data().status);
    }
  };

  const checkIfAlreadyRated = async () => {
    if (!auth.currentUser) return;
    const ratingId = `${auth.currentUser.uid}_${opportunity.id}`;
    const snap = await getDoc(doc(db, 'ratings', ratingId));
    setHasRatedOpportunity(snap.exists());
  };

  const handleRequestCheckIn = async (occurrenceId: string) => {
    if (!auth.currentUser) return;
    Alert.alert('Request Check‑In', 'The organization will confirm your attendance.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Request',
        onPress: async () => {
          try {
            const occRef = doc(db, 'event_occurrences', occurrenceId);
            await updateDoc(occRef, {
              checkInRequests: arrayUnion({
                volunteerId: auth.currentUser?.uid,
                volunteerName: auth.currentUser?.displayName || 'Volunteer',
                status: 'pending',
                requestedAt: new Date(),
              })
            });
            Alert.alert('Request Sent', 'Waiting for organization confirmation.');
            fetchOccurrences();
          } catch (error: any) {
            Alert.alert('Error', error.message);
          }
        }
      }
    ]);
  };

  // ----- ABSENCE LOGIC -----
  const handleOpenAbsenceModal = (occurrenceId: string) => {
    setAbsenceOccurrenceId(occurrenceId);
    setAbsenceReason('');
    setAbsenceModalVisible(true);
  };

  const handleSubmitAbsence = async () => {
    if (!absenceOccurrenceId || !auth.currentUser) return;
    try {
      const occRef = doc(db, 'event_occurrences', absenceOccurrenceId);
      await updateDoc(occRef, {
        checkInRequests: arrayUnion({
          volunteerId: auth.currentUser.uid,
          volunteerName: auth.currentUser.displayName || 'Volunteer',
          status: 'absent',
          reason: absenceReason.trim() || 'No reason provided',
          requestedAt: new Date(),
        })
      });
      Alert.alert('Absence Reported', 'Your absence has been noted.');
      setAbsenceModalVisible(false);
      fetchOccurrences();
    } catch (error: any) {
      Alert.alert('Error', error.message);
    }
  };

  const handleRate = (occurrenceId: string) => {
    setRatedOrganizationId(opportunity.organizationId);
    setRatedOrganizationName(opportunity.organizationName);
    setRatedOpportunityId(opportunity.id);
    setRatedOccurrenceId(occurrenceId);
    setShowRatingModal(true);
  };

  // ---- Reminder logic ----
  const handleSetReminder = async (minutesBefore: number) => {
    if (!reminderDate) return;
    const now = new Date();
    const triggerDate = new Date(reminderDate.getTime() - minutesBefore * 60 * 1000);

    if (triggerDate <= now) {
      Alert.alert('Cannot set reminder', 'The session is too soon for that lead time.');
      return;
    }

    await Notifications.scheduleNotificationAsync({
      content: {
        title: '⏰ Session Reminder',
        body: `${opportunity.title} starts in ${
          minutesBefore >= 60 ? `${minutesBefore / 60} hour(s)` : `${minutesBefore} minute(s)`
        }!`,
        data: { occurrenceId: reminderOccurrenceId, opportunityId: opportunity.id },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: triggerDate,
      },
    });

    Alert.alert('Reminder Set', `You will be notified ${minutesBefore} minute(s) before the session.`);
    setReminderOccurrenceId(null);
    setReminderDate(null);
  };

  const getVolunteerStatus = (item: any) => {
    const userId = auth.currentUser?.uid;
    if (!userId) return null;

    // Check all statuses – order matters: most recent first
    const requests = item.checkInRequests?.filter((r: any) => r.volunteerId === userId);
    if (!requests || requests.length === 0) return null;

    // Return the status of the newest request
    const sorted = [...requests].sort((a, b) => b.requestedAt - a.requestedAt);
    return sorted[0].status;
  };

  const getVolunteerRequest = (item: any) => {
    const userId = auth.currentUser?.uid;
    if (!userId) return null;
    const requests = item.checkInRequests?.filter((r: any) => r.volunteerId === userId);
    if (!requests || requests.length === 0) return null;
    const sorted = [...requests].sort((a, b) => b.requestedAt - a.requestedAt);
    return sorted[0];
  };

  const renderItem = ({ item }: any) => {
    const status = getVolunteerStatus(item);
    const request = getVolunteerRequest(item);
    const isApproved = applicationStatus === 'approved';

    return (
      <View style={styles.card}>
        <Text style={styles.date}>{item.occurrenceDate.toDate().toLocaleString()}</Text>
        <View style={styles.cardActions}>
          {!isApproved ? (
            <Text style={styles.notApproved}>You must be approved to check in.</Text>
          ) : status === 'confirmed' ? (
            <>
              <View style={styles.attendedBadge}><Text style={styles.attendedText}>✓ Confirmed</Text></View>
              {!hasRatedOpportunity && (
                <TouchableOpacity style={styles.rateButton} onPress={() => handleRate(item.id)}>
                  <Text style={styles.rateButtonText}>⭐ Rate</Text>
                </TouchableOpacity>
              )}
              {hasRatedOpportunity && (
                <View style={[styles.rateButton, { backgroundColor: '#EEF6EF' }]}>
                  <Text style={styles.rateButtonText}>✓ Rated</Text>
                </View>
              )}
            </>
          ) : status === 'pending' ? (
            <View style={styles.pendingBadge}><Text style={styles.pendingText}>⏳ Pending</Text></View>
          ) : status === 'rejected' ? (
            <View style={styles.rejectedBadge}><Text style={styles.rejectedText}>⛔ Rejected</Text></View>
          ) : status === 'absent' ? (
            <View style={styles.absentBadge}>
              <Text style={styles.absentText}>🚫 Absent</Text>
              {request?.reason && <Text style={styles.absentReason}>{request.reason}</Text>}
            </View>
          ) : (
            <>
              <TouchableOpacity style={styles.checkInButton} onPress={() => handleRequestCheckIn(item.id)}>
                <Text style={styles.checkInText}>Request Check‑In</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.absentButton} onPress={() => handleOpenAbsenceModal(item.id)}>
                <Text style={styles.absentButtonText}>Absent</Text>
              </TouchableOpacity>
            </>
          )}
          {/* Reminder icon (always shown if approved) */}
          {isApproved && (
            <TouchableOpacity
              style={styles.reminderIcon}
              onPress={() => {
                setReminderOccurrenceId(item.id);
                setReminderDate(item.occurrenceDate.toDate());
              }}
            >
              <Ionicons name="alarm-outline" size={22} color="#1F7A4D" />
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  };

  if (loading) return <ActivityIndicator size="large" color="#1F7A4D" style={styles.center} />;

  return (
    <View style={styles.container}>
      <LinearGradient colors={['#1F7A4D', '#081411']} style={styles.header}>
        <TouchableOpacity onPress={onClose} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Sessions</Text>
        <View style={{ width: 24 }} />
      </LinearGradient>
      <FlatList
        data={occurrences}
        keyExtractor={item => item.id}
        renderItem={renderItem}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={<Text style={styles.emptyText}>No sessions found.</Text>}
      />

      <RatingModal
        visible={showRatingModal}
        onClose={() => setShowRatingModal(false)}
        onSubmit={() => {
          setShowRatingModal(false);
          setHasRatedOpportunity(true);
        }}
        organizationId={ratedOrganizationId}
        organizationName={ratedOrganizationName}
        opportunityId={ratedOpportunityId}
        occurrenceId={ratedOccurrenceId}
      />

      {/* Reminder Picker Modal */}
      <Modal visible={reminderOccurrenceId !== null} transparent animationType="fade">
        <View style={styles.reminderOverlay}>
          <View style={styles.reminderBox}>
            <Text style={styles.reminderTitle}>Remind me before this session</Text>
            {[
              { minutes: 180, label: '3 hours before' },
              { minutes: 120, label: '2 hours before' },
              { minutes: 30, label: '30 minutes before' },
            ].map(({ minutes, label }) => (
              <TouchableOpacity
                key={minutes}
                style={styles.reminderOption}
                onPress={() => handleSetReminder(minutes)}
              >
                <Text style={styles.reminderOptionText}>{label}</Text>
              </TouchableOpacity>
            ))}
            <TouchableOpacity
              style={[styles.reminderOption, { backgroundColor: '#f5f5f5' }]}
              onPress={() => {
                setReminderOccurrenceId(null);
                setReminderDate(null);
              }}
            >
              <Text style={{ color: '#666', fontSize: 16, fontWeight: '600' }}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Absence Reason Modal */}
      <Modal visible={absenceModalVisible} transparent animationType="fade">
        <View style={styles.reminderOverlay}>
          <View style={styles.reminderBox}>
            <Text style={styles.reminderTitle}>Report Absence</Text>
            <Text style={styles.modalSubtitle}>Let the organization know why you can't attend (optional).</Text>
            <TextInput
              style={styles.absenceInput}
              placeholder="Reason (optional)"
              placeholderTextColor="#999"
              value={absenceReason}
              onChangeText={setAbsenceReason}
              multiline
              numberOfLines={3}
            />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <TouchableOpacity
                style={[styles.reminderOption, { flex: 1, marginRight: 8, backgroundColor: '#f5f5f5' }]}
                onPress={() => setAbsenceModalVisible(false)}
              >
                <Text style={{ color: '#666', fontSize: 16, fontWeight: '600' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.reminderOption, { flex: 1, marginLeft: 8 }]}
                onPress={handleSubmitAbsence}
              >
                <Text style={styles.reminderOptionText}>Submit</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#062E1C' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: { paddingTop: Platform.OS === 'ios' ? 50 : 48, paddingBottom: 20, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  backButton: { padding: 4 },
  headerTitle: { fontSize: 20, fontWeight: 'bold', color: '#fff' },
  listContent: { padding: 16 },
  emptyText: { textAlign: 'center', color: '#888', marginTop: 40 },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: '#e0e0e0' },
  date: { fontSize: 16, fontWeight: '500', marginBottom: 12 },
  cardActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', flexWrap: 'wrap' },
  checkInButton: { backgroundColor: '#1F7A4D', paddingHorizontal: 20, paddingVertical: 10, borderRadius: 8, marginRight: 8 },
  checkInText: { color: '#fff', fontWeight: '600' },
  attendedBadge: { backgroundColor: '#EEF6EF', paddingHorizontal: 20, paddingVertical: 10, borderRadius: 8, marginRight: 8 },
  attendedText: { color: '#1F7A4D', fontWeight: '600' },
  pendingBadge: { backgroundColor: '#FFF3E0', paddingHorizontal: 20, paddingVertical: 10, borderRadius: 8 },
  pendingText: { color: '#FFA000', fontWeight: '600' },
  rejectedBadge: { backgroundColor: '#FFEBEE', paddingHorizontal: 20, paddingVertical: 10, borderRadius: 8 },
  rejectedText: { color: '#C62828', fontWeight: '600' },
  absentBadge: { backgroundColor: '#F3E5F5', paddingHorizontal: 20, paddingVertical: 10, borderRadius: 8, marginRight: 8 },
  absentText: { color: '#6A1B9A', fontWeight: '600' },
  absentReason: { fontSize: 12, color: '#6A1B9A', marginTop: 4 },
  rateButton: { backgroundColor: '#FFD700', paddingHorizontal: 20, paddingVertical: 10, borderRadius: 8 },
  rateButtonText: { color: '#1a1a1a', fontWeight: '600' },
  notApproved: { fontSize: 14, color: '#888', fontStyle: 'italic' },
  absentButton: { backgroundColor: '#9C27B0', paddingHorizontal: 20, paddingVertical: 10, borderRadius: 8, marginLeft: 8 },
  absentButtonText: { color: '#fff', fontWeight: '600' },
  reminderIcon: { marginLeft: 10 },
  reminderOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  reminderBox: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 24,
    width: '85%',
  },
  reminderTitle: { fontSize: 18, fontWeight: '700', marginBottom: 16, textAlign: 'center' },
  modalSubtitle: { fontSize: 14, color: '#666', marginBottom: 16, textAlign: 'center' },
  absenceInput: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 12,
    padding: 12,
    fontSize: 15,
    minHeight: 80,
    textAlignVertical: 'top',
    marginBottom: 20,
    color: '#1a1a1a',
  },
  reminderOption: {
    backgroundColor: '#1F7A4D',
    padding: 14,
    borderRadius: 12,
    marginBottom: 10,
    alignItems: 'center',
  },
  reminderOptionText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});