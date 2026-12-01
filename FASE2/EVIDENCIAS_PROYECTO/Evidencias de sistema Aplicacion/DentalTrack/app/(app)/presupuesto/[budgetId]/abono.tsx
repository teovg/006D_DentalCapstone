import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocalSearchParams, type Href } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { useAppSession } from '@/app/AppSessionProvider';
import { clp, recordPayment, updatePatient } from '@/design/mobile/model';
import {
  parseClpDigits,
  summarizeBudget,
  summarizeProcedurePayments,
} from '@/features/documents/documentHelpers';
import { createRecordId, readSingleParam } from '@/features/followup/followupHelpers';
import { safeBack } from '@/features/shell/navigation';
import {
  Icon,
  Section,
  SheetScaffold,
  StateView,
  TemporalField,
  Text,
  TextField,
} from '@/ui/kit';
import { webOnly } from '@/ui/kit/internal';
import { color, radius, size, space } from '@/ui/tokens';

function todayDateInput(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export default function BudgetPaymentSheetScreen() {
  const params = useLocalSearchParams<{ budgetId?: string | string[] }>();
  const budgetId = readSingleParam(params.budgetId);

  const { activePatient, commitWorkspace, setDirty } = useAppSession();
  const budget = useMemo(
    () => activePatient?.budgets.find((item) => item.id === budgetId) ?? null,
    [activePatient, budgetId],
  );

  const summary = useMemo(() => (budget ? summarizeBudget(budget) : null), [budget]);
  const paymentIdRef = useRef(createRecordId('pay'));
  const busyRef = useRef(false);

  const [amountRaw, setAmountRaw] = useState('');
  const [dateInput, setDateInput] = useState(() => todayDateInput());
  const [procedureId, setProcedureId] = useState('');
  const [note, setNote] = useState('');
  const [noteExpanded, setNoteExpanded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);

  const isDirty = touched && !saving;

  useEffect(() => {
    setDirty(isDirty);
    return () => setDirty(false);
  }, [isDirty, setDirty]);

  const procedureBalances = useMemo(() => {
    if (!budget) return [];
    return budget.rows
      .map((row) => ({
        row,
        ...summarizeProcedurePayments(budget, row),
      }))
      .filter((item) => item.assignedBalance > 0);
  }, [budget]);

  const selectedProcedureBalance = useMemo(() => {
    if (!procedureId) return summary?.balance ?? 0;
    const found = procedureBalances.find((item) => item.row.id === procedureId);
    return Math.min(summary?.balance ?? 0, found?.assignedBalance ?? 0);
  }, [procedureBalances, procedureId, summary?.balance]);

  const parsedAmount = parseClpDigits(amountRaw);

  const handleSave = async () => {
    if (!activePatient || !budget || !summary || busyRef.current) return;

    if (parsedAmount === null || parsedAmount <= 0) {
      setErrorMessage('Ingresa un monto mayor que cero en pesos chilenos.');
      return;
    }
    if (parsedAmount > summary.balance) {
      setErrorMessage(
        `El abono (${clp(parsedAmount)}) supera el saldo actual del presupuesto (${clp(summary.balance)}).`,
      );
      return;
    }
    if (procedureId && parsedAmount > selectedProcedureBalance) {
      setErrorMessage(
        `El abono supera el saldo disponible para esta prestación (${clp(selectedProcedureBalance)}).`,
      );
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateInput)) {
      setErrorMessage('Elige una fecha válida para el abono.');
      return;
    }

    busyRef.current = true;
    setSaving(true);
    setErrorMessage(null);

    try {
      const paymentIso = new Date(`${dateInput}T12:00:00`).toISOString();
      await commitWorkspace((current) =>
        updatePatient(current, activePatient.id, (patient) => ({
          ...patient,
          budgets: patient.budgets.map((item) =>
            item.id === budget.id
              ? recordPayment(item, {
                  id: paymentIdRef.current,
                  amount: parsedAmount,
                  date: paymentIso,
                  note: note.trim(),
                  procedureId,
                })
              : item,
          ),
        })),
      );
      setDirty(false);
      safeBack((budgetId ? `/presupuesto/${budgetId}` : '/(app)/(tabs)/documentos') as Href);
    } catch (err) {
      setErrorMessage(
        err instanceof Error && err.message.trim().length > 0
          ? err.message
          : 'No pudimos guardar el abono. Tu borrador sigue disponible para reintentar.',
      );
    } finally {
      busyRef.current = false;
      setSaving(false);
    }
  };

  if (!budget || !summary) {
    return (
      <SheetScaffold
        title="Registrar abono"
        cancelLabel="Cerrar"
        onCancel={() => safeBack('/(app)/(tabs)/documentos')}
      >
        <StateView
          kind="empty"
          icon="budget"
          title="Presupuesto no disponible"
          body="No encontramos este presupuesto en tu perfil activo."
        />
      </SheetScaffold>
    );
  }

  const returnHref = (budgetId ? `/presupuesto/${budgetId}` : '/(app)/(tabs)/documentos') as Href;

  return (
    <SheetScaffold
      title="Registrar abono"
      subtitle={`Saldo disponible: ${clp(summary.balance)}`}
      dirty={isDirty}
      onCancel={() => safeBack(returnHref)}
      primary={{
        label: 'Guardar abono',
        loading: saving,
        disabled: saving || summary.balance <= 0,
        onPress: () => {
          void handleSave();
        },
      }}
    >
      {errorMessage ? (
        <StateView
          kind="error"
          inline
          title="Revisa los datos del abono"
          body={errorMessage}
        />
      ) : null}

      <Section title="Monto y fecha">
        <TextField
          label="Importe del abono (CLP)"
          value={amountRaw}
          editable={!saving}
          keyboard="number-pad"
          placeholder="Ej. 50000"
          hint={
            parsedAmount
              ? `Monto a registrar: ${clp(parsedAmount)} (máximo ${clp(selectedProcedureBalance)})`
              : `Saldo disponible: ${clp(selectedProcedureBalance)}`
          }
          onChangeText={(next) => {
            setAmountRaw(next.replace(/\D/g, ''));
            setTouched(true);
            setErrorMessage(null);
          }}
        />

        <TemporalField
          mode="date"
          label="Fecha del abono"
          value={dateInput}
          disabled={saving}
          onChange={(next) => {
            setDateInput(next);
            setTouched(true);
            setErrorMessage(null);
          }}
        />
      </Section>

      <Section title="Asignación del abono">
        <View
          style={styles.optionList}
          accessibilityRole="radiogroup"
          {...webOnly({ role: 'radiogroup', 'aria-label': 'Asignación del abono' })}
        >
          <Pressable
            accessibilityRole="radio"
            accessibilityState={{ checked: procedureId === '', disabled: saving }}
            {...webOnly({ 'aria-checked': procedureId === '' })}
            disabled={saving}
            onPress={() => {
              setProcedureId('');
              setTouched(true);
              setErrorMessage(null);
            }}
            style={({ pressed }) => [
              styles.optionRow,
              procedureId === '' && styles.optionRowSelected,
              pressed && styles.optionRowPressed,
            ]}
          >
            <View style={styles.optionContent}>
              <Text variant="label" tone={procedureId === '' ? 'brand' : 'default'}>
                Abono general al presupuesto
              </Text>
              <Text variant="footnote" tone="secondary" numeric>
                {`Saldo total: ${clp(summary.balance)}`}
              </Text>
            </View>
            {procedureId === '' ? (
              <Icon name="check" size={size.iconSmall} tone="brand" />
            ) : null}
          </Pressable>

          {procedureBalances.map(({ row, assignedBalance }) => {
            const isSelected = procedureId === row.id;
            return (
              <Pressable
                key={row.id}
                accessibilityRole="radio"
                accessibilityState={{ checked: isSelected, disabled: saving }}
                {...webOnly({ 'aria-checked': isSelected })}
                disabled={saving}
                onPress={() => {
                  setProcedureId(row.id);
                  setTouched(true);
                  setErrorMessage(null);
                }}
                style={({ pressed }) => [
                  styles.optionRow,
                  isSelected && styles.optionRowSelected,
                  pressed && styles.optionRowPressed,
                ]}
              >
                <View style={styles.optionContent}>
                  <Text variant="label" tone={isSelected ? 'brand' : 'default'}>
                    {row.title}
                  </Text>
                  <Text variant="footnote" tone="secondary" numeric>
                    {`Saldo pendiente: ${clp(assignedBalance)}`}
                  </Text>
                </View>
                {isSelected ? (
                  <Icon name="check" size={size.iconSmall} tone="brand" />
                ) : null}
              </Pressable>
            );
          })}
        </View>
        <Text variant="footnote" tone="muted">
          Los abonos generales reducen el saldo total sin atribuirse automáticamente a una pieza. Un abono no marca la prestación como realizada.
        </Text>
      </Section>

      <Section title="Nota">
        {!noteExpanded ? (
          <Pressable
            testID="abono-note-toggle"
            accessibilityRole="button"
            accessibilityLabel={
              note.trim().length > 0
                ? `Editar nota o referencia: ${note.trim()}`
                : 'Añadir nota o referencia opcional'
            }
            accessibilityState={{ expanded: false, disabled: saving }}
            disabled={saving}
            onPress={() => setNoteExpanded(true)}
            style={({ pressed }) => [
              styles.noteDisclosureRow,
              pressed && !saving && styles.optionRowPressed,
            ]}
          >
            <Icon name={note.trim().length > 0 ? 'note' : 'plus'} size={size.iconSmall} tone="brand" />
            <View style={styles.noteDisclosureText}>
              <Text variant="label" tone={note.trim().length > 0 ? 'default' : 'brand'}>
                {note.trim().length > 0 ? 'Nota o referencia (opcional)' : 'Añadir nota o referencia (opcional)'}
              </Text>
              {note.trim().length > 0 ? (
                <Text variant="footnote" tone="secondary" numberOfLines={1}>
                  {note.trim()}
                </Text>
              ) : null}
            </View>
            <Text variant="footnote" tone="brand">
              {note.trim().length > 0 ? 'Editar' : 'Mostrar'}
            </Text>
          </Pressable>
        ) : (
          <View style={styles.noteExpandedBlock}>
            <TextField
              label="Nota o referencia"
              optional
              multiline
              value={note}
              editable={!saving}
              placeholder="Ej. Boleta, transferencia o comentario personal"
              onChangeText={(next) => {
                setNote(next);
                setTouched(true);
              }}
            />
            <Pressable
              testID="abono-note-collapse"
              accessibilityRole="button"
              accessibilityLabel="Ocultar campo de nota opcional"
              accessibilityState={{ expanded: true, disabled: saving }}
              disabled={saving}
              onPress={() => setNoteExpanded(false)}
              style={({ pressed }) => [
                styles.noteCollapseLink,
                pressed && !saving && styles.optionRowPressed,
              ]}
            >
              <Text variant="footnote" tone="brand">
                Ocultar nota (el texto se conserva)
              </Text>
            </Pressable>
          </View>
        )}
      </Section>
    </SheetScaffold>
  );
}

const styles = StyleSheet.create({
  noteDisclosureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: size.touch,
    paddingHorizontal: space[3],
    paddingVertical: space[2],
    gap: space[3],
    borderRadius: radius.control,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: color.line,
    backgroundColor: color.raised,
  },
  noteDisclosureText: {
    flex: 1,
    gap: space[1] / 2,
  },
  noteExpandedBlock: {
    gap: space[2],
  },
  noteCollapseLink: {
    alignSelf: 'flex-start',
    paddingVertical: space[1],
    paddingHorizontal: space[2],
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  optionList: {
    gap: space[2],
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: size.row,
    paddingHorizontal: space[3],
    paddingVertical: space[3],
    gap: space[3],
    borderRadius: radius.control,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: color.line,
    backgroundColor: color.raised,
  },
  optionRowSelected: {
    borderColor: color.brand,
    backgroundColor: color.brandSoft,
  },
  optionRowPressed: {
    backgroundColor: color.sunken,
  },
  optionContent: {
    flex: 1,
    gap: space[1] / 2,
  },
});
