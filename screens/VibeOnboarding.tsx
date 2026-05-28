import React, { useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView, SafeAreaView, Alert
} from 'react-native';
import { doc, updateDoc } from 'firebase/firestore';
import { auth, db } from '../firebaseConfig';
import { LinearGradient } from 'expo-linear-gradient';

const VIBE_TAGS = [
  '🌿 Outdoors', '💻 Tech‑Heavy', '🐾 Animal Lover', '🤫 Quiet/Introverted',
  '🎉 Social', '🎨 Creative', '💪 Physical', '🌍 Remote‑Friendly',
  '🧠 Mentorship', '🏥 Healthcare', '📚 Education', '🥾 Adventure',
];

interface VibeOnboardingProps {
  onComplete: () => void;
}

export default function VibeOnboarding({ onComplete }: VibeOnboardingProps) {
  const [selectedVibes, setSelectedVibes] = useState<string[]>([]);

  const toggleVibe = (vibe: string) => {
    if (selectedVibes.includes(vibe)) {
      setSelectedVibes(selectedVibes.filter(v => v !== vibe));
    } else {
      setSelectedVibes([...selectedVibes, vibe]);
    }
  };

  const handleContinue = async () => {
    if (!auth.currentUser) return;
    try {
      const userRef = doc(db, 'users', auth.currentUser.uid);
      await updateDoc(userRef, { vibes: selectedVibes });
      onComplete();
    } catch (error) {
      Alert.alert('Error', 'Could not save your vibes. Please try again.');
    }
  };

  return (
    <LinearGradient colors={['#081411', '#1F7A4D']} style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <ScrollView contentContainerStyle={styles.scrollContent}>
          <Text style={styles.title}>What's your vibe? ✨</Text>
          <Text style={styles.subtitle}>
            Pick a few – this helps us match you with opportunities you'll love.
          </Text>

          <View style={styles.tagsContainer}>
            {VIBE_TAGS.map(tag => (
              <TouchableOpacity
                key={tag}
                style={[
                  styles.tag,
                  selectedVibes.includes(tag) && styles.tagSelected
                ]}
                onPress={() => toggleVibe(tag)}
              >
                <Text style={[
                  styles.tagText,
                  selectedVibes.includes(tag) && styles.tagTextSelected
                ]}>
                  {tag}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <TouchableOpacity
            style={[styles.button, selectedVibes.length === 0 && styles.buttonDisabled]}
            onPress={handleContinue}
            disabled={selectedVibes.length === 0}
          >
            <Text style={styles.buttonText}>
              Continue {selectedVibes.length > 0 ? `(${selectedVibes.length})` : ''}
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  safeArea: { flex: 1 },
  scrollContent: { padding: 24, paddingBottom: 40 },
  title: { fontSize: 32, fontWeight: '800', color: '#fff', marginTop: 20, textAlign: 'center' },
  subtitle: { fontSize: 16, color: 'rgba(255,255,255,0.85)', textAlign: 'center', marginTop: 8, marginBottom: 32 },
  tagsContainer: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 12, marginBottom: 40 },
  tag: { paddingHorizontal: 20, paddingVertical: 12, borderRadius: 40, backgroundColor: 'rgba(255,255,255,0.2)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.5)' },
  tagSelected: { backgroundColor: '#FFD700', borderColor: '#FFD700' },
  tagText: { fontSize: 16, color: '#fff', fontWeight: '600' },
  tagTextSelected: { color: '#081411' },
  button: { backgroundColor: '#FFD700', paddingVertical: 16, borderRadius: 40, alignItems: 'center', marginTop: 20 },
  buttonDisabled: { backgroundColor: '#aaa', opacity: 0.6 },
  buttonText: { fontSize: 18, fontWeight: '800', color: '#081411' },
});