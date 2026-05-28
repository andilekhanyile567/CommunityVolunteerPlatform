// screens/ChatListScreen.tsx
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  Image,
  Platform,
  Modal,
} from 'react-native';
import {
  collection,
  query,
  where,
  onSnapshot,
  orderBy,
  doc,
  getDoc,
} from 'firebase/firestore';
import { auth, db } from '../firebaseConfig';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import VolunteerProfileView from './VolunteerProfileView';
import OrganizationProfileView from './OrganizationProfileView';

interface ChatListScreenProps {
  onClose: () => void;
  onSelectChat: (
    chatId: string,
    otherUserName: string,
    opportunityTitle?: string
  ) => void;
  /** Optional – called when a user’s avatar is tapped */
  onViewProfile?: (userId: string, isOrganization: boolean) => void;
}

export default function ChatListScreen({
  onClose,
  onSelectChat,
  onViewProfile,
}: ChatListScreenProps) {
  const [chats, setChats] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [userProfiles, setUserProfiles] = useState<Record<string, any>>({});

  // For inline profile modal (fallback if onViewProfile not provided)
  const [profileModalVisible, setProfileModalVisible] = useState(false);
  const [profileUserId, setProfileUserId] = useState<string | null>(null);
  const [profileIsOrg, setProfileIsOrg] = useState(false);

  useEffect(() => {
    if (!auth.currentUser) return;

    const chatsQuery = query(
      collection(db, 'chats'),
      where('participants', 'array-contains', auth.currentUser.uid),
      orderBy('lastMessageTime', 'desc')
    );

    const unsubscribe = onSnapshot(chatsQuery, async (snapshot) => {
      const chatList: any[] = [];
      const profilePromises: Promise<void>[] = [];

      for (const docSnap of snapshot.docs) {
        const data = docSnap.data();
        const otherUserId = data.participants.find(
          (id: string) => id !== auth.currentUser?.uid
        );

        const lastRead =
          data[`lastRead_${auth.currentUser?.uid}`]?.toMillis?.() || 0;
        const lastMessageTime = data.lastMessageTime?.toMillis?.() || 0;
        const lastMessageSenderId = data.lastMessageSenderId;
        const hasUnread =
          lastMessageTime > lastRead &&
          lastMessageSenderId !== auth.currentUser?.uid;

        chatList.push({
          id: docSnap.id,
          ...data,
          otherUserId,
          hasUnread,
        });

        if (otherUserId && !userProfiles[otherUserId]) {
          profilePromises.push(
            getDoc(doc(db, 'users', otherUserId)).then((userDoc) => {
              if (userDoc.exists()) {
                setUserProfiles((prev) => ({
                  ...prev,
                  [otherUserId]: userDoc.data(),
                }));
              }
            })
          );
        }
      }

      await Promise.all(profilePromises);
      setChats(chatList);
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const formatTime = (timestamp: any) => {
    if (!timestamp) return '';
    const date = timestamp.toDate();
    const now = new Date();
    const diffDays = Math.floor(
      (now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24)
    );
    if (diffDays === 0)
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7)
      return date.toLocaleDateString([], { weekday: 'short' });
    return date.toLocaleDateString();
  };

  const handleAvatarPress = (otherUserId: string) => {
    const profile = userProfiles[otherUserId];
    const isOrg = profile?.organizationName || profile?.orgName ? true : false;
    if (onViewProfile) {
      onViewProfile(otherUserId, isOrg);
    } else {
      // Fallback modal inside this component
      setProfileUserId(otherUserId);
      setProfileIsOrg(isOrg);
      setProfileModalVisible(true);
    }
  };

  const renderChat = ({ item }: { item: any }) => {
    const otherUser = userProfiles[item.otherUserId];
    const otherName =
      otherUser?.displayName ||
      item.participantNames?.[item.otherUserId] ||
      'User';
    const otherImage = otherUser?.profileImage;

    return (
      <TouchableOpacity
        style={styles.chatItem}
        activeOpacity={0.9}
        onPress={() =>
          onSelectChat(item.id, otherName, item.opportunityTitle)
        }
      >
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => handleAvatarPress(item.otherUserId)}
        >
          <View style={styles.avatarContainer}>
            {otherImage ? (
              <Image source={{ uri: otherImage }} style={styles.avatar} />
            ) : (
              <View style={styles.avatarPlaceholder}>
                <Text style={styles.avatarText}>
                  {otherName.charAt(0).toUpperCase()}
                </Text>
              </View>
            )}
            {item.hasUnread && <View style={styles.unreadDot} />}
          </View>
        </TouchableOpacity>

        <View style={styles.chatInfo}>
          <View style={styles.chatHeader}>
            <Text
              style={[
                styles.chatName,
                item.hasUnread && styles.chatNameUnread,
              ]}
              numberOfLines={1}
            >
              {otherName}
            </Text>
            <Text style={styles.chatTime}>
              {formatTime(item.lastMessageTime)}
            </Text>
          </View>
          <Text
            style={[
              styles.lastMessage,
              item.hasUnread && styles.lastMessageUnread,
            ]}
            numberOfLines={1}
          >
            {item.lastMessage || 'No messages yet'}
          </Text>
          {item.opportunityTitle && (
            <Text style={styles.opportunityRef} numberOfLines={1}>
              Re: {item.opportunityTitle}
            </Text>
          )}
        </View>
      </TouchableOpacity>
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
      <LinearGradient
        colors={['#081411', '#1F7A4D', '#D9A441']}
        style={styles.header}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
      >
        <TouchableOpacity onPress={onClose} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Messages</Text>
        <View style={{ width: 24 }} />
      </LinearGradient>

      <FlatList
        data={chats}
        keyExtractor={(item) => item.id}
        renderItem={renderChat}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Ionicons name="chatbubbles-outline" size={64} color="#ccc" />
            <Text style={styles.emptyText}>No conversations yet</Text>
            <Text style={styles.emptySubtext}>
              When you message an organization or they message you, it will
              appear here.
            </Text>
          </View>
        }
      />

      {/* Inline profile modal (only used if parent didn’t provide onViewProfile) */}
      <Modal
        visible={profileModalVisible}
        animationType="slide"
        onRequestClose={() => setProfileModalVisible(false)}
      >
        {profileUserId && (
          profileIsOrg ? (
            <OrganizationProfileView
              organizationId={profileUserId}
              onClose={() => setProfileModalVisible(false)}
              onStartChat={() => {
                // Already in chat context, just close
                setProfileModalVisible(false);
              }}
            />
          ) : (
            <VolunteerProfileView
              volunteerId={profileUserId}
              onClose={() => setProfileModalVisible(false)}
              onStartChat={() => {
                setProfileModalVisible(false);
              }}
            />
          )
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
  listContent: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 30 },
  chatItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 14,
    borderRadius: 20,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 3,
  },
  avatarContainer: { position: 'relative', marginRight: 14 },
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
  unreadDot: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#1F7A4D',
    borderWidth: 2,
    borderColor: '#fff',
  },
  chatInfo: { flex: 1 },
  chatHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  chatName: { fontSize: 16, fontWeight: '500', color: '#1a1a1a' },
  chatNameUnread: { fontWeight: '800', color: '#1a1a1a' },
  chatTime: { fontSize: 12, color: '#888' },
  lastMessage: { fontSize: 14, color: '#666' },
  lastMessageUnread: { color: '#1a1a1a', fontWeight: '600' },
  opportunityRef: { fontSize: 12, color: '#1F7A4D', marginTop: 4, fontWeight: '500' },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 40,
    marginTop: 100,
  },
  emptyText: {
    fontSize: 18,
    fontWeight: '700',
    color: '#666',
    marginTop: 16,
  },
  emptySubtext: {
    fontSize: 14,
    color: '#888',
    textAlign: 'center',
    marginTop: 8,
  },
});