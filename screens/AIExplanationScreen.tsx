// screens/AIExplanationScreen.tsx
import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { fetchAiText } from '../utils/aiText';

interface AIExplanationScreenProps {
  opportunity: any;
  onClose: () => void;
}

export default function AIExplanationScreen({ opportunity, onClose }: AIExplanationScreenProps) {
  const [loading, setLoading] = useState(true);
  const [explanation, setExplanation] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [usedFallback, setUsedFallback] = useState(false);

  React.useEffect(() => {
    generateExplanation();
  }, []);

  const generateExplanation = async () => {
    setLoading(true);
    setError(null);
    setUsedFallback(false);
    try {
      const prompt = `Explain this volunteer opportunity in simple, friendly terms. Decode any abbreviations or informal language. Describe what the volunteer will likely do, what to expect, and who it helps. Keep it to 2-3 short paragraphs.

Opportunity Title: ${opportunity.title}
Description: ${opportunity.description}
Category: ${opportunity.category || 'General'}
Location: ${opportunity.location?.city}, ${opportunity.location?.province}
Required Skills: ${opportunity.requiredSkills?.join(', ') || 'None specified'}`;

      const text = await fetchAiText(prompt);
      setExplanation(text);
    } catch (err: any) {
      console.error('AI Error:', err);
      setUsedFallback(true);
      setExplanation(buildLocalExplanation(opportunity));
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <LinearGradient colors={['#1F7A4D', '#081411']} style={styles.header}>
        <TouchableOpacity onPress={onClose} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>AI Explanation</Text>
        <View style={{ width: 24 }} />
      </LinearGradient>

      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.opportunityTitle}>{opportunity.title}</Text>
        <Text style={styles.opportunityOrg}>{opportunity.organizationName}</Text>

        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#1F7A4D" />
            <Text style={styles.loadingText}>AI is analyzing this opportunity...</Text>
          </View>
        ) : error ? (
          <View style={styles.errorContainer}>
            <Ionicons name="alert-circle-outline" size={48} color="#d32f2f" />
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity style={styles.retryButton} onPress={generateExplanation}>
              <Text style={styles.retryButtonText}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.explanationCard}>
            <Ionicons name="bulb-outline" size={24} color="#FFD700" style={styles.bulbIcon} />
            {usedFallback && (
              <Text style={styles.fallbackNote}>
                Online AI is unavailable right now, so this summary was generated from the opportunity details on your device.
              </Text>
            )}
            <Text style={styles.explanationText}>{explanation}</Text>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

function buildLocalExplanation(opportunity: any) {
  const title = opportunity.title || 'This opportunity';
  const category = opportunity.category || 'community support';
  const city = opportunity.location?.city;
  const province = opportunity.location?.province;
  const place = [city, province].filter(Boolean).join(', ');
  const skills = opportunity.requiredSkills?.length
    ? ` Useful skills include ${opportunity.requiredSkills.slice(0, 4).join(', ')}.`
    : ' No special skills are listed, so volunteers can likely help by being reliable and willing to learn.';
  const remote = opportunity.location?.isRemote
    ? ' This can be done remotely, so approved volunteers can join online using the session link.'
    : place
      ? ` It takes place in ${place}, so volunteers should plan around the location and time.`
      : ' Volunteers should check the event details for the exact location and timing.';

  return `${title} is a ${category} volunteer opportunity. Volunteers will help with the work described by the organisation and support the people or cause connected to this event.${remote}\n\nWhat to expect: read the description, arrive prepared, communicate with the organisation, and follow their guidance on the day.${skills}\n\nThe main impact is that your time helps the organisation deliver the activity more effectively and makes the volunteer work feel connected to real community needs.`;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#062E1C' },
  header: { paddingTop: 50, paddingBottom: 20, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  backButton: { padding: 4 },
  headerTitle: { fontSize: 20, fontWeight: 'bold', color: '#fff' },
  content: { padding: 20 },
  opportunityTitle: { fontSize: 22, fontWeight: 'bold', color: '#fff', marginBottom: 4 },
  opportunityOrg: { fontSize: 16, color: 'rgba(255,255,255,0.76)', marginBottom: 24 },
  loadingContainer: { alignItems: 'center', marginTop: 60 },
  loadingText: { fontSize: 16, color: 'rgba(255,255,255,0.78)', marginTop: 16 },
  errorContainer: { alignItems: 'center', marginTop: 60 },
  errorText: { fontSize: 16, color: '#d32f2f', textAlign: 'center', marginTop: 16, marginBottom: 20 },
  retryButton: { backgroundColor: '#1F7A4D', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 8 },
  retryButtonText: { color: '#fff', fontWeight: '600' },
  explanationCard: { backgroundColor: '#f8f9fa', borderRadius: 16, padding: 20, borderLeftWidth: 4, borderLeftColor: '#FFD700' },
  bulbIcon: { marginBottom: 12 },
  fallbackNote: { fontSize: 12, lineHeight: 18, color: '#1F7A4D', fontWeight: '700', marginBottom: 12 },
  explanationText: { fontSize: 16, lineHeight: 24, color: '#333' },
});
