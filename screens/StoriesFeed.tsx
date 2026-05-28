// screens/StoriesFeed.tsx — Improved Quality Feed
import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  Image,
  Alert,
  Modal,
  TextInput,
  Platform,
  Dimensions,
  Animated,
  ScrollView,
  KeyboardAvoidingView,
  StatusBar,
  PanResponder,
  TouchableWithoutFeedback,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as Haptics from 'expo-haptics';
import {
  collection,
  query,
  orderBy,
  limit,
  getDocs,
  addDoc,
  updateDoc,
  doc,
  arrayUnion,
  arrayRemove,
  Timestamp,
  where,
  serverTimestamp,
  increment,
  getDoc,
} from 'firebase/firestore';
import { auth, db } from '../firebaseConfig';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import { findBlockedKeyword, readAdminSettings } from '../utils/adminSettings';

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');

// ─────────────────────────────────────────────────────────
// Palette — refined & intentional
// ─────────────────────────────────────────────────────────
const C = {
  primary:    '#081411',
  mid:        '#1F7A4D',
  light:      '#D9A441',
  accent:     '#FFD700',
  accentSoft: '#FFF9C4',
  white:      '#ffffff',
  bg:         '#062E1C',
  card:       '#ffffff',
  text:       '#111111',
  sub:        '#555555',
  muted:      '#AAAAAA',
  border:     '#EBEBEB',
  like:       '#FF3B5C',
  ring1:      '#D9A441',
  ring2:      '#FFD700',
  shimmer1:   '#F0F0F0',
  shimmer2:   '#E4E4E4',
};

const MAX_STORY_IMAGE_CHARS = 850_000;

const imageMimeFromUri = (uri?: string | null) => {
  const clean = (uri || '').split('?')[0].toLowerCase();
  if (clean.endsWith('.png')) return 'image/png';
  if (clean.endsWith('.webp')) return 'image/webp';
  if (clean.endsWith('.heic') || clean.endsWith('.heif')) return 'image/heic';
  return 'image/jpeg';
};

const dataUriFromPickedImage = (asset: ImagePicker.ImagePickerAsset) => {
  if (!asset.base64) return null;
  const mimeType = asset.mimeType || imageMimeFromUri(asset.uri);
  return `data:${mimeType};base64,${asset.base64}`;
};

const profileImageUri = (userData: any) => {
  if (userData?.profileImageBase64) {
    return `data:image/jpeg;base64,${userData.profileImageBase64}`;
  }
  return userData?.profileImage || userData?.photoURL || null;
};

// ─────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────
function timeAgo(date: Date): string {
  const diff = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 604800) return `${Math.floor(diff / 86400)}d ago`;
  return date.toLocaleDateString('en-ZA', { day: 'numeric', month: 'short' });
}

function useDoubleTap(onDoubleTap: () => void, delay = 280) {
  const lastTap = useRef<number>(0);
  return () => {
    const now = Date.now();
    if (now - lastTap.current < delay) onDoubleTap();
    lastTap.current = now;
  };
}

// ─────────────────────────────────────────────────────────
// Skeleton Loader
// ─────────────────────────────────────────────────────────
function SkeletonBlock({ w, h, radius = 8, style }: { w?: any; h: number; radius?: number; style?: any }) {
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(anim, { toValue: 1, duration: 900, useNativeDriver: true }),
        Animated.timing(anim, { toValue: 0, duration: 900, useNativeDriver: true }),
      ])
    ).start();
  }, []);
  const bg = anim.interpolate({ inputRange: [0, 1], outputRange: [C.shimmer1, C.shimmer2] });
  return (
    <Animated.View
      style={[{ width: w ?? '100%', height: h, borderRadius: radius, backgroundColor: bg }, style]}
    />
  );
}

function PostSkeleton() {
  return (
    <View style={[styles.postCard, { paddingTop: 14, paddingHorizontal: 14 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
        <SkeletonBlock w={42} h={42} radius={21} />
        <View style={{ marginLeft: 10, gap: 6 }}>
          <SkeletonBlock w={120} h={12} radius={6} />
          <SkeletonBlock w={70} h={10} radius={6} />
        </View>
      </View>
      <SkeletonBlock w={SCREEN_W} h={SCREEN_W} radius={0} style={{ marginHorizontal: -14 }} />
      <View style={{ flexDirection: 'row', marginTop: 12, gap: 14 }}>
        <SkeletonBlock w={24} h={24} radius={12} />
        <SkeletonBlock w={24} h={24} radius={12} />
        <SkeletonBlock w={24} h={24} radius={12} />
      </View>
      <SkeletonBlock w={80} h={12} radius={6} style={{ marginTop: 10 }} />
      <SkeletonBlock w={200} h={12} radius={6} style={{ marginTop: 8, marginBottom: 14 }} />
    </View>
  );
}

// ─────────────────────────────────────────────────────────
// Heart Burst
// ─────────────────────────────────────────────────────────
function HeartBurst({ visible }: { visible: boolean }) {
  const scale = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      scale.setValue(0);
      opacity.setValue(1);
      Animated.parallel([
        Animated.spring(scale, {
          toValue: 1,
          useNativeDriver: true,
          tension: 60,
          friction: 5,
        }),
        Animated.sequence([
          Animated.delay(350),
          Animated.timing(opacity, { toValue: 0, duration: 350, useNativeDriver: true }),
        ]),
      ]).start();
    }
  }, [visible]);

  if (!visible) return null;
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.heartBurst,
        { transform: [{ scale }], opacity },
      ]}
    >
      <Ionicons name="heart" size={96} color="rgba(255,255,255,0.95)" />
    </Animated.View>
  );
}

