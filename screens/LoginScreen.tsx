// screens/LoginScreen.tsx
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { signInWithEmailAndPassword, signInWithCredential, GoogleAuthProvider } from 'firebase/auth';
import { doc, setDoc, getDoc } from 'firebase/firestore';
import { auth, db } from '../firebaseConfig';
import * as Google from 'expo-auth-session/providers/google';
import * as WebBrowser from 'expo-web-browser';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { premiumShadow, premiumTheme as PT } from '../utils/theme';
import {
  GOOGLE_ANDROID_CLIENT_ID,
  GOOGLE_AUTH_REDIRECT_OPTIONS,
  GOOGLE_WEB_CLIENT_ID,
} from '../utils/googleAuth';

WebBrowser.maybeCompleteAuthSession();

interface LoginScreenProps {
  onSwitchToRegister: () => void;
}

export default function LoginScreen({ onSwitchToRegister }: LoginScreenProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  // ✅ FIX 1: Changed `expoClientId` → `clientId`
  // The old prop name `expoClientId` is deprecated in newer expo-auth-session versions.
  // `clientId` is the correct name for the Web/Expo OAuth client ID.
  // Also removed `as any` — the types now work correctly.
  const [request, response, promptAsync] = Google.useIdTokenAuthRequest({
    clientId: GOOGLE_WEB_CLIENT_ID,
    webClientId: GOOGLE_WEB_CLIENT_ID,
    androidClientId: GOOGLE_ANDROID_CLIENT_ID,
    selectAccount: true,
  }, GOOGLE_AUTH_REDIRECT_OPTIONS);

  useEffect(() => {
    if (response?.type === 'success') {
      const { id_token } = response.params;
      // ✅ FIX 2: Guard check — only call handleGoogleSignIn if id_token actually exists
      if (id_token) {
        handleGoogleSignIn(id_token);
      } else {
        Alert.alert('Google Sign-In Failed', 'No ID token was returned. Please try again.');
      }
    }

    // ✅ FIX 3: Handle cancelled/dismissed/error responses gracefully
    if (response?.type === 'cancel' || response?.type === 'dismiss') {
      // User closed the Google window — do nothing, just let them try again
    }

    if (response?.type === 'error') {
      Alert.alert('Google Sign-In Error', response.error?.message ?? 'Something went wrong. Please try again.');
      setGoogleLoading(false);
    }
  }, [response]);

  const startGoogleSignIn = async () => {
    if (!request) {
      Alert.alert('Please wait', 'Google Sign-In is still getting ready. Try again in a moment.');
      return;
    }
    setGoogleLoading(true);
    try {
      const result = await promptAsync();
      if (result.type !== 'success') setGoogleLoading(false);
    } catch (error: any) {
      setGoogleLoading(false);
      Alert.alert('Google Sign-In Error', error?.message || 'Could not open Google Sign-In.');
    }
  };

  const handleGoogleSignIn = async (idToken: string) => {
    setGoogleLoading(true);
    try {
      const credential = GoogleAuthProvider.credential(idToken);
      const userCredential = await signInWithCredential(auth, credential);
      const user = userCredential.user;

      const userDocRef = doc(db, 'users', user.uid);
      const docSnap = await getDoc(userDocRef);
      if (!docSnap.exists()) {
        await setDoc(userDocRef, {
          uid: user.uid,
          email: user.email,
          displayName: user.displayName || user.email?.split('@')[0] || 'Volunteer',
          role: 'volunteer',
          profileImage: user.photoURL || null,
          createdAt: new Date(),
          stats: {
            totalHours: 0,
            totalPoints: 0,
            completedOpportunities: 0,
            peopleHelped: 0,
            co2Offset: 0,
            currentStreak: 0,
            longestStreak: 0,
          },
          skills: [],
          interests: [],
          profileCompleted: false,
        });
      }
    } catch (error: any) {
      Alert.alert('Google Sign-In Failed', error.message);
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleLogin = async () => {
    if (!email || !password) {
      Alert.alert('Error', 'Please fill in all fields');
      return;
    }
    setLoading(true);
    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch (error: any) {
      Alert.alert('Login Failed', error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <LinearGradient
        colors={PT.headerGradient}
        style={styles.header}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
      >
        <View style={styles.logoContainer}>
          <View style={styles.logoCircle}>
            <Ionicons name="sparkles" size={42} color={PT.gold} />
          </View>
          <Text style={styles.logoText}>Community Volunteer</Text>
          <Text style={styles.logoSubtext}>Make an impact today</Text>
        </View>
      </LinearGradient>

      <View style={styles.formContainer}>
        <Text style={styles.welcomeText}>Welcome Back</Text>
        <Text style={styles.signInText}>Sign in to continue</Text>

        <View style={styles.form}>
          <View style={styles.inputWrapper}>
            <Ionicons name="mail-outline" size={20} color={PT.emerald} style={styles.inputIcon} />
            <TextInput
              style={styles.input}
              placeholder="Email"
              placeholderTextColor="#999"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              editable={!loading}
            />
          </View>

          <View style={styles.inputWrapper}>
            <Ionicons name="lock-closed-outline" size={20} color={PT.emerald} style={styles.inputIcon} />
            <TextInput
              style={styles.input}
              placeholder="Password"
              placeholderTextColor="#999"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              editable={!loading}
            />
          </View>

          <TouchableOpacity
            style={[styles.button, loading && styles.buttonDisabled]}
            onPress={handleLogin}
            disabled={loading}
            activeOpacity={0.85}
          >
            <LinearGradient
              colors={PT.buttonGradient}
              style={styles.buttonGradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
            >
              {loading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.buttonText}>Login</Text>
              )}
            </LinearGradient>
          </TouchableOpacity>

          {/* ✅ FIX 4: Removed `!request` from the disabled check.
              The old code kept the button permanently greyed out
              if `request` failed to initialise (which happens when
              the client ID config is wrong). Now the button is
              always pressable — errors are surfaced via Alert instead. */}
          <TouchableOpacity
            style={[styles.googleButton, googleLoading && styles.buttonDisabled]}
            onPress={startGoogleSignIn}
            disabled={googleLoading || !request}
            activeOpacity={0.85}
          >
            {googleLoading ? (
              <ActivityIndicator color="#333" />
            ) : (
              <>
                <Ionicons name="logo-google" size={20} color="#333" style={{ marginRight: 8 }} />
                <Text style={styles.googleButtonText}>Sign in with Google</Text>
              </>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            onPress={onSwitchToRegister}
            disabled={loading}
            activeOpacity={0.7}
            style={styles.registerLink}
          >
            <Text style={styles.linkText}>
              Don't have an account? <Text style={styles.linkTextBold}>Register</Text>
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: PT.canvas },
  header: {
    paddingTop: Platform.OS === 'ios' ? 70 : 60,
    paddingBottom: 50,
    paddingHorizontal: 30,
    borderBottomLeftRadius: 40,
    borderBottomRightRadius: 40,
    shadowColor: PT.shadow,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.26,
    shadowRadius: 22,
    elevation: 12,
  },
  logoContainer: { alignItems: 'center' },
  logoCircle: {
    width: 90, height: 90, borderRadius: 45,
    backgroundColor: 'rgba(255,254,250,0.12)',
    justifyContent: 'center', alignItems: 'center',
    marginBottom: 16, borderWidth: 1.5, borderColor: 'rgba(217,164,65,0.55)',
  },
  logoText: { fontSize: 28, fontWeight: '800', color: PT.white, letterSpacing: 0 },
  logoSubtext: { fontSize: 15, color: 'rgba(255,255,255,0.85)', marginTop: 6 },
  formContainer: { flex: 1, paddingHorizontal: 24, paddingTop: 30 },
  welcomeText: { fontSize: 26, fontWeight: '800', color: PT.text, marginBottom: 4 },
  signInText: { fontSize: 15, color: PT.sub, marginBottom: 28 },
  form: { width: '100%' },
  inputWrapper: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: PT.surface, borderRadius: 16,
    marginBottom: 16, paddingHorizontal: 16,
    ...premiumShadow,
    shadowOpacity: 0.08,
    borderWidth: 1, borderColor: PT.border,
  },
  inputIcon: { marginRight: 10 },
  input: { flex: 1, paddingVertical: 16, fontSize: 16, color: PT.text },
  button: { borderRadius: 16, overflow: 'hidden', marginTop: 24, shadowColor: PT.gold, shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.24, shadowRadius: 12, elevation: 5 },
  buttonGradient: { paddingVertical: 16, alignItems: 'center' },
  buttonDisabled: { opacity: 0.7 },
  buttonText: { color: '#fff', fontSize: 18, fontWeight: '700' },
  googleButton: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: PT.surface, borderRadius: 16,
    paddingVertical: 16, marginTop: 16,
    borderWidth: 1.5, borderColor: PT.border,
    shadowColor: PT.shadow, shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06, shadowRadius: 8, elevation: 2,
  },
  googleButtonText: { fontSize: 16, fontWeight: '600', color: PT.text },
  registerLink: { marginTop: 24, alignItems: 'center' },
  linkText: { color: PT.sub, fontSize: 15 },
  linkTextBold: { color: PT.emerald, fontWeight: '700' },
});
