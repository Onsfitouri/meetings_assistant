import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/context/AuthContext";
import { ThemeAndLangProvider } from "@/context/ThemeAndLangContext";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "MeetMind — AI Meeting Assistant",
  description: "MeetMind transforme vos réunions en insights actionnables grâce à l'intelligence artificielle.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr">
      <body className={inter.className}>
        <AuthProvider>
          <ThemeAndLangProvider>
            {children}
          </ThemeAndLangProvider>
        </AuthProvider>
      </body>
    </html>
  );
}