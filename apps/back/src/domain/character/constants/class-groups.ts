import { classTree, type ClassGroup } from '@maple/data-class';

type ClassTreeNode = (typeof classTree)[number]['roots'][number];

// 직업 이름 → 직업군. 하위 노드는 classGroup이 없으면 상위 노드의 직업군을 물려받는다.
// 같은 이름이 여러 계보에 나오면 직업군을 합친다(예: 제논 → 도적, 해적).
function createClassGroupMap(): ReadonlyMap<string, readonly ClassGroup[]> {
  const map = new Map<string, readonly ClassGroup[]>();

  function visit(node: ClassTreeNode, inherited: readonly ClassGroup[]): void {
    const groups = typeof node.classGroup === 'string' ? [node.classGroup] : (node.classGroup ?? inherited);

    map.set(node.className, [...new Set([...(map.get(node.className) ?? []), ...groups])]);
    node.children?.forEach((child) => visit(child, groups));
  }

  for (const { roots } of classTree) roots.forEach((root) => visit(root, []));

  return map;
}

const classGroupMap = createClassGroupMap();

export function getClassGroups(className: string): readonly ClassGroup[] {
  return classGroupMap.get(className) ?? [];
}
