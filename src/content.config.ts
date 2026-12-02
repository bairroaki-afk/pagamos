import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';
import { ESTADOS, TEMAS } from './config';

const chaves = (o: object) => Object.keys(o) as [string, ...string[]];

// Artigos em /content/[tema]/[slug].mdx
const guias = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './content' }),
  schema: z.object({
    title: z.string().max(60, 'title deve ter até 60 caracteres'),
    description: z.string().max(155, 'description deve ter até 155 caracteres'),
    h1: z.string().optional(),
    tema: z.enum(chaves(TEMAS)),
    // Estado, quando o guia é de um estado só (ex.: IPVA SP)
    uf: z.enum(chaves(ESTADOS)).optional(),
    // Caixa "Resposta rápida" no topo (featured snippet)
    resumo: z
      .object({
        comoPagar: z.string(),
        prazo: z.string(),
        ondeConferir: z.string(),
      })
      .optional(),
    // Fontes oficiais consultadas (obrigatório: assunto de dinheiro)
    fontes: z.array(z.object({ nome: z.string(), url: z.string().url() })).min(1),
    publicadoEm: z.coerce.date(),
    atualizadoEm: z.coerce.date().optional(),
    faq: z.array(z.object({ pergunta: z.string(), resposta: z.string() })).min(4),
    draft: z.boolean().default(false),
  }),
});

export const collections = { guias };
