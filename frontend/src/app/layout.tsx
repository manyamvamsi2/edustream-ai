import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'
import { AuthProvider } from "@/lib/AuthContext";

const inter = Inter({ subsets: ['latin'], display: 'swap' })

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://edustream-ai.vercel.app';

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: 'EduStream AI - Transform Videos Into Knowledge',
    template: '%s | EduStream AI',
  },
  description: 'AI-powered learning assistant that transforms educational videos into instant summaries, interactive quizzes, flashcards, mind maps, and study chats. Paste a YouTube URL or upload your lectures.',
  keywords: ['AI video learning', 'video summarizer', 'educational AI', 'YouTube study tool', 'AI quiz generator', 'video to notes', 'lecture summarizer', 'study assistant'],
  authors: [{ name: 'EduStream AI' }],
  creator: 'EduStream AI',
  publisher: 'EduStream AI',
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  openGraph: {
    type: 'website',
    locale: 'en_US',
    url: siteUrl,
    siteName: 'EduStream AI',
    title: 'EduStream AI - Transform Videos Into Knowledge',
    description: 'AI-powered learning assistant. Instant summaries, quizzes, flashcards, and study chats from any video or lecture.',
    images: [
      {
        url: '/logo.png',
        width: 512,
        height: 512,
        alt: 'EduStream AI Logo',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'EduStream AI - Transform Videos Into Knowledge',
    description: 'AI-powered learning assistant. Instant summaries, quizzes, flashcards, and study chats from any video or lecture.',
    images: ['/logo.png'],
  },
  icons: {
    icon: [
      { url: '/favicon-16x16.png', sizes: '16x16', type: 'image/png' },
      { url: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
      { url: '/logo.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: [
      { url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  },
  manifest: '/site.webmanifest',
  alternates: {
    canonical: siteUrl,
  },
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" className="scroll-smooth">
      <head>
        <meta name="theme-color" content="#f97316" />
        <meta name="google-site-verification" content="028s56k46x7hF0z5hW_B5K4X_66uG_K1H5wY-7W7r7o" />
        <link rel="icon" href="/favicon.ico" sizes="any" />
        <link rel="icon" href="/favicon-32x32.png" type="image/png" sizes="32x32" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" sizes="180x180" />
      </head>
      <body className={`${inter.className} bg-white text-gray-900 antialiased`}>
        <AuthProvider>
          {children}
        </AuthProvider>
      </body>
    </html>
  )
}
