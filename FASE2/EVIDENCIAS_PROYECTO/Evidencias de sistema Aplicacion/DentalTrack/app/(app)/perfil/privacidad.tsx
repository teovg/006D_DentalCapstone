import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useAppSession } from '@/app/AppSessionProvider';
import { formatDocumentDate } from '@/features/documents/documentHelpers';
import {
  clearOriginalReferenceFromWorkspace,
  originalEntityLabel,
  removeDeviceLocalOriginal,
  resolveWorkspaceOriginals,
  type OriginalEntityKind,
  type ResolvedWorkspaceOriginal,
} from '@/features/profile/profileHelpers';
import {
  Button,
  Dialog,
  Icon,
  ListRow,
  Screen,
  Section,
  StateView,
  Text,
  type IconName,
} from '@/ui/kit';
import { size, space } from '@/ui/tokens';

function iconForOriginal(kind: OriginalEntityKind): IconName {
  switch (kind) {
    case 'budget':
      return 'budget';
    case 'prescription':
      return 'pill';
    case 'attachment':
      return 'xray';
    case 'audio':
      return 'mic';
  }
}

export default function PrivacyScreen() {
  const { workspace, storageScope, persistence, commitWorkspace } = useAppSession();

  const [loadResult, setLoadResult] = useState<{
    readonly key: string;
    readonly entries: readonly ResolvedWorkspaceOriginal[];
    readonly error: string | null;
  } | null>(null);
  const [reloadCount, setReloadCount] = useState(0);
  const [pendingDelete, setPendingDelete] = useState<ResolvedWorkspaceOriginal | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const loadKey = `${storageScope}:${reloadCount}:${workspace?.patients.length ?? 0}`;

  useEffect(() => {
    let mounted = true;
    void resolveWorkspaceOriginals(storageScope, workspace)
      .then((resolved) => {
        if (!mounted) return;
        setLoadResult({ key: loadKey, entries: resolved, error: null });
      })
      .catch(() => {
        if (!mounted) return;
        setLoadResult({
          key: loadKey,
          entries: [],
          error:
            'No pudimos revisar los archivos locales de este dispositivo. Tus datos confirmados siguen disponibles.',
        });
      });

    return () => {
      mounted = false;
    };
  }, [loadKey, storageScope, workspace]);

  const loading = !loadResult || loadResult.key !== loadKey;
  const entries = loadResult && loadResult.key === loadKey ? loadResult.entries : [];
  const loadError = loadResult && loadResult.key === loadKey ? loadResult.error : null;

  const deviceEntries = entries.filter((entry) => entry.status === 'device');
  const missingEntries = entries.filter((entry) => entry.status === 'missing');

  const handleConfirmDelete = async () => {
    if (!pendingDelete || deleting) return;
    const target = pendingDelete;
    setDeleting(true);
    setActionError(null);
    setActionNotice(null);

    try {
      await removeDeviceLocalOriginal(storageScope, target);
      if (target.rawUri.trim().length > 0 && workspace) {
        await commitWorkspace((current) =>
          clearOriginalReferenceFromWorkspace(current, target),
        );
      }
      setLoadResult((current) =>
        current
          ? {
              ...current,
              entries: current.entries.map((item) =>
                item.patientId === target.patientId && item.recordId === target.recordId
                  ? { ...item, status: 'missing', rawUri: '', resolvedUri: null }
                  : item,
              ),
            }
          : current,
      );
      setPendingDelete(null);
      setActionNotice(
        `Copia local eliminada (${target.title}). Los datos confirmados siguen intactos.`,
      );
    } catch (err) {
      setPendingDelete(null);
      setActionError(
        err instanceof Error && err.message.trim().length > 0
          ? err.message
          : 'No pudimos eliminar la copia local. Intenta nuevamente.',
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <Screen scroll>
        {actionError ? (
          <StateView
            kind="error"
            inline
            title="No pudimos eliminar el archivo"
            body={actionError}
          />
        ) : null}

        {actionNotice ? (
          <Text variant="footnote" tone="brand">
            {actionNotice}
          </Text>
        ) : null}

        <Section title="Dónde se guarda cada dato" inset>
          <ListRow
            title="Datos estructurados confirmados"
            subtitle={
              persistence === 'remote'
                ? 'Piezas, citas, tratamientos, atenciones, prestaciones, abonos y recetas que confirmes se sincronizan de forma privada en tu cuenta.'
                : 'En modo demostración local, tus datos confirmados se guardan solo en este equipo.'
            }
            leading={<Icon name="shield" size={size.iconSmall} tone="brand" />}
            trailing="none"
            divider
          />
          <ListRow
            title="Originales y audios: 100 % en este dispositivo"
            subtitle="Las fotos de presupuestos, recetas, radiografías y grabaciones de audio permanecen únicamente en el equipo donde las guardaste. Nunca se suben a la nube ni a almacenamiento remoto."
            leading={<Icon name="device" size={size.iconSmall} tone="default" />}
            trailing="none"
            divider
          />
          <ListRow
            title="Riesgo de pérdida local"
            subtitle="Si desinstalas la app, borras los datos del navegador o cambias de equipo, las copias locales no se recuperan automáticamente. Tus datos confirmados siguen disponibles."
            leading={<Icon name="warning-triangle" size={size.iconSmall} tone="muted" />}
            trailing="none"
            divider
          />
          <ListRow
            title="Lectura asistida (OCR) con confirmación"
            subtitle="Solo se procesa una imagen cuando tú inicias una captura. Toda lectura genera una propuesta revisable que nunca se guarda sin tu confirmación explícita."
            leading={<Icon name="documents" size={size.iconSmall} tone="muted" />}
            trailing="none"
          />
        </Section>

        <Section
          title="Archivos originales en este dispositivo"
          inset={!loading && !loadError && deviceEntries.length > 0}
        >
          {loading ? (
            <StateView kind="loading" inline title="Revisando archivos locales…" />
          ) : loadError ? (
            <StateView
              kind="error"
              inline
              title="No pudimos listar los archivos"
              body={loadError}
              action={{
                label: 'Reintentar',
                onPress: () => {
                  setReloadCount((value) => value + 1);
                },
              }}
            />
          ) : deviceEntries.length === 0 ? (
            <StateView
              kind="empty"
              inline
              icon="device"
              title="Sin archivos originales en este dispositivo"
              body="Cuando guardes fotos de documentos o audios personales en este equipo, aparecerán aquí para gestionarlos."
            />
          ) : (
            deviceEntries.map((entry, index) => {
              const subtitleParts = [
                entry.patientName,
                originalEntityLabel(entry.entityKind),
                entry.dateIso ? formatDocumentDate(entry.dateIso) : null,
              ].filter(Boolean);

              return (
                <ListRow
                  key={`${entry.patientId}:${entry.recordId}`}
                  title={entry.title}
                  subtitle={subtitleParts.join(' · ')}
                  leading={
                    <Icon
                      name={iconForOriginal(entry.entityKind)}
                      size={size.iconSmall}
                      tone="default"
                    />
                  }
                  trailing="badge"
                  badge={
                    <Button
                      variant="ghost"
                      icon="trash"
                      iconOnly
                      accessibilityLabel={`Eliminar copia local de ${entry.title}`}
                      onPress={() => {
                        setActionError(null);
                        setActionNotice(null);
                        setPendingDelete(entry);
                      }}
                    />
                  }
                  divider={index < deviceEntries.length - 1}
                />
              );
            })
          )}
        </Section>

        {!loading && !loadError && missingEntries.length > 0 ? (
          <Section title="Registros sin copia local en este equipo">
            <Text variant="footnote" tone="secondary" numeric>
              {missingEntries.length}{' '}
              {missingEntries.length === 1
                ? 'registro conserva sus datos confirmados sin archivo original en este dispositivo.'
                : 'registros conservan sus datos confirmados sin archivo original en este dispositivo.'}
            </Text>
            <View style={styles.missingList}>
              {missingEntries.map((entry, index) => (
                <ListRow
                  key={`${entry.patientId}:${entry.recordId}`}
                  title={entry.title}
                  subtitle={`${entry.patientName} · Solo datos confirmados`}
                  leading={
                    <Icon
                      name={iconForOriginal(entry.entityKind)}
                      size={size.iconSmall}
                      tone="muted"
                    />
                  }
                  trailing="none"
                  divider={index < missingEntries.length - 1}
                />
              ))}
            </View>
          </Section>
        ) : null}
      </Screen>

      <Dialog
        variant="confirm"
        open={Boolean(pendingDelete)}
        onClose={() => {
          if (!deleting) setPendingDelete(null);
        }}
        title="¿Eliminar copia local?"
        destructive
        secondaryAction={{
          label: 'Cancelar',
          onPress: () => setPendingDelete(null),
          disabled: deleting,
        }}
        primaryAction={{
          label: 'Eliminar copia local',
          loading: deleting,
          onPress: () => {
            void handleConfirmDelete();
          },
        }}
      >
        <Text variant="body" tone="secondary">
          Se borrará el archivo local «{pendingDelete?.title ?? ''}» de este dispositivo. Como DentalTrack nunca sube tus originales a la nube, no podrás volver a descargarlo.
        </Text>
        <Text variant="footnote" tone="secondary">
          Tus datos confirmados (prestaciones, abonos, medicamentos, notas o atenciones) permanecerán intactos.
        </Text>
      </Dialog>
    </>
  );
}

const styles = StyleSheet.create({
  missingList: {
    marginHorizontal: -space[4],
    marginBottom: -space[4],
  },
});