// ─────────────────────────────────────────────────────────
// Animated Story Ring
// ─────────────────────────────────────────────────────────
function AnimatedStoryRing({
  uri,
  label,
  isAdd,
  hasStory = true,
  onPress,
}: {
  uri?: string | null;
  label: string;
  isAdd?: boolean;
  hasStory?: boolean;
  onPress?: () => void;
}) {
  const rotate = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!isAdd && hasStory) {
      Animated.loop(
        Animated.timing(rotate, { toValue: 1, duration: 4000, useNativeDriver: true })
      ).start();
    }
  }, []);

  const spin = rotate.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });

  return (
    <TouchableOpacity style={styles.storyItem} activeOpacity={0.75} onPress={onPress}>
      <View style={styles.storyOuter}>
        {/* Gradient ring */}
        {!isAdd && hasStory ? (
          <LinearGradient
            colors={[C.ring1, C.ring2, C.ring1]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.storyGradientRing}
          />
        ) : (
          <View style={[styles.storyGradientRing, { backgroundColor: isAdd ? '#E8E8E8' : '#E8E8E8' }]} />
        )}

        <View style={styles.storyAvatarWrapper}>
          {isAdd ? (
            <View style={styles.storyAddInner}>
              <Ionicons name="add" size={24} color={C.mid} />
            </View>
          ) : (
            <Image
              source={uri ? { uri } : require('../assets/icon.png')}
              style={styles.storyAvatar}
            />
          )}
        </View>
      </View>
      <Text style={styles.storyLabel} numberOfLines={1}>{label}</Text>
    </TouchableOpacity>
  );
}

// ─────────────────────────────────────────────────────────
// Full-screen Story Viewer
// ─────────────────────────────────────────────────────────
function StoryViewer({
  visible,
  stories,
  startIndex,
  onClose,
}: {
  visible: boolean;
  stories: any[];
  startIndex: number;
  onClose: () => void;
}) {
  const [currentIndex, setCurrentIndex] = useState(startIndex);
  const progress = useRef(new Animated.Value(0)).current;
  const progressAnim = useRef<Animated.CompositeAnimation | null>(null);
  const translateY = useRef(new Animated.Value(0)).current;

  const story = stories[currentIndex];
  const STORY_DURATION = 5000;

  const startProgress = useCallback(() => {
    progress.setValue(0);
    progressAnim.current?.stop();
    progressAnim.current = Animated.timing(progress, {
      toValue: 1,
      duration: STORY_DURATION,
      useNativeDriver: false,
    });
    progressAnim.current.start(({ finished }) => {
      if (finished) goNext();
    });
  }, [currentIndex, stories.length]);

  useEffect(() => {
    if (visible) {
      setCurrentIndex(startIndex);
    }
  }, [visible, startIndex]);

  useEffect(() => {
    if (visible) startProgress();
    return () => progressAnim.current?.stop();
  }, [currentIndex, visible]);

  const goNext = () => {
    if (currentIndex < stories.length - 1) {
      setCurrentIndex(i => i + 1);
    } else {
      onClose();
    }
  };

  const goPrev = () => {
    if (currentIndex > 0) setCurrentIndex(i => i - 1);
  };

  // Swipe down to close
  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 10 && g.dy > 0,
      onPanResponderMove: (_, g) => {
        if (g.dy > 0) translateY.setValue(g.dy);
      },
      onPanResponderRelease: (_, g) => {
        if (g.dy > 100) {
          Animated.timing(translateY, {
            toValue: SCREEN_H,
            duration: 250,
            useNativeDriver: true,
          }).start(onClose);
        } else {
          Animated.spring(translateY, { toValue: 0, useNativeDriver: true }).start();
        }
      },
    })
  ).current;

  if (!visible || !story) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <StatusBar barStyle="light-content" />
      <Animated.View
        style={[styles.storyViewerContainer, { transform: [{ translateY }] }]}
        {...panResponder.panHandlers}
      >
        {/* Image */}
        <Image source={{ uri: story.imageUrl }} style={styles.storyViewerImage} resizeMode="cover" />

        {/* Dark gradient overlay top */}
        <LinearGradient
          colors={['rgba(0,0,0,0.65)', 'transparent']}
          style={styles.storyViewerTopGradient}
          pointerEvents="none"
        />

        {/* Dark gradient overlay bottom */}
        <LinearGradient
          colors={['transparent', 'rgba(0,0,0,0.75)']}
          style={styles.storyViewerBottomGradient}
          pointerEvents="none"
        />

        {/* Progress bars */}
        <View style={styles.storyProgressRow}>
          {stories.map((_, i) => (
            <View key={i} style={styles.storyProgressTrack}>
              <Animated.View
                style={[
                  styles.storyProgressFill,
                  {
                    width:
                      i < currentIndex
                        ? '100%'
                        : i === currentIndex
                        ? progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] })
                        : '0%',
                  },
                ]}
              />
            </View>
          ))}
        </View>

        {/* User info */}
        <View style={styles.storyViewerHeader}>
          <View style={styles.storyViewerUser}>
            <Image
              source={story.userImage ? { uri: story.userImage } : require('../assets/icon.png')}
              style={styles.storyViewerAvatar}
            />
            <View style={{ marginLeft: 10 }}>
              <Text style={styles.storyViewerName}>{story.userName}</Text>
              {story.createdAt && (
                <Text style={styles.storyViewerTime}>
                  {timeAgo(story.createdAt.toDate())}
                </Text>
              )}
            </View>
          </View>
          <TouchableOpacity onPress={onClose} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
            <Ionicons name="close" size={26} color="#fff" />
          </TouchableOpacity>
        </View>

        {/* Caption */}
        {story.caption ? (
          <View style={styles.storyViewerCaption}>
            <Text style={styles.storyViewerCaptionText}>{story.caption}</Text>
          </View>
        ) : null}

        {/* Tap zones */}
        <View style={styles.storyTapZones} pointerEvents="box-none">
          <TouchableWithoutFeedback onPress={goPrev}>
            <View style={styles.storyTapLeft} />
          </TouchableWithoutFeedback>
          <TouchableWithoutFeedback onPress={goNext}>
            <View style={styles.storyTapRight} />
          </TouchableWithoutFeedback>
        </View>
      </Animated.View>
    </Modal>
  );
}

