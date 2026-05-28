// screens/AdminDashboard.tsx
import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Modal,
  Alert,
  TextInput,
  FlatList,
  Platform,
  RefreshControl,
  Animated,
  Dimensions,
  Switch,
} from 'react-native';
import {
  collection,
  query,
  where,
  getDocs,
  doc,
  updateDoc,
  deleteDoc,
  setDoc,       // ✅ replaces updateDoc for admin/settings
  addDoc,
  getDoc,
  orderBy,
  Timestamp,
  writeBatch,
  limit,
  startAfter,
} from 'firebase/firestore';
import { signOut } from 'firebase/auth';
import { auth, db } from '../firebaseConfig';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { premiumTheme as PT } from '../utils/theme';

const { width: SCREEN_W } = Dimensions.get('window');

// ─────────────────────────────────────────────────────────────
//  Design tokens — deep-forest green gradient system
// ─────────────────────────────────────────────────────────────
const T = {
  // Greens
  g950: PT.ink,
  g900: PT.ink2,
  g800: PT.forest,
  g700: PT.emerald,
  g600: '#2E9B40',
  g500: PT.mint,
  g400: '#81E6B0',
  g200: '#B8F0C2',
  g100: '#E8FAE9',
  g50:  '#F4FDF5',

  // Accents
  amber:      PT.gold,
  amberSoft:  PT.goldSoft,
  sky:        PT.sapphire,
  skySoft:    PT.sapphireSoft,
  rose:       PT.coral,
  roseSoft:   PT.coralSoft,
  violet:     PT.violet,
  violetSoft: PT.violetSoft,
  teal:       PT.teal,
  tealSoft:   PT.tealSoft,
  indigo:     '#4F46E5',
  indigoSoft: '#EEF2FF',

  // Neutrals
  white:  '#FFFFFF',
  ink:    PT.text,
  sub:    PT.sub,
  muted:  PT.muted,
  border: PT.border,
  card:   PT.surface,
  bg:     PT.canvas,

  // Gradients
  headerGrad: PT.headerGradient,
  tabGrad:    ['#0F3A1A', '#1A5C28'] as const,
  btnGrad:    PT.buttonGradient,
  cardGrad:   PT.cardGradient,
  rootGrad:   PT.rootGradient,
};

// ─────────────────────────────────────────────────────────────
//  Tabs
// ─────────────────────────────────────────────────────────────
type TabType =
  | 'overview' | 'users' | 'opportunities' | 'stories'
  | 'reports'  | 'notifications' | 'alerts' | 'categories'
  | 'analytics' | 'settings';

const TABS: { key: TabType; icon: keyof typeof Ionicons.glyphMap; label: string }[] = [
  { key: 'overview',       icon: 'grid',                label: 'Overview'    },
  { key: 'analytics',      icon: 'bar-chart',           label: 'Analytics'   },
  { key: 'users',          icon: 'people',              label: 'Users'       },
  { key: 'opportunities',  icon: 'briefcase',           label: 'Opps'        },
  { key: 'stories',        icon: 'newspaper',           label: 'Stories'     },
  { key: 'reports',        icon: 'flag',                label: 'Reports'     },
  { key: 'notifications',  icon: 'notifications',       label: 'Notify'      },
  { key: 'alerts',         icon: 'warning',             label: 'Alerts'      },
  { key: 'categories',     icon: 'pricetags',           label: 'Categories'  },
  { key: 'settings',       icon: 'settings',            label: 'Settings'    },
];

// ─────────────────────────────────────────────────────────────
//  Shared helper: upsert admin/settings (FIXES the main bug)
//  Uses setDoc with merge:true so the doc is created if absent
// ─────────────────────────────────────────────────────────────
const upsertAdminSettings = (data: Record<string, unknown>) =>
  setDoc(doc(db, 'admin', 'settings'), data, { merge: true });

// ─────────────────────────────────────────────────────────────
//  Sub-components
// ─────────────────────────────────────────────────────────────
function StatCard({ icon, label, value, color, soft, delay = 0 }: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string; value: number; color: string; soft: string; delay?: number;
}) {
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(anim, { toValue: 1, delay, useNativeDriver: true, tension: 55, friction: 8 }).start();
  }, []);
  return (
    <Animated.View style={[sc.card, { backgroundColor: soft, opacity: anim, transform: [{ scale: anim }] }]}>
      <View style={[sc.iconWrap, { backgroundColor: color + '25' }]}>
        <Ionicons name={icon} size={20} color={color} />
      </View>
      <Text style={[sc.value, { color }]}>{value.toLocaleString()}</Text>
      <Text style={sc.label}>{label}</Text>
    </Animated.View>
  );
}

function SectionHeader({ title, count }: { title: string; count?: number }) {
  return (
    <View style={sh.row}>
      <View style={sh.accent} />
      <Text style={sh.title}>{title}</Text>
      {count !== undefined && (
        <View style={sh.badge}>
          <Text style={sh.badgeText}>{count}</Text>
        </View>
      )}
    </View>
  );
}

function RolePill({ role }: { role: string }) {
  const map: Record<string, { bg: string; color: string }> = {
    volunteer:    { bg: T.g100,        color: T.g700 },
    organization: { bg: T.skySoft,     color: T.sky  },
    admin:        { bg: T.violetSoft,  color: T.violet },
  };
  const st = map[role] || { bg: '#eee', color: '#555' };
  return (
    <View style={[rp.pill, { backgroundColor: st.bg }]}>
      <Text style={[rp.text, { color: st.color }]}>{role.toUpperCase()}</Text>
    </View>
  );
}

function StatusPill({ status }: { status: string }) {
  const map: Record<string, { bg: string; color: string }> = {
    pending:   { bg: T.amberSoft, color: T.amber },
    resolved:  { bg: T.g100,      color: T.g700  },
    dismissed: { bg: '#F5F5F5',   color: '#777'  },
    active:    { bg: T.g100,      color: T.g700  },
    completed: { bg: T.skySoft,   color: T.sky   },
    inactive:  { bg: '#F5F5F5',   color: '#777'  },
    expired:   { bg: '#F5F5F5',   color: '#777'  },
  };
  const st = map[status] || { bg: '#F5F5F5', color: '#777' };
  return (
    <View style={[sp.pill, { backgroundColor: st.bg }]}>
      <View style={[sp.dot, { backgroundColor: st.color }]} />
      <Text style={[sp.text, { color: st.color }]}>{status.toUpperCase()}</Text>
    </View>
  );
}

function EmptyState({ icon, text }: { icon: keyof typeof Ionicons.glyphMap; text: string }) {
  return (
    <View style={es.wrap}>
      <View style={es.iconWrap}>
        <Ionicons name={icon} size={36} color={T.muted} />
      </View>
      <Text style={es.text}>{text}</Text>
    </View>
  );
}

