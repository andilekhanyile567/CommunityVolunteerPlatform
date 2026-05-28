// screens/ResourceHubScreen.tsx
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Modal,
  TextInput,
  Alert,
  ActivityIndicator,
  Linking,
  Platform,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { collection, addDoc, query, orderBy, onSnapshot, doc, deleteDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../firebaseConfig';
import {
  LEGACY_RESOURCES_COLLECTION,
  ResourceItem,
  SHARED_RESOURCES_COLLECTION,
  getResourceCreatedAtMs,
  normalizeResourceDoc,
} from '../utils/resourceHub';

interface ResourceHubScreenProps {
  onClose: () => void;
}

export default function ResourceHubScreen({ onClose }: ResourceHubScreenProps) {
  const [resources, setResources] = useState<ResourceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalVisible, setModalVisible] = useState(false);
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Fetch resources in real-time (no storage needed)
  useEffect(() => {
    let sharedItems: ResourceItem[] = [];
    let legacyItems: ResourceItem[] = [];

    const publish = () => {
      setResources(
        [...sharedItems, ...legacyItems].sort(
          (a, b) => getResourceCreatedAtMs(b.createdAt) - getResourceCreatedAtMs(a.createdAt)
        )
      );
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
      snapshot => {
        sharedItems = snapshot.docs.map(docSnap =>
          normalizeResourceDoc(docSnap.id, docSnap.data(), SHARED_RESOURCES_COLLECTION)
        );
        publish();
      },
      error => {
        console.error('Error fetching shared resources:', error);
        sharedItems = [];
        publish();
      }
    );

    const unsubscribeLegacy = onSnapshot(
      legacyQuery,
      snapshot => {
        legacyItems = snapshot.docs.map(docSnap =>
          normalizeResourceDoc(docSnap.id, docSnap.data(), LEGACY_RESOURCES_COLLECTION)
        );
        publish();
      },
      error => {
        console.error('Error fetching legacy resources:', error);
        legacyItems = [];
        publish();
      }
    );

    return () => {
      unsubscribeShared();
      unsubscribeLegacy();
    };
  }, []);

  const handleAddResource = async () => {
    if (!title.trim()) {
      Alert.alert('Required', 'Please enter a title.');
      return;
    }
    if (!url.trim()) {
      Alert.alert('Required', 'Please enter a URL.');
      return;
    }
    // Simple URL validation
    if (!url.startsWith('http://') && !url.startsWith('https://')) {
      Alert.alert('Invalid URL', 'URL must start with http:// or https://');
      return;
    }

    setSubmitting(true);
    try {
      const organizationId = auth.currentUser?.uid || 'unknown';
      const organizationName = auth.currentUser?.displayName || 'Organization';
      await addDoc(collection(db, SHARED_RESOURCES_COLLECTION), {
        title: title.trim(),
        description: '',
        type: 'manual',
        externalLink: url.trim(),
        fileUrl: null,
        organizationId,
        organizationName,
        createdBy: organizationId,
        createdByName: organizationName,
        createdAt: serverTimestamp(),
      });
      setTitle('');
      setUrl('');
      setModalVisible(false);
      Alert.alert('Success', 'Resource added!');
    } catch (error: any) {
      Alert.alert('Error', error.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (resource: ResourceItem) => {
    Alert.alert('Delete Resource', 'Are you sure?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteDoc(doc(db, resource.sourceCollection, resource.id));
          } catch (error: any) {
            Alert.alert('Error', error.message);
          }
        },
      },
    ]);
  };

  const renderResource = ({ item }: { item: ResourceItem }) => {
    const openUrl = item.externalLink || item.fileUrl || item.url || '';
    const canDelete =
      auth.currentUser?.uid === item.organizationId || auth.currentUser?.uid === item.createdBy;

    return (
    <TouchableOpacity
      style={styles.resourceCard}
      onPress={() => openUrl && Linking.openURL(openUrl)}
      activeOpacity={0.7}
    >
      <View style={styles.cardContent}>
        <View style={styles.iconContainer}>
          <Ionicons name="document-text-outline" size={28} color="#1F7A4D" />
        </View>
        <View style={styles.textContainer}>
          <Text style={styles.resourceTitle} numberOfLines={2}>
            {item.title}
          </Text>
          <Text style={styles.resourceUrl} numberOfLines={1}>
            {openUrl}
          </Text>
          <Text style={styles.resourceMeta}>
            Added by {item.organizationName || item.createdByName || 'someone'}
          </Text>
        </View>
        {canDelete && (
          <TouchableOpacity
            onPress={() => handleDelete(item)}
            style={styles.deleteBtn}
          >
            <Ionicons name="trash-outline" size={20} color="#d32f2f" />
          </TouchableOpacity>
        )}
      </View>
    </TouchableOpacity>
    );
  };

  return (
    <LinearGradient
      colors={['#081411', '#1F7A4D', '#1F7A4D']}
      style={styles.container}
    >
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={onClose} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Resource Hub</Text>
        <TouchableOpacity
          style={styles.addBtn}
          onPress={() => setModalVisible(true)}
        >
          <Ionicons name="add-circle" size={32} color="#fff" />
        </TouchableOpacity>
      </View>

      {/* List */}
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#fff" />
        </View>
      ) : (
        <FlatList
          data={resources}
          keyExtractor={(item) => `${item.sourceCollection}_${item.id}`}
          renderItem={renderResource}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Ionicons name="folder-open-outline" size={64} color="rgba(255,255,255,0.5)" />
              <Text style={styles.emptyText}>No resources yet.</Text>
              <Text style={styles.emptySubtext}>Tap the + button to add a link.</Text>
            </View>
          }
        />
      )}

      {/* Add Resource Modal */}
      <Modal
        visible={modalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHandle} />
            <Text style={styles.modalTitle}>Add Resource Link</Text>
            <Text style={styles.modalSubtitle}>
              Enter a title and a URL (website, PDF, Google Doc, etc.)
            </Text>

            <TextInput
              style={styles.input}
              placeholder="Title e.g., Safety Guidelines"
              placeholderTextColor="#aaa"
              value={title}
              onChangeText={setTitle}
            />

            <TextInput
              style={styles.input}
              placeholder="URL (https://...)"
              placeholderTextColor="#aaa"
              value={url}
              onChangeText={setUrl}
              autoCapitalize="none"
              autoCorrect={false}
            />

            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalBtn, styles.cancelBtn]}
                onPress={() => setModalVisible(false)}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtn, styles.submitBtn]}
                onPress={handleAddResource}
                disabled={submitting}
              >
                {submitting ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.submitBtnText}>Add Resource</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: Platform.OS === 'ios' ? 56 : 44,
    paddingBottom: 16,
    backgroundColor: 'rgba(0,0,0,0.1)',
  },
  backBtn: { padding: 8 },
  headerTitle: { fontSize: 20, fontWeight: '800', color: '#fff' },
  addBtn: { padding: 4 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  listContent: { padding: 16, paddingBottom: 40 },
  resourceCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 3,
  },
  cardContent: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
  },
  iconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#EEF6EF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  textContainer: { flex: 1 },
  resourceTitle: { fontSize: 16, fontWeight: '700', color: '#1a1a1a', marginBottom: 4 },
  resourceUrl: { fontSize: 12, color: '#1F7A4D', marginBottom: 4 },
  resourceMeta: { fontSize: 11, color: '#888' },
  deleteBtn: { padding: 8 },
  emptyState: { alignItems: 'center', paddingTop: 80 },
  emptyText: { fontSize: 16, color: 'rgba(255,255,255,0.7)', marginTop: 12 },
  emptySubtext: { fontSize: 13, color: 'rgba(255,255,255,0.5)', marginTop: 6 },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 24,
    paddingBottom: Platform.OS === 'ios' ? 40 : 24,
  },
  modalHandle: {
    width: 40,
    height: 4,
    backgroundColor: '#ddd',
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 20,
  },
  modalTitle: { fontSize: 20, fontWeight: '800', color: '#1a1a1a', marginBottom: 6 },
  modalSubtitle: { fontSize: 13, color: '#666', marginBottom: 20 },
  input: {
    borderWidth: 1.5,
    borderColor: '#e8e8e8',
    borderRadius: 14,
    padding: 14,
    fontSize: 15,
    backgroundColor: '#fafafa',
    marginBottom: 16,
    color: '#1a1a1a',
  },
  modalButtons: { flexDirection: 'row', gap: 12, marginTop: 8 },
  modalBtn: { flex: 1, paddingVertical: 14, borderRadius: 28, alignItems: 'center' },
  cancelBtn: { backgroundColor: '#f5f5f5', borderWidth: 1.5, borderColor: '#e0e0e0' },
  cancelBtnText: { fontSize: 15, fontWeight: '600', color: '#666' },
  submitBtn: { backgroundColor: '#1F7A4D' },
  submitBtnText: { fontSize: 15, fontWeight: '700', color: '#fff' },
});
