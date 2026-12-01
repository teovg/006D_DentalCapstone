import { useLocalSearchParams } from 'expo-router';

import { EducationSheetContent } from '@/features/education/EducationSheetContent';
import { readSingleParam } from '@/features/followup/followupHelpers';
import { safeBack } from '@/features/shell/navigation';
import { SheetScaffold } from '@/ui/kit';

export default function EducationSheetScreen() {
  const params = useLocalSearchParams<{
    termino?: string | string[];
    origen?: string | string[];
  }>();

  const term = readSingleParam(params.termino);
  const origin = readSingleParam(params.origen);

  return (
    <SheetScaffold
      title="Qué significa"
      cancelLabel="Cerrar"
      onCancel={() => safeBack('/(app)/(tabs)/documentos')}
    >
      <EducationSheetContent
        term={term}
        {...(origin ? { originLabel: origin } : {})}
      />
    </SheetScaffold>
  );
}
