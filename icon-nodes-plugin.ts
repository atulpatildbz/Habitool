import {icons} from 'lucide-react';

const ID = 'virtual:icon-nodes-url';

/**
 * Writes every lucide icon as plain data ({Name: [[tag, attributes], ...]}) to a JSON file and
 * provides its URL. Kept out of the JavaScript so the app starts without it, and so a failed
 * download can be retried (browsers don't retry a failed import).
 */
export function iconNodes() {
  let isBuild = false;
  return {
    name: 'icon-nodes',
    configResolved(config: {command: string}) {
      isBuild = config.command === 'build';
    },
    resolveId: (id: string) => (id === ID ? '\0' + ID : undefined),
    load(this: any, id: string) {
      if (id !== '\0' + ID) return;
      const nodes = Object.fromEntries(
        Object.entries(icons).map(([name, icon]) => {
          // A lucide icon is a forwardRef component that passes its shapes to <Icon iconNode>.
          const {iconNode} = (icon as any).render({}, null).props;
          return [name, iconNode.map(([tag, {key, ...attrs}]: [string, Record<string, string>]) => [tag, attrs])];
        }),
      );
      const source = JSON.stringify(nodes);
      if (!isBuild) return `export default ${JSON.stringify('data:application/json,' + encodeURIComponent(source))}`;
      const file = this.emitFile({type: 'asset', name: 'icon-nodes.json', source});
      return `export default import.meta.ROLLUP_FILE_URL_${file}`;
    },
  };
}
