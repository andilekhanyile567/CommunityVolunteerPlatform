// screens/ReportOrganizationScreen.tsx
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
  'Spam or fake opportunities',
  'Inappropriate content',
  'Harassment or abuse',
  'Fraud or scam',
  'Other',
];

interface ReportOrganizationScreenProps {
  organizationId?: string;
  organizationName?: string;
  opportunityId?: string;
  opportunityTitle?: string;
  onClose: () => void;
}

export default function ReportOrganizationScreen({
  organizationId,
  organizationName,
  opportunityId,
  opportunityTitle,
  onClose,
}: ReportOrganizationScreenProps) {
  const [organizations, setOrganizations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedOrg, setSelectedOrg] = useState<any>(null);
  const [showReportModal, setShowReportModal] = useState(false);
  const [reason, setReason] = useState('');
  const [comments, setComments] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // If launched from OpportunityDetailScreen, pre-select the org and open the modal directly
  const launchedFromOpportunity = Boolean(organizationId && organizationName);

  useEffect(() => {
    if (launchedFromOpportunity) {
      // Pre-populate selectedOrg from the passed props and show the modal immediately
      setSelectedOrg({ id: organizationId, displayName: organizationName });
      setShowReportModal(true);
      setLoading(false);
    } else {
      fetchOrganizations();
    }
  }, []);

  const fetchOrganizations = async () => {
    try {
      const q = query(collection(db, 'users'), where('role', '==', 'organization'));
      const snap = await getDocs(q);
      const orgs = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setOrganizations(orgs);
    } catch (error) {
      Alert.alert('Error', 'Failed to load organizations');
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
        type: 'organization',
        targetId: selectedOrg.id,
        targetName: selectedOrg.displayName || selectedOrg.name || 'Unnamed',
        reporterId: auth.currentUser?.uid || null,
        reporterName: auth.currentUser?.displayName || 'Anonymous',
        reason,
        comments: comments.trim() || '',
        // Include opportunity context when reported from an opportunity
        ...(opportunityId ? { opportunityId } : {}),
        ...(opportunityTitle ? { opportunityTitle } : {}),
        status: 'pending',
        createdAt: serverTimestamp(),
      });
      Alert.alert('Report Sent', 'Thank you. Our team will review this organisation.');
      setShowReportModal(false);
      setSelectedOrg(null);
      setReason('');
      setComments('');
      onClose();
    } catch (error) {
      Alert.alert('Error', 'Could not submit report');
    } finally {
      setSubmitting(false);
    }
  };

  const renderOrganization = ({ item }: { item: any }) => (
    <TouchableOpacity
      style={styles.orgCard}
      onPress={() => {
        setSelectedOrg(item);
        setShowReportModal(true);
      }}
      activeOpacity={0.8}
    >
      <View style={styles.orgAvatar}>
        {item.profileImage ? (
          <Image source={{ uri: item.profileImage }} style={styles.orgImage} />
        ) : (
          <View style={styles.orgPlaceholder}>
            <Text style={styles.orgInitial}>{item.displayName?.charAt(0)?.toUpperCase() || '?'}</Text>
          </View>
        )}
      </View>
      <View style={styles.orgInfo}>
        <Text style={styles.orgName}>{item.displayName || 'Unnamed Organisation'}</Text>
        <Text style={styles.orgLocation}>
          {item.location?.city}, {item.location?.province}
        </Text>
        {item.reportCount ? (
          <Text style={styles.orgFlagCount}>⚠️ Reported {item.reportCount} times</Text>
        ) : null}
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
        <Text style={styles.headerTitle}>Report Organization</Text>
        <View style={{ width: 40 }} />
      </LinearGradient>

      {/* Only show the org list when not launched from an opportunity */}
      {!launchedFromOpportunity && (
        organizations.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>No organisations found.</Text>
          </View>
        ) : (
          <FlatList
            data={organizations}
            keyExtractor={(item) => item.id}
            renderItem={renderOrganization}
            contentContainerStyle={styles.list}
          />
        )
      )}

      {/* Report Modal */}
      <Modal visible={showReportModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Report Organisation</Text>
            <Text style={styles.modalOrgName}>{selectedOrg?.displayName || 'Organisation'}</Text>
            {opportunityTitle ? (
              <Text style={styles.modalOpportunityName}>Re: {opportunityTitle}</Text>
            ) : null}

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
                onPress={() => {
                  setShowReportModal(false);
                  if (launchedFromOpportunity) onClose();
                }}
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
  headerTitle: { fontSize: 20, fontWeight: '800', color: '#fff', textAlign: 'center' },
  list: { padding: 16, paddingBottom: 40 },
  orgCard: {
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
  orgAvatar: { marginRight: 14 },
  orgImage: { width: 50, height: 50, borderRadius: 25 },
  orgPlaceholder: { width: 50, height: 50, borderRadius: 25, backgroundColor: '#EEF6EF', justifyContent: 'center', alignItems: 'center' },
  orgInitial: { fontSize: 20, fontWeight: '700', color: '#1F7A4D' },
  orgInfo: { flex: 1 },
  orgName: { fontSize: 16, fontWeight: '700', color: '#1a1a1a', marginBottom: 4 },
  orgLocation: { fontSize: 13, color: '#888' },
  orgFlagCount: { fontSize: 12, color: '#C62828', marginTop: 4 },
  empty: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyText: { fontSize: 18, color: '#aaa' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  modalContent: { backgroundColor: '#fff', borderRadius: 28, padding: 24, width: '100%', maxWidth: 450 },
  modalTitle: { fontSize: 22, fontWeight: '800', textAlign: 'center', marginBottom: 8 },
  modalOrgName: { fontSize: 16, color: '#666', textAlign: 'center', marginBottom: 4 },
  modalOpportunityName: { fontSize: 13, color: '#999', textAlign: 'center', marginBottom: 16 },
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