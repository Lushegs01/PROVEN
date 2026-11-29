'use client';

import { useEffect, useState } from 'react';
import { BadgeCheck, CalendarClock, Check, Eye, Link2Off, Square } from 'lucide-react';
import styles from '../landing.module.css';

const steps = [
  'Choose which records to share',
  'Set an expiry date for the link',
  'The employer views only what you selected',
  'Revoke access at any time',
];

const records = [
  ['Solar irrigation prototype', true],
  ['Data analysis certificate', true],
  ['Year 2 group project', false],
] as const;

function Screen({ step }: { step: number }) {
  if (step === 0) {
    return (
      <>
        <p className={styles.screenTitle}>Select records</p>
        <ul className={styles.screenList}>
          {records.map(([name, on]) => (
            <li key={name}>{on ? <span className={styles.boxOn}><Check size={12} strokeWidth={3} /></span> : <Square size={18} />}{name}</li>
          ))}
        </ul>
        <span className={styles.screenNote}>2 of 3 records selected</span>
      </>
    );
  }
  if (step === 1) {
    return (
      <>
        <p className={styles.screenTitle}>Share link</p>
        <div className={styles.expiry}><CalendarClock size={16} />Expires in<b>14 days</b></div>
        <div className={styles.chips}>{['7 days', '14 days', '30 days'].map((d) => <span key={d} className={d === '14 days' ? styles.chipOn : undefined}>{d}</span>)}</div>
        <span className={styles.linkBox}>proven.ng/share/••••••</span>
        <span className={styles.copyButton}>Copy link</span>
      </>
    );
  }
  if (step === 2) {
    return (
      <>
        <p className={styles.screenTitle}><Eye size={16} />Employer view</p>
        <ul className={styles.screenList}>
          {records.filter(([, on]) => on).map(([name]) => <li key={name}><BadgeCheck size={16} />{name}</li>)}
        </ul>
        <span className={styles.screenNote}>Read-only · expires in 14 days</span>
      </>
    );
  }
  return (
    <div className={styles.revoked}>
      <span><Link2Off size={26} /></span>
      <p className={styles.screenTitle}>Link revoked</p>
      <span className={styles.screenNote}>The employer can no longer open this link.</span>
    </div>
  );
}

export function ShareStepper() {
  const [active, setActive] = useState(0);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (touched || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => setActive((value) => (value + 1) % steps.length), 4000);
    return () => window.clearInterval(timer);
  }, [touched]);

  return (
    <div className={styles.share}>
      <ol className={styles.shareSteps}>
        {steps.map((label, index) => (
          <li key={label}>
            <button
              type="button"
              aria-current={index === active ? 'step' : undefined}
              className={index === active ? styles.stepActive : undefined}
              onClick={() => { setTouched(true); setActive(index); }}
            >
              <span className={styles.stepNo}>{String(index + 1).padStart(2, '0')}.</span> {label}
              {index === active && <span className={styles.stepBar} key={touched ? 'static' : active} data-animate={!touched || undefined} />}
            </button>
          </li>
        ))}
      </ol>
      <div className={styles.sharePhoneWrap}>
        <div className={styles.sharePhone} role="img" aria-label={`Illustrative phone screen: ${steps[active]}`}>
          <span className={styles.notch} aria-hidden="true" />
          <div className={styles.screen} key={active} aria-hidden="true"><Screen step={active} /></div>
        </div>
      </div>
    </div>
  );
}
