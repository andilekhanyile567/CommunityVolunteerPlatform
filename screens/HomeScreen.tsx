// screens/HomeScreen.tsx
import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { signOut } from 'firebase/auth';
import { auth } from '../firebaseConfig';

export default function HomeScreen() {
  const [loading, setLoading] = React.useState(false);

  const handleLogout = async () => {
    setLoading(true);
    try {
      await signOut(auth);
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      setLoading(false);
    }
  };

  // Safe display values - no Firestore read yet
  const userEmail = auth.currentUser?.email || 'User';
  const userId = auth.currentUser?.uid || 'unknown';

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Welcome!</Text>
      <Text style={styles.subtitle}>Email: {userEmail}</Text>
      <Text style={styles.userId}>UID: {userId}</Text>
      
      <TouchableOpacity 
        style={styles.button} 
        onPress={handleLogout}
        disabled={loading}
      >
        <Text style={styles.buttonText}>
          {loading ? 'Logging out...' : 'Logout'}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    backgroundColor: '#062E1C',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 10,
    color: '#F1F8EF',
  },
  subtitle: {
    fontSize: 16,
    marginBottom: 5,
    color: '#B8DDBF',
  },
  userId: {
    fontSize: 12,
    marginBottom: 30,
    color: '#8FBE9D',
  },
  button: {
    backgroundColor: '#1F7A4D',
    paddingHorizontal: 32,
    paddingVertical: 14,
    borderRadius: 8,
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});