// ─────────────────────────────────────────────────────────
// Post Card
// ─────────────────────────────────────────────────────────
function PostCard({
  item,
  onLike,
  onComment,
}: {
  item: any;
  onLike: (id: string, likes: string[]) => void;
  onComment: (item: any) => void;
}) {
  const alreadyLiked = item.likes?.includes(auth.currentUser?.uid);
  const [heartVisible, setHeartVisible] = useState(false);
  const likeScale = useRef(new Animated.Value(1)).current;
  const cardOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(cardOpacity, {
      toValue: 1,
      duration: 400,
      useNativeDriver: true,
    }).start();
  }, []);

  const triggerLike = () => {
    if (!alreadyLiked) {
      setHeartVisible(true);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      setTimeout(() => setHeartVisible(false), 900);
      onLike(item.id, item.likes || []);
    }
  };

  const handleDoubleTap = useDoubleTap(triggerLike);

  const animateLikeBtn = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    Animated.sequence([
      Animated.spring(likeScale, { toValue: 1.4, useNativeDriver: true, tension: 200, friction: 5 }),
      Animated.spring(likeScale, { toValue: 1, useNativeDriver: true, tension: 200 }),
    ]).start();
    onLike(item.id, item.likes || []);
  };

  return (
    <Animated.View style={[styles.postCard, { opacity: cardOpacity }]}>
      {/* Header */}
      <View style={styles.postHeader}>
        <View style={styles.postHeaderLeft}>
          <LinearGradient colors={[C.ring1, C.ring2]} style={styles.avatarRing}>
            <Image
              source={item.userImage ? { uri: item.userImage } : require('../assets/icon.png')}
              style={styles.postAvatar}
            />
          </LinearGradient>
          <View style={{ marginLeft: 10 }}>
            <Text style={styles.postUserName}>{item.userName}</Text>
            {item.createdAt && (
              <Text style={styles.postTime}>{timeAgo(item.createdAt.toDate())}</Text>
            )}
          </View>
        </View>
        <TouchableOpacity hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <Ionicons name="ellipsis-horizontal" size={20} color={C.muted} />
        </TouchableOpacity>
      </View>

      {/* Image */}
      {item.imageUrl ? (
        <TouchableOpacity activeOpacity={1} onPress={handleDoubleTap} style={styles.imageWrapper}>
          <Image source={{ uri: item.imageUrl }} style={styles.postImage} />
          <HeartBurst visible={heartVisible} />
        </TouchableOpacity>
      ) : null}

      {/* Actions row */}
      <View style={styles.postActions}>
        <View style={styles.postActionsLeft}>
          <TouchableOpacity style={styles.actionBtn} onPress={animateLikeBtn}>
            <Animated.View style={{ transform: [{ scale: likeScale }] }}>
              <Ionicons
                name={alreadyLiked ? 'heart' : 'heart-outline'}
                size={27}
                color={alreadyLiked ? C.like : C.text}
              />
            </Animated.View>
          </TouchableOpacity>
          <TouchableOpacity style={styles.actionBtn} onPress={() => onComment(item)}>
            <Ionicons name="chatbubble-outline" size={25} color={C.text} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.actionBtn}>
            <Ionicons name="paper-plane-outline" size={24} color={C.text} />
          </TouchableOpacity>
        </View>
        <TouchableOpacity>
          <Ionicons name="bookmark-outline" size={25} color={C.text} />
        </TouchableOpacity>
      </View>

      {/* Likes count */}
      {(item.likesCount || 0) > 0 && (
        <Text style={styles.likesCount}>
          {item.likesCount.toLocaleString()} {item.likesCount === 1 ? 'like' : 'likes'}
        </Text>
      )}

      {/* Caption */}
      {item.caption ? (
        <View style={styles.captionRow}>
          <Text style={styles.captionUser}>{item.userName} </Text>
          <Text style={styles.captionText}>{item.caption}</Text>
        </View>
      ) : null}

      {/* Comments preview */}
      <TouchableOpacity onPress={() => onComment(item)} style={styles.viewComments}>
        <Text style={styles.viewCommentsText}>View all comments</Text>
      </TouchableOpacity>
    </Animated.View>
  );
}

