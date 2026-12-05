import { useEffect, useState, type ReactNode } from 'react';
import { Navigate, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { I18nProvider, useI18n } from './i18n/I18nContext';
import { ForgotPasswordPage, ResetPasswordPage } from './pages/PasswordResetPages';
import { LoginPage } from './pages/LoginPage';
import { lastPlace } from './layout/placeSwitcher';
import { DashboardLayout } from './layout/DashboardLayout';
import { AnnouncementsPage } from './pages/AnnouncementsPage';
import { EventsPage } from './pages/EventsPage';
import { RemembrancePage } from './pages/RemembrancePage';
import { LivestreamsPage } from './pages/LivestreamsPage';
import { PrayerRequestsPage } from './pages/PrayerRequestsPage';
import { CommunityPage } from './pages/CommunityPage';
import { MemberConversationPage, MembersPage } from './pages/MembersPage';
import { ImportMembersPage } from './pages/ImportMembersPage';
import { WriteToMembersPage } from './pages/WriteToMembersPage';
import { SettingsPage } from './pages/SettingsPage';
import { ModulesPage } from './pages/ModulesPage';
import { SetupPage } from './pages/SetupPage';
import { MyQrPage } from './pages/MyQrPage';
import { WebsitePage } from './pages/WebsitePage';
import { PoiHomePage } from './pages/PoiHomePage';
import { DonationsPage } from './pages/DonationsPage';
import { DashboardPage } from './pages/DashboardPage';
import { RequestDetailPage, RequestsPage } from './pages/RequestsPage';
import { MassIntentionsPage } from './pages/MassIntentionsPage';
import { ReadingsPage } from './pages/ReadingsPage';
import { SuperadminLayout } from './superadmin/SuperadminLayout';
import { SuperadminOverviewPage } from './superadmin/OverviewPage';
import { SuperadminCommunitiesPage } from './superadmin/CommunitiesPage';
import { SuperadminCommunityPage } from './superadmin/CommunityPage';
import { SuperadminAccountsPage } from './superadmin/AccountsPage';
import { SuperadminHealthPage } from './superadmin/HealthPage';
import { SuperadminQuestionsPage } from './superadmin/QuestionsPage';
import { SuperadminJournalPage } from './superadmin/JournalPage';
import { SuperadminRegistrationsPage } from './superadmin/RegistrationsPage';
import { SuperadminRegistrationPage } from './superadmin/RegistrationPage';

// Reconciles the UI's language with the account's saved one on login.
// An explicit choice never gets silently discarded either direction: if
// this browser has no local preference yet, adopt the account's saved
// language; if it does (e.g. picked on the login screen, before there
// was a session to save it against), push that choice up to the account
// instead.
function LanguageSync() {
  const { user } = useAuth();
  const { language, setLanguage, hasLocalPreference } = useI18n();
  useEffect(() => {
    if (!user?.language) return;
    if (hasLocalPreference()) {
      if (user.language !== language) setLanguage(language, { persist: true });
    } else {
      setLanguage(user.language, { persist: false });
    }
  }, [user?.language]);
  return null;
}

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const { t } = useI18n();
  if (loading) return <div style={{ padding: 32 }}>{t('common.loading')}</div>;
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function Home() {
  const { user } = useAuth();
  const { t } = useI18n();
  if (!user) return null;
  // An admin of several places opens the one they used last.
  const remembered = lastPlace();
  const firstPoi = user.adminPois.find((p) => p.id === remembered) ?? user.adminPois[0];
  if (!firstPoi && user.isSuperadmin) return <Navigate to="/superadmin" replace />;
  if (!firstPoi) {
    return (
      <div style={{ padding: 32 }}>
        <p>{t('layout.noAdminPois')}</p>
      </div>
    );
  }
  return <Navigate to={`/poi/${firstPoi.id}/dashboard`} replace />;
}

/**
 * The landing's sign-up hands the new admin over here, signed in
 * (/welcome#token=…&poi=…, Seb, 5 Dec 2026): the token leaves the address
 * at once and the setup steps open.
 */
function WelcomePage() {
  const { adoptToken } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.slice(1));
    const token = params.get('token');
    const poi = params.get('poi');
    window.history.replaceState(null, '', window.location.pathname);
    if (!token) {
      navigate('/login', { replace: true });
      return;
    }
    adoptToken(token)
      .then(() => navigate(poi ? `/poi/${poi}/setup` : '/', { replace: true }))
      .catch(() => setFailed(true));
  }, []);
  return <div style={{ padding: 32 }}>{failed ? <a href="/login">{t('login.signIn')}</a> : t('common.loading')}</div>;
}

function PoiIndexRedirect() {
  const { poiId } = useParams<{ poiId: string }>();
  return <Navigate to={`/poi/${poiId}/dashboard`} replace />;
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/welcome" element={<WelcomePage />} />
      <Route
        path="/poi/:poiId/setup"
        element={
          <RequireAuth>
            <SetupPage />
          </RequireAuth>
        }
      />
      <Route
        path="/"
        element={
          <RequireAuth>
            <Home />
          </RequireAuth>
        }
      />
      <Route
        path="/poi/:poiId"
        element={
          <RequireAuth>
            <DashboardLayout />
          </RequireAuth>
        }
      >
        <Route index element={<PoiIndexRedirect />} />
        <Route path="dashboard" element={<DashboardPage />} />
        <Route path="donations" element={<DonationsPage />} />
        <Route path="events" element={<EventsPage />} />
        <Route path="requests" element={<RequestsPage />} />
        <Route path="requests/:requestId" element={<RequestDetailPage />} />
        <Route path="mass-intentions" element={<MassIntentionsPage />} />
        <Route path="readings" element={<ReadingsPage />} />
        <Route path="announcements" element={<AnnouncementsPage />} />
        <Route path="livestreams" element={<LivestreamsPage />} />
        <Route path="remembrance" element={<RemembrancePage />} />
        <Route path="prayer-requests" element={<PrayerRequestsPage />} />
        <Route path="community" element={<CommunityPage />} />
        <Route path="members" element={<MembersPage />} />
        <Route path="members/import" element={<ImportMembersPage />} />
        <Route path="members/write" element={<WriteToMembersPage />} />
        <Route path="members/:userId" element={<MemberConversationPage />} />
        <Route path="website" element={<WebsitePage />} />
        <Route path="my-qr" element={<MyQrPage />} />
        <Route path="home-page" element={<PoiHomePage />} />
        <Route path="modules" element={<ModulesPage />} />
        <Route path="settings" element={<SettingsPage />} />
      </Route>
      <Route
        path="/superadmin"
        element={
          <RequireAuth>
            <SuperadminLayout />
          </RequireAuth>
        }
      >
        <Route index element={<Navigate to="overview" replace />} />
        <Route path="overview" element={<SuperadminOverviewPage />} />
        <Route path="registrations" element={<SuperadminRegistrationsPage />} />
        <Route path="registrations/:id" element={<SuperadminRegistrationPage />} />
        <Route path="communities" element={<SuperadminCommunitiesPage />} />
        <Route path="communities/:poiId" element={<SuperadminCommunityPage />} />
        <Route path="accounts" element={<SuperadminAccountsPage />} />
        <Route path="questions" element={<SuperadminQuestionsPage />} />
        <Route path="health" element={<SuperadminHealthPage />} />
        <Route path="journal" element={<SuperadminJournalPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <I18nProvider>
      <AuthProvider>
        <LanguageSync />
        <AppRoutes />
      </AuthProvider>
    </I18nProvider>
  );
}
