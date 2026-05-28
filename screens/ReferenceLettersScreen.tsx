// screens/ReferenceLettersScreen.tsx
import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Platform,
  Animated,
  StatusBar,
  Modal,
  ScrollView,
} from 'react-native';
import {
  collection,
  query,
  where,
  orderBy,
  getDocs,
  addDoc,
  Timestamp,
} from 'firebase/firestore';
import * as Print from 'expo-print';
import { auth, db } from '../firebaseConfig';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { savePdfDocument } from '../utils/savePdf';

interface ReferenceLettersScreenProps {
  onClose: () => void;
}

// ─── Helper to generate HTML for reference letter ───────────────────────────
const generateLetterHTML = (volunteerName: string, orgName: string, opportunityTitle: string, issueDate: string) => {
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<title>Reference Letter</title>
<style>
  body {
    font-family: 'Georgia', serif;
    padding: 48px;
    max-width: 700px;
    margin: 0 auto;
    color: #1a1a1a;
    line-height: 1.6;
  }
  .header {
    text-align: center;
    margin-bottom: 40px;
  }
  .org-name {
    font-size: 24px;
    font-weight: bold;
    color: #1F7A4D;
    margin-bottom: 8px;
  }
  .date {
    color: #555;
    font-size: 14px;
  }
  h2 {
    color: #1F7A4D;
    font-size: 20px;
    margin-top: 24px;
  }
  .letter-body {
    font-size: 16px;
    text-align: justify;
  }
  .signature {
    margin-top: 48px;
    border-top: 1px solid #ccc;
    padding-top: 20px;
    font-style: italic;
  }
</style>
</head>
<body>
<div class="header">
  <div class="org-name">${orgName}</div>
  <div class="date">${issueDate}</div>
</div>
<p>To Whom It May Concern,</p>
<div class="letter-body">
  <p>This letter is to confirm that <strong>${volunteerName}</strong> has successfully completed the volunteer opportunity "<strong>${opportunityTitle}</strong>" with our organisation.</p>
  <p>During their time with us, they demonstrated exceptional dedication, reliability, and a strong commitment to our cause. Their contributions were invaluable, and we wholeheartedly recommend them for any future volunteering or professional endeavors.</p>
  <p>We are grateful for their service and wish them continued success.</p>
</div>
<div class="signature">
  Sincerely,<br/>
  ${orgName} Team
</div>
</body>
</html>`;
};

// ─── Animated Card ────────────────────────────────────────────────────────────
function LetterCard({ item, index, onDownload }: { item: any; index: number; onDownload: (item: any) => void }) {
  const slideAnim = useRef(new Animated.Value(60)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 420,
        delay: index * 90,
        useNativeDriver: true,
      }),
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 420,
        delay: index * 90,
        useNativeDriver: true,
      }),
    ]).start();
  }, []);

  const handlePressIn = () => {
    Animated.spring(scaleAnim, { toValue: 0.975, useNativeDriver: true, speed: 30 }).start();
  };
  const handlePressOut = () => {
    Animated.spring(scaleAnim, { toValue: 1, useNativeDriver: true, speed: 30 }).start();
  };

  const dateStr = item.createdAt?.toDate
    ? item.createdAt.toDate().toLocaleDateString('en-ZA', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : '';

  return (
    <Animated.View
      style={[
        styles.cardWrapper,
        {
          opacity: fadeAnim,
          transform: [{ translateY: slideAnim }, { scale: scaleAnim }],
        },
      ]}
    >
      <View style={styles.cardAccent} />
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <LinearGradient colors={['#081411', '#1F7A4D']} style={styles.iconBadge} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
            <Ionicons name="document-text" size={20} color="#fff" />
          </LinearGradient>
          <View style={styles.metaBlock}>
            <Text style={styles.orgName} numberOfLines={1}>{item.organizationName}</Text>
            <Text style={styles.oppTitle} numberOfLines={1}>{item.opportunityTitle}</Text>
          </View>
          <View style={styles.statusChip}>
            <View style={styles.statusDot} />
            <Text style={styles.statusText}>Issued</Text>
          </View>
        </View>
        <View style={styles.divider} />
        <View style={styles.cardFooter}>
          <View style={styles.dateRow}>
            <Ionicons name="calendar-outline" size={13} color="#6B7280" />
            <Text style={styles.dateText}>{dateStr}</Text>
          </View>
          <TouchableOpacity
            style={styles.downloadBtn}
            onPress={() => onDownload(item)}
            onPressIn={handlePressIn}
            onPressOut={handlePressOut}
            activeOpacity={0.85}
          >
            <LinearGradient colors={['#1565C0', '#1976D2']} style={styles.downloadGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
              <Ionicons name="download-outline" size={15} color="#fff" />
              <Text style={styles.downloadText}>Download PDF</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      </View>
    </Animated.View>
  );
}

// ─── Main Screen ──────────────────────────────────────────────────────────────
export default function ReferenceLettersScreen({ onClose }: ReferenceLettersScreenProps) {
  const [letters, setLetters] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [requestModalVisible, setRequestModalVisible] = useState(false);
  const [completedOpps, setCompletedOpps] = useState<any[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const headerAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    fetchLetters();
    fetchCompletedOpportunities();
    Animated.timing(headerAnim, { toValue: 1, duration: 500, useNativeDriver: true }).start();
  }, []);

  const fetchLetters = async () => {
    if (!auth.currentUser) return;
    try {
      const q = query(
        collection(db, 'referenceLetters'),
        where('volunteerId', '==', auth.currentUser.uid),
        orderBy('createdAt', 'desc')
      );
      const snap = await getDocs(q);
      setLetters(snap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    } catch (error) {
      console.error('Error fetching reference letters:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchCompletedOpportunities = async () => {
    if (!auth.currentUser) return;
    try {
      const appsQuery = query(
        collection(db, 'applications'),
        where('volunteerId', '==', auth.currentUser.uid),
        where('status', '==', 'completed')
      );
      const snap = await getDocs(appsQuery);
      const opps = snap.docs.map(doc => {
        const data = doc.data();
        return {
          id: doc.id,
          opportunityTitle: data.opportunityTitle,
          organizationName: data.organizationName,
          organizationId: data.organizationId,
        };
      });
      setCompletedOpps(opps);
    } catch (error) {
      console.error('Error fetching completed opportunities:', error);
    }
  };

  const handleDownload = async (letter: any) => {
    try {
      const { uri } = await Print.printToFileAsync({ html: letter.content });
      const fileName = `ReferenceLetter_${String(letter.organizationName || 'Organisation').replace(/\s/g, '_')}.pdf`;
      await savePdfDocument(uri, fileName, 'Save Reference Letter');
      if (Platform.OS === 'android') {
        Alert.alert('Letter Saved', 'PDF saved to the folder you selected.');
      }
    } catch (error: any) {
      Alert.alert('Error', error.message);
    }
  };

  // Request a reference letter for a completed opportunity
  const requestReferenceLetter = async (opp: any) => {
    setSubmitting(true);
    try {
      // Create a request document in Firestore for the organisation to review
      await addDoc(collection(db, 'referenceLetterRequests'), {
        volunteerId: auth.currentUser?.uid,
        volunteerName: auth.currentUser?.displayName || 'Volunteer',
        organizationId: opp.organizationId,
        organizationName: opp.organizationName,
        opportunityTitle: opp.opportunityTitle,
        requestedAt: Timestamp.now(),
        status: 'pending', // 'pending', 'approved', 'rejected'
      });
      Alert.alert(
        'Request Sent',
        `Your reference letter request for "${opp.opportunityTitle}" has been sent to ${opp.organizationName}. They will review and issue the letter soon.`
      );
      setRequestModalVisible(false);
    } catch (error: any) {
      Alert.alert('Error', error.message);
    } finally {
      setSubmitting(false);
    }
  };

  // For demo / testing – generate a sample letter immediately (bypass organisation approval)
  const generateSampleLetter = async (opp: any) => {
    setSubmitting(true);
    try {
      const volunteerName = auth.currentUser?.displayName || 'Volunteer';
      const issueDate = new Date().toLocaleDateString('en-ZA', { year: 'numeric', month: 'long', day: 'numeric' });
      const htmlContent = generateLetterHTML(volunteerName, opp.organizationName, opp.opportunityTitle, issueDate);
      await addDoc(collection(db, 'referenceLetters'), {
        volunteerId: auth.currentUser?.uid,
        volunteerName: volunteerName,
        organizationId: opp.organizationId,
        organizationName: opp.organizationName,
        opportunityTitle: opp.opportunityTitle,
        content: htmlContent,
        createdAt: Timestamp.now(),
      });
      Alert.alert('Sample Letter Generated', 'A reference letter has been added to your list.');
      fetchLetters(); // refresh list
      setRequestModalVisible(false);
    } catch (error: any) {
      Alert.alert('Error', error.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <StatusBar barStyle="light-content" backgroundColor="#081411" />
        <LinearGradient colors={['#081411', '#1F7A4D']} style={StyleSheet.absoluteFill} />
        <ActivityIndicator size="large" color="#fff" />
        <Text style={styles.loadingText}>Loading letters…</Text>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" backgroundColor="#081411" />

      <Animated.View style={{ opacity: headerAnim }}>
        <LinearGradient colors={['#081411', '#1F7A4D', '#1F7A4D']} style={styles.header} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
          <View style={styles.circle1} />
          <View style={styles.circle2} />
          <View style={styles.headerContent}>
            <TouchableOpacity onPress={onClose} style={styles.backButton} activeOpacity={0.7}>
              <View style={styles.backBtnInner}>
                <Ionicons name="arrow-back" size={20} color="#fff" />
              </View>
            </TouchableOpacity>
            <View style={styles.headerCenter}>
              <Text style={styles.headerTitle}>Reference Letters</Text>
              {letters.length > 0 && (
                <View style={styles.countPill}>
                  <Text style={styles.countText}>{letters.length}</Text>
                </View>
              )}
            </View>
            <View style={{ width: 40 }} />
          </View>
          <Text style={styles.headerSub}>Your verified volunteering credentials</Text>
        </LinearGradient>
      </Animated.View>

      <FlatList
        data={letters}
        keyExtractor={item => item.id}
        renderItem={({ item, index }) => <LetterCard item={item} index={index} onDownload={handleDownload} />}
        contentContainerStyle={[styles.listContent, letters.length === 0 && styles.listContentEmpty]}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={<EmptyState />}
      />

      {/* Floating Action Button to request a new letter */}
      <TouchableOpacity style={styles.fab} onPress={() => setRequestModalVisible(true)} activeOpacity={0.85}>
        <LinearGradient colors={['#1F7A4D', '#081411']} style={styles.fabGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
          <Ionicons name="add" size={28} color="#fff" />
        </LinearGradient>
      </TouchableOpacity>

      {/* Request Modal */}
      <Modal visible={requestModalVisible} animationType="slide" transparent onRequestClose={() => setRequestModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <LinearGradient colors={['#081411', '#1F7A4D']} style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Request Reference Letter</Text>
              <TouchableOpacity onPress={() => setRequestModalVisible(false)} style={styles.modalClose}>
                <Ionicons name="close" size={24} color="#fff" />
              </TouchableOpacity>
            </LinearGradient>
            <ScrollView style={styles.modalBody}>
              {completedOpps.length === 0 ? (
                <View style={styles.noOpps}>
                  <Ionicons name="calendar-outline" size={48} color="#aaa" />
                  <Text style={styles.noOppsText}>No completed opportunities yet.</Text>
                  <Text style={styles.noOppsSub}>Complete an event to request a reference letter.</Text>
                </View>
              ) : (
                completedOpps.map((opp, idx) => (
                  <View key={idx} style={styles.oppItem}>
                    <View style={styles.oppInfo}>
                      <Text style={styles.oppTitle}>{opp.opportunityTitle}</Text>
                      <Text style={styles.oppOrg}>{opp.organizationName}</Text>
                    </View>
                    <View style={styles.oppActions}>
                      {/* Real request button */}
                      <TouchableOpacity
                        style={styles.requestBtn}
                        onPress={() => requestReferenceLetter(opp)}
                        disabled={submitting}
                      >
                        <Text style={styles.requestBtnText}>Request</Text>
                      </TouchableOpacity>
                      {/* For demo: generate sample immediately (remove in production if not wanted) */}
                      <TouchableOpacity
                        style={[styles.requestBtn, { backgroundColor: '#FFB300', marginLeft: 8 }]}
                        onPress={() => generateSampleLetter(opp)}
                        disabled={submitting}
                      >
                        <Text style={styles.requestBtnText}>Demo Generate</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ))
              )}
            </ScrollView>
            {submitting && <ActivityIndicator size="large" color="#1F7A4D" style={{ marginVertical: 20 }} />}
          </View>
        </View>
      </Modal>
    </View>
  );
}

// ─── Empty State ──────────────────────────────────────────────────────────────
function EmptyState() {
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.08, duration: 1200, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 1200, useNativeDriver: true }),
      ])
    ).start();
  }, []);

  return (
    <View style={styles.emptyContainer}>
      <Animated.View style={[styles.emptyIconRing, { transform: [{ scale: pulseAnim }] }]}>
        <LinearGradient colors={['#EEF6EF', '#C8E6C9']} style={styles.emptyIconBg} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
          <Ionicons name="document-text-outline" size={42} color="#1F7A4D" />
        </LinearGradient>
      </Animated.View>
      <Text style={styles.emptyTitle}>No Letters Yet</Text>
      <Text style={styles.emptyBody}>
        Tap the <Ionicons name="add-circle" size={16} color="#1F7A4D" /> button below to request a reference letter from an organisation after completing an event.
      </Text>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const ANDROID_TOP = (StatusBar.currentHeight ?? 24);

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#062E1C' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingText: { marginTop: 14, fontSize: 15, color: '#fff', fontWeight: '600', letterSpacing: 0.3 },
  header: {
    paddingTop: ANDROID_TOP + 12,
    paddingBottom: 24,
    paddingHorizontal: 20,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
    overflow: 'hidden',
    elevation: 10,
    shadowColor: '#081411',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 14,
  },
  circle1: { position: 'absolute', width: 160, height: 160, borderRadius: 80, backgroundColor: 'rgba(255,255,255,0.06)', top: -50, right: -30 },
  circle2: { position: 'absolute', width: 100, height: 100, borderRadius: 50, backgroundColor: 'rgba(255,255,255,0.04)', bottom: 10, left: -20 },
  headerContent: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  backButton: { width: 40 },
  backBtnInner: { width: 38, height: 38, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.18)', justifyContent: 'center', alignItems: 'center' },
  headerCenter: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerTitle: { fontSize: 20, fontWeight: '800', color: '#fff', letterSpacing: 0.2 },
  countPill: { backgroundColor: 'rgba(255,255,255,0.25)', borderRadius: 20, paddingHorizontal: 9, paddingVertical: 2 },
  countText: { fontSize: 13, fontWeight: '700', color: '#fff' },
  headerSub: { marginTop: 10, fontSize: 13, color: 'rgba(255,255,255,0.75)', letterSpacing: 0.2, textAlign: 'center' },
  listContent: { paddingHorizontal: 16, paddingTop: 20, paddingBottom: 80 }, // extra padding for FAB
  listContentEmpty: { flex: 1 },
  cardWrapper: { marginBottom: 14, flexDirection: 'row' },
  cardAccent: { width: 4, borderRadius: 4, backgroundColor: '#1F7A4D', marginRight: 10 },
  card: { flex: 1, backgroundColor: '#fff', borderRadius: 18, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 14, elevation: 3, shadowColor: '#081411', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.08, shadowRadius: 8 },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconBadge: { width: 44, height: 44, borderRadius: 13, justifyContent: 'center', alignItems: 'center' },
  metaBlock: { flex: 1 },
  orgName: { fontSize: 15, fontWeight: '800', color: '#111827', letterSpacing: 0.1 },
  oppTitle: { fontSize: 13, color: '#6B7280', marginTop: 3, fontWeight: '500' },
  statusChip: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#EEF6EF', borderRadius: 20, paddingHorizontal: 9, paddingVertical: 4, gap: 5 },
  statusDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#1F7A4D' },
  statusText: { fontSize: 11, fontWeight: '700', color: '#1F7A4D', letterSpacing: 0.2 },
  divider: { height: 1, backgroundColor: '#F3F4F6', marginVertical: 12 },
  cardFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dateText: { fontSize: 12, color: '#6B7280', fontWeight: '500' },
  downloadBtn: { borderRadius: 20, overflow: 'hidden', elevation: 2, shadowColor: '#1565C0', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.25, shadowRadius: 4 },
  downloadGradient: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, paddingHorizontal: 14, gap: 6 },
  downloadText: { color: '#fff', fontWeight: '700', fontSize: 13, letterSpacing: 0.2 },
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 40, paddingBottom: 60 },
  emptyIconRing: { marginBottom: 24 },
  emptyIconBg: { width: 96, height: 96, borderRadius: 28, justifyContent: 'center', alignItems: 'center' },
  emptyTitle: { fontSize: 20, fontWeight: '800', color: '#fff', marginBottom: 10, letterSpacing: 0.2 },
  emptyBody: { fontSize: 14, color: 'rgba(255,255,255,0.78)', textAlign: 'center', lineHeight: 22, fontWeight: '400' },
  fab: {
    position: 'absolute',
    bottom: 24,
    right: 24,
    borderRadius: 32,
    overflow: 'hidden',
    elevation: 6,
    shadowColor: '#081411',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
  },
  fabGradient: { width: 56, height: 56, borderRadius: 28, justifyContent: 'center', alignItems: 'center' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalSheet: { backgroundColor: '#fff', borderTopLeftRadius: 28, borderTopRightRadius: 28, maxHeight: '85%' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  modalTitle: { fontSize: 18, fontWeight: '800', color: '#fff' },
  modalClose: { padding: 4 },
  modalBody: { padding: 16, maxHeight: 500 },
  oppItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#f9f9f9', borderRadius: 16, padding: 14, marginBottom: 12 },
  oppInfo: { flex: 1 },
  oppModalTitle: { fontSize: 15, fontWeight: '700', color: '#1a1a1a' },
  oppOrg: { fontSize: 13, color: '#1F7A4D', marginTop: 2, fontWeight: '500' },
  oppActions: { flexDirection: 'row' },
  requestBtn: { backgroundColor: '#1F7A4D', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20 },
  requestBtnText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  noOpps: { alignItems: 'center', paddingVertical: 40 },
  noOppsText: { fontSize: 16, fontWeight: '600', color: '#888', marginTop: 12 },
  noOppsSub: { fontSize: 13, color: '#aaa', marginTop: 6, textAlign: 'center' },
});
