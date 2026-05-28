// screens/ProfileScreen.tsx
import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  TextInput,
  Platform,
  Image,
  Modal,
  RefreshControl,
  FlatList,
  Dimensions,
  StatusBar,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system'; // ✅ for Base64 conversion
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import * as Location from 'expo-location';
import { doc, getDoc, updateDoc, collection, query, where, getDocs, orderBy } from 'firebase/firestore';
import { signOut, updateProfile, sendEmailVerification, reload } from 'firebase/auth';
import { auth, db } from '../firebaseConfig';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import CertificateScreen from './CertificateScreen';
import ImpactMapScreen from './ImpactMapScreen';
import EventOccurrencesScreen from './EventOccurrencesScreen';
import PulseMapScreen from './PulseMapScreen';
import ReferenceLettersScreen from './ReferenceLettersScreen';
import { encodeGeohash } from '../utils/geohash';
import CVBuilderScreen from './CVBuilderScreen';
import { premiumTheme as PT } from '../utils/theme';
import { fetchAiText } from '../utils/aiText';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

// ==================== Deduplicated Skills & Interests ====================
const SKILL_OPTIONS = [
  'Teaching', 'Mentoring', 'Coding', 'Design', 'Writing',
  'Cooking', 'Driving', 'Event Planning', 'Fundraising',
  'Gardening', 'Construction', 'Healthcare', 'Counseling',
  'Translation', 'Photography', 'Social Media', 'Public Speaking',
  'First Aid', 'Sign Language', 'Data Entry', 'Web Development',
  'Cleaning', 'Environmental Conservation', 'Recycling', 'Tree Planting',
  'Water Conservation', 'Animal Care', 'Disaster Response', 'Carpentry',
  'Painting', 'Plumbing', 'Electrical Work', 'Music', 'Dance',
  'Theatre', 'Sports Coaching', 'Legal Advice', 'Financial Literacy',
  'Admin Support', 'Logistics', 'Graphic Design',
  'Video Editing', 'Content Creation', 'Marketing', 'Data Analysis',
  'Project Management', 'Community Outreach', 'Elderly Care', 'Childcare',
  'Tutoring', 'Language Teaching', 'IT Support', 'Renewable Energy',
  'Sustainable Farming', 'Waste Management', 'Street Cleaning',
  'River Cleanup', 'Beach Cleanup', 'Tree Pruning', 'Composting',
  'Bicycle Repair', 'Sewing', 'Knitting', 'Pottery', 'Storytelling',
  'Mediation', 'Conflict Resolution', 'Disability Assistance',
  'Mental Health Support', 'Nutrition Advice', 'Fitness Training',
  'Yoga Instruction', 'Meditation Guidance', 'Handicrafts',
  'Jewelry Making', 'Soap Making', 'Candle Making', 'Baking',
  'Food Preservation', 'Urban Gardening', 'Aquaponics',
  'Hydroponics', 'Permaculture', 'Seed Saving', 'Beekeeping',
  'Veterinary Assistance', 'Pet Grooming', 'Dog Walking',
  'House Painting', 'Furniture Assembly', 'Home Repairs',
  'Computer Repair', 'Smartphone Assistance', 'Social Media Management',
  'Podcast Production', 'Blogging', 'Journalism',
  'Grant Writing', 'Policy Analysis', 'Human Resources',
  'Volunteer Coordination', 'Disability Transport', 'Sign Writing',
  'Research',
];

const INTEREST_OPTIONS = [
  'Education', 'Environment', 'Health', 'Animal Welfare',
  'Community Development', 'Arts & Culture', 'Elderly Care',
  'Youth Programs', 'Disaster Relief', 'Hunger & Food Security',
  'Mental Health', 'Disability Support', 'Women Empowerment',
  'LGBTQ+ Support', 'Refugee Support', 'Homelessness',
  'Environmental Conservation', 'Recycling & Waste Management',
  'Climate Action', 'Water & Sanitation', 'Urban Farming',
  'Literacy', 'STEM Education', 'Sports Development',
  'Peace Building', 'Human Rights', 'Digital Inclusion',
];

const GENDER_OPTIONS    = ['Male', 'Female', 'Non-binary', 'Prefer not to say'];
const EDUCATION_LEVELS  = ["High School", "Some College", "Associate Degree", "Bachelor's Degree", "Master's Degree", "Doctorate", "Trade School", "Other"];
const EMPLOYMENT_STATUS = ['Student', 'Employed Full-Time', 'Employed Part-Time', 'Self-Employed', 'Unemployed', 'Retired', 'Other'];

// ==================== Achievements ====================
interface Achievement {
  id: string;
  name: string;
  icon: string;
  description: string;
  condition: (stats: any) => boolean;
  points: number;
}

const ACHIEVEMENT_LIST: Achievement[] = [
  { id: 'first_step',   name: 'First Step',       icon: '👣', description: 'Complete 1 event',                 condition: (s) => s.totalEvents >= 1,   points: 50  },
  { id: 'regular',      name: 'Regular Volunteer', icon: '🌟', description: 'Complete 5 events',                condition: (s) => s.totalEvents >= 5,   points: 150 },
  { id: 'impact_maker', name: 'Impact Maker',      icon: '💪', description: 'Reach 50 hours',                   condition: (s) => s.totalHours  >= 50,  points: 400 },
  { id: 'dedicated',    name: 'Dedicated Hero',    icon: '🦸', description: 'Complete 10 events',               condition: (s) => s.totalEvents >= 10,  points: 700 },
  { id: 'week_warrior', name: 'Week Warrior',      icon: '📅', description: '7 day streak',                     condition: (s) => s.currentStreak >= 7, points: 300 },
  { id: 'people_helper',name: 'People Helper',     icon: '❤️', description: 'Help 100 people',                  condition: (s) => s.peopleHelped >= 100, points: 500 },
  { id: 'eco_warrior',  name: 'Eco Warrior',       icon: '🌍', description: 'Offset 100 kg CO₂',               condition: (s) => s.co2Offset >= 100,   points: 600 },
  { id: 'champion',     name: 'Champion',          icon: '🏆', description: 'Earn 5000 points',                 condition: (s) => s.totalPoints >= 5000, points: 1000 },
];

const getAchievements = (stats: any): { earned: Achievement[]; locked: Achievement[] } => {
  const earned: Achievement[] = [];
  const locked: Achievement[] = [];
  ACHIEVEMENT_LIST.forEach(ach => (ach.condition(stats) ? earned : locked).push(ach));
  return { earned, locked };
};

// ==================== Colour Palette ====================
const C = {
  primary:   PT.ink,
  mid:       PT.forest,
  light:     PT.emerald,
  accent:    PT.gold,
  accentSoft:PT.goldSoft,
  blue:      PT.sapphire,
  blueSoft:  PT.sapphireSoft,
  orange:    '#B98222',
  orangeSoft:PT.goldSoft,
  purple:    PT.violet,
  purpleSoft:PT.violetSoft,
  red:       PT.coral,
  redSoft:   PT.coralSoft,
  teal:      PT.teal,
  tealSoft:  PT.tealSoft,
  white:     PT.white,
  surface:   PT.surfaceGlass,
  bg:        PT.canvas,
  card:      PT.surface,
  text:      PT.text,
  sub:       PT.sub,
  muted:     PT.muted,
};

// ==================== Helper: Weekly streak calculation ====================
function getStartOfWeek(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  const day = d.getDay(); // 0 = Sunday
  d.setDate(d.getDate() - day);
  return d;
}

async function calculateWeeklyStreak(userId: string): Promise<{ currentWeekStreak: number; longestWeekStreak: number; weeklyActivity: Record<string, boolean> }> {
  const logsQuery = query(
    collection(db, 'activityLogs'),
    where('userId', '==', userId),
    where('type', 'in', ['checkin', 'attended']),
    orderBy('timestamp', 'desc')
  );
  const snap = await getDocs(logsQuery);
  
  const weeksSet = new Set<string>();
  snap.forEach(doc => {
    const ts = doc.data().timestamp?.toDate();
    if (!ts) return;
    const startOfWeek = getStartOfWeek(ts);
    const weekKey = `${startOfWeek.getFullYear()}-${startOfWeek.getMonth() + 1}-${startOfWeek.getDate()}`;
    weeksSet.add(weekKey);
  });
  
  const weeks = Array.from(weeksSet).sort().reverse();
  if (weeks.length === 0) return { currentWeekStreak: 0, longestWeekStreak: 0, weeklyActivity: {} };
  
  // Current streak from today backwards
  let current = 0;
  const today = new Date();
  let cursor = getStartOfWeek(today);
  const thisWeekKey = `${cursor.getFullYear()}-${cursor.getMonth() + 1}-${cursor.getDate()}`;
  let expectedKey = thisWeekKey;
  
  while (weeks.includes(expectedKey)) {
    current++;
    cursor.setDate(cursor.getDate() - 7);
    expectedKey = `${cursor.getFullYear()}-${cursor.getMonth() + 1}-${cursor.getDate()}`;
  }
  
  // Longest streak (consecutive weeks)
  let longest = 1;
  let streak = 1;
  for (let i = 1; i < weeks.length; i++) {
    const prev = new Date(weeks[i-1]);
    const curr = new Date(weeks[i]);
    const diffWeeks = Math.round((prev.getTime() - curr.getTime()) / (7 * 24 * 60 * 60 * 1000));
    if (diffWeeks === 1) {
      streak++;
      longest = Math.max(longest, streak);
    } else {
      streak = 1;
    }
  }
  
  return { currentWeekStreak: current, longestWeekStreak: longest, weeklyActivity: Object.fromEntries(weeks.map(w => [w, true])) };
}

// ==================== Map Location Picker Component (with Nominatim fallback) ====================
interface PickedLocation {
  latitude: number;
  longitude: number;
  address: string;
  city: string;
  province: string;
}

