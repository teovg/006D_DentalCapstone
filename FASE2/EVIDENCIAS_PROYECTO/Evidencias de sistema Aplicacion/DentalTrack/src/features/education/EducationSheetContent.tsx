import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { useEducation } from '@/features/education/useEducation';
import { Button, ListRow, Section, StateView, Text } from '@/ui/kit';
import { color, space } from '@/ui/tokens';

export interface EducationSheetContentProps {
  readonly term: string;
  readonly originLabel?: string;
  readonly offline?: boolean;
}

function formatReviewedDate(isoDate: string): string {
  const parsed = new Date(`${isoDate}T12:00:00`);
  if (!Number.isFinite(parsed.getTime())) return isoDate;
  return new Intl.DateTimeFormat('es-CL', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(parsed);
}

function EducationLookup({
  term,
  offline,
  onRetry,
}: {
  readonly term: string;
  readonly offline: boolean;
  readonly onRetry: () => void;
}) {
  const { entries, remote } = useEducation(term, offline);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [linkErrorUrl, setLinkErrorUrl] = useState<string | null>(null);

  const selectedEntry =
    entries.length === 1
      ? entries[0]
      : entries.find((entry) => entry.id === selectedId) ?? null;

  const handleOpenSource = (url: string) => {
    if (!/^https:\/\//.test(url)) {
      setLinkErrorUrl(url);
      return;
    }
    setLinkErrorUrl(null);
    void Linking.openURL(url).catch(() => {
      setLinkErrorUrl(url);
    });
  };

  if (!term.trim()) {
    return (
      <StateView
        kind="empty"
        icon="info"
        title="Sin concepto para consultar"
        body="Abre esta ayuda desde una prestación o tratamiento para consultar su significado general."
      />
    );
  }

  // Caso 1: Ambigüedad en catálogo verificado (múltiples conceptos coinciden)
  if (entries.length > 1 && !selectedEntry) {
    return (
      <Section title="Elige el concepto que quieres entender" inset>
        <View style={styles.introBlock}>
          <Text variant="callout" tone="secondary">
            Encontramos más de un concepto relacionado con este término. Selecciona uno para ver su explicación general y fuente.
          </Text>
        </View>
        {entries.map((entry, index) => (
          <ListRow
            key={entry.id}
            title={entry.title}
            subtitle={`${entry.source.institution} · ${entry.source.title}`}
            trailing="chevron"
            onPress={() => setSelectedId(entry.id)}
            divider={index < entries.length - 1}
          />
        ))}
      </Section>
    );
  }

  // Caso 2: Explicación del catálogo verificado local
  if (selectedEntry) {
    return (
      <View style={styles.stack}>
        <Section title={selectedEntry.title}>
          <Text variant="body" tone="default" selectable>
            {selectedEntry.answer}
          </Text>
          <Text variant="footnote" tone="muted" numeric>
            {`Resumen guardado · fuente revisada el ${formatReviewedDate(selectedEntry.reviewedAt)}`}
          </Text>
          {entries.length > 1 ? (
            <Button
              variant="ghost"
              label="Elegir otro concepto"
              onPress={() => setSelectedId(null)}
            />
          ) : null}
        </Section>

        <Section title="Fuente verificada">
          <View style={styles.sourceMeta}>
            <Text variant="label" tone="default">
              {selectedEntry.source.institution}
            </Text>
            <Text variant="callout" tone="secondary">
              {selectedEntry.source.title}
            </Text>
            <Text variant="footnote" tone="muted">
              {`Sección: ${selectedEntry.source.section}${
                selectedEntry.source.language === 'en'
                  ? ' · Resumen en español de una fuente en inglés'
                  : ''
              }`}
            </Text>
          </View>

          <Button
            variant="secondary"
            label="Abrir fuente original"
            accessibilityLabel={`Abrir fuente original en ${selectedEntry.source.institution}`}
            onPress={() => handleOpenSource(selectedEntry.source.url)}
          />

          {linkErrorUrl === selectedEntry.source.url ? (
            <StateView
              kind="error"
              inline
              title="No pudimos abrir el enlace"
              body="Comprueba tu conexión e inténtalo nuevamente."
            />
          ) : null}
        </Section>
      </View>
    );
  }

  // Caso 3: Fallback a servicio local autenticado (hasta 3 fuentes HTTPS)
  if (remote.status === 'loading') {
    return (
      <StateView
        kind="loading"
        title="Consultando fuentes generales…"
      />
    );
  }

  if (remote.status === 'answered') {
    const visibleSources = remote.sources
      .filter((source) => /^https:\/\//.test(source.url))
      .slice(0, 3);
    const todayLabel = new Intl.DateTimeFormat('es-CL', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date());

    return (
      <View style={styles.stack}>
        <Section title="Explicación general">
          <Text variant="body" tone="default" selectable>
            {remote.explanation}
          </Text>
          <Text variant="footnote" tone="muted" numeric>
            {`Consulta generada desde fuentes públicas · ${todayLabel}`}
          </Text>
        </Section>

        {visibleSources.length > 0 ? (
          <Section title="Fuentes consultadas">
            <View style={styles.sourcesList}>
              {visibleSources.map((source, index) => (
                <View
                  key={source.id || source.url}
                  style={[
                    styles.sourceCard,
                    index > 0 && styles.sourceCardDivider,
                  ]}
                >
                  <Text variant="label" tone="default">
                    {source.domain}
                  </Text>
                  <Text variant="footnote" tone="muted" numberOfLines={2}>
                    {source.url}
                  </Text>
                  <Button
                    variant="secondary"
                    label="Abrir fuente"
                    accessibilityLabel={`Abrir fuente en ${source.domain}`}
                    onPress={() => handleOpenSource(source.url)}
                  />
                  {linkErrorUrl === source.url ? (
                    <StateView
                      kind="error"
                      inline
                      title="No pudimos abrir el enlace"
                      body="Verifica tu conexión e inténtalo otra vez."
                    />
                  ) : null}
                </View>
              ))}
            </View>
          </Section>
        ) : null}
      </View>
    );
  }

  if (remote.status === 'insufficient_evidence') {
    return (
      <StateView
        kind="empty"
        icon="info"
        title="Evidencia insuficiente"
        body={
          remote.message ||
          'No encontramos una explicación con fuentes suficientes para este término. No inventamos respuestas; consúltalo directamente con tu profesional.'
        }
      />
    );
  }

  return (
    <StateView
      kind={offline ? 'offline' : 'error'}
      title={offline ? 'Sin conexión para consultar' : 'Servicio de consulta no disponible'}
      body={
        remote.message ||
        'No pudimos consultar fuentes externas en este momento. Tus datos y borradores siguen intactos.'
      }
      action={{
        label: 'Reintentar',
        onPress: onRetry,
      }}
    />
  );
}

export function EducationSheetContent({
  term,
  originLabel,
  offline = false,
}: EducationSheetContentProps) {
  const [attempt, setAttempt] = useState(0);

  return (
    <View style={styles.stack}>
      <Section title="Concepto consultado">
        <Text variant="headline" tone="default" selectable>
          {term.trim() || '—'}
        </Text>
        <Text variant="footnote" tone="muted">
          {originLabel
            ? `Consultado desde ${originLabel}. Solo se usa este término público.`
            : 'Solo se consulta este término público; no se envían tus datos clínicos ni tu agenda.'}
        </Text>
      </Section>

      <EducationLookup
        key={`${term}:${attempt}:${offline ? 'off' : 'on'}`}
        term={term}
        offline={offline}
        onRetry={() => setAttempt((prev) => prev + 1)}
      />

      <StateView
        kind="empty"
        inline
        icon="shield"
        title="Información general, no diagnóstico"
        body="Esta explicación describe el término de forma general. La indicación y evaluación de tu caso corresponden a tu profesional."
      />
    </View>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: space[4],
  },
  introBlock: {
    paddingHorizontal: space[4],
    paddingTop: space[3],
    paddingBottom: space[2],
  },
  sourceMeta: {
    gap: space[1],
  },
  sourcesList: {
    gap: space[3],
  },
  sourceCard: {
    gap: space[2],
  },
  sourceCardDivider: {
    borderTopWidth: 1,
    borderTopColor: color.line,
    paddingTop: space[3],
  },
});
