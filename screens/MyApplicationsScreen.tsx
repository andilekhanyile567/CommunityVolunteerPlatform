// screens/VolunteerFeed.tsx
import React, { useState, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Modal,
  Alert,
  Linking,
} from 'react-native';
import { collection, query, where, getDocs, doc, getDoc, setDoc, orderBy } from 'firebase/firestore';
import { signOut } from 'firebase/auth';
import { auth, db } from '../firebaseConfig';

// ==================== AI Matching Algorithm ====================
function calculateMatchScore(volunteer: any, opportunity: any): number {
  let score = 0;

  // 1. Interest / Category match (40 points)
  if (volunteer.interests && opportunity.category) {
    if (volunteer.interests.includes(opportunity.category)) {
      score += 40;
    }
  }

  // 2. Skills match (30 points)
  if (volunteer.skills && opportunity.requiredSkills && opportunity.requiredSkills.length > 0) {
    const matching = volunteer.skills.filter((skill: string) =>
      opportunity.requiredSkills.includes(skill)
    ).length;
    score += (matching / opportunity.requiredSkills.length) * 30;
  }

  // 3. Location match (20 points)
  if (volunteer.location && opportunity.location) {
    const sameCity = volunteer.location.city?.toLowerCase() === opportunity.location.city?.toLowerCase();
    const sameProvince = volunteer.location.province?.toLowerCase() === opportunity.location.province?.toLowerCase();
    if (sameCity) score += 20;
    else if (sameProvince) score += 10;
  }

  // 4. Recency boost (10 points)
  if (opportunity.createdAt && opportunity.createdAt.seconds) {
    const daysOld = (Date.now() / 1000 - opportunity.createdAt.seconds) / 86400;
    if (daysOld < 7) score += 10;
    else if (daysOld < 30) score += 5;
  }

  return Math.min(Math.round(score), 100);
}

