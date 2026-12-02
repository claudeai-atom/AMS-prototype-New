import { Toaster } from 'sonner';
import { AthleteExperience } from './components/athlete/AthleteExperience';
import { CalendarView } from './components/calendar/CalendarView';
import { ReadinessBoard } from './components/coach/ReadinessBoard';
import { SessionRpePage } from './components/coach/SessionRpePage';
import { AdminDashboard } from './components/dashboards/AdminDashboard';
import { CoachDashboard } from './components/dashboards/CoachDashboard';
import { BatteriesLibraryPage } from './components/library/BatteriesLibraryPage';
import { BenchmarksLibraryPage } from './components/library/BenchmarksLibraryPage';
import { LibraryOverviewPage } from './components/library/LibraryOverviewPage';
import { LibrarySettingsPage } from './components/library/LibrarySettingsPage';
import { RankingsPage } from './components/library/RankingsPage';
import { ResultsWorkspacePage } from './components/library/ResultsWorkspacePage';
import { TestingRoundsPage } from './components/library/TestingRoundsPage';
import { TestsLibraryPage } from './components/library/TestsLibraryPage';
import { TeamManagerDashboard } from './components/manager/TeamManagerDashboard';
import { ClinicalWorkspace } from './components/medical/ClinicalWorkspace';
import { AdminNutritionPage } from './components/nutrition/AdminNutritionPage';
import { AthleteNutritionPage } from './components/nutrition/AthleteNutritionPage';
import { NutritionWorkspacePage } from './components/nutrition/AthleteNutritionTab';
import { NutritionQueuePage } from './components/nutrition/NutritionQueuePage';
import { ProgrammesPage } from './components/programmes/ProgrammesPage';
import { SessionDetailPage } from './components/sessions/SessionDetailPage';
import { AthleteProfilePage } from './components/shared/AthleteProfilePage';
import { AthletesPage } from './components/shared/AthletesPage';
import { RostersPage, VenuesPage } from './components/shared/RostersVenuesPages';
import { AppShell } from './components/shell/AppShell';
import {
  AccessDeniedView,
  DashboardSkeleton,
  SimulatedErrorState,
} from './components/ui/state-wrappers';
import { canManageLibrarySettings, canViewLibrary } from './lib/libraryRules';
import { useAmsStore } from './store/useAmsStore';