// ─────────────────────────────────────────────────────────────
//  Report card
// ─────────────────────────────────────────────────────────────
function ReportCard({ item, onView, onResolve, onDismiss }: {
  item: any; onView: () => void; onResolve?: () => void; onDismiss?: () => void;
}) {
  const isPending = item.status === 'pending';
  return (
    <View style={[rc.card, isPending && rc.cardPending]}>
      {isPending && <View style={rc.urgentBar} />}
      <View style={rc.top}>
        <View style={{ flex: 1, paddingLeft: isPending ? 10 : 0 }}>
          <Text style={rc.type}>{item.type?.toUpperCase() || 'REPORT'}</Text>
          <Text style={rc.target} numberOfLines={1}>{item.targetName || item.targetId || 'Unknown'}</Text>
          <Text style={rc.reason} numberOfLines={2}>{item.reason || 'No reason provided'}</Text>
        </View>
        <StatusPill status={item.status || 'pending'} />
      </View>
      <View style={rc.meta}>
        <Ionicons name="person-outline" size={12} color={T.muted} />
        <Text style={rc.metaText}>{item.reporterName || 'Anonymous'}</Text>
        <Text style={rc.dot}>·</Text>
        <Ionicons name="time-outline" size={12} color={T.muted} />
        <Text style={rc.metaText}>{item.createdAt?.toDate?.().toLocaleDateString() || 'N/A'}</Text>
      </View>
      <View style={rc.actions}>
        <TouchableOpacity style={rc.viewBtn} onPress={onView}>
          <Ionicons name="eye-outline" size={14} color={T.sky} />
          <Text style={[rc.btnText, { color: T.sky }]}>Details</Text>
        </TouchableOpacity>
        {isPending && onResolve && (
          <TouchableOpacity style={[rc.actionBtn, { backgroundColor: T.g100 }]} onPress={onResolve}>
            <Ionicons name="checkmark-circle" size={14} color={T.g700} />
            <Text style={[rc.btnText, { color: T.g700 }]}>Resolve</Text>
          </TouchableOpacity>
        )}
        {isPending && onDismiss && (
          <TouchableOpacity style={[rc.actionBtn, { backgroundColor: T.roseSoft }]} onPress={onDismiss}>
            <Ionicons name="close-circle" size={14} color={T.rose} />
            <Text style={[rc.btnText, { color: T.rose }]}>Dismiss</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

// ═════════════════════════════════════════════════════════════
//  MAIN COMPONENT
// ═════════════════════════════════════════════════════════════
export default function AdminDashboard() {
  const [activeTab, setActiveTab]         = useState<TabType>('overview');
  const [loading, setLoading]             = useState(true);
  const [refreshing, setRefreshing]       = useState(false);
  const [stats, setStats]                 = useState<any>({});
  const [users, setUsers]                 = useState<any[]>([]);
  const [opportunities, setOpportunities] = useState<any[]>([]);
  const [stories, setStories]             = useState<any[]>([]);
  const [reports, setReports]             = useState<any[]>([]);
  const [selectedUser, setSelectedUser]   = useState<any>(null);
  const [showUserModal, setShowUserModal] = useState(false);
  const [selectedReport, setSelectedReport]   = useState<any>(null);
  const [showReportModal, setShowReportModal] = useState(false);
  const [blockedKeywords, setBlockedKeywords] = useState<string[]>([]);
  const [newKeyword, setNewKeyword]           = useState('');
  const [userSearch, setUserSearch]           = useState('');
  const [userRoleFilter, setUserRoleFilter]   = useState<'all' | 'volunteer' | 'organization' | 'admin'>('all');
  const slideAnim = useRef(new Animated.Value(0)).current;

  // Alerts
  const [alerts, setAlerts]               = useState<any[]>([]);
  const [showCreateAlertModal, setShowCreateAlertModal] = useState(false);
  const [alertFormTitle, setAlertFormTitle]             = useState('');
  const [alertFormDescription, setAlertFormDescription] = useState('');
  const [alertFormCity, setAlertFormCity]               = useState('');
  const [alertFormExpiryHours, setAlertFormExpiryHours] = useState('6');
  const [creatingAlert, setCreatingAlert]               = useState(false);

  // Categories
  const [categories, setCategories] = useState<string[]>([]);
  const [newCategory, setNewCategory] = useState('');

  // Notifications
  const [notifTitle, setNotifTitle]   = useState('');
  const [notifBody, setNotifBody]     = useState('');
  const [notifTarget, setNotifTarget] = useState<'all' | 'volunteer' | 'organization'>('all');
  const [sendingNotif, setSendingNotif] = useState(false);

  // Settings toggles
  const [maintenanceMode, setMaintenanceMode]           = useState(false);
  const [allowNewRegistrations, setAllowNewRegistrations] = useState(true);
  const [requireEmailVerification, setRequireEmailVerification] = useState(false);
  const [autoExpireOpps, setAutoExpireOpps]             = useState(true);
  const [savingSettings, setSavingSettings]             = useState(false);

  // Analytics
  const [analyticsData, setAnalyticsData] = useState<any>({});

  // Opportunity status filter
  const [oppStatusFilter, setOppStatusFilter] = useState<'all' | 'active' | 'inactive' | 'completed'>('all');

  useEffect(() => { fetchDashboardData(); }, []);

  useEffect(() => {
    slideAnim.setValue(0);
    Animated.timing(slideAnim, { toValue: 1, duration: 220, useNativeDriver: true }).start();
  }, [activeTab]);

  // ── Fetch all data ─────────────────────────────────────────
  const fetchDashboardData = async () => {
    setLoading(true);
    try {
      await Promise.all([
        fetchStats(), fetchUsers(), fetchOpportunities(),
        fetchStories(), fetchReports(), fetchBlockedKeywords(),
        fetchAlerts(), fetchCategories(), fetchSettings(), fetchAnalytics(),
      ]);
    } catch {
      Alert.alert('Error', 'Failed to load dashboard data. Check your connection.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => { setRefreshing(true); fetchDashboardData(); };

  const fetchStats = async () => {
    const [usersSnap, oppsSnap, appsSnap, reportsSnap, alertsSnap] = await Promise.all([
      getDocs(collection(db, 'users')),
      getDocs(collection(db, 'opportunities')),
      getDocs(collection(db, 'applications')),
      getDocs(query(collection(db, 'reports'), where('status', '==', 'pending'))),
      getDocs(collection(db, 'emergencyAlerts')),
    ]);
    const volunteers  = usersSnap.docs.filter(d => d.data().role === 'volunteer').length;
    const orgs        = usersSnap.docs.filter(d => d.data().role === 'organization').length;
    const activeOpps  = oppsSnap.docs.filter(d => d.data().status === 'active').length;
    const totalHours  = appsSnap.docs.reduce((acc, d) => acc + (d.data().stats?.totalHours || 0), 0);
    const activeAlerts = alertsSnap.docs.filter(d => d.data().status === 'active').length;
    const suspendedUsers = usersSnap.docs.filter(d => d.data().suspended).length;
    setStats({
      totalUsers: usersSnap.size, volunteers, orgs,
      totalOpps: oppsSnap.size, activeOpps,
      totalApplications: appsSnap.size, totalHours,
      pendingReports: reportsSnap.size, activeAlerts, suspendedUsers,
    });
  };

  const fetchUsers = async () => {
    try {
      const snap = await getDocs(query(collection(db, 'users'), orderBy('createdAt', 'desc')));
      setUsers(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    } catch { setUsers([]); }
  };

  const fetchOpportunities = async () => {
    try {
      const snap = await getDocs(query(collection(db, 'opportunities'), orderBy('createdAt', 'desc')));
      setOpportunities(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    } catch { setOpportunities([]); }
  };

  const fetchStories = async () => {
    try {
      const snap = await getDocs(query(collection(db, 'posts'), orderBy('createdAt', 'desc')));
      setStories(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    } catch { setStories([]); }
  };

  const fetchReports = async () => {
    try {
      const snap = await getDocs(query(collection(db, 'reports'), orderBy('createdAt', 'desc')));
      setReports(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    } catch { setReports([]); }
  };

  // ✅ FIXED: uses getDoc (read-only), safe even if doc doesn't exist
  const fetchBlockedKeywords = async () => {
    try {
      const snap = await getDoc(doc(db, 'admin', 'settings'));
      if (snap.exists()) setBlockedKeywords(snap.data().blockedKeywords || []);
    } catch {}
  };

  const fetchAlerts = async () => {
    try {
      const snap = await getDocs(collection(db, 'emergencyAlerts'));
      setAlerts(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    } catch { setAlerts([]); }
  };

  // ✅ FIXED: uses getDoc (read-only), safe even if doc doesn't exist
  const fetchCategories = async () => {
    try {
      const snap = await getDoc(doc(db, 'admin', 'settings'));
      if (snap.exists()) setCategories(snap.data().categories || []);
    } catch { setCategories([]); }
  };

  // ✅ FIXED: uses getDoc (read-only), safe even if doc doesn't exist
  const fetchSettings = async () => {
    try {
      const snap = await getDoc(doc(db, 'admin', 'settings'));
      if (snap.exists()) {
        const d = snap.data();
        setMaintenanceMode(d.maintenanceMode ?? false);
        setAllowNewRegistrations(d.allowNewRegistrations ?? true);
        setRequireEmailVerification(d.requireEmailVerification ?? false);
        setAutoExpireOpps(d.autoExpireOpportunities ?? true);
      }
    } catch {}
  };

  const fetchAnalytics = async () => {
    try {
      const [appsSnap, usersSnap, oppsSnap] = await Promise.all([
        getDocs(collection(db, 'applications')),
        getDocs(collection(db, 'users')),
        getDocs(collection(db, 'opportunities')),
      ]);
      // Signups per month (last 6 months)
      const monthlyCounts: Record<string, number> = {};
      usersSnap.docs.forEach(d => {
        const date = d.data().createdAt?.toDate?.();
        if (date) {
          const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
          monthlyCounts[key] = (monthlyCounts[key] || 0) + 1;
        }
      });
      // Top categories
      const catCounts: Record<string, number> = {};
      oppsSnap.docs.forEach(d => {
        const cat = d.data().category || 'Uncategorized';
        catCounts[cat] = (catCounts[cat] || 0) + 1;
      });
      const topCategories = Object.entries(catCounts)
        .sort(([, a], [, b]) => b - a)
        .slice(0, 5);
      // Completion rate
      const completed = appsSnap.docs.filter(d => d.data().status === 'completed').length;
      const completionRate = appsSnap.size > 0 ? Math.round((completed / appsSnap.size) * 100) : 0;
      setAnalyticsData({ monthlyCounts, topCategories, completionRate, totalApps: appsSnap.size });
    } catch {}
  };

  // ── Settings mutations (all use upsertAdminSettings = setDoc+merge) ─
  const saveSettings = async () => {
    setSavingSettings(true);
    try {
      await upsertAdminSettings({
        maintenanceMode,
        allowNewRegistrations,
        requireEmailVerification,
        autoExpireOpportunities: autoExpireOpps,
        updatedAt: Timestamp.now(),
      });
      Alert.alert('Saved', 'Platform settings updated.');
    } catch (e: any) {
      Alert.alert('Error', e.message);
    } finally {
      setSavingSettings(false);
    }
  };

  // ✅ FIXED: was updateDoc → now upsertAdminSettings (setDoc + merge)
  const addBlockedKeyword = async () => {
    const kw = newKeyword.trim().toLowerCase();
    if (!kw || blockedKeywords.includes(kw)) return;
    const updated = [...blockedKeywords, kw];
    try {
      await upsertAdminSettings({ blockedKeywords: updated });
      setBlockedKeywords(updated);
      setNewKeyword('');
    } catch (e: any) { Alert.alert('Error', e.message); }
  };

  // ✅ FIXED: was updateDoc → now upsertAdminSettings
  const removeBlockedKeyword = async (kw: string) => {
    const updated = blockedKeywords.filter(k => k !== kw);
    try {
      await upsertAdminSettings({ blockedKeywords: updated });
      setBlockedKeywords(updated);
    } catch (e: any) { Alert.alert('Error', e.message); }
  };

  // ✅ FIXED: was updateDoc → now upsertAdminSettings
  const addCategory = async () => {
    const cat = newCategory.trim();
    if (!cat || categories.includes(cat)) return;
    const updated = [...categories, cat];
    try {
      await upsertAdminSettings({ categories: updated });
      setCategories(updated);
      setNewCategory('');
    } catch (e: any) { Alert.alert('Error', e.message); }
  };

  // ✅ FIXED: was updateDoc → now upsertAdminSettings
  const removeCategory = async (cat: string) => {
    const updated = categories.filter(c => c !== cat);
    try {
      await upsertAdminSettings({ categories: updated });
      setCategories(updated);
    } catch (e: any) { Alert.alert('Error', e.message); }
  };

  // ── User actions ───────────────────────────────────────────
  const suspendUser = async (userId: string, suspend: boolean) => {
    try {
      await updateDoc(doc(db, 'users', userId), {
        suspended: suspend,
        suspendedAt: suspend ? Timestamp.now() : null,
      });
      Alert.alert('Done', suspend ? 'User suspended.' : 'User reactivated.');
      fetchUsers();
      fetchStats();
    } catch (e: any) { Alert.alert('Error', e.message); }
  };

  const changeUserRole = async (userId: string, newRole: string) => {
    try {
      await updateDoc(doc(db, 'users', userId), { role: newRole });
      Alert.alert('Done', `Role changed to ${newRole}.`);
      fetchUsers();
    } catch (e: any) { Alert.alert('Error', e.message); }
  };

  const deleteUser = (userId: string) =>
    Alert.alert('Delete User', 'This is permanent and cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        try {
          await deleteDoc(doc(db, 'users', userId));
          setShowUserModal(false);
          fetchUsers();
          fetchStats();
        } catch (e: any) { Alert.alert('Error', e.message); }
      }},
    ]);

  // ── Opportunity actions ────────────────────────────────────
  const toggleOppStatus = async (opp: any) => {
    const newStatus = opp.status === 'active' ? 'inactive' : 'active';
    try {
      await updateDoc(doc(db, 'opportunities', opp.id), { status: newStatus });
      fetchOpportunities();
    } catch (e: any) { Alert.alert('Error', e.message); }
  };

  const deleteOpportunity = (oppId: string) =>
    Alert.alert('Delete Opportunity', 'Remove this opportunity permanently?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        try {
          await deleteDoc(doc(db, 'opportunities', oppId));
          fetchOpportunities();
          fetchStats();
        } catch (e: any) { Alert.alert('Error', e.message); }
      }},
    ]);

  // ── Report actions ─────────────────────────────────────────
  const resolveReport = async (reportId: string, action: 'dismiss' | 'resolve') => {
    try {
      await updateDoc(doc(db, 'reports', reportId), {
        status: action === 'resolve' ? 'resolved' : 'dismissed',
        resolvedAt: Timestamp.now(),
        resolvedBy: auth.currentUser?.uid || 'admin',
      });
      setShowReportModal(false);
      fetchReports();
      fetchStats();
    } catch (e: any) { Alert.alert('Error', e.message); }
  };

  const deleteReport = (reportId: string) =>
    Alert.alert('Delete Report', 'Permanently delete this report?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        await deleteDoc(doc(db, 'reports', reportId));
        setShowReportModal(false);
        fetchReports();
        fetchStats();
      }},
    ]);

  // ── Notifications ──────────────────────────────────────────
  const handleSendNotification = async () => {
    if (!notifTitle.trim() || !notifBody.trim()) {
      Alert.alert('Required', 'Both title and body are required.');
      return;
    }
    setSendingNotif(true);
    try {
      let snap;
      if (notifTarget === 'all') {
        snap = await getDocs(collection(db, 'users'));
      } else {
        snap = await getDocs(query(collection(db, 'users'), where('role', '==', notifTarget)));
      }
      const batch = writeBatch(db);
      let count = 0;
      snap.forEach(userDoc => {
        const ref = doc(collection(db, 'users', userDoc.id, 'notifications'));
        batch.set(ref, {
          title: notifTitle.trim(),
          body: notifBody.trim(),
          read: false,
          createdAt: Timestamp.now(),
          sentBy: 'admin',
          data: { screen: 'admin' },
        });
        count++;
      });
      await batch.commit();
      // Log to admin audit trail
      await addDoc(collection(db, 'admin', 'auditLog', 'entries'), {
        action: 'NOTIFICATION_SENT',
        target: notifTarget,
        title: notifTitle.trim(),
        count,
        sentAt: Timestamp.now(),
        sentBy: auth.currentUser?.uid,
      }).catch(() => {}); // Non-critical
      Alert.alert('✅ Sent', `Notification delivered to ${count} user(s).`);
      setNotifTitle('');
      setNotifBody('');
    } catch (e: any) {
      Alert.alert('Error', e.message);
    } finally {
      setSendingNotif(false);
    }
  };

  // ── Alerts ─────────────────────────────────────────────────
  const handleCreateAlert = async () => {
    if (!alertFormTitle.trim() || !alertFormDescription.trim()) {
      Alert.alert('Required', 'Title and description are required.');
      return;
    }
    const hours = parseFloat(alertFormExpiryHours);
    if (isNaN(hours) || hours <= 0) {
      Alert.alert('Invalid', 'Expiry hours must be a positive number.');
      return;
    }
    setCreatingAlert(true);
    try {
      const now = new Date();
      const expiresAt = new Date(now.getTime() + hours * 3_600_000);
      await addDoc(collection(db, 'emergencyAlerts'), {
        title: alertFormTitle.trim(),
        description: alertFormDescription.trim(),
        city: alertFormCity.trim() || null,
        status: 'active',
        createdAt: Timestamp.fromDate(now),
        expiresAt: Timestamp.fromDate(expiresAt),
        organizationId: auth.currentUser?.uid || 'admin',
        organizationName: 'Admin',
      });
      Alert.alert('✅ Created', 'Emergency alert is now live.');
      setShowCreateAlertModal(false);
      setAlertFormTitle('');
      setAlertFormDescription('');
      setAlertFormCity('');
      setAlertFormExpiryHours('6');
      fetchAlerts();
      fetchStats();
    } catch (e: any) {
      Alert.alert('Error', e.message);
    } finally {
      setCreatingAlert(false);
    }
  };

  const expireAlert = async (alertId: string) => {
    try {
      await updateDoc(doc(db, 'emergencyAlerts', alertId), { status: 'expired' });
      fetchAlerts();
      fetchStats();
    } catch (e: any) { Alert.alert('Error', e.message); }
  };

  const deleteAlert = (alertId: string) =>
    Alert.alert('Delete Alert', 'Are you sure?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        await deleteDoc(doc(db, 'emergencyAlerts', alertId));
        fetchAlerts();
        fetchStats();
      }},
    ]);

  // ── Filtered lists ─────────────────────────────────────────
  const filteredUsers = users.filter(u => {
    const matchSearch = !userSearch.trim() ||
      u.displayName?.toLowerCase().includes(userSearch.toLowerCase()) ||
      u.email?.toLowerCase().includes(userSearch.toLowerCase());
    const matchRole = userRoleFilter === 'all' || u.role === userRoleFilter;
    return matchSearch && matchRole;
  });

  const filteredOpps = opportunities.filter(o =>
    oppStatusFilter === 'all' || o.status === oppStatusFilter
  );

  const pendingReports  = reports.filter(r => r.status === 'pending');
  const resolvedReports = reports.filter(r => r.status !== 'pending');

  // ══════════════════════════════════════════════════════════
  //  TAB RENDERERS
  // ══════════════════════════════════════════════════════════

  // ── Overview ───────────────────────────────────────────────
  const renderOverview = () => (
    <ScrollView
      contentContainerStyle={s.tabContent}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={T.g400} colors={[T.g600]} />}
    >
      <View style={s.greetingCard}>
        <LinearGradient colors={[T.g800, T.g700]} style={s.greetingGrad} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
          <View style={{ flex: 1 }}>
            <Text style={s.greetingHi}>Welcome back,</Text>
            <Text style={s.greetingName}>Administrator 👋</Text>
            <Text style={s.greetingDate}>{new Date().toLocaleDateString('en-ZA', { weekday: 'long', day: 'numeric', month: 'long' })}</Text>
          </View>
          <View style={s.greetingBadgeStack}>
            {(stats.pendingReports || 0) > 0 && (
              <TouchableOpacity style={s.alertPill} onPress={() => setActiveTab('reports')}>
                <Ionicons name="warning" size={13} color={T.amber} />
                <Text style={s.alertPillText}>{stats.pendingReports} reports</Text>
              </TouchableOpacity>
            )}
            {(stats.activeAlerts || 0) > 0 && (
              <TouchableOpacity style={[s.alertPill, { backgroundColor: T.roseSoft }]} onPress={() => setActiveTab('alerts')}>
                <Ionicons name="alert-circle" size={13} color={T.rose} />
                <Text style={[s.alertPillText, { color: T.rose }]}>{stats.activeAlerts} alerts</Text>
              </TouchableOpacity>
            )}
          </View>
        </LinearGradient>
      </View>

      <SectionHeader title="Platform Overview" />
      <View style={s.statsGrid}>
        <StatCard icon="people"           label="Total Users"     value={stats.totalUsers || 0}        color={T.sky}    soft={T.skySoft}   delay={0}   />
        <StatCard icon="person"           label="Volunteers"      value={stats.volunteers || 0}        color={T.g700}   soft={T.g100}      delay={60}  />
        <StatCard icon="business"         label="Organisations"   value={stats.orgs || 0}              color={T.violet} soft={T.violetSoft} delay={120} />
        <StatCard icon="briefcase"        label="Total Opps"      value={stats.totalOpps || 0}         color={T.amber}  soft={T.amberSoft} delay={180} />
        <StatCard icon="checkmark-circle" label="Active Opps"     value={stats.activeOpps || 0}        color={T.teal}   soft={T.tealSoft}  delay={240} />
        <StatCard icon="document-text"    label="Applications"    value={stats.totalApplications || 0} color={T.indigo} soft={T.indigoSoft} delay={300} />
        <StatCard icon="warning"          label="Active Alerts"   value={stats.activeAlerts || 0}      color={T.rose}   soft={T.roseSoft}  delay={360} />
        <StatCard icon="ban"              label="Suspended Users" value={stats.suspendedUsers || 0}    color={T.amber}  soft={T.amberSoft} delay={420} />
      </View>

      <SectionHeader title="Quick Actions" />
      <View style={s.quickGrid}>
        {[
          { label: 'Reports',       icon: 'flag',          tab: 'reports',       color: T.rose,   badge: stats.pendingReports },
          { label: 'Users',         icon: 'people',        tab: 'users',         color: T.sky    },
          { label: 'Opportunities', icon: 'briefcase',     tab: 'opportunities', color: T.amber  },
          { label: 'Notify Users',  icon: 'notifications', tab: 'notifications', color: T.violet },
          { label: 'Alerts',        icon: 'warning',       tab: 'alerts',        color: T.rose,   badge: stats.activeAlerts },
          { label: 'Analytics',     icon: 'bar-chart',     tab: 'analytics',     color: T.teal   },
          { label: 'Categories',    icon: 'pricetags',     tab: 'categories',    color: T.g700   },
          { label: 'Settings',      icon: 'settings',      tab: 'settings',      color: T.indigo },
        ].map(({ label, icon, tab, color, badge }) => (
          <TouchableOpacity
            key={tab}
            style={[s.quickBtn, { borderColor: color + '30', backgroundColor: color + '0E' }]}
            onPress={() => setActiveTab(tab as TabType)}
            activeOpacity={0.75}
          >
            <View style={[s.quickIcon, { backgroundColor: color + '20' }]}>
              <Ionicons name={icon as any} size={18} color={color} />
              {!!badge && badge > 0 && (
                <View style={[s.quickBadge, { backgroundColor: color }]}>
                  <Text style={s.quickBadgeText}>{badge}</Text>
                </View>
              )}
            </View>
            <Text style={[s.quickLabel, { color }]}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </ScrollView>
  );

  // ── Analytics ──────────────────────────────────────────────
  const renderAnalytics = () => {
    const topCats: [string, number][] = analyticsData.topCategories || [];
    const maxCatCount = topCats.reduce((m, [, c]) => Math.max(m, c), 1);
    return (
      <ScrollView contentContainerStyle={s.tabContent} showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={T.g400} colors={[T.g600]} />}>
        <SectionHeader title="Platform Analytics" />

        {/* Completion rate */}
        <View style={s.analyticsCard}>
          <Text style={s.analyticsCardTitle}>Application Completion Rate</Text>
          <View style={s.rateRow}>
            <Text style={s.rateValue}>{analyticsData.completionRate || 0}%</Text>
            <Text style={s.rateSub}>of {analyticsData.totalApps || 0} total applications</Text>
          </View>
          <View style={s.rateBarBg}>
            <View style={[s.rateBarFill, { width: `${analyticsData.completionRate || 0}%` }]} />
          </View>
        </View>

        {/* Top categories bar chart */}
        <View style={s.analyticsCard}>
          <Text style={s.analyticsCardTitle}>Opportunities by Category</Text>
          {topCats.length === 0
            ? <Text style={s.analyticsSub}>No data yet.</Text>
            : topCats.map(([cat, count]) => (
              <View key={cat} style={{ marginBottom: 12 }}>
                <View style={s.catBarRow}>
                  <Text style={s.catBarLabel} numberOfLines={1}>{cat}</Text>
                  <Text style={s.catBarCount}>{count}</Text>
                </View>
                <View style={s.catBarBg}>
                  <LinearGradient
                    colors={[T.g500, T.g700]}
                    start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
                    style={[s.catBarFill, { width: `${(count / maxCatCount) * 100}%` }]}
                  />
                </View>
              </View>
            ))
          }
        </View>

        {/* Summary numbers */}
        <View style={s.analyticsCard}>
          <Text style={s.analyticsCardTitle}>User Distribution</Text>
          {[
            { label: 'Volunteers',     value: stats.volunteers || 0, color: T.g600   },
            { label: 'Organisations',  value: stats.orgs || 0,       color: T.sky    },
            { label: 'Suspended',      value: stats.suspendedUsers || 0, color: T.rose },
          ].map(({ label, value, color }) => (
            <View key={label} style={s.distRow}>
              <View style={[s.distDot, { backgroundColor: color }]} />
              <Text style={s.distLabel}>{label}</Text>
              <Text style={[s.distValue, { color }]}>{value}</Text>
            </View>
          ))}
        </View>
      </ScrollView>
    );
  };

  // ── Users ──────────────────────────────────────────────────
  const renderUsers = () => (
    <View style={{ flex: 1 }}>
      <View style={s.filterBar}>
        <View style={s.searchRow}>
          <Ionicons name="search-outline" size={16} color={T.muted} style={{ marginRight: 8 }} />
          <TextInput
            style={s.searchInput} placeholder="Search name or email…"
            placeholderTextColor={T.muted} value={userSearch} onChangeText={setUserSearch}
          />
          {userSearch.length > 0 && (
            <TouchableOpacity onPress={() => setUserSearch('')}>
              <Ionicons name="close-circle" size={16} color={T.muted} />
            </TouchableOpacity>
          )}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.roleFilterBar}>
          {(['all', 'volunteer', 'organization', 'admin'] as const).map(r => (
            <TouchableOpacity
              key={r}
              style={[s.roleChip, userRoleFilter === r && s.roleChipActive]}
              onPress={() => setUserRoleFilter(r)}
            >
              <Text style={[s.roleChipText, userRoleFilter === r && s.roleChipTextActive]}>
                {r.toUpperCase()}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>
      <FlatList
        data={filteredUsers}
        keyExtractor={item => item.id}
        contentContainerStyle={s.listPad}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={T.g400} colors={[T.g600]} />}
        renderItem={({ item }) => (
          <View style={s.userCard}>
            <LinearGradient
              colors={item.suspended ? [T.roseSoft, '#fff'] : [T.g50, T.white]}
              style={s.userCardGrad}
            >
              <View style={[s.avatar, { backgroundColor: item.suspended ? T.roseSoft : T.g100 }]}>
                <Text style={[s.avatarText, { color: item.suspended ? T.rose : T.g700 }]}>
                  {(item.displayName || '?').charAt(0).toUpperCase()}
                </Text>
              </View>
              <View style={s.userInfo}>
                <Text style={s.userName}>{item.displayName || 'Unnamed'}</Text>
                <Text style={s.userEmail} numberOfLines={1}>{item.email || item.id}</Text>
                <View style={s.pillRow}>
                  <RolePill role={item.role || 'user'} />
                  {item.suspended && (
                    <View style={[rp.pill, { backgroundColor: T.roseSoft }]}>
                      <Text style={[rp.text, { color: T.rose }]}>SUSPENDED</Text>
                    </View>
                  )}
                </View>
              </View>
              <View style={s.userActions}>
                <TouchableOpacity style={[s.iconBtn, { backgroundColor: T.skySoft }]} onPress={() => { setSelectedUser(item); setShowUserModal(true); }}>
                  <Ionicons name="eye-outline" size={16} color={T.sky} />
                </TouchableOpacity>
                <TouchableOpacity
                  style={[s.iconBtn, { backgroundColor: item.suspended ? T.g100 : T.amberSoft }]}
                  onPress={() => suspendUser(item.id, !item.suspended)}
                >
                  <Ionicons name={item.suspended ? 'refresh-circle-outline' : 'ban-outline'} size={16} color={item.suspended ? T.g700 : T.amber} />
                </TouchableOpacity>
                <TouchableOpacity style={[s.iconBtn, { backgroundColor: T.roseSoft }]} onPress={() => deleteUser(item.id)}>
                  <Ionicons name="trash-outline" size={16} color={T.rose} />
                </TouchableOpacity>
              </View>
            </LinearGradient>
          </View>
        )}
        ListEmptyComponent={<EmptyState icon="people-outline" text="No users match your search." />}
      />
    </View>
  );

  // ── Opportunities ──────────────────────────────────────────
  const renderOpportunities = () => (
    <View style={{ flex: 1 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.roleFilterBar} style={{ maxHeight: 54, paddingLeft: 16 }}>
        {(['all', 'active', 'inactive', 'completed'] as const).map(s2 => (
          <TouchableOpacity
            key={s2}
            style={[s.roleChip, oppStatusFilter === s2 && s.roleChipActive]}
            onPress={() => setOppStatusFilter(s2)}
          >
            <Text style={[s.roleChipText, oppStatusFilter === s2 && s.roleChipTextActive]}>{s2.toUpperCase()}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
      <FlatList
        data={filteredOpps}
        keyExtractor={item => item.id}
        contentContainerStyle={s.listPad}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={T.g400} colors={[T.g600]} />}
        renderItem={({ item }) => (
          <View style={s.oppCard}>
            <View style={[s.oppStripe, { backgroundColor: item.status === 'active' ? T.g600 : T.muted }]} />
            <View style={s.oppBody}>
              <View style={s.oppTopRow}>
                <Text style={s.oppTitle} numberOfLines={1}>{item.title}</Text>
                <StatusPill status={item.status || 'unknown'} />
              </View>
              <Text style={s.oppOrg}>{item.organizationName}</Text>
              <View style={s.oppMeta}>
                <View style={s.metaChip}>
                  <Ionicons name="location-outline" size={11} color={T.muted} />
                  <Text style={s.metaText}>{item.location?.city || 'N/A'}</Text>
                </View>
                <View style={s.metaChip}>
                  <Ionicons name="people-outline" size={11} color={T.muted} />
                  <Text style={s.metaText}>{item.spotsFilled || 0}/{item.capacity || '∞'}</Text>
                </View>
              </View>
            </View>
            <View style={{ gap: 6, paddingRight: 12 }}>
              <TouchableOpacity style={[s.iconBtn, { backgroundColor: T.amberSoft }]} onPress={() => toggleOppStatus(item)}>
                <Ionicons name={item.status === 'active' ? 'pause-circle-outline' : 'play-circle-outline'} size={16} color={T.amber} />
              </TouchableOpacity>
              <TouchableOpacity style={[s.iconBtn, { backgroundColor: T.roseSoft }]} onPress={() => deleteOpportunity(item.id)}>
                <Ionicons name="trash-outline" size={16} color={T.rose} />
              </TouchableOpacity>
            </View>
          </View>
        )}
        ListEmptyComponent={<EmptyState icon="briefcase-outline" text="No opportunities found." />}
      />
    </View>
  );

  // ── Stories ────────────────────────────────────────────────
  const renderStories = () => (
    <FlatList
      data={stories}
      keyExtractor={item => item.id}
      contentContainerStyle={s.listPad}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={T.g400} colors={[T.g600]} />}
      renderItem={({ item }) => (
        <View style={s.storyCard}>
          <View style={s.storyHeader}>
            <View style={s.storyAvatarWrap}>
              <View style={s.storyAvatar}>
                <Ionicons name="person" size={14} color={T.g700} />
              </View>
              <View>
                <Text style={s.storyAuthor}>{item.authorName || 'Unknown'}</Text>
                <Text style={s.storyDate}>{item.createdAt?.toDate?.().toLocaleDateString() || ''}</Text>
              </View>
            </View>
            <TouchableOpacity
              style={[s.iconBtn, { backgroundColor: T.roseSoft }]}
              onPress={() => Alert.alert('Delete Story', 'Remove permanently?', [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Delete', style: 'destructive', onPress: () => deleteDoc(doc(db, 'posts', item.id)).then(fetchStories) },
              ])}
            >
              <Ionicons name="trash-outline" size={16} color={T.rose} />
            </TouchableOpacity>
          </View>
          <Text style={s.storyText} numberOfLines={3}>{item.caption || 'No caption'}</Text>
          <View style={s.storyFooter}>
            <View style={s.metaChip}>
              <Ionicons name="heart-outline" size={12} color={T.muted} />
              <Text style={s.metaText}>{item.likes?.length || 0} likes</Text>
            </View>
            <View style={s.metaChip}>
              <Ionicons name="chatbubble-outline" size={12} color={T.muted} />
              <Text style={s.metaText}>{item.comments?.length || 0} comments</Text>
            </View>
          </View>
        </View>
      )}
      ListEmptyComponent={<EmptyState icon="newspaper-outline" text="No stories yet." />}
    />
  );

  // ── Reports ────────────────────────────────────────────────
  const renderReports = () => (
    <ScrollView contentContainerStyle={s.listPad} showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={T.g400} colors={[T.g600]} />}>
      {pendingReports.length > 0 && (
        <>
          <SectionHeader title="Pending Review" count={pendingReports.length} />
          {pendingReports.map(item => (
            <ReportCard key={item.id} item={item}
              onView={() => { setSelectedReport(item); setShowReportModal(true); }}
              onResolve={() => resolveReport(item.id, 'resolve')}
              onDismiss={() => resolveReport(item.id, 'dismiss')}
            />
          ))}
        </>
      )}
      {resolvedReports.length > 0 && (
        <>
          <SectionHeader title="Resolved" count={resolvedReports.length} />
          {resolvedReports.map(item => (
            <ReportCard key={item.id} item={item} onView={() => { setSelectedReport(item); setShowReportModal(true); }} />
          ))}
        </>
      )}
      {reports.length === 0 && <EmptyState icon="flag-outline" text="No reports filed yet." />}
    </ScrollView>
  );

  // ── Notifications ──────────────────────────────────────────
  const renderNotifications = () => (
    <ScrollView contentContainerStyle={s.tabContent} showsVerticalScrollIndicator={false}>
      <SectionHeader title="Broadcast Notification" />
      <View style={s.settCard}>
        <Text style={s.settCardTitle}>Send In-App Notification</Text>
        <Text style={s.settCardSub}>Delivers to all selected users immediately.</Text>
        <View style={s.targetRow}>
          {(['all', 'volunteer', 'organization'] as const).map(t => (
            <TouchableOpacity key={t} style={[s.targetChip, notifTarget === t && s.targetChipActive]} onPress={() => setNotifTarget(t)}>
              <Text style={[s.targetChipText, notifTarget === t && s.targetChipTextActive]}>{t.toUpperCase()}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <TextInput style={s.fieldInput} placeholder="Notification title…" placeholderTextColor={T.muted} value={notifTitle} onChangeText={setNotifTitle} />
        <TextInput style={[s.fieldInput, { minHeight: 90, textAlignVertical: 'top' }]} placeholder="Message body…" placeholderTextColor={T.muted} multiline numberOfLines={4} value={notifBody} onChangeText={setNotifBody} />
        <TouchableOpacity style={s.primaryBtn} onPress={handleSendNotification} disabled={sendingNotif} activeOpacity={0.85}>
          <LinearGradient colors={T.btnGrad} style={s.primaryBtnGrad} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
            {sendingNotif
              ? <ActivityIndicator color={T.white} />
              : <><Ionicons name="send" size={16} color={T.white} /><Text style={s.primaryBtnText}>Send Notification</Text></>
            }
          </LinearGradient>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );

  // ── Alerts ─────────────────────────────────────────────────
  const renderAlerts = () => (
    <ScrollView contentContainerStyle={s.listPad} showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={T.g400} colors={[T.g600]} />}>
      <SectionHeader title="Emergency Alerts" count={alerts.length} />
      {alerts.map(alert => (
        <View key={alert.id} style={[s.alertCard, alert.status === 'active' && s.alertCardActive]}>
          {alert.status === 'active' && <View style={s.alertActiveBar} />}
          <View style={s.alertTop}>
            <Ionicons name="warning" size={16} color={alert.status === 'active' ? T.rose : T.muted} />
            <View style={{ flex: 1, marginLeft: 10 }}>
              <Text style={s.alertTitle}>{alert.title}</Text>
              <Text style={s.alertSub}>
                {alert.city || 'All cities'} · Expires {alert.expiresAt?.toDate?.().toLocaleDateString() || 'N/A'}
              </Text>
            </View>
            <StatusPill status={alert.status} />
          </View>
          <Text style={s.alertDesc}>{alert.description}</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {alert.status === 'active' && (
              <TouchableOpacity style={[s.iconBtn, { backgroundColor: T.amberSoft }]} onPress={() => expireAlert(alert.id)}>
                <Ionicons name="timer-outline" size={16} color={T.amber} />
              </TouchableOpacity>
            )}
            <TouchableOpacity style={[s.iconBtn, { backgroundColor: T.roseSoft }]} onPress={() => deleteAlert(alert.id)}>
              <Ionicons name="trash-outline" size={16} color={T.rose} />
            </TouchableOpacity>
          </View>
        </View>
      ))}
      <TouchableOpacity style={s.addAlertBtn} onPress={() => setShowCreateAlertModal(true)}>
        <LinearGradient colors={T.btnGrad} style={s.addAlertGrad} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
          <Ionicons name="add-circle-outline" size={20} color={T.white} />
          <Text style={s.addAlertText}>Create Emergency Alert</Text>
        </LinearGradient>
      </TouchableOpacity>
      {alerts.length === 0 && <EmptyState icon="warning-outline" text="No emergency alerts." />}

      {/* Create Alert Modal */}
      <Modal visible={showCreateAlertModal} animationType="slide" transparent onRequestClose={() => setShowCreateAlertModal(false)}>
        <View style={ms.overlay}>
          <View style={ms.sheet}>
            <View style={ms.handle} />
            <Text style={ms.title}>🚨 Create Emergency Alert</Text>
            <Text style={ms.fieldLabel}>Title *</Text>
            <TextInput style={ms.input} value={alertFormTitle} onChangeText={setAlertFormTitle} placeholder="e.g., Urgent: Flood Relief Needed" placeholderTextColor={T.muted} />
            <Text style={ms.fieldLabel}>Description *</Text>
            <TextInput style={[ms.input, { minHeight: 80 }]} value={alertFormDescription} onChangeText={setAlertFormDescription} placeholder="Describe the emergency situation…" placeholderTextColor={T.muted} multiline />
            <Text style={ms.fieldLabel}>City (optional)</Text>
            <TextInput style={ms.input} value={alertFormCity} onChangeText={setAlertFormCity} placeholder="e.g., Durban" placeholderTextColor={T.muted} />
            <Text style={ms.fieldLabel}>Expiry (hours from now)</Text>
            <TextInput style={ms.input} value={alertFormExpiryHours} onChangeText={setAlertFormExpiryHours} placeholder="6" keyboardType="numeric" />
            <View style={{ flexDirection: 'row', gap: 12, marginTop: 20 }}>
              <TouchableOpacity style={[ms.cancelBtn, { flex: 1 }]} onPress={() => setShowCreateAlertModal(false)}>
                <Text style={ms.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[ms.saveBtn, { flex: 1 }]} onPress={handleCreateAlert} disabled={creatingAlert}>
                {creatingAlert ? <ActivityIndicator color={T.white} /> : <Text style={ms.saveText}>Create Alert</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );

  // ── Categories ─────────────────────────────────────────────
  const renderCategories = () => (
    <ScrollView contentContainerStyle={s.tabContent} showsVerticalScrollIndicator={false}>
      <SectionHeader title="Opportunity Categories" count={categories.length} />
      <View style={s.settCard}>
        <Text style={s.settCardTitle}>Manage Categories</Text>
        <Text style={s.settCardSub}>Categories shown when creating opportunities. Changes affect all users.</Text>
        <View style={s.kwInputRow}>
          <TextInput
            style={s.kwInput} placeholder="New category…" placeholderTextColor={T.muted}
            value={newCategory} onChangeText={setNewCategory}
            onSubmitEditing={addCategory} returnKeyType="done"
          />
          <TouchableOpacity style={s.addBtnWrap} onPress={addCategory}>
            <LinearGradient colors={T.btnGrad} style={s.addBtnGrad}>
              <Ionicons name="add" size={20} color={T.white} />
            </LinearGradient>
          </TouchableOpacity>
        </View>
        <View style={s.kwGrid}>
          {categories.length === 0 && <Text style={s.noItems}>No categories yet. Add one above.</Text>}
          {categories.map(cat => (
            <View key={cat} style={s.kwChip}>
              <Text style={s.kwText}>{cat}</Text>
              <TouchableOpacity onPress={() => removeCategory(cat)} hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
                <Ionicons name="close-circle" size={16} color={T.rose} />
              </TouchableOpacity>
            </View>
          ))}
        </View>
      </View>
    </ScrollView>
  );

  // ── Settings ───────────────────────────────────────────────
  const renderSettings = () => (
    <ScrollView contentContainerStyle={s.listPad} showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={T.g400} colors={[T.g600]} />}>

      <SectionHeader title="Platform Controls" />
      <View style={s.settCard}>
        {[
          { label: 'Maintenance Mode', sub: 'Blocks all user access while enabled', value: maintenanceMode, setter: setMaintenanceMode, danger: true },
          { label: 'Allow New Registrations', sub: 'Permit new users to sign up', value: allowNewRegistrations, setter: setAllowNewRegistrations },
          { label: 'Require Email Verification', sub: 'Users must verify email before accessing the app', value: requireEmailVerification, setter: setRequireEmailVerification },
          { label: 'Auto-Expire Opportunities', sub: 'Automatically mark past-date opportunities as expired', value: autoExpireOpps, setter: setAutoExpireOpps },
        ].map(({ label, sub, value, setter, danger }) => (
          <View key={label} style={s.toggleRow}>
            <View style={{ flex: 1 }}>
              <Text style={[s.toggleLabel, danger && { color: T.rose }]}>{label}</Text>
              <Text style={s.toggleSub}>{sub}</Text>
            </View>
            <Switch
              value={value}
              onValueChange={setter}
              trackColor={{ false: T.border, true: danger ? T.rose : T.g500 }}
              thumbColor={T.white}
            />
          </View>
        ))}
        <TouchableOpacity style={[s.primaryBtn, { marginTop: 8 }]} onPress={saveSettings} disabled={savingSettings} activeOpacity={0.85}>
          <LinearGradient colors={T.btnGrad} style={s.primaryBtnGrad} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
            {savingSettings
              ? <ActivityIndicator color={T.white} />
              : <><Ionicons name="save-outline" size={16} color={T.white} /><Text style={s.primaryBtnText}>Save Settings</Text></>
            }
          </LinearGradient>
        </TouchableOpacity>
      </View>

      <SectionHeader title="Content Moderation" />
      <View style={s.settCard}>
        <Text style={s.settCardTitle}>Blocked Keywords</Text>
        <Text style={s.settCardSub}>Posts containing these words will be automatically flagged.</Text>
        <View style={s.kwInputRow}>
          <TextInput
            style={s.kwInput} placeholder="Add keyword…" placeholderTextColor={T.muted}
            value={newKeyword} onChangeText={setNewKeyword}
            onSubmitEditing={addBlockedKeyword} returnKeyType="done"
          />
          <TouchableOpacity style={s.addBtnWrap} onPress={addBlockedKeyword}>
            <LinearGradient colors={T.btnGrad} style={s.addBtnGrad}>
              <Ionicons name="add" size={20} color={T.white} />
            </LinearGradient>
          </TouchableOpacity>
        </View>
        <View style={s.kwGrid}>
          {blockedKeywords.length === 0 && <Text style={s.noItems}>No blocked keywords.</Text>}
          {blockedKeywords.map(kw => (
            <View key={kw} style={s.kwChip}>
              <Text style={s.kwText}>{kw}</Text>
              <TouchableOpacity onPress={() => removeBlockedKeyword(kw)} hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
                <Ionicons name="close-circle" size={16} color={T.rose} />
              </TouchableOpacity>
            </View>
          ))}
        </View>
      </View>

      <SectionHeader title="Danger Zone" />
      <View style={s.dangerCard}>
        <TouchableOpacity style={s.dangerRow} onPress={() =>
          Alert.alert('Sign Out', 'End your admin session?', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Sign Out', style: 'destructive', onPress: () => signOut(auth) },
          ])
        }>
          <View style={[s.dangerIcon, { backgroundColor: T.roseSoft }]}>
            <Ionicons name="log-out-outline" size={18} color={T.rose} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.dangerTitle}>Sign Out</Text>
            <Text style={s.dangerSub}>End your admin session</Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={T.muted} />
        </TouchableOpacity>
      </View>
    </ScrollView>
  );

  // ── Loading ────────────────────────────────────────────────
  if (loading && !refreshing) {
    return (
      <LinearGradient colors={T.rootGrad} style={s.loadingScreen}>
        <View style={s.loadingCard}>
          <Ionicons name="shield-checkmark" size={40} color={T.g400} style={{ marginBottom: 16 }} />
          <ActivityIndicator size="large" color={T.g400} />
          <Text style={s.loadingText}>Loading Admin Dashboard…</Text>
        </View>
      </LinearGradient>
    );
  }

  // ── Main render ────────────────────────────────────────────
  return (
    <LinearGradient colors={T.rootGrad} style={s.root} start={{ x: 0, y: 0 }} end={{ x: 0.3, y: 1 }}>
      {/* Header */}
      <View style={s.header}>
        <LinearGradient colors={T.headerGrad} style={s.headerGrad} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
          <View style={s.headerInner}>
            <View style={s.headerLeft}>
              <View style={s.adminBadge}>
                <Ionicons name="shield-checkmark" size={11} color={T.g400} />
                <Text style={s.adminBadgeText}>ADMIN PANEL</Text>
              </View>
              <Text style={s.headerTitle}>Control Centre</Text>
            </View>
            <TouchableOpacity style={s.headerBtn} onPress={() =>
              Alert.alert('Sign Out', 'End your admin session?', [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Sign Out', style: 'destructive', onPress: () => signOut(auth) },
              ])
            }>
              <Ionicons name="log-out-outline" size={19} color="rgba(255,255,255,0.8)" />
            </TouchableOpacity>
          </View>
        </LinearGradient>
      </View>

      {/* Tab bar */}
      <View style={s.tabBarWrap}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.tabBarContent}>
          {TABS.map(tab => {
            const active = activeTab === tab.key;
            const badge = tab.key === 'reports' ? stats.pendingReports : tab.key === 'alerts' ? stats.activeAlerts : 0;
            return (
              <TouchableOpacity key={tab.key} style={[s.tab, active && s.tabActive]} onPress={() => setActiveTab(tab.key)} activeOpacity={0.75}>
                <View style={{ position: 'relative' }}>
                  <Ionicons name={tab.icon} size={16} color={active ? T.white : T.muted} />
                  {!!badge && badge > 0 && <View style={s.tabDot} />}
                </View>
                <Text style={[s.tabLabel, active && s.tabLabelActive]}>{tab.label}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Content */}
      <Animated.View style={[{ flex: 1 }, { opacity: slideAnim }]}>
        {activeTab === 'overview'       && renderOverview()}
        {activeTab === 'analytics'      && renderAnalytics()}
        {activeTab === 'users'          && renderUsers()}
        {activeTab === 'opportunities'  && renderOpportunities()}
        {activeTab === 'stories'        && renderStories()}
        {activeTab === 'reports'        && renderReports()}
        {activeTab === 'notifications'  && renderNotifications()}
        {activeTab === 'alerts'         && renderAlerts()}
        {activeTab === 'categories'     && renderCategories()}
        {activeTab === 'settings'       && renderSettings()}
      </Animated.View>

      {/* User Detail Modal */}
      <Modal visible={showUserModal} animationType="slide" onRequestClose={() => setShowUserModal(false)}>
        {selectedUser && (
          <View style={m.container}>
            <LinearGradient colors={T.headerGrad} style={m.header}>
              <TouchableOpacity onPress={() => setShowUserModal(false)} style={m.closeBtn}>
                <Ionicons name="arrow-back" size={20} color={T.white} />
              </TouchableOpacity>
              <Text style={m.headerTitle}>User Profile</Text>
              <View style={{ width: 40 }} />
            </LinearGradient>
            <ScrollView contentContainerStyle={m.body}>
              <View style={m.avatarBlock}>
                <View style={[m.bigAvatar, { backgroundColor: selectedUser.suspended ? T.roseSoft : T.g100 }]}>
                  <Text style={[m.bigAvatarText, { color: selectedUser.suspended ? T.rose : T.g700 }]}>
                    {(selectedUser.displayName || '?').charAt(0).toUpperCase()}
                  </Text>
                </View>
                <Text style={m.name}>{selectedUser.displayName || 'Unnamed'}</Text>
                <View style={m.pillRow}>
                  <RolePill role={selectedUser.role || 'user'} />
                  {selectedUser.suspended && (
                    <View style={[rp.pill, { backgroundColor: T.roseSoft }]}>
                      <Text style={[rp.text, { color: T.rose }]}>SUSPENDED</Text>
                    </View>
                  )}
                </View>
              </View>

              {[
                { label: 'Email',   value: selectedUser.email   || 'N/A' },
                { label: 'User ID', value: selectedUser.id      || 'N/A' },
                { label: 'Joined',  value: selectedUser.createdAt?.toDate?.().toLocaleDateString() || 'N/A' },
                ...(selectedUser.role === 'volunteer' ? [
                  { label: 'Total Hours',    value: String(selectedUser.stats?.totalHours || 0) },
                  { label: 'Streak (wks)',   value: String(selectedUser.stats?.currentStreak || 0) },
                  { label: 'City',           value: selectedUser.location?.city || 'N/A' },
                ] : []),
                ...(selectedUser.role === 'organization' ? [
                  { label: 'Total Opps', value: String(selectedUser.stats?.totalOpportunities || 0) },
                  { label: 'City',       value: selectedUser.location?.city || 'N/A' },
                ] : []),
              ].map(({ label, value }) => (
                <View key={label} style={m.field}>
                  <Text style={m.fieldLabel}>{label}</Text>
                  <Text style={m.fieldValue}>{value}</Text>
                </View>
              ))}

              {/* Change Role */}
              <View style={m.field}>
                <Text style={m.fieldLabel}>CHANGE ROLE</Text>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                  {['volunteer', 'organization', 'admin'].map(role => (
                    <TouchableOpacity
                      key={role}
                      style={[m.roleBtn, selectedUser.role === role && m.roleBtnActive]}
                      onPress={() => {
                        changeUserRole(selectedUser.id, role);
                        setSelectedUser({ ...selectedUser, role });
                      }}
                    >
                      <Text style={[m.roleBtnText, selectedUser.role === role && m.roleBtnTextActive]}>
                        {role.charAt(0).toUpperCase() + role.slice(1)}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              <View style={m.actions}>
                <TouchableOpacity
                  style={[m.actionBtn, { backgroundColor: selectedUser.suspended ? T.g100 : T.amberSoft }]}
                  onPress={() => { suspendUser(selectedUser.id, !selectedUser.suspended); setShowUserModal(false); }}
                >
                  <Ionicons name={selectedUser.suspended ? 'refresh-circle-outline' : 'ban-outline'} size={16} color={selectedUser.suspended ? T.g700 : T.amber} />
                  <Text style={[m.actionBtnText, { color: selectedUser.suspended ? T.g700 : T.amber }]}>
                    {selectedUser.suspended ? 'Reactivate' : 'Suspend'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity style={[m.actionBtn, { backgroundColor: T.roseSoft }]} onPress={() => deleteUser(selectedUser.id)}>
                  <Ionicons name="trash-outline" size={16} color={T.rose} />
                  <Text style={[m.actionBtnText, { color: T.rose }]}>Delete</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        )}
      </Modal>

      {/* Report Detail Modal */}
      <Modal visible={showReportModal} animationType="slide" onRequestClose={() => setShowReportModal(false)}>
        {selectedReport && (
          <View style={m.container}>
            <LinearGradient colors={T.headerGrad} style={m.header}>
              <TouchableOpacity onPress={() => setShowReportModal(false)} style={m.closeBtn}>
                <Ionicons name="arrow-back" size={20} color={T.white} />
              </TouchableOpacity>
              <Text style={m.headerTitle}>Report Details</Text>
              <View style={{ width: 40 }} />
            </LinearGradient>
            <ScrollView contentContainerStyle={m.body}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                <StatusPill status={selectedReport.status || 'pending'} />
                <Text style={{ fontSize: 12, color: T.muted }}>{selectedReport.createdAt?.toDate?.().toLocaleString()}</Text>
              </View>
              {[
                { label: 'Type',        value: selectedReport.type        || 'N/A' },
                { label: 'Target',      value: selectedReport.targetName  || selectedReport.targetId || 'N/A' },
                { label: 'Reason',      value: selectedReport.reason      || 'N/A' },
                { label: 'Reporter',    value: selectedReport.reporterName || 'Anonymous' },
                ...(selectedReport.opportunityTitle ? [{ label: 'Opportunity', value: selectedReport.opportunityTitle }] : []),
                ...(selectedReport.comments ? [{ label: 'Comments', value: selectedReport.comments }] : []),
              ].map(({ label, value }) => (
                <View key={label} style={m.field}>
                  <Text style={m.fieldLabel}>{label}</Text>
                  <Text style={m.fieldValue}>{value}</Text>
                </View>
              ))}
              {selectedReport.status === 'pending' && (
                <View style={m.actions}>
                  <TouchableOpacity style={[m.actionBtn, { backgroundColor: T.g100, flex: 1 }]} onPress={() => resolveReport(selectedReport.id, 'resolve')}>
                    <Ionicons name="checkmark-circle-outline" size={16} color={T.g700} />
                    <Text style={[m.actionBtnText, { color: T.g700 }]}>Resolve</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[m.actionBtn, { backgroundColor: T.roseSoft, flex: 1 }]} onPress={() => resolveReport(selectedReport.id, 'dismiss')}>
                    <Ionicons name="close-circle-outline" size={16} color={T.rose} />
                    <Text style={[m.actionBtnText, { color: T.rose }]}>Dismiss</Text>
                  </TouchableOpacity>
                </View>
              )}
              <TouchableOpacity style={[m.actionBtn, { backgroundColor: T.roseSoft, marginTop: 12 }]} onPress={() => deleteReport(selectedReport.id)}>
                <Ionicons name="trash-outline" size={16} color={T.rose} />
                <Text style={[m.actionBtnText, { color: T.rose }]}>Delete Report</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        )}
      </Modal>
    </LinearGradient>
  );
}

// ══════════════════════════════════════════════════════════════
//  STYLES
// ══════════════════════════════════════════════════════════════
const s = StyleSheet.create({
  root: { flex: 1 },

  // Loading
  loadingScreen: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingCard:   { alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.08)', padding: 40, borderRadius: 28 },
  loadingText:   { color: T.g200, marginTop: 16, fontSize: 15, fontWeight: '600' },

  // Header
  header: { paddingTop: Platform.OS === 'ios' ? 52 : 36 },
  headerGrad: { paddingBottom: 16, paddingHorizontal: 20, paddingTop: 10 },
  headerInner: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  headerLeft: { gap: 4 },
  adminBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    backgroundColor: 'rgba(255,255,255,0.10)', alignSelf: 'flex-start',
    paddingHorizontal: 10, paddingVertical: 3, borderRadius: 20, marginBottom: 4,
  },
  adminBadgeText: { fontSize: 10, fontWeight: '800', color: T.g200, letterSpacing: 1.5 },
  headerTitle: { fontSize: 24, fontWeight: '800', color: T.white, letterSpacing: -0.3 },
  headerBtn:   { backgroundColor: 'rgba(255,255,255,0.10)', padding: 10, borderRadius: 20 },

  // Tab bar
  tabBarWrap:    { backgroundColor: T.g950, borderBottomWidth: 1, borderBottomColor: T.g800 },
  tabBarContent: { paddingHorizontal: 10, paddingVertical: 8, gap: 4 },
  tab: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 20, gap: 5 },
  tabActive: { backgroundColor: T.g700 },
  tabLabel: { fontSize: 11, fontWeight: '600', color: T.muted },
  tabLabelActive: { color: T.white, fontWeight: '700' },
  tabDot: { position: 'absolute', top: -2, right: -2, width: 6, height: 6, borderRadius: 3, backgroundColor: T.rose, borderWidth: 1.5, borderColor: T.g950 },

  // Content padding
  tabContent: { padding: 18, paddingBottom: 40 },
  listPad:    { padding: 16, paddingBottom: 40 },

  // Greeting card
  greetingCard: { borderRadius: 22, overflow: 'hidden', marginBottom: 22 },
  greetingGrad: { padding: 20, flexDirection: 'row', alignItems: 'flex-start' },
  greetingHi:   { fontSize: 13, color: T.g200, fontWeight: '500' },
  greetingName: { fontSize: 22, color: T.white, fontWeight: '800', marginTop: 2 },
  greetingDate: { fontSize: 12, color: T.g200, marginTop: 4, opacity: 0.8 },
  greetingBadgeStack: { gap: 8, alignItems: 'flex-end' },
  alertPill: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    backgroundColor: T.amberSoft, paddingHorizontal: 10, paddingVertical: 5,
    borderRadius: 16, borderWidth: 1, borderColor: T.amber + '44',
  },
  alertPillText: { fontSize: 11, color: T.amber, fontWeight: '700' },

  // Stats
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 24 },

  // Quick grid
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 8 },
  quickBtn: {
    width: (SCREEN_W - 56) / 4,
    alignItems: 'center', borderRadius: 18, padding: 14, borderWidth: 1, gap: 8,
  },
  quickIcon: { width: 40, height: 40, borderRadius: 12, justifyContent: 'center', alignItems: 'center', position: 'relative' },
  quickBadge: {
    position: 'absolute', top: -4, right: -4,
    minWidth: 16, height: 16, borderRadius: 8,
    justifyContent: 'center', alignItems: 'center', paddingHorizontal: 3,
  },
  quickBadgeText: { fontSize: 9, color: T.white, fontWeight: '800' },
  quickLabel: { fontSize: 10, fontWeight: '700', textAlign: 'center' },

  // Filter bar
  filterBar: { backgroundColor: T.white, borderBottomWidth: 1, borderBottomColor: T.border, paddingBottom: 4 },
  searchRow: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: T.bg,
    marginHorizontal: 14, marginTop: 12, marginBottom: 8,
    paddingHorizontal: 14, paddingVertical: Platform.OS === 'ios' ? 10 : 6,
    borderRadius: 24, borderWidth: 1, borderColor: T.border,
  },
  searchInput: { flex: 1, fontSize: 14, color: T.ink },
  roleFilterBar: { paddingHorizontal: 14, paddingVertical: 8, gap: 6 },
  roleChip: {
    paddingHorizontal: 14, paddingVertical: 6, borderRadius: 18,
    borderWidth: 1, borderColor: T.border, backgroundColor: T.white,
  },
  roleChipActive:     { backgroundColor: T.g700, borderColor: T.g700 },
  roleChipText:       { fontSize: 11, fontWeight: '700', color: T.muted },
  roleChipTextActive: { color: T.white },

  // User cards
  userCard: { borderRadius: 18, marginBottom: 10, overflow: 'hidden', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 6, elevation: 2 },
  userCardGrad: { flexDirection: 'row', alignItems: 'center', padding: 14, gap: 12 },
  avatar: { width: 44, height: 44, borderRadius: 13, justifyContent: 'center', alignItems: 'center' },
  avatarText: { fontSize: 17, fontWeight: '800' },
  userInfo: { flex: 1, gap: 3 },
  userName: { fontSize: 14, fontWeight: '700', color: T.ink },
  userEmail: { fontSize: 11, color: T.muted },
  pillRow: { flexDirection: 'row', gap: 5, marginTop: 2 },
  userActions: { flexDirection: 'row', gap: 5 },
  iconBtn: { width: 32, height: 32, borderRadius: 9, justifyContent: 'center', alignItems: 'center', backgroundColor: T.g100 },

  // Opp cards
  oppCard: { flexDirection: 'row', backgroundColor: T.card, borderRadius: 18, marginBottom: 10, overflow: 'hidden', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 6, elevation: 2, alignItems: 'center' },
  oppStripe: { width: 5, alignSelf: 'stretch' },
  oppBody: { flex: 1, padding: 14 },
  oppTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  oppTitle: { fontSize: 14, fontWeight: '700', color: T.ink, flex: 1, marginRight: 8 },
  oppOrg:   { fontSize: 11, color: T.muted, marginBottom: 8, fontWeight: '500' },
  oppMeta:  { flexDirection: 'row', gap: 8 },
  metaChip: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: T.bg, paddingHorizontal: 7, paddingVertical: 3, borderRadius: 10 },
  metaText: { fontSize: 11, color: T.sub, fontWeight: '500' },

  // Story cards
  storyCard: { backgroundColor: T.card, borderRadius: 18, padding: 16, marginBottom: 10, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 6, elevation: 2 },
  storyHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  storyAvatarWrap: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  storyAvatar: { width: 32, height: 32, borderRadius: 10, backgroundColor: T.g100, justifyContent: 'center', alignItems: 'center' },
  storyAuthor: { fontSize: 13, fontWeight: '700', color: T.ink },
  storyDate:   { fontSize: 11, color: T.muted },
  storyText:   { fontSize: 13, color: T.sub, lineHeight: 20, marginBottom: 10 },
  storyFooter: { flexDirection: 'row', gap: 10 },

  // Settings card
  settCard: { backgroundColor: T.card, borderRadius: 20, padding: 18, marginBottom: 16, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 6, elevation: 2 },
  settCardTitle: { fontSize: 15, fontWeight: '800', color: T.ink, marginBottom: 4 },
  settCardSub:   { fontSize: 12, color: T.muted, marginBottom: 16, lineHeight: 18 },

  // Toggle
  toggleRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: T.border, gap: 12 },
  toggleLabel: { fontSize: 14, fontWeight: '700', color: T.ink },
  toggleSub:   { fontSize: 12, color: T.muted, marginTop: 2 },

  // Keywords / Categories
  kwInputRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  kwInput: { flex: 1, borderWidth: 1.5, borderColor: T.border, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10, fontSize: 14, color: T.ink, backgroundColor: T.bg },
  addBtnWrap: { borderRadius: 14, overflow: 'hidden' },
  addBtnGrad: { width: 46, height: 46, justifyContent: 'center', alignItems: 'center' },
  kwGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  noItems: { fontSize: 13, color: T.muted, fontStyle: 'italic' },
  kwChip: { flexDirection: 'row', alignItems: 'center', backgroundColor: T.g50, borderWidth: 1, borderColor: T.border, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20, gap: 6 },
  kwText: { fontSize: 13, color: T.sub, fontWeight: '500' },

  // Notifications
  targetRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  targetChip: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 18, borderWidth: 1, borderColor: T.border },
  targetChipActive: { backgroundColor: T.g700, borderColor: T.g700 },
  targetChipText: { fontSize: 11, fontWeight: '700', color: T.muted },
  targetChipTextActive: { color: T.white },
  fieldInput: { borderWidth: 1.5, borderColor: T.border, borderRadius: 16, padding: 14, fontSize: 14, color: T.ink, backgroundColor: T.bg, marginBottom: 12 },

  // Primary button
  primaryBtn: { borderRadius: 16, overflow: 'hidden', marginTop: 4 },
  primaryBtnGrad: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 15 },
  primaryBtnText: { color: T.white, fontSize: 15, fontWeight: '800' },

  // Alerts
  alertCard: { backgroundColor: T.card, borderRadius: 18, padding: 16, marginBottom: 12, overflow: 'hidden', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 6, elevation: 2 },
  alertCardActive: { borderWidth: 1, borderColor: T.rose + '44' },
  alertActiveBar: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 4, backgroundColor: T.rose },
  alertTop: { flexDirection: 'row', alignItems: 'center', marginBottom: 8, paddingLeft: 6 },
  alertTitle: { fontSize: 14, fontWeight: '700', color: T.ink },
  alertSub:   { fontSize: 11, color: T.muted, marginTop: 2 },
  alertDesc:  { fontSize: 13, color: T.sub, marginBottom: 12, paddingLeft: 6 },
  addAlertBtn: { borderRadius: 18, overflow: 'hidden', marginTop: 4 },
  addAlertGrad: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14 },
  addAlertText: { fontSize: 15, fontWeight: '700', color: T.white },

  // Danger zone
  dangerCard: { backgroundColor: T.card, borderRadius: 20, overflow: 'hidden', borderWidth: 1, borderColor: T.rose + '33' },
  dangerRow:  { flexDirection: 'row', alignItems: 'center', padding: 16, gap: 14 },
  dangerIcon: { width: 38, height: 38, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  dangerTitle:{ fontSize: 14, fontWeight: '700', color: T.ink },
  dangerSub:  { fontSize: 11, color: T.muted, marginTop: 2 },

  // Analytics
  analyticsCard: { backgroundColor: T.card, borderRadius: 20, padding: 18, marginBottom: 16, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 6, elevation: 2 },
  analyticsCardTitle: { fontSize: 15, fontWeight: '800', color: T.ink, marginBottom: 14 },
  analyticsSub: { fontSize: 13, color: T.muted, fontStyle: 'italic' },
  rateRow: { flexDirection: 'row', alignItems: 'baseline', gap: 10, marginBottom: 14 },
  rateValue: { fontSize: 40, fontWeight: '800', color: T.g700 },
  rateSub:   { fontSize: 13, color: T.muted },
  rateBarBg: { height: 10, backgroundColor: T.border, borderRadius: 5, overflow: 'hidden' },
  rateBarFill: { height: 10, backgroundColor: T.g600, borderRadius: 5 },
  catBarRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  catBarLabel: { fontSize: 13, color: T.sub, fontWeight: '500', flex: 1, marginRight: 8 },
  catBarCount: { fontSize: 13, color: T.g700, fontWeight: '700' },
  catBarBg: { height: 8, backgroundColor: T.border, borderRadius: 4, overflow: 'hidden' },
  catBarFill: { height: 8, borderRadius: 4 },
  distRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: T.border, gap: 10 },
  distDot: { width: 10, height: 10, borderRadius: 5 },
  distLabel: { flex: 1, fontSize: 14, color: T.sub, fontWeight: '500' },
  distValue: { fontSize: 18, fontWeight: '800' },
});

