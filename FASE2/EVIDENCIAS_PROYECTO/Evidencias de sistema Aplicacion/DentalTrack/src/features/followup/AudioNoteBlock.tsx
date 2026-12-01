import { StyleSheet, View } from 'react-native';

import { Button, Section, StateView, Text } from '@/ui/kit';
import { space } from '@/ui/tokens';

export interface SavedAudioNote {
  readonly uri: string;
  readonly name: string;
}

export interface AudioNoteBlockProps {
  readonly saved: SavedAudioNote | null;
  readonly disabled?: boolean;
  readonly onSaveAudio: (next: SavedAudioNote | null) => Promise<void>;
  readonly onDirtyChange?: (dirty: boolean) => void;
}

export function AudioNoteBlock({ saved }: AudioNoteBlockProps) {
  return (
    <Section title="Audio personal">
      {saved ? (
        <View style={styles.savedRow}>
          <Text variant="label" tone="default">
            {saved.name}
          </Text>
          <Text variant="footnote" tone="muted">
            Archivo registrado en este dispositivo.
          </Text>
        </View>
      ) : (
        <Text variant="callout" tone="secondary">
          Sin audio adjunto para esta atención.
        </Text>
      )}

      <Button
        variant="secondary"
        icon="mic"
        label="Grabar o adjuntar audio"
        disabled
      />

      <StateView
        kind="empty"
        inline
        icon="device"
        title="Grabación nativa no habilitada aquí"
        body="En esta compilación móvil la grabación y reproducción de audio todavía no están activas. No se simula la grabación; puedes conservar tu nota escrita arriba."
      />
    </Section>
  );
}

const styles = StyleSheet.create({
  savedRow: {
    gap: space[1],
  },
});
