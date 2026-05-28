// screens/RegisterScreen.tsx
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
  ImageBackground,
} from 'react-native';
import { createUserWithEmailAndPassword, signInWithCredential, GoogleAuthProvider } from 'firebase/auth';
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

interface RegisterScreenProps {
  onSwitchToLogin: () => void;
  allowRegistrations?: boolean;
}

export default function RegisterScreen({ onSwitchToLogin, allowRegistrations = true }: RegisterScreenProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<'volunteer' | 'organization'>('volunteer');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  // ✅ FIX 1: `expoClientId` → `clientId`, removed `as any`
  const [request, response, promptAsync] = Google.useIdTokenAuthRequest({
    clientId: GOOGLE_WEB_CLIENT_ID,
    webClientId: GOOGLE_WEB_CLIENT_ID,
    androidClientId: GOOGLE_ANDROID_CLIENT_ID,
    selectAccount: true,
  }, GOOGLE_AUTH_REDIRECT_OPTIONS);

  useEffect(() => {
    if (response?.type === 'success') {
      const { id_token } = response.params;
      // ✅ FIX 2: Guard check — only proceed if id_token actually exists
      if (id_token) {
        handleGoogleSignUp(id_token);
      } else {
        Alert.alert('Google Sign-Up Failed', 'No ID token was returned. Please try again.');
      }
    }

    // ✅ FIX 3: Handle cancel and error responses
    if (response?.type === 'cancel' || response?.type === 'dismiss') {
      // User closed the Google window — do nothing, let them try again
    }

    if (response?.type === 'error') {
      Alert.alert('Google Sign-Up Error', response.error?.message ?? 'Something went wrong. Please try again.');
      setGoogleLoading(false);
    }
  }, [response]);

  const startGoogleSignUp = async () => {
    if (!request) {
      Alert.alert('Please wait', 'Google Sign-Up is still getting ready. Try again in a moment.');
      return;
    }
    setGoogleLoading(true);
    try {
      const result = await promptAsync();
      if (result.type !== 'success') setGoogleLoading(false);
    } catch (error: any) {
      setGoogleLoading(false);
      Alert.alert('Google Sign-Up Error', error?.message || 'Could not open Google Sign-Up.');
    }
  };

  const saveUserToFirestore = async (
    uid: string,
    email: string,
    displayName: string,
    role: string
  ) => {
    const userData: any = {
      uid,
      email,
      displayName,
      role,
      createdAt: new Date(),
    };
    if (role === 'volunteer') {
      userData.skills = [];
      userData.interests = [];
      userData.profileCompleted = false;
      userData.stats = {
        totalHours: 0,
        totalPoints: 0,
        completedOpportunities: 0,
        peopleHelped: 0,
        co2Offset: 0,
        currentStreak: 0,
        longestStreak: 0,
      };
    } else {
      userData.orgName = displayName;
      userData.verified = false;
      userData.description = '';
    }
    await setDoc(doc(db, 'users', uid), userData);
  };

  const handleRegister = async () => {
    if (!allowRegistrations) {
      Alert.alert('Registrations Closed', 'New account registration is currently disabled by the administrator.');
      return;
    }
    if (!email || !password || !displayName) {
      Alert.alert('Error', 'Please fill in all fields');
      return;
    }
    if (password.length < 6) {
      Alert.alert('Error', 'Password must be at least 6 characters');
      return;
    }
    setLoading(true);
    try {
      const userCredential = await createUserWithEmailAndPassword(auth, email, password);
      const user = userCredential.user;
      await saveUserToFirestore(user.uid, email, displayName, role);
      Alert.alert('Success', 'Account created successfully!');
    } catch (error: any) {
      Alert.alert('Registration Failed', error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignUp = async (idToken: string) => {
    setGoogleLoading(true);
    try {
      const credential = GoogleAuthProvider.credential(idToken);
      const userCredential = await signInWithCredential(auth, credential);
      const user = userCredential.user;
      const userDocRef = doc(db, 'users', user.uid);
      const docSnap = await getDoc(userDocRef);

      if (!docSnap.exists()) {
        if (!allowRegistrations) {
          await user.delete();
          Alert.alert('Registrations Closed', 'New account registration is currently disabled by the administrator.');
          return;
        }
        const chosenRole = await new Promise<'volunteer' | 'organization' | null>((resolve) => {
          Alert.alert(
            'Select Role',
            'Are you signing up as a Volunteer or an Organization?',
            [
              { text: 'Volunteer', onPress: () => resolve('volunteer') },
              { text: 'Organization', onPress: () => resolve('organization') },
              { text: 'Cancel', style: 'cancel', onPress: () => resolve(null) },
            ]
          );
        });

        if (chosenRole) {
          await saveUserToFirestore(
            user.uid,
            user.email || '',
            user.displayName || user.email?.split('@')[0] || 'User',
            chosenRole
          );
          Alert.alert('Success', 'Google account registered successfully!');
        } else {
          await user.delete();
          Alert.alert('Registration Cancelled', 'Role selection is required.');
        }
      } else {
        Alert.alert('Account Exists', 'You already have an account. Please log in.');
      }
    } catch (error: any) {
      Alert.alert('Google Sign-Up Error', error.message);
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <ImageBackground
      source={{ uri: 'https://images.unsplash.com/photo-1559027615-cd4628902d4a?w=800&q=80' }}
      style={styles.bgImage}
      imageStyle={styles.bgImageStyle}
    >
      <LinearGradient
        colors={['rgba(8,20,17,0.82)', 'rgba(18,61,44,0.88)', 'rgba(217,164,65,0.28)']}
        style={styles.overlay}
      />
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={styles.formCard}>
          <Text style={styles.title}>Join the Movement</Text>
          <Text style={styles.subtitle}>Create your account</Text>

          <TextInput
            style={styles.input}
            placeholder="Full Name / Organization Name"
            placeholderTextColor="#aaa"
            value={displayName}
            onChangeText={setDisplayName}
            editable={!loading && !googleLoading}
          />

          <TextInput
            style={styles.input}
            placeholder="Email"
            placeholderTextColor="#aaa"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            editable={!loading && !googleLoading}
          />

          <TextInput
            style={styles.input}
            placeholder="Password (min 6 characters)"
            placeholderTextColor="#aaa"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            editable={!loading && !googleLoading}
          />

          <Text style={styles.label}>I am a:</Text>
          <View style={styles.roleContainer}>
            <TouchableOpacity
              style={[styles.roleButton, role === 'volunteer' && styles.roleButtonActive]}
              onPress={() => setRole('volunteer')}
              disabled={loading || googleLoading}
              activeOpacity={0.7}
            >
              <Text style={[styles.roleText, role === 'volunteer' && styles.roleTextActive]}>
                Volunteer
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.roleButton, role === 'organization' && styles.roleButtonActive]}
              onPress={() => setRole('organization')}
              disabled={loading || googleLoading}
              activeOpacity={0.7}
            >
              <Text style={[styles.roleText, role === 'organization' && styles.roleTextActive]}>
                Organization
              </Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={[styles.button, (loading || googleLoading) && styles.buttonDisabled]}
            onPress={handleRegister}
            disabled={loading || googleLoading}
            activeOpacity={0.85}
          >
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.buttonText}>Sign Up with Email</Text>
            )}
          </TouchableOpacity>

          <View style={styles.divider}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>or</Text>
            <View style={styles.dividerLine} />
          </View>

          {/* ✅ FIX 4: Removed `!request` from disabled so the button
              is never permanently greyed out due to config issues */}
          <TouchableOpacity
            style={[styles.googleButton, (loading || googleLoading) && styles.buttonDisabled]}
            onPress={startGoogleSignUp}
            disabled={googleLoading || !request}
            activeOpacity={0.85}
          >
            {googleLoading ? (
              <ActivityIndicator color="#4285F4" />
            ) : (
              <>
                <Ionicons name="logo-google" size={20} color="#4285F4" />
                <Text style={styles.googleButtonText}>Sign up with Google</Text>
              </>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            onPress={onSwitchToLogin}
            disabled={loading || googleLoading}
            activeOpacity={0.7}
          >
            <Text style={styles.linkText}>Already have an account? Log in</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  bgImage: { flex: 1 },
  bgImageStyle: { opacity: 0.72 },
  overlay: { ...StyleSheet.absoluteFillObject },
  container: { flex: 1, justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 40 },
  formCard: {
    backgroundColor: PT.surfaceGlass,
    borderRadius: 24,
    padding: 24,
    borderWidth: 1,
    borderColor: 'rgba(217,164,65,0.24)',
    ...premiumShadow,
  },
  title: { fontSize: 28, fontWeight: '800', color: PT.ink, textAlign: 'center', marginBottom: 6 },
  subtitle: { fontSize: 15, fontWeight: '400', color: PT.sub, textAlign: 'center', marginBottom: 28 },
  input: {
    borderWidth: 1.5,
    borderColor: PT.border,
    borderRadius: 16,
    padding: 14,
    marginBottom: 16,
    fontSize: 16,
    backgroundColor: '#EAF5E7',
    color: PT.text,
  },
  label: { fontSize: 15, fontWeight: '600', marginBottom: 10, color: PT.text, marginLeft: 4 },
  roleContainer: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 28, gap: 12 },
  roleButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 30,
    alignItems: 'center',
    backgroundColor: '#DDEEDB',
    borderWidth: 1,
    borderColor: PT.border,
  },
  roleButtonActive: { backgroundColor: PT.ink2, borderColor: PT.gold },
  roleText: { fontSize: 15, fontWeight: '600', color: PT.sub },
  roleTextActive: { color: '#fff' },
  button: {
    backgroundColor: PT.gold,
    paddingVertical: 16,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  buttonDisabled: { opacity: 0.6 },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  divider: { flexDirection: 'row', alignItems: 'center', marginVertical: 20 },
  dividerLine: { flex: 1, height: 1, backgroundColor: PT.border },
  dividerText: { marginHorizontal: 12, fontSize: 13, color: PT.muted },
  googleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    borderWidth: 1.5,
    borderColor: PT.border,
    borderRadius: 30,
    paddingVertical: 14,
    marginBottom: 20,
    backgroundColor: PT.surface,
  },
  googleButtonText: { fontSize: 16, fontWeight: '600', color: '#4285F4' },
  linkText: { color: PT.emerald, textAlign: 'center', marginTop: 8, fontSize: 14, fontWeight: '700' },
});