// ==================== Opportunity Detail Component ====================
function OpportunityDetailScreen({ opportunity, onClose, onApplySuccess }: any) {
  const [loading, setLoading] = useState(false);
  const [hasApplied, setHasApplied] = useState(false);

  React.useEffect(() => {
    const checkApplication = async () => {
      if (!auth.currentUser) return;
      try {
        const appDoc = await getDoc(doc(db, 'applications', `${auth.currentUser.uid}_${opportunity.id}`));
        setHasApplied(appDoc.exists());
      } catch (error) {
        // Ignore
      }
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

      setHasApplied(true);
      alert('Application submitted successfully!');
      if (onApplySuccess) onApplySuccess();
    } catch (error: any) {
      alert('Error: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={detailStyles.container}>
      <View style={detailStyles.header}>
        <TouchableOpacity onPress={onClose}>
          <Text style={detailStyles.backText}>← Back</Text>
        </TouchableOpacity>
        <Text style={detailStyles.headerTitle}>Opportunity</Text>
        <View style={{ width: 50 }} />
      </View>
      <FlatList
        data={[{ key: 'content' }]}
        renderItem={() => (
          <View style={detailStyles.content}>
            <Text style={detailStyles.title}>{opportunity.title}</Text>
            <Text style={detailStyles.orgName}>{opportunity.organizationName}</Text>

            <View style={detailStyles.section}>
              <Text style={detailStyles.sectionTitle}>Description</Text>
              <Text style={detailStyles.description}>{opportunity.description}</Text>
            </View>

            <View style={detailStyles.section}>
              <Text style={detailStyles.sectionTitle}>Location</Text>
              <Text style={detailStyles.infoText}>
                📍 {opportunity.location?.address || ''} {opportunity.location?.city}, {opportunity.location?.province}
              </Text>
              {opportunity.location?.isRemote && (
                <Text style={detailStyles.remoteTag}>🌐 Remote Available</Text>
              )}
            </View>

            <View style={detailStyles.section}>
              <Text style={detailStyles.sectionTitle}>Date & Time</Text>
              <Text style={detailStyles.infoText}>
                Start: {opportunity.startDateTime?.toDate().toLocaleString()}
              </Text>
              <Text style={detailStyles.infoText}>
                End: {opportunity.endDateTime?.toDate().toLocaleString()}
              </Text>
            </View>

            <View style={detailStyles.section}>
              <Text style={detailStyles.sectionTitle}>Required Skills</Text>
              <View style={detailStyles.skillsContainer}>
                {opportunity.requiredSkills?.map((skill: string) => (
                  <View key={skill} style={detailStyles.skillChip}>
                    <Text style={detailStyles.skillText}>{skill}</Text>
                  </View>
                ))}
              </View>
            </View>

            <View style={detailStyles.section}>
              <Text style={detailStyles.sectionTitle}>Capacity</Text>
              <Text style={detailStyles.infoText}>
                {opportunity.spotsFilled} / {opportunity.capacity || 'Unlimited'} spots filled
              </Text>
            </View>

            {!hasApplied ? (
              <TouchableOpacity
                style={[detailStyles.applyButton, loading && detailStyles.buttonDisabled]}
                onPress={handleApply}
                disabled={loading}
              >
                {loading ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={detailStyles.applyButtonText}>Apply Now</Text>
                )}
              </TouchableOpacity>
            ) : (
              <View style={detailStyles.appliedBadge}>
                <Text style={detailStyles.appliedText}>✓ Applied</Text>
              </View>
            )}
          </View>
        )}
      />
    </View>
  );
}

// ==================== My Applications Component ====================
function MyApplicationsScreen({ onClose }: { onClose: () => void }) {
  const [applications, setApplications] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchApplications();
  }, []);

  const fetchApplications = async () => {
    if (!auth.currentUser) return;
    try {
      const q = query(
        collection(db, 'applications'),
        where('volunteerId', '==', auth.currentUser.uid),
        orderBy('appliedAt', 'desc')
      );
      const snapshot = await getDocs(q);
      const rows = await Promise.all(snapshot.docs.map(async (docSnap) => {
        const app = { id: docSnap.id, ...docSnap.data() } as any;
        if (app.opportunityId) {
          try {
            const oppSnap = await getDoc(doc(db, 'opportunities', app.opportunityId));
            if (oppSnap.exists()) app.opportunity = { id: oppSnap.id, ...oppSnap.data() };
          } catch {}
        }
        return app;
      }));
      setApplications(rows);
    } catch (error) {
      console.error('Error fetching applications:', error);
    } finally {
      setLoading(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'approved': return '#1F7A4D';
      case 'rejected': return '#d32f2f';
      case 'completed': return '#1976D2';
      default: return '#FFA000';
    }
  };

  const renderApplication = ({ item }: { item: any }) => (
    <View style={appStyles.card}>
      <Text style={appStyles.title}>{item.opportunityTitle}</Text>
      <Text style={appStyles.orgName}>{item.organizationName}</Text>
      <View style={appStyles.statusContainer}>
        <View style={[appStyles.statusBadge, { backgroundColor: getStatusColor(item.status) }]}>
          <Text style={appStyles.statusText}>{item.status.toUpperCase()}</Text>
        </View>
      </View>
      <Text style={appStyles.date}>
        Applied: {item.appliedAt?.toDate().toLocaleDateString()}
      </Text>
      {item.status === 'rejected' && item.rejectionReason && (
        <View style={appStyles.reasonContainer}>
          <Text style={appStyles.reasonLabel}>Rejection Reason:</Text>
          <Text style={appStyles.reasonText}>{item.rejectionReason}</Text>
        </View>
      )}
      {item.opportunity?.location?.isRemote && (
        <View style={appStyles.remoteInfo}>
          <Text style={appStyles.remoteInfoText}>Remote opportunity</Text>
          {(item.status === 'approved' || item.status === 'attended' || item.status === 'completed') && item.opportunity?.meetingLink ? (
            <TouchableOpacity
              style={appStyles.joinButton}
              onPress={() => {
                Linking.openURL(item.opportunity.meetingLink).catch(() => {
                  Alert.alert('Error', 'Could not open the online session link.');
                });
              }}
              activeOpacity={0.85}
            >
              <Text style={appStyles.joinButtonText}>Join Online Session</Text>
            </TouchableOpacity>
          ) : (
            <Text style={appStyles.remoteLockedText}>Meeting link unlocks after approval.</Text>
          )}
        </View>
      )}
    </View>
  );

  if (loading) {
    return (
      <View style={appStyles.center}>
        <ActivityIndicator size="large" color="#1F7A4D" />
      </View>
    );
  }

  return (
    <View style={appStyles.container}>
      <View style={appStyles.header}>
        <TouchableOpacity onPress={onClose}>
          <Text style={appStyles.backText}>← Back</Text>
        </TouchableOpacity>
        <Text style={appStyles.headerTitle}>My Applications</Text>
        <View style={{ width: 50 }} />
      </View>
      <FlatList
        data={applications}
        keyExtractor={(item) => item.id}
        renderItem={renderApplication}
        contentContainerStyle={appStyles.listContent}
        ListEmptyComponent={
          <Text style={appStyles.emptyText}>No applications yet.</Text>
        }
      />
    </View>
  );
}

// ==================== Main VolunteerFeed Component ====================
export default function VolunteerFeed() {
  const [opportunities, setOpportunities] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedOpportunity, setSelectedOpportunity] = useState<any>(null);
  const [showApplications, setShowApplications] = useState(false);

  const fetchRecommendations = useCallback(async () => {
    if (!auth.currentUser) return;

    try {
      setError(null);
      const userDocRef = doc(db, 'users', auth.currentUser.uid);
      const userDocSnap = await getDoc(userDocRef);
      if (!userDocSnap.exists()) throw new Error('Volunteer profile not found');
      const volunteer = userDocSnap.data();

      const oppsQuery = query(
        collection(db, 'opportunities'),
        where('status', '==', 'active')
      );
      const oppsSnapshot = await getDocs(oppsQuery);

      const scored = oppsSnapshot.docs.map(doc => {
        const opp = doc.data();
        return {
          id: doc.id,
          ...opp,
          matchScore: calculateMatchScore(volunteer, opp),
        };
      });

      scored.sort((a, b) => b.matchScore - a.matchScore);
      setOpportunities(scored);
    } catch (err: any) {
      console.error('Error fetching recommendations:', err);
      setError(err.message || 'Failed to load opportunities');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchRecommendations();
  }, [fetchRecommendations]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchRecommendations();
  };

  const renderOpportunity = ({ item }: { item: any }) => (
    <TouchableOpacity
      style={styles.card}
      activeOpacity={0.7}
      onPress={() => setSelectedOpportunity(item)}
    >
      <View style={styles.cardHeader}>
        <Text style={styles.title}>{item.title}</Text>
        {item.matchScore !== undefined && (
          <View style={styles.scoreBadge}>
            <Text style={styles.scoreText}>{item.matchScore}% Match</Text>
          </View>
        )}
      </View>
      <Text style={styles.orgName}>{item.organizationName}</Text>
      <Text style={styles.description} numberOfLines={2}>{item.description}</Text>
      <View style={styles.detailsRow}>
        <Text style={styles.location}>📍 {item.location?.city}, {item.location?.province}</Text>
        <Text style={styles.spots}>
          👥 {item.spotsFilled}/{item.capacity || '∞'} spots
        </Text>
      </View>
      {item.requiredSkills?.length > 0 && (
        <Text style={styles.skills}>
          🛠️ {item.requiredSkills.slice(0, 3).join(', ')}
          {item.requiredSkills.length > 3 && '...'}
        </Text>
      )}
    </TouchableOpacity>
  );

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#1F7A4D" />
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>Error: {error}</Text>
        <TouchableOpacity style={styles.retryButton} onPress={fetchRecommendations}>
          <Text style={styles.retryText}>Retry</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.logoutButton} onPress={() => signOut(auth)}>
          <Text style={styles.logoutText}>Logout</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Discover</Text>
        <View style={styles.headerActions}>
          <TouchableOpacity onPress={() => setShowApplications(true)} style={styles.appsButton}>
            <Text style={styles.appsButtonText}>My Apps</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => signOut(auth)}>
            <Text style={styles.logoutText}>Logout</Text>
          </TouchableOpacity>
        </View>
      </View>
      <FlatList
        data={opportunities}
        keyExtractor={(item) => item.id}
        renderItem={renderOpportunity}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#1F7A4D']} />
        }
        ListEmptyComponent={
          <Text style={styles.emptyText}>No opportunities found. Check back later!</Text>
        }
      />

      {/* Opportunity Detail Modal */}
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
          />
        )}
      </Modal>

      {/* My Applications Modal */}
      <Modal
        visible={showApplications}
        animationType="slide"
        onRequestClose={() => setShowApplications(false)}
      >
        <MyApplicationsScreen onClose={() => setShowApplications(false)} />
      </Modal>
    </View>
  );
}

