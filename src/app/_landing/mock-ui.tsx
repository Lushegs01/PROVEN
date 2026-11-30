import { BadgeCheck, CircleDashed, Clock3, ShieldCheck, UserRound, type LucideIcon } from 'lucide-react';
import m from './mocks.module.css';

/** Small presentational primitives shared by every illustrative product preview. */

export type StatusKind = 'verified' | 'pending' | 'self' | 'signed' | 'valid' | 'provisional';

const statusMeta: Record<StatusKind, { label: string; icon: LucideIcon }> = {
  verified: { label: 'Verified', icon: ShieldCheck },
  pending: { label: 'Pending review', icon: Clock3 },
  self: { label: 'Self-reported', icon: UserRound },
  signed: { label: 'Signed credential', icon: BadgeCheck },
  valid: { label: 'Valid', icon: ShieldCheck },
  provisional: { label: 'Provisional', icon: CircleDashed },
};

export function Status({ kind, label }: { kind: StatusKind; label?: string }) {
  const { label: fallback, icon: Icon } = statusMeta[kind];
  return (
    <span className={`${m.status} ${m[`status_${kind}`]}`}>
      <Icon size={11} strokeWidth={2.4} aria-hidden="true" />
      {label ?? fallback}
    </span>
  );
}

export type Tone = 'blue' | 'sky' | 'sand' | 'slate' | 'mint' | 'rose';

export function Avatar({ initials, tone = 'blue', size = 32 }: { initials: string; tone?: Tone; size?: number }) {
  return (
    <span
      className={`${m.avatar} ${m[`tone_${tone}`]}`}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}

export function Progress({ value, label }: { value: number; label?: string }) {
  return (
    <span className={m.progress} aria-hidden="true">
      <span style={{ width: `${value}%` }} />
      {label && <b>{label}</b>}
    </span>
  );
}

export function IconTile({ icon: Icon, tone = 'blue' }: { icon: LucideIcon; tone?: 'blue' | 'plain' | 'dark' }) {
  return (
    <span className={`${m.iconTile} ${m[`tile_${tone}`]}`} aria-hidden="true">
      <Icon size={14} />
    </span>
  );
}
