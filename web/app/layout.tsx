import type { Metadata } from "next";
import "@fontsource/archivo/600.css";
import "@fontsource/archivo/800.css";
import "@fontsource/instrument-sans/400.css";
import "@fontsource/instrument-sans/500.css";
import "@fontsource/instrument-sans/600.css";
import { Providers } from "./providers";
import { AppFrame } from "@/components/auth/AppFrame";
import "./globals.css";

export const metadata: Metadata = {
  title: "Curveball",
  icons: {icon:"/icon.svg"},
  description:
    "Launch a token on Base for the cost of gas. Ring the bell at 3 ETH.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body
        style={{
          fontFamily: `var(--instrument), system-ui, sans-serif`,
        }}
      >
        <Providers>
          <AppFrame>{children}</AppFrame>
        </Providers>
      </body>
    </html>
  );
}
