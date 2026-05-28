// screens/ResourceHubScreen.tsx
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Linking,
  Platform,
} from 'react-native';
import { collection, query, orderBy, doc, setDoc, getDoc, serverTimestamp, onSnapshot } from 'firebase/firestore';
import { db, auth } from '../firebaseConfig';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import {
  LEGACY_RESOURCES_COLLECTION,
  ResourceItem,
  SHARED_RESOURCES_COLLECTION,
  getResourceCreatedAtMs,
  normalizeResourceDoc,
} from '../utils/resourceHub';

export default function ResourceHubScreen({ onClose }: { onClose: () => void }) {
  const [resources, setResources] = useState<ResourceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [signedWaiverIds, setSignedWaiverIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    let sharedItems: ResourceItem[] = [];
    let legacyItems: ResourceItem[] = [];

    const publish = (nextShared = sharedItems, nextLegacy = legacyItems) => {
      const merged = [...nextShared, ...nextLegacy].sort(
        (a, b) => getResourceCreatedAtMs(b.createdAt) - getResourceCreatedAtMs(a.createdAt)
      );
      setResources(merged);
      fetchSignedWaivers(merged);
      setLoading(false);
    };

    const sharedQuery = query(
      collection(db, SHARED_RESOURCES_COLLECTION),
      orderBy('createdAt', 'desc')
    );
    const legacyQuery = query(
      collection(db, LEGACY_RESOURCES_COLLECTION),
      orderBy('createdAt', 'desc')
    );

    const unsubscribeShared = onSnapshot(
      sharedQuery,
      snap => {
        sharedItems = snap.docs.map(d =>
          normalizeResourceDoc(d.id, d.data(), SHARED_RESOURCES_COLLECTION)
        );
        publish();
      },
      () => {
        sharedItems = [];
        publish();
      }
    );

    const unsubscribeLegacy = onSnapshot(
      legacyQuery,
      snap => {
        legacyItems = snap.docs.map(d =>
          normalizeResourceDoc(d.id, d.data(), LEGACY_RESOURCES_COLLECTION)
        );
        publish();
      },
      () => {
        legacyItems = [];
        publish();
      }
    );

    return () => {
      unsubscribeShared();
      unsubscribeLegacy();
    };
  }, []);

  const fetchSignedWaivers = async (items: ResourceItem[]) => {
    if (!auth.currentUser) return;
    const uid = auth.currentUser.uid;
    const signed = new Set<string>();
    const waivers = items.filter(item => item.type === 'waiver');
    for (const w of waivers) {
      const sigSnap = await getDoc(doc(db, SHARED_RESOURCES_COLLECTION, w.id, 'signatures', uid));
      if (sigSnap.exists()) signed.add(w.id);
    }
    setSignedWaiverIds(signed);
  };

  const handleSignWaiver = async (resourceId: string) => {
    if (!auth.currentUser) return;
    try {
      await setDoc(
        doc(db, SHARED_RESOURCES_COLLECTION, resourceId, 'signatures', auth.currentUser.uid),
        {
          signedAt: serverTimestamp(),
          volunteerName: auth.currentUser.displayName || 'Volunteer',
        }
      );
      Alert.alert('✓ Signed', 'You have signed this waiver.');
      setSignedWaiverIds(prev => new Set(prev).add(resourceId));
    } catch (err: any) {
      Alert.alert('Error', err.message);
    }
  };

  const handleOpenFile = (url: string) => {
    Linking.openURL(url).catch(() => Alert.alert('Error', 'Could not open file'));
  };

  const renderItem = ({ item }: { item: ResourceItem }) => {
    const isWaiver = item.type === 'waiver';
    const isSigned = signedWaiverIds.has(item.id);
    const openUrl = item.externalLink || item.fileUrl || item.url;

    return (
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Ionicons
            name={isWaiver ? 'document-text-outline' : item.type === 'video' ? 'videocam-outline' : 'book-outline'}
            size={22} color="#1F7A4D"
          />
          <Text style={styles.cardTitle} numberOfLines={2}>{item.title}</Text>
        </View>
        <Text style={styles.orgName}>{item.organizationName}</Text>
        {item.description ? <Text style={styles.desc}>{item.description}</Text> : null}

        <View style={styles.actions}>
          {isWaiver ? (
            isSigned ? (
              <View style={styles.signedBadge}>
                <Ionicons name="checkmark-circle" size={16} color="#1F7A4D" />
                <Text style={styles.signedText}>Signed</Text>
              </View>
            ) : (
              <TouchableOpacity style={styles.signBtn} onPress={() => handleSignWaiver(item.id)}>
                <Text style={styles.signBtnText}>Sign Waiver</Text>
              </TouchableOpacity>
            )
          ) : (
            <>
              {openUrl && (
                <TouchableOpacity style={styles.dlBtn} onPress={() => handleOpenFile(openUrl)}>
                  <Ionicons name="download-outline" size={18} color="#fff" />
                  <Text style={styles.dlBtnText}>Open</Text>
                </TouchableOpacity>
              )}
            </>
          )}
        </View>
      </View>
    );
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#1F7A4D" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <LinearGradient colors={['#081411', '#1F7A4D', '#D9A441']} style={styles.header}>
        <TouchableOpacity onPress={onClose} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Resource Hub</Text>
        <View style={{ width: 24 }} />
      </LinearGradient>

      <FlatList
        data={resources}
        keyExtractor={item => `${item.sourceCollection}_${item.id}`}
        renderItem={renderItem}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <Text style={styles.emptyText}>No resources yet.</Text>
        }
      />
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
  backBtn: { padding: 4 },
  headerTitle: { fontSize: 22, fontWeight: '800', color: '#fff' },
  list: { paddingHorizontal: 16, paddingTop: 20, paddingBottom: 30 },
  emptyText: { textAlign: 'center', marginTop: 50, fontSize: 16, color: '#888' },
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 3,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  cardTitle: { fontSize: 16, fontWeight: '700', color: '#1a1a1a', flex: 1, marginLeft: 8 },
  orgName: { fontSize: 13, color: '#1F7A4D', marginBottom: 6, fontWeight: '600' },
  desc: { fontSize: 14, color: '#555', marginBottom: 12 },
  actions: { flexDirection: 'row', alignItems: 'center', marginTop: 10 },
  dlBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1F7A4D',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
    marginRight: 10,
  },
  dlBtnText: { color: '#fff', fontWeight: '600', marginLeft: 6, fontSize: 14 },
  linkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E3F2FD',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
  },
  linkBtnText: { color: '#1565C0', fontWeight: '600', marginLeft: 6, fontSize: 14 },
  signBtn: {
    backgroundColor: '#6A1B9A',
    paddingVertical: 10,
    paddingHorizontal: 24,
    borderRadius: 20,
  },
  signBtnText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  signedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EEF6EF',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
  },
  signedText: { color: '#1F7A4D', fontWeight: '700', marginLeft: 4, fontSize: 14 },
});
