export function firstNameOnly(fullName: string | null | undefined): string {
  const trimmed = fullName?.trim() ?? '';
  if (!trimmed || trimmed.toLowerCase() === 'mi perfil') return 'Mi perfil';
  const [first] = trimmed.split(/\s+/);
  return first || trimmed;
}
