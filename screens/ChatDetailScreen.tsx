// screens/ChatDetailScreen.tsx
import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Modal,
} from 'react-native';
import {
  collection,
  query,
  orderBy,
  onSnapshot,
  addDoc,
  updateDoc,
  doc,
  serverTimestamp,
  getDoc,
} from 'firebase/firestore';
import { auth, db } from '../firebaseConfig';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import VolunteerProfileView from './VolunteerProfileView';
import OrganizationProfileView from './OrganizationProfileView';
import { addNotification } from '../utils/notifications';

interface ChatDetailScreenProps {
  chatId: string;
  otherUserName: string;
  opportunityTitle?: string;
  onClose: () => void;
}

export default function ChatDetailScreen({
  chatId,
  otherUserName,
  opportunityTitle,
  onClose,
}: ChatDetailScreenProps) {
  const [messages, setMessages] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [newMessage, setNewMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [otherUserId, setOtherUserId] = useState<string | null>(null);
  const [showProfile, setShowProfile] = useState(false);
  const [profileIsOrg, setProfileIsOrg] = useState(false);
  const flatListRef = useRef<FlatList>(null);

  useEffect(() => {
    if (!chatId || !auth.currentUser) return;

    const chatRef = doc(db, 'chats', chatId);
    updateDoc(chatRef, {
      [`lastRead_${auth.currentUser.uid}`]: serverTimestamp(),
    }).catch(console.error);

    const fetchOtherUser = async () => {
      const chatDoc = await getDoc(chatRef);
      if (chatDoc.exists()) {
        const data = chatDoc.data();
        const otherId = data.participants.find((id: string) => id !== auth.currentUser?.uid);
        setOtherUserId(otherId);
        if (otherId) {
          const userDoc = await getDoc(doc(db, 'users', otherId));
          if (userDoc.exists()) {
            const userData = userDoc.data();
            setProfileIsOrg(!!(userData.organizationName || userData.orgName));
          }
        }
      }
    };
    fetchOtherUser();

    const messagesQuery = query(
      collection(db, 'chats', chatId, 'messages'),
      orderBy('timestamp', 'asc')
    );

    const unsubscribe = onSnapshot(messagesQuery, (snapshot) => {
      const msgs = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
      setMessages(msgs);
      setLoading(false);
      setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 100);
    });

    return unsubscribe;
  }, [chatId]);

  const sendMessage = async () => {
    if (!newMessage.trim() || !auth.currentUser) return;
    setSending(true);
    try {
      const messageData = {
        senderId: auth.currentUser.uid,
        senderName: auth.currentUser.displayName || 'Volunteer',
        text: newMessage.trim(),
        timestamp: serverTimestamp(),
      };
      await addDoc(collection(db, 'chats', chatId, 'messages'), messageData);
      await updateDoc(doc(db, 'chats', chatId), {
        lastMessage: newMessage.trim(),
        lastMessageTime: serverTimestamp(),
        lastMessageSenderId: auth.currentUser.uid,
      });

      if (otherUserId) {
        await addNotification({
          userId: otherUserId,
          title: otherUserName,
          body: newMessage.trim(),
          data: { screen: 'chat', chatId },
        });
      }

      setNewMessage('');
    } catch (error) {
      console.error('Error sending message:', error);
    } finally {
      setSending(false);
    }
  };

  const renderMessage = ({ item }: any) => {
    const isOwn = item.senderId === auth.currentUser?.uid;
    return (
      <View style={[styles.messageRow, isOwn ? styles.ownRow : styles.otherRow]}>
        <View style={[styles.bubbleWrapper, isOwn ? styles.ownWrapper : styles.otherWrapper]}>
          <View style={[styles.bubble, isOwn ? styles.ownBubble : styles.otherBubble]}>
            <Text style={[styles.messageText, isOwn ? styles.ownText : styles.otherText]}>
              {item.text}
            </Text>
          </View>
          <Text style={styles.messageTime}>
            {item.timestamp?.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </Text>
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
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
    >
      <LinearGradient
        colors={['#081411', '#1F7A4D', '#D9A441']}
        style={styles.header}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
      >
        <TouchableOpacity onPress={onClose} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.headerInfo}
          onPress={() => otherUserId && setShowProfile(true)}
          disabled={!otherUserId}
        >
          <Text style={styles.headerTitle}>{otherUserName}</Text>
          {opportunityTitle && (
            <Text style={styles.headerSubtitle}>{opportunityTitle}</Text>
          )}
        </TouchableOpacity>
        <View style={{ width: 24 }} />
      </LinearGradient>

      <FlatList
        ref={flatListRef}
        data={messages}
        keyExtractor={(item) => item.id}
        renderItem={renderMessage}
        contentContainerStyle={styles.messagesList}
        onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Ionicons name="chatbubble-outline" size={48} color="#ccc" />
            <Text style={styles.emptyText}>No messages yet</Text>
            <Text style={styles.emptySubtext}>Send a message to start the conversation!</Text>
          </View>
        }
      />

      <View style={styles.inputBar}>
        <TextInput
          style={styles.input}
          value={newMessage}
          onChangeText={setNewMessage}
          placeholder="Type a message..."
          placeholderTextColor="#999"
          multiline
        />
        <TouchableOpacity
          style={[styles.sendButton, (!newMessage.trim() || sending) && styles.sendButtonDisabled]}
          onPress={sendMessage}
          disabled={!newMessage.trim() || sending}
        >
          <Ionicons name="send" size={20} color="#fff" />
        </TouchableOpacity>
      </View>

      <Modal visible={showProfile} animationType="slide">
        {otherUserId && (
          profileIsOrg ? (
            <OrganizationProfileView
              organizationId={otherUserId}
              onClose={() => setShowProfile(false)}
              onStartChat={() => setShowProfile(false)}
            />
          ) : (
            <VolunteerProfileView
              volunteerId={otherUserId}
              onClose={() => setShowProfile(false)}
              onStartChat={() => setShowProfile(false)}
            />
          )
        )}
      </Modal>
    </KeyboardAvoidingView>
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
  headerInfo: { flex: 1, alignItems: 'center' },
  headerTitle: { fontSize: 18, fontWeight: '800', color: '#fff' },
  headerSubtitle: { fontSize: 12, color: 'rgba(255,255,255,0.85)', marginTop: 2 },
  messagesList: { paddingHorizontal: 12, paddingVertical: 16, flexGrow: 1 },
  messageRow: { marginBottom: 16 },
  ownRow: { alignItems: 'flex-end' },
  otherRow: { alignItems: 'flex-start' },
  bubbleWrapper: { maxWidth: '80%' },
  ownWrapper: { alignItems: 'flex-end' },
  otherWrapper: { alignItems: 'flex-start' },
  bubble: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 20,
    marginBottom: 4,
  },
  ownBubble: {
    backgroundColor: '#1F7A4D',
    borderBottomRightRadius: 4,
    shadowColor: '#1F7A4D',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 2,
  },
  otherBubble: {
    backgroundColor: '#fff',
    borderBottomLeftRadius: 4,
    borderWidth: 1,
    borderColor: '#e0e0e0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  messageText: { fontSize: 16, lineHeight: 22 },
  ownText: { color: '#fff' },
  otherText: { color: '#1a1a1a' },
  messageTime: { fontSize: 11, color: '#888', marginTop: 2 },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#fff',
    borderTopWidth: 1,
    borderTopColor: '#e0e0e0',
    paddingBottom: Platform.OS === 'ios' ? 20 : 8,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 24,
    paddingHorizontal: 16,
    paddingVertical: Platform.OS === 'ios' ? 12 : 8,
    maxHeight: 100,
    backgroundColor: '#fafafa',
    fontSize: 16,
    color: '#1a1a1a',
  },
  sendButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#1F7A4D',
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 8,
    shadowColor: '#1F7A4D',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 3,
  },
  sendButtonDisabled: { backgroundColor: '#ccc', shadowOpacity: 0 },
  emptyContainer: { alignItems: 'center', justifyContent: 'center', paddingVertical: 60 },
  emptyText: { fontSize: 16, fontWeight: '700', color: '#666', marginTop: 12 },
  emptySubtext: { fontSize: 14, color: '#888', textAlign: 'center', marginTop: 4 },
});