// Modal sheet
const ms = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: T.white, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 24, maxHeight: '92%' },
  handle: { width: 40, height: 4, backgroundColor: T.border, borderRadius: 2, alignSelf: 'center', marginBottom: 18 },
  title: { fontSize: 20, fontWeight: '800', color: T.ink, marginBottom: 18 },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: T.sub, marginBottom: 8, marginTop: 12 },
  input: { borderWidth: 1.5, borderColor: T.border, borderRadius: 14, padding: 13, fontSize: 14, color: T.ink, backgroundColor: T.bg },
  cancelBtn: { backgroundColor: T.bg, paddingVertical: 14, borderRadius: 16, alignItems: 'center' },
  cancelText: { fontSize: 14, fontWeight: '700', color: T.muted },
  saveBtn: { backgroundColor: T.g700, paddingVertical: 14, borderRadius: 16, alignItems: 'center' },
  saveText: { fontSize: 14, fontWeight: '800', color: T.white },
});

// Stat card
const sc = StyleSheet.create({
  card: { width: (SCREEN_W - 52) / 2, borderRadius: 20, padding: 16, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 8, elevation: 2 },
  iconWrap: { width: 40, height: 40, borderRadius: 12, justifyContent: 'center', alignItems: 'center', marginBottom: 10 },
  value: { fontSize: 26, fontWeight: '800', letterSpacing: -0.5 },
  label: { fontSize: 11, color: T.sub, marginTop: 4, fontWeight: '500' },
});

