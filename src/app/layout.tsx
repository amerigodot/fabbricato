/**
 * Copyright 2026 amerigodot
 * Licensed under the Apache License, Version 2.0
 */

import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "fabbricato | The Deterministic Building Context Layer",
  description: "Operating system and deterministic AI reasoning layer for Italian residential buildings.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="it">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased selection:bg-amber-100 selection:text-amber-900">
        {children}
      </body>
    </html>
  );
}