// ==================== Styles ====================
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#062E1C' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  headerTitle: { fontSize: 22, fontWeight: 'bold', color: '#1F7A4D' },
  headerActions: { flexDirection: 'row', alignItems: 'center' },
  appsButton: { marginRight: 16 },
  appsButtonText: { fontSize: 16, color: '#1F7A4D', fontWeight: '500' },
  logoutText: { color: '#d32f2f', fontSize: 16 },
  listContent: { padding: 16, paddingBottom: 32 },
  emptyText: { textAlign: 'center', color: '#888', marginTop: 40, fontSize: 16 },
  errorText: { color: '#d32f2f', fontSize: 16, marginBottom: 20, textAlign: 'center' },
  retryButton: { backgroundColor: '#1F7A4D', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 8, marginBottom: 12 },
  retryText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  logoutButton: { backgroundColor: '#f5f5f5', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 8, borderWidth: 1, borderColor: '#ddd' },
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e0e0e0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  title: { fontSize: 18, fontWeight: '600', flex: 1 },
  scoreBadge: { backgroundColor: '#1F7A4D', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  scoreText: { color: '#fff', fontSize: 12, fontWeight: '600' },
  orgName: { fontSize: 14, color: '#666', marginBottom: 8 },
  description: { fontSize: 14, color: '#444', marginBottom: 12, lineHeight: 20 },
  detailsRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  location: { fontSize: 13, color: '#1F7A4D' },
  spots: { fontSize: 13, color: '#666' },
  skills: { fontSize: 13, color: '#555' },
});

