// screens/CreateOpportunityScreen.tsx
import React, { useState, useCallback, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  TextInput,
  Switch,
  Platform,
  Modal,
  Dimensions,
  StatusBar,
} from 'react-native';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { collection, addDoc, Timestamp, doc, updateDoc, writeBatch } from 'firebase/firestore';
import { auth, db } from '../firebaseConfig';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import * as Location from 'expo-location';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { readAdminSettings } from '../utils/adminSettings';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

// ─── Skill options ────────────────────────────────────────────────────────────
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
  'Research', 'Admin Support', 'Logistics', 'Graphic Design',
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
];

// ─── Vibe Tags options ───────────────────────────────────────────────────────
const VIBE_OPTIONS = [
  '🌿 Outdoors', '💻 Tech‑Heavy', '🐾 Animal Lover', '🤫 Quiet/Introverted',
  '🎉 Social', '🎨 Creative', '💪 Physical', '🌍 Remote‑Friendly',
  '🧠 Mentorship', '🏥 Healthcare', '📚 Education', '🥾 Adventure',
];

// ─── SA Provinces ────────────────────────────────────────────────────────────
const SA_PROVINCES = [
  'Eastern Cape', 'Free State', 'Gauteng', 'KwaZulu-Natal',
  'Limpopo', 'Mpumalanga', 'Northern Cape', 'North West', 'Western Cape',
];

// ─── Recurring batch write ───────────────────────────────────────────────────
async function generateOccurrences(
  oppId: string,
  start: Date,
  end: Date,
  pattern: 'daily' | 'weekly' | 'monthly'
) {
  const occurrences: any[] = [];
  const current = new Date(start);
  while (current <= end) {
    occurrences.push({
      opportunityId: oppId,
      occurrenceDate: Timestamp.fromDate(new Date(current)),
      attendees: [],
    });
    if (pattern === 'daily') current.setDate(current.getDate() + 1);
    else if (pattern === 'weekly') current.setDate(current.getDate() + 7);
    else if (pattern === 'monthly') current.setMonth(current.getMonth() + 1);
  }
  if (occurrences.length === 0) return;
  const BATCH_SIZE = 450;
  for (let i = 0; i < occurrences.length; i += BATCH_SIZE) {
    const batch = writeBatch(db);
    occurrences.slice(i, i + BATCH_SIZE).forEach(occ => {
      batch.set(doc(collection(db, 'event_occurrences')), occ);
    });
    await batch.commit();
  }
}

// ─── Map Location Picker (with search bar, auto‑fills city/province) ──────────
interface PickedLocation {
  latitude: number;
  longitude: number;
  address: string;
  city: string;
  province: string;
}

interface MapLocationPickerProps {
  visible: boolean;
  onClose: () => void;
  onConfirm: (loc: PickedLocation) => void;
  initialRegion?: { latitude: number; longitude: number };
}