// ─────────────────────────────────────────────────────────
// Main Component
// ─────────────────────────────────────────────────────────
export default function StoriesFeed() {
  const [posts, setPosts]                       = useState<any[]>([]);
  const [loading, setLoading]                   = useState(true);
  const [refreshing, setRefreshing]             = useState(false);
  const [showCreateModal, setShowCreateModal]   = useState(false);
  const [newImage, setNewImage]                 = useState<string | null>(null);
  const [newCaption, setNewCaption]             = useState('');
  const [posting, setPosting]                   = useState(false);
  const [topStory, setTopStory]                 = useState<any>(null);
  const [showComments, setShowComments]         = useState(false);
  const [selectedPost, setSelectedPost]         = useState<any>(null);
  const [comments, setComments]                 = useState<any[]>([]);
  const [newComment, setNewComment]             = useState('');
  const [sendingComment, setSendingComment]     = useState(false);
  const [storyViewerOpen, setStoryViewerOpen]   = useState(false);
  const [storyViewerIndex, setStoryViewerIndex] = useState(0);
  const commentsSheetY = useRef(new Animated.Value(SCREEN_H)).current;

  useEffect(() => {
    fetchPosts();
    fetchTopStory();
    requestPermissions();
  }, []);

  const requestPermissions = async () => {
    if (Platform.OS !== 'web') {
      await ImagePicker.requestMediaLibraryPermissionsAsync();
    }
  };

  const fetchPosts = async () => {
    if (!auth.currentUser) return;
    try {
      const q = query(collection(db, 'posts'), orderBy('createdAt', 'desc'), limit(50));
      const snap = await getDocs(q);
      setPosts(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const fetchTopStory = async () => {
    try {
      const weekAgo = new Date();
      weekAgo.setDate(weekAgo.getDate() - 7);
      const q = query(
        collection(db, 'posts'),
        where('createdAt', '>=', Timestamp.fromDate(weekAgo)),
        orderBy('likesCount', 'desc'),
        limit(1)
      );
      const snap = await getDocs(q);
      setTopStory(snap.empty ? null : { id: snap.docs[0].id, ...snap.docs[0].data() });
    } catch (e) {
      console.error(e);
    }
  };

  const pickImage = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.35,
        base64: true,
      });
      if (!result.canceled && result.assets[0]) {
        const dataUri = dataUriFromPickedImage(result.assets[0]);
        if (!dataUri) {
          Alert.alert('Error', 'Could not process image. Please try another one.');
          return;
        }
        if (dataUri.length > MAX_STORY_IMAGE_CHARS) {
          Alert.alert(
            'Image too large',
            'Please choose a smaller photo or crop it tighter before sharing.'
          );
          return;
        }
        setNewImage(dataUri);
      }
    } catch {
      Alert.alert('Error', 'Could not pick image');
    }
  };

  const handleCreatePost = async () => {
    if (!auth.currentUser || !newImage) {
      Alert.alert('Photo required', 'Please select a photo for your story.');
      return;
    }
    setPosting(true);
    try {
      const userDoc = await getDoc(doc(db, 'users', auth.currentUser.uid));
      const userData = userDoc.exists() ? userDoc.data() : null;
      const adminSettings = await readAdminSettings();
      const blockedKeyword = findBlockedKeyword(newCaption, adminSettings.blockedKeywords);
      if (blockedKeyword) {
        Alert.alert('Post Flagged', `Your story contains a blocked keyword: "${blockedKeyword}".`);
        return;
      }
      if (!newImage.startsWith('data:image/') || newImage.length > MAX_STORY_IMAGE_CHARS) {
        Alert.alert('Image too large', 'Please choose the photo again before sharing.');
        return;
      }
      await addDoc(collection(db, 'posts'), {
        userId:    auth.currentUser.uid,
        userName:  userData?.displayName || auth.currentUser.displayName || 'Volunteer',
        userImage: profileImageUri(userData),
        imageUrl:  newImage,
        imageStorage: 'firestore-base64',
        caption:   newCaption.trim(),
        createdAt: serverTimestamp(),
        likes:     [],
        likesCount: 0,
      });
      setNewImage(null);
      setNewCaption('');
      setShowCreateModal(false);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      fetchPosts();
      fetchTopStory();
    } catch (error: any) {
      Alert.alert('Error', error?.message || 'Could not create post');
    } finally {
      setPosting(false);
    }
  };

  const handleLike = async (postId: string, currentLikes: string[]) => {
    if (!auth.currentUser) return;
    const uid = auth.currentUser.uid;
    const safeLikes = Array.isArray(currentLikes) ? currentLikes : [];
    const liked = safeLikes.includes(uid);
    setPosts(prev =>
      prev.map(p =>
        p.id !== postId ? p : {
          ...p,
          likes: liked ? (p.likes || []).filter((l: string) => l !== uid) : [...(p.likes || []), uid],
          likesCount: liked ? Math.max((p.likesCount || 1) - 1, 0) : (p.likesCount || 0) + 1,
        }
      )
    );
    try {
      await updateDoc(doc(db, 'posts', postId), {
        likes: liked ? arrayRemove(uid) : arrayUnion(uid),
        likesCount: increment(liked ? -1 : 1),
      });
      fetchTopStory();
    } catch (error: any) {
      Alert.alert('Could not update like', error?.message || 'Please try again.');
      fetchPosts();
    }
  };

  const openComments = (post: any) => {
    setSelectedPost(post);
    fetchComments(post.id);
    setShowComments(true);
    Animated.spring(commentsSheetY, {
      toValue: 0,
      useNativeDriver: true,
      tension: 70,
      friction: 12,
    }).start();
  };

  const closeComments = () => {
    Animated.timing(commentsSheetY, {
      toValue: SCREEN_H,
      duration: 300,
      useNativeDriver: true,
    }).start(() => setShowComments(false));
  };

  const fetchComments = async (postId: string) => {
    try {
      const q = query(
        collection(db, 'posts', postId, 'comments'),
        orderBy('createdAt', 'asc')
      );
      const snap = await getDocs(q);
      setComments(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    } catch (e) {
      console.error(e);
    }
  };

  const addComment = async () => {
    if (!selectedPost || !newComment.trim() || !auth.currentUser) return;
    setSendingComment(true);
    try {
      await addDoc(collection(db, 'posts', selectedPost.id, 'comments'), {
        userId:   auth.currentUser.uid,
        userName: auth.currentUser.displayName || 'Volunteer',
        text:     newComment.trim(),
        createdAt: serverTimestamp(),
      });
      setNewComment('');
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      fetchComments(selectedPost.id);
    } catch {
      Alert.alert('Error', 'Could not add comment');
    } finally {
      setSendingComment(false);
    }
  };

  const openStoryViewer = (index: number) => {
    setStoryViewerIndex(index);
    setStoryViewerOpen(true);
  };

  // ── List header ──────────────────────────────────────────
  const storyPosts = posts.filter(p => p.imageUrl).slice(0, 10);

  const ListHeader = () => (
    <View>
      {/* Stories bar */}
      <View style={styles.storiesSection}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.storiesScroll}
        >
          <AnimatedStoryRing isAdd label="Your Story" hasStory={false} />
          {storyPosts.map((p, i) => (
            <AnimatedStoryRing
              key={p.id}
              uri={p.userImage}
              label={p.userName?.split(' ')[0] ?? 'User'}
              onPress={() => openStoryViewer(i)}
            />
          ))}
        </ScrollView>
      </View>

      <View style={styles.divider} />

      {/* Top Story of the Week */}
      {topStory && (
        <TouchableOpacity
          style={styles.topStoryCard}
          onPress={() => openComments(topStory)}
          activeOpacity={0.9}
        >
          <LinearGradient
            colors={[C.primary, '#1e6b23', C.mid]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.topStoryGradient}
          >
            <View style={styles.topStoryBadge}>
              <Ionicons name="trophy" size={12} color={C.accent} />
              <Text style={styles.topStoryBadgeText}>Top Story This Week</Text>
            </View>

            <Image source={{ uri: topStory.imageUrl }} style={styles.topStoryImage} />

            <View style={styles.topStoryFooter}>
              <Text style={styles.topStoryCaption} numberOfLines={2}>
                {topStory.caption}
              </Text>
              <View style={styles.topStoryMeta}>
                <Ionicons name="heart" size={13} color={C.accent} />
                <Text style={styles.topStoryLikes}>{topStory.likesCount ?? 0} likes</Text>
                <Text style={styles.topStoryAuthor}>· {topStory.userName}</Text>
              </View>
            </View>
          </LinearGradient>
        </TouchableOpacity>
      )}

      {/* Section label */}
      <View style={styles.feedLabelRow}>
        <Text style={styles.feedLabel}>Latest Stories</Text>
        <View style={styles.feedLabelLine} />
      </View>
    </View>
  );

  // ─────────────────────────────────────────────────────────
  // Render
  // ─────────────────────────────────────────────────────────
  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={C.bg} />

      {/* ── App Header ── */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerLogo}>Impact</Text>
          <Text style={styles.headerSub}>Your community, your stories</Text>
        </View>
        <View style={styles.headerRight}>
          <TouchableOpacity style={styles.headerIconBtn} onPress={() => setShowCreateModal(true)}>
            <LinearGradient
              colors={[C.mid, C.light]}
              style={styles.headerAddGradient}
            >
              <Ionicons name="add" size={22} color="#fff" />
            </LinearGradient>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.headerIconBtn, { marginLeft: 10 }]}>
            <Ionicons name="notifications-outline" size={24} color={C.text} />
          </TouchableOpacity>
        </View>
      </View>

      {/* ── Feed ── */}
      {loading ? (
        <ScrollView>
          <PostSkeleton />
          <PostSkeleton />
        </ScrollView>
      ) : (
        <FlatList
          data={posts}
          keyExtractor={item => item.id}
          renderItem={({ item }) => (
            <PostCard item={item} onLike={handleLike} onComment={openComments} />
          )}
          ListHeaderComponent={ListHeader}
          contentContainerStyle={styles.listContent}
          refreshing={refreshing}
          onRefresh={() => { setRefreshing(true); fetchPosts(); fetchTopStory(); }}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <LinearGradient colors={[C.bg, '#eaf3e8']} style={styles.emptyIconCircle}>
                <Ionicons name="images-outline" size={48} color={C.light} />
              </LinearGradient>
              <Text style={styles.emptyTitle}>No stories yet</Text>
              <Text style={styles.emptySubtitle}>
                Be the first to share your volunteer moment!
              </Text>
              <TouchableOpacity
                style={styles.emptyBtn}
                onPress={() => setShowCreateModal(true)}
                activeOpacity={0.85}
              >
                <LinearGradient colors={[C.mid, C.light]} style={styles.emptyBtnGradient}>
                  <Ionicons name="camera-outline" size={18} color="#fff" />
                  <Text style={styles.emptyBtnText}>Share a Story</Text>
                </LinearGradient>
              </TouchableOpacity>
            </View>
          }
        />
      )}

      {/* ── Story Viewer Modal ── */}
      <StoryViewer
        visible={storyViewerOpen}
        stories={storyPosts}
        startIndex={storyViewerIndex}
        onClose={() => setStoryViewerOpen(false)}
      />

      {/* ── Create Post Modal ── */}
      <Modal
        visible={showCreateModal}
        animationType="slide"
        onRequestClose={() => setShowCreateModal(false)}
      >
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.createContainer}>
            {/* Modal header */}
            <LinearGradient colors={[C.bg, C.bg]} style={styles.createHeader}>
              <TouchableOpacity onPress={() => setShowCreateModal(false)} style={styles.createCloseBtn}>
                <Ionicons name="close" size={22} color={C.text} />
              </TouchableOpacity>
              <Text style={styles.createTitle}>New Story</Text>
              <TouchableOpacity
                onPress={handleCreatePost}
                disabled={posting || !newImage}
                style={[styles.shareBtn, (!newImage || posting) && { opacity: 0.35 }]}
              >
                {posting ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <LinearGradient colors={[C.mid, C.light]} style={styles.shareBtnGradient}>
                    <Text style={styles.shareBtnText}>Share</Text>
                  </LinearGradient>
                )}
              </TouchableOpacity>
            </LinearGradient>

            <ScrollView
              contentContainerStyle={styles.createBody}
              keyboardShouldPersistTaps="handled"
            >
              {/* Image picker */}
              <TouchableOpacity
                style={styles.imagePicker}
                onPress={pickImage}
                activeOpacity={0.88}
              >
                {newImage ? (
                  <View>
                    <Image source={{ uri: newImage }} style={styles.previewImage} />
                    <View style={styles.changePhotoOverlay}>
                      <Ionicons name="camera" size={18} color="#fff" />
                      <Text style={styles.changePhotoText}>Change photo</Text>
                    </View>
                  </View>
                ) : (
                  <LinearGradient
                    colors={['#F2F5F0', '#E8EDE5']}
                    style={styles.imagePlaceholder}
                  >
                    <View style={styles.imagePlaceholderInner}>
                      <View style={styles.imagePlaceholderIconCircle}>
                        <Ionicons name="camera-outline" size={42} color={C.mid} />
                      </View>
                      <Text style={styles.imagePlaceholderText}>Tap to add photo</Text>
                      <Text style={styles.imagePlaceholderSub}>
                        Share your volunteer moment
                      </Text>
                    </View>
                  </LinearGradient>
                )}
              </TouchableOpacity>

              {/* Caption input */}
              <View style={styles.captionInputWrapper}>
                <Image
                  source={require('../assets/icon.png')}
                  style={styles.captionAvatar}
                />
                <TextInput
                  style={styles.captionInput}
                  placeholder="Write a caption..."
                  placeholderTextColor={C.muted}
                  value={newCaption}
                  onChangeText={setNewCaption}
                  multiline
                />
              </View>

              {/* Helper hint */}
              <View style={styles.createHint}>
                <Ionicons name="information-circle-outline" size={15} color={C.muted} />
                <Text style={styles.createHintText}>
                  Your story will be visible to the whole community
                </Text>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ── Comments Sheet ── */}
      {showComments && (
        <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
          {/* Scrim */}
          <TouchableWithoutFeedback onPress={closeComments}>
            <Animated.View style={[styles.commentsScrim]} />
          </TouchableWithoutFeedback>

          {/* Sheet */}
          <Animated.View
            style={[
              styles.commentsSheet,
              { transform: [{ translateY: commentsSheetY }] },
            ]}
          >
            {/* Handle */}
            <View style={styles.handleBar} />

            <View style={styles.commentsHeaderRow}>
              <Text style={styles.commentsTitle}>Comments</Text>
              <TouchableOpacity onPress={closeComments}>
                <Ionicons name="close" size={22} color={C.muted} />
              </TouchableOpacity>
            </View>

            <FlatList
              data={comments}
              keyExtractor={item => item.id}
              contentContainerStyle={{ paddingVertical: 12, paddingHorizontal: 16 }}
              renderItem={({ item }) => (
                <View style={styles.commentItem}>
                  <Image
                    source={require('../assets/icon.png')}
                    style={styles.commentAvatar}
                  />
                  <View style={styles.commentBubble}>
                    <Text style={styles.commentUser}>{item.userName}</Text>
                    <Text style={styles.commentText}>{item.text}</Text>
                    {item.createdAt && (
                      <Text style={styles.commentTime}>
                        {timeAgo(item.createdAt.toDate())}
                      </Text>
                    )}
                  </View>
                </View>
              )}
              ListEmptyComponent={
                <View style={styles.noCommentsContainer}>
                  <Ionicons name="chatbubble-outline" size={36} color={C.border} />
                  <Text style={styles.noComments}>No comments yet. Be the first!</Text>
                </View>
              }
              style={{ flex: 1 }}
            />

            {/* Comment input */}
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
              <View style={styles.commentInputRow}>
                <Image
                  source={require('../assets/icon.png')}
                  style={styles.commentInputAvatar}
                />
                <TextInput
                  style={styles.commentInput}
                  placeholder="Add a comment..."
                  placeholderTextColor={C.muted}
                  value={newComment}
                  onChangeText={setNewComment}
                  returnKeyType="send"
                  onSubmitEditing={addComment}
                />
                <TouchableOpacity
                  onPress={addComment}
                  disabled={!newComment.trim() || sendingComment}
                  style={[styles.sendBtn, !newComment.trim() && { opacity: 0.3 }]}
                >
                  {sendingComment ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : (
                    <LinearGradient colors={[C.mid, C.light]} style={styles.sendBtnGradient}>
                      <Ionicons name="send" size={15} color="#fff" />
                    </LinearGradient>
                  )}
                </TouchableOpacity>
              </View>
            </KeyboardAvoidingView>
          </Animated.View>
        </View>
      )}
    </View>
  );
}

