import { create } from 'zustand';
import { SEED_ADDRESSES, SEED_GEO } from '@/mocks/seedData';
import { storage } from '@/services/storage';
import type { GeoHierarchy, SavedAddress } from '@/types/domain';

interface LocationState {
  addresses: SavedAddress[];
  selectedAddressId: string;
  activeGeo: GeoHierarchy;
  permissionStatus: 'unknown' | 'granted' | 'denied';

  hydrate: () => Promise<void>;
  selectAddress: (id: string) => void;
  addAddress: (address: Omit<SavedAddress, 'id'>) => SavedAddress;
  updateAddress: (id: string, patch: Partial<SavedAddress>) => void;
  deleteAddress: (id: string) => void;
  setGeoHierarchy: (geo: GeoHierarchy) => void;
  setPermissionStatus: (status: LocationState['permissionStatus']) => void;
  getSelectedAddress: () => SavedAddress;
}

const DEFAULT_GEO: GeoHierarchy = {
  country: SEED_GEO.countries[0],
  state: { id: 'st_mp', name: 'Madhya Pradesh' },
  district: { id: 'dist_gwl', name: 'Gwalior' },
  city: { id: 'city_gwalior', name: 'Gwalior' },
  locality: { id: 'loc_city_centre', name: 'City Centre' },
  pinCode: '474011',
  zoneId: 'zone_gwl_cc',
  serviceable: true,
};

export const useLocationStore = create<LocationState>((set, get) => ({
  addresses: SEED_ADDRESSES,
  selectedAddressId: SEED_ADDRESSES[0].id,
  activeGeo: DEFAULT_GEO,
  permissionStatus: 'unknown',

  hydrate: async () => {
    const raw = await storage.getItem('rasviyo_addresses');
    const selectedId = await storage.getItem('rasviyo_selected_address_id');
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as SavedAddress[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          set({
            addresses: parsed,
            selectedAddressId:
              selectedId && parsed.some((a) => a.id === selectedId) ? selectedId : parsed[0].id,
          });
        }
      } catch {
        // Ignore malformed local state
      }
    }
  },

  selectAddress: (id) => {
    const addr = get().addresses.find((a) => a.id === id);
    if (!addr) return;
    storage.setItem('rasviyo_selected_address_id', id);
    set({
      selectedAddressId: id,
      activeGeo: {
        country: { id: 'country_in', code: 'IN', name: addr.country || 'India' },
        state: { id: 'st_selected', name: addr.state },
        district: { id: 'dist_selected', name: addr.district },
        city: { id: 'city_selected', name: addr.city },
        locality: { id: 'loc_selected', name: addr.locality },
        pinCode: addr.pinCode,
        zoneId: addr.zoneId,
        serviceable: addr.serviceable,
        reason: addr.serviceable ? undefined : `PIN ${addr.pinCode} is currently outside active delivery zones.`,
      },
    });
  },

  addAddress: (input) => {
    const created: SavedAddress = {
      ...input,
      id: `addr_${Date.now()}`,
    };
    const next = [created, ...get().addresses];
    set({ addresses: next, selectedAddressId: created.id });
    storage.setItem('rasviyo_addresses', JSON.stringify(next));
    storage.setItem('rasviyo_selected_address_id', created.id);
    return created;
  },

  updateAddress: (id, patch) => {
    const next = get().addresses.map((a) => (a.id === id ? { ...a, ...patch } : a));
    set({ addresses: next });
    storage.setItem('rasviyo_addresses', JSON.stringify(next));
  },

  deleteAddress: (id) => {
    const remaining = get().addresses.filter((a) => a.id !== id);
    const nextList = remaining.length > 0 ? remaining : SEED_ADDRESSES;
    const nextSelected =
      get().selectedAddressId === id ? nextList[0].id : get().selectedAddressId;
    set({ addresses: nextList, selectedAddressId: nextSelected });
    storage.setItem('rasviyo_addresses', JSON.stringify(nextList));
    storage.setItem('rasviyo_selected_address_id', nextSelected);
  },

  setGeoHierarchy: (geo) => set({ activeGeo: geo }),

  setPermissionStatus: (permissionStatus) => set({ permissionStatus }),

  getSelectedAddress: () => {
    const { addresses, selectedAddressId } = get();
    return addresses.find((a) => a.id === selectedAddressId) ?? addresses[0];
  },
}));
