'use client';

import { useT } from './Lang';
import { PACKS, price, type PackId } from '@/lib/packs';

export default function Packs({ kind, onBuy }: { kind: 'studio' | 'api'; onBuy: (id: PackId) => void }) {
  const t = useT();
  return (
    <div className="levels">
      {PACKS.filter((p) => (p.masters > 0) === (kind === 'studio')).map((p) => (
        <button key={p.id} className="level" onClick={() => onBuy(p.id)}>
          <strong>{price(p.cents)}</strong>
          <span>{t(p.name)}</span>
          <small>{t(p.note)}</small>
        </button>
      ))}
    </div>
  );
}
