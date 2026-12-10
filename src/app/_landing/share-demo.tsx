'use client';

import { useEffect, useState } from 'react';
import { BadgeCheck, CalendarClock, Check, Copy, Eye, Link2, Link2Off, Lock, Share2, ShieldCheck } from 'lucide-react';
import { IconTile, Status } from './mock-ui';
import styles from '../landing.module.css';
import m from './mocks.module.css';

const steps = [
  { title: 'Select specific records', text: 'Choose exactly which projects, evidence and credentials an employer sees.' },
  { title: 'Create a private link', text: 'Generate a unique link for one recipient. Nothing else on your profile is exposed.' },
  { title: 'Set an expiry', text: 'Links expire automatically after the period you choose.' },
  { title: 'Control access', text: 'See when the link was opened and decide whether files can be downloaded.' },
  { title: 'Revoke at any time', text: 'Changed your mind? Revoke the link and access ends immediately.' },
];

const records = [
  ['Solar irrigation prototype', 'verified', true],
  ['Data analysis short course', 'signed', true],
  ['Campus water-quality app', 'self', false],
] as const;

function Screen({ step }: { step: number }) {
  if (step === 0) {
    return (
      <>
        {records.map(([name, status, on]) => (
          <div key={name} className={`${m.pick} ${on ? m.pickOn : ''}`}>
            <span className={`${m.box} ${on ? m.boxOn : ''}`}>{on && <Check size={11} strokeWidth={3} />}</span>
            <span className={m.stack} style={{ flex: 1 }}><b className={m.strong}>{name}</b></span>
            <Status kind={status} label={status === 'signed' ? 'Signed' : undefined} />
          </div>
        ))}
        <p className={m.muted}>2 of 3 records selected</p>
      </>
    );
  }
  if (step === 1) {
    return (
      <>
        <span className={m.micro}>Share link</span>
        <div className={m.linkField}><Link2 size={13} />proven.ng/share/•••••••<b><Copy size={11} />Copy</b></div>
        <div className={m.accessRow}><IconTile icon={ShieldCheck} /><span className={m.stack}><b className={m.strong}>2 records included</b><span className={m.muted}>Solar irrigation prototype, Data analysis short course</span></span></div>
        <p className={m.muted}>Only people with this link can view the selected records.</p>
      </>
    );
  }
  if (step === 2) {
    return (
      <>
        <span className={m.micro}>Link expires after</span>
        <div className={m.chips}>{['7 days', '14 days', '30 days', 'Custom'].map((d) => <span key={d} className={`${m.chip} ${d === '14 days' ? m.chipOn : ''}`}>{d}</span>)}</div>
        <div className={m.accessRow}><IconTile icon={CalendarClock} /><span className={m.stack}><b className={m.strong}>Expires 14 Dec 2026</b><span className={m.muted}>Access closes automatically</span></span></div>
      </>
    );
  }
  if (step === 3) {
    return (
      <>
        <span className={m.micro}>Access</span>
        <div className={m.accessRow}><IconTile icon={Eye} /><span className={m.stack}><b className={m.strong}>Viewed 2 times</b><span className={m.muted}>Last opened today, 09:14</span></span></div>
        <div className={m.accessRow}><IconTile icon={Lock} tone="plain" /><span className={m.stack}><b className={m.strong}>Allow file downloads</b><span className={m.muted}>Recipients can only view files</span></span><span className={`${m.toggle} ${m.toggleOff}`} /></div>
        <div className={m.accessRow}><IconTile icon={BadgeCheck} tone="plain" /><span className={m.stack}><b className={m.strong}>Show verification status</b><span className={m.muted}>Recommended</span></span><span className={m.toggle} /></div>
      </>
    );
  }
  return (
    <div className={m.revoked}>
      <span className={m.revokedIcon}><Link2Off size={20} /></span>
      <b className={m.strong}>Link revoked</b>
      <span className={m.muted}>The recipient can no longer open these records.</span>
      <span className={m.danger}><Link2Off size={12} />Revoked just now</span>
    </div>
  );
}

/** Interactive walkthrough of PROVEN's private sharing flow. */
export function ShareDemo() {
  const [active, setActive] = useState(0);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (touched || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => setActive((value) => (value + 1) % steps.length), 4500);
    return () => window.clearInterval(timer);
  }, [touched]);

  return (
    <div className={styles.split}>
      <div className={`${styles.panel} ${styles.splitVisual}`}>
        <div className={`${m.surface} ${m.shareApp}`} role="img" aria-label={`Illustrative sharing screen: ${steps[active].title}`}>
          <div className={m.shareBar} aria-hidden="true">
            <IconTile icon={Share2} tone="dark" />
            <span className={m.strong}>Share with an employer</span>
            <span className={m.muted} style={{ marginLeft: 'auto' }}>Step {active + 1} of {steps.length}</span>
          </div>
          <div className={m.shareBody} key={active} aria-hidden="true"><Screen step={active} /></div>
        </div>
      </div>
      <div className={styles.splitCopy}>
        <h2 id="sharing-title" className={styles.h2}>Share your professional record <em>securely</em></h2>
        <p className={styles.lede}>Your profile is private by default. When you’re ready, share exactly what you choose, with exactly who you choose, for as long as you choose.</p>
        <ol className={styles.steps}>
          {steps.map(({ title, text }, index) => (
            <li key={title}>
              <button
                type="button"
                aria-current={index === active ? 'step' : undefined}
                className={index === active ? styles.stepOn : undefined}
                onClick={() => { setTouched(true); setActive(index); }}
              >
                <span className={styles.stepNo}>{index + 1}</span>
                <span>
                  <b>{title}</b>
                  {index === active && <small>{text}</small>}
                </span>
              </button>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
