"use client";

import { SWRConfig } from "swr";
import { fetcher } from "@/lib/api";
import { ToastProvider } from "./ui/toast";
import { VaultProvider } from "./vault-context";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SWRConfig
      value={{
        fetcher,
        // Keeps desktop & mobile in sync: refetch on focus, reconnect and every 20s.
        revalidateOnFocus: true,
        revalidateOnReconnect: true,
        refreshInterval: 20_000,
        dedupingInterval: 2_000,
      }}
    >
      <ToastProvider>
        <VaultProvider>{children}</VaultProvider>
      </ToastProvider>
    </SWRConfig>
  );
}
