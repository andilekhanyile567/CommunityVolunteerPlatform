// screens/CommunityScreen.tsx
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Image,
  Modal,
  Platform,
} from 'react-native';
import {
  collection,
  query,
  where,
  getDocs,
  doc,
  setDoc,
  serverTimestamp,
  getDoc,
} from 'firebase/firestore';
import { auth, db } from '../firebaseConfig';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import VolunteerProfileView from './VolunteerProfileView';
import OrganizationProfileView from './OrganizationProfileView';
import StoriesFeed from './StoriesFeed';   // 🆕 Stories tab

interface CommunityScreenProps {
  onClose: () => void;
  onStartChat: (userId: string, userName: string) => void;
}

export default function CommunityScreen({
  onClose,
  onStartChat,
}: CommunityScreenProps) {
  const [activeTab, setActiveTab] = useState<'volunteers' | 'organizations' | 'stories'>('volunteers');  // 🆕 third value
  const [volunteers, setVolunteers] = useState<any[]>([]);
  const [organizations, setOrganizations] = useState<any[]>([]);
  const [filteredData, setFilteredData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(null);
  const [selectedProfileIsOrg, setSelectedProfileIsOrg] = useState(false);

  useEffect(() => {
    fetchUsers();
  }, []);

  useEffect(() => {
    const data = activeTab === 'volunteers' ? volunteers : organizations;
    filterData(searchQuery, data);
  }, [searchQuery, activeTab, volunteers, organizations]);

  const fetchUsers = async () => {
    if (!auth.currentUser) return;
    try {
      // Fetch volunteers
      const vQuery = query(
        collection(db, 'users'),
        where('role', '==', 'volunteer')
      );
      const vSnapshot = await getDocs(vQuery);
      const volunteersList = vSnapshot.docs
        .map(d => ({ id: d.id, ...d.data() }))
        .filter(v => v.id !== auth.currentUser?.uid);
      setVolunteers(volunteersList);

      // Fetch organizations (assuming role includes 'organization' or similar)
      const oQuery = query(
        collection(db, 'users'),
        where('role', '==', 'organization')
      );
      const oSnapshot = await getDocs(oQuery);
      const orgList = oSnapshot.docs
        .map(d => ({ id: d.id, ...d.data() }))
        .filter(o => o.id !== auth.currentUser?.uid);
      setOrganizations(orgList);

      // Set initial filter to active tab's data
      if (activeTab === 'volunteers') {
        setFilteredData(volunteersList);
      } else {
        setFilteredData(orgList);
      }
    } catch (error) {
      console.error('Error fetching users:', error);
    } finally {
      setLoading(false);
    }
  };

  const filterData = (query: string, data: any[]) => {
    if (!query.trim()) {
      setFilteredData(data);
      return;
    }
    const q = query.toLowerCase();
    const filtered = data.filter(item => {
      if (activeTab === 'volunteers') {
        return (
          item.displayName?.toLowerCase().includes(q) ||
          item.skills?.some((skill: string) => skill.toLowerCase().includes(q)) ||
          item.location?.city?.toLowerCase().includes(q)
        );
      } else {
        const orgName = item.displayName || item.orgName || '';
        return (
          orgName.toLowerCase().includes(q) ||
          item.focusAreas?.some((area: string) => area.toLowerCase().includes(q)) ||
          item.location?.city?.toLowerCase().includes(q)
        );
      }
    });
    setFilteredData(filtered);
  };

  const startChat = async (userId: string, userName: string) => {
    if (!auth.currentUser) return;
    const participants = [auth.currentUser.uid, userId];
    participants.sort();
    const chatId = participants.join('_');
    const chatRef = doc(db, 'chats', chatId);
    const chatSnap = await getDoc(chatRef);
    if (!chatSnap.exists()) {
      await setDoc(chatRef, {
        type: 'direct',
        participants,
        participantNames: {
          [auth.currentUser.uid]: auth.currentUser.displayName || 'Volunteer',
          [userId]: userName,
        },
        createdAt: serverTimestamp(),
        lastMessage: '',
        lastMessageTime: serverTimestamp(),
      });
    }
    onClose();
    onStartChat(chatId, userName);
  };

  const handleProfilePress = (id: string, isOrg: boolean) => {
    setSelectedProfileId(id);
    setSelectedProfileIsOrg(isOrg);
  };

  const renderItem = ({ item }: { item: any }) => {
    const isOrg = activeTab === 'organizations';
    const name = isOrg ? (item.displayName || item.orgName || 'Organization') : (item.displayName || 'Volunteer');
    const location = item.location?.city && item.location?.province
      ? `${item.location.city}, ${item.location.province}`
      : 'Location not set';
    const description = isOrg
      ? item.focusAreas?.join(', ') || 'No focus areas'
      : item.skills?.slice(0, 3).join(', ') || 'No skills listed';

    return (
      <View style={styles.card}>
        <TouchableOpacity
          style={styles.profileInfo}
          onPress={() => handleProfilePress(item.id, isOrg)}
        >
          <View style={styles.avatarContainer}>
            {item.profileImage ? (
              <Image source={{ uri: item.profileImage }} style={styles.avatar} />
            ) : (
              <View style={styles.avatarPlaceholder}>
                <Text style={styles.avatarText}>
                  {name.charAt(0).toUpperCase()}
                </Text>
              </View>
            )}
          </View>
          <View style={styles.infoText}>
            <Text style={styles.name}>{name}</Text>
            <Text style={styles.location}>{location}</Text>
            <Text style={styles.description} numberOfLines={1}>
              {description}
            </Text>
          </View>
        </TouchableOpacity>
        <View style={styles.actionButtons}>
          <TouchableOpacity
            style={[styles.iconButton, styles.chatButton]}
            onPress={() => startChat(item.id, name)}
          >
            <Ionicons name="chatbubble-outline" size={22} color="#fff" />
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.iconButton, styles.profileButton]}
            onPress={() => handleProfilePress(item.id, isOrg)}
          >
            <Ionicons name="person-outline" size={22} color="#fff" />
          </TouchableOpacity>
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
      {/* Gradient Header */}
      <LinearGradient
        colors={['#081411', '#1F7A4D', '#D9A441']}
        style={styles.header}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
      >
        <TouchableOpacity onPress={onClose} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Community</Text>
        <View style={{ width: 24 }} />
      </LinearGradient>

      {/* Tabs – now with Stories */}
      <View style={styles.tabBar}>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'volunteers' && styles.activeTab]}
          onPress={() => setActiveTab('volunteers')}
        >
          <Text style={[styles.tabText, activeTab === 'volunteers' && styles.activeTabText]}>
            Volunteers
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'organizations' && styles.activeTab]}
          onPress={() => setActiveTab('organizations')}
        >
          <Text style={[styles.tabText, activeTab === 'organizations' && styles.activeTabText]}>
            Organizations
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'stories' && styles.activeTab]}
          onPress={() => setActiveTab('stories')}
        >
          <Text style={[styles.tabText, activeTab === 'stories' && styles.activeTabText]}>
            📸 Stories
          </Text>
        </TouchableOpacity>
      </View>

      {/* Conditional content: Stories tab gets its own full screen, others keep search + list */}
      {activeTab === 'stories' ? (
        <StoriesFeed />
      ) : (
        <>
          {/* Search Bar */}
          <View style={styles.searchContainer}>
            <Ionicons name="search" size={20} color="#999" style={styles.searchIcon} />
            <TextInput
              style={styles.searchInput}
              placeholder={
                activeTab === 'volunteers'
                  ? 'Search by name, skill, or city...'
                  : 'Search by name, focus area, or city...'
              }
              placeholderTextColor="#aaa"
              value={searchQuery}
              onChangeText={setSearchQuery}
              autoCapitalize="none"
            />
            {searchQuery !== '' && (
              <TouchableOpacity onPress={() => setSearchQuery('')}>
                <Ionicons name="close-circle" size={20} color="#888" />
              </TouchableOpacity>
            )}
          </View>

          {/* List */}
          <FlatList
            data={filteredData}
            keyExtractor={item => item.id}
            renderItem={renderItem}
            contentContainerStyle={styles.listContent}
            ListEmptyComponent={
              <Text style={styles.emptyText}>
                {searchQuery
                  ? 'No results found.'
                  : activeTab === 'volunteers'
                    ? 'No other volunteers yet.'
                    : 'No organizations yet.'}
              </Text>
            }
          />
        </>
      )}

      {/* Profile Modal (unchanged) */}
      <Modal
        visible={selectedProfileId !== null}
        animationType="slide"
        onRequestClose={() => setSelectedProfileId(null)}
      >
        {selectedProfileId && (
          selectedProfileIsOrg ? (
            <OrganizationProfileView
              organizationId={selectedProfileId}
              onClose={() => setSelectedProfileId(null)}
              onStartChat={(orgId, orgName) => {
                setSelectedProfileId(null);
                startChat(orgId, orgName);
              }}
            />
          ) : (
            <VolunteerProfileView
              volunteerId={selectedProfileId}
              onClose={() => setSelectedProfileId(null)}
              onStartChat={(volunteerId, volunteerName) => {
                setSelectedProfileId(null);
                startChat(volunteerId, volunteerName);
              }}
            />
          )
        )}
      </Modal>
    </View>
  );
}

