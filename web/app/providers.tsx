"use client";

import { WagmiProvider } from "wagmi";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { AccountProvider } from "@/components/auth/AccountProvider";
import { SocialProvider } from "@/components/social/SocialProvider";
import { config } from "@/lib/chain";

export function Providers({ children }: { children: ReactNode }) {
  const [qc] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 4_000, refetchInterval: 8_000, retry: 1 },
        },
      }),
  );
  return (
    <WagmiProvider config={config}>
      <QueryClientProvider client={qc}>
        <AccountProvider><SocialProvider>{children}</SocialProvider></AccountProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
