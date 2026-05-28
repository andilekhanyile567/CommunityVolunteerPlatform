// screens/TeamChatScreen.tsx
import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, StyleSheet, FlatList, TextInput, TouchableOpacity,
  KeyboardAvoidingView, Platform, ActivityIndicator, Modal, StatusBar
} from 'react-native';
import { collection, query, orderBy, onSnapshot, addDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../firebaseConfig';
import { Ionicons } from '@expo/vector-icons';
import GroupInfoScreen from './GroupInfoScreen';

// ─── SAME DESIGN TOKENS ─────────────────────────
const C = {
  bg: '#0A0F0D',
  surface: '#111916',
  surfaceHigh: '#172118',
  surfaceRaised: '#1C2A1F',
  border: '#1E2E21',
  borderStrong: '#2A3E2D',
  emerald: '#22C55E',
  emeraldDim: '#16A34A',
  emeraldSubtle: 'rgba(34,197,94,0.08)',
  textPrimary: '#F0FDF4',
  textSecondary: '#6B7E6D',
  textMuted: '#3D4F3F',
  danger: '#EF4444',
};

const SERIF = Platform.OS === 'ios' ? 'Georgia' : 'serif';

// Avatar color
const AVATAR_PALETTE = ['#16A34A','#0D9488','#2563EB','#7C3AED','#DB2777','#EA580C','#D97706'];
function avatarColor(str: string) {
  const sum = str.split('').reduce((a, c) => a + c.charCodeAt(0), 0);
  return AVATAR_PALETTE[sum % AVATAR_PALETTE.length];
}

export default function TeamChatScreen({ team, onClose }: any) {
  const [messages, setMessages] = useState<any[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [showGroupInfo, setShowGroupInfo] = useState(false);
  const flatListRef = useRef<FlatList>(null);

  useEffect(() => {
    const q = query(collection(db, 'teams', team.id, 'messages'), orderBy('timestamp', 'asc'));
    const unsubscribe = onSnapshot(q, snapshot => {
      const msgs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setMessages(msgs);
      setLoading(false);
      setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 100);
    });
    return unsubscribe;
  }, [team.id]);

  const sendMessage = async () => {
    if (!newMessage.trim() || !auth.currentUser) return;
    try {
      await addDoc(collection(db, 'teams', team.id, 'messages'), {
        senderId: auth.currentUser.uid,
        senderName: auth.currentUser.displayName || 'Member',
        text: newMessage.trim(),
        timestamp: serverTimestamp(),
      });
      setNewMessage('');
    } catch (error) {
      console.error(error);
    }
  };

  const renderMessage = ({ item }: any) => {
    const isOwn = item.senderId === auth.currentUser?.uid;
    const color = avatarColor(item.senderId || item.senderName);
    const initial = item.senderName?.charAt(0).toUpperCase() ?? '?';

    return (
      <View style={[styles.messageRow, isOwn ? styles.rowRight : styles.rowLeft]}>
        {!isOwn && (
          <View style={[styles.avatar, { backgroundColor: color + '22' }]}>
            <Text style={[styles.avatarText, { color }]}>{initial}</Text>
          </View>
        )}

        <View style={{ maxWidth: '75%' }}>
          {!isOwn && <Text style={styles.sender}>{item.senderName}</Text>}

          <View style={[
            styles.bubble,
            isOwn ? styles.bubbleOwn : styles.bubbleOther
          ]}>
            <Text style={[
              styles.messageText,
              isOwn ? styles.textOwn : styles.textOther
            ]}>
              {item.text}
            </Text>
          </View>

          <Text style={styles.time}>
            {item.timestamp?.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </Text>
        </View>
      </View>
    );
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={C.emerald} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <StatusBar barStyle="light-content" backgroundColor={C.bg} />

      {/* HEADER */}
      <View style={styles.header}>
        <View style={styles.headerGlow} />

        <TouchableOpacity onPress={onClose} style={styles.iconBtn}>
          <Ionicons name="arrow-back" size={18} color={C.textPrimary} />
        </TouchableOpacity>

        <TouchableOpacity style={styles.headerCenter} onPress={() => setShowGroupInfo(true)}>
          <Text style={styles.headerTitle}>{team.name}</Text>
          <Text style={styles.headerSub}>Workspace chat</Text>
        </TouchableOpacity>

        <TouchableOpacity onPress={() => setShowGroupInfo(true)} style={styles.iconBtn}>
          <Ionicons name="information-circle-outline" size={18} color={C.textSecondary} />
        </TouchableOpacity>
      </View>

      {/* MESSAGES */}
      <FlatList
        ref={flatListRef}
        data={messages}
        keyExtractor={item => item.id}
        renderItem={renderMessage}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
      />

      {/* INPUT */}
      <View style={styles.inputWrap}>
        <TextInput
          style={styles.input}
          value={newMessage}
          onChangeText={setNewMessage}
          placeholder="Message..."
          placeholderTextColor={C.textMuted}
          multiline
        />
        <TouchableOpacity
          style={[styles.sendBtn, !newMessage.trim() && { opacity: 0.4 }]}
          onPress={sendMessage}
          disabled={!newMessage.trim()}
        >
          <Ionicons name="send" size={16} color={C.bg} />
        </TouchableOpacity>
      </View>

      {/* MODAL */}
      <Modal visible={showGroupInfo} animationType="slide">
        <GroupInfoScreen
          team={team}
          onClose={() => setShowGroupInfo(false)}
          onDeleted={() => { setShowGroupInfo(false); onClose(); }}
          onLeft={() => { setShowGroupInfo(false); onClose(); }}
        />
      </Modal>
    </KeyboardAvoidingView>
  );
}

// ─── STYLES ─────────────────────────
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },

  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },

  header: {
    paddingTop: 56,
    paddingBottom: 12,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.surface,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  headerGlow: {
    position: 'absolute',
    top: -60,
    right: -40,
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: 'rgba(34,197,94,0.1)',
  },
  headerCenter: { flex: 1, alignItems: 'center' },
  headerTitle: { fontSize: 15, fontWeight: '700', color: C.textPrimary, fontFamily: SERIF },
  headerSub: { fontSize: 11, color: C.textSecondary },

  iconBtn: {
    width: 34, height: 34, borderRadius: 10,
    backgroundColor: C.surfaceHigh,
    borderWidth: 1, borderColor: C.border,
    justifyContent: 'center', alignItems: 'center',
  },

  list: { padding: 14, paddingBottom: 20 },

  messageRow: { marginBottom: 14, flexDirection: 'row', gap: 8 },
  rowLeft: { alignSelf: 'flex-start' },
  rowRight: { alignSelf: 'flex-end', flexDirection: 'row-reverse' },

  avatar: {
    width: 32, height: 32, borderRadius: 10,
    justifyContent: 'center', alignItems: 'center',
  },
  avatarText: { fontWeight: '700', fontSize: 14 },

  sender: { fontSize: 11, color: C.textSecondary, marginBottom: 3 },

  bubble: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 14,
    borderWidth: 1,
  },
  bubbleOwn: {
    backgroundColor: C.emerald,
    borderColor: C.emeraldDim,
  },
  bubbleOther: {
    backgroundColor: C.surfaceRaised,
    borderColor: C.border,
  },

  messageText: { fontSize: 14 },
  textOwn: { color: C.bg },
  textOther: { color: C.textPrimary },

  time: {
    fontSize: 10,
    color: C.textMuted,
    marginTop: 4,
    alignSelf: 'flex-end',
  },

  inputWrap: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    padding: 12,
    borderTopWidth: 1,
    borderColor: C.border,
    backgroundColor: C.surface,
  },
  input: {
    flex: 1,
    backgroundColor: C.surfaceHigh,
    borderWidth: 1,
    borderColor: C.borderStrong,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    color: C.textPrimary,
    maxHeight: 100,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: C.emerald,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 8,
  },
});