// Styles unchanged – they already support a third tab because of flex:1 in tabBar
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#062E1C' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: {
    paddingTop: Platform.OS === 'ios' ? 58 : 48,
    paddingBottom: 22,
    paddingHorizontal: 22,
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
  headerTitle: { fontSize: 20, fontWeight: '800', color: '#fff', letterSpacing: 0.5 },
  tabBar: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginTop: 20,
    backgroundColor: '#fff',
    borderRadius: 30,
    padding: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  tab: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 26,
  },
  activeTab: {
    backgroundColor: '#1F7A4D',
  },
  tabText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#888',
  },
  activeTabText: {
    color: '#fff',
    fontWeight: '700',
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    marginHorizontal: 16,
    marginTop: 16,
    marginBottom: 12,
    paddingHorizontal: 16,
    paddingVertical: Platform.OS === 'ios' ? 12 : 6,
    borderRadius: 30,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 3,
  },
  searchIcon: { marginRight: 8 },
  searchInput: { flex: 1, fontSize: 16, color: '#1a1a1a', paddingVertical: 8 },
  listContent: { paddingHorizontal: 16, paddingBottom: 30 },
  emptyText: { textAlign: 'center', color: '#888', marginTop: 40, fontSize: 16 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 14,
    borderRadius: 20,
    marginBottom: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 3,
  },
  profileInfo: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  avatarContainer: { marginRight: 14 },
  avatar: { width: 52, height: 52, borderRadius: 26, borderWidth: 2, borderColor: '#1F7A4D' },
  avatarPlaceholder: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#1F7A4D',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#1F7A4D',
  },
  avatarText: { fontSize: 22, fontWeight: 'bold', color: '#fff' },
  infoText: { flex: 1 },
  name: { fontSize: 16, fontWeight: '700', color: '#1a1a1a', marginBottom: 2 },
  location: { fontSize: 13, color: '#666', marginBottom: 4 },
  description: { fontSize: 12, color: '#1F7A4D', fontWeight: '500' },
  actionButtons: { flexDirection: 'row', alignItems: 'center' },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 3,
  },
  chatButton: { backgroundColor: '#1F7A4D' },
  profileButton: { backgroundColor: '#1565C0' },
});