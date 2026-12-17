import { statSync } from 'node:fs';
import { dirname, relative, resolve, sep } from 'node:path';
import { isPublishedDocument } from '../config/documents';

interface Options {
  repositoryRoot: string;
  repositoryUrl: string;
  sourceRef: string;
}

interface MarkdownNode {
  type: string;
  url?: string;
  children?: MarkdownNode[];
}

// Keep links to published Markdown in Docusaurus; point other repository links to GitHub.
export default function repositoryLinks(options: Options) {
  const { repositoryRoot, repositoryUrl, sourceRef } = options;

  return (tree: MarkdownNode, file: { path: string }) => {
    const visit = (node: MarkdownNode) => {
      if (['link', 'definition'].includes(node.type) && node.url) {
        const match = /^([^?#]+)(.*)$/.exec(node.url);
        if (match && !/^(?:[a-z][a-z\d+.-]*:|\/)/i.test(match[1])) {
          const [, pathname, suffix] = match;
          const target = resolve(dirname(file.path), decodeURIComponent(pathname));
          const repositoryPath = relative(repositoryRoot, target).split(sep).join('/');
          const stat = statSync(target, { throwIfNoEntry: false });

          if (
            stat &&
            repositoryPath !== '..' &&
            !repositoryPath.startsWith('../') &&
            !isPublishedDocument(repositoryPath)
          ) {
            const kind = stat.isDirectory() ? 'tree' : 'blob';
            const encodedPath = repositoryPath.split('/').map(encodeURIComponent).join('/');
            node.url = `${repositoryUrl}/${kind}/${sourceRef}/${encodedPath}${suffix}`;
          }
        }
      }

      node.children?.forEach(visit);
    };

    visit(tree);
  };
}
