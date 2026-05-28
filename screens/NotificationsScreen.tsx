// screens/NotificationsScreen.tsx
import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator, Platform } from 'react-native';
import { collection, query, where, onSnapshot, orderBy, updateDoc, doc } from 'firebase/firestore';
import { auth, db } from '../firebaseConfig';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';

export default function NotificationsScreen({ onClose }: { onClose: () => void }) {
  const [notifications, setNotifications] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!auth.currentUser) return;
    const q = query(
      collection(db, 'users', auth.currentUser.uid, 'notifications'),
      where('pushOnly', '==', false),
      orderBy('createdAt', 'desc')
    );
    const unsub = onSnapshot(q, snapshot => {
      const list = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
      setNotifications(list);
      setLoading(false);
    });
    return unsub;
  }, []);

  const markAsRead = async (id: string) => {
    if (!auth.currentUser) return;
    await updateDoc(doc(db, 'users', auth.currentUser.uid, 'notifications', id), { read: true });
  };

  const renderItem = ({ item }: any) => (
    <TouchableOpacity style={[styles.notifItem, !item.read && styles.unread]} onPress={() => markAsRead(item.id)}>
      <Ionicons name="notifications-outline" size={22} color={item.read ? '#888' : '#1F7A4D'} />
      <View style={styles.notifContent}>
        <Text style={styles.notifTitle}>{item.title}</Text>
        <Text style={styles.notifBody} numberOfLines={2}>{item.body}</Text>
        <Text style={styles.notifTime}>{item.createdAt?.toDate().toLocaleString()}</Text>
      </View>
      {!item.read && <View style={styles.dot} />}
    </TouchableOpacity>
  );

  if (loading) return <ActivityIndicator size="large" color="#1F7A4D" style={styles.center} />;
  return (
    <View style={styles.container}>
      <LinearGradient colors={['#081411', '#1F7A4D', '#D9A441']} style={styles.header} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
        <TouchableOpacity onPress={onClose} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Notifications</Text>
        <View style={{ width: 24 }} />
      </LinearGradient>
      <FlatList data={notifications} keyExtractor={item => item.id} renderItem={renderItem} contentContainerStyle={styles.listContent}
        ListEmptyComponent={<Text style={styles.emptyText}>No notifications yet.</Text>} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#062E1C' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: { paddingTop: Platform.OS === 'ios' ? 58 : 48, paddingBottom: 20, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomLeftRadius: 28, borderBottomRightRadius: 28, shadowColor: '#081411', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.25, shadowRadius: 12, elevation: 8 },
  backButton: { padding: 4 },
  headerTitle: { fontSize: 20, fontWeight: '800', color: '#fff' },
  listContent: { padding: 16 },
  emptyText: { textAlign: 'center', color: 'rgba(255,255,255,0.78)', marginTop: 40, fontSize: 16 },
  notifItem: { flexDirection: 'row', backgroundColor: '#fff', padding: 14, borderRadius: 16, marginBottom: 10, alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.04, shadowRadius: 6, elevation: 2 },
  unread: { backgroundColor: '#EEF6EF', borderLeftWidth: 4, borderLeftColor: '#1F7A4D' },
  notifContent: { flex: 1, marginLeft: 12 },
  notifTitle: { fontSize: 15, fontWeight: '700', color: '#1a1a1a', marginBottom: 4 },
  notifBody: { fontSize: 13, color: '#555' },
  notifTime: { fontSize: 11, color: '#aaa', marginTop: 4 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#1F7A4D' },
});
