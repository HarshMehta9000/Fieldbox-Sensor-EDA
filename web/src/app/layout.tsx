import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

const jetbrains = JetBrains_Mono({
  variable: "--font-jetbrains",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Fieldbox Sensor EDA, live analysis of 42,712 real sensor readings",
  description:
    "An interactive walkthrough of the fieldbox-sensor-eda pipeline: IQR and z-score anomaly detection, gap based quality scoring, correlation reindexing, and an auto-generated narrative, all recomputed in the browser from the repo's real 24 hour dataset.",
  keywords: [
    "sensor EDA",
    "anomaly detection",
    "IQR",
    "time series",
    "data quality",
    "IoT telemetry",
  ],
  openGraph: {
    title: "Fieldbox Sensor EDA, live in the browser",
    description:
      "5 sensors, 42,712 readings, 24 hours. Every number on the page is recomputed client side from the real dataset.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrains.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">{children}</body>
    </html>
  );
}
