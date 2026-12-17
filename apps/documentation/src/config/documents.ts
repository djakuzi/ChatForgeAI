export const rootDocumentMetadata: Record<string, Record<string, string>> = {
  'README.md': { slug: '/about', sidebar_label: 'О проекте' },
  'CONTRIBUTING.md': { slug: '/contributing', sidebar_label: 'Работа над проектом' },
  'CHANGELOG.md': { slug: '/changelog', title: 'История изменений' },
  'AGENTS.md': { slug: '/agents/general', sidebar_label: 'Общие инструкции' },
  'apps/extension/AGENTS.md': { slug: '/agents/extension', sidebar_label: 'Инструкции расширения' },
  'apps/documentation/AGENTS.md': { slug: '/agents/documentation', sidebar_label: 'Инструкции документации' },
};
export const rootDocuments = Object.keys(rootDocumentMetadata);
export const archivedDocumentDirectory = 'docs/project/plans';
export function isPublishedDocument(path: string): boolean {
  return rootDocuments.includes(path) ||
    (/^docs\/.*\.md$/.test(path) && !path.startsWith(archivedDocumentDirectory + '/'));
}
export function getDocumentSlug(path: string): string | undefined {
  if (!path.startsWith('docs/') || !path.endsWith('.md')) return undefined;
  return `/${path.slice(5).replace(/^(?:apps|project)\//, '').replace(/(?:\/index)?\.md$/, '')}`;
}
export function getDocumentRoute(id: string): string {
  const path = `${id}.md`;
  const slug = rootDocumentMetadata[path]?.slug ?? getDocumentSlug(path);
  if (!slug) throw new Error(`No public route for ${id}`);
  return slug + '/';
}