function ViewRouter() {
  const { activeRole, activeNav, activeUserId, users, selectedAthleteId, simulatedViewState } =
    useAmsStore();
  const activeUser = users.find((u) => u.id === activeUserId);

  if (simulatedViewState === 'loading') {
    return <DashboardSkeleton />;
  }
  if (simulatedViewState === 'error') {
    return <SimulatedErrorState />;
  }
  if (activeNav === 'access-denied') {
    return <AccessDeniedView />;
  }

  if (activeNav === 'calendar' || activeNav === 'my-schedule') {
    return <CalendarView />;
  }
  if (activeNav === 'session-detail') {
    return <SessionDetailPage />;
  }
  if (activeNav === 'athlete-profile') {
    if (
      activeRole === 'Athlete' &&
      selectedAthleteId &&
      activeUser?.athleteId &&
      selectedAthleteId !== activeUser.athleteId
    ) {
      return <AccessDeniedView resourceName="Athlete Profile" requiredRoles="Staff" />;
    }
    return <AthleteProfilePage />;
  }

  if (activeNav === 'dashboard') {
    if (activeRole === 'Admin') return <AdminDashboard />;
    if (activeRole === 'Coach') return <CoachDashboard />;
    if (activeRole === 'Athlete') return <AthleteExperience section="dashboard" />;
    if (activeRole === 'Medic') return <ClinicalWorkspace mode="dashboard" />;
    if (activeRole === 'Physiotherapist') return <ClinicalWorkspace mode="dashboard" />;
    if (activeRole === 'Team Manager') return <TeamManagerDashboard />;
    return <CalendarView />;
  }

  if (activeNav === 'athletes') {
    if (activeRole === 'Athlete') {
      return <AccessDeniedView resourceName="Athletes Directory" requiredRoles="Staff" />;
    }
    return <AthletesPage />;
  }

  // Role-specific sections with permission guards
  if (activeNav === 'readiness') {
    if (activeRole !== 'Coach' && activeRole !== 'Medic') {
      return <AccessDeniedView resourceName="Coach Readiness Board" requiredRoles="Coach" />;
    }
    return <ReadinessBoard />;
  }
  if (activeNav === 'rpe') {
    if (
      activeRole !== 'Coach' &&
      activeRole !== 'Admin' &&
      activeRole !== 'S&C Coach' &&
      activeRole !== 'Medic' &&
      activeRole !== 'Physiotherapist'
    ) {
      return (
        <AccessDeniedView
          resourceName="Staff-rated Load"
          requiredRoles="Coach, S&C Coach, Medic, Physiotherapist, or Admin"
        />
      );
    }
    return <SessionRpePage />;
  }

  if (
    activeNav === 'morning-check' ||
    activeNav === 'my-log' ||
    activeNav === 'my-status' ||
    activeNav === 'my-results' ||
    activeNav === 'my-rosters' ||
    activeNav === 'my-tests'
  ) {
    if (activeRole !== 'Athlete') {
      return <AccessDeniedView resourceName="Athlete Portal" requiredRoles="Athlete" />;
    }
    return <AthleteExperience section={activeNav === 'my-tests' ? 'my-results' : activeNav} />;
  }

  if (activeNav === 'inbox') {
    if (activeRole !== 'Medic') {
      return <AccessDeniedView resourceName="Medic Clinical Inbox" requiredRoles="Medic" />;
    }
    return <ClinicalWorkspace mode="inbox" />;
  }

  if (activeNav === 'cases') {
    if (activeRole !== 'Medic' && activeRole !== 'Physiotherapist') {
      return <AccessDeniedView resourceName="Medical Case Records" requiredRoles="Medic or Physiotherapist" />;
    }
    return <ClinicalWorkspace mode="cases" />;
  }

  if (activeNav === 'programmes') return <ProgrammesPage />;
  if (activeNav === 'rosters') return <RostersPage />;
  if (activeNav === 'venues') return <VenuesPage />;

  if (activeNav.startsWith('library-')) {
    if (!canViewLibrary(activeRole)) {
      return <AccessDeniedView resourceName="Sports Science Library" requiredRoles="Staff" />;
    }
    if (activeNav === 'library-overview') return <LibraryOverviewPage />;
    if (activeNav === 'library-tests') return <TestsLibraryPage />;
    if (activeNav === 'library-batteries') return <BatteriesLibraryPage />;
    if (activeNav === 'library-benchmarks') return <BenchmarksLibraryPage />;
    if (activeNav === 'library-rounds') return <TestingRoundsPage />;
    if (activeNav === 'library-results') return <ResultsWorkspacePage />;
    if (activeNav === 'library-rankings') return <RankingsPage />;
    if (activeNav === 'library-settings') {
      if (!canManageLibrarySettings(activeRole)) {
        return <AccessDeniedView resourceName="Library Settings" requiredRoles="Admin" />;
      }
      return <LibrarySettingsPage />;
    }
  }

  if (activeNav === 'nutrition-admin') {
    return <AdminNutritionPage />;
  }
  if (activeNav === 'nutrition-queue') {
    return <NutritionQueuePage />;
  }
  if (activeNav === 'nutrition') {
    return <NutritionWorkspacePage />;
  }
  if (activeNav === 'my-nutrition') {
    return <AthleteNutritionPage />;
  }

  return <CalendarView />;
}

export default function App() {
  const darkMode = useAmsStore((s) => s.darkMode);
  return (
    <>
      <AppShell>
        <ViewRouter />
      </AppShell>
      <Toaster theme={darkMode ? 'dark' : 'light'} position="bottom-right" />
    </>
  );
}
