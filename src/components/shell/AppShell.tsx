import {
  Activity,
  Apple,
  BarChart3,
  Bell,
  BookOpen,
  Building2,
  Calendar,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Clock,
  FileHeart,
  FolderKanban,
  Gauge,
  HeartPulse,
  HelpCircle,
  Inbox,
  LayoutDashboard,
  Moon,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  Sun,
  Trophy,
  UserCheck,
  UserRound,
  Users,
} from 'lucide-react';
import { Component, type ErrorInfo, type ReactNode, useEffect, useState } from 'react';
import { canManageLibrarySettings, canViewLibrary } from '../../lib/libraryRules';
import { showActionToast } from '../../lib/toast';
import { cn, parseClock } from '../../lib/utils';
import { useAmsStore, type NavSection } from '../../store/useAmsStore';
import type { Role } from '../../types/ams';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../ui/dialog';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';
import { CommandPalette } from './CommandPalette';

interface NavItem {
  id: NavSection;
  label: string;
  shortLabel: string;
  icon: typeof Calendar;
}

const NAV_BY_ROLE: Record<Role, NavItem[]> = {
  Admin: [
    { id: 'calendar', label: 'Calendar', shortLabel: 'Calendar', icon: Calendar },
    { id: 'dashboard', label: 'Dashboard', shortLabel: 'Dashboard', icon: LayoutDashboard },
    { id: 'athletes', label: 'Athletes', shortLabel: 'Athletes', icon: UserRound },
    { id: 'rpe', label: 'Staff-rated Load', shortLabel: 'Load', icon: Gauge },
    { id: 'programmes', label: 'Programmes', shortLabel: 'Programmes', icon: FolderKanban },
    { id: 'rosters', label: 'Rosters', shortLabel: 'Rosters', icon: Users },
    { id: 'venues', label: 'Venues', shortLabel: 'Venues', icon: Building2 },
    { id: 'nutrition-admin', label: 'Nutrition', shortLabel: 'Nutrition', icon: Apple },
  ],
  Coach: [
    { id: 'calendar', label: 'Calendar', shortLabel: 'Calendar', icon: Calendar },
    { id: 'dashboard', label: 'Dashboard', shortLabel: 'Dashboard', icon: LayoutDashboard },
    { id: 'athletes', label: 'Athletes', shortLabel: 'Athletes', icon: UserRound },
    { id: 'readiness', label: 'Readiness Board', shortLabel: 'Readiness', icon: Activity },
    { id: 'rpe', label: 'Staff-rated Load', shortLabel: 'Load', icon: Gauge },
    { id: 'programmes', label: 'Programmes', shortLabel: 'Programmes', icon: FolderKanban },
    { id: 'rosters', label: 'Rosters', shortLabel: 'Rosters', icon: Users },
    { id: 'venues', label: 'Venues', shortLabel: 'Venues', icon: Building2 },
  ],
  'S&C Coach': [
    { id: 'calendar', label: 'Calendar', shortLabel: 'Calendar', icon: Calendar },
    { id: 'athletes', label: 'Athletes', shortLabel: 'Athletes', icon: UserRound },
    { id: 'programmes', label: 'Programmes', shortLabel: 'Programmes', icon: FolderKanban },
    { id: 'rpe', label: 'Staff-rated Load', shortLabel: 'Load', icon: Gauge },
    { id: 'rosters', label: 'Rosters', shortLabel: 'Rosters', icon: Users },
    { id: 'venues', label: 'Venues', shortLabel: 'Venues', icon: Building2 },
  ],
  Psychologist: [
    { id: 'calendar', label: 'Calendar', shortLabel: 'Calendar', icon: Calendar },
    { id: 'athletes', label: 'Athletes', shortLabel: 'Athletes', icon: UserRound },
    { id: 'programmes', label: 'Programmes', shortLabel: 'Programmes', icon: FolderKanban },
  ],
  Athlete: [
    { id: 'calendar', label: 'My Schedule', shortLabel: 'Schedule', icon: Calendar },
    { id: 'dashboard', label: 'Dashboard', shortLabel: 'Today', icon: LayoutDashboard },
    { id: 'morning-check', label: 'Morning Check', shortLabel: 'Check-in', icon: HeartPulse },
    { id: 'my-log', label: 'My Log', shortLabel: 'My Log', icon: Activity },
    { id: 'my-status', label: 'My Status', shortLabel: 'Status', icon: UserCheck },
    { id: 'my-results', label: 'My Results', shortLabel: 'Results', icon: BarChart3 },
    { id: 'my-rosters', label: 'My Rosters', shortLabel: 'Rosters', icon: Trophy },
    { id: 'my-nutrition', label: 'Nutrition', shortLabel: 'Nutrition', icon: Apple },
  ],
  Medic: [
    { id: 'calendar', label: 'Calendar', shortLabel: 'Calendar', icon: Calendar },
    { id: 'dashboard', label: 'Dashboard', shortLabel: 'Dashboard', icon: LayoutDashboard },
    { id: 'athletes', label: 'Athletes', shortLabel: 'Athletes', icon: UserRound },
    { id: 'inbox', label: 'Clinical Inbox', shortLabel: 'Inbox', icon: Inbox },
    { id: 'cases', label: 'Cases & Return Plans', shortLabel: 'Cases', icon: FileHeart },
    { id: 'rpe', label: 'Staff-rated Load', shortLabel: 'Load', icon: Gauge },
    { id: 'programmes', label: 'Programmes', shortLabel: 'Programmes', icon: FolderKanban },
  ],
  Physiotherapist: [
    { id: 'calendar', label: 'Calendar', shortLabel: 'Calendar', icon: Calendar },
    { id: 'dashboard', label: 'Dashboard', shortLabel: 'Dashboard', icon: LayoutDashboard },
    { id: 'athletes', label: 'Athletes', shortLabel: 'Athletes', icon: UserRound },
    { id: 'cases', label: 'My Cases', shortLabel: 'Cases', icon: FileHeart },
    { id: 'rpe', label: 'Staff-rated Load', shortLabel: 'Load', icon: Gauge },
    { id: 'programmes', label: 'Programmes', shortLabel: 'Programmes', icon: FolderKanban },
  ],
  'Team Manager': [
    { id: 'calendar', label: 'Calendar', shortLabel: 'Calendar', icon: Calendar },
    { id: 'dashboard', label: 'Dashboard', shortLabel: 'Dashboard', icon: LayoutDashboard },
    { id: 'athletes', label: 'Athletes', shortLabel: 'Athletes', icon: UserRound },
    { id: 'programmes', label: 'Programmes', shortLabel: 'Programmes', icon: FolderKanban },
    { id: 'rosters', label: 'Rosters', shortLabel: 'Rosters', icon: Users },
    { id: 'venues', label: 'Venues', shortLabel: 'Venues', icon: Building2 },
  ],
  'Performance Analyst': [
    { id: 'calendar', label: 'Calendar', shortLabel: 'Calendar', icon: Calendar },
    { id: 'athletes', label: 'Athletes', shortLabel: 'Athletes', icon: UserRound },
    { id: 'programmes', label: 'Programmes', shortLabel: 'Programmes', icon: FolderKanban },
  ],
  Biomechanist: [
    { id: 'calendar', label: 'Calendar', shortLabel: 'Calendar', icon: Calendar },
    { id: 'athletes', label: 'Athletes', shortLabel: 'Athletes', icon: UserRound },
    { id: 'programmes', label: 'Programmes', shortLabel: 'Programmes', icon: FolderKanban },
  ],
  Nutritionist: [
    { id: 'calendar', label: 'Calendar', shortLabel: 'Calendar', icon: Calendar },
    { id: 'athletes', label: 'Athletes', shortLabel: 'Athletes', icon: UserRound },
    { id: 'programmes', label: 'Programmes', shortLabel: 'Programmes', icon: FolderKanban },
    { id: 'nutrition-queue', label: 'Nutrition queue', shortLabel: 'Queue', icon: ClipboardList },
    { id: 'nutrition', label: 'Nutrition', shortLabel: 'Nutrition', icon: Apple },
  ],
};