function MapLocationPicker({ visible, onClose, onConfirm, initialRegion }: any) {
  const [region, setRegion] = useState({
    latitude: initialRegion?.latitude ?? -29.8587,
    longitude: initialRegion?.longitude ?? 31.0218,
    latitudeDelta: 0.05,
    longitudeDelta: 0.05,
  });
  const [markerCoord, setMarkerCoord] = useState({
    latitude: initialRegion?.latitude ?? -29.8587,
    longitude: initialRegion?.longitude ?? 31.0218,
  });
  const [resolvedAddress, setResolvedAddress] = useState('Tap the map or search for a place');
  const [loadingGeo, setLoadingGeo] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);

  const reverseGeocode = useCallback(async (lat: number, lng: number) => {
    setLoadingGeo(true);
    try {
      const results = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng });
      if (results.length > 0) {
        const r = results[0];
        const street = [r.streetNumber, r.street].filter(Boolean).join(' ');
        const city = r.city || r.subregion || '';
        const province = r.region || '';
        const display = [street, city, province].filter(Boolean).join(', ') || 'Selected location';
        setResolvedAddress(display);
        return { street, city, province };
      }
    } catch {
      setResolvedAddress('Could not resolve address');
    } finally {
      setLoadingGeo(false);
    }
    return { street: '', city: '', province: '' };
  }, []);

  // 🔧 IMPROVED SEARCH WITH NOMINATIM FALLBACK
  const handleSearch = async () => {
    if (!searchQuery.trim()) {
      Alert.alert('Enter a location', 'Please type a place name or address.');
      return;
    }
    setSearching(true);
    try {
      let geocodeResults = await Location.geocodeAsync(searchQuery.trim());
      
      if (!geocodeResults || geocodeResults.length === 0) {
        const response = await fetch(
          `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(searchQuery.trim())}&format=json&limit=1`
        );
        const data = await response.json();
        if (data.length > 0) {
          geocodeResults = [{ latitude: parseFloat(data[0].lat), longitude: parseFloat(data[0].lon) }];
        }
      }

      if (geocodeResults && geocodeResults.length > 0) {
        const { latitude, longitude } = geocodeResults[0];
        setMarkerCoord({ latitude, longitude });
        setRegion(prev => ({ ...prev, latitude, longitude, latitudeDelta: 0.01, longitudeDelta: 0.01 }));
        await reverseGeocode(latitude, longitude);
      } else {
        Alert.alert('No results', 'No location found for the given search.');
      }
    } catch {
      // fallback to Nominatim if device geocoder throws
      try {
        const response = await fetch(
          `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(searchQuery.trim())}&format=json&limit=1`
        );
        const data = await response.json();
        if (data.length > 0) {
          const { lat, lon } = data[0];
          const latitude = parseFloat(lat);
          const longitude = parseFloat(lon);
          setMarkerCoord({ latitude, longitude });
          setRegion(prev => ({ ...prev, latitude, longitude, latitudeDelta: 0.01, longitudeDelta: 0.01 }));
          await reverseGeocode(latitude, longitude);
        } else {
          Alert.alert('Search failed', 'Could not search for the location. Check your internet connection.');
        }
      } catch {
        Alert.alert('Search failed', 'Could not search for the location. Check your internet connection.');
      }
    } finally {
      setSearching(false);
    }
  };

  const handleMapPress = async (e: any) => {
    const { latitude, longitude } = e.nativeEvent.coordinate;
    setMarkerCoord({ latitude, longitude });
    await reverseGeocode(latitude, longitude);
  };

  const handleMyLocation = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Denied', 'Location permission is required.');
        return;
      }
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const { latitude, longitude } = loc.coords;
      setMarkerCoord({ latitude, longitude });
      setRegion(r => ({ ...r, latitude, longitude, latitudeDelta: 0.01, longitudeDelta: 0.01 }));
      await reverseGeocode(latitude, longitude);
    } catch {
      Alert.alert('Error', 'Could not get your current location.');
    }
  };

  const handleConfirm = async () => {
    const { latitude, longitude } = markerCoord;
    setLoadingGeo(true);
    try {
      const geo = await reverseGeocode(latitude, longitude);
      onConfirm({
        latitude,
        longitude,
        address: geo.street,
        city: geo.city,
        province: geo.province,
      });
    } catch {
      onConfirm({ latitude, longitude, address: '', city: '', province: '' });
    } finally {
      setLoadingGeo(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <StatusBar barStyle="light-content" />
      <View style={mapStyles.container}>
        <LinearGradient colors={['#081411', '#1F7A4D']} style={mapStyles.header}>
          <TouchableOpacity onPress={onClose} style={mapStyles.headerBack}>
            <Ionicons name="arrow-back" size={24} color="#fff" />
          </TouchableOpacity>
          <View style={mapStyles.headerCenter}>
            <Text style={mapStyles.headerTitle}>Pin Location</Text>
          </View>
          <TouchableOpacity style={mapStyles.myLocationBtn} onPress={handleMyLocation}>
            <Ionicons name="locate" size={22} color="#fff" />
          </TouchableOpacity>
        </LinearGradient>

        <View style={mapStyles.searchRow}>
          <TextInput
            style={mapStyles.searchInput}
            placeholder="Search for a place or address"
            placeholderTextColor="#888"
            value={searchQuery}
            onChangeText={setSearchQuery}
            returnKeyType="search"
            onSubmitEditing={handleSearch}
          />
          <TouchableOpacity style={mapStyles.searchBtn} onPress={handleSearch} disabled={searching}>
            {searching ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Ionicons name="search" size={20} color="#fff" />
            )}
          </TouchableOpacity>
        </View>

        <MapView
          style={mapStyles.map}
          provider={PROVIDER_GOOGLE}
          region={region}
          onRegionChangeComplete={setRegion}
          onPress={handleMapPress}
          showsUserLocation
          showsMyLocationButton={false}
        >
          <Marker
            coordinate={markerCoord}
            draggable
            onDragEnd={async (e) => {
              const { latitude, longitude } = e.nativeEvent.coordinate;
              setMarkerCoord({ latitude, longitude });
              await reverseGeocode(latitude, longitude);
            }}
          />
        </MapView>

        <View style={mapStyles.addressCard}>
          <View style={mapStyles.addressIconWrap}>
            <Ionicons name="location" size={20} color="#1F7A4D" />
          </View>
          <View style={mapStyles.addressTextWrap}>
            {loadingGeo ? (
              <ActivityIndicator size="small" color="#1F7A4D" />
            ) : (
              <Text style={mapStyles.addressText} numberOfLines={2}>{resolvedAddress}</Text>
            )}
            <Text style={mapStyles.addressHint}>Drag the pin to adjust precisely</Text>
          </View>
        </View>

        <TouchableOpacity style={mapStyles.confirmBtn} onPress={handleConfirm} disabled={loadingGeo}>
          <LinearGradient colors={['#1F7A4D', '#081411']} style={mapStyles.confirmGradient}>
            <Ionicons name="checkmark-circle" size={22} color="#fff" style={{ marginRight: 8 }} />
            <Text style={mapStyles.confirmText}>Confirm This Location</Text>
          </LinearGradient>
        </TouchableOpacity>
      </View>
    </Modal>
  );
}

// ==================== Main Profile Screen ====================
interface ProfileScreenProps {
  onClose: () => void;
}