// ─────────────────────────────────────────────────────────
// Styles
// ─────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  container:   { flex: 1, backgroundColor: C.bg },
  listContent: { paddingBottom: 60 },

  // ── Header ──
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: Platform.OS === 'ios' ? 58 : 44,
    paddingBottom: 12,
    backgroundColor: C.bg,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  headerLogo: {
    fontSize: 26,
    fontWeight: '800',
    color: C.primary,
    letterSpacing: -0.8,
  },
  headerSub: {
    fontSize: 11,
    color: C.muted,
    marginTop: 1,
    letterSpacing: 0.2,
  },
  headerRight:       { flexDirection: 'row', alignItems: 'center' },
  headerIconBtn:     { justifyContent: 'center', alignItems: 'center' },
  headerAddGradient: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },

  // ── Stories ──
  storiesSection: { paddingTop: 14, paddingBottom: 10, backgroundColor: C.bg },
  storiesScroll:  { paddingHorizontal: 14, gap: 4 },
  storyItem:      { alignItems: 'center', marginRight: 12, width: 72 },
  storyOuter: {
    width: 68,
    height: 68,
    justifyContent: 'center',
    alignItems: 'center',
  },
  storyGradientRing: {
    position: 'absolute',
    width: 68,
    height: 68,
    borderRadius: 34,
  },
  storyAvatarWrapper: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#fff',
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2.5,
    borderColor: '#fff',
  },
  storyAvatar: { width: 60, height: 60, borderRadius: 30 },
  storyAddInner: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#F2F5F0',
    justifyContent: 'center',
    alignItems: 'center',
  },
  storyLabel: {
    fontSize: 11,
    color: C.sub,
    marginTop: 5,
    fontWeight: '500',
    textAlign: 'center',
    width: 70,
  },
  divider: { height: 1, backgroundColor: C.border },

  // ── Top Story ──
  topStoryCard: {
    marginHorizontal: 16,
    marginTop: 18,
    marginBottom: 4,
    borderRadius: 22,
    overflow: 'hidden',
    shadowColor: C.primary,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.22,
    shadowRadius: 18,
    elevation: 8,
  },
  topStoryGradient: { padding: 16 },
  topStoryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignSelf: 'flex-start',
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginBottom: 12,
    gap: 5,
  },
  topStoryBadgeText: { fontSize: 11.5, fontWeight: '700', color: C.accent },
  topStoryImage: {
    width: '100%',
    height: 190,
    borderRadius: 14,
    marginBottom: 12,
  },
  topStoryFooter: {},
  topStoryCaption: { fontSize: 15, fontWeight: '700', color: '#fff', lineHeight: 21, marginBottom: 6 },
  topStoryMeta:   { flexDirection: 'row', alignItems: 'center', gap: 5 },
  topStoryLikes:  { fontSize: 12, color: C.accent, fontWeight: '600' },
  topStoryAuthor: { fontSize: 12, color: 'rgba(255,255,255,0.6)' },

  // ── Feed label ──
  feedLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginTop: 22,
    marginBottom: 4,
    gap: 10,
  },
  feedLabel: { fontSize: 13, fontWeight: '700', color: C.muted, letterSpacing: 0.8 },
  feedLabelLine: { flex: 1, height: 1, backgroundColor: C.border },

  // ── Post Card ──
  postCard: { backgroundColor: C.card, marginBottom: 1 },
  postHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  postHeaderLeft: { flexDirection: 'row', alignItems: 'center' },
  avatarRing: {
    width: 42,
    height: 42,
    borderRadius: 21,
    padding: 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  postAvatar:   { width: 36, height: 36, borderRadius: 18, borderWidth: 2, borderColor: '#fff' },
  postUserName: { fontSize: 13.5, fontWeight: '700', color: C.text },
  postTime:     { fontSize: 11.5, color: C.muted, marginTop: 1 },

  imageWrapper: { width: '100%', position: 'relative' },
  postImage: { width: SCREEN_W, height: SCREEN_W, resizeMode: 'cover' },
  heartBurst: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    marginTop: -48,
    marginLeft: -48,
    zIndex: 10,
  },

  postActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 4,
  },
  postActionsLeft: { flexDirection: 'row', alignItems: 'center' },
  actionBtn:   { marginRight: 16 },
  likesCount: {
    fontSize: 13.5,
    fontWeight: '700',
    color: C.text,
    paddingHorizontal: 14,
    marginBottom: 4,
  },
  captionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 14,
    marginBottom: 4,
  },
  captionUser: { fontSize: 13.5, fontWeight: '700', color: C.text },
  captionText: { fontSize: 13.5, color: C.text, lineHeight: 19 },
  viewComments: { paddingHorizontal: 14, paddingTop: 4, paddingBottom: 12 },
  viewCommentsText: { fontSize: 13, color: C.muted },

  // ── Empty State ──
  emptyContainer: { alignItems: 'center', paddingTop: 64, paddingHorizontal: 40 },
  emptyIconCircle: {
    width: 100,
    height: 100,
    borderRadius: 50,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  emptyTitle:    { fontSize: 21, fontWeight: '800', color: C.text, marginBottom: 8 },
  emptySubtitle: { fontSize: 14.5, color: C.muted, textAlign: 'center', lineHeight: 20 },
  emptyBtn:      { marginTop: 26, borderRadius: 26, overflow: 'hidden' },
  emptyBtnGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 28,
    paddingVertical: 14,
    borderRadius: 26,
  },
  emptyBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },

  // ── Create Modal ──
  createContainer: { flex: 1, backgroundColor: C.bg },
  createHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: Platform.OS === 'ios' ? 58 : 44,
    paddingHorizontal: 18,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  createCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F0F0F0',
    justifyContent: 'center',
    alignItems: 'center',
  },
  createTitle:    { fontSize: 16, fontWeight: '700', color: C.text },
  shareBtn:       { borderRadius: 20, overflow: 'hidden' },
  shareBtnGradient: {
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderRadius: 20,
    minWidth: 72,
    alignItems: 'center',
  },
  shareBtnText: { color: '#fff', fontWeight: '700', fontSize: 14.5 },
  createBody:   { paddingHorizontal: 18, paddingTop: 22, paddingBottom: 40 },
  imagePicker:  { borderRadius: 20, overflow: 'hidden', marginBottom: 22 },
  previewImage: { width: '100%', height: SCREEN_W - 36, resizeMode: 'cover' },
  changePhotoOverlay: {
    position: 'absolute',
    bottom: 14,
    right: 14,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 7,
    gap: 6,
  },
  changePhotoText:    { color: '#fff', fontSize: 13, fontWeight: '600' },
  imagePlaceholder:   { borderRadius: 20 },
  imagePlaceholderInner: {
    height: SCREEN_W - 36,
    justifyContent: 'center',
    alignItems: 'center',
  },
  imagePlaceholderIconCircle: {
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: 'rgba(46,125,50,0.08)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  imagePlaceholderText: { fontSize: 15.5, fontWeight: '700', color: C.sub },
  imagePlaceholderSub:  { fontSize: 13, color: C.muted, marginTop: 5 },
  captionInputWrapper: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderTopWidth: 1,
    borderTopColor: C.border,
    paddingTop: 18,
    gap: 12,
  },
  captionAvatar: { width: 36, height: 36, borderRadius: 18 },
  captionInput: {
    flex: 1,
    fontSize: 15,
    color: C.text,
    minHeight: 70,
    textAlignVertical: 'top',
    paddingTop: 2,
  },
  createHint: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 20,
    gap: 6,
  },
  createHintText: { fontSize: 12.5, color: C.muted },

  // ── Comments Sheet ──
  commentsScrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  commentsSheet: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#fff',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    maxHeight: SCREEN_H * 0.78,
    minHeight: 340,
    paddingBottom: Platform.OS === 'ios' ? 32 : 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.12,
    shadowRadius: 20,
    elevation: 20,
  },
  handleBar: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#E0E0E0',
    alignSelf: 'center',
    marginTop: 12,
    marginBottom: 4,
  },
  commentsHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  commentsTitle: { fontSize: 16, fontWeight: '800', color: C.text },
  commentItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 14,
    gap: 10,
  },
  commentAvatar: { width: 34, height: 34, borderRadius: 17, marginTop: 2 },
  commentBubble: {
    flex: 1,
    backgroundColor: '#F5F7F3',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  commentUser: { fontSize: 13, fontWeight: '700', color: C.mid, marginBottom: 3 },
  commentText: { fontSize: 14, color: C.text, lineHeight: 19 },
  commentTime: { fontSize: 11, color: C.muted, marginTop: 4 },
  noCommentsContainer: { alignItems: 'center', paddingTop: 36, gap: 10 },
  noComments: { textAlign: 'center', color: C.muted, fontSize: 14 },
  commentInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 6,
    borderTopWidth: 1,
    borderTopColor: C.border,
    gap: 10,
  },
  commentInputAvatar: { width: 34, height: 34, borderRadius: 17 },
  commentInput: {
    flex: 1,
    backgroundColor: '#F2F5F0',
    borderRadius: 22,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 14,
    color: C.text,
  },
  sendBtn:         { borderRadius: 18, overflow: 'hidden' },
  sendBtnGradient: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },

  // ── Story Viewer ──
  storyViewerContainer: {
    flex: 1,
    backgroundColor: '#000',
  },
  storyViewerImage: {
    width: SCREEN_W,
    height: SCREEN_H,
    position: 'absolute',
  },
  storyViewerTopGradient: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 180,
    zIndex: 1,
  },
  storyViewerBottomGradient: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 220,
    zIndex: 1,
  },
  storyProgressRow: {
    flexDirection: 'row',
    paddingHorizontal: 10,
    paddingTop: Platform.OS === 'ios' ? 56 : 42,
    gap: 4,
    zIndex: 10,
  },
  storyProgressTrack: {
    flex: 1,
    height: 2.5,
    backgroundColor: 'rgba(255,255,255,0.35)',
    borderRadius: 2,
    overflow: 'hidden',
  },
  storyProgressFill: {
    height: '100%',
    backgroundColor: '#fff',
    borderRadius: 2,
  },
  storyViewerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingTop: 12,
    zIndex: 10,
  },
  storyViewerUser:   { flexDirection: 'row', alignItems: 'center' },
  storyViewerAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.7)',
  },
  storyViewerName: { fontSize: 14, fontWeight: '700', color: '#fff' },
  storyViewerTime: { fontSize: 12, color: 'rgba(255,255,255,0.65)', marginTop: 1 },
  storyViewerCaption: {
    position: 'absolute',
    bottom: Platform.OS === 'ios' ? 52 : 36,
    left: 0,
    right: 0,
    paddingHorizontal: 20,
    zIndex: 10,
  },
  storyViewerCaptionText: {
    fontSize: 15,
    color: '#fff',
    fontWeight: '600',
    lineHeight: 22,
    textShadowColor: 'rgba(0,0,0,0.5)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  storyTapZones: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: 'row',
    zIndex: 5,
    marginTop: 140,
    marginBottom: 100,
  },
  storyTapLeft:  { flex: 1 },
  storyTapRight: { flex: 1 },
});
