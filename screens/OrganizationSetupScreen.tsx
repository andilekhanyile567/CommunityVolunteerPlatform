// screens/OrganizationSetupScreen.tsx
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
} from 'react-native';
import { doc, updateDoc } from 'firebase/firestore';
import { auth, db } from '../firebaseConfig';
import { premiumTheme as PT } from '../utils/theme';

const FOCUS_AREAS = [
  'Education', 'Environment', 'Health', 'Animal Welfare',
  'Community Development', 'Arts & Culture', 'Elderly Care',
  'Youth Programs', 'Disaster Relief', 'Hunger & Food Security',
  'Mental Health', 'Disability Support', 'Women Empowerment',
  'LGBTQ+ Support', 'Refugee Support', 'Homelessness'
];

interface OrganizationSetupScreenProps {
  onComplete?: () => void;
}

export default function OrganizationSetupScreen({ onComplete }: OrganizationSetupScreenProps) {
  const [orgName, setOrgName] = useState('');
  const [description, setDescription] = useState('');
  const [selectedFocusAreas, setSelectedFocusAreas] = useState<string[]>([]);
  const [streetAddress, setStreetAddress] = useState('');
  const [city, setCity] = useState('');
  const [province, setProvince] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [primaryPhone, setPrimaryPhone] = useState('');
  const [landline, setLandline] = useState('');
  const [email, setEmail] = useState('');
  const [website, setWebsite] = useState('');
  const [loading, setLoading] = useState(false);

  const toggleFocusArea = (area: string) => {
    setSelectedFocusAreas(prev => 
      prev.includes(area) ? prev.filter(a => a !== area) : [...prev, area]
    );
  };

  const handleSave = async () => {
    if (!orgName.trim()) { Alert.alert('Required', 'Organization name is required'); return; }
    if (selectedFocusAreas.length === 0) { Alert.alert('Required', 'Please select at least one focus area'); return; }
    if (!description.trim()) { Alert.alert('Required', 'Description is required'); return; }
    if (!streetAddress.trim() || !city.trim() || !province.trim()) { Alert.alert('Required', 'Street address, city, and province are required'); return; }
    if (!primaryPhone.trim()) { Alert.alert('Required', 'Primary phone number is required'); return; }

    const user = auth.currentUser;
    if (!user) { Alert.alert('Error', 'User not authenticated'); return; }

    setLoading(true);
    try {
      const fullAddress = `${streetAddress.trim()}, ${city.trim()}, ${province.trim()}${postalCode ? ' ' + postalCode.trim() : ''}`;
      
      await updateDoc(doc(db, 'users', user.uid), {
        orgName: orgName.trim(),
        focusAreas: selectedFocusAreas,
        description: description.trim(),
        address: {
          street: streetAddress.trim(),
          city: city.trim(),
          province: province.trim(),
          postalCode: postalCode.trim() || null,
          full: fullAddress,
        },
        primaryPhone: primaryPhone.trim(),
        landline: landline.trim() || null,
        contactEmail: email.trim() || user.email,
        website: website.trim() || null,
        profileCompleted: true,
        updatedAt: new Date(),
      });

      Alert.alert('Success', 'Organization profile completed!');
      if (onComplete) onComplete();
    } catch (error: any) {
      Alert.alert('Error', error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Organization Profile</Text>
      <Text style={styles.subtitle}>Tell us about your organization</Text>

      <SectionTitle title="Basic Information" />
      
      <Label required>Organization Name</Label>
      <TextInput style={styles.input} value={orgName} onChangeText={setOrgName} placeholder="e.g., Greenpeace Africa" />

      <SectionTitle title="Focus Areas" />
      <Text style={styles.helperText}>
        Select the areas your organization works in. This helps match you with volunteers who share these interests.
      </Text>
      <Label required>What does your organization focus on?</Label>
      <View style={styles.chipGrid}>
        {FOCUS_AREAS.map(area => (
          <TouchableOpacity
            key={area}
            style={[styles.chip, selectedFocusAreas.includes(area) && styles.chipSelected]}
            onPress={() => toggleFocusArea(area)}
            activeOpacity={0.7}
          >
            <Text style={[styles.chipText, selectedFocusAreas.includes(area) && styles.chipTextSelected]}>
              {area}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <Label required>Description</Label>
      <TextInput
        style={[styles.input, styles.textArea]}
        value={description}
        onChangeText={setDescription}
        placeholder="Describe your organization's mission and activities..."
        multiline
        numberOfLines={5}
      />

      <SectionTitle title="Address" />
      
      <Label required>Street Address</Label>
      <TextInput style={styles.input} value={streetAddress} onChangeText={setStreetAddress} placeholder="e.g., 123 Main Street" />

      <Label required>City / Town</Label>
      <TextInput style={styles.input} value={city} onChangeText={setCity} placeholder="e.g., Durban" />

      <Label required>Province</Label>
      <TextInput style={styles.input} value={province} onChangeText={setProvince} placeholder="e.g., KwaZulu-Natal" />

      <Label>Postal Code (optional)</Label>
      <TextInput style={styles.input} value={postalCode} onChangeText={setPostalCode} placeholder="e.g., 4001" keyboardType="numeric" />

      <SectionTitle title="Contact Information" />
      
      <Label required>Primary Phone (Mobile/Office)</Label>
      <TextInput style={styles.input} value={primaryPhone} onChangeText={setPrimaryPhone} placeholder="+27 123 456 789" keyboardType="phone-pad" />

      <Label>Landline (optional)</Label>
      <TextInput style={styles.input} value={landline} onChangeText={setLandline} placeholder="+27 31 123 4567" keyboardType="phone-pad" />

      <Label>Contact Email (optional)</Label>
      <TextInput style={styles.input} value={email} onChangeText={setEmail} placeholder="contact@organization.org" keyboardType="email-address" autoCapitalize="none" />

      <Label>Website (optional)</Label>
      <TextInput style={styles.input} value={website} onChangeText={setWebsite} placeholder="https://www.example.org" autoCapitalize="none" keyboardType="url" />

      <TouchableOpacity style={[styles.button, loading && styles.buttonDisabled]} onPress={handleSave} disabled={loading}>
        {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Save & Continue</Text>}
      </TouchableOpacity>
      
      <Text style={styles.requiredNote}>* Required fields</Text>
    </ScrollView>
  );
}

const SectionTitle = ({ title }: { title: string }) => (
  <View style={styles.sectionHeader}>
    <Text style={styles.sectionTitle}>{title}</Text>
    <View style={styles.sectionDivider} />
  </View>
);

const Label = ({ children, required }: { children: React.ReactNode; required?: boolean }) => (
  <Text style={styles.label}>
    {children} {required && <Text style={styles.requiredStar}>*</Text>}
  </Text>
);

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: PT.canvas },
  content: { padding: 20, paddingBottom: 50 },
  title: { fontSize: 30, fontWeight: '900', color: PT.ink, marginBottom: 8 },
  subtitle: { fontSize: 16, color: PT.sub, marginBottom: 24 },
  helperText: { fontSize: 14, color: PT.emerald, marginBottom: 12, fontStyle: 'italic' },
  sectionHeader: { marginTop: 24, marginBottom: 16 },
  sectionTitle: { fontSize: 18, fontWeight: '800', color: PT.text },
  sectionDivider: { height: 3, backgroundColor: PT.gold, width: 44, marginTop: 5, borderRadius: 3 },
  label: { fontSize: 15, fontWeight: '700', color: PT.sub, marginBottom: 6, marginTop: 12 },
  requiredStar: { color: PT.coral },
  input: { borderWidth: 1, borderColor: PT.border, borderRadius: 14, padding: 13, fontSize: 16, backgroundColor: PT.surface, color: PT.text, marginBottom: 4 },
  textArea: { minHeight: 100, textAlignVertical: 'top' },
  chipGrid: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 16 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 30, borderWidth: 1, borderColor: PT.border, marginRight: 8, marginBottom: 10, backgroundColor: '#DDEEDB' },
  chipSelected: { backgroundColor: PT.ink2, borderColor: PT.gold },
  chipText: { fontSize: 14, color: PT.text },
  chipTextSelected: { color: '#fff', fontWeight: '500' },
  button: { backgroundColor: PT.gold, paddingVertical: 16, borderRadius: 16, alignItems: 'center', marginTop: 32 },
  buttonDisabled: { opacity: 0.7 },
  buttonText: { color: '#fff', fontSize: 18, fontWeight: '600' },
  requiredNote: { fontSize: 12, color: PT.muted, textAlign: 'center', marginTop: 16 },
});
