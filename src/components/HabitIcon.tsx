import { useEffect } from 'react';
import { Activity, Icon, type IconNode } from 'lucide-react';
import { rememberIcon, useIconNode } from '../lib/iconSet';

export function IconShape({ node, ...props }: { node: IconNode; size?: number; className?: string }) {
  return <Icon iconNode={node.map(([tag, attrs], i) => [tag, { ...attrs, key: String(i) }])} {...props} />;
}

/** A habit's icon by name. Missing and unknown names show the default icon. */
export function HabitIcon({ name = 'Activity', className }: { name?: string; className: string }) {
  const isDefault = !name || name === 'Activity';
  const node = useIconNode(name);

  useEffect(() => {
    if (!isDefault) rememberIcon(name);
  }, [name, isDefault, node]);

  if (isDefault || node?.length === 0) return <Activity className={className} />;
  return node ? <IconShape node={node} className={className} /> : null;
}
