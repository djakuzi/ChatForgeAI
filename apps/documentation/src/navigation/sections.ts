import { getDocumentRoute } from '../config/documents';

export type SectionIcon = 'code' | 'game' | 'engine' | 'client' | 'workflow' | 'agents' | 'about' | 'history' | 'docs';

interface SectionInfo {
  title: string;
  description: string;
  icon: SectionIcon;
  sidebarClass: string;
  application?: string;
  featured?: boolean;
  tags?: string[];
  details?: string;
}

export type Section = SectionInfo & (
  | { kind: 'category'; directory: string; generated?: boolean; agentInstructions?: boolean }
  | { kind: 'documents'; directory: string }
  | { kind: 'doc'; docId: string }
);

interface SectionGroup {
  id: 'applications' | 'modules' | 'development' | 'other';
  title: string;
  sections: Section[];
}

export const sectionGroups: SectionGroup[] = [
  { id: 'applications', title: 'Расширение', sections: [
    { kind: 'category', directory: 'docs/apps/extension', generated: true, title: 'ChatGPT Auto Continue', description: 'Установка, настройки, архитектура и проверка расширения.', icon: 'client', sidebarClass: 'auto-continue-sidebar-client', application: 'extension', featured: true, tags: ['Chrome', 'Manifest V3', 'JavaScript'], details: 'Установка · Управление · Разработка' },
    { kind: 'category', directory: 'docs/apps/documentation', title: 'Сайт документации', description: 'Разработка и публикация сайта.', icon: 'docs', sidebarClass: 'auto-continue-sidebar-docs', details: 'Docusaurus · Markdown · GitHub Pages' },
  ] },
  { id: 'development', title: 'Разработка', sections: [
    { kind: 'category', directory: 'docs/project/agents', title: 'Агенты и skills', description: 'Инструкции агентов и локальные плагины.', icon: 'agents', sidebarClass: 'auto-continue-sidebar-workflow' },
    { kind: 'category', directory: 'docs/project/workflow', title: 'Процесс работы', description: 'Ветки и проверки проекта.', icon: 'workflow', sidebarClass: 'auto-continue-sidebar-workflow' },
    { kind: 'doc', docId: 'CONTRIBUTING', title: 'Работа над проектом', description: 'Начало работы для разработчиков.', icon: 'workflow', sidebarClass: 'auto-continue-sidebar-contributing' },
  ] },
  { id: 'other', title: 'О проекте', sections: [
    { kind: 'doc', docId: 'README', title: 'О расширении', description: 'Возможности и быстрый старт.', icon: 'about', sidebarClass: 'auto-continue-sidebar-about' },
    { kind: 'category', directory: 'docs/project/legal', title: 'Правовая информация', description: 'Политика конфиденциальности, условия использования и раскрытие данных (черновики).', icon: 'about', sidebarClass: 'auto-continue-sidebar-about' },
    { kind: 'doc', docId: 'CHANGELOG', title: 'История изменений', description: 'Изменения версий проекта.', icon: 'history', sidebarClass: 'auto-continue-sidebar-history' },
  ] },
];

export function getSectionRoute(section: Section): string {
  return getDocumentRoute(section.kind === 'doc' ? section.docId : `${section.directory}/index`);
}

export function getOverviewDocument(directory: string): string | undefined {
  for (const group of sectionGroups) {
    for (const section of group.sections) {
      if (section.kind === 'category' && !section.generated && section.directory === directory) {
        return `${section.directory}/index`;
      }
    }
  }
}

export function getStandaloneDocumentClass(id: string): string | undefined {
  for (const group of sectionGroups) {
    for (const section of group.sections) {
      if (section.kind === 'documents' && `${section.directory}/index` === id) return section.sidebarClass;
    }
  }
}
