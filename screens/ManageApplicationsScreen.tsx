// screens/ManageApplicationsScreen.tsx
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Modal,
  TextInput,
  ScrollView,
  Platform,
} from 'react-native';
import {
  collection,
  query,
  where,
  getDocs,
  doc,
  updateDoc,
  increment,
  serverTimestamp,
  getDoc,
  arrayUnion,
  addDoc,
} from 'firebase/firestore';
import { auth, db } from '../firebaseConfig';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import * as Print from 'expo-print';
import * as MailComposer from 'expo-mail-composer';
import VolunteerProfileView from './VolunteerProfileView';
import { addNotification } from '../utils/notifications';
import { logCheckIn } from '../utils/activityLogger';
import { fetchAiText } from '../utils/aiText';

interface ManageApplicationsScreenProps {
  opportunityId: string;
  opportunityTitle: string;
  opportunityStatus: string;
  onClose: () => void;
  initialFilter?: string;
  onViewVolunteer?: (volunteerId: string) => void;
}

export default function ManageApplicationsScreen({
  opportunityId,
  opportunityTitle,
  opportunityStatus,
  onClose,
  initialFilter,
}: ManageApplicationsScreenProps) {
  const [applications, setApplications] = useState<any[]>([]);
  const [filteredApplications, setFilteredApplications] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState<string | null>(null);
  const [rejectModalVisible, setRejectModalVisible] = useState(false);
  const [selectedAppId, setSelectedAppId] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [activeFilter, setActiveFilter] = useState<'all' | 'pending' | 'approved' | 'rejected' | 'completed' | 'attended' | 'noshow' | 'checkins'>(
    (initialFilter as any) || 'all'
  );
  const [selectedVolunteerId, setSelectedVolunteerId] = useState<string | null>(null);
  const [opportunity, setOpportunity] = useState<any>(null);
  const [checkInRequests, setCheckInRequests] = useState<any[]>([]);
  const [volunteerNames, setVolunteerNames] = useState<Record<string, string>>({});
  const [isEmergencyAlert, setIsEmergencyAlert] = useState(false);

  // ---- Endorsement state ----
  const [endorsementModalVisible, setEndorsementModalVisible] = useState(false);
  const [endorsementVolunteerId, setEndorsementVolunteerId] = useState<string | null>(null);
  const [endorsementVolunteerSkills, setEndorsementVolunteerSkills] = useState<string[]>([]);
  const [selectedEndorsementSkills, setSelectedEndorsementSkills] = useState<string[]>([]);

  // ---- Reference Letter state ----
  const [refLetterModalVisible, setRefLetterModalVisible] = useState(false);
  const [refLetterVolunteerId, setRefLetterVolunteerId] = useState<string | null>(null);
  const [refLetterDraft, setRefLetterDraft] = useState('');
  const [refLetterLoading, setRefLetterLoading] = useState(false);
  const [refLetterSaving, setRefLetterSaving] = useState(false);

  const isActive = opportunityStatus === 'active';

  useEffect(() => {
    fetchOpportunityAndApplications();
    fetchCheckInRequests();
  }, []);

  useEffect(() => {
    filterApplications();
  }, [applications, activeFilter]);

  // ✅ Sync emergency alert status
  const syncEmergencyAlertStatus = async (newStatus: string) => {
    try {
      const alertRef = doc(db, 'emergencyAlerts', opportunityId);
      const alertSnap = await getDoc(alertRef);
      if (alertSnap.exists()) {
        await updateDoc(alertRef, { status: newStatus });
        console.log('[ManageApps] Emergency alert status synced:', newStatus);
      }
    } catch (err) {
      console.warn('[ManageApps] Failed to sync emergency alert status:', err);
    }
  };

  const fetchVolunteerName = async (uid: string) => {
    if (volunteerNames[uid]) return volunteerNames[uid];
    try {
      const snap = await getDoc(doc(db, 'users', uid));
      if (snap.exists()) {
        const data = snap.data();
        const name = data.displayName || 'Volunteer';
        setVolunteerNames(prev => ({ ...prev, [uid]: name }));
        return name;
      }
    } catch (error) {
      console.error('Error fetching volunteer name:', error);
    }
    return 'Volunteer';
  };

  // ✅ Updated to load from emergencyAlerts if opportunity not found
  const fetchOpportunityAndApplications = async () => {
    try {
      let oppData: any = null;
      const oppSnap = await getDoc(doc(db, 'opportunities', opportunityId));
      if (oppSnap.exists()) {
        oppData = oppSnap.data();
        setIsEmergencyAlert(false);
      } else {
        // Fallback to emergency alert
        const alertSnap = await getDoc(doc(db, 'emergencyAlerts', opportunityId));
        if (alertSnap.exists()) {
          oppData = alertSnap.data();
          setIsEmergencyAlert(true);
          // Build a minimal opportunity object for display
          oppData = {
            ...oppData,
            startDateTime: oppData.createdAt,
            endDateTime: oppData.expiresAt,
            requiredSkills: [],
            category: 'Emergency Response',
            spotsFilled: 0,
            capacity: 100,
            location: {
              latitude: oppData.latitude,
              longitude: oppData.longitude,
              address: '',
              city: oppData.city || '',
              province: oppData.province || '',
            },
          };
        }
      }
      setOpportunity(oppData);

      const q = query(
        collection(db, 'applications'),
        where('opportunityId', '==', opportunityId)
      );
      const snapshot = await getDocs(q);
      const apps = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));

      const enrichedApps = await Promise.all(
        apps.map(async (app: any) => {
          const volunteerSnap = await getDoc(doc(db, 'users', app.volunteerId));
          const volunteer = volunteerSnap.data();
          const matchScore = calculateMatchScore(volunteer, oppData);
          const skillsMatch = calculateSkillsMatch(volunteer, oppData);
          const name = await fetchVolunteerName(app.volunteerId);
          return { ...app, volunteer, matchScore, skillsMatch, volunteerName: name };
        })
      );

      setApplications(enrichedApps);
    } catch (error) {
      console.error('Error fetching applications:', error);
      Alert.alert('Error', 'Failed to load applications');
    } finally {
      setLoading(false);
    }
  };

  const fetchCheckInRequests = async () => {
    try {
      const occQuery = query(
        collection(db, 'event_occurrences'),
        where('opportunityId', '==', opportunityId)
      );
      const occSnap = await getDocs(occQuery);
      const requests: any[] = [];

      for (const docSnap of occSnap.docs) {
        const data = docSnap.data();
        if (data.checkInRequests) {
          for (const req of data.checkInRequests) {
            if (req.status === 'pending') {
              const name = await fetchVolunteerName(req.volunteerId);
              requests.push({
                ...req,
                volunteerName: name,
                occurrenceId: docSnap.id,
                occurrenceDate: data.occurrenceDate,
              });
            }
          }
        }
      }

      setCheckInRequests(requests);
    } catch (error) {
      console.error('Error fetching check-in requests:', error);
    }
  };

  const calculateMatchScore = (volunteer: any, opportunityData: any): number => {
    if (!volunteer || !opportunityData) return 0;
    let score = 0;
    if (volunteer.interests && opportunityData.category) {
      if (volunteer.interests.includes(opportunityData.category)) score += 40;
    }
    if (volunteer.skills && opportunityData.requiredSkills && opportunityData.requiredSkills.length > 0) {
      const matching = volunteer.skills.filter((s: string) => opportunityData.requiredSkills.includes(s)).length;
      score += (matching / opportunityData.requiredSkills.length) * 30;
    }
    if (volunteer.location && opportunityData.location) {
      const sameCity = volunteer.location.city?.toLowerCase() === opportunityData.location.city?.toLowerCase();
      const sameProvince = volunteer.location.province?.toLowerCase() === opportunityData.location.province?.toLowerCase();
      if (sameCity) score += 20;
      else if (sameProvince) score += 10;
    }
    if (volunteer.stats?.completedOpportunities > 0) score += 10;
    return Math.min(Math.round(score), 100);
  };

  const calculateSkillsMatch = (volunteer: any, opportunityData: any): number => {
    if (!volunteer?.skills || !opportunityData?.requiredSkills?.length) return 0;
    const matching = volunteer.skills.filter((s: string) => opportunityData.requiredSkills.includes(s)).length;
    return Math.round((matching / opportunityData.requiredSkills.length) * 100);
  };

  const filterApplications = () => {
    if (activeFilter === 'all') {
      setFilteredApplications(applications);
    } else if (activeFilter !== 'checkins') {
      setFilteredApplications(applications.filter(app => app.status === activeFilter));
    }
  };

  // ----- handleApprove -----
  const handleApprove = async (application: any) => {
    if (!isActive) {
      Alert.alert('Cannot Approve', 'This opportunity is not active.');
      return;
    }
    setProcessing(application.id);
    try {
      const appRef = doc(db, 'applications', application.id);
      await updateDoc(appRef, { status: 'approved', updatedAt: new Date() });

      if (!isEmergencyAlert) {
        const oppRef = doc(db, 'opportunities', opportunityId);
        await updateDoc(oppRef, { spotsFilled: increment(1) });
      }

      setApplications(prev =>
        prev.map(app => (app.id === application.id ? { ...app, status: 'approved' } : app))
      );

      await addNotification({
        userId: application.volunteerId,
        title: 'Application Approved',
        body: `Your application for "${opportunityTitle}" has been approved.`,
        data: { opportunityId, screen: 'applications' },
      });

      Alert.alert('Success', 'Application approved');
    } catch (error: any) {
      Alert.alert('Error', error.message);
    } finally {
      setProcessing(null);
    }
  };

  const openRejectModal = (application: any) => {
    if (!isActive) {
      Alert.alert('Cannot Reject', 'This opportunity is not active.');
      return;
    }
    setSelectedAppId(application.id);
    setRejectionReason('');
    setRejectModalVisible(true);
  };

  const handleReject = async () => {
    if (!selectedAppId) return;
    if (!rejectionReason.trim()) {
      Alert.alert('Required', 'Please provide a reason for rejection');
      return;
    }

    const application = applications.find(a => a.id === selectedAppId);
    if (!application) return;

    setProcessing(selectedAppId);
    try {
      const appRef = doc(db, 'applications', selectedAppId);
      await updateDoc(appRef, {
        status: 'rejected',
        rejectionReason: rejectionReason.trim(),
        updatedAt: new Date(),
      });

      if (application.status === 'approved' && !isEmergencyAlert) {
        const oppRef = doc(db, 'opportunities', opportunityId);
        await updateDoc(oppRef, { spotsFilled: increment(-1) });
      }

      setApplications(prev =>
        prev.map(app =>
          app.id === selectedAppId
            ? { ...app, status: 'rejected', rejectionReason: rejectionReason.trim() }
            : app
        )
      );

      await addNotification({
        userId: application.volunteerId,
        title: 'Application Update',
        body: `Your application for "${opportunityTitle}" was not selected. Reason: ${rejectionReason.trim()}`,
        data: { opportunityId, screen: 'applications' },
      });

      setRejectModalVisible(false);
      setSelectedAppId(null);
      setRejectionReason('');
      Alert.alert('Success', 'Application rejected');
    } catch (error: any) {
      Alert.alert('Error', error.message);
    } finally {
      setProcessing(null);
    }
  };

  // ----- handleAttendance (trigger endorsement after) -----
  const handleAttendance = async (application: any, attended: boolean) => {
    if (!isActive) {
      Alert.alert('Cannot Update', 'This opportunity is not active.');
      return;
    }
    const newStatus = attended ? 'completed' : 'noshow';
    Alert.alert(
      attended ? 'Mark as Completed' : 'Mark as No-Show',
      `Did ${application.volunteerName} ${attended ? 'complete' : 'not show up for'} this opportunity?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm',
          onPress: async () => {
            setProcessing(application.id);
            try {
              const appRef = doc(db, 'applications', application.id);
              await updateDoc(appRef, { status: newStatus, updatedAt: new Date() });

              if (attended) {
                const volunteerRef = doc(db, 'users', application.volunteerId);
                const volunteerSnap = await getDoc(volunteerRef);
                const volunteerData = volunteerSnap.data();
                const currentStats = volunteerData?.stats || {};

                let hours = 2;
                if (opportunity?.startDateTime?.seconds && opportunity?.endDateTime?.seconds) {
                  hours = (opportunity.endDateTime.seconds - opportunity.startDateTime.seconds) / 3600;
                }
                const pointsEarned = Math.round(hours * 10);

                const today = new Date();
                today.setHours(0, 0, 0, 0);
                const lastParticipation = currentStats.lastParticipationDate?.toDate();
                let newStreak = currentStats.currentStreak || 0;
                let longestStreak = currentStats.longestStreak || 0;

                if (!lastParticipation) {
                  newStreak = 1;
                } else {
                  const lastDate = new Date(lastParticipation);
                  lastDate.setHours(0, 0, 0, 0);
                  const diffDays = Math.floor((today.getTime() - lastDate.getTime()) / (1000 * 60 * 60 * 24));
                  if (diffDays === 0) {
                    newStreak = currentStats.currentStreak || 0;
                  } else if (diffDays <= 7) {
                    newStreak = (currentStats.currentStreak || 0) + 1;
                  } else {
                    newStreak = 1;
                  }
                }
                longestStreak = Math.max(newStreak, longestStreak);

                await updateDoc(volunteerRef, {
                  'stats.totalHours': increment(hours),
                  'stats.totalPoints': increment(pointsEarned),
                  'stats.completedOpportunities': increment(1),
                  'stats.peopleHelped': increment(Math.round(hours * 5)),
                  'stats.co2Offset': increment(Math.round(hours * 2)),
                  'stats.currentStreak': newStreak,
                  'stats.longestStreak': longestStreak,
                  'stats.lastParticipationDate': serverTimestamp(),
                });

                // Log activity for pulse map
                const location = opportunity?.location;
                if (location?.latitude && location?.longitude) {
                  await addDoc(collection(db, 'activityLogs'), {
                    type: 'checkin',
                    coordinates: {
                      latitude: location.latitude,
                      longitude: location.longitude,
                    },
                    timestamp: serverTimestamp(),
                    opportunityTitle: opportunityTitle,
                    organizationName: opportunity?.organizationName || '',
                  });
                }

                await logCheckIn(application.volunteerId, opportunityId, 'attended');
                await syncEmergencyAlertStatus('completed');

                await addNotification({
                  userId: application.volunteerId,
                  title: 'Event Completed',
                  body: `You have completed "${opportunityTitle}". Great job!`,
                  data: { opportunityId, screen: 'applications' },
                });

                // Open endorsement modal
                setEndorsementVolunteerId(application.volunteerId);
                setEndorsementVolunteerSkills(volunteerData?.skills || []);
                setSelectedEndorsementSkills([]);
                setEndorsementModalVisible(true);
              }

              setApplications(prev =>
                prev.map(app => (app.id === application.id ? { ...app, status: newStatus } : app))
              );
              Alert.alert('Success', `Marked as ${newStatus === 'completed' ? 'Completed' : 'No-Show'}`);
            } catch (error: any) {
              Alert.alert('Error', error.message);
            } finally {
              setProcessing(null);
            }
          },
        },
      ]
    );
  };

  const handleConfirmCheckIn = async (request: any) => {
    Alert.alert('Confirm Attendance', `Confirm that ${request.volunteerName} completed this session?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Confirm',
        onPress: async () => {
          setProcessing(request.volunteerId);
          try {
            const occRef = doc(db, 'event_occurrences', request.occurrenceId);
            const occSnap = await getDoc(occRef);
            const occData = occSnap.data();
            if (!occData) return;

            const updatedRequests = occData.checkInRequests.map((r: any) =>
              r.volunteerId === request.volunteerId && r.status === 'pending'
                ? { ...r, status: 'confirmed', confirmedAt: new Date() }
                : r
            );
            await updateDoc(occRef, {
              checkInRequests: updatedRequests,
              attendees: arrayUnion(request.volunteerId),
            });

            const volunteerRef = doc(db, 'users', request.volunteerId);
            const volunteerSnap = await getDoc(volunteerRef);
            const volunteerData = volunteerSnap.data();
            const currentStats = volunteerData?.stats || {};

            let hours = 2;
            if (opportunity?.startDateTime?.seconds && opportunity?.endDateTime?.seconds) {
              hours = (opportunity.endDateTime.seconds - opportunity.startDateTime.seconds) / 3600;
            }
            const pointsEarned = Math.round(hours * 10);

            const today = new Date();
            today.setHours(0, 0, 0, 0);
            const lastParticipation = currentStats.lastParticipationDate?.toDate();
            let newStreak = currentStats.currentStreak || 0;
            let longestStreak = currentStats.longestStreak || 0;

            if (!lastParticipation) {
              newStreak = 1;
            } else {
              const lastDate = new Date(lastParticipation);
              lastDate.setHours(0, 0, 0, 0);
              const diffDays = Math.floor((today.getTime() - lastDate.getTime()) / (1000 * 60 * 60 * 24));
              if (diffDays === 0) {
                newStreak = currentStats.currentStreak || 0;
              } else if (diffDays <= 7) {
                newStreak = (currentStats.currentStreak || 0) + 1;
              } else {
                newStreak = 1;
              }
            }
            longestStreak = Math.max(newStreak, longestStreak);

            await updateDoc(volunteerRef, {
              'stats.totalHours': increment(hours),
              'stats.totalPoints': increment(pointsEarned),
              'stats.completedOpportunities': increment(1),
              'stats.peopleHelped': increment(Math.round(hours * 5)),
              'stats.co2Offset': increment(Math.round(hours * 2)),
              'stats.currentStreak': newStreak,
              'stats.longestStreak': longestStreak,
              'stats.lastParticipationDate': serverTimestamp(),
            });

            const location = opportunity?.location;
            if (location?.latitude && location?.longitude) {
              await addDoc(collection(db, 'activityLogs'), {
                type: 'checkin',
                coordinates: {
                  latitude: location.latitude,
                  longitude: location.longitude,
                },
                timestamp: serverTimestamp(),
                opportunityTitle: opportunityTitle,
                organizationName: opportunity?.organizationName || '',
              });
            }

            await logCheckIn(request.volunteerId, opportunityId, 'attended');
            await syncEmergencyAlertStatus('completed');

            const appId = `${request.volunteerId}_${opportunityId}`;
            const appSnap = await getDoc(doc(db, 'applications', appId));
            if (appSnap.exists() && appSnap.data().status === 'approved') {
              await updateDoc(doc(db, 'applications', appId), { status: 'completed', updatedAt: new Date() });
              setApplications(prev =>
                prev.map(app => (app.id === appId ? { ...app, status: 'completed' } : app))
              );

              await addNotification({
                userId: request.volunteerId,
                title: 'Check‑In Confirmed',
                body: `Your attendance for "${opportunityTitle}" has been confirmed.`,
                data: { opportunityId, screen: 'applications' },
              });
            }

            setEndorsementVolunteerId(request.volunteerId);
            setEndorsementVolunteerSkills(volunteerData?.skills || []);
            setSelectedEndorsementSkills([]);
            setEndorsementModalVisible(true);

            Alert.alert('Success', 'Attendance confirmed and application completed!');
            fetchCheckInRequests();
          } catch (error: any) {
            Alert.alert('Error', error.message);
          } finally {
            setProcessing(null);
          }
        },
      },
    ]);
  };

  const handleRejectCheckIn = async (request: any) => {
    Alert.alert('Reject Check‑In', `Reject attendance request from ${request.volunteerName}?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Reject',
        style: 'destructive',
        onPress: async () => {
          setProcessing(request.volunteerId);
          try {
            const occRef = doc(db, 'event_occurrences', request.occurrenceId);
            const occSnap = await getDoc(occRef);
            const occData = occSnap.data();
            if (!occData) return;

            const updatedRequests = occData.checkInRequests.map((r: any) =>
              r.volunteerId === request.volunteerId && r.status === 'pending'
                ? { ...r, status: 'rejected' }
                : r
            );
            await updateDoc(occRef, { checkInRequests: updatedRequests });
            Alert.alert('Success', 'Check‑in request rejected.');
            fetchCheckInRequests();
          } catch (error: any) {
            Alert.alert('Error', error.message);
          } finally {
            setProcessing(null);
          }
        },
      },
    ]);
  };

  // ----- Endorsement save -----
  const handleSaveEndorsements = async () => {
    if (!endorsementVolunteerId || selectedEndorsementSkills.length === 0) {
      setEndorsementModalVisible(false);
      return;
    }
    try {
      const promises = selectedEndorsementSkills.map(skill =>
        addDoc(collection(db, 'users', endorsementVolunteerId, 'endorsements'), {
          skill,
          organizationId: auth.currentUser?.uid,
          organizationName: auth.currentUser?.displayName || 'Organization',
          opportunityId,
          timestamp: serverTimestamp(),
        })
      );
      await Promise.all(promises);
      Alert.alert('Endorsed', `Skills endorsed successfully!`);
    } catch (error: any) {
      Alert.alert('Error', error.message);
    } finally {
      setEndorsementModalVisible(false);
    }
  };

  // ----- Reference Letter functions (EMAIL VERSION) -----
  const handleOpenRefLetter = async (volunteerId: string) => {
    setRefLetterVolunteerId(volunteerId);
    setRefLetterDraft('');
    setRefLetterModalVisible(true);
    setRefLetterLoading(true);
    let fallbackDisplayName = 'Volunteer';
    let fallbackStats: any = {};
    let fallbackOrgName = auth.currentUser?.displayName || 'Organization';

    try {
      const userSnap = await getDoc(doc(db, 'users', volunteerId));
      const userData = userSnap.data() || {};
      const displayName = userData.displayName || 'Volunteer';
      const stats = userData.stats || {};
      fallbackDisplayName = displayName;
      fallbackStats = stats;

      const endorsementsSnap = await getDocs(collection(db, 'users', volunteerId, 'endorsements'));
      const endorsedSkills = endorsementsSnap.docs.map(d => d.data().skill).join(', ');

      const ratingSnap = await getDoc(doc(db, 'ratings', `${volunteerId}_${opportunityId}`));
      const rating = ratingSnap.exists() ? ratingSnap.data().rating : null;

      const orgName = auth.currentUser?.displayName || 'Organization';
      fallbackOrgName = orgName;

      const prompt = `Write a professional reference letter for a volunteer named ${displayName} who completed an event called "${opportunityTitle}" organized by ${orgName}. Use the following details:

- Total hours volunteered: ${stats.totalHours || 0}
- Events completed: ${stats.completedOpportunities || 0}
- People helped: ${stats.peopleHelped || 0}
- CO₂ offset: ${stats.co2Offset || 0} kg
- Endorsed skills: ${endorsedSkills || 'None'}
- Rating given by volunteer to organization: ${rating ? rating + '/5' : 'Not rated'}

The letter should be 2-3 paragraphs, formal, and highlight the volunteer's positive impact, reliability, and skills. Address it "To Whom It May Concern". Do NOT include placeholders like [Your Name], just write the body.`;

      const text = await fetchAiText(prompt);
      setRefLetterDraft(text);
    } catch (error) {
      setRefLetterDraft(`To Whom It May Concern,\n\nThis letter confirms that ${fallbackDisplayName} completed the volunteer opportunity "${opportunityTitle}" with ${fallbackOrgName}. During this event, they contributed their time, demonstrated reliability, and supported the goals of the organization with a positive attitude.\n\nTheir volunteer record reflects ${fallbackStats.totalHours || 0} hours volunteered, ${fallbackStats.completedOpportunities || 0} completed events, and an estimated ${fallbackStats.peopleHelped || 0} people helped. We appreciate their contribution and recommend them as a committed and dependable volunteer.\n\nSincerely,\n${fallbackOrgName} Team`);
    } finally {
      setRefLetterLoading(false);
    }
  };

  const handleGenerateRefLetterPDF = async () => {
    if (!refLetterDraft.trim() || !refLetterVolunteerId) return;
    setRefLetterSaving(true);
    try {
      // Fetch volunteer's email address
      const volunteerSnap = await getDoc(doc(db, 'users', refLetterVolunteerId));
      const volunteerEmail = volunteerSnap.data()?.email;
      if (!volunteerEmail) {
        Alert.alert('Email Missing', 'This volunteer does not have an email address registered.');
        return;
      }

      const orgName = auth.currentUser?.displayName || 'Organization';
      const html = `
        <html>
        <head><style>body { font-family: 'Georgia', serif; padding: 40px; } h1 { font-size: 24px; color: #1F7A4D; }</style></head>
        <body>
          <h1>Reference Letter</h1>
          <p><strong>Organization:</strong> ${orgName}</p>
          <p><strong>Opportunity:</strong> ${opportunityTitle}</p>
          <hr />
          <pre style="white-space: pre-wrap; font-family: Georgia, serif; font-size: 16px;">${refLetterDraft}</pre>
          <p style="margin-top: 40px;">Sincerely,<br/>${orgName}</p>
        </body>
        </html>`;

      // Save to Firestore
      await addDoc(collection(db, 'referenceLetters'), {
        volunteerId: refLetterVolunteerId,
        organizationId: auth.currentUser?.uid,
        organizationName: orgName,
        opportunityId,
        opportunityTitle,
        content: html,
        createdAt: serverTimestamp(),
      });

      // Generate PDF
      const { uri } = await Print.printToFileAsync({ html });

      // Send email with PDF attachment
      const isAvailable = await MailComposer.isAvailableAsync();
      if (!isAvailable) {
        Alert.alert('Email Not Available', 'No email app is configured on this device.');
        return;
      }

      await MailComposer.composeAsync({
        recipients: [volunteerEmail],
        subject: `Reference Letter from ${orgName}`,
        body: `Dear Volunteer,\n\nPlease find attached your reference letter for the opportunity "${opportunityTitle}".\n\nThank you for your dedication.\n\nBest regards,\n${orgName}`,
        attachments: [uri],
      });

      await addNotification({
        userId: refLetterVolunteerId,
        title: '📄 Reference Letter Sent',
        body: `${orgName} has emailed you a reference letter for "${opportunityTitle}".`,
        data: { screen: 'referenceLetters' },
      });

      Alert.alert('Success', 'Reference letter emailed to the volunteer.');
      setRefLetterModalVisible(false);
    } catch (error: any) {
      Alert.alert('Error', error.message);
    } finally {
      setRefLetterSaving(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'approved': return '#1F7A4D';
      case 'rejected': return '#d32f2f';
      case 'completed': return '#1976D2';
      case 'attended': return '#1F7A4D';
      case 'noshow': return '#FF5722';
      default: return '#FFA000';
    }
  };

  const getFilterCount = (status: string) => {
    if (status === 'all') return applications.length;
    if (status === 'checkins') return checkInRequests.length;
    return applications.filter(app => app.status === status).length;
  };

  const renderApplication = ({ item }: { item: any }) => (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <TouchableOpacity onPress={() => setSelectedVolunteerId(item.volunteerId)}>
          <Text style={styles.volunteerName}>{item.volunteerName}</Text>
        </TouchableOpacity>
        <View style={styles.matchContainer}>
          {item.matchScore >= 80 && (
            <View style={styles.topCandidateBadge}>
              <Text style={styles.topCandidateText}>⭐ Top Candidate</Text>
            </View>
          )}
          <View style={styles.matchScoreBadge}>
            <Text style={styles.matchScoreText}>{item.matchScore || 0}% Match</Text>
          </View>
        </View>
        <View style={[styles.statusBadge, { backgroundColor: getStatusColor(item.status) }]}>
          <Text style={styles.statusText}>{item.status.toUpperCase()}</Text>
        </View>
      </View>

      <View style={styles.statsRow}>
        <Text style={styles.skillsMatch}>🛠️ Skills: {item.skillsMatch || 0}%</Text>
        <Text style={styles.pastEvents}>📋 Past: {item.volunteer?.stats?.completedOpportunities || 0} events</Text>
      </View>

      <Text style={styles.appliedDate}>
        Applied: {item.appliedAt?.toDate().toLocaleDateString()}
      </Text>

      {item.absence && (
        <View style={styles.absenceContainer}>
          <Text style={styles.absenceLabel}>🚫 Absence Reported</Text>
          <Text style={styles.absenceDate}>
            {item.absence.reportedAt?.toDate?.().toLocaleString?.() || item.absence.reportedAt?.toLocaleString?.()}
          </Text>
          {item.absence.reason && (
            <Text style={styles.absenceReason}>Reason: {item.absence.reason}</Text>
          )}
        </View>
      )}

      {item.status === 'rejected' && item.rejectionReason && (
        <View style={styles.reasonContainer}>
          <Text style={styles.reasonLabel}>Rejection Reason:</Text>
          <Text style={styles.reasonText}>{item.rejectionReason}</Text>
        </View>
      )}

      {!isActive && (
        <View style={styles.readonlyMessage}>
          <Text style={styles.readonlyMessageText}>
            This opportunity is {opportunityStatus}. Actions are disabled.
          </Text>
        </View>
      )}

      {isActive && (
        <View style={styles.actions}>
          {item.status === 'pending' && (
            <>
              <TouchableOpacity
                style={[styles.actionButton, styles.approveButton]}
                onPress={() => handleApprove(item)}
                disabled={processing === item.id}
              >
                {processing === item.id ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.actionButtonText}>Approve</Text>
                )}
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.actionButton, styles.rejectButton]}
                onPress={() => openRejectModal(item)}
                disabled={processing === item.id}
              >
                <Text style={styles.actionButtonText}>Reject</Text>
              </TouchableOpacity>
            </>
          )}
          {item.status === 'approved' && (
            <>
              <TouchableOpacity
                style={[styles.actionButton, styles.attendButton]}
                onPress={() => handleAttendance(item, true)}
                disabled={processing === item.id}
              >
                <Text style={styles.actionButtonText}>✅ Attended</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.actionButton, styles.noshowButton]}
                onPress={() => handleAttendance(item, false)}
                disabled={processing === item.id}
              >
                <Text style={styles.actionButtonText}>❌ No-Show</Text>
              </TouchableOpacity>
            </>
          )}
          {item.status === 'completed' && (
            <TouchableOpacity
              style={[styles.actionButton, { backgroundColor: '#1565C0' }]}
              onPress={() => handleOpenRefLetter(item.volunteerId)}
            >
              <Ionicons name="document-text-outline" size={16} color="#fff" />
              <Text style={styles.actionButtonText}> Reference Letter</Text>
            </TouchableOpacity>
          )}
        </View>
      )}
    </View>
  );

  const renderCheckInRequest = ({ item }: { item: any }) => (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <TouchableOpacity onPress={() => setSelectedVolunteerId(item.volunteerId)}>
          <Text style={styles.volunteerName}>{item.volunteerName}</Text>
        </TouchableOpacity>
        <View style={[styles.statusBadge, { backgroundColor: '#FFA000' }]}>
          <Text style={styles.statusText}>PENDING</Text>
        </View>
      </View>
      <Text style={styles.appliedDate}>
        Session: {item.occurrenceDate.toDate().toLocaleString()}
      </Text>
      <Text style={styles.appliedDate}>
        Requested: {item.requestedAt?.toDate?.()?.toLocaleString?.() || 'Just now'}
      </Text>
      <View style={styles.actions}>
        <TouchableOpacity
          style={[styles.actionButton, styles.approveButton]}
          onPress={() => handleConfirmCheckIn(item)}
          disabled={processing === item.volunteerId}
        >
          {processing === item.volunteerId ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <Text style={styles.actionButtonText}>Confirm</Text>
          )}
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.actionButton, styles.rejectButton]}
          onPress={() => handleRejectCheckIn(item)}
          disabled={processing === item.volunteerId}
        >
          <Text style={styles.actionButtonText}>Reject</Text>
        </TouchableOpacity>
      </View>
    </View>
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
      <LinearGradient
        colors={['#081411', '#1F7A4D', '#D9A441']}
        style={styles.header}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
      >
        <TouchableOpacity onPress={onClose} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {isEmergencyAlert ? '🚨 ' : ''}{opportunityTitle}
        </Text>
        <View style={{ width: 24 }} />
      </LinearGradient>

      <View style={styles.filterTabs}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {['all', 'pending', 'approved', 'checkins', 'attended', 'completed', 'noshow', 'rejected'].map((filter) => (
            <TouchableOpacity
              key={filter}
              style={[styles.filterTab, activeFilter === filter && styles.filterTabActive]}
              onPress={() => setActiveFilter(filter as any)}
            >
              <Text style={[styles.filterTabText, activeFilter === filter && styles.filterTabTextActive]}>
                {filter === 'checkins' ? 'Check‑Ins' : filter.charAt(0).toUpperCase() + filter.slice(1)} ({getFilterCount(filter)})
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {activeFilter === 'checkins' ? (
        <FlatList
          data={checkInRequests}
          keyExtractor={(item, index) => `${item.volunteerId}_${item.occurrenceId}_${index}`}
          renderItem={renderCheckInRequest}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <Text style={styles.emptyText}>No pending check‑in requests.</Text>
          }
        />
      ) : (
        <FlatList
          data={filteredApplications}
          keyExtractor={(item) => item.id}
          renderItem={renderApplication}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <Text style={styles.emptyText}>
              {activeFilter === 'all' ? 'No applications yet.' : `No ${activeFilter} applications.`}
            </Text>
          }
        />
      )}

      <Modal
        visible={rejectModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setRejectModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Rejection Reason</Text>
            <Text style={styles.modalSubtitle}>
              Please provide a reason for rejecting this application. The volunteer will see this.
            </Text>
            <TextInput
              style={styles.input}
              placeholder="e.g., Insufficient experience, schedule conflict..."
              placeholderTextColor="#999"
              value={rejectionReason}
              onChangeText={setRejectionReason}
              multiline
              numberOfLines={3}
            />
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.modalButton, styles.cancelButton]}
                onPress={() => setRejectModalVisible(false)}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalButton, styles.confirmButton]}
                onPress={handleReject}
                disabled={processing === selectedAppId}
              >
                {processing === selectedAppId ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.confirmButtonText}>Confirm Reject</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Endorsement Modal */}
      <Modal visible={endorsementModalVisible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Endorse Skills</Text>
            <Text style={styles.modalSubtitle}>Select skills to endorse for this volunteer</Text>
            <ScrollView>
              {endorsementVolunteerSkills.map(skill => (
                <TouchableOpacity
                  key={skill}
                  style={[styles.chip, selectedEndorsementSkills.includes(skill) && styles.chipSelected]}
                  onPress={() =>
                    setSelectedEndorsementSkills(prev =>
                      prev.includes(skill) ? prev.filter(s => s !== skill) : [...prev, skill]
                    )
                  }
                >
                  <Text style={[styles.chipText, selectedEndorsementSkills.includes(skill) && styles.chipTextSelected]}>{skill}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <View style={styles.modalActions}>
              <TouchableOpacity style={[styles.modalButton, styles.cancelButton]} onPress={() => setEndorsementModalVisible(false)}>
                <Text style={styles.cancelButtonText}>Skip</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.modalButton, { backgroundColor: '#1F7A4D' }]} onPress={handleSaveEndorsements}>
                <Text style={styles.confirmButtonText}>Endorse ({selectedEndorsementSkills.length})</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Reference Letter Modal (now sends email) */}
      <Modal visible={refLetterModalVisible} transparent animationType="slide" onRequestClose={() => setRefLetterModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxWidth: 500 }]}>
            <Text style={styles.modalTitle}>Reference Letter</Text>
            <Text style={styles.modalSubtitle}>AI draft based on volunteer stats and endorsements</Text>

            {refLetterLoading ? (
              <ActivityIndicator size="large" color="#1F7A4D" style={{ marginVertical: 40 }} />
            ) : (
              <TextInput
                style={[styles.input, { minHeight: 200, fontSize: 14, textAlignVertical: 'top' }]}
                value={refLetterDraft}
                onChangeText={setRefLetterDraft}
                multiline
                placeholder="AI draft will appear here..."
                placeholderTextColor="#999"
              />
            )}

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.modalButton, styles.cancelButton]}
                onPress={() => setRefLetterModalVisible(false)}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalButton, { backgroundColor: '#1565C0' }]}
                onPress={handleGenerateRefLetterPDF}
                disabled={refLetterLoading || refLetterSaving || !refLetterDraft.trim()}
              >
                {refLetterSaving ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.confirmButtonText}>Email to Volunteer</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={selectedVolunteerId !== null}
        animationType="slide"
        onRequestClose={() => setSelectedVolunteerId(null)}
      >
        {selectedVolunteerId && (
          <VolunteerProfileView
            volunteerId={selectedVolunteerId}
            onClose={() => setSelectedVolunteerId(null)}
          />
        )}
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
    shadowColor: '#081411',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 8,
  },
  backButton: { padding: 4 },
  headerTitle: { fontSize: 18, fontWeight: '800', color: '#fff', flex: 1, textAlign: 'center', marginHorizontal: 10 },
  filterTabs: { paddingHorizontal: 16, paddingTop: 20, paddingBottom: 12 },
  filterTab: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 30,
    marginRight: 8,
    backgroundColor: '#fff',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  filterTabActive: { backgroundColor: '#1F7A4D' },
  filterTabText: { fontSize: 13, color: '#666', fontWeight: '500' },
  filterTabTextActive: { color: '#fff', fontWeight: '600' },
  listContent: { paddingHorizontal: 16, paddingBottom: 30, paddingTop: 8 },
  emptyText: { textAlign: 'center', color: '#888', marginTop: 40, fontSize: 16 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 16,
    marginBottom: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 3,
  },
  cardHeader: { marginBottom: 8 },
  volunteerName: { fontSize: 18, fontWeight: '700', color: '#1a1a1a', marginBottom: 8 },
  matchContainer: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  topCandidateBadge: { backgroundColor: '#FFD700', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20, marginRight: 8 },
  topCandidateText: { fontSize: 12, fontWeight: '700', color: '#1a1a1a' },
  matchScoreBadge: { backgroundColor: '#EEF6EF', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  matchScoreText: { fontSize: 12, fontWeight: '600', color: '#1F7A4D' },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20, alignSelf: 'flex-start', marginTop: 4 },
  statusText: { color: '#fff', fontSize: 12, fontWeight: '600' },
  statsRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  skillsMatch: { fontSize: 13, color: '#1F7A4D', fontWeight: '500' },
  pastEvents: { fontSize: 13, color: '#666' },
  appliedDate: { fontSize: 14, color: '#888', marginBottom: 8 },
  reasonContainer: {
    backgroundColor: '#fef2f2',
    padding: 12,
    borderRadius: 12,
    marginTop: 8,
    borderLeftWidth: 4,
    borderLeftColor: '#d32f2f',
  },
  reasonLabel: { fontSize: 13, fontWeight: '600', color: '#d32f2f', marginBottom: 4 },
  reasonText: { fontSize: 14, color: '#333' },
  readonlyMessage: {
    backgroundColor: '#f5f5f5',
    padding: 12,
    borderRadius: 12,
    marginTop: 12,
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  readonlyMessageText: { fontSize: 14, color: '#666', textAlign: 'center' },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: 16 },
  actionButton: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 30,
    marginLeft: 10,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  approveButton: { backgroundColor: '#1F7A4D' },
  rejectButton: { backgroundColor: '#d32f2f' },
  attendButton: { backgroundColor: '#1F7A4D' },
  noshowButton: { backgroundColor: '#FF5722' },
  actionButtonText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    backgroundColor: '#fff',
    borderRadius: 24,
    padding: 24,
    width: '100%',
    maxWidth: 400,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 8,
  },
  modalTitle: { fontSize: 20, fontWeight: '800', marginBottom: 8, color: '#1a1a1a' },
  modalSubtitle: { fontSize: 14, color: '#666', marginBottom: 20 },
  input: {
    borderWidth: 1.5,
    borderColor: '#e0e0e0',
    borderRadius: 16,
    padding: 14,
    fontSize: 15,
    minHeight: 80,
    textAlignVertical: 'top',
    marginBottom: 24,
    backgroundColor: '#fafafa',
    color: '#1a1a1a',
  },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end' },
  modalButton: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 30,
    marginLeft: 12,
    minWidth: 100,
    alignItems: 'center',
  },
  cancelButton: { backgroundColor: '#f5f5f5', borderWidth: 1.5, borderColor: '#e0e0e0' },
  cancelButtonText: { color: '#666', fontSize: 15, fontWeight: '600' },
  confirmButton: { backgroundColor: '#d32f2f' },
  confirmButtonText: { color: '#fff', fontSize: 15, fontWeight: '600' },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 30,
    borderWidth: 1,
    borderColor: '#ddd',
    marginRight: 8,
    marginBottom: 10,
    backgroundColor: '#f5f5f5',
  },
  chipSelected: { backgroundColor: '#1F7A4D', borderColor: '#1F7A4D' },
  chipText: { fontSize: 14, color: '#333' },
  chipTextSelected: { color: '#fff' },
  absenceContainer: {
    backgroundColor: '#F3E5F5',
    padding: 12,
    borderRadius: 12,
    marginTop: 8,
    borderLeftWidth: 4,
    borderLeftColor: '#9C27B0',
  },
  absenceLabel: { fontWeight: '700', color: '#6A1B9A', marginBottom: 4 },
  absenceDate: { fontSize: 12, color: '#6A1B9A', marginBottom: 4 },
  absenceReason: { fontSize: 14, color: '#333' },
});