export default function ProfileScreen({ onClose }: ProfileScreenProps) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [userData, setUserData] = useState<any>(null);
  const [profileImageBase64, setProfileImageBase64] = useState<string | null>(null); // ✅ store Base64
  const [verificationSent, setVerificationSent] = useState(false);

  const [displayName, setDisplayName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [bio, setBio] = useState('');
  const [gender, setGender] = useState('');
  const [birthDate, setBirthDate] = useState<Date | null>(null);
  const [education, setEducation] = useState('');
  const [employment, setEmployment] = useState('');
  const [city, setCity] = useState('');
  const [province, setProvince] = useState('');
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [selectedInterests, setSelectedInterests] = useState<string[]>([]);

  const [stats, setStats] = useState({
    totalHours: 0, totalEvents: 0, totalCauses: 0,
    activeApplications: 0, currentStreak: 0, longestStreak: 0,
    totalPoints: 0, peopleHelped: 0, co2Offset: 0,
  });

  const [endorsements, setEndorsements] = useState<Record<string, number>>({});
  const [aiProfessionalSummary, setAiProfessionalSummary] = useState<string | null>(null);
  const [loadingProfSummary, setLoadingProfSummary] = useState(false);

  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showGenderPicker, setShowGenderPicker] = useState(false);
  const [showEducationPicker, setShowEducationPicker] = useState(false);
  const [showEmploymentPicker, setShowEmploymentPicker] = useState(false);
  const [showSkillsPicker, setShowSkillsPicker] = useState(false);
  const [showInterestsPicker, setShowInterestsPicker] = useState(false);
  const [showCertificate, setShowCertificate] = useState(false);
  const [showImpactMap, setShowImpactMap] = useState(false);
  const [showSchedule, setShowSchedule] = useState(false);
  const [showAchievements, setShowAchievements] = useState(false);
  const [upcomingEvents, setUpcomingEvents] = useState<any[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(false);
  const [aiImpactSummary, setAiImpactSummary] = useState<string | null>(null);
  const [loadingSummary, setLoadingSummary] = useState(false);
  const [showPulseMap, setShowPulseMap] = useState(false);
  const [showRefLetters, setShowRefLetters] = useState(false);
  const [showCVBuilder, setShowCVBuilder] = useState(false);

  // Map location states
  const [address, setAddress] = useState('');
  const [pinnedCoords, setPinnedCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [mapVisible, setMapVisible] = useState(false);

  useEffect(() => {
    fetchUserProfile();
    fetchStats();
    fetchEndorsements();
    requestMediaLibraryPermission();
  }, []);

  // ── Permissions ──────────────────────────────────────────
  const requestMediaLibraryPermission = async () => {
    if (Platform.OS !== 'web') {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') Alert.alert('Permission Required', 'We need camera roll permissions to upload a profile picture.');
    }
  };

  // ── Fetching functions ───────────────────────────────────
  const fetchUserProfile = async () => {
    if (!auth.currentUser) return;
    try {
      const userDoc = await getDoc(doc(db, 'users', auth.currentUser.uid));
      if (userDoc.exists()) {
        const data = userDoc.data();
        setUserData(data);
        populateForm(data);
        // ✅ Load Base64 image if exists, else fallback to old URI or auth photoURL
        if (data.profileImageBase64) {
          setProfileImageBase64(data.profileImageBase64);
        } else if (data.profileImage) {
          // Old URI – will be replaced on next save
          setProfileImageBase64(null);
        } else if (auth.currentUser.photoURL) {
          setProfileImageBase64(null);
        }
      }
    } catch (error) {
      console.error('Error fetching profile:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const fetchStats = async () => {
    if (!auth.currentUser) return;
    try {
      const userDoc = await getDoc(doc(db, 'users', auth.currentUser.uid));
      const data = userDoc.data();
      
      // Get weekly streak from activityLogs
      const { currentWeekStreak, longestWeekStreak } = await calculateWeeklyStreak(auth.currentUser.uid);
      
      const appsQuery = query(
        collection(db, 'applications'),
        where('volunteerId', '==', auth.currentUser.uid),
        where('status', 'in', ['pending', 'approved'])
      );
      const appsSnapshot = await getDocs(appsQuery);
      
      setStats({
        totalHours:         data?.stats?.totalHours             || 0,
        totalEvents:        data?.stats?.completedOpportunities || 0,
        totalCauses:        data?.interests?.length             || 0,
        activeApplications: appsSnapshot.size,
        currentStreak:      currentWeekStreak,
        longestStreak:      longestWeekStreak,
        totalPoints:        data?.stats?.totalPoints            || 0,
        peopleHelped:       data?.stats?.peopleHelped           || 0,
        co2Offset:          data?.stats?.co2Offset              || 0,
      });
    } catch (error) {
      console.error('Error fetching stats:', error);
    }
  };

  const fetchEndorsements = async () => {
    if (!auth.currentUser) return;
    try {
      const snap = await getDocs(collection(db, 'users', auth.currentUser.uid, 'endorsements'));
      const counts: Record<string, number> = {};
      snap.forEach(doc => {
        const skill = doc.data().skill;
        counts[skill] = (counts[skill] || 0) + 1;
      });
      setEndorsements(counts);
    } catch (error) {
      console.error('Error fetching endorsements:', error);
    }
  };

  const populateForm = (data: any) => {
    setDisplayName(data.displayName        || '');
    setPhoneNumber(data.phoneNumber        || '');
    setBio(data.bio                        || '');
    setGender(data.gender                  || '');
    setBirthDate(data.birthDate ? new Date(data.birthDate) : null);
    setEducation(data.education            || '');
    setEmployment(data.employment          || '');
    setCity(data.location?.city            || '');
    setProvince(data.location?.province    || '');
    setAddress(data.location?.address      || '');
    if (data.location?.latitude && data.location?.longitude) {
      setPinnedCoords({ latitude: data.location.latitude, longitude: data.location.longitude });
    } else {
      setPinnedCoords(null);
    }
    setSelectedSkills([...new Set<string>(data.skills || [])]);
    setSelectedInterests([...new Set<string>(data.interests || [])]);
  };

  // ---- AI Summaries ----
  const localProfessionalSummary = () => {
    const endorsedSkills = Object.entries(endorsements)
      .map(([skill, count]) => `${skill} (${count})`)
      .join(', ');
    const skillText = endorsedSkills || selectedSkills.slice(0, 4).join(', ') || 'community service, reliability, and teamwork';
    return `${displayName || 'This volunteer'} demonstrates strong commitment through practical volunteering experience and a growing record of community impact. Their strengths include ${skillText}, supported by ${Math.round(stats.totalHours || 0)} volunteered hours and ${stats.totalEvents || 0} completed events.`;
  };

  const localImpactSummary = () => {
    return `${displayName || 'This volunteer'} has made a meaningful contribution by volunteering ${Math.round(stats.totalHours || 0)} hours, supporting ${stats.totalEvents || 0} events, and helping an estimated ${stats.peopleHelped || 0} people. Their continued service, impact points, and community involvement show steady progress toward a stronger, greener local community.`;
  };

  const generateProfessionalSummary = async () => {
    setLoadingProfSummary(true);
    try {
      const endorsedSkills = Object.entries(endorsements)
        .map(([skill, count]) => `${skill} (${count} endorsement${count > 1 ? 's' : ''})`)
        .join(', ');
      const prompt = `You are a professional career coach. Write a short, professional paragraph (2-3 sentences) highlighting the following volunteer's endorsed skills and experience. Use a positive and confident tone. Endorsed skills: ${endorsedSkills || 'None yet'}. Volunteer Name: ${displayName || 'Volunteer'}.`;
      const text = await fetchAiText(prompt);
      setAiProfessionalSummary(text);
    } catch (error: any) {
      setAiProfessionalSummary(localProfessionalSummary());
    } finally {
      setLoadingProfSummary(false);
    }
  };

  const generateImpactSummary = async () => {
    setLoadingSummary(true);
    try {
      const prompt = `You are a motivational assistant. Write a short, uplifting paragraph (2-3 sentences) summarizing the following volunteer's positive community impact. Include specific numbers where possible. Use a warm and encouraging tone. 
Stats:
- Hours volunteered: ${Math.round(stats.totalHours)}
- Events completed: ${stats.totalEvents}
- People helped: ${stats.peopleHelped}
- CO₂ offset: ${stats.co2Offset} kg
- Current streak: ${stats.currentStreak} weeks
- Total points: ${stats.totalPoints}
- Causes supported: ${stats.totalCauses}
Volunteer Name: ${displayName || 'Volunteer'}.`;
      const text = await fetchAiText(prompt);
      setAiImpactSummary(text);
    } catch (err: any) {
      setAiImpactSummary(localImpactSummary());
    } finally {
      setLoadingSummary(false);
    }
  };

  const fetchUpcomingEvents = async () => {
    if (!auth.currentUser) return;
    setLoadingEvents(true);
    try {
      const q = query(
        collection(db, 'applications'),
        where('volunteerId', '==', auth.currentUser.uid),
        where('status', 'in', ['approved', 'completed'])
      );
      const snap = await getDocs(q);
      const apps = snap.docs.map(d => d.data());
      const oppIds = apps.map(a => a.opportunityId).filter(Boolean);
      if (oppIds.length === 0) return;
      
      const uniqueIds = [...new Set(oppIds)];
      const now = new Date();
      const events: any[] = [];
      for (const oid of uniqueIds) {
        const oppSnap = await getDoc(doc(db, 'opportunities', oid));
        if (!oppSnap.exists()) continue;
        const opp = oppSnap.data();
        if (opp.endDateTime && opp.endDateTime.toDate() > now) {
          events.push({ id: oid, ...opp });
        }
      }
      events.sort((a, b) => a.startDateTime.seconds - b.startDateTime.seconds);
      setUpcomingEvents(events);
    } catch (err) {
      console.warn('Error loading upcoming events', err);
    } finally {
      setLoadingEvents(false);
    }
  };

  // Profile completeness, save, etc.
  const calculateProfileCompleteness = (): number => {
    const fields = [
      { value: displayName,             weight: 10 },
      { value: phoneNumber,             weight: 10 },
      { value: bio,                     weight:  5 },
      { value: gender,                  weight: 10 },
      { value: birthDate,               weight: 10 },
      { value: city,                    weight: 10 },
      { value: province,                weight: 10 },
      { value: selectedSkills.length    > 0, weight: 15 },
      { value: selectedInterests.length > 0, weight: 15 },
      { value: profileImageBase64,      weight:  5 },
    ];
    const total  = fields.reduce((acc, f) => acc + f.weight, 0);
    const filled = fields.filter(f => !!f.value).reduce((acc, f) => acc + f.weight, 0);
    return Math.round((filled / total) * 100);
  };

  const handleMapConfirm = (loc: PickedLocation) => {
    setAddress(loc.address);
    setCity(loc.city);
    setProvince(loc.province);
    setPinnedCoords({ latitude: loc.latitude, longitude: loc.longitude });
    setMapVisible(false);
  };

  // ✅ Convert image to Base64 and compress
  const convertImageToBase64 = async (uri: string): Promise<string | null> => {
    try {
      const base64 = await FileSystem.readAsStringAsync(uri, {
        encoding: 'base64',
      });
      // Compress quality by reducing size? Base64 already includes compression originally.
      // We'll keep as is; images are already compressed by ImagePicker (quality 0.8)
      return base64;
    } catch (error) {
      console.error('Error converting image to Base64:', error);
      return null;
    }
  };

  const normalizePickedImageBase64 = async (asset: ImagePicker.ImagePickerAsset): Promise<string | null> => {
    if (asset.base64) return asset.base64;
    if (!asset.uri) return null;
    return convertImageToBase64(asset.uri);
  };

  const handleSave = async () => {
    if (!auth.currentUser) return;
    setSaving(true);
    try {
      const updateData: any = {
        displayName: displayName.trim(), phoneNumber: phoneNumber.trim(),
        bio: bio.trim(), gender, birthDate: birthDate?.toISOString(),
        education, employment,
        location: {
          city: city.trim(),
          province: province.trim(),
          address: address.trim() || null,
          ...(pinnedCoords && { latitude: pinnedCoords.latitude, longitude: pinnedCoords.longitude }),
        },
        skills: selectedSkills, interests: selectedInterests, updatedAt: new Date(),
      };

      // ✅ Add geohash for emergency alerts
      if (pinnedCoords && pinnedCoords.latitude && pinnedCoords.longitude) {
        const geohash = encodeGeohash(pinnedCoords.latitude, pinnedCoords.longitude, 5);
        updateData.location.geohash = geohash;
      }

      // ✅ Store Base64 instead of local URI
      if (profileImageBase64) {
        updateData.profileImageBase64 = profileImageBase64;
        // Remove old field if exists
        if (updateData.profileImage) delete updateData.profileImage;
      } else {
        // If user cleared image, delete both fields
        updateData.profileImageBase64 = null;
        updateData.profileImage = null;
      }

      await updateDoc(doc(db, 'users', auth.currentUser.uid), updateData);
      if (displayName.trim()) await updateProfile(auth.currentUser, { displayName: displayName.trim() });
      Alert.alert('Success', 'Profile updated successfully!');
      setEditMode(false);
      fetchUserProfile();
    } catch (error: any) {
      Alert.alert('Error', error.message);
    } finally {
      setSaving(false);
    }
  };

  const handleSendVerification = async () => {
    if (!auth.currentUser || auth.currentUser.emailVerified) return;
    try {
      await sendEmailVerification(auth.currentUser);
      setVerificationSent(true);
      Alert.alert('Verification Email Sent', 'Please check your inbox and click the verification link.');
    } catch (error: any) { Alert.alert('Error', error.message); }
  };

  const handleCheckVerification = async () => {
    if (!auth.currentUser) return;
    try {
      await reload(auth.currentUser);
      if (auth.currentUser.emailVerified) {
        Alert.alert('Success', 'Your email has been verified!');
        fetchUserProfile();
      } else {
        Alert.alert('Not Verified', 'Your email is not verified yet.');
      }
    } catch (error: any) { Alert.alert('Error', error.message); }
  };

  // ✅ Updated pickImage with Base64 conversion
  const pickImage = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.45, // lower quality to reduce Base64 size
        base64: true,
      });
      if (!result.canceled && result.assets[0].uri) {
        const base64String = await normalizePickedImageBase64(result.assets[0]);
        if (base64String) {
          setProfileImageBase64(base64String);
        } else {
          Alert.alert('Error', 'Could not process image. Please try another one.');
        }
      }
    } catch (error) {
      Alert.alert('Error', 'Failed to pick image');
    }
  };

  const onRefresh = () => { setRefreshing(true); fetchUserProfile(); fetchStats(); fetchEndorsements(); };

  const completeness = calculateProfileCompleteness();
  const level = Math.floor(stats.totalPoints / 1000) + 1;
  const nextLevelPoints = (level * 1000) - stats.totalPoints;
  const { earned: earnedAchievements, locked: lockedAchievements } = getAchievements(stats);

  // ✅ Helper to get image source (Base64 or auth photoURL)
  const getImageSource = () => {
    if (profileImageBase64) {
      return { uri: `data:image/jpeg;base64,${profileImageBase64}` };
    }
    if (auth.currentUser?.photoURL) {
      return { uri: auth.currentUser.photoURL };
    }
    return null;
  };

  if (loading) {
    return (
      <View style={s.center}>
        <ActivityIndicator size="large" color={C.mid} />
      </View>
    );
  }

  // ─────────────────────────────────────────────────────────────────────────
  //  RENDER
  // ─────────────────────────────────────────────────────────────────────────
  return (
    <LinearGradient
      colors={['#0A3D1F', '#081411', '#1F7A4D', '#1F7A4D', '#D9A441']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{ flex: 1 }}
    >
      <ScrollView
        style={s.container}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[C.mid]} tintColor={C.mid} />}
        showsVerticalScrollIndicator={false}
      >
        {/* ─── Gradient Header ──────────────────────────────────────────── */}
        <LinearGradient
          colors={[C.primary, C.mid, C.light]}
          style={s.header}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
        >
          <TouchableOpacity onPress={onClose} style={s.backButton}>
            <View style={s.headerIconCircle}>
              <Ionicons name="arrow-back" size={20} color={C.mid} />
            </View>
          </TouchableOpacity>
          <Text style={s.headerTitle}>My Profile</Text>
          <TouchableOpacity onPress={() => setEditMode(!editMode)} style={s.editBtn}>
            <Text style={s.editBtnText}>{editMode ? 'Cancel' : 'Edit'}</Text>
          </TouchableOpacity>
        </LinearGradient>

        {/* ─── Avatar Card ──────────────────────────────────────────────── */}
        <View style={s.avatarCard}>
          <TouchableOpacity onPress={editMode ? pickImage : undefined} disabled={!editMode} style={s.avatarWrapper}>
            {(() => {
  const imageSource = getImageSource();
  return imageSource ? (
    <Image source={imageSource} style={s.avatar} />
  ) : (
    <LinearGradient colors={[C.mid, C.primary]} style={s.avatarPlaceholder}>
      <Text style={s.avatarInitial}>{displayName?.charAt(0)?.toUpperCase() || '?'}</Text>
    </LinearGradient>
  );
})()}
            {editMode && (
              <View style={s.editAvatarBadge}>
                <Ionicons name="camera" size={14} color={C.white} />
              </View>
            )}
          </TouchableOpacity>

          <Text style={s.nameText}>{displayName || 'Your Name'}</Text>

          <View style={s.locationRow}>
            <Ionicons name="location-outline" size={14} color={C.mid} />
            <Text style={s.locationText}>{city || 'Add city'}{province ? `, ${province}` : ''}</Text>
          </View>

          <View style={s.badgeRow}>
            {level >= 4 && (
              <LinearGradient colors={['#FFD700', '#FFA000']} style={s.levelBadge}>
                <Ionicons name="star" size={12} color={C.white} />
                <Text style={s.levelBadgeText}>Gold Volunteer</Text>
              </LinearGradient>
            )}
            {stats.currentStreak >= 5 && (
              <View style={s.streakBadgeSmall}>
                <Text style={s.streakBadgeText}>🔥 {stats.currentStreak}‑week streak</Text>
              </View>
            )}
          </View>
        </View>

        {/* ─── Stats Row ────────────────────────────────────────────────── */}
        <View style={s.statsRow}>
          {[
            { icon: 'time-outline',         color: C.mid,    label: 'Hours',  value: Math.round(stats.totalHours),         bg: '#EEF6EF' },
            { icon: 'calendar-outline',      color: C.blue,   label: 'Events', value: stats.totalEvents,        bg: C.blueSoft },
            { icon: 'heart-outline',         color: C.orange, label: 'Causes', value: stats.totalCauses,        bg: C.orangeSoft },
            { icon: 'document-text-outline', color: '#6A1B9A',label: 'Active', value: stats.activeApplications, bg: C.purpleSoft },
          ].map((item, idx) => (
            <View key={idx} style={[s.statCard, { backgroundColor: item.bg }]}>
              <Ionicons name={item.icon as any} size={22} color={item.color} />
              <Text style={[s.statValue, { color: item.color }]}>{item.value}</Text>
              <Text style={s.statLabel}>{item.label}</Text>
            </View>
          ))}
        </View>

        {/* ─── Level Card ───────────────────────────────────────────────── */}
        <View style={s.card}>
          <View style={s.cardRowBetween}>
            <View style={s.levelLabelRow}>
              <View style={s.levelBadgeCircle}>
                <Text style={s.levelNumber}>{level}</Text>
              </View>
              <View>
                <Text style={s.levelTitle}>Level {level}</Text>
                <Text style={s.levelSub}>{nextLevelPoints} pts to next level</Text>
              </View>
            </View>
            <Text style={s.pointsText}>{stats.totalPoints} pts</Text>
          </View>
          <View style={s.progressTrack}>
            <LinearGradient
              colors={[C.light, C.primary]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={[s.progressFill, { width: `${Math.min(((stats.totalPoints % 1000) / 1000) * 100, 100)}%` }]}
            />
          </View>
        </View>

        {/* ─── Weekly Streak Card (updated) ─────────────────────────────── */}
        <View style={s.card}>
          <View style={s.cardRowBetween}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={s.flameCircle}>
                <Ionicons name="flame" size={22} color="#FF6D00" />
              </View>
              <View style={{ marginLeft: 12 }}>
                <Text style={s.streakValue}>{stats.currentStreak} week streak 🔥</Text>
                <Text style={s.streakBest}>Personal best: {stats.longestStreak} weeks</Text>
              </View>
            </View>
          </View>

          {/* Milestone messages */}
          {stats.currentStreak === 2 && (
            <View style={s.milestoneCard}>
              <Text style={s.milestoneText}>🎉 Steady Helper! Keep going for 5 weeks.</Text>
            </View>
          )}
          {stats.currentStreak === 5 && (
            <View style={s.milestoneCard}>
              <Text style={s.milestoneText}>🏆 Dedicated Volunteer! Amazing consistency.</Text>
            </View>
          )}
          {stats.currentStreak === 10 && (
            <View style={s.milestoneCard}>
              <Text style={s.milestoneText}>🌟 Community Hero! You're unstoppable.</Text>
            </View>
          )}
          {stats.currentStreak >= 20 && (
            <View style={s.milestoneCard}>
              <Text style={s.milestoneText}>👑 Legendary Volunteer! You're a true inspiration.</Text>
            </View>
          )}

          {/* Next milestone hint */}
          {stats.currentStreak < 2 && (
            <Text style={s.nextMilestone}>Next milestone: 2 weeks</Text>
          )}
          {stats.currentStreak >= 2 && stats.currentStreak < 5 && (
            <Text style={s.nextMilestone}>Next milestone: 5 weeks</Text>
          )}
          {stats.currentStreak >= 5 && stats.currentStreak < 10 && (
            <Text style={s.nextMilestone}>Next milestone: 10 weeks</Text>
          )}
          {stats.currentStreak >= 10 && stats.currentStreak < 20 && (
            <Text style={s.nextMilestone}>Next milestone: 20 weeks</Text>
          )}
        </View>

        {/* ─── Impact Section ───────────────────────────────────────────── */}
        <View style={s.card}>
          <Text style={s.cardTitle}>Your Impact</Text>
          <Text style={s.cardSub}>Volunteer contributions at a glance</Text>
          {[
            { label: 'Hours Volunteered', emoji: '⏱️', value: Math.round(stats.totalHours),   max: 200,  unit: 'hrs',    color: C.mid  },
            { label: 'People Helped',     emoji: '👥', value: stats.peopleHelped, max: 500,  unit: 'people', color: C.blue },
            { label: 'CO₂ Offset',        emoji: '🌱', value: stats.co2Offset,    max: 1000, unit: 'kg',     color: C.teal },
            { label: 'Impact Score',      emoji: '⭐', value: stats.totalPoints,  max: 5000, unit: 'pts',    color: C.orange },
          ].map((item, idx) => {
            const pct = Math.min(Math.round((item.value / item.max) * 100), 100);
            return (
              <View key={idx} style={s.impactRow}>
                <View style={s.impactRowTop}>
                  <Text style={s.impactEmoji}>{item.emoji}</Text>
                  <Text style={s.impactLabel}>{item.label}</Text>
                  <Text style={[s.impactValue, { color: item.color }]}>{item.value} {item.unit}</Text>
                </View>
                <View style={s.impactTrack}>
                  <View style={[s.impactFill, { width: `${pct}%`, backgroundColor: item.color }]} />
                </View>
                <Text style={s.impactGoal}>{pct}% of {item.max.toLocaleString()} goal</Text>
              </View>
            );
          })}

          <View style={{ marginTop: 16 }}>
            {!aiImpactSummary && (
              <TouchableOpacity
                style={[s.saveButton, { marginHorizontal: 0, marginTop: 0 }]}
                onPress={generateImpactSummary}
                disabled={loadingSummary}
              >
                {loadingSummary ? (
                  <ActivityIndicator color={C.white} />
                ) : (
                  <Text style={s.saveButtonText}>✨ AI Impact Insight</Text>
                )}
              </TouchableOpacity>
            )}
            {aiImpactSummary && (
              <View style={s.aiSummaryCard}>
                <Text style={s.aiSummaryText}>{aiImpactSummary}</Text>
                <TouchableOpacity
                  style={{ marginTop: 10 }}
                  onPress={() => setAiImpactSummary(null)}
                >
                  <Text style={{ color: C.mid, fontSize: 13, fontWeight: '600' }}>Refresh</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>

        {/* ─── Achievements ─────────────────────────────────────────────── */}
        <View style={s.card}>
          <View style={s.cardRowBetween}>
            <Text style={s.cardTitle}>Achievements</Text>
            <View style={s.achieveBadge}>
              <Text style={s.achieveBadgeText}>{earnedAchievements.length}/{earnedAchievements.length + lockedAchievements.length}</Text>
            </View>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.achieveScroll}>
            {earnedAchievements.map(ach => (
              <LinearGradient key={ach.id} colors={['#EEF6EF', '#C8E6C9']} style={s.achieveCard}>
                <Text style={s.achieveIcon}>{ach.icon}</Text>
                <Text style={s.achieveName}>{ach.name}</Text>
                <Text style={s.achievePts}>+{ach.points} pts</Text>
              </LinearGradient>
            ))}
          </ScrollView>

          {lockedAchievements.length > 0 && (
            <>
              <Text style={[s.cardSub, { marginTop: 12 }]}>Next to unlock</Text>
              {lockedAchievements.slice(0, 2).map(ach => (
                <View key={ach.id} style={s.lockedRow}>
                  <Text style={s.lockedIcon}>{ach.icon}</Text>
                  <Text style={s.lockedName}>{ach.name}</Text>
                  <View style={s.lockBadge}><Ionicons name="lock-closed" size={12} color="#aaa" /></View>
                </View>
              ))}
            </>
          )}
        </View>

        {/* ─── Skills & Interests (view mode) ──────────────────────────── */}
        {!editMode && (
          <>
            <View style={s.card}>
              <Text style={s.cardTitle}>Your Skills</Text>
              <View style={s.chipWrap}>
                {selectedSkills.length > 0
                  ? selectedSkills.map(skill => (
                      <View key={skill} style={[s.chip, { backgroundColor: C.purpleSoft }]}>
                        <Text style={[s.chipText, { color: C.purple }]}>{skill}</Text>
                      </View>
                    ))
                  : <Text style={s.cardSub}>No skills added yet.</Text>
                }
              </View>
            </View>

            <View style={s.card}>
              <Text style={s.cardTitle}>Causes You Care About</Text>
              <View style={s.chipWrap}>
                {selectedInterests.length > 0
                  ? selectedInterests.map(interest => (
                      <View key={interest} style={[s.chip, { backgroundColor: C.orangeSoft }]}>
                        <Text style={[s.chipText, { color: C.orange }]}>{interest}</Text>
                      </View>
                    ))
                  : <Text style={s.cardSub}>No interests added yet.</Text>
                }
              </View>
              {bio ? <Text style={s.bioText}>{bio}</Text> : null}
              {userData?.createdAt && (
                <Text style={s.joinedText}>Joined {userData.createdAt.toDate().toLocaleDateString()}</Text>
              )}
            </View>

            {/* ─── Endorsements & Professional Summary ─── */}
            <View style={s.card}>
              <Text style={s.cardTitle}>Skill Endorsements</Text>
              {Object.keys(endorsements).length > 0 ? (
                <View style={s.chipWrap}>
                  {Object.entries(endorsements).map(([skill, count]) => (
                    <View key={skill} style={[s.chip, { backgroundColor: '#EEF6EF' }]}>
                      <Text style={[s.chipText, { color: C.mid }]}>{skill} ({count})</Text>
                    </View>
                  ))}
                </View>
              ) : (
                <Text style={s.cardSub}>No endorsements yet. Keep volunteering!</Text>
              )}

              <TouchableOpacity
                style={[s.saveButton, { marginHorizontal: 0, marginTop: 16 }]}
                onPress={generateProfessionalSummary}
                disabled={loadingProfSummary}
              >
                {loadingProfSummary ? (
                  <ActivityIndicator color={C.white} />
                ) : (
                  <Text style={s.saveButtonText}>✨ AI Professional Summary</Text>
                )}
              </TouchableOpacity>

              {aiProfessionalSummary && (
                <View style={s.aiSummaryCard}>
                  <Text style={s.aiSummaryText}>{aiProfessionalSummary}</Text>
                  <TouchableOpacity style={{ marginTop: 10 }} onPress={() => setAiProfessionalSummary(null)}>
                    <Text style={{ color: C.mid, fontSize: 13, fontWeight: '600' }}>Refresh</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          </>
        )}

        {/* ─── Quick Actions ────────────────────────────────────────────── */}
        <View style={s.card}>
          <Text style={s.cardTitle}>Quick Actions</Text>
          <View style={s.quickGrid}>
            {[
              { icon: 'create-outline', color: '#0D47A1', bg: '#E3F2FD', title: 'Build CV', sub: 'Create your CV',
                onPress: () => setShowCVBuilder(true) },
              { icon: 'calendar',      color: C.mid,    bg: '#EEF6EF', title: 'My Schedule', sub: `${stats.activeApplications} upcoming`,
                onPress: async () => { await fetchUpcomingEvents(); setShowSchedule(true); } },
              { icon: 'trophy',        color: '#FFB300', bg: '#FFF8E1', title: 'Achievements', sub: `${earnedAchievements.length} badges`,
                onPress: () => setShowAchievements(true) },
              { icon: 'ribbon-outline',color: '#FF8F00', bg: '#FFF3E0', title: 'Certificate',  sub: 'Download PDF',
                onPress: () => setShowCertificate(true) },
              { icon: 'map-outline',   color: C.blue,   bg: C.blueSoft, title: 'Impact Map',  sub: 'View locations',
                onPress: () => setShowImpactMap(true) },
              { icon: 'heart',         color: C.red,    bg: C.redSoft,  title: 'Saved Causes', sub: `${selectedInterests.length} causes`,
                onPress: () => {} },
              { icon: 'pulse',         color: '#E65100', bg: '#FFF3E0', title: 'Near Me',     sub: 'Live activity',
                onPress: () => setShowPulseMap(true) },
              { icon: 'document-text-outline', color: '#0D47A1', bg: '#E3F2FD', title: 'Ref Letters', sub: 'View & download',
                onPress: () => setShowRefLetters(true) },
            ].map((item, idx) => (
              <TouchableOpacity key={idx} style={[s.quickCard, { backgroundColor: item.bg }]} onPress={item.onPress} activeOpacity={0.85}>
                <Ionicons name={item.icon as any} size={26} color={item.color} />
                <Text style={[s.quickTitle, { color: item.color }]}>{item.title}</Text>
                <Text style={s.quickSub}>{item.sub}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* ─── Profile Completeness ─────────────────────────────────────── */}
        <View style={s.card}>
          <View style={s.cardRowBetween}>
            <Text style={s.cardTitle}>Profile Completeness</Text>
            <Text style={[s.pointsText, { color: completeness >= 80 ? C.mid : C.orange }]}>{completeness}%</Text>
          </View>
          <View style={s.progressTrack}>
            <LinearGradient
              colors={completeness >= 80 ? [C.light, C.primary] : ['#FFB300', '#FF6F00']}
              start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
              style={[s.progressFill, { width: `${completeness}%` }]}
            />
          </View>
          <Text style={s.cardSub}>{completeness < 100 ? 'Fill in all fields to reach 100%' : '🎉 Profile complete!'}</Text>
        </View>

        {/* ─── Email Verification ───────────────────────────────────────── */}
        <View style={s.card}>
          <View style={s.cardRowBetween}>
            <Text style={s.cardTitle}>Email Verification</Text>
            {auth.currentUser?.emailVerified ? (
              <View style={[s.verifyPill, { backgroundColor: '#EEF6EF' }]}>
                <Ionicons name="checkmark-circle" size={14} color={C.mid} />
                <Text style={[s.verifyPillText, { color: C.mid }]}>Verified</Text>
              </View>
            ) : (
              <View style={[s.verifyPill, { backgroundColor: '#FFF3E0' }]}>
                <Ionicons name="warning" size={14} color="#FF8F00" />
                <Text style={[s.verifyPillText, { color: '#FF8F00' }]}>Not Verified</Text>
              </View>
            )}
          </View>
          <Text style={s.emailText}>{auth.currentUser?.email}</Text>
          {!auth.currentUser?.emailVerified && (
            <View style={s.verifyActions}>
              <TouchableOpacity style={s.verifyBtn} onPress={handleSendVerification}>
                <Text style={s.verifyBtnText}>{verificationSent ? 'Resend Email' : 'Send Verification'}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={s.checkBtn} onPress={handleCheckVerification}>
                <Text style={s.checkBtnText}>Check Status</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* ─── Edit Mode Fields ─────────────────────────────────────────── */}
        {editMode && (
          <>
            <SectionLabel title="Basic Information" />
            <PField label="Display Name"  value={displayName}  onChangeText={setDisplayName}  placeholder="Your name" />
            <PField label="Phone"         value={phoneNumber}  onChangeText={setPhoneNumber}  placeholder="+27 123 456 789" keyboardType="phone-pad" />
            <PField label="Bio"           value={bio}          onChangeText={setBio}           placeholder="Tell us about yourself..." multiline numberOfLines={3} />

            <SectionLabel title="Location" />
            <TouchableOpacity
              style={[s.mapPickerBtn, { marginHorizontal: 20, marginBottom: 14 }]}
              onPress={() => setMapVisible(true)}
            >
              <LinearGradient
                colors={['#EEF6EF', '#C8E6C9']}
                style={s.mapPickerGradient}
              >
                <View style={s.mapPickerIcon}>
                  <Ionicons name="map" size={24} color="#1F7A4D" />
                </View>
                <View style={s.mapPickerText}>
                  <Text style={s.mapPickerTitle}>
                    {pinnedCoords ? '✅ Location Pinned on Map' : '📌 Pick Location on Map'}
                  </Text>
                  <Text style={s.mapPickerSub}>
                    {pinnedCoords ? 'Tap to change your location' : 'Pin your exact location to appear on the map'}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color="#1F7A4D" />
              </LinearGradient>
            </TouchableOpacity>

            <PField label="Street Address" value={address} onChangeText={setAddress} placeholder="Auto-filled from map" />
            <PField label="City"            value={city}    onChangeText={setCity}    placeholder="Auto-filled from map" />
            <PField label="Province"        value={province} onChangeText={setProvince} placeholder="Auto-filled from map" />

            <SectionLabel title="About You" />
            <DropField label="Gender"     value={gender     || 'Select gender'}     onPress={() => setShowGenderPicker(true)} />
            <DropField label="Birth Date" value={birthDate ? birthDate.toLocaleDateString() : 'Select birth date'} onPress={() => setShowDatePicker(true)} />
            <DropField label="Education"  value={education  || 'Select education'}  onPress={() => setShowEducationPicker(true)} />
            <DropField label="Employment" value={employment || 'Select employment'} onPress={() => setShowEmploymentPicker(true)} />

            <SectionLabel title="Skills & Interests" />
            <DropField label="Skills"    value={`${selectedSkills.length} selected`}    onPress={() => setShowSkillsPicker(true)} />
            <DropField label="Interests" value={`${selectedInterests.length} selected`} onPress={() => setShowInterestsPicker(true)} />

            <TouchableOpacity style={s.saveButton} onPress={handleSave} disabled={saving}>
              {saving
                ? <ActivityIndicator color={C.white} />
                : <Text style={s.saveButtonText}>Save Changes</Text>
              }
            </TouchableOpacity>
          </>
        )}

        {/* ─── Logout ───────────────────────────────────────────────────── */}
        <TouchableOpacity
          style={s.logoutButton}
          onPress={() => Alert.alert('Logout', 'Are you sure?', [{ text: 'Cancel' }, { text: 'Logout', style: 'destructive', onPress: () => signOut(auth) }])}
        >
          <Ionicons name="log-out-outline" size={20} color={C.red} />
          <Text style={s.logoutButtonText}>Logout</Text>
        </TouchableOpacity>

        <View style={{ height: 40 }} />

        {/* ─── iOS Date Picker ──────────────────────────────────────── */}
        {showDatePicker && (
          <DateTimePicker
            value={birthDate || new Date()}
            mode="date"
            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
            onChange={(event, selectedDate) => {
              setShowDatePicker(Platform.OS === 'ios');
              if (selectedDate) setBirthDate(selectedDate);
            }}
            maximumDate={new Date()}
          />
        )}

        {/* ─── Pickers & Multi-selects ──────────────────────────────── */}
        <PickerModal visible={showGenderPicker}     title="Select Gender"     options={GENDER_OPTIONS}    selected={gender}     onSelect={(v: string) => { setGender(v);     setShowGenderPicker(false); }}     onClose={() => setShowGenderPicker(false)} />
        <PickerModal visible={showEducationPicker}  title="Select Education"  options={EDUCATION_LEVELS}  selected={education}  onSelect={(v: string) => { setEducation(v);  setShowEducationPicker(false); }}  onClose={() => setShowEducationPicker(false)} />
        <PickerModal visible={showEmploymentPicker} title="Select Employment" options={EMPLOYMENT_STATUS} selected={employment} onSelect={(v: string) => { setEmployment(v); setShowEmploymentPicker(false); }} onClose={() => setShowEmploymentPicker(false)} />
        <MultiSelectModal visible={showSkillsPicker}    title="Select Skills"    options={SKILL_OPTIONS}    selected={selectedSkills}    onSave={(v: string[]) => { setSelectedSkills(v);    setShowSkillsPicker(false); }}    onClose={() => setShowSkillsPicker(false)} />
        <MultiSelectModal visible={showInterestsPicker} title="Select Interests" options={INTEREST_OPTIONS} selected={selectedInterests} onSave={(v: string[]) => { setSelectedInterests(v); setShowInterestsPicker(false); }} onClose={() => setShowInterestsPicker(false)} />

        <Modal visible={showCertificate} animationType="slide">
          <CertificateScreen onClose={() => setShowCertificate(false)} />
        </Modal>
        <Modal visible={showImpactMap} animationType="slide">
          <ImpactMapScreen onClose={() => setShowImpactMap(false)} />
        </Modal>

        {/* Schedule Modal */}
        <Modal visible={showSchedule} animationType="slide" onRequestClose={() => setShowSchedule(false)}>
          <View style={[s.container, { backgroundColor: '#fff' }]}>
            <LinearGradient colors={[C.primary, C.mid, C.light]} style={s.header} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
              <TouchableOpacity onPress={() => setShowSchedule(false)} style={s.backButton}>
                <View style={s.headerIconCircle}>
                  <Ionicons name="arrow-back" size={20} color={C.mid} />
                </View>
              </TouchableOpacity>
              <Text style={s.headerTitle}>My Schedule</Text>
              <View style={{ width: 36 }} />
            </LinearGradient>
            {loadingEvents ? (
              <ActivityIndicator size="large" color={C.mid} style={{ marginTop: 40 }} />
            ) : upcomingEvents.length > 0 ? (
              <FlatList
                data={upcomingEvents}
                contentContainerStyle={{ padding: 16 }}
                keyExtractor={item => item.id}
                renderItem={({ item }) => (
                  <View style={s.eventCard}>
                    <View style={s.eventDateBadge}>
                      <Text style={s.eventDateDay}>{item.startDateTime.toDate().getDate()}</Text>
                      <Text style={s.eventDateMonth}>{item.startDateTime.toDate().toLocaleString('default', { month: 'short' })}</Text>
                    </View>
                    <View style={{ flex: 1, marginLeft: 12 }}>
                      <Text style={s.eventTitle} numberOfLines={2}>{item.title}</Text>
                      <Text style={s.eventOrg}>{item.organizationName}</Text>
                      <Text style={s.eventTime}>{item.startDateTime.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} - {item.endDateTime.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Text>
                    </View>
                  </View>
                )}
              />
            ) : (
              <View style={{ alignItems: 'center', marginTop: 40 }}>
                <Ionicons name="calendar-outline" size={64} color="#ccc" />
                <Text style={{ color: '#888', marginTop: 16, fontSize: 16 }}>No upcoming events.</Text>
              </View>
            )}
          </View>
        </Modal>

        {/* Achievements Modal */}
        <Modal visible={showAchievements} animationType="slide" onRequestClose={() => setShowAchievements(false)}>
          <View style={[s.container, { backgroundColor: '#fff' }]}>
            <LinearGradient colors={[C.primary, C.mid, C.light]} style={s.header} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
              <TouchableOpacity onPress={() => setShowAchievements(false)} style={s.backButton}>
                <View style={s.headerIconCircle}>
                  <Ionicons name="arrow-back" size={20} color={C.mid} />
                </View>
              </TouchableOpacity>
              <Text style={s.headerTitle}>Achievements</Text>
              <View style={{ width: 36 }} />
            </LinearGradient>
            <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
              <Text style={s.cardTitle}>Earned Badges</Text>
              {earnedAchievements.map(ach => (
                <View key={ach.id} style={[s.achieveRow, { backgroundColor: '#EEF6EF' }]}>
                  <Text style={s.achieveRowIcon}>{ach.icon}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={s.achieveRowName}>{ach.name}</Text>
                    <Text style={s.achieveRowDesc}>{ach.description} • +{ach.points} pts</Text>
                  </View>
                  <Ionicons name="checkmark-circle" size={24} color={C.mid} />
                </View>
              ))}
              {earnedAchievements.length === 0 && (
                <Text style={{ color: '#888', marginTop: 8 }}>No badges earned yet. Start volunteering!</Text>
              )}
              <Text style={[s.cardTitle, { marginTop: 24 }]}>Still to Unlock</Text>
              {lockedAchievements.map(ach => (
                <View key={ach.id} style={[s.achieveRow, { backgroundColor: '#FAFAFA' }]}>
                  <Text style={s.achieveRowIcon}>{ach.icon}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={s.achieveRowName}>{ach.name}</Text>
                    <Text style={s.achieveRowDesc}>{ach.description} • +{ach.points} pts</Text>
                  </View>
                  <Ionicons name="lock-closed" size={20} color="#ccc" />
                </View>
              ))}
            </ScrollView>
          </View>
        </Modal>

        {/* Near Me Pulse Map Modal */}
        <Modal visible={showPulseMap} animationType="slide">
          <PulseMapScreen onClose={() => setShowPulseMap(false)} />
        </Modal>

        {/* Reference Letters Modal */}
        <Modal visible={showRefLetters} animationType="slide">
          <ReferenceLettersScreen onClose={() => setShowRefLetters(false)} />
        </Modal>
        <Modal visible={showCVBuilder} animationType="slide">
          <CVBuilderScreen onClose={() => setShowCVBuilder(false)} />
        </Modal>

        {/* Map Location Picker Modal */}
        <MapLocationPicker
          visible={mapVisible}
          onClose={() => setMapVisible(false)}
          onConfirm={handleMapConfirm}
          initialRegion={pinnedCoords || undefined}
        />
      </ScrollView>
    </LinearGradient>
  );
}

// ==================== Helper Components ====================
const SectionLabel = ({ title }: { title: string }) => (
  <View style={s.sectionLabel}>
    <Text style={s.sectionLabelText}>{title}</Text>
    <View style={s.sectionUnderline} />
  </View>
);

const PField = ({ label, value, onChangeText, placeholder, multiline, numberOfLines, keyboardType }: any) => (
  <View style={s.fieldWrap}>
    <Text style={s.fieldLabel}>{label}</Text>
    <TextInput
      style={[s.fieldInput, multiline && s.fieldMultiline]}
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor="#bbb"
      multiline={multiline}
      numberOfLines={numberOfLines}
      keyboardType={keyboardType}
    />
  </View>
);

const DropField = ({ label, value, onPress }: any) => (
  <View style={s.fieldWrap}>
    <Text style={s.fieldLabel}>{label}</Text>
    <TouchableOpacity style={s.dropButton} onPress={onPress}>
      <Text style={s.dropText}>{value}</Text>
      <Ionicons name="chevron-down" size={16} color="#aaa" />
    </TouchableOpacity>
  </View>
);

const ms = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: C.white, borderTopLeftRadius: 32, borderTopRightRadius: 32, maxHeight: '82%', paddingBottom: 20 },
  handle: { width: 42, height: 5, backgroundColor: '#e0e0e0', borderRadius: 3, alignSelf: 'center', marginTop: 12, marginBottom: 4 },
  title: { fontSize: 20, fontWeight: '800', textAlign: 'center', paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: '#f0f0f0', color: C.text },
  subtitle: { fontSize: 13, color: C.muted, textAlign: 'center', paddingVertical: 8 },
  list: { maxHeight: 400 },
  option: { flexDirection: 'row', alignItems: 'center', paddingVertical: 16, paddingHorizontal: 22, borderBottomWidth: 1, borderBottomColor: '#f8f8f8' },
  optionSelected: { backgroundColor: '#EEF6EF' },
  optionText: { fontSize: 16, color: C.sub },
  optionTextSelected: { color: C.mid, fontWeight: '700' },
  cancelBtn: { paddingVertical: 18, alignItems: 'center', borderTopWidth: 1, borderTopColor: '#f0f0f0' },
  cancelText: { fontSize: 16, color: C.muted, fontWeight: '600' },
  actions: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: '#f0f0f0' },
  cancelBtn2: { flex: 1, paddingVertical: 18, alignItems: 'center' },
  saveBtn: { flex: 2, paddingVertical: 18, alignItems: 'center', backgroundColor: C.mid, borderBottomRightRadius: 32 },
  saveText: { fontSize: 16, color: C.white, fontWeight: '800' },
});

const PickerModal = ({ visible, title, options, selected, onSelect, onClose }: any) => (
  <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
    <View style={ms.overlay}>
      <View style={ms.sheet}>
        <View style={ms.handle} />
        <Text style={ms.title}>{title}</Text>
        <ScrollView style={ms.list}>
          {options.map((opt: string) => (
            <TouchableOpacity key={opt} style={[ms.option, selected === opt && ms.optionSelected]} onPress={() => onSelect(opt)}>
              {selected === opt && <Ionicons name="checkmark-circle" size={18} color={C.mid} style={{ marginRight: 8 }} />}
              <Text style={[ms.optionText, selected === opt && ms.optionTextSelected]}>{opt}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
        <TouchableOpacity style={ms.cancelBtn} onPress={onClose}>
          <Text style={ms.cancelText}>Cancel</Text>
        </TouchableOpacity>
      </View>
    </View>
  </Modal>
);

const MultiSelectModal = ({ visible, title, options, selected, onSave, onClose }: any) => {
  const [temp, setTemp] = useState<string[]>(selected);
  const toggle = (opt: string) => setTemp(prev => prev.includes(opt) ? prev.filter(o => o !== opt) : [...prev, opt]);
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={ms.overlay}>
        <View style={ms.sheet}>
          <View style={ms.handle} />
          <Text style={ms.title}>{title}</Text>
          <Text style={ms.subtitle}>{temp.length} selected</Text>
          <ScrollView style={ms.list}>
            {options.map((opt: string) => (
              <TouchableOpacity key={opt} style={[ms.option, temp.includes(opt) && ms.optionSelected]} onPress={() => toggle(opt)}>
                {temp.includes(opt) && <Ionicons name="checkmark-circle" size={18} color={C.mid} style={{ marginRight: 8 }} />}
                <Text style={[ms.optionText, temp.includes(opt) && ms.optionTextSelected]}>{opt}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
          <View style={ms.actions}>
            <TouchableOpacity style={ms.cancelBtn2} onPress={onClose}>
              <Text style={ms.cancelText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity style={ms.saveBtn} onPress={() => onSave(temp)}>
              <Text style={ms.saveText}>Save ({temp.length})</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

// ==================== Styles ====================
const s = StyleSheet.create({
  container:   { flex: 1, backgroundColor: 'transparent' },
  center:      { flex: 1, justifyContent: 'center', alignItems: 'center' },

  header: {
    paddingTop: Platform.OS === 'ios' ? 58 : 48,
    paddingBottom: 70,
    paddingHorizontal: 22,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
    shadowColor: C.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 8,
  },
  headerTitle:    { fontSize: 22, fontWeight: '800', color: C.white, letterSpacing: 0.5 },
  backButton:     { padding: 2 },
  headerIconCircle: { width: 36, height: 36, borderRadius: 18, backgroundColor: C.white, justifyContent: 'center', alignItems: 'center' },
  editBtn:        { backgroundColor: 'rgba(255,255,255,0.25)', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20 },
  editBtnText:    { color: C.white, fontWeight: '700', fontSize: 14 },

  avatarCard: {
    alignItems: 'center',
    marginTop: -50,
    marginHorizontal: 20,
    backgroundColor: C.white,
    borderRadius: 24,
    paddingTop: 16,
    paddingBottom: 20,
    paddingHorizontal: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.1,
    shadowRadius: 16,
    elevation: 6,
  },
  avatarWrapper:    { position: 'relative', marginBottom: 10 },
  avatar:           { width: 96, height: 96, borderRadius: 48, borderWidth: 4, borderColor: C.white },
  avatarPlaceholder:{ width: 96, height: 96, borderRadius: 48, justifyContent: 'center', alignItems: 'center', borderWidth: 4, borderColor: C.white },
  avatarInitial:    { fontSize: 38, color: C.white, fontWeight: '800' },
  editAvatarBadge:  { position: 'absolute', bottom: 2, right: 2, width: 28, height: 28, borderRadius: 14, backgroundColor: C.mid, justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: C.white },
  nameText:         { fontSize: 22, fontWeight: '800', color: C.text, marginBottom: 4 },
  locationRow:      { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  locationText:     { fontSize: 13, color: C.sub, marginLeft: 4 },
  badgeRow:         { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  levelBadge:       { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 6, borderRadius: 20, gap: 4 },
  levelBadgeText:   { fontSize: 12, fontWeight: '700', color: C.white },
  streakBadgeSmall: { backgroundColor: '#FFF3E0', paddingHorizontal: 14, paddingVertical: 6, borderRadius: 20 },
  streakBadgeText:  { fontSize: 12, fontWeight: '700', color: C.orange },

  statsRow:   { flexDirection: 'row', paddingHorizontal: 16, marginTop: 16, gap: 8 },
  statCard:   { flex: 1, alignItems: 'center', paddingVertical: 14, borderRadius: 18, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 6, elevation: 2 },
  statValue:  { fontSize: 20, fontWeight: '800', marginTop: 4 },
  statLabel:  { fontSize: 11, color: C.muted, marginTop: 2, fontWeight: '600' },

  card: {
    backgroundColor: C.card,
    marginHorizontal: 16,
    marginTop: 14,
    padding: 18,
    borderRadius: 22,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.07,
    shadowRadius: 10,
    elevation: 3,
  },
  cardTitle:      { fontSize: 17, fontWeight: '800', color: C.text, marginBottom: 4 },
  cardSub:        { fontSize: 13, color: C.muted, marginBottom: 12 },
  cardRowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },

  levelLabelRow:   { flexDirection: 'row', alignItems: 'center', gap: 12 },
  levelBadgeCircle:{ width: 44, height: 44, borderRadius: 22, backgroundColor: '#EEF6EF', justifyContent: 'center', alignItems: 'center' },
  levelNumber:     { fontSize: 18, fontWeight: '800', color: C.mid },
  levelTitle:      { fontSize: 16, fontWeight: '700', color: C.text },
  levelSub:        { fontSize: 12, color: C.muted },
  pointsText:      { fontSize: 16, fontWeight: '800', color: C.mid },
  progressTrack:   { height: 10, backgroundColor: '#e0e0e0', borderRadius: 5, overflow: 'hidden', marginTop: 4 },
  progressFill:    { height: '100%', borderRadius: 5 },

  flameCircle: { width: 46, height: 46, borderRadius: 23, backgroundColor: '#FFF3E0', justifyContent: 'center', alignItems: 'center' },
  streakValue: { fontSize: 16, fontWeight: '800', color: C.text },
  streakBest:  { fontSize: 12, color: C.muted },
  weekRow:     { flexDirection: 'row', justifyContent: 'space-around', marginTop: 14 },
  dayCol:      { alignItems: 'center' },
  dayLabel:    { fontSize: 11, color: C.muted, marginBottom: 5, fontWeight: '600' },
  dot:         { width: 26, height: 26, borderRadius: 13 },
  dotOn:       { backgroundColor: C.mid },
  dotOff:      { backgroundColor: '#e0e0e0' },

  milestoneCard: {
    backgroundColor: '#EEF6EF',
    borderRadius: 12,
    padding: 12,
    marginTop: 12,
  },
  milestoneText: {
    fontSize: 14,
    fontWeight: '600',
    color: C.mid,
    textAlign: 'center',
  },
  nextMilestone: {
    fontSize: 13,
    color: C.muted,
    marginTop: 10,
    textAlign: 'center',
  },

  impactRow:    { marginBottom: 16 },
  impactRowTop: { flexDirection: 'row', alignItems: 'center', marginBottom: 4 },
  impactEmoji:  { fontSize: 16, marginRight: 8 },
  impactLabel:  { flex: 1, fontSize: 14, fontWeight: '600', color: C.sub },
  impactValue:  { fontSize: 14, fontWeight: '800' },
  impactTrack:  { height: 8, backgroundColor: '#e0e0e0', borderRadius: 4, overflow: 'hidden', marginVertical: 4 },
  impactFill:   { height: '100%', borderRadius: 4 },
  impactGoal:   { fontSize: 11, color: C.muted },

  achieveBadge:    { backgroundColor: '#EEF6EF', paddingHorizontal: 12, paddingVertical: 5, borderRadius: 20 },
  achieveBadgeText:{ fontSize: 13, fontWeight: '700', color: C.mid },
  achieveScroll:   { marginTop: 12, marginBottom: 4 },
  achieveCard:     { alignItems: 'center', padding: 14, borderRadius: 18, marginRight: 12, minWidth: 100 },
  achieveIcon:     { fontSize: 28, marginBottom: 6 },
  achieveName:     { fontSize: 13, fontWeight: '700', textAlign: 'center', color: C.text },
  achievePts:      { fontSize: 11, color: C.mid, marginTop: 4, fontWeight: '600' },
  lockedRow:       { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fafafa', padding: 12, borderRadius: 14, marginBottom: 8 },
  lockedIcon:      { fontSize: 22, marginRight: 12 },
  lockedName:      { flex: 1, fontSize: 14, color: '#aaa', fontWeight: '600' },
  lockBadge:       { width: 28, height: 28, borderRadius: 14, backgroundColor: '#f0f0f0', justifyContent: 'center', alignItems: 'center' },

  chipWrap:  { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  chip:      { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20 },
  chipText:  { fontSize: 13, fontWeight: '600' },
  bioText:   { fontSize: 14, lineHeight: 22, color: C.sub, marginTop: 14 },
  joinedText:{ fontSize: 12, color: C.muted, marginTop: 8 },

  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 12 },
  quickCard: { alignItems: 'center', width: '30%', padding: 14, borderRadius: 18, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 6, elevation: 2 },
  quickTitle:{ fontSize: 12, fontWeight: '700', marginTop: 8, textAlign: 'center' },
  quickSub:  { fontSize: 10, color: C.muted, marginTop: 2, textAlign: 'center' },

  verifyPill:     { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 5, borderRadius: 20, gap: 4 },
  verifyPillText: { fontSize: 12, fontWeight: '700' },
  emailText:      { fontSize: 14, color: C.sub, marginBottom: 14 },
  verifyActions:  { flexDirection: 'row', gap: 12 },
  verifyBtn:      { flex: 1, backgroundColor: C.mid, paddingVertical: 12, borderRadius: 14, alignItems: 'center' },
  verifyBtnText:  { color: C.white, fontWeight: '700', fontSize: 14 },
  checkBtn:       { flex: 1, borderWidth: 1.5, borderColor: C.mid, paddingVertical: 12, borderRadius: 14, alignItems: 'center' },
  checkBtnText:   { color: C.mid, fontWeight: '700', fontSize: 14 },

  sectionLabel:      { marginTop: 20, marginBottom: 10, paddingHorizontal: 20 },
  sectionLabelText:  { fontSize: 16, fontWeight: '800', color: C.text },
  sectionUnderline:  { height: 3, width: 36, backgroundColor: C.mid, borderRadius: 2, marginTop: 4 },
  fieldWrap:         { paddingHorizontal: 20, marginBottom: 14 },
  fieldLabel:        { fontSize: 13, fontWeight: '600', color: C.sub, marginBottom: 6 },
  fieldInput:        { borderWidth: 1.5, borderColor: '#e0e0e0', borderRadius: 14, padding: 14, fontSize: 15, backgroundColor: C.white, color: C.text },
  fieldMultiline:    { minHeight: 90, textAlignVertical: 'top' },
  dropButton:        { borderWidth: 1.5, borderColor: '#e0e0e0', borderRadius: 14, padding: 14, backgroundColor: C.white, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  dropText:          { fontSize: 15, color: C.text },

  saveButton:     { backgroundColor: C.mid, marginHorizontal: 20, marginTop: 22, paddingVertical: 18, borderRadius: 18, alignItems: 'center', shadowColor: C.mid, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 8, elevation: 4 },
  saveButtonText: { color: C.white, fontSize: 17, fontWeight: '800' },
  logoutButton:   { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginHorizontal: 20, marginTop: 14, paddingVertical: 16, borderRadius: 18, borderWidth: 1.5, borderColor: C.red, gap: 8, backgroundColor: C.redSoft },
  logoutButtonText:{ color: C.red, fontSize: 16, fontWeight: '700' },

  eventCard: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#e0e0e0',
    alignItems: 'center',
  },
  eventDateBadge: {
    width: 50,
    height: 50,
    borderRadius: 10,
    backgroundColor: '#EEF6EF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  eventDateDay: { fontSize: 18, fontWeight: '800', color: C.mid },
  eventDateMonth: { fontSize: 11, color: C.mid, fontWeight: '600', textTransform: 'uppercase' },
  eventTitle: { fontSize: 15, fontWeight: '700', color: C.text },
  eventOrg: { fontSize: 13, color: C.sub, marginTop: 2 },
  eventTime: { fontSize: 12, color: C.muted, marginTop: 4 },

  achieveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 16,
    marginBottom: 10,
  },
  achieveRowIcon: { fontSize: 28, marginRight: 14 },
  achieveRowName: { fontSize: 16, fontWeight: '700', color: C.text },
  achieveRowDesc: { fontSize: 13, color: C.muted, marginTop: 2 },

  aiSummaryCard: {
    backgroundColor: '#062E1C',
    borderRadius: 16,
    padding: 16,
    borderLeftWidth: 4,
    borderLeftColor: C.mid,
    marginTop: 12,
  },
  aiSummaryText: {
    fontSize: 15,
    color: '#EAF7E8',
    lineHeight: 22,
  },

  mapPickerBtn: { borderRadius: 16, overflow: 'hidden', marginBottom: 16 },
  mapPickerGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#A5D6A7',
  },
  mapPickerIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(46,125,50,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  mapPickerText: { flex: 1 },
  mapPickerTitle: { fontSize: 15, fontWeight: '700', color: '#081411' },
  mapPickerSub: { fontSize: 12, color: '#558B2F', marginTop: 3 },
});

// Map styles for the picker
const mapStyles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#062E1C' },
  header: {
    paddingTop: Platform.OS === 'ios' ? 58 : 48,
    paddingBottom: 12,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerBack: { padding: 6, marginRight: 8 },
  headerCenter: { flex: 1 },
  headerTitle: { fontSize: 20, fontWeight: '800', color: '#fff' },
  myLocationBtn: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center', justifyContent: 'center',
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: '#f5f5f5',
  },
  searchInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: Platform.OS === 'ios' ? 12 : 8,
    backgroundColor: '#fff',
    fontSize: 15,
    marginRight: 10,
  },
  searchBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#1F7A4D',
    justifyContent: 'center',
    alignItems: 'center',
  },
  map: { flex: 1 },
  addressCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    marginHorizontal: 16,
    marginTop: -28,
    borderRadius: 16,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 6,
  },
  addressIconWrap: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: '#EEF6EF',
    alignItems: 'center', justifyContent: 'center',
    marginRight: 12,
  },
  addressTextWrap: { flex: 1 },
  addressText: { fontSize: 14, fontWeight: '600', color: '#1a1a1a', lineHeight: 20 },
  addressHint: { fontSize: 12, color: '#888', marginTop: 2 },
  confirmBtn: { margin: 16 },
  confirmGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    borderRadius: 16,
  },
  confirmText: { fontSize: 16, fontWeight: '700', color: '#fff' },
});