const NAV_TITLES: Record<NavSection, string> = {
  calendar: 'Calendar',
  dashboard: 'Dashboard',
  athletes: 'Athletes',
  programmes: 'Programmes',
  rosters: 'Rosters',
  venues: 'Venues',
  readiness: 'Readiness Board',
  rpe: 'Staff-rated Load',
  'morning-check': 'Morning Check',
  'my-schedule': 'My Schedule',
  'my-log': 'My Log',
  'my-status': 'My Status & Return Plan',
  inbox: 'Medic Inbox',
  cases: 'Medical Cases',
  'session-detail': 'Session Detail',
  'athlete-profile': 'Athlete Profile',
  'library-overview': 'Sports Science Library',
  'library-tests': 'Tests',
  'library-batteries': 'Test Batteries',
  'library-benchmarks': 'Benchmarks',
  'library-rounds': 'Testing Rounds',
  'library-results': 'Results',
  'library-rankings': 'Rankings',
  'library-settings': 'Library Settings',
  'my-tests': 'My Tests',
  'my-results': 'My Results',
  'my-rosters': 'My Rosters',
  'nutrition-admin': 'Nutrition',
  'nutrition-queue': 'Nutrition queue',
  nutrition: 'Nutrition',
  'my-nutrition': 'Nutrition',
  'access-denied': 'Access Denied',
};

