import { lazy, Suspense, useEffect, useState, type ComponentType, type LazyExoticComponent } from 'react';

import { useUi, type DialogState } from '@/stores/ui';

import { whenIdle } from './idle';

type Kind = Exclude<DialogState['kind'], 'none'>;

// Each dialog's code loads the first time it's needed (or once the page is idle), not with the
// shell. The palette brings cmdk and the wake-up call brings the spark, so this keeps them off
// the first load.
const loaders: Record<Kind, () => Promise<{ default: ComponentType }>> = {
  'sign-in': () => import('@/components/dialogs/SignInDialog').then((m) => ({ default: m.SignInDialog })),
  'set-alarm': () => import('@/components/dialogs/SetAlarmDialog').then((m) => ({ default: m.SetAlarmDialog })),
  phone: () => import('@/components/dialogs/PhoneDialog').then((m) => ({ default: m.PhoneDialog })),
  premium: () => import('@/components/dialogs/PremiumDialog').then((m) => ({ default: m.PremiumDialog })),
  palette: () => import('@/components/dialogs/CommandPalette').then((m) => ({ default: m.CommandPalette })),
  shortcuts: () => import('@/components/dialogs/ShortcutsDialog').then((m) => ({ default: m.ShortcutsDialog })),
};

const kinds = Object.keys(loaders) as Kind[];
const components = Object.fromEntries(kinds.map((k) => [k, lazy(loaders[k])])) as Record<Kind, LazyExoticComponent<ComponentType>>;

/**
 * Mounts each dialog once it has been opened, and keeps it mounted after, so it reads its own
 * open state from the store and can animate out as before.
 */
export function Dialogs() {
  const kind = useUi((s) => s.dialog.kind);
  const [mounted, setMounted] = useState<ReadonlySet<Kind>>(() => new Set());

  if (kind !== 'none' && !mounted.has(kind)) setMounted(new Set(mounted).add(kind));

  // Fetch them all in the background once the page has settled, so the first open is instant.
  useEffect(() => whenIdle(() => kinds.forEach((k) => void loaders[k]())), []);

  return (
    <Suspense fallback={null}>
      {kinds.map((k) => {
        if (!mounted.has(k)) return null;
        const Dialog = components[k];
        return <Dialog key={k} />;
      })}
    </Suspense>
  );
}
