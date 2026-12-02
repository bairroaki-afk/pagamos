import { getCollection, type CollectionEntry } from 'astro:content';

export type Guia = CollectionEntry<'guias'>;

// id = "mei/como-pagar-das-mei"
export const slugDe = (g: Guia) => g.id.split('/').pop() as string;
export const urlDe = (g: Guia) => `/${g.data.tema}/${slugDe(g)}/`;

export async function todosGuias(): Promise<Guia[]> {
  const lista = await getCollection('guias', (g) => !g.data.draft);
  return lista.sort((a, b) => b.data.publicadoEm.getTime() - a.data.publicadoEm.getTime());
}

export const dataBR = (d: Date) =>
  d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric', timeZone: 'UTC' });
