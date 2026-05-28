// screens/ProfileSetupScreen.tsx
import React, { useState } from 'react';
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
  StatusBar,
} from 'react-native';
import { doc, updateDoc } from 'firebase/firestore';
import { auth, db } from '../firebaseConfig';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { premiumShadow, premiumTheme as PT } from '../utils/theme';

// ==================== Deduplicated Skill & Interest Options ====================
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

const GENDER_OPTIONS = ['Male', 'Female', 'Non-binary', 'Prefer not to say'];

interface ProfileSetupScreenProps {
  onComplete?: () => void;
}

export default function ProfileSetupScreen({ onComplete }: ProfileSetupScreenProps) {
  const [displayName, setDisplayName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [gender, setGender] = useState('');
  const [city, setCity] = useState('');
  const [province, setProvince] = useState('');
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [selectedInterests, setSelectedInterests] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  const toggleSkill = (skill: string) => {
    setSelectedSkills(prev => prev.includes(skill) ? prev.filter(s => s !== skill) : [...prev, skill]);
  };

  const toggleInterest = (interest: string) => {
    setSelectedInterests(prev => prev.includes(interest) ? prev.filter(i => i !== interest) : [...prev, interest]);
  };

  const handleSave = async () => {
    if (!displayName || !phoneNumber || !gender || !city || !province || selectedSkills.length === 0 || selectedInterests.length === 0) {
      Alert.alert('Required', 'Please fill all required fields');
      return;
    }

    const user = auth.currentUser;
    if (!user) return;

    setLoading(true);
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        displayName: displayName.trim(),
        phoneNumber: phoneNumber.trim(),
        gender,
        skills: selectedSkills,
        interests: selectedInterests,
        location: {
          city: city.trim(),
          province: province.trim(),
        },
        profileCompleted: true,
        updatedAt: new Date(),
        stats: {
          totalHours: 0,
          totalPoints: 0,
          completedOpportunities: 0,
          peopleHelped: 0,
          co2Offset: 0,
          currentStreak: 0,
          longestStreak: 0,
        },
      });

      Alert.alert('Success', 'Profile completed!');
      if (onComplete) onComplete();
    } catch (error: any) {
      Alert.alert('Error', error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <StatusBar barStyle="light-content" />
      <ScrollView style={s.container} contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        {/* ── Hero Header ── */}
        <LinearGradient colors={PT.headerGradient} style={s.heroHeader} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
          <View style={s.heroDecoration1} />
          <View style={s.heroDecoration2} />
          <View style={s.heroContent}>
            <View style={s.heroBadge}>
              <Text style={s.heroBadgeText}>STEP 2 OF 2</Text>
            </View>
            <Text style={s.heroTitle}>Complete Your Profile</Text>
            <Text style={s.heroSub}>Tell us a bit about yourself so we can match you with the perfect opportunities.</Text>
          </View>
        </LinearGradient>

        <View style={s.body}>
          {/* ── Basic Info ── */}
          <View style={s.card}>
            <Text style={s.cardTitle}>👤 Basic Information</Text>

            <Label required>Full Name</Label>
            <TextInput style={s.input} value={displayName} onChangeText={setDisplayName} placeholder="Your full name" placeholderTextColor="#aaa" />

            <Label required>Phone Number</Label>
            <TextInput style={s.input} value={phoneNumber} onChangeText={setPhoneNumber} placeholder="+27 123 456 789" placeholderTextColor="#aaa" keyboardType="phone-pad" />

            <Label required>City</Label>
            <TextInput style={s.input} value={city} onChangeText={setCity} placeholder="e.g., Durban" placeholderTextColor="#aaa" />

            <Label required>Province</Label>
            <TextInput style={s.input} value={province} onChangeText={setProvince} placeholder="e.g., KwaZulu-Natal" placeholderTextColor="#aaa" />

            <Label required>Gender</Label>
            <View style={s.chipRow}>
              {GENDER_OPTIONS.map(opt => (
                <TouchableOpacity key={opt} style={[s.chip, gender === opt && s.chipSelected]} onPress={() => setGender(opt)}>
                  <Text style={[s.chipText, gender === opt && s.chipTextSelected]}>{opt}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* ── Skills ── */}
          <View style={s.card}>
            <Text style={s.cardTitle}>
              🛠️ Your Skills {selectedSkills.length > 0 && <Text style={s.selectedCount}>({selectedSkills.length})</Text>}
            </Text>
            <Text style={s.hint}>Select all the skills you can bring. This helps match you with relevant opportunities.</Text>
            <View style={s.chipRow}>
              {SKILL_OPTIONS.map(skill => (
                <TouchableOpacity
                  key={skill}
                  style={[s.chip, selectedSkills.includes(skill) && s.chipSelected]}
                  onPress={() => toggleSkill(skill)}
                >
                  <Text style={[s.chipText, selectedSkills.includes(skill) && s.chipTextSelected]}>{skill}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* ── Interests ── */}
          <View style={s.card}>
            <Text style={s.cardTitle}>
              ❤️ Causes You Care About {selectedInterests.length > 0 && <Text style={s.selectedCount}>({selectedInterests.length})</Text>}
            </Text>
            <Text style={s.hint}>What causes are you passionate about?</Text>
            <View style={s.chipRow}>
              {INTEREST_OPTIONS.map(interest => (
                <TouchableOpacity
                  key={interest}
                  style={[s.chip, selectedInterests.includes(interest) && s.chipSelected]}
                  onPress={() => toggleInterest(interest)}
                >
                  <Text style={[s.chipText, selectedInterests.includes(interest) && s.chipTextSelected]}>{interest}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* ── Submit ── */}
          <TouchableOpacity style={s.submitBtn} onPress={handleSave} disabled={loading}>
            <LinearGradient colors={PT.buttonGradient} style={s.submitGradient}>
              {loading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <>
                  <Ionicons name="checkmark-circle" size={20} color="#fff" style={{ marginRight: 8 }} />
                  <Text style={s.submitText}>Save & Continue</Text>
                </>
              )}
            </LinearGradient>
          </TouchableOpacity>

          <Text style={s.requiredNote}>* All fields are required</Text>
        </View>
      </ScrollView>
    </>
  );
}

// ==================== Helper Components ====================
const Label = ({ children, required }: { children: React.ReactNode; required?: boolean }) => (
  <Text style={s.label}>
    {children}{required && <Text style={s.requiredStar}> *</Text>}
  </Text>
);

// ==================== Styles ====================
const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: PT.canvas },
  content: { paddingBottom: 50 },

  heroHeader: {
    paddingTop: Platform.OS === 'ios' ? 58 : 48,
    paddingBottom: 36,
    paddingHorizontal: 24,
    overflow: 'hidden',
  },
  heroDecoration1: {
    position: 'absolute', width: 200, height: 200,
    borderRadius: 100, backgroundColor: 'rgba(217,164,65,0.12)',
    top: -60, right: -40,
  },
  heroDecoration2: {
    position: 'absolute', width: 140, height: 140,
    borderRadius: 70, backgroundColor: 'rgba(255,254,250,0.08)',
    bottom: -30, left: 20,
  },
  heroContent: {},
  heroBadge: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(217,164,65,0.18)',
    paddingHorizontal: 12, paddingVertical: 4,
    borderRadius: 20, marginBottom: 10,
  },
  heroBadgeText: { fontSize: 11, fontWeight: '800', color: PT.goldSoft, letterSpacing: 1.5 },
  heroTitle: { fontSize: 32, fontWeight: '900', color: PT.white, letterSpacing: 0, lineHeight: 38 },
  heroSub: { fontSize: 14, color: 'rgba(255,255,255,0.75)', marginTop: 6 },

  body: { paddingHorizontal: 16, paddingTop: 20 },

  card: {
    backgroundColor: PT.surface,
    borderRadius: 18,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: PT.border,
    ...premiumShadow,
    shadowOpacity: 0.08,
  },
  cardTitle: { fontSize: 18, fontWeight: '800', color: PT.ink2, marginBottom: 16 },
  selectedCount: { fontSize: 14, color: PT.gold, fontWeight: '700' },
  hint: { fontSize: 14, color: PT.sub, marginBottom: 14 },

  label: { fontSize: 13, fontWeight: '700', color: PT.sub, marginBottom: 8, marginTop: 14, textTransform: 'uppercase', letterSpacing: 0.5 },
  requiredStar: { color: PT.coral },
  input: {
    borderWidth: 1.5,
    borderColor: PT.border,
    borderRadius: 12,
    padding: 14,
    fontSize: 15,
    backgroundColor: '#EAF5E7',
    color: PT.text,
    marginBottom: 4,
  },

  chipRow: { flexDirection: 'row', flexWrap: 'wrap' },
  chip: {
    paddingHorizontal: 14, paddingVertical: 8,
    borderRadius: 30, borderWidth: 1.5, borderColor: PT.border,
    backgroundColor: '#DDEEDB',
    marginRight: 8, marginBottom: 10,
  },
  chipSelected: { backgroundColor: PT.ink2, borderColor: PT.gold },
  chipText: { fontSize: 13, color: PT.text, fontWeight: '500' },
  chipTextSelected: { color: '#fff', fontWeight: '700' },

  submitBtn: { marginTop: 8, borderRadius: 16, overflow: 'hidden' },
  submitGradient: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    paddingVertical: 18,
  },
  submitText: { fontSize: 17, fontWeight: '700', color: '#fff' },
  requiredNote: { fontSize: 12, color: PT.muted, textAlign: 'center', marginTop: 16 },
});
