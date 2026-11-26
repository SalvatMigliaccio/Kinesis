import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { SessionGate } from '../features/security/SessionGate';

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar style="dark" />
        <SessionGate>
          <Stack>
            <Stack.Screen name="index" options={{ title: 'Kinesis' }} />
            <Stack.Screen name="calendar-spike" options={{ title: 'Spike calendario' }} />
            <Stack.Screen name="diagnostics" options={{ title: 'Diagnostica' }} />
          </Stack>
        </SessionGate>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
