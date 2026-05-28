// screens/OrganizationProfileScreen.tsx
import React, { useState, useEffect, useCallback, useMemo } from 'react';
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
  Dimensions,
  StatusBar,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import * as Location from 'expo-location';
import { doc, getDoc, updateDoc, collection, query, where, getDocs } from 'firebase/firestore';
import { signOut, updateProfile, sendEmailVerification, reload } from 'firebase/auth';
import { auth, db } from '../firebaseConfig';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import OrganizationAnalyticsScreen from './OrganizationAnalyticsScreen';

import { fetchOrgStats, OrgStats } from '../utils/orgStats';
import { premiumTheme as PT } from '../utils/theme';
import { fetchAiText } from '../utils/aiText';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

const C = {
  primary:    PT.ink,
  mid:        PT.forest,
  light:      PT.emerald,
  accent:     PT.gold,
  blue:       PT.sapphire,
  blueSoft:   PT.sapphireSoft,
  orange:     '#B98222',
  orangeSoft: PT.goldSoft,
  purple:     PT.violet,
  purpleSoft: PT.violetSoft,
  red:        PT.coral,
  redSoft:    PT.coralSoft,
  teal:       PT.teal,
  tealSoft:   PT.tealSoft,
  white:      PT.white,
  bg:         PT.canvas,
  card:       PT.surface,
  text:       PT.text,
  sub:        PT.sub,
  muted:      PT.muted,
};

const FOCUS_AREAS = [
  'Education', 'Environment', 'Health', 'Animal Welfare',
  'Community Development', 'Arts & Culture', 'Elderly Care',
  'Youth Programs', 'Disaster Relief', 'Hunger & Food Security',
  'Mental Health', 'Disability Support', 'Women Empowerment',
  'LGBTQ+ Support', 'Refugee Support', 'Homelessness',
];

const PROFILE_STATS = [
  { key: 'completedOpps',   icon: 'checkmark-circle', grad: ['#1F7A4D', '#081411'] as [string, string], label: 'Completed' },
  { key: 'totalVolunteers', icon: 'people',            grad: ['#1976D2', '#0D47A1'] as [string, string], label: 'Volunteers' },
  { key: 'totalHours',      icon: 'time',              grad: ['#00897B', '#00695C'] as [string, string], label: 'Hours' },
  { key: 'pendingApps',     icon: 'document-text',     grad: ['#F57C00', '#E65100'] as [string, string], label: 'Pending' },
];

interface OrgAchievement {
  id: string;
  name: string;
  icon: string;
  description: string;
  condition: (stats: GamificationStats) => boolean;
  points: number;
}

interface GamificationStats {
  completedOpps:   number;
  totalVolunteers: number;
  totalHours:      number;
  pendingApps:     number;
  avgRating:       number;
  totalRatings:    number;
}

const ORG_ACHIEVEMENTS: OrgAchievement[] = [
  { id: 'first_event',      name: 'First Event',      icon: '🎉', description: 'Post your first opportunity',    condition: (s) => s.completedOpps   >= 1,   points: 50   },
  { id: 'ten_volunteers',   name: '10 Volunteers',    icon: '👥', description: 'Place 10 volunteers',            condition: (s) => s.totalVolunteers >= 10,  points: 150  },
  { id: 'fifty_hours',      name: '50 Hours',         icon: '⏱️', description: 'Facilitate 50 volunteer hours',  condition: (s) => s.totalHours      >= 50,  points: 200  },
  { id: 'five_events',      name: 'Active Org',       icon: '🌟', description: 'Complete 5 events',              condition: (s) => s.completedOpps   >= 5,   points: 300  },
  { id: 'hundred_vols',     name: 'Community Pillar', icon: '🏛️', description: 'Place 100 volunteers',           condition: (s) => s.totalVolunteers >= 100, points: 500  },
  { id: 'top_rated',        name: 'Top Rated',        icon: '⭐', description: 'Reach 4.5+ average rating',      condition: (s) => s.totalRatings > 0 && s.avgRating >= 4.5, points: 400 },
  { id: 'ten_events',       name: 'Trusted Partner',  icon: '🤝', description: 'Complete 10 events',             condition: (s) => s.completedOpps   >= 10,  points: 700  },
  { id: 'five_hundred_hrs', name: 'Impact Maker',     icon: '💪', description: 'Facilitate 500 hours',           condition: (s) => s.totalHours      >= 500, points: 1000 },
];

const getOrgAchievements = (stats: GamificationStats) => {
  const earned: OrgAchievement[] = [];
  const locked: OrgAchievement[] = [];
  ORG_ACHIEVEMENTS.forEach(a => (a.condition(stats) ? earned : locked).push(a));
  return { earned, locked };
};

const POINTS_PER_COMPLETED_OPP  = 100;
const POINTS_PER_VOLUNTEER      = 10;
const POINTS_PER_HOUR           = 5;
const POINTS_PER_RATING_UNIT    = 200;
const POINTS_PER_LEVEL          = 1000;

