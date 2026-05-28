// App.tsx
import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ActivityIndicator, Modal, LogBox, TouchableOpacity } from 'react-native';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { doc, getDoc, collection, query, where, onSnapshot } from 'firebase/firestore';
import { sendEmailVerification, reload, signOut } from 'firebase/auth';
import { auth, db } from './firebaseConfig';
import LoginScreen from './screens/LoginScreen';
import RegisterScreen from './screens/RegisterScreen';
import ProfileSetupScreen from './screens/ProfileSetupScreen';
import OrganizationSetupScreen from './screens/OrganizationSetupScreen';
import OrganizationDashboard from './screens/OrganizationDashboard';
import VolunteerFeed from './screens/VolunteerFeed';
import ProfileScreen from './screens/ProfileScreen';
import AdminDashboard from './screens/AdminDashboard'; // ✅ Import admin dashboard
import * as Notifications from 'expo-notifications';
import { registerForPushNotificationsAsync, unregisterPushToken } from './utils/notifications';
import { premiumTheme } from './utils/theme';
import { DEFAULT_ADMIN_SETTINGS, AdminSettings } from './utils/adminSettings';

// ✅ Ignore known warnings
LogBox.ignoreLogs([
  'expo-notifications',
  'DateTimePicker',
  'Geocoding error',
  'BloomFilter',
]);

function AppContent() {
  const { user, loading: authLoading } = useAuth();
  const [showRegister, setShowRegister] = useState(false);
  const [userData, setUserData] = useState<any>(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [settings, setSettings] = useState<AdminSettings>(DEFAULT_ADMIN_SETTINGS);
  const [loadingSettings, setLoadingSettings] = useState(true);
  const [showProfile, setShowProfile] = useState(false);

  // ✅ Notifications handler moved INSIDE component
  useEffect(() => {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: true,
        shouldShowBanner: true,
        shouldShowListInNotificationCenter: true,
        shouldShowList: false,
      }),
    });
  }, []);

  useEffect(() => {
    const unsubscribe = onSnapshot(
      doc(db, 'admin', 'settings'),
      (snap) => {
        const data: any = snap.exists() ? snap.data() : {};
        setSettings({
          ...DEFAULT_ADMIN_SETTINGS,
          maintenanceMode: data.maintenanceMode ?? DEFAULT_ADMIN_SETTINGS.maintenanceMode,
          allowNewRegistrations: data.allowNewRegistrations ?? DEFAULT_ADMIN_SETTINGS.allowNewRegistrations,
          requireEmailVerification: data.requireEmailVerification ?? DEFAULT_ADMIN_SETTINGS.requireEmailVerification,
          autoExpireOpportunities: data.autoExpireOpportunities ?? DEFAULT_ADMIN_SETTINGS.autoExpireOpportunities,
          blockedKeywords: Array.isArray(data.blockedKeywords) ? data.blockedKeywords : [],
          categories: Array.isArray(data.categories) ? data.categories : [],
        });
        setLoadingSettings(false);
      },
      () => setLoadingSettings(false)
    );
    return () => unsubscribe();
  }, []);

  // Push token registration / unregistration
  useEffect(() => {
    if (user) {
      registerForPushNotificationsAsync();
    } else {
      unregisterPushToken();
    }
  }, [user]);

  // Local push listener
  useEffect(() => {
    if (!user) return;
    const q = query(
      collection(db, 'users', user.uid, 'notifications'),
      where('read', '==', false)
    );
    const unsubscribe = onSnapshot(q, async (snapshot) => {
      for (const change of snapshot.docChanges()) {
        if (change.type === 'added') {
          const data = change.doc.data();
          await Notifications.scheduleNotificationAsync({
            content: {
              title: data.title,
              body: data.body,
              data: data.data || {},
            },
            trigger: null,
          });
        }
      }
    });
    return () => unsubscribe();
  }, [user]);

  // Notification tap handler
  useEffect(() => {
    const subscription = Notifications.addNotificationResponseReceivedListener(response => {
      const data = response.notification.request.content.data;
      console.log('Notification tapped. Data:', data);
    });
    return () => subscription.remove();
  }, []);

  // Fetch user profile
  useEffect(() => {
    const fetchUserProfile = async () => {
      if (user) {
        try {
          const userDoc = await getDoc(doc(db, 'users', user.uid));
          if (userDoc.exists()) setUserData(userDoc.data());
        } catch (error) {
          console.error('Error fetching user profile:', error);
        }
      } else {
        setUserData(null);
      }
      setLoadingProfile(false);
    };
    fetchUserProfile();
  }, [user]);

  if (authLoading || loadingSettings || (user && loadingProfile)) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={premiumTheme.gold} />
      </View>
    );
  }

  if (!user) {
    if (showRegister) {
      return <RegisterScreen onSwitchToLogin={() => setShowRegister(false)} allowRegistrations={settings.allowNewRegistrations} />;
    }
    return <LoginScreen onSwitchToRegister={() => setShowRegister(true)} />;
  }

  const role = userData?.role;
  const profileCompleted = userData?.profileCompleted === true;

  // ✅ Admin users go directly to AdminDashboard, no profile setup needed
  if (role === 'admin') {
    return <AdminDashboard />;
  }

  if (settings.maintenanceMode) {
    return <BlockingScreen title="Maintenance Mode" message="The platform is temporarily unavailable while administrators perform updates." />;
  }

  if (settings.requireEmailVerification && user && !user.emailVerified) {
    return <EmailVerificationScreen />;
  }

  if (role === 'volunteer' && !profileCompleted) {
    return (
      <ProfileSetupScreen
        onComplete={() => {
          setLoadingProfile(true);
          getDoc(doc(db, 'users', user.uid)).then(docSnap => {
            if (docSnap.exists()) setUserData(docSnap.data());
            setLoadingProfile(false);
          });
        }}
      />
    );
  }

  if (role === 'organization' && !profileCompleted) {
    return (
      <OrganizationSetupScreen
        onComplete={() => {
          setLoadingProfile(true);
          getDoc(doc(db, 'users', user.uid)).then(docSnap => {
            if (docSnap.exists()) setUserData(docSnap.data());
            setLoadingProfile(false);
          });
        }}
      />
    );
  }

  return (
    <>
      {role === 'organization' ? (
        <OrganizationDashboard />
      ) : (
        <VolunteerFeed onProfilePress={() => setShowProfile(true)} />
      )}
      <Modal
        visible={showProfile}
        animationType="slide"
        onRequestClose={() => setShowProfile(false)}
      >
        <ProfileScreen onClose={() => setShowProfile(false)} />
      </Modal>
    </>
  );
}