function MapLocationPicker({ visible, onClose, onConfirm, initialRegion }: MapLocationPickerProps) {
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

  // 🔧 IMPROVED SEARCH with Nominatim fallback
  const handleSearch = async () => {
    if (!searchQuery.trim()) {
      Alert.alert('Enter a location', 'Please type a place name or address.');
      return;
    }
    setSearching(true);
    try {
      // 1. Try the device geocoder first
      let geocodeResults = await Location.geocodeAsync(searchQuery.trim());
      
      // 2. If empty, use Nominatim as a fallback
      if (!geocodeResults || geocodeResults.length === 0) {
        console.log('Device geocoder returned empty – trying Nominatim…');
        const response = await fetch(
          `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(searchQuery.trim())}&format=json&limit=1`
        );
        const data = await response.json();
        if (data.length > 0) {
          geocodeResults = [{ latitude: parseFloat(data[0].lat), longitude: parseFloat(data[0].lon) }];
        }
      }

      if (geocodeResults.length > 0) {
        const { latitude, longitude } = geocodeResults[0];
        setMarkerCoord({ latitude, longitude });
        setRegion(prev => ({ ...prev, latitude, longitude, latitudeDelta: 0.01, longitudeDelta: 0.01 }));
        await reverseGeocode(latitude, longitude);
      } else {
        Alert.alert('No results', 'No location found for the given search. Try a different query?');
      }
    } catch (error: any) {
      // fallback to Nominatim if the device geocoder throws an error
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
      } catch (fallbackError) {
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

// ─── Main Screen ─────────────────────────────────────────────────────────────
interface CreateOpportunityScreenProps {
  onSuccess?: () => void;
  onCancel?: () => void;
  existingOpportunity?: any;
}

export default function CreateOpportunityScreen({
  onSuccess,
  onCancel,
  existingOpportunity,
}: CreateOpportunityScreenProps) {
  const [title, setTitle] = useState(existingOpportunity?.title || '');
  const [description, setDescription] = useState(existingOpportunity?.description || '');
  const [category, setCategory] = useState(existingOpportunity?.category || '');
  const [categoryOptions, setCategoryOptions] = useState<string[]>([]);
  const [requiredSkills, setRequiredSkills] = useState<string[]>(existingOpportunity?.requiredSkills || []);
  const [vibeTags, setVibeTags] = useState<string[]>(existingOpportunity?.vibeTags || []);
  const [location, setLocation] = useState(existingOpportunity?.location?.address || '');
  const [city, setCity] = useState(existingOpportunity?.location?.city || '');
  const [province, setProvince] = useState(existingOpportunity?.location?.province || '');
  const [pinnedCoords, setPinnedCoords] = useState<{ latitude: number; longitude: number } | null>(
    existingOpportunity?.location?.latitude && existingOpportunity?.location?.longitude
      ? { latitude: existingOpportunity.location.latitude, longitude: existingOpportunity.location.longitude }
      : null
  );
  const [startDate, setStartDate] = useState<Date>(existingOpportunity?.startDateTime?.toDate() || new Date());
  const [endDate, setEndDate] = useState<Date>(existingOpportunity?.endDateTime?.toDate() || new Date(Date.now() + 3600000));
  const [capacity, setCapacity] = useState(existingOpportunity?.capacity?.toString() || '');
  const [isRemote, setIsRemote] = useState(existingOpportunity?.location?.isRemote || false);
  const [loading, setLoading] = useState(false);
  const [isRecurring, setIsRecurring] = useState(existingOpportunity?.isRecurring || false);
  const [recurrencePattern, setRecurrencePattern] = useState<'daily' | 'weekly' | 'monthly'>(existingOpportunity?.recurrencePattern || 'weekly');
  const [recurrenceEndDate, setRecurrenceEndDate] = useState<Date>(existingOpportunity?.recurrenceEndDate?.toDate() || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000));
  const [showStartPicker, setShowStartPicker] = useState(false);
  const [showEndPicker, setShowEndPicker] = useState(false);
  const [showRecurrenceEndPicker, setShowRecurrenceEndPicker] = useState(false);
  const [mapVisible, setMapVisible] = useState(false);
  const [provincePickerVisible, setProvincePickerVisible] = useState(false);
  
  // NEW: Video meeting link state
  const [meetingLink, setMeetingLink] = useState(existingOpportunity?.meetingLink || '');
  const [isGeneratingLink, setIsGeneratingLink] = useState(false);

  const scrollRef = useRef<ScrollView>(null);

  useEffect(() => {
    let active = true;
    readAdminSettings()
      .then(settings => {
        if (active) setCategoryOptions(settings.categories.filter(Boolean));
      })
      .catch(() => {
        if (active) setCategoryOptions([]);
      });
    return () => {
      active = false;
    };
  }, []);

  // NEW: Generate Google Meet link
  const generateMeetLink = () => {
    setIsGeneratingLink(true);
    // Use a random enough nickname to avoid collisions
    const randomId = Math.random().toString(36).substring(2, 10);
    const meetUrl = `https://meet.google.com/new?hs=122&authuser=0&name=volunteer-${randomId}`;
    setMeetingLink(meetUrl);
    setIsGeneratingLink(false);
  };

  const toggleSkill = (skill: string) => {
    setRequiredSkills(prev =>
      prev.includes(skill) ? prev.filter(s => s !== skill) : [...prev, skill]
    );
  };

  const toggleVibe = (vibe: string) => {
    if (vibeTags.includes(vibe)) {
      setVibeTags(vibeTags.filter(v => v !== vibe));
    } else if (vibeTags.length < 3) {
      setVibeTags([...vibeTags, vibe]);
    } else {
      Alert.alert('Max 3 vibes', 'You can select up to 3 vibe tags for this opportunity.');
    }
  };

  const handleMapConfirm = (loc: PickedLocation) => {
    setLocation(loc.address);
    if (loc.city) setCity(loc.city);
    if (loc.province) setProvince(loc.province);
    setPinnedCoords({ latitude: loc.latitude, longitude: loc.longitude });
    setMapVisible(false);
  };

  const handleSubmit = async () => {
    if (!title.trim()) { Alert.alert('Required', 'Title is required'); return; }
    if (!description.trim()) { Alert.alert('Required', 'Description is required'); return; }
    if (!city.trim() || !province.trim()) { Alert.alert('Required', 'City and province are required'); return; }
    if (endDate <= startDate) { Alert.alert('Invalid Dates', 'End date must be after start date'); return; }
    if (isRemote && !meetingLink.trim()) {
      Alert.alert('Missing Meeting Link', 'Please generate or paste a video meeting link for this remote opportunity.');
      return;
    }
    const user = auth.currentUser;
    if (!user) { Alert.alert('Error', 'Not authenticated'); return; }

    setLoading(true);
    try {
      const opportunityData: any = {
        title: title.trim(),
        description: description.trim(),
        category: category.trim() || 'General',
        requiredSkills,
        vibeTags,
        location: {
          address: location.trim() || null,
          city: city.trim(),
          province: province.trim(),
          isRemote,
          ...(pinnedCoords && { latitude: pinnedCoords.latitude, longitude: pinnedCoords.longitude }),
        },
        startDateTime: Timestamp.fromDate(startDate),
        endDateTime: Timestamp.fromDate(endDate),
        capacity: capacity ? parseInt(capacity) : null,
        spotsFilled: existingOpportunity?.spotsFilled || 0,
        organizationId: user.uid,
        organizationName: user.displayName || 'Organization',
        status: existingOpportunity?.status || 'active',
        updatedAt: Timestamp.now(),
        isRecurring,
        meetingLink: isRemote ? meetingLink : null,  // NEW: save meeting link only for remote
        ...(isRecurring && {
          recurrencePattern,
          recurrenceEndDate: Timestamp.fromDate(recurrenceEndDate),
        }),
        ...(existingOpportunity ? {} : { createdAt: Timestamp.now() }),
      };

      let oppId = existingOpportunity?.id;
      if (existingOpportunity) {
        await updateDoc(doc(db, 'opportunities', existingOpportunity.id), opportunityData);
      } else {
        const docRef = await addDoc(collection(db, 'opportunities'), opportunityData);
        oppId = docRef.id;
      }
      if (isRecurring && oppId) {
        await generateOccurrences(oppId, startDate, recurrenceEndDate, recurrencePattern);
      }
      Alert.alert('Success', existingOpportunity ? 'Opportunity updated!' : 'Opportunity created!');
      if (onSuccess) onSuccess();
    } catch (error: any) {
      Alert.alert('Error', error.message);
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (date: Date) =>
    date.toLocaleString('en-ZA', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

  const handleCancel = () => {
    if (title || description || city || province) {
      Alert.alert('Discard Changes?', 'You have unsaved changes.', [
        { text: 'Stay', style: 'cancel' },
        { text: 'Discard', style: 'destructive', onPress: onCancel },
      ]);
    } else {
      onCancel?.();
    }
  };

  const openAndroidDateTimePicker = (current: Date, min: Date | undefined, onConfirm: (d: Date) => void) => {
    DateTimePickerAndroid.open({
      value: current, mode: 'date', minimumDate: min,
      onChange: (e, d) => {
        if (e.type === 'set' && d) {
          DateTimePickerAndroid.open({
            value: d, mode: 'time', is24Hour: false,
            onChange: (te, t) => {
              if (te.type === 'set' && t) {
                const final = new Date(d);
                final.setHours(t.getHours()); final.setMinutes(t.getMinutes());
                onConfirm(final);
              }
            },
          });
        }
      },
    });
  };

  const openStartPicker = () => Platform.OS === 'android'
    ? openAndroidDateTimePicker(startDate, new Date(), d => setStartDate(d))
    : setShowStartPicker(true);

  const openEndPicker = () => Platform.OS === 'android'
    ? openAndroidDateTimePicker(endDate, startDate, d => setEndDate(d))
    : setShowEndPicker(true);

  const openRecurrenceEndPicker = () => {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: recurrenceEndDate, mode: 'date', minimumDate: endDate,
        onChange: (e, d) => { if (e.type === 'set' && d) setRecurrenceEndDate(d); },
      });
    } else {
      setShowRecurrenceEndPicker(true);
    }
  };

  return (
    <>
      <StatusBar barStyle="light-content" />
      <ScrollView ref={scrollRef} style={s.container} contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>

        {/* ── Hero Header ── */}
        <LinearGradient colors={['#081411', '#1F7A4D', '#1F7A4D']} style={s.heroHeader} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
          <View style={s.heroDecoration1} />
          <View style={s.heroDecoration2} />
          <TouchableOpacity onPress={handleCancel} style={s.heroBack}>
            <Ionicons name="arrow-back" size={22} color="rgba(255,255,255,0.9)" />
          </TouchableOpacity>
          <View style={s.heroContent}>
            <View style={s.heroBadge}>
              <Text style={s.heroBadgeText}>{existingOpportunity ? 'EDITING' : 'NEW'}</Text>
            </View>
            <Text style={s.heroTitle}>
              {existingOpportunity ? 'Edit Opportunity' : 'Create Opportunity'}
            </Text>
            <Text style={s.heroSub}>Fill in the details to get volunteers involved</Text>
          </View>
        </LinearGradient>

        <View style={s.body}>

          {/* ── Section: Basic Info ── */}
          <SectionCard icon="📋" title="Basic Information">
            <FieldLabel required>Title</FieldLabel>
            <TextInput
              style={s.input}
              value={title}
              onChangeText={setTitle}
              placeholder="e.g., Weekend Beach Cleanup"
              placeholderTextColor="#aaa"
            />

            <FieldLabel>Category</FieldLabel>
            <TextInput
              style={s.input}
              value={category}
              onChangeText={setCategory}
              placeholder="e.g., Environment, Education"
              placeholderTextColor="#aaa"
            />
            {categoryOptions.length > 0 && (
              <View style={s.categoryChips}>
                {categoryOptions.map(option => {
                  const selected = category.trim().toLowerCase() === option.trim().toLowerCase();
                  return (
                    <TouchableOpacity
                      key={option}
                      style={[s.categoryChip, selected && s.categoryChipSelected]}
                      onPress={() => setCategory(option)}
                    >
                      <Text style={[s.categoryChipText, selected && s.categoryChipTextSelected]}>{option}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}

            <FieldLabel required>Description</FieldLabel>
            <TextInput
              style={[s.input, s.textArea]}
              value={description}
              onChangeText={setDescription}
              placeholder="Describe the volunteer work, what volunteers will do and what impact they'll make..."
              placeholderTextColor="#aaa"
              multiline
              numberOfLines={5}
            />
          </SectionCard>

          {/* ── Section: Skills ── */}
          <SectionCard icon="🛠️" title="Required Skills">
            <Text style={s.sectionNote}>
              Select all the skills volunteers should have. {requiredSkills.length > 0 && (
                <Text style={s.skillCount}>{requiredSkills.length} selected</Text>
              )}
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }}>
              <View style={{ flexDirection: 'row', paddingRight: 8 }}>
                {SKILL_OPTIONS.map(skill => {
                  const selected = requiredSkills.includes(skill);
                  return (
                    <TouchableOpacity
                      key={skill}
                      style={[s.skillChip, selected && s.skillChipSelected]}
                      onPress={() => toggleSkill(skill)}
                      activeOpacity={0.7}
                    >
                      <Text style={[s.skillLabel, selected && s.skillLabelSelected]}>{skill}</Text>
                      {selected && <Ionicons name="checkmark-circle" size={14} color="#fff" style={{ marginLeft: 4 }} />}
                    </TouchableOpacity>
                  );
                })}
              </View>
            </ScrollView>
          </SectionCard>

          {/* ── Section: Vibe Tags ── */}
          <SectionCard icon="✨" title="Vibe Tags (max 3)">
            <Text style={s.sectionNote}>
              Pick vibes that reflect the atmosphere of this opportunity.
              {vibeTags.length > 0 && <Text style={s.skillCount}> {vibeTags.length}/3 selected</Text>}
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }}>
              <View style={{ flexDirection: 'row', paddingRight: 8 }}>
                {VIBE_OPTIONS.map(vibe => {
                  const selected = vibeTags.includes(vibe);
                  return (
                    <TouchableOpacity
                      key={vibe}
                      style={[s.skillChip, selected && s.skillChipSelected]}
                      onPress={() => toggleVibe(vibe)}
                      activeOpacity={0.7}
                    >
                      <Text style={[s.skillLabel, selected && s.skillLabelSelected]}>{vibe}</Text>
                      {selected && <Ionicons name="checkmark-circle" size={14} color="#fff" style={{ marginLeft: 4 }} />}
                    </TouchableOpacity>
                  );
                })}
              </View>
            </ScrollView>
          </SectionCard>

          {/* ── Section: Location ── */}
          <SectionCard icon="📍" title="Location">
            <View style={s.toggleRow}>
              <View style={s.toggleInfo}>
                <Text style={s.toggleLabel}>Remote / Online</Text>
                <Text style={s.toggleSub}>Volunteers can participate from anywhere</Text>
              </View>
              <Switch
                value={isRemote}
                onValueChange={setIsRemote}
                trackColor={{ false: '#ddd', true: '#A5D6A7' }}
                thumbColor={isRemote ? '#1F7A4D' : '#f0f0f0'}
              />
            </View>

            {!isRemote && (
              <>
                <TouchableOpacity style={s.mapPickerBtn} onPress={() => setMapVisible(true)} activeOpacity={0.85}>
                  <LinearGradient colors={['#EEF6EF', '#C8E6C9']} style={s.mapPickerGradient}>
                    <View style={s.mapPickerIcon}>
                      <Ionicons name="map" size={24} color="#1F7A4D" />
                    </View>
                    <View style={s.mapPickerText}>
                      <Text style={s.mapPickerTitle}>
                        {pinnedCoords ? '✅ Location Pinned on Map' : '📌 Pick Location on Map'}
                      </Text>
                      <Text style={s.mapPickerSub}>
                        {pinnedCoords
                          ? `${city || 'Location selected'} — tap to change`
                          : 'Tap to open map and pin the exact location'}
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color="#1F7A4D" />
                  </LinearGradient>
                </TouchableOpacity>

                <FieldLabel>Street Address (auto‑filled)</FieldLabel>
                <TextInput
                  style={s.input}
                  value={location}
                  onChangeText={setLocation}
                  placeholder="Auto‑filled from map or type manually"
                  placeholderTextColor="#aaa"
                />
              </>
            )}

            {/* ── NEW: Remote meeting link section ── */}
            {isRemote && (
              <View style={s.remoteMeetingSection}>
                <FieldLabel required>Video Call Meeting Link</FieldLabel>
                <View style={s.meetingRow}>
                  <TextInput
                    style={[s.input, s.meetingInput]}
                    value={meetingLink}
                    onChangeText={setMeetingLink}
                    placeholder="Paste Google Meet / Zoom link"
                    placeholderTextColor="#aaa"
                    autoCapitalize="none"
                  />
                  <TouchableOpacity
                    style={s.generateMeetBtn}
                    onPress={generateMeetLink}
                    disabled={isGeneratingLink}
                  >
                    <Ionicons name="videocam" size={20} color="#1F7A4D" />
                    <Text style={s.generateMeetText}>Generate</Text>
                  </TouchableOpacity>
                </View>
                <Text style={s.meetingHint}>
                  Volunteers will see a "Join Meeting" button on the dashboard.
                </Text>
              </View>
            )}

            <View style={s.twoCol}>
              <View style={s.flex1}>
                <FieldLabel required>City</FieldLabel>
                <TextInput
                  style={s.input}
                  value={city}
                  onChangeText={setCity}
                  placeholder="Auto‑filled from map"
                  placeholderTextColor="#aaa"
                />
              </View>
              <View style={[s.flex1, { marginLeft: 12 }]}>
                <FieldLabel required>Province</FieldLabel>
                <TouchableOpacity style={[s.input, s.provinceBtn]} onPress={() => setProvincePickerVisible(true)}>
                  <Text style={province ? s.provinceBtnText : s.provincePlaceholder}>
                    {province || 'Select province'}
                  </Text>
                  <Ionicons name="chevron-down" size={16} color="#888" />
                </TouchableOpacity>
              </View>
            </View>
          </SectionCard>

          {/* ── Section: Schedule & Capacity ── */}
          <SectionCard icon="🗓️" title="Schedule & Capacity">
            <FieldLabel required>Start Date & Time</FieldLabel>
            <TouchableOpacity style={s.dateBtn} onPress={openStartPicker}>
              <View style={s.dateBtnIcon}>
                <Ionicons name="calendar-outline" size={18} color="#1F7A4D" />
              </View>
              <Text style={s.dateBtnText}>{formatDate(startDate)}</Text>
              <Ionicons name="chevron-forward" size={16} color="#aaa" />
            </TouchableOpacity>

            <FieldLabel required>End Date & Time</FieldLabel>
            <TouchableOpacity style={s.dateBtn} onPress={openEndPicker}>
              <View style={s.dateBtnIcon}>
                <Ionicons name="time-outline" size={18} color="#1F7A4D" />
              </View>
              <Text style={s.dateBtnText}>{formatDate(endDate)}</Text>
              <Ionicons name="chevron-forward" size={16} color="#aaa" />
            </TouchableOpacity>

            <FieldLabel>Volunteer Capacity</FieldLabel>
            <View style={s.capacityRow}>
              <TextInput
                style={[s.input, s.capacityInput]}
                value={capacity}
                onChangeText={setCapacity}
                placeholder="e.g., 20"
                placeholderTextColor="#aaa"
                keyboardType="numeric"
              />
              <Text style={s.capacityUnit}>volunteers</Text>
            </View>
          </SectionCard>

          {/* ── Section: Recurring ── */}
          <SectionCard icon="🔁" title="Recurring Event">
            <View style={s.toggleRow}>
              <View style={s.toggleInfo}>
                <Text style={s.toggleLabel}>Make this recurring</Text>
                <Text style={s.toggleSub}>Automatically repeat this event</Text>
              </View>
              <Switch
                value={isRecurring}
                onValueChange={setIsRecurring}
                trackColor={{ false: '#ddd', true: '#A5D6A7' }}
                thumbColor={isRecurring ? '#1F7A4D' : '#f0f0f0'}
              />
            </View>

            {isRecurring && (
              <View style={s.recurringPanel}>
                <FieldLabel>Repeat Pattern</FieldLabel>
                <View style={s.patternRow}>
                  {(['daily', 'weekly', 'monthly'] as const).map(p => (
                    <TouchableOpacity
                      key={p}
                      style={[s.patternChip, recurrencePattern === p && s.patternChipActive]}
                      onPress={() => setRecurrencePattern(p)}
                    >
                      <Text style={[s.patternChipText, recurrencePattern === p && s.patternChipTextActive]}>
                        {p === 'daily' ? '📆 Daily' : p === 'weekly' ? '📅 Weekly' : '🗓 Monthly'}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <FieldLabel>Ends On</FieldLabel>
                <TouchableOpacity style={s.dateBtn} onPress={openRecurrenceEndPicker}>
                  <View style={s.dateBtnIcon}>
                    <Ionicons name="flag-outline" size={18} color="#1F7A4D" />
                  </View>
                  <Text style={s.dateBtnText}>{recurrenceEndDate.toLocaleDateString('en-ZA', { year: 'numeric', month: 'long', day: 'numeric' })}</Text>
                  <Ionicons name="chevron-forward" size={16} color="#aaa" />
                </TouchableOpacity>
              </View>
            )}
          </SectionCard>

          {/* ── Action Buttons ── */}
          <View style={s.actions}>
            <TouchableOpacity style={s.cancelBtn} onPress={handleCancel} disabled={loading}>
              <Text style={s.cancelBtnText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.submitBtn} onPress={handleSubmit} disabled={loading}>
              <LinearGradient colors={['#1F7A4D', '#081411']} style={s.submitGradient}>
                {loading
                  ? <ActivityIndicator color="#fff" />
                  : <>
                      <Ionicons name={existingOpportunity ? 'save-outline' : 'add-circle-outline'} size={20} color="#fff" style={{ marginRight: 8 }} />
                      <Text style={s.submitBtnText}>{existingOpportunity ? 'Update' : 'Create Opportunity'}</Text>
                    </>}
              </LinearGradient>
            </TouchableOpacity>
          </View>

        </View>{/* end body */}

        {/* ── iOS Date Pickers ── */}
        {Platform.OS === 'ios' && showStartPicker && (
          <DateTimePicker value={startDate} mode="datetime" display="spinner"
            onChange={(e, d) => { setShowStartPicker(false); if (e.type === 'set' && d) setStartDate(d); }}
            minimumDate={new Date()} />
        )}
        {Platform.OS === 'ios' && showEndPicker && (
          <DateTimePicker value={endDate} mode="datetime" display="spinner"
            onChange={(e, d) => { setShowEndPicker(false); if (e.type === 'set' && d) setEndDate(d); }}
            minimumDate={startDate} />
        )}
        {Platform.OS === 'ios' && showRecurrenceEndPicker && (
          <DateTimePicker value={recurrenceEndDate} mode="date" display="spinner"
            onChange={(e, d) => { setShowRecurrenceEndPicker(false); if (e.type === 'set' && d) setRecurrenceEndDate(d); }}
            minimumDate={endDate} />
        )}

      </ScrollView>

      {/* ── Map Modal ── */}
      <MapLocationPicker
        visible={mapVisible}
        onClose={() => setMapVisible(false)}
        onConfirm={handleMapConfirm}
        initialRegion={pinnedCoords || undefined}
      />

      {/* ── Province Picker Modal ── */}
      <Modal visible={provincePickerVisible} transparent animationType="slide" onRequestClose={() => setProvincePickerVisible(false)}>
        <View style={s.provinceOverlay}>
          <View style={s.provinceSheet}>
            <View style={s.provinceHandle} />
            <Text style={s.provinceTitle}>Select Province</Text>
            <ScrollView showsVerticalScrollIndicator={false}>
              {SA_PROVINCES.map(p => (
                <TouchableOpacity
                  key={p}
                  style={[s.provinceItem, province === p && s.provinceItemActive]}
                  onPress={() => { setProvince(p); setProvincePickerVisible(false); }}
                >
                  <Text style={[s.provinceItemText, province === p && s.provinceItemTextActive]}>{p}</Text>
                  {province === p && <Ionicons name="checkmark-circle" size={20} color="#1F7A4D" />}
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

// ─── Reusable sub-components ─────────────────────────────────────────────────
function SectionCard({ icon, title, children }: { icon: string; title: string; children: React.ReactNode }) {
  return (
    <View style={s.sectionCard}>
      <View style={s.sectionCardHeader}>
        <Text style={s.sectionCardEmoji}>{icon}</Text>
        <Text style={s.sectionCardTitle}>{title}</Text>
      </View>
      {children}
    </View>
  );
}

function FieldLabel({ children, required }: { children: React.ReactNode; required?: boolean }) {
  return (
    <Text style={s.fieldLabel}>
      {children}{required && <Text style={s.requiredStar}> *</Text>}
    </Text>
  );
}

// ─── Map styles ───────────────────────────────────────────────────────────────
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

// ─── Main styles ──────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#062E1C' },
  content: { paddingBottom: 50 },

  // Hero header
  heroHeader: {
    paddingTop: Platform.OS === 'ios' ? 58 : 48,
    paddingBottom: 36,
    paddingHorizontal: 24,
    overflow: 'hidden',
  },
  heroDecoration1: {
    position: 'absolute', width: 200, height: 200,
    borderRadius: 100, backgroundColor: 'rgba(255,255,255,0.06)',
    top: -60, right: -40,
  },
  heroDecoration2: {
    position: 'absolute', width: 140, height: 140,
    borderRadius: 70, backgroundColor: 'rgba(255,255,255,0.05)',
    bottom: -30, left: 20,
  },
  heroBack: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center', justifyContent: 'center',
    marginBottom: 16,
  },
  heroContent: {},
  heroBadge: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.22)',
    paddingHorizontal: 12, paddingVertical: 4,
    borderRadius: 20, marginBottom: 10,
  },
  heroBadgeText: { fontSize: 11, fontWeight: '800', color: '#fff', letterSpacing: 1.5 },
  heroTitle: { fontSize: 32, fontWeight: '900', color: '#fff', letterSpacing: -0.5, lineHeight: 38 },
  heroSub: { fontSize: 14, color: 'rgba(255,255,255,0.75)', marginTop: 6 },

  // Body
  body: { paddingHorizontal: 16, paddingTop: 20 },

  // Section card
  sectionCard: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 20,
    marginBottom: 16,
    shadowColor: '#081411',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 3,
  },
  sectionCardHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 18 },
  sectionCardEmoji: { fontSize: 22, marginRight: 10 },
  sectionCardTitle: { fontSize: 17, fontWeight: '800', color: '#1B3A1F', letterSpacing: -0.3 },

  sectionNote: { fontSize: 13, color: '#888', marginBottom: 14 },
  skillCount: { color: '#1F7A4D', fontWeight: '700' },

  // Field label
  fieldLabel: { fontSize: 13, fontWeight: '600', color: '#555', marginBottom: 8, marginTop: 14, textTransform: 'uppercase', letterSpacing: 0.5 },
  requiredStar: { color: '#d32f2f' },

  // Input
  input: {
    borderWidth: 1.5,
    borderColor: '#E8F0E8',
    borderRadius: 12,
    padding: 14,
    fontSize: 15,
    backgroundColor: '#EAF5E7',
    color: '#1a1a1a',
    marginBottom: 4,
  },
  textArea: { minHeight: 110, textAlignVertical: 'top' },
  categoryChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
    marginBottom: 4,
  },
  categoryChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#A5D6A7',
    backgroundColor: '#F1F8EF',
  },
  categoryChipSelected: {
    backgroundColor: '#1F7A4D',
    borderColor: '#1F7A4D',
  },
  categoryChipText: { fontSize: 12, fontWeight: '700', color: '#1B5E20' },
  categoryChipTextSelected: { color: '#fff' },

  // Skill chips
  skillChip: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 14, paddingVertical: 10,
    borderRadius: 30,
    borderWidth: 1.5,
    borderColor: '#E0EBE0',
    backgroundColor: '#F1F8EF',
    marginRight: 10,
    marginBottom: 6,
  },
  skillChipSelected: { backgroundColor: '#1F7A4D', borderColor: '#1F7A4D' },
  skillLabel: { fontSize: 13, color: '#1B3A1F', fontWeight: '600' },
  skillLabelSelected: { color: '#fff', fontWeight: '600' },

  // Toggle row
  toggleRow: {
    flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F1F8EF',
    padding: 14, borderRadius: 14,
    marginBottom: 16,
    borderWidth: 1.5, borderColor: '#E8F0E8',
  },
  toggleInfo: { flex: 1, marginRight: 12 },
  toggleLabel: { fontSize: 15, fontWeight: '700', color: '#1B3A1F' },
  toggleSub: { fontSize: 12, color: '#4D6B4A', marginTop: 2 },

  // Map picker
  mapPickerBtn: { marginBottom: 16, borderRadius: 16, overflow: 'hidden' },
  mapPickerGradient: {
    flexDirection: 'row', alignItems: 'center',
    padding: 16, borderRadius: 16,
    borderWidth: 1.5, borderColor: '#A5D6A7',
  },
  mapPickerIcon: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: 'rgba(46,125,50,0.12)',
    alignItems: 'center', justifyContent: 'center',
    marginRight: 14,
  },
  mapPickerText: { flex: 1 },
  mapPickerTitle: { fontSize: 15, fontWeight: '700', color: '#081411' },
  mapPickerSub: { fontSize: 12, color: '#558B2F', marginTop: 3 },

  // Two columns
  twoCol: { flexDirection: 'row', marginTop: 4 },
  flex1: { flex: 1 },
  provinceBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  provinceBtnText: { fontSize: 15, color: '#1a1a1a' },
  provincePlaceholder: { fontSize: 15, color: '#aaa' },

  // Date button
  dateBtn: {
    flexDirection: 'row', alignItems: 'center',
    borderWidth: 1.5, borderColor: '#E8F0E8',
    borderRadius: 12, padding: 14,
    backgroundColor: '#EAF5E7', marginBottom: 4,
  },
  dateBtnIcon: {
    width: 32, height: 32, borderRadius: 16,
    backgroundColor: '#EEF6EF',
    alignItems: 'center', justifyContent: 'center',
    marginRight: 12,
  },
  dateBtnText: { flex: 1, fontSize: 15, color: '#1a1a1a', fontWeight: '500' },

  // Capacity
  capacityRow: { flexDirection: 'row', alignItems: 'center' },
  capacityInput: { width: 100, marginRight: 12 },
  capacityUnit: { fontSize: 15, color: '#666', fontWeight: '500' },

  // Recurring
  recurringPanel: {
    backgroundColor: '#F1F8EF', borderRadius: 14,
    padding: 16, marginTop: 4,
    borderWidth: 1.5, borderColor: '#E8F0E8',
  },
  patternRow: { flexDirection: 'row', marginBottom: 4 },
  patternChip: {
    flex: 1, alignItems: 'center', paddingVertical: 10,
    borderRadius: 12, borderWidth: 1.5, borderColor: '#E0EBE0',
    backgroundColor: '#fff', marginRight: 8,
  },
  patternChipActive: { backgroundColor: '#1F7A4D', borderColor: '#1F7A4D' },
  patternChipText: { fontSize: 13, color: '#555', fontWeight: '600' },
  patternChipTextActive: { color: '#fff' },

  // Actions
  actions: { flexDirection: 'row', marginTop: 8, marginBottom: 20 },
  cancelBtn: {
    flex: 1, paddingVertical: 16, borderRadius: 14,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#fff', borderWidth: 1.5, borderColor: '#ddd',
    marginRight: 12,
  },
  cancelBtnText: { fontSize: 15, fontWeight: '600', color: '#666' },
  submitBtn: { flex: 2, borderRadius: 14, overflow: 'hidden' },
  submitGradient: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    paddingVertical: 16,
  },
  submitBtnText: { fontSize: 16, fontWeight: '700', color: '#fff' },

  // Province picker
  provinceOverlay: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end',
  },
  provinceSheet: {
    backgroundColor: '#fff', borderTopLeftRadius: 28, borderTopRightRadius: 28,
    padding: 24, maxHeight: SCREEN_HEIGHT * 0.65,
  },
  provinceHandle: {
    width: 40, height: 4, borderRadius: 2,
    backgroundColor: '#ddd', alignSelf: 'center', marginBottom: 20,
  },
  provinceTitle: { fontSize: 20, fontWeight: '800', color: '#1a1a1a', marginBottom: 16 },
  provinceItem: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: '#f0f0f0',
  },
  provinceItemActive: { backgroundColor: '#062E1C', borderRadius: 10, paddingHorizontal: 8 },
  provinceItemText: { fontSize: 16, color: '#333', fontWeight: '500' },
  provinceItemTextActive: { color: '#1F7A4D', fontWeight: '700' },

  // NEW: Remote meeting styles
  remoteMeetingSection: {
    marginTop: 16,
    paddingTop: 12,
    borderTopWidth: 1.5,
    borderTopColor: '#E8F0E8',
  },
  meetingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 4,
  },
  meetingInput: {
    flex: 1,
  },
  generateMeetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EEF6EF',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#A5D6A7',
  },
  generateMeetText: {
    marginLeft: 6,
    fontWeight: '600',
    color: '#1F7A4D',
  },
  meetingHint: {
    fontSize: 12,
    color: '#666',
    marginTop: 8,
    marginBottom: 4,
  },
});
