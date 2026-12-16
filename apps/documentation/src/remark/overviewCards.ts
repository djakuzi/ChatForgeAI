import { relative, sep } from 'node:path';

interface Node {
  type: string;
  ordered?: boolean;
  children?: Node[];
  data?: { hProperties?: { className?: string[] } };
}

export default function overviewCards({ repositoryRoot }: { repositoryRoot: string }) {
  return (tree: Node, file: { path: string }) => {
    const path = relative(repositoryRoot, file.path).split(sep).join('/');
    if (!['README.md', 'CONTRIBUTING.md', 'docs/project/workflow/index.md', 'docs/project/agents/index.md', 'docs/apps/documentation/index.md'].includes(path)) return;
    for (const node of tree.children ?? []) {
      if (node.type !== 'list' || node.ordered || !node.children?.every((item) =>
        item.children?.[0]?.children?.[0]?.type === 'link')) continue;
      node.data = { ...node.data, hProperties: { ...node.data?.hProperties, className: ['auto-continue-overview-cards'] } };
    }
  };
}
