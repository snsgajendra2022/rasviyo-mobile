import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { useMemo } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ConfirmDialog } from '@/components/feedback/ConfirmDialog';
import { LoadingOverlay } from '@/components/feedback/LoadingOverlay';
import { Toast } from '@/components/feedback/Toast';

export function AppProviders({ children }: { children: React.ReactNode }) {
  const queryClient = useMemo(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: 1,
            staleTime: 30_000,
          },
        },
      }),
    []
  );

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        {children}
        <Toast />
        <ConfirmDialog />
        <LoadingOverlay />
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
