import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { Linking, Platform } from 'react-native';

import { supabaseConfiguration } from '@/config/supabaseConfig';
import {
  PatientProfileMissingError,
  type InitialPatientInput,
} from '@/core/data/DentalRepository';
import {
  clearDentalRepositorySession,
  dentalRepository,
  supabaseClient,
} from '@/core/data/repository';
import { deviceStorage } from '@/design/mobile/deviceStorage';
import { durableUri } from '@/design/mobile/media';
import {
  teethFor,
  type DesignPatient,
  type DesignState,
} from '@/design/mobile/model';
import {
  mergeLocalRecords,
  RemoteWorkspace,
  validateRemoteState,
} from '@/design/mobile/remoteWorkspace';
import {
  commitClinicalChanges,
  hydrateWorkspace,
} from '@/design/mobile/runtimeModel';
import type { PatientTooth } from '@/domain/teeth/types';
import type { ConfirmedPrescription } from '@/features/documents/prescriptionProposal';
import type { BudgetCaptureDraft } from '@/features/documents/types';
import {
  getPasswordRecovery,
  parseRecoveryLink,
  type PasswordRecovery,
  type RecoveryState,
} from '@/infra/supabase/passwordRecovery';
import { accountDisplayName } from './accountPresentation';

export type AppSessionStatus =
  | 'invalid-config'
  | 'restoring'
  | 'recovery'
  | 'unauthenticated'
  | 'onboarding'
  | 'loading-workspace'
  | 'workspace-error'
  | 'ready';

export type WorkspaceUpdater = DesignState | ((current: DesignState) => DesignState);

export interface AppSessionContextValue {
  readonly status: AppSessionStatus;
  readonly configError: string | null;
  readonly authError: string | null;
  readonly workspaceError: string | null;
  readonly retryLoad: () => void;
  readonly mode: 'supabase' | 'local-demo';
  readonly session: Session | null;
  readonly supabaseClient: SupabaseClient | null;
  readonly accountEmail: string | null;
  readonly displayName: string | null;
  readonly storageScope: string;
  readonly recoveryState: RecoveryState;
  readonly passwordRecovery: PasswordRecovery | null;
  readonly exitRecovery: (requestNew: boolean) => Promise<void>;
  readonly completeRecovery: () => void;
  readonly requestRecoveryInitial: boolean;
  readonly clearRequestRecoveryInitial: () => void;
  readonly signOut: () => Promise<void>;
  readonly createInitialPatient: (input: InitialPatientInput) => Promise<void>;
  readonly workspace: DesignState | null;
  readonly activePatient: DesignPatient | null;
  readonly teeth: readonly PatientTooth[];
  readonly persistence: 'remote' | 'local';
  readonly commitWorkspace: (updaterOrNext: WorkspaceUpdater) => Promise<DesignState>;
  readonly confirmNumbering: (numbering: 'fdi' | 'universal') => Promise<void>;
  readonly setActivePatient: (patientId: string) => Promise<void>;
  readonly isDirty: boolean;
  readonly setDirty: (dirty: boolean) => void;
}

const passwordRecoveryController: PasswordRecovery | null = supabaseClient
  ? getPasswordRecovery(supabaseClient)
  : null;

const noRecoverySubscription = () => () => {};
const noRecoverySnapshot = (): RecoveryState => 'none';

const AppSessionContext = createContext<AppSessionContextValue | null>(null);

function workspaceStorageKey(scope: string): string {
  return `dentaltrack.workspace.v1.${scope}`;
}

function workspaceBackupKey(scope: string): string {
  return `dentaltrack.workspace.before-sync.v1.${scope}`;
}

function parseSavedWorkspace(raw: string | null): DesignState | null {
  if (!raw) return null;
  const parsed = JSON.parse(raw) as DesignState;
  if (
    !parsed ||
    !Array.isArray(parsed.patients) ||
    !parsed.patients.length ||
    !parsed.patients.some((patient) => patient.id === parsed.activePatientId)
  ) {
    throw new Error(
      'El registro local no se puede abrir. Conservamos sus datos; no se reiniciará automáticamente.',
    );
  }
  return parsed;
}

