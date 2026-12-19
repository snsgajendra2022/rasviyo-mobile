import fs from 'fs';
import path from 'path';
import { SCREEN_GROUPS, SCREEN_INVENTORY } from '@/constants/screenInventory';

const ROOT = path.resolve(__dirname, '../..');

describe('Rasviyo 200-Screen Inventory Completeness (R001–R200)', () => {
  it('defines exactly 200 unique screen IDs from R001 to R200', () => {
    expect(SCREEN_INVENTORY).toHaveLength(200);
    const ids = new Set(SCREEN_INVENTORY.map((s) => s.id));
    expect(ids.size).toBe(200);

    for (let i = 1; i <= 200; i++) {
      const expected = `R${String(i).padStart(3, '0')}`;
      expect(ids.has(expected)).toBe(true);
    }
  });

  it('covers all 10 screen groups (A through J) and maps every screen to an existing source file', () => {
    expect(SCREEN_GROUPS).toHaveLength(10);
    const missingFiles: string[] = [];

    for (const item of SCREEN_INVENTORY) {
      const absPath = path.join(ROOT, item.sourceFile);
      if (!fs.existsSync(absPath)) {
        missingFiles.push(`${item.id}: ${item.sourceFile}`);
      }
    }
    expect(missingFiles).toEqual([]);
  });
});
