import type { ImageSourcePropType } from 'react-native';

/**
 * Centralized Rasviyo local asset registry.
 * All assets exist on disk under assets/ and bundle cleanly for iOS, Android, and Web.
 */
export const ASSETS: Record<string, ImageSourcePropType> = {
  // Branding
  appIcon: require('../../assets/branding/app-icon.png'),
  adaptiveIcon: require('../../assets/branding/adaptive-icon.png'),
  splashLogo: require('../../assets/branding/splash-logo.png'),
  launcherIcon: require('../../assets/branding/launcher-icon.png'),
  rasviyoMark: require('../../assets/icons/rasviyo-mark.png'),

  // Food categories & dishes
  biryani: require('../../assets/food/biryani.jpg'),
  pizza: require('../../assets/food/pizza.jpg'),
  burger: require('../../assets/food/burger.jpg'),
  paneer: require('../../assets/food/paneer.jpg'),
  thali: require('../../assets/food/thali.jpg'),
  dosa: require('../../assets/food/dosa.jpg'),
  chinese: require('../../assets/food/chinese.jpg'),
  desserts: require('../../assets/food/desserts.jpg'),
  beverages: require('../../assets/food/beverages.jpg'),
  streetFood: require('../../assets/food/street-food.jpg'),

  // Restaurants & welcome photography
  royalDarbar: require('../../assets/restaurants/royal-darbar.jpg'),
  southSpice: require('../../assets/restaurants/south-spice.jpg'),
  biryaniHouse: require('../../assets/restaurants/biryani-house.jpg'),
  welcomeHero: require('../../assets/restaurants/welcome-hero.jpg'),
};

export function resolveImageSource(keyOrUrl?: string, fallbackKey = 'thali'): ImageSourcePropType {
  if (!keyOrUrl) return ASSETS[fallbackKey] ?? ASSETS.thali;
  if (ASSETS[keyOrUrl]) return ASSETS[keyOrUrl];
  if (/^https?:\/\//i.test(keyOrUrl)) return { uri: keyOrUrl };
  return ASSETS[fallbackKey] ?? ASSETS.thali;
}