function calcCredibility(stats: GamificationStats) {
  const points =
    stats.completedOpps   * POINTS_PER_COMPLETED_OPP +
    stats.totalVolunteers * POINTS_PER_VOLUNTEER      +
    stats.totalHours      * POINTS_PER_HOUR           +
    (stats.totalRatings > 0 ? Math.round(stats.avgRating * POINTS_PER_RATING_UNIT) : 0);

  const level         = Math.floor(points / POINTS_PER_LEVEL) + 1;
  const progressPts   = points % POINTS_PER_LEVEL;
  const progressPct   = Math.round((progressPts / POINTS_PER_LEVEL) * 100);
  const ptsToNextLevel = POINTS_PER_LEVEL - progressPts;

  return { points, level, progressPts, progressPct, ptsToNextLevel };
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
    latitude:      initialRegion?.latitude  ?? -29.8587,
    longitude:     initialRegion?.longitude ?? 31.0218,
    latitudeDelta:  0.05,
    longitudeDelta: 0.05,
  });
  const [markerCoord, setMarkerCoord] = useState({
    latitude:  initialRegion?.latitude  ?? -29.8587,
    longitude: initialRegion?.longitude ?? 31.0218,
  });
  const [resolvedAddress, setResolvedAddress] = useState('Tap the map or search for a place');
  const [loadingGeo, setLoadingGeo]           = useState(false);
  const [searchQuery, setSearchQuery]         = useState('');
  const [searching, setSearching]             = useState(false);

  const reverseGeocode = useCallback(async (lat: number, lng: number) => {
    setLoadingGeo(true);
    try {
      const results = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng });
      if (results.length > 0) {
        const r      = results[0];
        const street = [r.streetNumber, r.street].filter(Boolean).join(' ');
        const city   = r.city || r.subregion || '';
        const province = r.region || '';
        const display  = [street, city, province].filter(Boolean).join(', ') || 'Selected location';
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
        setRegion(r => ({ ...r, latitude, longitude, latitudeDelta: 0.01, longitudeDelta: 0.01 }));
        await reverseGeocode(latitude, longitude);
      } else {
        Alert.alert('No results', 'No location found for the given search.');
      }
    } catch {
      // fallback to Nominatim on error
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
          setRegion(r => ({ ...r, latitude, longitude, latitudeDelta: 0.01, longitudeDelta: 0.01 }));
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
      onConfirm({ latitude, longitude, address: geo.street, city: geo.city, province: geo.province });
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
            {searching
              ? <ActivityIndicator size="small" color="#fff" />
              : <Ionicons name="search" size={20} color="#fff" />
            }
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
            {loadingGeo
              ? <ActivityIndicator size="small" color="#1F7A4D" />
              : <Text style={mapStyles.addressText} numberOfLines={2}>{resolvedAddress}</Text>
            }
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

// ==================== Main Component ====================
interface OrganizationProfileScreenProps {
  onClose: () => void;
}

export default function OrganizationProfileScreen({ onClose }: OrganizationProfileScreenProps) {
  const [loading,      setLoading]      = useState(true);
  const [refreshing,   setRefreshing]   = useState(false);
  const [saving,       setSaving]       = useState(false);
  const [editMode,     setEditMode]     = useState(false);
  const [profileImageBase64, setProfileImageBase64] = useState<string | null>(null);
  const [verificationSent, setVerificationSent] = useState(false);

  const [aiImpactSummary, setAiImpactSummary] = useState<string | null>(null);
  const [loadingSummary,  setLoadingSummary]   = useState(false);

  const [gamStats, setGamStats] = useState<GamificationStats>({
    completedOpps:   0,
    totalVolunteers: 0,
    totalHours:      0,
    pendingApps:     0,
    avgRating:       0,
    totalRatings:    0,
  });

  // Form fields
  const [orgName,            setOrgName]            = useState('');
  const [description,        setDescription]        = useState('');
  const [selectedFocusAreas, setSelectedFocusAreas] = useState<string[]>([]);
  const [streetAddress,      setStreetAddress]      = useState('');
  const [city,               setCity]               = useState('');
  const [province,           setProvince]           = useState('');
  const [postalCode,         setPostalCode]         = useState('');
  const [primaryPhone,       setPrimaryPhone]       = useState('');
  const [landline,           setLandline]           = useState('');
  const [email,              setEmail]              = useState('');
  const [website,            setWebsite]            = useState('');

  const [pinnedCoords, setPinnedCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [mapVisible,   setMapVisible]   = useState(false);

  const [showFocusAreasPicker, setShowFocusAreasPicker] = useState(false);
  const [showAchievements,     setShowAchievements]     = useState(false);
  const [showAnalytics,        setShowAnalytics]        = useState(false);

  useEffect(() => {
    fetchAll();
    requestMediaLibraryPermission();
  }, []);

  const fetchAll = async () => {
    await Promise.all([fetchProfile(), fetchStatsAndRatings()]);
  };

  const requestMediaLibraryPermission = async () => {
    if (Platform.OS !== 'web') {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Required', 'Camera roll access needed for profile picture.');
      }
    }
  };

  const fetchProfile = async () => {
    if (!auth.currentUser) return;
    try {
      const userDoc = await getDoc(doc(db, 'users', auth.currentUser.uid));
      if (userDoc.exists()) {
        const data = userDoc.data();
        populateForm(data);
        if (data.profileImageBase64) {
          setProfileImageBase64(data.profileImageBase64);
        } else if (data.profileImage) {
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

  const fetchStatsAndRatings = async () => {
    if (!auth.currentUser) return;
    try {
      const oppsSnap = await getDocs(
        query(collection(db, 'opportunities'), where('organizationId', '==', auth.currentUser.uid))
      );

      let completedOpps   = 0;
      let totalVolunteers = 0;
      let totalHours      = 0;

      for (const oppDoc of oppsSnap.docs) {
        const opp = oppDoc.data();
        if (opp.status === 'completed') {
          completedOpps++;
          totalVolunteers += opp.spotsFilled || 0;
          if (opp.startDateTime?.seconds && opp.endDateTime?.seconds) {
            const durationHrs = (opp.endDateTime.seconds - opp.startDateTime.seconds) / 3600;
            totalHours += durationHrs * (opp.spotsFilled || 0);
          }
        }
      }

      const pendSnap = await getDocs(
        query(
          collection(db, 'applications'),
          where('organizationId', '==', auth.currentUser.uid),
          where('status', '==', 'pending'),
        )
      );

      const ratingsSnap = await getDocs(
        query(collection(db, 'ratings'), where('organizationId', '==', auth.currentUser.uid))
      );
      const ratingValues = ratingsSnap.docs.map(d => d.data().rating as number);
      const totalRatings = ratingValues.length;
      const avgRating    = totalRatings > 0
        ? ratingValues.reduce((a, b) => a + b, 0) / totalRatings
        : 0;

      setGamStats({
        completedOpps,
        totalVolunteers,
        totalHours:  Math.round(totalHours),
        pendingApps: pendSnap.size,
        avgRating,
        totalRatings,
      });
    } catch (error) {
      console.error('Error fetching stats/ratings:', error);
    }
  };

  const populateForm = (data: any) => {
    setOrgName(data.orgName || data.displayName || '');
    setDescription(data.description || '');
    setSelectedFocusAreas(data.focusAreas || []);
    setStreetAddress(data.address?.street || '');
    setCity(data.address?.city || '');
    setProvince(data.address?.province || '');
    setPostalCode(data.address?.postalCode || '');
    setPrimaryPhone(data.primaryPhone || data.phoneNumber || '');
    setLandline(data.landline || '');
    setEmail(data.contactEmail || data.email || auth.currentUser?.email || '');
    setWebsite(data.website || '');
    if (data.address?.latitude && data.address?.longitude) {
      setPinnedCoords({ latitude: data.address.latitude, longitude: data.address.longitude });
    } else {
      setPinnedCoords(null);
    }
  };

  const handleMapConfirm = (loc: PickedLocation) => {
    setStreetAddress(loc.address);
    setCity(loc.city);
    setProvince(loc.province);
    setPinnedCoords({ latitude: loc.latitude, longitude: loc.longitude });
    setMapVisible(false);
  };

  const completeness = useMemo(() => {
    const fields = [
      { value: orgName,                       weight: 15 },
      { value: description,                   weight: 15 },
      { value: selectedFocusAreas.length > 0, weight: 15 },
      { value: streetAddress,                 weight: 10 },
      { value: city,                          weight: 10 },
      { value: province,                      weight: 10 },
      { value: primaryPhone,                  weight: 10 },
      { value: profileImageBase64,            weight: 15 },
    ];
    const total  = fields.reduce((s, f) => s + f.weight, 0);
    const filled = fields.reduce((s, f) => s + (f.value ? f.weight : 0), 0);
    return Math.round((filled / total) * 100);
  }, [orgName, description, selectedFocusAreas, streetAddress, city, province, primaryPhone, profileImageBase64]);

  const completenessColor =
    completeness >= 80 ? C.mid :
    completeness >= 50 ? C.orange : C.red;

  const credibility = useMemo(() => calcCredibility(gamStats), [gamStats]);

  const { earned: earnedAchievements, locked: lockedAchievements } = useMemo(
    () => getOrgAchievements(gamStats),
    [gamStats],
  );

  // ✅ Convert image to Base64
  const convertImageToBase64 = async (uri: string): Promise<string | null> => {
    try {
      const base64 = await FileSystem.readAsStringAsync(uri, {
        encoding: 'base64',
      });
      return base64;
    } catch (error) {
      console.error('Error converting image to Base64:', error);
      return null;
    }
  };

  const handleSave = async () => {
    if (!auth.currentUser) return;
    setSaving(true);
    try {
      const updateData: any = {
        orgName:      orgName.trim(),
        description:  description.trim(),
        focusAreas:   selectedFocusAreas,
        address: {
          street:     streetAddress.trim(),
          city:       city.trim(),
          province:   province.trim(),
          postalCode: postalCode.trim() || null,
          full: `${streetAddress.trim()}, ${city.trim()}, ${province.trim()}`,
          ...(pinnedCoords && { latitude: pinnedCoords.latitude, longitude: pinnedCoords.longitude }),
        },
        primaryPhone:  primaryPhone.trim(),
        landline:      landline.trim() || null,
        contactEmail:  email.trim(),
        website:       website.trim() || null,
        updatedAt:     new Date(),
      };
      // ✅ Store Base64 instead of local URI
      if (profileImageBase64) {
        updateData.profileImageBase64 = profileImageBase64;
        if (updateData.profileImage) delete updateData.profileImage;
      } else {
        updateData.profileImageBase64 = null;
        updateData.profileImage = null;
      }

      await updateDoc(doc(db, 'users', auth.currentUser.uid), updateData);
      if (orgName.trim()) {
        await updateProfile(auth.currentUser, {
          displayName: orgName.trim(),
        });
      }
      Alert.alert('Success', 'Profile updated!');
      setEditMode(false);
      fetchProfile();
    } catch (error: any) {
      Alert.alert('Error', error.message);
    } finally {
      setSaving(false);
    }
  };

  // ✅ Updated pickImage with Base64 conversion
  const pickImage = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.6,
        base64: false,
      });
      if (!result.canceled && result.assets[0].uri) {
        const uri = result.assets[0].uri;
        const base64String = await convertImageToBase64(uri);
        if (base64String) {
          setProfileImageBase64(base64String);
        } else {
          Alert.alert('Error', 'Could not process image. Please try another one.');
        }
      }
    } catch {
      Alert.alert('Error', 'Failed to pick image');
    }
  };

  const handleSendVerification = async () => {
    if (!auth.currentUser || auth.currentUser.emailVerified) return;
    try {
      await sendEmailVerification(auth.currentUser);
      setVerificationSent(true);
      Alert.alert('Verification Email Sent', 'Please check your inbox and click the verification link.');
    } catch (error: any) {
      Alert.alert('Error', error.message);
    }
  };

  const handleCheckVerification = async () => {
    if (!auth.currentUser) return;
    try {
      await reload(auth.currentUser);
      if (auth.currentUser.emailVerified) {
        Alert.alert('Success', 'Your email has been verified!');
        fetchProfile();
      } else {
        Alert.alert('Not Verified', 'Your email is not verified yet. Please check your inbox.');
      }
    } catch (error: any) {
      Alert.alert('Error', error.message);
    }
  };

  const generateImpactSummary = async () => {
    setLoadingSummary(true);
    try {
      const prompt = `You are a motivational assistant. Write a short, uplifting paragraph (2-3 sentences) summarizing the following organization's positive community impact. Include specific numbers where possible. Use a warm and encouraging tone.

Stats:
- Completed events: ${gamStats.completedOpps}
- Volunteers placed: ${gamStats.totalVolunteers}
- Hours facilitated: ${gamStats.totalHours}
- Pending applications: ${gamStats.pendingApps}
- Average rating: ${gamStats.avgRating.toFixed(1)} from ${gamStats.totalRatings} ratings
- Credibility level: ${credibility.level}

Organization Name: ${orgName || 'This organization'}.`;

      const text = await fetchAiText(prompt);
      setAiImpactSummary(text);
    } catch {
      setAiImpactSummary(`${orgName || 'This organization'} has created meaningful community impact by completing ${gamStats.completedOpps} events, placing ${gamStats.totalVolunteers} volunteers, and facilitating ${Math.round(gamStats.totalHours || 0)} service hours. Its current credibility level, rating record, and active opportunities show steady progress toward stronger volunteer engagement.`);
    } finally {
      setLoadingSummary(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchAll();
  };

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
      <LinearGradient
        colors={['#0A3D1F', '#081411', '#1F7A4D', '#1F7A4D', '#D9A441']}
        style={s.loadingContainer}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
      >
        <ActivityIndicator size="large" color="#fff" />
        <Text style={s.loadingText}>Loading profile…</Text>
      </LinearGradient>
    );
  }

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <LinearGradient
      colors={['#0A3D1F', '#081411', '#1F7A4D', '#1F7A4D', '#D9A441']}
      style={s.root}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
    >
      <ScrollView
        style={s.scroll}
        contentContainerStyle={s.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[C.mid]} tintColor="#fff" />
        }
      >
        {/* ── Hero Header ── */}
        <LinearGradient
          colors={[C.primary, C.mid, C.light]}
          style={s.hero}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
        >
          <View style={s.heroNav}>
            <TouchableOpacity onPress={onClose} style={s.heroIconBtn}>
              <Ionicons name="arrow-back" size={20} color={C.mid} />
            </TouchableOpacity>
            <Text style={s.heroNavTitle}>Organization Profile</Text>
            <TouchableOpacity
              style={[s.heroIconBtn, editMode && { backgroundColor: C.accent }]}
              onPress={() => setEditMode(v => !v)}
            >
              <Ionicons
                name={editMode ? 'close' : 'pencil'}
                size={18}
                color={editMode ? C.primary : C.mid}
              />
            </TouchableOpacity>
          </View>

          <View style={s.avatarWrapper}>
            <TouchableOpacity onPress={editMode ? pickImage : undefined} activeOpacity={editMode ? 0.75 : 1}>
              {(() => {
                const imageSource = getImageSource();
                return imageSource ? (
                  <Image source={imageSource} style={s.avatar} />
                ) : (
                  <LinearGradient colors={[C.light, C.primary]} style={s.avatarPlaceholder}>
                    <Text style={s.avatarInitial}>
                      {orgName?.charAt(0)?.toUpperCase() || 'O'}
                    </Text>
                  </LinearGradient>
                );
              })()}
              {editMode && (
                <View style={s.avatarEditBadge}>
                  <Ionicons name="camera" size={14} color={C.white} />
                </View>
              )}
            </TouchableOpacity>
          </View>

          <Text style={s.heroName}>{orgName || 'Your Organization'}</Text>
          {(city || province) && (
            <View style={s.heroLocRow}>
              <Ionicons name="location-outline" size={13} color="rgba(255,255,255,0.8)" />
              <Text style={s.heroLocText}>{[city, province].filter(Boolean).join(', ')}</Text>
            </View>
          )}

          <View style={s.heroRatingRow}>
            {gamStats.totalRatings > 0 ? (
              <>
                {[1, 2, 3, 4, 5].map(star => (
                  <Ionicons
                    key={star}
                    name={star <= Math.round(gamStats.avgRating) ? 'star' : 'star-outline'}
                    size={16}
                    color={C.accent}
                  />
                ))}
                <Text style={s.heroRatingText}>
                  {gamStats.avgRating.toFixed(1)}  ({gamStats.totalRatings} {gamStats.totalRatings === 1 ? 'rating' : 'ratings'})
                </Text>
              </>
            ) : (
              <Text style={s.heroNoRating}>No ratings yet</Text>
            )}
          </View>
        </LinearGradient>

        {/* ── Stat Cards ── */}
        <View style={s.statsRow}>
          {PROFILE_STATS.map(card => (
            <View key={card.key} style={s.statCardWrapper}>
              <LinearGradient
                colors={card.grad}
                style={s.statCard}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
              >
                <View style={s.statIconCircle}>
                  <Ionicons name={card.icon as any} size={17} color={C.white} />
                </View>
                <Text style={s.statNum}>
                  {gamStats[card.key as keyof GamificationStats] as number}
                </Text>
                <Text style={s.statLbl}>{card.label}</Text>
              </LinearGradient>
            </View>
          ))}
        </View>

        {/* ── Credibility Level Card ── */}
        <View style={s.card}>
          <View style={s.cardRowBetween}>
            <View style={s.levelLabelRow}>
              <View style={s.levelBadgeCircle}>
                <Text style={s.levelNumber}>{credibility.level}</Text>
              </View>
              <View>
                <Text style={s.levelTitle}>Credibility Level {credibility.level}</Text>
                <Text style={s.levelSub}>{credibility.ptsToNextLevel} pts to next level</Text>
              </View>
            </View>
            <Text style={s.pointsText}>{credibility.points} pts</Text>
          </View>
          <View style={s.progressTrack}>
            <LinearGradient
              colors={[C.light, C.primary]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={[s.progressFill, { width: `${credibility.progressPct}%` as any }]}
            />
          </View>
          <Text style={s.levelBreakdown}>
            {gamStats.completedOpps} events × {POINTS_PER_COMPLETED_OPP}  +  {gamStats.totalVolunteers} volunteers × {POINTS_PER_VOLUNTEER}  +  {gamStats.totalHours} hrs × {POINTS_PER_HOUR}
            {gamStats.totalRatings > 0 ? `  +  ${gamStats.avgRating.toFixed(1)}★ × ${POINTS_PER_RATING_UNIT}` : ''}
          </Text>
        </View>

        {/* ── Completeness Card ── */}
        <View style={s.card}>
          <View style={s.cardRowBetween}>
            <View>
              <Text style={s.cardTitle}>Profile Completeness</Text>
              <Text style={s.cardSub}>
                {completeness < 60
                  ? 'Fill in your details so volunteers can find you'
                  : completeness < 90
                  ? 'Almost there! Add a few more details'
                  : 'Your profile is looking great! 🎉'}
              </Text>
            </View>
            <Text style={[s.completenessPercent, { color: completenessColor }]}>
              {completeness}%
            </Text>
          </View>
          <View style={s.progressTrack}>
            <View
              style={[
                s.progressFillFlat,
                { width: `${completeness}%` as any, backgroundColor: completenessColor },
              ]}
            />
          </View>
        </View>

        {/* ── Impact Section ── */}
        <View style={s.card}>
          <Text style={s.cardTitle}>Your Impact</Text>
          <Text style={s.cardSub}>Community contributions at a glance</Text>
          {[
            { label: 'Events Completed',    emoji: '✅', value: gamStats.completedOpps,   max: 50,   unit: 'events', color: C.mid    },
            { label: 'Volunteers Placed',   emoji: '👥', value: gamStats.totalVolunteers, max: 500,  unit: 'people', color: C.blue   },
            { label: 'Hours Facilitated',   emoji: '⏱️', value: gamStats.totalHours,      max: 2000, unit: 'hrs',    color: C.teal   },
            { label: 'Avg Rating',          emoji: '⭐', value: Math.round(gamStats.avgRating * 10) / 10, max: 5, unit: '/5', color: C.orange },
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
                  <View style={[s.impactFill, { width: `${pct}%` as any, backgroundColor: item.color }]} />
                </View>
                <Text style={s.impactGoal}>{pct}% of {item.max.toLocaleString()} goal</Text>
              </View>
            );
          })}

          <View style={{ marginTop: 16 }}>
            {!aiImpactSummary && (
              <TouchableOpacity
                style={s.aiBtn}
                onPress={generateImpactSummary}
                disabled={loadingSummary}
                activeOpacity={0.85}
              >
                {loadingSummary
                  ? <ActivityIndicator color={C.white} />
                  : <Text style={s.aiBtnText}>✨ AI Impact Insight</Text>
                }
              </TouchableOpacity>
            )}
            {aiImpactSummary && (
              <View style={s.aiSummaryCard}>
                <Text style={s.aiSummaryText}>{aiImpactSummary}</Text>
                <TouchableOpacity style={{ marginTop: 10 }} onPress={() => setAiImpactSummary(null)}>
                  <Text style={{ color: C.mid, fontSize: 13, fontWeight: '600' }}>Refresh</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>

        {/* ── Achievements ── */}
        <View style={s.card}>
          <View style={s.cardRowBetween}>
            <Text style={s.cardTitle}>Achievements</Text>
            <View style={s.achieveBadge}>
              <Text style={s.achieveBadgeText}>{earnedAchievements.length}/{ORG_ACHIEVEMENTS.length}</Text>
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
            {earnedAchievements.length === 0 && (
              <Text style={[s.cardSub, { paddingVertical: 12 }]}>Complete events to earn badges!</Text>
            )}
          </ScrollView>

          {lockedAchievements.length > 0 && (
            <>
              <Text style={[s.cardSub, { marginTop: 12 }]}>Next to unlock</Text>
              {lockedAchievements.slice(0, 2).map(ach => (
                <View key={ach.id} style={s.lockedRow}>
                  <Text style={s.lockedIcon}>{ach.icon}</Text>
                  <Text style={s.lockedName}>{ach.name} — {ach.description}</Text>
                  <View style={s.lockBadge}>
                    <Ionicons name="lock-closed" size={12} color="#aaa" />
                  </View>
                </View>
              ))}
              <TouchableOpacity style={s.viewAllBtn} onPress={() => setShowAchievements(true)}>
                <Text style={s.viewAllText}>View all achievements</Text>
              </TouchableOpacity>
            </>
          )}
        </View>

        {/* ── Quick Actions ── */}
        <View style={s.card}>
          <Text style={s.cardTitle}>Quick Actions</Text>
          <View style={s.quickGrid}>
            {([
              {
                icon: 'calendar',
                color: C.mid,
                bg: '#EEF6EF',
                title: 'My Events',
                sub: `${gamStats.completedOpps} done`,
                onPress: undefined,
              },
              {
                icon: 'trophy',
                color: '#FFB300',
                bg: '#FFF8E1',
                title: 'Achievements',
                sub: `${earnedAchievements.length} earned`,
                onPress: () => setShowAchievements(true),
              },
              {
                icon: 'people-outline',
                color: C.blue,
                bg: C.blueSoft,
                title: 'Applicants',
                sub: `${gamStats.pendingApps} pending`,
                onPress: undefined,
              },
              {
                icon: 'stats-chart',
                color: C.teal,
                bg: C.tealSoft,
                title: 'Analytics',
                sub: 'View stats',
                onPress: () => setShowAnalytics(true),
              },
              {
                icon: 'heart',
                color: C.red,
                bg: C.redSoft,
                title: 'Focus Areas',
                sub: `${selectedFocusAreas.length} areas`,
                onPress: () => setEditMode(true),
              },
            ] as const).map((item, idx) => (
              <TouchableOpacity
                key={idx}
                style={[s.quickCard, { backgroundColor: item.bg }]}
                onPress={item.onPress}
                activeOpacity={item.onPress ? 0.85 : 1}
              >
                <Ionicons name={item.icon as any} size={26} color={item.color} />
                <Text style={[s.quickTitle, { color: item.color }]}>{item.title}</Text>
                <Text style={s.quickSub}>{item.sub}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* ── Email Verification ── */}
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

        {/* ── View Mode ── */}
        {!editMode && (
          <>
            <SectionCard title="About" icon="information-circle-outline" color={C.mid}>
              <InfoRow icon="document-text-outline" label="Description"
                value={description || 'No description provided.'} />
              <InfoRow icon="heart-outline" label="Focus Areas"
                value={selectedFocusAreas.length > 0 ? selectedFocusAreas.join(' • ') : 'None selected'} />
            </SectionCard>

            <SectionCard title="Location" icon="location-outline" color={C.blue}>
              <InfoRow icon="home-outline"      label="Street"      value={streetAddress || '—'} />
              <InfoRow icon="business-outline"  label="City"        value={city          || '—'} />
              <InfoRow icon="map-outline"       label="Province"    value={province      || '—'} />
              <InfoRow icon="mail-open-outline" label="Postal Code" value={postalCode    || '—'} />
            </SectionCard>

            <SectionCard title="Contact" icon="call-outline" color={C.teal}>
              <InfoRow icon="phone-portrait-outline" label="Primary Phone" value={primaryPhone || '—'} />
              <InfoRow icon="call-outline"           label="Landline"      value={landline    || '—'} />
              <InfoRow icon="mail-outline"           label="Email"         value={email       || '—'} />
              <InfoRow icon="globe-outline"          label="Website"       value={website     || '—'} />
            </SectionCard>
          </>
        )}

        {/* ── Edit Mode ── */}
        {editMode && (
          <>
            <SectionCard title="Basic Information" icon="pencil-outline" color={C.mid}>
              <ProfileField
                label="Organization Name" value={orgName} onChangeText={setOrgName}
                placeholder="e.g., Greenpeace Africa"
              />
              <ProfileField
                label="Description" value={description} onChangeText={setDescription}
                placeholder="Describe your mission and what you do…"
                multiline numberOfLines={4}
              />
            </SectionCard>

            <SectionCard title="Focus Areas" icon="heart-outline" color={C.purple}>
              <TouchableOpacity style={s.pickerBtn} onPress={() => setShowFocusAreasPicker(true)}>
                <Text style={s.pickerBtnText}>
                  {selectedFocusAreas.length > 0
                    ? `${selectedFocusAreas.length} area${selectedFocusAreas.length > 1 ? 's' : ''} selected`
                    : 'Tap to select focus areas'}
                </Text>
                <Ionicons name="chevron-down" size={18} color={C.muted} />
              </TouchableOpacity>
              {selectedFocusAreas.length > 0 && (
                <View style={s.chipRow}>
                  {selectedFocusAreas.map(area => (
                    <View key={area} style={s.chip}>
                      <Text style={s.chipText}>{area}</Text>
                    </View>
                  ))}
                </View>
              )}
            </SectionCard>

            <SectionCard title="Location" icon="location-outline" color={C.blue}>
              <TouchableOpacity
                style={[s.mapPickerBtn, { marginHorizontal: 16, marginTop: 12 }]}
                onPress={() => setMapVisible(true)}
              >
                <LinearGradient colors={['#EEF6EF', '#C8E6C9']} style={s.mapPickerGradient}>
                  <View style={s.mapPickerIcon}>
                    <Ionicons name="map" size={24} color="#1F7A4D" />
                  </View>
                  <View style={s.mapPickerText}>
                    <Text style={s.mapPickerTitle}>
                      {pinnedCoords ? '✅ Location Pinned on Map' : '📌 Pick Location on Map'}
                    </Text>
                    <Text style={s.mapPickerSub}>
                      {pinnedCoords ? 'Tap to change your location' : 'Pin your exact location'}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color="#1F7A4D" />
                </LinearGradient>
              </TouchableOpacity>

              <ProfileField label="Street Address" value={streetAddress} onChangeText={setStreetAddress} placeholder="Auto‑filled from map" />
              <ProfileField label="City"           value={city}          onChangeText={setCity}          placeholder="Auto‑filled from map" />
              <ProfileField label="Province"       value={province}      onChangeText={setProvince}      placeholder="Auto‑filled from map" />
              <ProfileField label="Postal Code"    value={postalCode}    onChangeText={setPostalCode}    placeholder="4001" keyboardType="numeric" />
            </SectionCard>

            <SectionCard title="Contact" icon="call-outline" color={C.teal}>
              <ProfileField label="Primary Phone"   value={primaryPhone} onChangeText={setPrimaryPhone} placeholder="+27 83 123 4567"     keyboardType="phone-pad" />
              <ProfileField label="Landline (opt.)" value={landline}     onChangeText={setLandline}     placeholder="+27 31 123 4567"     keyboardType="phone-pad" />
              <ProfileField label="Email"           value={email}        onChangeText={setEmail}        placeholder="contact@yourorg.org" keyboardType="email-address" />
              <ProfileField label="Website"         value={website}      onChangeText={setWebsite}      placeholder="https://yourorg.org" autoCapitalize="none" />
            </SectionCard>

            <TouchableOpacity style={s.saveBtn} onPress={handleSave} disabled={saving} activeOpacity={0.85}>
              <LinearGradient colors={[C.light, C.primary]} style={s.saveBtnGrad} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
                {saving
                  ? <ActivityIndicator color={C.white} />
                  : <>
                      <Ionicons name="checkmark-circle-outline" size={20} color={C.white} />
                      <Text style={s.saveBtnText}>Save Changes</Text>
                    </>
                }
              </LinearGradient>
            </TouchableOpacity>
          </>
        )}

        {/* ── Logout ── */}
        <TouchableOpacity
          style={s.logoutBtn}
          onPress={() =>
            Alert.alert('Logout', 'Are you sure?', [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Logout', style: 'destructive', onPress: () => signOut(auth) },
            ])
          }
          activeOpacity={0.85}
        >
          <Ionicons name="log-out-outline" size={18} color={C.red} />
          <Text style={s.logoutBtnText}>Log Out</Text>
        </TouchableOpacity>

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* ── Map Modal ── */}
      <MapLocationPicker
        visible={mapVisible}
        onClose={() => setMapVisible(false)}
        onConfirm={handleMapConfirm}
        initialRegion={pinnedCoords || undefined}
      />

      {/* ── Focus Areas Modal ── */}
      <MultiSelectModal
        visible={showFocusAreasPicker}
        title="Select Focus Areas"
        options={FOCUS_AREAS}
        selected={selectedFocusAreas}
        onSave={values => { setSelectedFocusAreas(values); setShowFocusAreasPicker(false); }}
        onClose={() => setShowFocusAreasPicker(false)}
      />

      {/* ── All Achievements Modal ── */}
      <Modal visible={showAchievements} animationType="slide" onRequestClose={() => setShowAchievements(false)}>
        <View style={{ flex: 1, backgroundColor: C.white }}>
          <LinearGradient colors={[C.primary, C.mid, C.light]} style={s.modalFullHeader} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
            <TouchableOpacity onPress={() => setShowAchievements(false)} style={s.heroIconBtn}>
              <Ionicons name="arrow-back" size={20} color={C.mid} />
            </TouchableOpacity>
            <Text style={s.heroNavTitle}>Achievements</Text>
            <View style={{ width: 36 }} />
          </LinearGradient>
          <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
            <Text style={[s.cardTitle, { marginBottom: 12 }]}>Earned Badges</Text>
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
              <Text style={{ color: C.muted, marginBottom: 16 }}>No badges earned yet. Start posting events!</Text>
            )}
            <Text style={[s.cardTitle, { marginTop: 24, marginBottom: 12 }]}>Still to Unlock</Text>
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

      {/* ── Analytics Modal ── */}
      <Modal visible={showAnalytics} animationType="slide">
        <OrganizationAnalyticsScreen onClose={() => setShowAnalytics(false)} />
      </Modal>
    </LinearGradient>
  );
}

