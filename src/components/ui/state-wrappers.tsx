import { AlertTriangle, Inbox, Lock, RefreshCw } from 'lucide-react';
import type { ReactNode } from 'react';
import { useAmsStore } from '../../store/useAmsStore';
import { Button } from './button';
import { Card, CardContent } from './card';

export function DashboardSkeleton() {
  return (
    <div className="space-y-4 animate-pulse" aria-busy="true" aria-label="Loading view">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="h-24 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="h-3 w-24 rounded bg-slate-200 dark:bg-slate-800" />
            <div className="mt-3 h-7 w-16 rounded bg-slate-200 dark:bg-slate-800" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2 h-72 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="h-4 w-40 rounded bg-slate-200 dark:bg-slate-800" />
          <div className="mt-4 space-y-3">
            {[1, 2, 3, 4].map((r) => (
              <div key={r} className="h-9 w-full rounded bg-slate-100 dark:bg-slate-800/70" />
            ))}
          </div>
        </div>
        <div className="h-72 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="h-4 w-32 rounded bg-slate-200 dark:bg-slate-800" />
          <div className="mt-4 space-y-3">
            {[1, 2, 3].map((r) => (
              <div key={r} className="h-14 w-full rounded bg-slate-100 dark:bg-slate-800/70" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  ctaLabel,
  onCta,
  icon,
}: {
  title: string;
  description: string;
  ctaLabel?: string;
  onCta?: () => void;
  icon?: ReactNode;
}) {
  return (
    <Card className="border-dashed">
      <CardContent className="flex flex-col items-center justify-center py-12 text-center">
        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-400">
          {icon ?? <Inbox className="h-5 w-5" />}
        </div>
        <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</h4>
        <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          {description}
        </p>
        {ctaLabel && onCta && (
          <Button size="sm" className="mt-4" onClick={onCta}>
            {ctaLabel}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

export function SimulatedErrorState({ onRetry }: { onRetry?: () => void }) {
  const setSimulatedViewState = useAmsStore((s) => s.setSimulatedViewState);
  return (
    <Card>
      <CardContent className="flex flex-col items-center justify-center py-12 text-center">
        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-600 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-400">
          <AlertTriangle className="h-5 w-5" />
        </div>
        <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Unable to load workspace data
        </h4>
        <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
          A temporary sync interruption occurred while reading local workspace state. Retry to restore the view.
        </p>
        <Button
          size="sm"
          variant="outline"
          className="mt-4"
          onClick={() => {
            setSimulatedViewState('ready');
            onRetry?.();
          }}
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Retry
        </Button>
      </CardContent>
    </Card>
  );
}

export function AccessDeniedView({
  resourceName = 'Clinical Case Record',
  requiredRoles = 'Medic or Physiotherapist',
}: {
  resourceName?: string;
  requiredRoles?: string;
}) {
  const { activeRole, setNav } = useAmsStore();
  return (
    <Card>
      <CardContent className="flex flex-col items-center justify-center py-14 text-center">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
          <Lock className="h-5 w-5" />
        </div>
        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Access denied
        </h3>
        <p className="mt-1.5 max-w-md text-sm text-slate-600 dark:text-slate-400">
          Your active role (<span className="font-medium text-slate-900 dark:text-slate-200">{activeRole}</span>) does not have permission to view <span className="font-medium text-slate-900 dark:text-slate-200">{resourceName}</span>.
        </p>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Clinical notes, injury causes, and Hooper item scores are restricted to {requiredRoles} roles and never blend across role switches.
        </p>
        <div className="mt-5 flex items-center gap-2">
          <Button size="sm" onClick={() => setNav('calendar')}>
            Return to Calendar
          </Button>
          <Button size="sm" variant="outline" onClick={() => setNav('dashboard')}>
            Go to {activeRole} Dashboard
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
