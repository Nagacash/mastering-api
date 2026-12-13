import { PACKS, price, type PackId } from '@/lib/packs';

export default function Packs({ kind, onBuy }: { kind: 'studio' | 'api'; onBuy: (id: PackId) => void }) {
  return (
    <div className="levels">
      {PACKS.filter((p) => (p.masters > 0) === (kind === 'studio')).map((p) => (
        <button key={p.id} className="level" onClick={() => onBuy(p.id)}>
          <strong>{price(p.cents)}</strong>
          <span>{p.name}</span>
          <small>{p.note}</small>
        </button>
      ))}
    </div>
  );
}