// ─────────────────────────────────────────────────────────
//  Sub-components (unchanged)
// ─────────────────────────────────────────────────────────

function SectionCard({
  title, icon, color, children,
}: {
  title: string; icon: string; color: string; children: React.ReactNode;
}) {
  return (
    <View style={s.sectionCard}>
      <View style={s.sectionCardHeader}>
        <View style={[s.sectionIconCircle, { backgroundColor: color + '22' }]}>
          <Ionicons name={icon as any} size={16} color={color} />
        </View>
        <Text style={[s.sectionCardTitle, { color }]}>{title}</Text>
      </View>
      {children}
    </View>
  );
}

function InfoRow({ icon, label, value }: { icon: string; label: string; value: string }) {
  return (
    <View style={s.infoRow}>
      <View style={s.infoLeft}>
        <Ionicons name={icon as any} size={14} color={C.muted} style={{ marginRight: 6 }} />
        <Text style={s.infoLabel}>{label}</Text>
      </View>
      <Text style={s.infoValue} numberOfLines={2}>{value}</Text>
    </View>
  );
}

interface ProfileFieldProps {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder: string;
  multiline?: boolean;
  numberOfLines?: number;
  keyboardType?: any;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
}

function ProfileField({
  label, value, onChangeText, placeholder, multiline, numberOfLines, keyboardType, autoCapitalize,
}: ProfileFieldProps) {
  return (
    <View style={s.fieldWrap}>
      <Text style={s.fieldLabel}>{label}</Text>
      <TextInput
        style={[s.fieldInput, multiline && s.fieldInputMultiline]}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={C.muted}
        multiline={multiline}
        numberOfLines={numberOfLines}
        keyboardType={keyboardType}
        autoCapitalize={autoCapitalize}
      />
    </View>
  );
}

