'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import api from '@/lib/api';

interface ThemeAndLangContextType {
  darkMode: boolean;
  setDarkMode: (val: boolean) => void;
  language: string;
  setLanguage: (val: string) => void;
  toggleTheme: () => void;
  t: (key: string) => string;
}

const DICTIONARY: Record<string, Record<string, string>> = {
  Français: {
    settings: 'Paramètres',
    manage_prefs: 'Gérez vos préférences et configurations enregistrées en base de données',
    general: 'Général',
    notifications: 'Notifications',
    integrations: 'Intégrations',
    billing: 'Facturation & Quotas',
    general_prefs: 'Préférences générales',
    language: 'Langue',
    timezone: 'Fuseau horaire',
    date_format: 'Format de date',
    dark_mode: 'Mode sombre',
    dark_mode_sub: 'Activer le thème sombre pour l\'interface',
    auto_transcribe: 'Transcription automatique',
    auto_transcribe_sub: 'Démarrer la transcription automatiquement lors d\'un enregistrement',
    privacy_sec: 'Confidentialité et sécurité',
    two_factor: 'Authentification à deux facteurs (2FA)',
    two_factor_sub: 'Sécurité renforcée pour votre compte',
    share_analytics: 'Partage de données analytiques',
    share_analytics_sub: 'Nous aider à améliorer la précision des modèles IA',
    change_password: 'Changer le mot de passe',
    save_changes: 'Enregistrer les modifications',
    saved_success: 'Vos préférences ont été enregistrées avec succès en base de données PostgreSQL.',
    email_transcription: 'Transcription terminée (Email)',
    email_transcription_sub: 'Recevoir un email quand la transcription et le résumé sont prêts',
    weekly_report: 'Rapport hebdomadaire',
    weekly_report_sub: 'Synthèse des réunions de votre équipe par email chaque lundi',
    in_app_alerts: 'Notifications In-App',
    in_app_alerts_sub: 'Afficher les cloches et alertes dans l\'interface',
    save_notifications: 'Sauvegarder les notifications',
    video_platforms: 'Plateformes de visioconférence & Clés API',
    zoom_webhooks: 'Zoom Webhooks & Recordings',
    zoom_sub: 'Import automatique des fichiers Zoom Cloud',
    jitsi_meet: 'Jitsi Meet Native',
    jitsi_sub: 'Enregistrement direct dans le navigateur',
    api_key: 'Clé API Personnelle',
    copy: 'Copier',
    copied: 'Copié !',
    billing_title: 'Abonnement & Vrais Quotas Système (Base de Données PostgreSQL)',
    billing_sub: 'Métriques calculées en temps réel depuis les tables recordings, meetings et ai_scores.',
    transcribed_hours: 'HEURES TRANSCRITES',
    ai_evaluations: 'ÉVALUATIONS IA (MISTRAL/GROQ)',
    minio_storage: 'STOCKAGE SERVEUR MINIO',
    profile_plan: 'PROFIL & PLAN',
    active: 'Actif',
    connected: 'Connecté',
  },
  English: {
    settings: 'Settings',
    manage_prefs: 'Manage your preferences and configurations saved in database',
    general: 'General',
    notifications: 'Notifications',
    integrations: 'Integrations',
    billing: 'Billing & Quotas',
    general_prefs: 'General Preferences',
    language: 'Language',
    timezone: 'Timezone',
    date_format: 'Date Format',
    dark_mode: 'Dark Mode',
    dark_mode_sub: 'Enable dark theme for the interface',
    auto_transcribe: 'Automatic Transcription',
    auto_transcribe_sub: 'Start transcription automatically when a recording is created',
    privacy_sec: 'Privacy & Security',
    two_factor: 'Two-Factor Authentication (2FA)',
    two_factor_sub: 'Enhanced security for your account',
    share_analytics: 'Share Analytics Data',
    share_analytics_sub: 'Help us improve AI model accuracy',
    change_password: 'Change Password',
    save_changes: 'Save Changes',
    saved_success: 'Your preferences have been successfully saved to PostgreSQL database.',
    email_transcription: 'Transcription Completed (Email)',
    email_transcription_sub: 'Receive an email when transcription and summary are ready',
    weekly_report: 'Weekly Report',
    weekly_report_sub: 'Team meeting summary by email every Monday',
    in_app_alerts: 'In-App Notifications',
    in_app_alerts_sub: 'Display badges and popups inside the application',
    save_notifications: 'Save Notifications',
    video_platforms: 'Video Platforms & API Keys',
    zoom_webhooks: 'Zoom Webhooks & Recordings',
    zoom_sub: 'Automatic import of Zoom Cloud files',
    jitsi_meet: 'Jitsi Meet Native',
    jitsi_sub: 'Direct in-browser recording',
    api_key: 'Personal API Key',
    copy: 'Copy',
    copied: 'Copied!',
    billing_title: 'Subscription & Real System Quotas (PostgreSQL Database)',
    billing_sub: 'Metrics computed in real-time from recordings, meetings, and ai_scores tables.',
    transcribed_hours: 'TRANSCRIBED HOURS',
    ai_evaluations: 'AI EVALUATIONS (MISTRAL/GROQ)',
    minio_storage: 'MINIO SERVER STORAGE',
    profile_plan: 'PROFILE & PLAN',
    active: 'Active',
    connected: 'Connected',
  },
  'العربية': {
    settings: 'الإعدادات',
    manage_prefs: 'إدارة تفضيلاتك وتكويناتك المحفوظة في قاعدة البيانات',
    general: 'عام',
    notifications: 'الإشعارات',
    integrations: 'التكاملات',
    billing: 'الفوترة والحصص',
    general_prefs: 'التفضيلات العامة',
    language: 'اللغة',
    timezone: 'المنطقة الزمنية',
    date_format: 'تنسيق التاريخ',
    dark_mode: 'الوضع الداكن',
    dark_mode_sub: 'تفعيل المظهر الداكن للواجهة',
    auto_transcribe: 'النسخ التلقائي',
    auto_transcribe_sub: 'بدء نسخ التسجيلات تلقائياً عند إنشائها',
    privacy_sec: 'الخصوصية والأمان',
    two_factor: 'المصادقة الثنائية (2FA)',
    two_factor_sub: 'حماية إضافية لحسابك',
    share_analytics: 'مشاركة البيانات التحليلية',
    share_analytics_sub: 'مساعدتنا في تحسين دقة نماذج الذكاء الاصطناعي',
    change_password: 'تغيير كلمة المرور',
    save_changes: 'حفظ التغييرات',
    saved_success: 'تم حفظ التفضيلات بنجاح في قاعدة البيانات PostgreSQL.',
    email_transcription: 'إكتمال النسخ (بريد إلكتروني)',
    email_transcription_sub: 'تلقي بريد إلكتروني عند جاهزية النص الملخص',
    weekly_report: 'التقرير الأسبوعي',
    weekly_report_sub: 'ملخص اجتماعات الفريق عبر البريد كل يوم اثنين',
    in_app_alerts: 'إشعارات داخل التطبيق',
    in_app_alerts_sub: 'عرض التنبيهات والشارات داخل الواجهة',
    save_notifications: 'حفظ الإشعارات',
    video_platforms: 'منصات الفيديو ومفاتيح API',
    zoom_webhooks: 'Zoom Webhooks والتسجيلات',
    zoom_sub: 'استيراد تلقائي لملفات Zoom Cloud',
    jitsi_meet: 'Jitsi Meet الأصلي',
    jitsi_sub: 'تسجيل مباشر في المتصفح',
    api_key: 'مفتاح API الشخصي',
    copy: 'نسخ',
    copied: 'تم النسخ!',
    billing_title: 'الاشتراك وحصص النظام الفعلية (قاعدة بيانات PostgreSQL)',
    billing_sub: 'مقاييس محسوبة في الوقت الفعلي من جداول التسجيلات والاجتماعات والنتائج.',
    transcribed_hours: 'ساعات النسخ',
    ai_evaluations: 'تقييمات الذكاء الاصطناعي',
    minio_storage: 'تخزين خادم MINIO',
    profile_plan: 'الملف الشخصي والخطة',
    active: 'نشط',
    connected: 'متصل',
  },
};

