interface Item {
  key: string;
  name: string;
  sets: number;
  /** Sets already logged; the plan cannot go below this. */
  done?: number;
}

interface Props {
  items: Item[];
  onMove: (from: number, to: number) => void;
  onSets: (index: number, sets: number) => void;
  onRemove: (index: number) => void;
  onAdd: () => void;
}

export function ListEditor({ items, onMove, onSets, onRemove, onAdd }: Props) {
  return (
    <>
      <ul className="list-editor">
        {items.map((it, i) => (
          <li key={it.key}>
            <div className="le-name">
              <b>{it.name}</b>
              <button className="quiet" aria-label={`Remove ${it.name}`} onClick={() => onRemove(i)}>
                Remove
              </button>
            </div>
            <div className="le-tools">
              <button className="square" aria-label={`Move ${it.name} up`} disabled={i === 0} onClick={() => onMove(i, i - 1)}>
                ↑
              </button>
              <button className="square" aria-label={`Move ${it.name} down`} disabled={i === items.length - 1} onClick={() => onMove(i, i + 1)}>
                ↓
              </button>
              <span className="spacer" />
              <button className="square" aria-label={`Fewer sets of ${it.name}`} disabled={it.sets <= Math.max(1, it.done ?? 0)} onClick={() => onSets(i, it.sets - 1)}>
                −
              </button>
              <span className="le-sets">
                {it.sets} {it.sets === 1 ? 'set' : 'sets'}
              </span>
              <button className="square" aria-label={`More sets of ${it.name}`} onClick={() => onSets(i, it.sets + 1)}>
                +
              </button>
            </div>
          </li>
        ))}
      </ul>
      <button className="soft wide" onClick={onAdd}>
        Add exercise
      </button>
    </>
  );
}

export function move<T>(list: T[], from: number, to: number): T[] {
  const next = [...list];
  const [item] = next.splice(from, 1);
  if (item !== undefined) next.splice(to, 0, item);
  return next;
}
