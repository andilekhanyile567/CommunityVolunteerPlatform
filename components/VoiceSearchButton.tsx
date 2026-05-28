// components/VoiceSearchButton.tsx
import React from 'react';
import { TouchableOpacity, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';

interface VoiceSearchButtonProps {
  onSearch: (query: string) => void;
}

export default function VoiceSearchButton({ onSearch }: VoiceSearchButtonProps) {
  const isExpoGo = Constants.appOwnership === 'expo';

  const handlePress = () => {
    if (isExpoGo) {
      Alert.alert(
        'Development Build Required',
        'Voice search uses native modules not available in Expo Go.\n\nPlease install the development build to use this feature.',
        [{ text: 'OK' }]
      );
    } else {
      // Voice recognition logic would go here (when using dev build)
      Alert.alert('Voice Search', 'Speak now... (dev build only)');
    }
  };

  return (
    <TouchableOpacity onPress={handlePress} style={{ padding: 8 }}>
      <Ionicons name="mic-outline" size={24} color="#1F7A4D" />
    </TouchableOpacity>
  );
}