interface MultiSelectModalProps {
  visible: boolean;
  title: string;
  options: string[];
  selected: string[];
  onSave: (values: string[]) => void;
  onClose: () => void;
}

function MultiSelectModal({ visible, title, options, selected, onSave, onClose }: MultiSelectModalProps) {
  const [temp, setTemp] = useState<string[]>(selected);

  useEffect(() => { if (visible) setTemp(selected); }, [visible]);

  const toggle = (opt: string) =>
    setTemp(prev => prev.includes(opt) ? prev.filter(o => o !== opt) : [...prev, opt]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={s.modalOverlay}>
        <View style={s.modalSheet}>
          <LinearGradient colors={[C.primary, C.mid]} style={s.modalHeader} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
            <Ionicons name="heart-outline" size={20} color={C.white} />
            <Text style={s.modalTitle}>{title}</Text>
          </LinearGradient>

          <ScrollView style={{ maxHeight: 360 }}>
            {options.map(opt => {
              const chosen = temp.includes(opt);
              return (
                <TouchableOpacity
                  key={opt}
                  style={[s.modalOption, chosen && s.modalOptionActive]}
                  onPress={() => toggle(opt)}
                  activeOpacity={0.75}
                >
                  <View style={[s.modalOptionCheck, chosen && { backgroundColor: C.mid, borderColor: C.mid }]}>
                    {chosen && <Ionicons name="checkmark" size={13} color={C.white} />}
                  </View>
                  <Text style={[s.modalOptionText, chosen && s.modalOptionTextActive]}>{opt}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <View style={s.modalFooter}>
            <TouchableOpacity style={s.modalCancelBtn} onPress={onClose}>
              <Text style={s.modalCancelText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.modalSaveBtn} onPress={() => onSave(temp)}>
              <Text style={s.modalSaveText}>Save  ({temp.length})</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

// ─────────────────────────────────────────────────────────
//  Styles (unchanged except for loading container gradient)
// ─────────────────────────────────────────────────────────
const s = StyleSheet.create({
  root:             { flex: 1 },
  scroll:           { flex: 1, backgroundColor: 'transparent' },
  content:          { paddingBottom: 20 },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'transparent' },
  loadingText:      { marginTop: 12, color: 'rgba(255,255,255,0.85)', fontSize: 14 },

  hero: {
    paddingTop: Platform.OS === 'ios' ? 58 : 48,
    paddingBottom: 32,
    paddingHorizontal: 20,
    alignItems: 'center',
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
    shadowColor: C.primary,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 16,
    elevation: 10,
  },
  heroNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    marginBottom: 20,
  },
  heroNavTitle: { fontSize: 18, fontWeight: '800', color: C.white, letterSpacing: 0.3 },
  heroIconBtn: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: C.white,
    justifyContent: 'center', alignItems: 'center',
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1, shadowRadius: 4, elevation: 3,
  },

  avatarWrapper:      { marginBottom: 14 },
  avatar:             { width: 100, height: 100, borderRadius: 50, borderWidth: 4, borderColor: C.white },
  avatarPlaceholder:  { width: 100, height: 100, borderRadius: 50, justifyContent: 'center', alignItems: 'center', borderWidth: 4, borderColor: C.white },
  avatarInitial:      { fontSize: 42, color: C.white, fontWeight: '900' },
  avatarEditBadge:    { position: 'absolute', bottom: 2, right: 2, width: 28, height: 28, borderRadius: 14, backgroundColor: C.accent, justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: C.white },

  heroName:      { fontSize: 22, fontWeight: '900', color: C.white, textAlign: 'center', letterSpacing: 0.3 },
  heroLocRow:    { flexDirection: 'row', alignItems: 'center', marginTop: 4, gap: 4 },
  heroLocText:   { fontSize: 13, color: 'rgba(255,255,255,0.85)' },
  heroRatingRow: { flexDirection: 'row', alignItems: 'center', marginTop: 10, gap: 3 },
  heroRatingText:{ fontSize: 13, color: C.white, marginLeft: 6, fontWeight: '600' },
  heroNoRating:  { fontSize: 13, color: 'rgba(255,255,255,0.7)', fontStyle: 'italic' },

  statsRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, marginTop: 20, marginBottom: 4 },
  statCardWrapper: { flex: 1, borderRadius: 18, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.15, shadowRadius: 8, elevation: 5 },
  statCard:        { borderRadius: 18, alignItems: 'center', paddingVertical: 13, paddingHorizontal: 4 },
  statIconCircle:  { width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(255,255,255,0.25)', justifyContent: 'center', alignItems: 'center', marginBottom: 6 },
  statNum:         { fontSize: 17, fontWeight: '900', color: C.white, letterSpacing: -0.5 },
  statLbl:         { fontSize: 9, color: 'rgba(255,255,255,0.85)', marginTop: 2, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.4, textAlign: 'center' },

  card:           { backgroundColor: C.card, marginHorizontal: 16, marginTop: 16, padding: 18, borderRadius: 22, shadowColor: '#000', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.07, shadowRadius: 10, elevation: 3 },
  cardTitle:      { fontSize: 17, fontWeight: '800', color: C.text, marginBottom: 4 },
  cardSub:        { fontSize: 13, color: C.muted, marginBottom: 12 },
  cardRowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },

  levelLabelRow:    { flexDirection: 'row', alignItems: 'center', gap: 12 },
  levelBadgeCircle: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#EEF6EF', justifyContent: 'center', alignItems: 'center' },
  levelNumber:      { fontSize: 18, fontWeight: '800', color: C.mid },
  levelTitle:       { fontSize: 16, fontWeight: '700', color: C.text },
  levelSub:         { fontSize: 12, color: C.muted },
  levelBreakdown:   { fontSize: 11, color: C.muted, marginTop: 6, fontStyle: 'italic' },
  pointsText:       { fontSize: 16, fontWeight: '800', color: C.mid },
  progressTrack:    { height: 10, backgroundColor: '#e0e0e0', borderRadius: 5, overflow: 'hidden', marginTop: 4 },
  progressFill:     { height: '100%', borderRadius: 5 },
  progressFillFlat: { height: '100%', borderRadius: 5 },

  completenessPercent: { fontSize: 22, fontWeight: '900' },

  impactRow:    { marginBottom: 16 },
  impactRowTop: { flexDirection: 'row', alignItems: 'center', marginBottom: 4 },
  impactEmoji:  { fontSize: 16, marginRight: 8 },
  impactLabel:  { flex: 1, fontSize: 14, fontWeight: '600', color: C.sub },
  impactValue:  { fontSize: 14, fontWeight: '800' },
  impactTrack:  { height: 8, backgroundColor: '#e0e0e0', borderRadius: 4, overflow: 'hidden', marginVertical: 4 },
  impactFill:   { height: '100%', borderRadius: 4 },
  impactGoal:   { fontSize: 11, color: C.muted },

  aiBtn:         { backgroundColor: C.mid, paddingVertical: 14, borderRadius: 14, alignItems: 'center', shadowColor: C.mid, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 8, elevation: 4 },
  aiBtnText:     { color: C.white, fontSize: 16, fontWeight: '800' },
  aiSummaryCard: { backgroundColor: '#062E1C', borderRadius: 16, padding: 16, borderLeftWidth: 4, borderLeftColor: C.mid, marginTop: 12 },
  aiSummaryText: { fontSize: 15, color: '#EAF7E8', lineHeight: 22 },

  achieveBadge:     { backgroundColor: '#EEF6EF', paddingHorizontal: 12, paddingVertical: 5, borderRadius: 20 },
  achieveBadgeText: { fontSize: 13, fontWeight: '700', color: C.mid },
  achieveScroll:    { marginTop: 12, marginBottom: 4 },
  achieveCard:      { alignItems: 'center', padding: 14, borderRadius: 18, marginRight: 12, minWidth: 100 },
  achieveIcon:      { fontSize: 28, marginBottom: 6 },
  achieveName:      { fontSize: 13, fontWeight: '700', textAlign: 'center', color: C.text },
  achievePts:       { fontSize: 11, color: C.mid, marginTop: 4, fontWeight: '600' },
  lockedRow:        { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fafafa', padding: 12, borderRadius: 14, marginBottom: 8 },
  lockedIcon:       { fontSize: 22, marginRight: 12 },
  lockedName:       { flex: 1, fontSize: 13, color: '#aaa', fontWeight: '600' },
  lockBadge:        { width: 28, height: 28, borderRadius: 14, backgroundColor: '#f0f0f0', justifyContent: 'center', alignItems: 'center' },
  viewAllBtn:       { marginTop: 8, paddingVertical: 10, alignItems: 'center' },
  viewAllText:      { fontSize: 14, color: C.mid, fontWeight: '700' },

  achieveRow:     { flexDirection: 'row', alignItems: 'center', padding: 14, borderRadius: 16, marginBottom: 10 },
  achieveRowIcon: { fontSize: 28, marginRight: 14 },
  achieveRowName: { fontSize: 16, fontWeight: '700', color: C.text },
  achieveRowDesc: { fontSize: 13, color: C.muted, marginTop: 2 },

  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 12 },
  quickCard:  { alignItems: 'center', width: '30%', padding: 14, borderRadius: 18, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 6, elevation: 2 },
  quickTitle: { fontSize: 12, fontWeight: '700', marginTop: 8, textAlign: 'center' },
  quickSub:   { fontSize: 10, color: C.muted, marginTop: 2, textAlign: 'center' },

  verifyPill:     { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 5, borderRadius: 20, gap: 4 },
  verifyPillText: { fontSize: 12, fontWeight: '700' },
  emailText:      { fontSize: 14, color: C.sub, marginBottom: 14 },
  verifyActions:  { flexDirection: 'row', gap: 12 },
  verifyBtn:      { flex: 1, backgroundColor: C.mid, paddingVertical: 12, borderRadius: 14, alignItems: 'center' },
  verifyBtnText:  { color: C.white, fontWeight: '700', fontSize: 14 },
  checkBtn:       { flex: 1, borderWidth: 1.5, borderColor: C.mid, paddingVertical: 12, borderRadius: 14, alignItems: 'center' },
  checkBtnText:   { color: C.mid, fontWeight: '700', fontSize: 14 },

  sectionCard: { backgroundColor: C.card, marginHorizontal: 16, marginTop: 16, borderRadius: 20, overflow: 'hidden', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8, elevation: 3 },
  sectionCardHeader: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 14, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: '#F5F5F5', gap: 8 },
  sectionIconCircle: { width: 28, height: 28, borderRadius: 14, justifyContent: 'center', alignItems: 'center' },
  sectionCardTitle:  { fontSize: 14, fontWeight: '800', letterSpacing: 0.3, textTransform: 'uppercase' },

  infoRow:   { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#F9F9F9' },
  infoLeft:  { flexDirection: 'row', alignItems: 'center', flex: 1 },
  infoLabel: { fontSize: 14, color: C.muted, fontWeight: '500' },
  infoValue: { fontSize: 14, color: C.text, flex: 1.4, textAlign: 'right', marginLeft: 8 },

  fieldWrap:           { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 },
  fieldLabel:          { fontSize: 12, fontWeight: '700', color: C.muted, marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.5 },
  fieldInput:          { borderWidth: 1.5, borderColor: '#E0E0E0', borderRadius: 12, padding: 12, fontSize: 15, color: C.text, backgroundColor: '#FAFAFA' },
  fieldInputMultiline: { minHeight: 90, textAlignVertical: 'top' },

  pickerBtn:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginHorizontal: 16, marginTop: 12, marginBottom: 8, padding: 13, borderWidth: 1.5, borderColor: '#E0E0E0', borderRadius: 12, backgroundColor: '#FAFAFA' },
  pickerBtnText: { fontSize: 15, color: C.text },
  chipRow:       { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 16, paddingBottom: 14, gap: 8 },
  chip:          { backgroundColor: '#EEF6EF', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20 },
  chipText:      { fontSize: 13, color: C.mid, fontWeight: '600' },

  saveBtn:     { marginHorizontal: 16, marginTop: 20, borderRadius: 16, overflow: 'hidden', shadowColor: C.primary, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 8, elevation: 5 },
  saveBtnGrad: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 16 },
  saveBtnText: { color: C.white, fontSize: 16, fontWeight: '800' },

  logoutBtn:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginHorizontal: 16, marginTop: 14, paddingVertical: 14, borderRadius: 16, borderWidth: 1.5, borderColor: C.red, backgroundColor: C.redSoft },
  logoutBtnText: { color: C.red, fontSize: 15, fontWeight: '700' },

  modalFullHeader: { paddingTop: Platform.OS === 'ios' ? 58 : 48, paddingBottom: 20, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' },
  modalSheet:   { backgroundColor: C.white, borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: 'hidden' },
  modalHeader:  { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 20 },
  modalTitle:   { fontSize: 18, fontWeight: '800', color: C.white },
  modalOption:           { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, paddingHorizontal: 20, borderBottomWidth: 1, borderBottomColor: '#F5F5F5', gap: 12 },
  modalOptionActive:     { backgroundColor: '#062E1C' },
  modalOptionCheck:      { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: '#DDD', justifyContent: 'center', alignItems: 'center' },
  modalOptionText:       { fontSize: 15, color: C.text },
  modalOptionTextActive: { color: C.mid, fontWeight: '700' },
  modalFooter:           { flexDirection: 'row', borderTopWidth: 1, borderTopColor: '#EEE' },
  modalCancelBtn:        { flex: 1, paddingVertical: 16, alignItems: 'center' },
  modalCancelText:       { fontSize: 15, color: C.muted, fontWeight: '600' },
  modalSaveBtn:          { flex: 1, paddingVertical: 16, alignItems: 'center', backgroundColor: C.mid },
  modalSaveText:         { fontSize: 15, color: C.white, fontWeight: '800' },

  mapPickerBtn:      { borderRadius: 16, overflow: 'hidden', marginBottom: 16 },
  mapPickerGradient: { flexDirection: 'row', alignItems: 'center', padding: 16, borderRadius: 16, borderWidth: 1.5, borderColor: '#A5D6A7' },
  mapPickerIcon:     { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(46,125,50,0.12)', alignItems: 'center', justifyContent: 'center', marginRight: 14 },
  mapPickerText:     { flex: 1 },
  mapPickerTitle:    { fontSize: 15, fontWeight: '700', color: '#081411' },
  mapPickerSub:      { fontSize: 12, color: '#558B2F', marginTop: 3 },
});

const mapStyles = StyleSheet.create({
  container:       { flex: 1, backgroundColor: '#062E1C' },
  header:          { paddingTop: Platform.OS === 'ios' ? 58 : 48, paddingBottom: 12, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center' },
  headerBack:      { padding: 6, marginRight: 8 },
  headerCenter:    { flex: 1 },
  headerTitle:     { fontSize: 20, fontWeight: '800', color: '#fff' },
  myLocationBtn:   { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
  searchRow:       { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10, backgroundColor: '#f5f5f5' },
  searchInput:     { flex: 1, borderWidth: 1, borderColor: '#ddd', borderRadius: 12, paddingHorizontal: 14, paddingVertical: Platform.OS === 'ios' ? 12 : 8, backgroundColor: '#fff', fontSize: 15, marginRight: 10 },
  searchBtn:       { width: 44, height: 44, borderRadius: 22, backgroundColor: '#1F7A4D', justifyContent: 'center', alignItems: 'center' },
  map:             { flex: 1 },
  addressCard:     { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', marginHorizontal: 16, marginTop: -28, borderRadius: 16, padding: 16, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.12, shadowRadius: 12, elevation: 6 },
  addressIconWrap: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#EEF6EF', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  addressTextWrap: { flex: 1 },
  addressText:     { fontSize: 14, fontWeight: '600', color: '#1a1a1a', lineHeight: 20 },
  addressHint:     { fontSize: 12, color: '#888', marginTop: 2 },
  confirmBtn:      { margin: 16 },
  confirmGradient: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', padding: 16, borderRadius: 16 },
  confirmText:     { fontSize: 16, fontWeight: '700', color: '#fff' },
});