interface PageErrorBoundaryProps {
  children: ReactNode;
  resetKey: string;
  onBack: () => void;
}

interface PageErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

class PageErrorBoundary extends Component<PageErrorBoundaryProps, PageErrorBoundaryState> {
  state: PageErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  };

  static getDerivedStateFromError(error: Error): PageErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected error occurred while rendering this page.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('PageErrorBoundary caught an error:', error, info);
  }

  componentDidUpdate(prevProps: PageErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, errorMessage: '' });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="mx-auto max-w-xl rounded-xl border border-rose-200 bg-white p-6 shadow-xs space-y-4 dark:border-rose-900 dark:bg-slate-900"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div className="min-w-0 space-y-1">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Something went wrong
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 break-words">
                {this.state.errorMessage}
              </p>
            </div>
          </div>
          <div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                this.setState({ hasError: false, errorMessage: '' });
                this.props.onBack();
              }}
            >
              Back
            </Button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export function AppShell({ children }: { children: ReactNode }) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(true);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);

  const {
    users,
    activeUserId,
    activeRole,
    activeNav,
    demoClock,
    darkMode,
    notifications,
    simulatedViewState,
    libraryBuilderContext,
    libraryReturnTarget,
    setNav,
    setLibraryBuilderContext,
    openLibrarySection,
    switchPersona,
    switchRole,
    setDemoClock,
    resetDemoData,
    toggleDarkMode,
    markNotificationRead,
    markAllNotificationsRead,
    simulateEvent,
    setSimulatedViewState,
    triggerFailNextResultSave,
  } = useAmsStore();

  const activeUser = users.find((u) => u.id === activeUserId)!;
  const navItems = NAV_BY_ROLE[activeRole];
  const showLibrary = canViewLibrary(activeRole);
  const showLibrarySettings = canManageLibrarySettings(activeRole);
  const isLibraryActive = activeNav.startsWith('library-');
  const librarySubItems: Array<{
    id:
      | 'library-overview'
      | 'library-tests'
      | 'library-batteries'
      | 'library-benchmarks'
      | 'library-rounds'
      | 'library-results'
      | 'library-rankings'
      | 'library-settings';
    label: string;
  }> = [
    { id: 'library-overview', label: 'Overview' },
    { id: 'library-tests', label: 'Tests' },
    { id: 'library-batteries', label: 'Test Batteries' },
    { id: 'library-benchmarks', label: 'Benchmarks' },
    { id: 'library-rounds', label: 'Testing Rounds' },
    { id: 'library-results', label: 'Results' },
    { id: 'library-rankings', label: 'Rankings' },
    ...(showLibrarySettings ? [{ id: 'library-settings' as const, label: 'Settings' }] : []),
  ];
  const { date: clockDate, time: clockTime } = parseClock(demoClock);

  const visibleNotifications = notifications.filter((n) => {
    if (n.targetRole && n.targetRole !== activeRole) return false;
    if (n.targetUserId && n.targetUserId !== activeUserId) return false;
    return (!n.targetUserId && !n.targetRole) || n.targetUserId === activeUserId || n.targetRole === activeRole;
  });
  const unreadCount = visibleNotifications.filter((n) => !n.read).length;

  useEffect(() => {
    let lastKey = '';
    const handleKey = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.key === '?') {
        e.preventDefault();
        setShortcutsOpen(true);
        return;
      }
      if (lastKey === 'g') {
        if (e.key.toLowerCase() === 'c') setNav('calendar');
        if (e.key.toLowerCase() === 'd') setNav('dashboard');
        lastKey = '';
        return;
      }
      lastKey = e.key.toLowerCase();
      setTimeout(() => {
        lastKey = '';
      }, 600);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [setNav]);

  const personas = users.filter((u) => u.isPersona);
  const initials = activeUser.name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Desktop Collapsible Left Sidebar */}
      <aside
        className={cn(
          'hidden md:flex flex-col shrink-0 border-r border-slate-200 bg-white transition-all duration-150 dark:border-slate-800 dark:bg-slate-900',
          sidebarCollapsed ? 'w-16' : 'w-60'
        )}
      >
        <div className="flex h-14 items-center justify-between border-b border-slate-200 px-3.5 dark:border-slate-800">
          {!sidebarCollapsed && (
            <div className="min-w-0">
              <div className="text-sm font-semibold tracking-tight text-slate-900 truncate dark:text-slate-100">
                Apex HPC
              </div>
              <div className="text-[11px] text-slate-500 truncate dark:text-slate-400">
                High Performance Centre
              </div>
            </div>
          )}
          <button
            onClick={() => setSidebarCollapsed((c) => !c)}
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-slate-100 cursor-pointer"
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        </div>

        <nav className="flex-1 space-y-1 p-2.5" aria-label="Primary navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setNav(item.id)}
                className={cn(
                  'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer',
                  active
                    ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
                )}
                title={sidebarCollapsed ? item.label : undefined}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}

          {showLibrary && (
            <div className="pt-2 mt-2 border-t border-slate-100 dark:border-slate-800 space-y-1">
              <button
                type="button"
                onClick={() => {
                  if (sidebarCollapsed) {
                    openLibrarySection('library-overview');
                  } else {
                    setLibraryOpen((o) => !o);
                  }
                }}
                className={cn(
                  'flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors cursor-pointer',
                  isLibraryActive
                    ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
                )}
                title={sidebarCollapsed ? 'Sports Science Library' : undefined}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <BookOpen className="h-4 w-4 shrink-0" />
                  {!sidebarCollapsed && (
                    <span className="truncate">Sports Science Library</span>
                  )}
                </span>
                {!sidebarCollapsed &&
                  (libraryOpen ? (
                    <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-70" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-70" />
                  ))}
              </button>

              {!sidebarCollapsed && libraryOpen && (
                <div className="ml-4 pl-3 border-l border-slate-200 dark:border-slate-800 space-y-0.5">
                  {librarySubItems.map((sub) => {
                    const active = activeNav === sub.id;
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => openLibrarySection(sub.id)}
                        className={cn(
                          'flex w-full items-center rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                          active
                            ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
                        )}
                      >
                        <span className="truncate">{sub.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </nav>

        {!sidebarCollapsed && (
          <div className="border-t border-slate-200 p-3 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400 space-y-1">
            <div className="flex items-center justify-between">
              <span>System clock</span>
              <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                {clockDate} {clockTime}
              </span>
            </div>
            <button
              onClick={() => setShortcutsOpen(true)}
              className="flex items-center gap-1.5 text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
            >
              <HelpCircle className="h-3.5 w-3.5" />
              <span>Keyboard shortcuts (?)</span>
            </button>
          </div>
        )}
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col pb-16 md:pb-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 lg:px-6 dark:border-slate-800 dark:bg-slate-900">
          {/* Left: Org name (mobile) + Search / Command Palette */}
          <div className="flex items-center gap-3 min-w-0">
            <span className="md:hidden text-sm font-semibold tracking-tight whitespace-nowrap shrink-0">
              Apex HPC
            </span>
            <button
              onClick={() => setCmdOpen(true)}
              className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-500 hover:border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Search className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline whitespace-nowrap">Search athlete, programme, session...</span>
              <span className="sm:hidden">Search</span>
              <kbd className="hidden lg:inline rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] text-slate-500 dark:border-slate-700 dark:bg-slate-900">
                ⌘K
              </kbd>
            </button>
          </div>

          {/* Right: Role switcher (if >1 role), Bell, Demo menu, Theme, Avatar */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Role switcher: only shown with roles this person holds */}
            {activeUser.roles.length > 1 ? (
              <div
                className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800"
                role="group"
                aria-label="Role switcher"
              >
                {activeUser.roles.map((r) => (
                  <button
                    key={r}
                    onClick={() => switchRole(r)}
                    className={cn(
                      'rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer',
                      activeRole === r
                        ? 'bg-indigo-600 text-white dark:bg-indigo-500'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                    )}
                  >
                    {r}
                  </button>
                ))}
              </div>
            ) : (
              <span className="hidden sm:inline text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
                {activeRole}
              </span>
            )}

            {/* Notification Bell (strictly neutral wording) */}
            <Popover>
              <PopoverTrigger asChild>
                <button
                  className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                  aria-label="Notifications"
                >
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-indigo-600 px-1 text-[10px] font-semibold text-white tabular-nums">
                      {unreadCount}
                    </span>
                  )}
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-80 p-0">
                <div className="flex items-center justify-between border-b border-slate-200 px-3.5 py-2.5 dark:border-slate-800">
                  <span className="text-xs font-semibold">Notifications</span>
                  {unreadCount > 0 && (
                    <button
                      onClick={markAllNotificationsRead}
                      className="text-[11px] font-medium text-indigo-600 hover:underline dark:text-indigo-400 cursor-pointer"
                    >
                      Mark all read
                    </button>
                  )}
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                  {visibleNotifications.length === 0 ? (
                    <div className="p-4 text-center text-xs text-slate-500">
                      No notifications for {activeRole}.
                    </div>
                  ) : (
                    visibleNotifications.map((n) => (
                      <button
                        key={n.id}
                        onClick={() => markNotificationRead(n.id)}
                        className={cn(
                          'w-full px-3.5 py-2.5 text-left text-xs transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer',
                          !n.read && 'bg-indigo-50/40 dark:bg-indigo-950/20'
                        )}
                      >
                        <div className="text-slate-800 dark:text-slate-200">{n.message}</div>
                        <div className="mt-1 font-mono text-[10px] text-slate-400 tabular-nums">
                          {n.createdAt.replace('T', ' ')}
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </PopoverContent>
            </Popover>

            {/* Workspace Controls Menu */}
            <Popover>
              <PopoverTrigger asChild>
                <button className="flex h-9 items-center gap-1.5 rounded-lg border border-dashed border-indigo-300 bg-indigo-50/60 px-2.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100/70 dark:border-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300 dark:hover:bg-indigo-950/70 whitespace-nowrap shrink-0 cursor-pointer">
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>Controls</span>
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-80 space-y-3.5 p-4">
                <div className="flex items-center justify-between border-b border-slate-200 pb-2 dark:border-slate-800">
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Workspace Controls
                  </span>
                  <button
                    onClick={() => {
                      resetDemoData();
                      showActionToast('Workspace data reset to initial state', false);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-600 hover:underline dark:text-rose-400 cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Reset data
                  </button>
                </div>

                {/* Persona Switcher */}
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Switch Persona
                  </label>
                  <select
                    value={activeUserId}
                    onChange={(e) => switchPersona(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    {personas.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} — {p.roles.join(' + ')}
                      </option>
                    ))}
                  </select>
                </div>

                {/* System Clock */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1">
                      <Clock className="h-3 w-3" /> System Clock
                    </label>
                    <span className="font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-300">
                      {clockDate} {clockTime}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      type="date"
                      value={clockDate}
                      onChange={(e) => setDemoClock(`${e.target.value}T${clockTime}`)}
                      className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-mono dark:border-slate-700 dark:bg-slate-800"
                    />
                    <input
                      type="time"
                      value={clockTime}
                      onChange={(e) => setDemoClock(`${clockDate}T${e.target.value}`)}
                      className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-mono dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {[
                      { label: 'Tue 08:45', val: '2026-11-24T08:45' },
                      { label: 'Tue 10:15', val: '2026-11-24T10:15' },
                      { label: 'Tue 16:45', val: '2026-11-24T16:45' },
                      { label: 'Wed 09:30', val: '2026-11-25T09:30' },
                    ].map((preset) => (
                      <button
                        key={preset.val}
                        onClick={() => setDemoClock(preset.val)}
                        className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 cursor-pointer"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Trigger Events */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Quick Trigger
                  </div>
                  <div className="grid grid-cols-1 gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 text-[11px] justify-start px-2"
                      onClick={() => showActionToast(simulateEvent('hooper'))}
                    >
                      Athlete submits Hooper
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 text-[11px] justify-start px-2"
                      onClick={() => showActionToast(simulateEvent('medic-off-duty'), false)}
                    >
                      Medic goes off duty
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 text-[11px] justify-start px-2"
                      onClick={() => showActionToast(simulateEvent('load-spike'), false)}
                    >
                      Load spike
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 text-[11px] justify-start px-2"
                      onClick={() => {
                        triggerFailNextResultSave();
                        showActionToast(
                          'Next result save will fail (retry preserves unsaved data)',
                          false
                        );
                      }}
                    >
                      Test failed result save
                    </Button>
                  </div>
                </div>

                {/* UI State Check (loading / error / access denied) */}
                <div className="space-y-1.5 border-t border-slate-200 pt-2.5 dark:border-slate-800">
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    State & Permission Check
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {(['ready', 'loading', 'error'] as const).map((mode) => (
                      <button
                        key={mode}
                        onClick={() => setSimulatedViewState(mode)}
                        className={cn(
                          'rounded border px-2 py-0.5 text-[11px] capitalize cursor-pointer',
                          simulatedViewState === mode
                            ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                            : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                        )}
                      >
                        {mode}
                      </button>
                    ))}
                    <button
                      onClick={() => setNav('access-denied')}
                      className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300 cursor-pointer"
                    >
                      <ShieldAlert className="h-3 w-3" />
                      Access denied
                    </button>
                  </div>
                </div>
              </PopoverContent>
            </Popover>

            {/* Dark Mode Toggle */}
            <button
              onClick={toggleDarkMode}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {/* User Avatar + Name */}
            <div className="flex items-center gap-2 pl-1">
              <div
                className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-600 text-xs font-semibold text-white shrink-0"
                title={`${activeUser.name} (${activeRole})`}
              >
                {initials}
              </div>
              <div className="hidden lg:block leading-tight">
                <div className="text-xs font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                  {activeUser.name}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  {activeRole}
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* Breadcrumb Subheader */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 bg-white/60 px-4 py-2 text-xs text-slate-500 lg:px-6 dark:border-slate-800/80 dark:bg-slate-900/40 dark:text-slate-400">
          <div className="flex items-center gap-1.5">
            <span>Apex HPC</span>
            <ChevronRight className="h-3.5 w-3.5" />
            <span>{activeRole}</span>
            <ChevronRight className="h-3.5 w-3.5" />
            <span className="font-medium text-slate-900 dark:text-slate-100">
              {NAV_TITLES[activeNav]}
            </span>
          </div>
          <div className="flex items-center gap-3 text-[11px] font-mono tabular-nums">
            <span>
              {clockDate} {clockTime}
            </span>
          </div>
        </div>

        {/* Viewport Content */}
        <main className="flex-1 p-4 lg:p-6 max-w-[1600px] w-full mx-auto">
          <PageErrorBoundary
            resetKey={`${activeNav}:${libraryBuilderContext.mode}:${libraryBuilderContext.editingId ?? ''}`}
            onBack={() => {
              if (libraryBuilderContext.mode !== 'none') {
                setLibraryBuilderContext({ mode: 'none' });
              } else if (libraryReturnTarget) {
                setNav(libraryReturnTarget.nav);
              } else if (activeNav.startsWith('library-') && activeNav !== 'library-overview') {
                openLibrarySection('library-overview');
              } else {
                setNav('calendar');
              }
            }}
          >
            {children}
          </PageErrorBoundary>
        </main>
      </div>

      {/* Mobile Bottom Tab Bar (< 768px · max 5 slots, 48px touch targets) */}
      {(() => {
        const mobileAllItems: NavItem[] = showLibrary
          ? [
              ...navItems,
              {
                id: 'library-overview' as NavSection,
                label: 'Sports Science Library',
                shortLabel: 'Library',
                icon: BookOpen,
              },
            ]
          : navItems;
        const hasOverflow = mobileAllItems.length > 5;
        const primaryMobileItems = hasOverflow ? mobileAllItems.slice(0, 4) : mobileAllItems;
        const overflowMobileItems = hasOverflow ? mobileAllItems.slice(4) : [];
        const overflowActive = overflowMobileItems.some((item) =>
          item.id === 'library-overview' ? isLibraryActive : activeNav === item.id
        );

        return (
          <>
            <nav
              className="fixed bottom-0 left-0 right-0 z-40 flex md:hidden items-center justify-around border-t border-slate-200 bg-white/95 backdrop-blur-md h-16 px-1 dark:border-slate-800 dark:bg-slate-900/95"
              aria-label="Mobile navigation"
            >
              {primaryMobileItems.map((item) => {
                const Icon = item.icon;
                const active =
                  item.id === 'library-overview' ? isLibraryActive : activeNav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setMobileMoreOpen(false);
                      if (item.id === 'library-overview') {
                        openLibrarySection('library-overview');
                      } else {
                        setNav(item.id);
                      }
                    }}
                    className={cn(
                      'flex flex-1 flex-col items-center justify-center min-h-[48px] py-1 text-[10px] font-medium cursor-pointer',
                      active
                        ? 'text-indigo-600 dark:text-indigo-400'
                        : 'text-slate-500 dark:text-slate-400'
                    )}
                  >
                    <Icon className="h-4 w-4 mb-0.5" />
                    <span className="truncate max-w-[64px]">{item.shortLabel}</span>
                  </button>
                );
              })}

              {hasOverflow && (
                <button
                  type="button"
                  onClick={() => setMobileMoreOpen(true)}
                  className={cn(
                    'flex flex-1 flex-col items-center justify-center min-h-[48px] py-1 text-[10px] font-medium cursor-pointer',
                    overflowActive
                      ? 'text-indigo-600 dark:text-indigo-400'
                      : 'text-slate-500 dark:text-slate-400'
                  )}
                >
                  <MoreHorizontal className="h-4 w-4 mb-0.5" />
                  <span className="truncate max-w-[64px]">More</span>
                </button>
              )}
            </nav>

            <Dialog open={mobileMoreOpen} onOpenChange={setMobileMoreOpen}>
              <DialogContent className="max-w-sm w-[calc(100vw-24px)] rounded-xl">
                <DialogHeader>
                  <DialogTitle>More navigation</DialogTitle>
                </DialogHeader>
                <div className="space-y-1.5">
                  {overflowMobileItems.map((item) => {
                    const Icon = item.icon;
                    const active =
                      item.id === 'library-overview' ? isLibraryActive : activeNav === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setMobileMoreOpen(false);
                          if (item.id === 'library-overview') {
                            openLibrarySection('library-overview');
                          } else {
                            setNav(item.id);
                          }
                        }}
                        className={cn(
                          'flex w-full items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left text-sm font-medium min-h-[48px] cursor-pointer',
                          active
                            ? 'border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200'
                            : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200'
                        )}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </DialogContent>
            </Dialog>
          </>
        );
      })()}

      <CommandPalette open={cmdOpen} onOpenChange={setCmdOpen} />

      <Dialog open={shortcutsOpen} onOpenChange={setShortcutsOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Keyboard Shortcuts</DialogTitle>
          </DialogHeader>
          <div className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-600 dark:text-slate-300">Open Command Palette</span>
              <kbd className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono dark:border-slate-700 dark:bg-slate-800">
                ⌘K / Ctrl+K
              </kbd>
            </div>
            <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-600 dark:text-slate-300">Go to Calendar</span>
              <kbd className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono dark:border-slate-700 dark:bg-slate-800">
                G then C
              </kbd>
            </div>
            <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-600 dark:text-slate-300">Go to Dashboard</span>
              <kbd className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono dark:border-slate-700 dark:bg-slate-800">
                G then D
              </kbd>
            </div>
            <div className="flex items-center justify-between py-1">
              <span className="text-slate-600 dark:text-slate-300">Show Shortcuts</span>
              <kbd className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono dark:border-slate-700 dark:bg-slate-800">
                ?
              </kbd>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