const detailStyles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#062E1C' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 20, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.12)' },
  backText: { fontSize: 18, color: '#A5D6A7' },
  headerTitle: { fontSize: 20, fontWeight: 'bold', color: '#fff' },
  content: { padding: 20, paddingBottom: 40 },
  title: { fontSize: 26, fontWeight: 'bold', marginBottom: 8, color: '#fff' },
  orgName: { fontSize: 18, color: 'rgba(255,255,255,0.76)', marginBottom: 20 },
  section: { marginBottom: 24 },
  sectionTitle: { fontSize: 18, fontWeight: '700', marginBottom: 8, color: '#DFF3D8' },
  description: { fontSize: 16, lineHeight: 24, color: 'rgba(255,255,255,0.86)' },
  infoText: { fontSize: 16, color: 'rgba(255,255,255,0.82)', marginBottom: 4 },
  remoteTag: { fontSize: 14, color: '#A5D6A7', marginTop: 4 },
  skillsContainer: { flexDirection: 'row', flexWrap: 'wrap' },
  skillChip: { backgroundColor: '#f0f0f0', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20, marginRight: 8, marginBottom: 8 },
  skillText: { fontSize: 14, color: '#333' },
  applyButton: { backgroundColor: '#1F7A4D', paddingVertical: 16, borderRadius: 8, alignItems: 'center', marginTop: 20 },
  applyButtonText: { color: '#fff', fontSize: 18, fontWeight: '600' },
  buttonDisabled: { opacity: 0.7 },
  appliedBadge: { backgroundColor: '#EEF6EF', paddingVertical: 16, borderRadius: 8, alignItems: 'center', marginTop: 20, borderWidth: 1, borderColor: '#1F7A4D' },
  appliedText: { color: '#1F7A4D', fontSize: 18, fontWeight: '600' },
});

const appStyles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#062E1C' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 20, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.12)' },
  backText: { fontSize: 18, color: '#A5D6A7' },
  headerTitle: { fontSize: 20, fontWeight: 'bold', color: '#fff' },
  listContent: { padding: 16 },
  emptyText: { textAlign: 'center', color: 'rgba(255,255,255,0.78)', marginTop: 40, fontSize: 16 },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 16, marginBottom: 16, borderWidth: 1, borderColor: '#e0e0e0' },
  title: { fontSize: 18, fontWeight: '600', marginBottom: 4 },
  orgName: { fontSize: 14, color: '#666', marginBottom: 12 },
  statusContainer: { flexDirection: 'row', marginBottom: 8 },
  statusBadge: { paddingHorizontal: 12, paddingVertical: 4, borderRadius: 20 },
  statusText: { color: '#fff', fontSize: 12, fontWeight: '600' },
  date: { fontSize: 13, color: '#888', marginBottom: 8 },
  reasonContainer: {
    backgroundColor: '#fef2f2',
    padding: 12,
    borderRadius: 8,
    marginTop: 8,
    borderLeftWidth: 3,
    borderLeftColor: '#d32f2f',
  },
  reasonLabel: { fontSize: 13, fontWeight: '600', color: '#d32f2f', marginBottom: 4 },
  reasonText: { fontSize: 14, color: '#333' },
  remoteInfo: {
    backgroundColor: '#F1F8EF',
    borderRadius: 12,
    padding: 12,
    marginTop: 10,
    borderWidth: 1,
    borderColor: '#C8E6C9',
  },
  remoteInfoText: { fontSize: 13, fontWeight: '800', color: '#1B5E20', marginBottom: 8 },
  remoteLockedText: { fontSize: 12, color: '#4D6B4A', fontWeight: '600' },
  joinButton: {
    backgroundColor: '#1F7A4D',
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center',
  },
  joinButtonText: { color: '#fff', fontSize: 13, fontWeight: '800' },
});
