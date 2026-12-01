import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocalSearchParams, type Href } from 'expo-router';
import { Platform } from 'react-native';

import { useAppSession } from '@/app/AppSessionProvider';
import { updatePatient } from '@/design/mobile/model';
import { findMedicineScheduleReminder } from '@/features/documents/documentHelpers';
import { readSingleParam } from '@/features/followup/followupHelpers';
import {
  ScheduleForm,
  type LockedMedicineContext,
  type ScheduleDraftSnapshot,
} from '@/features/followup/ScheduleForm';
import { syncDeviceReminders } from '@/features/reminders/deviceReminders';
import { safeBack } from '@/features/shell/navigation';
import { SheetScaffold, StateView } from '@/ui/kit';

export default function PrescriptionScheduleSheetScreen() {
  const params = useLocalSearchParams<{
    prescriptionId?: string | string[];
    medicamento?: string | string[];
  }>();

  const prescriptionId = readSingleParam(params.prescriptionId);
  const medicineParam = readSingleParam(params.medicamento);

  const { activePatient, storageScope, commitWorkspace, setDirty } = useAppSession();

  const prescription = useMemo(
    () =>
      activePatient?.prescriptions.find((item) => item.id === prescriptionId) ?? null,
    [activePatient, prescriptionId],
  );

  const targetMedicine = useMemo(() => {
    if (!prescription || !activePatient) return null;
    if (medicineParam) {
      const exact = prescription.medicines.find(
        (item) => item.id === medicineParam || item.name === medicineParam,
      );
      if (exact) return exact;
    }
    return (
      prescription.medicines.find(
        (item) =>
          !findMedicineScheduleReminder(activePatient, prescription.id, item.id),
      ) ??
      prescription.medicines[0] ??
      null
    );
  }, [activePatient, medicineParam, prescription]);

  const existingReminder = useMemo(() => {
    if (!activePatient || !prescription || !targetMedicine) return undefined;
    return (
      findMedicineScheduleReminder(
        activePatient,
        prescription.id,
        targetMedicine.id,
      ) ?? undefined
    );
  }, [activePatient, prescription, targetMedicine]);

  const lockedMedicine = useMemo<LockedMedicineContext | undefined>(() => {
    if (!prescription || !targetMedicine) return undefined;
    return {
      prescriptionId: prescription.id,
      medicineId: targetMedicine.id,
      medicineName: targetMedicine.name,
      ...(targetMedicine.instruction ? { instruction: targetMedicine.instruction } : {}),
      ...(targetMedicine.intervalHours
        ? { intervalHours: targetMedicine.intervalHours }
        : {}),
      ...(targetMedicine.days ? { days: targetMedicine.days } : {}),
    };
  }, [prescription, targetMedicine]);

  const snapshotRef = useRef<ScheduleDraftSnapshot | null>(null);
  const busyRef = useRef(false);

  const [dirty, setLocalDirty] = useState(false);
  const [canSubmit, setCanSubmit] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedReport, setSavedReport] = useState<{
    readonly recordMessage: string;
    readonly deviceMessage: string;
  } | null>(null);

  const isDirty = dirty && !saving && !savedReport;

  useEffect(() => {
    setDirty(isDirty);
    return () => setDirty(false);
  }, [isDirty, setDirty]);

  const handleDraftChange = useCallback((snapshot: ScheduleDraftSnapshot) => {
    snapshotRef.current = snapshot;
    setLocalDirty(snapshot.dirty);
    setCanSubmit(snapshot.canSubmit);
  }, []);

  const handleSave = async () => {
    if (!activePatient || !snapshotRef.current || busyRef.current) return;
    if (!snapshotRef.current.canSubmit) {
      setSaveError(
        snapshotRef.current.validationError ?? 'Revisa los datos antes de guardar.',
      );
      return;
    }

    busyRef.current = true;
    setSaving(true);
    setSaveError(null);

    try {
      const reminder = snapshotRef.current.buildReminder();

      await commitWorkspace((current) =>
        updatePatient(current, activePatient.id, (patient) => {
          const exists = patient.reminders.some((item) => item.id === reminder.id);
          return {
            ...patient,
            reminders: exists
              ? patient.reminders.map((item) =>
                  item.id === reminder.id ? reminder : item,
                )
              : [reminder, ...patient.reminders],
          };
        }),
      );

      const scope = `${storageScope}::${activePatient.id}`;
      const deviceResult = await syncDeviceReminders(reminder, scope);

      await commitWorkspace((current) =>
        updatePatient(current, activePatient.id, (patient) => ({
          ...patient,
          reminders: patient.reminders.map((item) =>
            item.id === reminder.id
              ? { ...item, nativeStatus: deviceResult.status }
              : item,
          ),
        })),
      );

      setDirty(false);
      setSavedReport({
        recordMessage: 'Horario guardado en tu ficha.',
        deviceMessage: deviceResult.message,
      });
    } catch (err) {
      setSaveError(
        err instanceof Error && err.message.trim().length > 0
          ? err.message
          : 'No pudimos guardar el horario. Tu borrador sigue disponible para reintentar.',
      );
    } finally {
      busyRef.current = false;
      setSaving(false);
    }
  };

  if (!activePatient || !prescription || !lockedMedicine) {
    return (
      <SheetScaffold
        title="Configurar horario"
        cancelLabel="Cerrar"
        onCancel={() => safeBack((prescriptionId ? `/receta/${prescriptionId}` : '/(app)/(tabs)/documentos') as Href)}
      >
        <StateView
          kind="empty"
          icon="pill"
          title="Medicamento no disponible"
          body="No encontramos la receta o el medicamento seleccionado en tu perfil activo."
        />
      </SheetScaffold>
    );
  }

  if (savedReport) {
    return (
      <SheetScaffold
        title="Horario guardado"
        cancelLabel="Cerrar"
        onCancel={() => safeBack((prescriptionId ? `/receta/${prescriptionId}` : '/(app)/(tabs)/documentos') as Href)}
        primary={{
          label: 'Listo',
          onPress: () => safeBack((prescriptionId ? `/receta/${prescriptionId}` : '/(app)/(tabs)/documentos') as Href),
        }}
      >
        <StateView
          kind="empty"
          icon="check"
          title={savedReport.recordMessage}
          body="Puedes revisar o ajustar tus horarios en cualquier momento desde la receta o en Recordatorios."
        />
        <StateView
          kind="empty"
          inline
          icon={Platform.OS === 'web' ? 'device' : 'bell'}
          title="Resultado en este dispositivo"
          body={savedReport.deviceMessage}
        />
      </SheetScaffold>
    );
  }

  return (
    <SheetScaffold
      title={existingReminder ? 'Editar horario' : 'Configurar horario'}
      subtitle={lockedMedicine.medicineName}
      dirty={isDirty}
      onCancel={() => safeBack((prescriptionId ? `/receta/${prescriptionId}` : '/(app)/(tabs)/documentos') as Href)}
      primary={{
        label: 'Guardar horario',
        loading: saving,
        disabled: saving || !canSubmit,
        onPress: () => {
          void handleSave();
        },
      }}
    >
      {saveError ? (
        <StateView
          kind="error"
          inline
          title="No pudimos guardar el horario"
          body={saveError}
        />
      ) : null}

      <ScheduleForm
        patient={activePatient}
        initialMode="medicine"
        {...(existingReminder ? { initialReminder: existingReminder } : {})}
        lockedMedicine={lockedMedicine}
        disabled={saving}
        onDraftChange={handleDraftChange}
      />
    </SheetScaffold>
  );
}
