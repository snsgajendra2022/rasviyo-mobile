export const Accuracy = { Balanced: 3 };
export const requestForegroundPermissionsAsync = jest.fn(async () => ({ status: 'granted' }));
export const getCurrentPositionAsync = jest.fn(async () => ({
  coords: { latitude: 26.2124, longitude: 78.1772 },
}));
