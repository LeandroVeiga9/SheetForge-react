import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import HomeScreen from '../screens/HomeScreen';
import CreateCharacterScreen from '../screens/CreateCharacterScreen';
import CharacterSheetScreen from '../screens/CharacterSheetScreen';
import LevelUpScreen from '../screens/LevelUpScreen';
import ThemeToggle from '../theme/ThemeToggle';

export type AppStackParamList = {
  Home: undefined;
  CreateCharacter: undefined;
  CharacterSheet: { characterId: number };
  LevelUp: { characterId: number };
};

const Stack = createNativeStackNavigator<AppStackParamList>();

export default function AppNavigator() {
  return (
    <Stack.Navigator
      screenOptions={{
        // Botão de alternar claro/escuro disponível em todas as telas internas.
        headerRight: () => <ThemeToggle />,
      }}
    >
      <Stack.Screen
        name="Home"
        component={HomeScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="CreateCharacter"
        component={CreateCharacterScreen}
        options={{ title: 'Criar personagem' }}
      />
      <Stack.Screen
        name="CharacterSheet"
        component={CharacterSheetScreen}
        options={{ title: 'Ficha' }}
      />
      <Stack.Screen
        name="LevelUp"
        component={LevelUpScreen}
        options={{ title: 'Subir de nível' }}
      />
    </Stack.Navigator>
  );
}
