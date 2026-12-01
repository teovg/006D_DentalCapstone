import { useCallback, useMemo } from 'react';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useAppSession } from '@/app/AppSessionProvider';
import { readSingleParam } from '@/features/followup/followupHelpers';
import { ReminderDialog } from '@/features/followup/ReminderDialog';
import type { LockedMedicineContext, ScheduleMode } from '@/features/followup/ScheduleForm';

function parseModeParam(raw: string): ScheduleMode | undefined {
  if (raw === 'timer' || raw === 'medicine' || raw === 'care') return raw;
  return undefined;
}

export default function NewReminderDialogScreen() {
  const params = useLocalSearchParams<{
    modo?: string | string[];
    id?: string | string[];
    recetaId?: string | string[];
    medicamentoId?: string | string[];
  }>();

  const initialMode = parseModeParam(readSingleParam(params.modo));
  const editId = readSingleParam(params.id);
  const prescriptionId = readSingleParam(params.recetaId);
  const medicineId = readSingleParam(params.medicamentoId);

  const { activePatient } = useAppSession();

  const existingReminder = useMemo(
    () =>
      editId
        ? activePatient?.reminders.find((item) => item.id === editId) ?? undefined
        : undefined,
    [activePatient, editId],
  );

  const lockedMedicine = useMemo<LockedMedicineContext | undefined>(() => {
    if (!activePatient || !prescriptionId || !medicineId) return undefined;
    const prescription = activePatient.prescriptions.find((p) => p.id === prescriptionId);
    const medicine = prescription?.medicines.find((m) => m.id === medicineId);
    if (!prescription || !medicine) return undefined;
    return {
      prescriptionId: prescription.id,
      medicineId: medicine.id,
      medicineName: medicine.name,
      ...(medicine.instruction ? { instruction: medicine.instruction } : {}),
      ...(medicine.intervalHours ? { intervalHours: medicine.intervalHours } : {}),
      ...(medicine.days ? { days: medicine.days } : {}),
    };
  }, [activePatient, medicineId, prescriptionId]);

  const handleClose = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace('/(app)/recordatorios');
  }, []);

  return (
    <View style={styles.root}>
      <Stack.Screen options={{ headerShown: false }} />
      <ReminderDialog
        open
        onClose={handleClose}
        {...(initialMode ? { initialMode } : {})}
        {...(existingReminder ? { existingReminder } : {})}
        {...(lockedMedicine ? { lockedMedicine } : {})}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: 'transparent',
  },
});