// Section header
const sh = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', marginBottom: 14, marginTop: 4 },
  accent: { width: 4, height: 18, backgroundColor: T.g600, borderRadius: 2, marginRight: 10 },
  title: { fontSize: 15, fontWeight: '800', color: T.ink, flex: 1 },
  badge: { backgroundColor: T.g100, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 18 },
  badgeText: { fontSize: 11, color: T.g700, fontWeight: '700' },
});

// Role pill
const rp = StyleSheet.create({
  pill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 },
  text: { fontSize: 9, fontWeight: '700', letterSpacing: 0.5 },
});

// Status pill
const sp = StyleSheet.create({
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 18 },
  dot:  { width: 5, height: 5, borderRadius: 3 },
  text: { fontSize: 9, fontWeight: '700', letterSpacing: 0.5 },
});

// Report card
const rc = StyleSheet.create({
  card: { backgroundColor: T.card, borderRadius: 18, padding: 16, marginBottom: 10, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 6, elevation: 2, overflow: 'hidden' },
  cardPending: { borderWidth: 1, borderColor: T.amber + '55' },
  urgentBar: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 4, backgroundColor: T.amber },
  top: { flexDirection: 'row', gap: 10, marginBottom: 8 },
  type: { fontSize: 9, fontWeight: '800', color: T.muted, letterSpacing: 1, marginBottom: 3 },
  target: { fontSize: 14, fontWeight: '700', color: T.ink, marginBottom: 2 },
  reason: { fontSize: 12, color: T.sub },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 12 },
  metaText: { fontSize: 11, color: T.muted },
  dot: { color: T.muted, fontSize: 12 },
  actions: { flexDirection: 'row', gap: 8 },
  viewBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: T.skySoft, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 18 },
  actionBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 18 },
  btnText: { fontSize: 11, fontWeight: '700' },
});

