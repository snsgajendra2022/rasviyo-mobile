import { useQuery } from '@tanstack/react-query';
import { rasviyoConnectService } from '@/integrations/rasviyo-connect/rasviyoConnectService';
import { customerApi } from '@/services/customerApi';
import { useAppStore } from '@/store/useAppStore';

export function useRestaurantsQuery() {
  const setOffline = useAppStore((s) => s.setOffline);
  return useQuery({
    queryKey: ['restaurants'],
    queryFn: async () => {
      const res = await customerApi.fetchRestaurants();
      setOffline(res.offline);
      return res.restaurants;
    },
  });
}

export function useMenuQuery(restaurantId: string) {
  return useQuery({
    queryKey: ['menu', restaurantId],
    queryFn: () => customerApi.fetchMenu(restaurantId),
    enabled: Boolean(restaurantId),
  });
}

export function useAllItemsQuery() {
  return useQuery({
    queryKey: ['menu-items-all'],
    queryFn: () => customerApi.fetchAllItems(),
  });
}

export function useMarketplaceDiscoveryQuery(params: {
  pinCode?: string;
  cityId?: string;
  platformId?: string;
  q?: string;
}) {
  return useQuery({
    queryKey: ['marketplace-discover', params],
    queryFn: () => rasviyoConnectService.discoverMarketplace(params),
  });
}

export function useItemPriceComparisonQuery(foodItemId: string, pinCode?: string) {
  return useQuery({
    queryKey: ['compare-item', foodItemId, pinCode],
    queryFn: () => rasviyoConnectService.compareItemOffers(foodItemId, pinCode),
    enabled: Boolean(foodItemId),
  });
}

export function useGeographyQuery() {
  return useQuery({
    queryKey: ['geography'],
    queryFn: () => rasviyoConnectService.getGeographyHierarchy(),
  });
}
