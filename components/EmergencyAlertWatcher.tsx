// components/EmergencyAlertWatcher.tsx
import React, { useEffect, useState, useRef } from 'react';
import { View, Text, TouchableOpacity, Modal, StyleSheet } from 'react-native';
import {
  collection,
  query,
  where,
  onSnapshot,
  doc,
  getDoc,
  Timestamp,
} from 'firebase/firestore';
import { db, auth } from '../firebaseConfig';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as Notifications from 'expo-notifications';
import { addNotification } from '../utils/notifications'; // ✅ use the same helper

interface Alert {
  id: string;
  title: string;
  description: string;
  organizationName: string;
  expiresAt: Timestamp;
  status: string;
}

interface Props {
  onRespond?: (alert: Alert) => void;
}

export default function EmergencyAlertWatcher({ onRespond }: Props = {}) {
  const [currentAlert, setCurrentAlert] = useState<Alert | null>(null);
  const dismissed = useRef<Set<string>>(new Set());
  const sentNotifications = useRef<Set<string>>(new Set());
  const inAppNotified = useRef<Set<string>>(new Set()); // ✅ prevent duplicate Firestore notifications

  useEffect(() => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;

    let unsub: (() => void) | undefined;

    const listen = async () => {
      try {
        const userSnap = await getDoc(doc(db, 'users', uid));
        const userData = userSnap.data();
        const myCity = userData?.location?.city?.trim().toLowerCase();
        if (!myCity) return;

        const q = query(
          collection(db, 'emergencyAlerts'),
          where('city', '==', myCity)
        );

        unsub = onSnapshot(q, (snapshot) => {
          snapshot.docs.forEach((docSnap) => {
            const alert = { id: docSnap.id, ...docSnap.data() } as Alert;
            if (alert.status !== 'active') return;
            if (alert.expiresAt?.toDate() < new Date()) return;

            // Show in‑app modal (once per alert per session)
            if (!dismissed.current.has(alert.id)) {
              setCurrentAlert(alert);
            }

            // Local system notification (once per alert ever)
            if (!sentNotifications.current.has(alert.id)) {
              sentNotifications.current.add(alert.id);
              Notifications.scheduleNotificationAsync({
                content: {
                  title: `🚨 ${alert.organizationName} needs help!`,
                  body: alert.title,
                  data: { alertId: alert.id },
                  sound: 'default',
                },
                trigger: null,
              });
            }

            // ✅ Firestore notification for the bell icon (once per alert)
            if (!inAppNotified.current.has(alert.id)) {
              inAppNotified.current.add(alert.id);
              addNotification({
                userId: uid,
                title: `🚨 Emergency: ${alert.organizationName}`,
                body: alert.title,
                data: { screen: 'volunteerFeed' },  // tapping the bell notification opens the feed
              });
            }
          });
        });
      } catch (err) {
        console.error('[EmergencyAlert] Listener error:', err);
      }
    };

    listen();

    return () => {
      if (unsub) unsub();
    };
  }, []);

  const handleDismiss = () => {
    if (currentAlert) {
      dismissed.current.add(currentAlert.id);
      setCurrentAlert(null);
    }
  };

  const handleRespond = () => {
    if (currentAlert) {
      const alert = { ...currentAlert };
      handleDismiss();
      onRespond?.(alert);
    }
  };

  if (!currentAlert) return null;

  return (
    <Modal visible transparent animationType="fade">
      <View style={styles.overlay}>
        <View style={styles.card}>
          <View style={styles.headerRow}>
            <Ionicons name="warning" size={24} color="#D32F2F" />
            <Text style={styles.emergencyTitle}>Emergency Alert</Text>
          </View>
          <Text style={styles.orgName}>{currentAlert.organizationName}</Text>
          <Text style={styles.alertTitle}>{currentAlert.title}</Text>
          <Text style={styles.description}>{currentAlert.description}</Text>
          <View style={styles.actions}>
            <TouchableOpacity style={styles.dismissBtn} onPress={handleDismiss}>
              <Text style={styles.dismissText}>Dismiss</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.respondBtn} onPress={handleRespond}>
              <LinearGradient
                colors={['#1F7A4D', '#D9A441']}
                style={styles.respondGradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
              >
                <Text style={styles.respondText}>Respond</Text>
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: 24 },
  card: { backgroundColor: '#fff', borderRadius: 24, padding: 24, width: '100%', maxWidth: 400, shadowColor: '#081411', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.15, shadowRadius: 16, elevation: 10 },
  headerRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  emergencyTitle: { fontSize: 22, fontWeight: '800', color: '#D32F2F', marginLeft: 8 },
  orgName: { fontSize: 15, color: '#666', marginBottom: 16 },
  alertTitle: { fontSize: 20, fontWeight: '700', color: '#1a1a1a', marginBottom: 12 },
  description: { fontSize: 16, color: '#333', lineHeight: 22, marginBottom: 24 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center' },
  dismissBtn: { paddingVertical: 12, paddingHorizontal: 24, backgroundColor: '#f5f5f5', borderRadius: 30, marginRight: 12, borderWidth: 1, borderColor: '#e0e0e0' },
  dismissText: { color: '#555', fontWeight: '600', fontSize: 16 },
  respondBtn: { borderRadius: 30, overflow: 'hidden' },
  respondGradient: { paddingVertical: 12, paddingHorizontal: 24 },
  respondText: { color: '#fff', fontWeight: '700', fontSize: 16 },
});