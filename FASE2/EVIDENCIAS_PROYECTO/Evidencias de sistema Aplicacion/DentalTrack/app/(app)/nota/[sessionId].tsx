import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocalSearchParams, type Href } from 'expo-router';

import { useAppSession } from '@/app/AppSessionProvider';
import { updatePatient } from '@/design/mobile/model';
import { AudioNoteBlock, type SavedAudioNote } from '@/features/followup/AudioNoteBlock';
import {
  formatShortDate,
  readSingleParam,
} from '@/features/followup/followupHelpers';
import { safeBack } from '@/features/shell/navigation';
import {
  Section,
  SheetScaffold,
  StateView,
  Text,
  TextField,
} from '@/ui/kit';

export default function SessionNoteScreen() {
  const params = useLocalSearchParams<{ sessionId?: string | string[] }>();
  const sessionId = readSingleParam(params.sessionId);

  const { activePatient, commitWorkspace, setDirty } = useAppSession();

  const sessionItem = useMemo(
    () => activePatient?.sessions.find((item) => item.id === sessionId) ?? null,
    [activePatient, sessionId],
  );

  const [noteText, setNoteText] = useState(sessionItem?.notes ?? '');
  const [audioDirty, setAudioDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const busyRef = useRef(false);

  const textDirty = sessionItem ? noteText !== sessionItem.notes : false;
  const isDirty = (textDirty || audioDirty) && !saving;

  useEffect(() => {
    setDirty(isDirty);
    return () => setDirty(false);
  }, [isDirty, setDirty]);

  const handleSaveText = async () => {
    if (!activePatient || !sessionItem || busyRef.current) return;
    busyRef.current = true;
    setSaving(true);
    setSaveError(null);
    setSavedNotice(null);

    try {
      await commitWorkspace((current) =>
        updatePatient(current, activePatient.id, (patient) => ({
          ...patient,
          sessions: patient.sessions.map((item) =>
            item.id === sessionItem.id ? { ...item, notes: noteText.trim() } : item,
          ),
        })),
      );
      setDirty(false);
      safeBack((sessionId ? `/sesion/${sessionId}` : '/(app)/(tabs)/seguimiento') as Href);
    } catch (err) {
      setSaveError(
        err instanceof Error && err.message.trim().length > 0
          ? err.message
          : 'No pudimos guardar tu nota. Conservamos el borrador para que reintentes.',
      );
    } finally {
      busyRef.current = false;
      setSaving(false);
    }
  };

  const handleSaveAudio = async (nextAudio: SavedAudioNote | null) => {
    if (!activePatient || !sessionItem) {
      throw new Error('La atención ya no está disponible.');
    }
    await commitWorkspace((current) =>
      updatePatient(current, activePatient.id, (patient) => ({
        ...patient,
        sessions: patient.sessions.map((item) => {
          if (item.id !== sessionItem.id) return item;
          if (!nextAudio) {
            const { audioUri: _removed, ...rest } = item;
            return { ...rest, audioName: '' };
          }
          return {
            ...item,
            audioName: nextAudio.name,
            audioUri: nextAudio.uri,
          };
        }),
      })),
    );
    setSavedNotice(nextAudio ? 'Audio guardado localmente.' : 'Audio eliminado.');
  };

  if (!activePatient || !sessionItem) {
    return (
      <SheetScaffold
        title="Notas de atención"
        cancelLabel="Cerrar"
        onCancel={() => safeBack((sessionId ? `/sesion/${sessionId}` : '/(app)/(tabs)/seguimiento') as Href)}
      >
        <StateView
          kind="empty"
          icon="note"
          title="Atención no disponible"
          body="No encontramos esta atención en el perfil activo."
        />
      </SheetScaffold>
    );
  }

  const savedAudio: SavedAudioNote | null =
    sessionItem.audioUri && sessionItem.audioName
      ? { uri: sessionItem.audioUri, name: sessionItem.audioName }
      : sessionItem.audioName
        ? { uri: '', name: sessionItem.audioName }
        : null;

  return (
    <SheetScaffold
      title="Notas personales"
      subtitle={`${sessionItem.title} · ${formatShortDate(sessionItem.at)}`}
      dirty={isDirty}
      onCancel={() => safeBack((sessionId ? `/sesion/${sessionId}` : '/(app)/(tabs)/seguimiento') as Href)}
      primary={{
        label: 'Guardar nota',
        loading: saving,
        disabled: saving,
        onPress: () => {
          void handleSaveText();
        },
      }}
    >
      {saveError ? (
        <StateView
          kind="error"
          inline
          title="No pudimos guardar la nota"
          body={saveError}
        />
      ) : null}

      {savedNotice ? (
        <Text variant="footnote" tone="brand">
          {savedNotice}
        </Text>
      ) : null}

      <Section title="Nota escrita">
        <TextField
          label="Tus apuntes de esta atención"
          optional
          multiline
          numberOfLines={5}
          value={noteText}
          editable={!saving}
          placeholder="Escribe dudas resueltas, sensaciones o acuerdos que quieras recordar"
          onChangeText={(next) => {
            setNoteText(next);
            setSaveError(null);
          }}
        />
      </Section>

      <AudioNoteBlock
        saved={savedAudio}
        disabled={saving}
        onSaveAudio={handleSaveAudio}
        onDirtyChange={setAudioDirty}
      />
    </SheetScaffold>
  );
}
