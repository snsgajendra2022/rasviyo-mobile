import fs from 'fs';
import path from 'path';

const root = process.cwd();
const invPath = path.join(root, 'src/constants/screenInventory.ts');
const content = fs.readFileSync(invPath, 'utf8');
const ids = [...content.matchAll(/\['(R\d{3})'/g)].map((m) => m[1]);
const unique = new Set(ids);

if (unique.size !== 200) {
  console.error(`Expected 200 unique screen IDs, found ${unique.size}`);
  process.exit(1);
}

const requiredAssets = [
  'assets/branding/app-icon.png',
  'assets/branding/adaptive-icon.png',
  'assets/branding/splash-logo.png',
  'assets/branding/logo-primary.svg',
  'assets/fonts/PlusJakartaSans-Regular.ttf',
  'assets/fonts/Inter-Regular.ttf',
  'assets/food/biryani.jpg',
  'assets/food/thali.jpg',
  'assets/restaurants/welcome-hero.jpg',
];

const missing = requiredAssets.filter((a) => !fs.existsSync(path.join(root, a)));
if (missing.length > 0) {
  console.error('Missing required assets:', missing);
  process.exit(1);
}

console.log(`OK: Verified ${unique.size}/200 screen IDs and all required local assets.`);
