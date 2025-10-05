import type React from "react"
import type { Metadata } from "next"
import { GeistSans } from "geist/font/sans"
import { GeistMono } from "geist/font/mono"
import { Analytics } from "@vercel/analytics/next"
import "./globals.css"
import Link from "next/link"
import { Suspense } from "react"

export const metadata: Metadata = {
  title: "FORICA",
  description: "FORICA — Earth-themed historical weather likelihoods and trends",
  generator: "v0.app",
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" className="dark antialiased">
      <body className={`font-sans ${GeistSans.variable} ${GeistMono.variable}`}>
        <Suspense fallback={<div>Loading...</div>}>
          <header className="border-b bg-card">
            <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between">
              <Link href="/" className="flex items-center gap-2">
                <img src="/earth-icon-glyph.jpg" alt="FORICA" className="h-6 w-6" />
                <span className="font-semibold">FORICA</span>
              </Link>
              <nav className="flex items-center gap-4 text-sm">
                <Link href="/dashboard" className="hover:underline">
                  Dashboard
                </Link>
                <Link href="/trends" className="hover:underline">
                  Trends
                </Link>
                <Link href="/about" className="hover:underline">
                  About
                </Link>
              </nav>
            </div>
          </header>
          <main>{children}</main>
        </Suspense>
        <Analytics />
      </body>
    </html>
  )
}
