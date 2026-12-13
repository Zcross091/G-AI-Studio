import { useEffect, useState } from 'react';
import { getUpdaterState, subscribeToUpdater, type UpdaterState } from './updater';

/**
 * Subscribes a component to the shared updater state (see src/lib/updater.ts).
 *
 * The state lives outside React so the startup check, the update banner and
 * Settings all observe the same check/download/install progress.
 */
export function useUpdater(): UpdaterState {
  const [state, setState] = useState<UpdaterState>(getUpdaterState);

  useEffect(() => subscribeToUpdater(setState), []);

  return state;
}
