// screens/ReportVolunteerScreen.tsx
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  Modal,
  TextInput,
  Alert,
  Platform,
  Image,
} from 'react-native';
import { collection, query, where, getDocs, addDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../firebaseConfig';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';

const REASON_OPTIONS = [
  'Inappropriate behaviour',
  'Fake check-ins',
  'Harassment',
  'No-show without notice',
  'Other',
];

export default function ReportVolunteerScreen({ onClose }: { onClose: () => void }) {
  const [volunteers, setVolunteers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedVolunteer, setSelectedVolunteer] = useState<any>(null);
  const [showReportModal, setShowReportModal] = useState(false);
  const [reason, setReason] = useState('');
  const [comments, setComments] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetchVolunteers();
  }, []);

  const fetchVolunteers = async () => {
    try {
      const q = query(collection(db, 'users'), where('role', '==', 'volunteer'));
      const snap = await getDocs(q);
      const vols = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setVolunteers(vols);
    } catch (error) {
      Alert.alert('Error', 'Failed to load volunteers');
    } finally {
      setLoading(false);
    }
  };

  const handleReport = async () => {
    if (!reason) {
      Alert.alert('Required', 'Please select a reason');
      return;
    }
    setSubmitting(true);
    try {
      await addDoc(collection(db, 'reports'), {
        type: 'volunteer',
        targetId: selectedVolunteer.id,
        targetName: selectedVolunteer.displayName || 'Unnamed',
        reporterId: auth.currentUser?.uid || null,
        reporterName: auth.currentUser?.displayName || 'Organization',
        reporterRole: 'organization',
        reason,
        comments: comments.trim() || '',
        status: 'pending',
        createdAt: serverTimestamp(),
      });
      Alert.alert('Report Sent', 'Thank you. Our team will review this volunteer.');
      setShowReportModal(false);
      setSelectedVolunteer(null);
      setReason('');
      setComments('');
      onClose();
    } catch (error) {
      Alert.alert('Error', 'Could not submit report');
    } finally {
      setSubmitting(false);
    }
  };

  const renderVolunteer = ({ item }: { item: any }) => (
    <TouchableOpacity
      style={styles.card}
      onPress={() => {
        setSelectedVolunteer(item);
        setShowReportModal(true);
      }}
      activeOpacity={0.8}
    >
      <View style={styles.avatar}>
        {item.profileImage ? (
          <Image source={{ uri: item.profileImage }} style={styles.image} />
        ) : (
          <View style={styles.placeholder}>
            <Text style={styles.initial}>{item.displayName?.charAt(0)?.toUpperCase() || '?'}</Text>
          </View>
        )}
      </View>
      <View style={styles.info}>
        <Text style={styles.name}>{item.displayName || 'Unnamed Volunteer'}</Text>
        <Text style={styles.location}>{item.location?.city}, {item.location?.province}</Text>
        <Text style={styles.stats}>❤️ {item.stats?.totalPoints || 0} pts • 📋 {item.stats?.completedOpportunities || 0} events</Text>
      </View>
      <Ionicons name="flag-outline" size={22} color="#C62828" />
    </TouchableOpacity>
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
      <LinearGradient colors={['#081411', '#1F7A4D']} style={styles.header}>
        <TouchableOpacity onPress={onClose} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Report Volunteer</Text>
        <View style={{ width: 40 }} />
      </LinearGradient>

      {volunteers.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyText}>No volunteers found.</Text>
        </View>
      ) : (
        <FlatList
          data={volunteers}
          keyExtractor={(item) => item.id}
          renderItem={renderVolunteer}
          contentContainerStyle={styles.list}
        />
      )}

      {/* Report Modal */}
      <Modal visible={showReportModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Report Volunteer</Text>
            <Text style={styles.modalName}>{selectedVolunteer?.displayName || 'Volunteer'}</Text>

            <Text style={styles.label}>Reason *</Text>
            <View style={styles.reasonContainer}>
              {REASON_OPTIONS.map((opt) => (
                <TouchableOpacity
                  key={opt}
                  style={[styles.reasonChip, reason === opt && styles.reasonChipSelected]}
                  onPress={() => setReason(opt)}
                >
                  <Text style={[styles.reasonText, reason === opt && styles.reasonTextSelected]}>{opt}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.label}>Additional comments (optional)</Text>
            <TextInput
              style={styles.commentsInput}
              placeholder="Describe what happened..."
              placeholderTextColor="#999"
              value={comments}
              onChangeText={setComments}
              multiline
              numberOfLines={4}
            />

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.modalBtn, styles.cancelBtn]}
                onPress={() => setShowReportModal(false)}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtn, styles.submitBtn]}
                onPress={handleReport}
                disabled={submitting}
              >
                {submitting ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.submitBtnText}>Submit Report</Text>
                )}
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
  header: {
    paddingTop: Platform.OS === 'ios' ? 58 : 48,
    paddingBottom: 20,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  backButton: { padding: 4 },
  headerTitle: { fontSize: 20, fontWeight: '800', color: '#fff' },
  list: { padding: 16, paddingBottom: 40 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  avatar: { marginRight: 14 },
  image: { width: 50, height: 50, borderRadius: 25 },
  placeholder: { width: 50, height: 50, borderRadius: 25, backgroundColor: '#EEF6EF', justifyContent: 'center', alignItems: 'center' },
  initial: { fontSize: 20, fontWeight: '700', color: '#1F7A4D' },
  info: { flex: 1 },
  name: { fontSize: 16, fontWeight: '700', color: '#1a1a1a', marginBottom: 4 },
  location: { fontSize: 13, color: '#888', marginBottom: 2 },
  stats: { fontSize: 12, color: '#666' },
  empty: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyText: { fontSize: 18, color: '#aaa' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  modalContent: { backgroundColor: '#fff', borderRadius: 28, padding: 24, width: '100%', maxWidth: 450 },
  modalTitle: { fontSize: 22, fontWeight: '800', textAlign: 'center', marginBottom: 8 },
  modalName: { fontSize: 16, color: '#666', textAlign: 'center', marginBottom: 20 },
  label: { fontSize: 15, fontWeight: '600', color: '#333', marginBottom: 8, marginTop: 12 },
  reasonContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  reasonChip: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 30, backgroundColor: '#f0f0f0', borderWidth: 1, borderColor: '#ddd' },
  reasonChipSelected: { backgroundColor: '#1F7A4D', borderColor: '#1F7A4D' },
  reasonText: { fontSize: 14, color: '#444' },
  reasonTextSelected: { color: '#fff', fontWeight: '600' },
  commentsInput: { borderWidth: 1.5, borderColor: '#e0e0e0', borderRadius: 16, padding: 14, fontSize: 15, minHeight: 100, textAlignVertical: 'top', backgroundColor: '#fafafa', color: '#1a1a1a' },
  modalActions: { flexDirection: 'row', gap: 12, marginTop: 24 },
  modalBtn: { flex: 1, paddingVertical: 14, borderRadius: 30, alignItems: 'center' },
  cancelBtn: { backgroundColor: '#f5f5f5', borderWidth: 1.5, borderColor: '#ddd' },
  cancelBtnText: { fontSize: 16, fontWeight: '600', color: '#666' },
  submitBtn: { backgroundColor: '#C62828' },
  submitBtnText: { fontSize: 16, fontWeight: '700', color: '#fff' },
});