function hydrateLegacyDemoDocuments(state: DesignState): void {
  const budgets: BudgetCaptureDraft[] = JSON.parse(
    deviceStorage.get('dentaltrack.demo.confirmed-budgets.v1') ?? '[]',
  );
  const prescriptions: ConfirmedPrescription[] = JSON.parse(
    deviceStorage.get('dentaltrack.demo.confirmed-prescriptions.v1') ?? '[]',
  );
  const primary = state.patients[0];
  if (!primary) return;

  primary.budgets = budgets
    .filter((budget) => budget.status === 'confirmed')
    .map((budget) => ({
      id: budget.id,
      title: 'Plan de tratamiento',
      clinic: budget.clinicHint,
      image: budget.localUri,
      rows: (budget.items ?? []).map((row, index) => ({
        id: `${budget.id}-${index}`,
        title: row.description,
        toothIds: row.toothId ? [row.toothId] : [],
        amount: row.amountClp,
        general: !row.toothId,
        done: false,
      })),
      payments: [],
    }));

  primary.prescriptions = prescriptions.map((prescription) => ({
    id: prescription.id,
    title: 'Receta confirmada',
    date: prescription.createdAt,
    image: '',
    medicines: prescription.medicines.map((medicine, index) => ({
      id: `${prescription.id}-${index}`,
      name: medicine.name,
      instruction: medicine.sourceInstructions,
    })),
  }));
}

type WorkspaceLoadResult =
  | { readonly generation: string; readonly kind: 'ready'; readonly state: DesignState }
  | { readonly generation: string; readonly kind: 'onboarding' }
  | { readonly generation: string; readonly kind: 'error'; readonly message: string };

