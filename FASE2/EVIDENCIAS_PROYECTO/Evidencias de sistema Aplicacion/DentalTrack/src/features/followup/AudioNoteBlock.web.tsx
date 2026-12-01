import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Dialog, Section, StateView, Text } from '@/ui/kit';
import { color, radius, space } from '@/ui/tokens';
import type { AudioNoteBlockProps, SavedAudioNote } from './AudioNoteBlock';

const MAX_AUDIO_BYTES = 20 * 1024 * 1024;

export function AudioNoteBlock({
  saved,
  disabled = false,
  onSaveAudio,
  onDirtyChange,
}: AudioNoteBlockProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [draft, setDraft] = useState<SavedAudioNote | null>(saved);
  const [recording, setRecording] = useState(false);
  const [savingAudio, setSavingAudio] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const hasUnsavedAudio =
    Boolean(draft) &&
    (draft?.uri !== saved?.uri || draft?.name !== saved?.name);

  useEffect(() => {
    onDirtyChange?.(hasUnsavedAudio || recording);
  }, [hasUnsavedAudio, onDirtyChange, recording]);

  useEffect(() => {
    return () => {
      if (recorderRef.current?.state === 'recording') {
        recorderRef.current.stop();
      }
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  const selectFile = (file: File) => {
    if (file.size > MAX_AUDIO_BYTES) {
      setError('El archivo supera los 20 MB. Elige un audio más breve.');
      return;
    }
    if (
      !file.type.startsWith('audio/') &&
      !/\.(wav|mp3|m4a|ogg|webm)$/i.test(file.name)
    ) {
      setError('Elige un archivo de audio compatible (MP3, WAV, M4A, OGG o WebM).');
      return;
    }
    if (draft?.uri.startsWith('blob:') && draft.uri !== saved?.uri) {
      URL.revokeObjectURL(draft.uri);
    }
    setDraft({ uri: URL.createObjectURL(file), name: file.name });
    setError(null);
    setNotice(null);
  };

  const handleToggleRecord = async () => {
    if (disabled || savingAudio) return;
    if (recording) {
      recorderRef.current?.stop();
      return;
    }
    try {
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices?.getUserMedia ||
        typeof MediaRecorder === 'undefined'
      ) {
        setError(
          'Este navegador no permite grabar audio directamente. Puedes adjuntar un archivo o usar la nota escrita.',
        );
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const chunks: BlobPart[] = [];
      const mediaRecorder = new MediaRecorder(stream);
      recorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.push(event.data);
      };
      mediaRecorder.onstop = () => {
        const file = new File(
          chunks,
          `nota-voz-${new Date().toISOString().slice(0, 10)}.webm`,
          { type: mediaRecorder.mimeType || 'audio/webm' },
        );
        selectFile(file);
        stream.getTracks().forEach((track) => track.stop());
        setRecording(false);
      };

      mediaRecorder.start();
      setRecording(true);
      setError(null);
      setNotice(null);
    } catch {
      setError(
        'No se pudo acceder al micrófono. Revisa el permiso del navegador o adjunta un archivo de audio.',
      );
    }
  };

  const handleSave = async () => {
    if (!draft || savingAudio || disabled) return;
    setSavingAudio(true);
    setError(null);
    setNotice(null);
    try {
      await onSaveAudio(draft);
      setNotice('Audio guardado localmente en este dispositivo.');
    } catch (err) {
      setError(
        err instanceof Error && err.message.trim().length > 0
          ? err.message
          : 'No pudimos guardar el audio. Tu grabación sigue disponible para reintentar.',
      );
    } finally {
      setSavingAudio(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (savingAudio) return;
    setSavingAudio(true);
    setError(null);
    setNotice(null);
    try {
      await onSaveAudio(null);
      if (draft?.uri.startsWith('blob:')) {
        URL.revokeObjectURL(draft.uri);
      }
      setDraft(null);
      setConfirmRemove(false);
      setNotice('Audio eliminado. Tu nota escrita se conserva.');
    } catch (err) {
      setError(
        err instanceof Error && err.message.trim().length > 0
          ? err.message
          : 'No pudimos eliminar el audio.',
      );
    } finally {
      setSavingAudio(false);
    }
  };

  return (
    <Section title="Audio personal (local)">
      <input
        ref={inputRef}
        type="file"
        accept="audio/*"
        aria-label="Adjuntar archivo de audio"
        style={{ display: 'none' }}
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          if (file) selectFile(file);
          event.currentTarget.value = '';
        }}
      />

      <Text variant="footnote" tone="secondary">
        Pide permiso antes de grabar a otra persona. El audio se guarda solo en este dispositivo y nunca se sube ni transcribe automáticamente.
      </Text>

      <View style={styles.actionRow}>
        <Button
          variant={recording ? 'destructive' : 'secondary'}
          icon="mic"
          label={recording ? 'Detener grabación' : 'Grabar audio'}
          disabled={disabled || savingAudio}
          onPress={() => {
            void handleToggleRecord();
          }}
          style={styles.flexOne}
        />
        <Button
          variant="secondary"
          label="Adjuntar audio"
          disabled={disabled || recording || savingAudio}
          onPress={() => inputRef.current?.click()}
          style={styles.flexOne}
        />
      </View>

      {recording ? (
        <View style={styles.recordingBanner} accessibilityLiveRegion="polite">
          <Text variant="label" tone="danger">
            Grabando audio… Detén la grabación cuando termines para escucharla antes de guardar.
          </Text>
        </View>
      ) : null}

      {draft ? (
        <View style={styles.playerBlock}>
          <Text variant="label" tone="default">
            {draft.name}
          </Text>
          <audio
            controls
            src={draft.uri}
            aria-label="Reproducir nota de audio personal"
            style={{ width: '100%' }}
          />
          <View style={styles.actionRow}>
            {hasUnsavedAudio ? (
              <Button
                variant="secondary"
                label="Guardar audio"
                loading={savingAudio}
                disabled={disabled || savingAudio}
                onPress={() => {
                  void handleSave();
                }}
                style={styles.flexOne}
              />
            ) : null}
            <Button
              variant="ghost"
              icon="trash"
              label="Eliminar audio"
              disabled={disabled || savingAudio}
              onPress={() => setConfirmRemove(true)}
            />
          </View>
        </View>
      ) : (
        <Text variant="callout" tone="muted">
          Sin audio adjunto para esta atención.
        </Text>
      )}

      {notice ? (
        <Text variant="footnote" tone="brand">
          {notice}
        </Text>
      ) : null}

      {error ? (
        <StateView
          kind="error"
          inline
          title="No pudimos procesar el audio"
          body={error}
        />
      ) : null}

      <Dialog
        variant="confirm"
        open={confirmRemove}
        onClose={() => setConfirmRemove(false)}
        title="¿Eliminar este audio?"
        destructive
        secondaryAction={{
          label: 'Conservar',
          onPress: () => setConfirmRemove(false),
          disabled: savingAudio,
        }}
        primaryAction={{
          label: 'Eliminar audio',
          loading: savingAudio,
          disabled: savingAudio,
          onPress: () => {
            void handleConfirmDelete();
          },
        }}
      >
        <Text variant="body" tone="secondary">
          Se quitará el archivo de audio de este dispositivo. Tu nota escrita se conservará sin cambios.
        </Text>
      </Dialog>
    </Section>
  );
}

const styles = StyleSheet.create({
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[2],
    alignItems: 'center',
  },
  flexOne: {
    flex: 1,
  },
  recordingBanner: {
    backgroundColor: color.dangerSoft,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    padding: space[3],
  },
  playerBlock: {
    backgroundColor: color.sunken,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    padding: space[3],
    gap: space[3],
  },
});