// User/Report modal
const m = StyleSheet.create({
  container: { flex: 1, backgroundColor: T.bg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: Platform.OS === 'ios' ? 52 : 38, paddingBottom: 16, paddingHorizontal: 20 },
  closeBtn: { backgroundColor: 'rgba(255,255,255,0.15)', width: 36, height: 36, borderRadius: 18, justifyContent: 'center', alignItems: 'center' },
  headerTitle: { fontSize: 17, fontWeight: '800', color: T.white },
  body: { padding: 20, paddingBottom: 40 },
  avatarBlock: { alignItems: 'center', marginBottom: 22 },
  bigAvatar: { width: 68, height: 68, borderRadius: 20, justifyContent: 'center', alignItems: 'center', marginBottom: 10 },
  bigAvatarText: { fontSize: 26, fontWeight: '800' },
  name: { fontSize: 20, fontWeight: '800', color: T.ink, marginBottom: 8 },
  pillRow: { flexDirection: 'row', gap: 6 },
  field: { backgroundColor: T.card, borderRadius: 16, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: T.border },
  fieldLabel: { fontSize: 10, color: T.muted, fontWeight: '700', letterSpacing: 0.8, marginBottom: 4 },
  fieldValue: { fontSize: 14, color: T.ink, fontWeight: '600' },
  actions: { flexDirection: 'row', gap: 12, marginTop: 8 },
  actionBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 13, borderRadius: 18 },
  actionBtnText: { fontSize: 13, fontWeight: '700' },
  roleBtn: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 16, borderWidth: 1, borderColor: T.border, backgroundColor: T.bg },
  roleBtnActive: { backgroundColor: T.g700, borderColor: T.g700 },
  roleBtnText: { fontSize: 12, fontWeight: '700', color: T.muted },
  roleBtnTextActive: { color: T.white },
});

// Empty state
const es = StyleSheet.create({
  wrap: { alignItems: 'center', paddingTop: 60, paddingBottom: 40 },
  iconWrap: { width: 68, height: 68, borderRadius: 22, backgroundColor: T.border, justifyContent: 'center', alignItems: 'center', marginBottom: 14 },
  text: { fontSize: 14, color: T.muted, fontWeight: '500' },
});