export function AppSessionProvider({ children }: { children: ReactNode }) {
  const isInvalidConfig = supabaseConfiguration.mode === 'invalid' || !dentalRepository;
  const mode: 'supabase' | 'local-demo' =
    supabaseConfiguration.mode === 'supabase' ? 'supabase' : 'local-demo';
  const configError =
    supabaseConfiguration.mode === 'invalid'
      ? supabaseConfiguration.message
      : !dentalRepository
        ? 'No pudimos cargar la aplicación.'
        : null;

  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(mode === 'supabase');
  const [authError, setAuthError] = useState<string | null>(null);
  const [requestRecoveryInitial, setRequestRecoveryInitial] = useState(false);

  const [workspaceResult, setWorkspaceResult] = useState<WorkspaceLoadResult | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [isDirty, setDirtyState] = useState(false);

  const workspaceRef = useRef<DesignState | null>(null);
  const remoteRef = useRef<RemoteWorkspace | null>(null);
  const previousUserIdRef = useRef<string | null>(null);
  const displayNameRef = useRef<string | null>(null);

  const recoveryState = useSyncExternalStore(
    passwordRecoveryController?.subscribe ?? noRecoverySubscription,
    passwordRecoveryController?.getSnapshot ?? noRecoverySnapshot,
  );

  const storageScope = session?.user.id ?? 'local-demo';
  const loadGeneration = `${storageScope}:${reloadKey}`;
  const displayName = accountDisplayName(session?.user.user_metadata.display_name);
  const accountEmail = session?.user.email ?? null;
  const persistence: 'remote' | 'local' =
    mode === 'supabase' && supabaseClient ? 'remote' : 'local';

  useEffect(() => {
    displayNameRef.current = displayName;
  }, [displayName]);

  // Suscripción real a sesión de Supabase y enlaces de recuperación (web + nativo)
  useEffect(() => {
    if (mode !== 'supabase' || !supabaseClient) return;
    const client = supabaseClient;
    let mounted = true;
    let initialized = false;

    const { data: listener } = client.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      const nextUserId = nextSession?.user.id ?? null;
      if (previousUserIdRef.current !== nextUserId) {
        previousUserIdRef.current = nextUserId;
        clearDentalRepositorySession();
        workspaceRef.current = null;
        remoteRef.current = null;
        setWorkspaceResult(null);
        setDirtyState(false);
      }
      setSession(nextSession);
      setAuthError(null);
      if (initialized) setAuthLoading(false);
    });

    const nativeLinks =
      Platform.OS !== 'web'
        ? Linking.addEventListener('url', ({ url }) => {
            void passwordRecoveryController?.consumeNativeLink(url);
          })
        : null;

    const handleWebHashChange = () => {
      if (typeof window === 'undefined') return;
      const incoming = window.location.href;
      const link = parseRecoveryLink(incoming);
      if (link.kind !== 'tokens' && link.kind !== 'invalid') return;
      void passwordRecoveryController?.consumeWebLink(incoming).then(() => {
        if (window.location.href !== incoming) return;
        const url = new URL(incoming);
        url.hash = '';
        window.history.replaceState(window.history.state, '', url.toString());
      });
    };

    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.addEventListener('hashchange', handleWebHashChange);
    }

    const restore = async () => {
      try {
        if (Platform.OS !== 'web') {
          await passwordRecoveryController?.consumeNativeLink(await Linking.getInitialURL());
        }
        const { data, error } = await client.auth.getSession();
        if (!mounted) return;
        if (error) setAuthError('No fue posible restaurar tu sesión.');
        const restored = error ? null : data.session;
        previousUserIdRef.current = restored?.user.id ?? null;
        passwordRecoveryController?.restore(restored);
        setSession(restored);
      } catch {
        if (!mounted) return;
        previousUserIdRef.current = null;
        passwordRecoveryController?.restore(null);
        setSession(null);
        setAuthError('No fue posible restaurar tu sesión.');
      } finally {
        initialized = true;
        if (mounted) setAuthLoading(false);
      }
    };

    void restore();

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
      nativeLinks?.remove();
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.removeEventListener('hashchange', handleWebHashChange);
      }
    };
  }, [mode]);

  const canLoadWorkspace =
    !isInvalidConfig &&
    Boolean(dentalRepository) &&
    (mode === 'local-demo' ||
      (!authLoading && recoveryState === 'none' && Boolean(session)));

  // Carga real de ficha dental + workspace sincronizado / local
  useEffect(() => {
    if (!canLoadWorkspace || !dentalRepository) {
      return;
    }

    const repository = dentalRepository;
    let mounted = true;

    const loadWorkspace = async () => {
      try {
        const loadedTeeth = await repository.listPermanentTeeth();
        if (!mounted) return;

        const [eventsResult, sessionsResult, appointmentsResult] = await Promise.allSettled([
          repository.listClinicalEvents(),
          repository.listSessions(),
          repository.listAppointments(),
        ]);
        if (!mounted) return;

        if (eventsResult.status === 'rejected') {
          throw new Error('No fue posible cargar el historial.');
        }
        if (appointmentsResult.status === 'rejected') {
          throw new Error('No fue posible cargar las citas.');
        }
        if (sessionsResult.status === 'rejected') {
          throw new Error('No fue posible cargar las atenciones.');
        }

        const key = workspaceStorageKey(storageScope);
        let saved: DesignState | null = null;
        let numberingAccount: 'fdi' | 'universal' | null = null;

        if (supabaseClient && repository.mode === 'supabase') {
          const remote = new RemoteWorkspace(supabaseClient, storageScope);
          remoteRef.current = remote;

          const raw = deviceStorage.get(key);
          const local = raw ? validateRemoteState(JSON.parse(raw)) : null;
          const stored = await remote.load();
          if (!mounted) return;

          const combined = stored ? mergeLocalRecords(stored, local) : local;
          if (combined && JSON.stringify(combined) !== JSON.stringify(stored)) {
            if (raw) deviceStorage.set(workspaceBackupKey(storageScope), raw);
            await remote.save(combined);
            if (!mounted) return;
          }
          saved = combined;

          const { data: sessionData, error: prefError } = await supabaseClient.auth.getSession();
          if (prefError) {
            throw new Error('No se pudieron cargar tus preferencias. Recarga para reintentar.');
          }
          if (!mounted) return;
          const value = sessionData.session?.user.user_metadata.dentaltrack_numbering;
          numberingAccount = value === 'fdi' || value === 'universal' ? value : null;
        } else {
          remoteRef.current = null;
          saved = parseSavedWorkspace(deviceStorage.get(key));
        }

        const hydrated = hydrateWorkspace(
          saved,
          loadedTeeth,
          eventsResult.value,
          appointmentsResult.value,
          displayNameRef.current,
        );

        if (numberingAccount) {
          hydrated.numbering = numberingAccount;
          hydrated.numberingConfirmed = true;
        }

        if (!saved && repository.mode === 'local-demo') {
          hydrateLegacyDemoDocuments(hydrated);
        }

        if (repository.mode === 'local-demo' && saved && saved.patients[0] && hydrated.patients[0]) {
          hydrated.patients[0].toothStates = saved.patients[0].toothStates;
        }

        workspaceRef.current = hydrated;
        setWorkspaceResult({
          generation: loadGeneration,
          kind: 'ready',
          state: hydrated,
        });
      } catch (error) {
        if (!mounted) return;
        workspaceRef.current = null;
        if (error instanceof PatientProfileMissingError) {
          setWorkspaceResult({ generation: loadGeneration, kind: 'onboarding' });
        } else {
          const message =
            error instanceof Error && error.message.trim().length > 0
              ? error.message
              : 'No fue posible abrir tu ficha dental.';
          setWorkspaceResult({
            generation: loadGeneration,
            kind: 'error',
            message,
          });
        }
      }
    };

    void loadWorkspace();

    return () => {
      mounted = false;
    };
  }, [canLoadWorkspace, loadGeneration, storageScope]);

  const currentResult =
    workspaceResult && workspaceResult.generation === loadGeneration
      ? workspaceResult
      : null;

  const workspace = currentResult?.kind === 'ready' ? currentResult.state : null;
  const workspaceError = currentResult?.kind === 'error' ? currentResult.message : null;
  const onboardingRequired = currentResult?.kind === 'onboarding';

  const retryLoad = useCallback(() => {
    setReloadKey((value) => value + 1);
  }, []);

  const completeRecovery = useCallback(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('auth');
      url.hash = '';
      window.history.replaceState(window.history.state, '', url.toString());
    }
    passwordRecoveryController?.complete();
  }, []);

  const exitRecovery = useCallback(
    async (requestNew: boolean) => {
      if (!supabaseClient) return;
      const { error } = await supabaseClient.auth.signOut({ scope: 'local' });
      if (error) throw error;
      setRequestRecoveryInitial(requestNew);
      completeRecovery();
    },
    [completeRecovery],
  );

  const clearRequestRecoveryInitial = useCallback(() => {
    setRequestRecoveryInitial(false);
  }, []);

  const signOut = useCallback(async () => {
    if (!supabaseClient) return;
    setAuthError(null);
    const { error } = await supabaseClient.auth.signOut({ scope: 'local' });
    if (error) {
      const message = 'No fue posible cerrar la sesión local. Intenta nuevamente.';
      setAuthError(message);
      throw new Error(message);
    }
    clearDentalRepositorySession();
    workspaceRef.current = null;
    remoteRef.current = null;
    setWorkspaceResult(null);
    setDirtyState(false);
  }, []);

  const createInitialPatient = useCallback(async (input: InitialPatientInput) => {
    if (!dentalRepository) {
      throw new Error('No pudimos conectar con el almacenamiento dental.');
    }
    await dentalRepository.createInitialPatient(input);
    setReloadKey((value) => value + 1);
  }, []);

  const commitWorkspace = useCallback(
    async (updaterOrNext: WorkspaceUpdater): Promise<DesignState> => {
      const previous = workspaceRef.current;
      if (!previous || !dentalRepository) {
        throw new Error('Tu ficha dental todavía no está lista para guardar cambios.');
      }

      const next = typeof updaterOrNext === 'function' ? updaterOrNext(previous) : updaterOrNext;
      const durable = JSON.parse(JSON.stringify(next)) as DesignState;

      for (const patient of durable.patients) {
        for (const item of patient.sessions) {
          if (item.audioUri?.startsWith('blob:')) {
            item.audioUri = await durableUri(item.audioUri);
          }
        }
      }

      if (remoteRef.current) {
        await remoteRef.current.save(durable, previous);
      } else {
        await commitClinicalChanges(dentalRepository, durable, previous);
      }

      deviceStorage.set(workspaceStorageKey(storageScope), JSON.stringify(durable));
      workspaceRef.current = durable;
      setWorkspaceResult({
        generation: loadGeneration,
        kind: 'ready',
        state: durable,
      });
      return durable;
    },
    [loadGeneration, storageScope],
  );

  const confirmNumbering = useCallback(
    async (numbering: 'fdi' | 'universal') => {
      if (supabaseClient && mode === 'supabase') {
        const { error } = await supabaseClient.auth.updateUser({
          data: { dentaltrack_numbering: numbering },
        });
        if (error) {
          throw new Error('No se pudo guardar la numeración. Intenta otra vez.');
        }
      }

      if (workspaceRef.current) {
        await commitWorkspace((current) => ({
          ...current,
          numbering,
          numberingConfirmed: true,
        }));
      }
    },
    [commitWorkspace, mode],
  );

  const setActivePatient = useCallback(
    async (patientId: string) => {
      const current = workspaceRef.current;
      if (!current) {
        throw new Error('Tu ficha dental no está disponible en este momento.');
      }
      if (!current.patients.some((patient) => patient.id === patientId)) {
        throw new Error('Este perfil ya no está disponible.');
      }
      if (current.activePatientId === patientId) {
        return;
      }
      await commitWorkspace((state) => ({
        ...state,
        activePatientId: patientId,
      }));
      setDirtyState(false);
    },
    [commitWorkspace],
  );

  const setDirty = useCallback((dirty: boolean) => {
    setDirtyState(dirty);
  }, []);

  const activePatient = useMemo<DesignPatient | null>(() => {
    if (!workspace) return null;
    return (
      workspace.patients.find((patient) => patient.id === workspace.activePatientId) ??
      workspace.patients[0] ??
      null
    );
  }, [workspace]);

  const teeth = useMemo<readonly PatientTooth[]>(() => {
    if (!activePatient) return [];
    return teethFor(activePatient);
  }, [activePatient]);

  const status: AppSessionStatus = useMemo(() => {
    if (isInvalidConfig) return 'invalid-config';
    if (mode === 'supabase') {
      if (authLoading || recoveryState === 'checking') return 'restoring';
      if (passwordRecoveryController && recoveryState !== 'none') return 'recovery';
      if (!session) return 'unauthenticated';
    }
    if (onboardingRequired) return 'onboarding';
    if (workspaceError) return 'workspace-error';
    if (!workspace || !activePatient) return 'loading-workspace';
    return 'ready';
  }, [
    activePatient,
    authLoading,
    isInvalidConfig,
    mode,
    onboardingRequired,
    recoveryState,
    session,
    workspace,
    workspaceError,
  ]);

  const value = useMemo<AppSessionContextValue>(
    () => ({
      status,
      configError,
      authError,
      workspaceError,
      retryLoad,
      mode,
      session,
      supabaseClient,
      accountEmail,
      displayName,
      storageScope,
      recoveryState,
      passwordRecovery: passwordRecoveryController,
      exitRecovery,
      completeRecovery,
      requestRecoveryInitial,
      clearRequestRecoveryInitial,
      signOut,
      createInitialPatient,
      workspace,
      activePatient,
      teeth,
      persistence,
      commitWorkspace,
      confirmNumbering,
      setActivePatient,
      isDirty,
      setDirty,
    }),
    [
      accountEmail,
      activePatient,
      authError,
      clearRequestRecoveryInitial,
      commitWorkspace,
      completeRecovery,
      configError,
      confirmNumbering,
      createInitialPatient,
      displayName,
      exitRecovery,
      isDirty,
      mode,
      persistence,
      recoveryState,
      requestRecoveryInitial,
      retryLoad,
      session,
      setActivePatient,
      setDirty,
      signOut,
      status,
      storageScope,
      teeth,
      workspace,
      workspaceError,
    ],
  );

  return <AppSessionContext.Provider value={value}>{children}</AppSessionContext.Provider>;
}

export function useAppSession(): AppSessionContextValue {
  const context = useContext(AppSessionContext);
  if (!context) {
    throw new Error('useAppSession debe utilizarse dentro de AppSessionProvider.');
  }
  return context;
}