const ThemeAndLangContext = createContext<ThemeAndLangContextType | undefined>(undefined);

export function ThemeAndLangProvider({ children }: { children: React.ReactNode }) {
  const [darkMode, setDarkModeState] = useState(true);
  const [language, setLanguageState] = useState('Français');

  // Load from backend/localStorage on mount
  useEffect(() => {
    async function loadThemeAndLang() {
      if (typeof window === 'undefined') return;

      const localDm = localStorage.getItem('pref_darkMode');
      if (localDm !== null) {
        setDarkModeState(localDm === 'true');
      }

      const localLang = localStorage.getItem('pref_language');
      if (localLang) {
        setLanguageState(localLang);
      }

      try {
        const res = await api.get('/settings/my-prefs');
        if (res.data.darkMode !== undefined) {
          const dmVal = res.data.darkMode === 'true';
          setDarkModeState(dmVal);
          localStorage.setItem('pref_darkMode', String(dmVal));
        }
        if (res.data.language) {
          setLanguageState(res.data.language);
          localStorage.setItem('pref_language', res.data.language);
        }
      } catch (err) {
        // Fallback
      }
    }

    loadThemeAndLang();
  }, []);

  // Apply CSS Light/Dark theme & LTR/RTL text direction
  useEffect(() => {
    if (typeof window === 'undefined') return;

    // 1. LTR/RTL Text Direction
    if (language === 'العربية') {
      document.documentElement.setAttribute('dir', 'rtl');
      document.documentElement.setAttribute('lang', 'ar');
    } else if (language === 'English') {
      document.documentElement.setAttribute('dir', 'ltr');
      document.documentElement.setAttribute('lang', 'en');
    } else {
      document.documentElement.setAttribute('dir', 'ltr');
      document.documentElement.setAttribute('lang', 'fr');
    }

    // 2. Light / Dark Theme Class
    if (darkMode) {
      document.documentElement.classList.remove('light-mode');
      document.documentElement.classList.add('dark-mode');
    } else {
      document.documentElement.classList.remove('dark-mode');
      document.documentElement.classList.add('light-mode');
    }
  }, [darkMode, language]);

  const setDarkMode = (val: boolean) => {
    setDarkModeState(val);
    if (typeof window !== 'undefined') {
      localStorage.setItem('pref_darkMode', String(val));
    }
    api.post('/settings/my-prefs', { darkMode: String(val) }).catch(() => {});
  };

  const setLanguage = (val: string) => {
    setLanguageState(val);
    if (typeof window !== 'undefined') {
      localStorage.setItem('pref_language', val);
    }
    api.post('/settings/my-prefs', { language: val }).catch(() => {});
  };

  const toggleTheme = () => setDarkMode(!darkMode);

  const t = (key: string): string => {
    const langDict = DICTIONARY[language] || DICTIONARY['Français'];
    return langDict[key] || DICTIONARY['Français'][key] || key;
  };

  return (
    <ThemeAndLangContext.Provider
      value={{
        darkMode,
        setDarkMode,
        language,
        setLanguage,
        toggleTheme,
        t,
      }}
    >
      {children}
    </ThemeAndLangContext.Provider>
  );
}

export function useThemeAndLang() {
  const context = useContext(ThemeAndLangContext);
  if (!context) {
    throw new Error('useThemeAndLang must be used within a ThemeAndLangProvider');
  }
  return context;
}