function BlockingScreen({ title, message }: { title: string; message: string }) {
  return (
    <View style={styles.blocking}>
      <Text style={styles.blockingTitle}>{title}</Text>
      <Text style={styles.blockingMessage}>{message}</Text>
      <TouchableOpacity style={styles.blockingButton} onPress={() => signOut(auth)}>
        <Text style={styles.blockingButtonText}>Sign Out</Text>
      </TouchableOpacity>
    </View>
  );
}

function EmailVerificationScreen() {
  const [busy, setBusy] = useState(false);

  const sendVerification = async () => {
    if (!auth.currentUser) return;
    setBusy(true);
    try {
      await sendEmailVerification(auth.currentUser);
    } finally {
      setBusy(false);
    }
  };

  const checkVerification = async () => {
    if (!auth.currentUser) return;
    setBusy(true);
    try {
      await reload(auth.currentUser);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.blocking}>
      <Text style={styles.blockingTitle}>Verify Your Email</Text>
      <Text style={styles.blockingMessage}>Please verify your email address before using the platform.</Text>
      <TouchableOpacity style={styles.blockingButton} onPress={sendVerification} disabled={busy}>
        <Text style={styles.blockingButtonText}>Send Verification Email</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.secondaryButton} onPress={checkVerification} disabled={busy}>
        <Text style={styles.secondaryButtonText}>I Verified My Email</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.linkButton} onPress={() => signOut(auth)}>
        <Text style={styles.linkButtonText}>Sign Out</Text>
      </TouchableOpacity>
    </View>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: premiumTheme.ink },
  blocking: {
    flex: 1,
    justifyContent: 'center',
    padding: 28,
    backgroundColor: premiumTheme.canvas,
  },
  blockingTitle: {
    color: premiumTheme.white,
    fontSize: 28,
    fontWeight: '900',
    marginBottom: 10,
  },
  blockingMessage: {
    color: '#B8DDBF',
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 22,
  },
  blockingButton: {
    backgroundColor: premiumTheme.emerald,
    borderRadius: 16,
    paddingVertical: 15,
    alignItems: 'center',
    marginBottom: 12,
  },
  blockingButtonText: { color: premiumTheme.white, fontSize: 15, fontWeight: '800' },
  secondaryButton: {
    borderWidth: 1.5,
    borderColor: premiumTheme.borderStrong,
    borderRadius: 16,
    paddingVertical: 15,
    alignItems: 'center',
    marginBottom: 12,
  },
  secondaryButtonText: { color: premiumTheme.white, fontSize: 15, fontWeight: '800' },
  linkButton: { alignItems: 'center', paddingVertical: 12 },
  linkButtonText: { color: '#B8DDBF', fontSize: 14, fontWeight: '700' },
});
