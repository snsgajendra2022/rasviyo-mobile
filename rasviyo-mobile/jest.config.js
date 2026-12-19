module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/tests'],
  testMatch: ['**/*.test.ts', '**/*.test.tsx'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
    '^react-native$': '<rootDir>/tests/__mocks__/react-native.ts',
    '^lucide-react-native$': '<rootDir>/tests/__mocks__/lucide-react-native.ts',
    '^@react-native-async-storage/async-storage$': '<rootDir>/tests/__mocks__/async-storage.ts',
    '^expo-secure-store$': '<rootDir>/tests/__mocks__/expo-secure-store.ts',
    '^expo-constants$': '<rootDir>/tests/__mocks__/expo-constants.ts',
    '^expo-image$': '<rootDir>/tests/__mocks__/expo-image.ts',
    '^expo-location$': '<rootDir>/tests/__mocks__/expo-location.ts',
    '^react-native-safe-area-context$': '<rootDir>/tests/__mocks__/safe-area.ts',
  },
  transform: {
    '^.+\\.tsx?$': [
      'ts-jest',
      {
        tsconfig: {
          jsx: 'react-jsx',
          module: 'commonjs',
          esModuleInterop: true,
        },
      },
    ],
  },
};
