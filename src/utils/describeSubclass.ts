import type { SubclassSummary } from '../types/rules';

// Descrição de uma subclasse, composta das suas características por nível
// (a API não guarda texto de lore da subclasse).
export function describeSubclass(sc: SubclassSummary): string {
  const features = sc.features ?? [];
  if (features.length === 0) return 'Sem características cadastradas.';
  return features
    .map((f) => {
      const head = `Nv ${f.level} · ${f.name}`;
      return f.description ? `${head}\n${f.description}` : head;
    })
    .join('\n\n');
}
