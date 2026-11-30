import {
  BadgeCheck, Briefcase, Building2, CalendarDays, Check, Clock3, FileImage, FileText,
  FolderKanban, Globe, GraduationCap, HeartHandshake, Info, KeyRound, Link2, Lock, MapPin, Search,
  ShieldCheck, Sparkles, TrendingUp, X,
} from 'lucide-react';
import { Avatar, IconTile, Progress, Status } from './mock-ui';
import m from './mocks.module.css';

/*
 * Illustrative mini interfaces for the landing page. Every component is decorative
 * (aria-hidden); the surrounding section supplies the accessible description.
 */

export function ProfileMock() {
  return (
    <div className={`${m.surface} ${m.profile}`} aria-hidden="true">
      <div className={m.profileHead}>
        <Avatar initials="AO" tone="sand" size={44} />
        <div className={m.stack}>
          <p className={m.profileName}>Adaeze Okafor</p>
          <p className={m.muted}>Mechanical Engineering · Renewable energy</p>
        </div>
      </div>
      <div className={m.profileMeta}>
        <span><GraduationCap size={13} />University · B.Eng, Year 4 <Status kind="provisional" /></span>
        <span><MapPin size={13} />Lagos, Nigeria</span>
      </div>
      <p className={m.bio}>I design low-cost solar systems for smallholder farms and document every test along the way.</p>
      <div className={m.completion}>
        <div className={m.between}><span className={m.muted}>Profile completion</span><span className={m.strong}>86%</span></div>
        <Progress value={86} />
      </div>
    </div>
  );
}

export function EvidenceMock() {
  return (
    <div className={`${m.surface} ${m.evidence}`} aria-hidden="true">
      <div className={m.between}>
        <span className={m.strong}>Evidence · Irrigation prototype</span>
        <Status kind="pending" />
      </div>
      <div className={m.file}>
        <IconTile icon={FileText} />
        <span className={m.stack}><b className={m.strong}>Field test report.pdf</b><small>2.4 MB</small></span>
        <span className={m.hash}><Check size={11} strokeWidth={3} />SHA-256</span>
      </div>
      <div className={m.file}>
        <IconTile icon={FileImage} />
        <span className={m.stack}><b className={m.strong}>Sensor schematic.png</b><small>860 KB</small></span>
        <span className={m.hash}><Check size={11} strokeWidth={3} />SHA-256</span>
      </div>
      <div className={m.reviewer}>
        <Avatar initials="FE" tone="slate" size={24} />
        <span className={m.stack}><span className={m.muted}>Assigned reviewer</span><b className={m.strong}>Project supervisor</b></span>
      </div>
      <ol className={m.history}>
        <li>Submitted for review<time>12 Oct</time></li>
        <li>Integrity check passed<time>12 Oct</time></li>
        <li>Under review<time>Now</time></li>
      </ol>
    </div>
  );
}

export function CredentialMock() {
  return (
    <div className={`${m.surface} ${m.credential}`} aria-hidden="true">
      <div className={m.credTop}>
        <span className={m.micro}>Professional achievement</span>
        <p className={m.credTitle}>Solar irrigation prototype</p>
      </div>
      <div className={m.credBody}>
        <dl>
          <div><dt>Issuer</dt><dd>Faculty of Engineering</dd></div>
          <div><dt>Credential ID</dt><dd className={m.mono}>7f3a…e21c</dd></div>
          <div><dt>Signature</dt><dd>ES256 · verified</dd></div>
          <div><dt>Status</dt><dd><Status kind="valid" /></dd></div>
        </dl>
        <span className={m.checkBtn}><ShieldCheck size={13} />Check credential publicly</span>
      </div>
    </div>
  );
}

export function StatusBoardMock() {
  const rows = [
    { label: 'Independently verified', value: 6, kind: m.barVerified },
    { label: 'Pending review', value: 3, kind: m.barPending },
    { label: 'Self-reported', value: 2, kind: m.barSelf },
  ];
  return (
    <div className={`${m.surface} ${m.statusBoard}`} aria-hidden="true">
      <span className={m.ghost} />
      <div className={m.between}>
        <span className={m.stack}><span className={m.muted}>Journey records</span><span className={m.bigNum}>11</span></span>
        <IconTile icon={ShieldCheck} />
      </div>
      <div className={m.statusRows}>
        {rows.map(({ label, value, kind }) => (
          <div key={label} className={m.statusRow}>
            <div className={m.between}><span>{label}</span><b className={m.strong}>{value}</b></div>
            <span className={`${m.progress} ${kind}`}><span style={{ width: `${(value / 11) * 100}%` }} /></span>
          </div>
        ))}
      </div>
    </div>
  );
}

const growth = [1, 2, 2, 3, 4, 4, 5, 6, 7, 8, 10, 11];

export function GrowthMock() {
  const points = growth.map((v, i) => `${(i * 600) / 11},${140 - v * 11}`).join(' ');
  return (
    <div className={`${m.surface} ${m.growth}`} aria-hidden="true">
      <div className={m.between}>
        <span className={m.stack}>
          <span className={m.muted}>Documented records</span>
          <span className={m.row}><span className={m.bigNum}>11</span><span className={m.deltaUp}><TrendingUp size={11} />+4 this term</span></span>
        </span>
        <span className={m.muted}>Nov 2025 – Oct 2026</span>
      </div>
      <div className={m.growthChart}>
        <div className={m.yAxis}><span>12</span><span>8</span><span>4</span><span>0</span></div>
        <svg viewBox="-24 0 624 150" preserveAspectRatio="none">
          <defs>
            <linearGradient id="growth-area" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="#2376e8" stopOpacity="0.16" />
              <stop offset="1" stopColor="#2376e8" stopOpacity="0" />
            </linearGradient>
          </defs>
          <polygon points={`0,150 ${points} 600,150`} fill="url(#growth-area)" />
          <polyline points={points} fill="none" stroke="#2376e8" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>
      </div>
      <div className={m.xAxis}>{['Nov', 'Jan', 'Mar', 'May', 'Jul', 'Sep', 'Oct'].map((x) => <span key={x}>{x}</span>)}</div>
    </div>
  );
}

const journey = [
  { title: 'Solar irrigation prototype', type: 'Academic project', evidence: 3, status: 'verified' as const, icon: FolderKanban, tone: 'blue' as const },
  { title: 'Renewable energy internship', type: 'Work experience', evidence: 2, status: 'pending' as const, icon: Briefcase, tone: 'slate' as const },
  { title: 'Campus water-quality app', type: 'Personal project', evidence: 4, status: 'self' as const, icon: Sparkles, tone: 'sky' as const },
  { title: 'STEM outreach volunteer', type: 'Contribution', evidence: 1, status: 'self' as const, icon: HeartHandshake, tone: 'mint' as const },
];

export function JourneyMock() {
  return (
    <div className={`${m.surface} ${m.journeyList}`} aria-hidden="true">
      {journey.map(({ title, type, evidence, status, icon: Icon, tone }) => (
        <div key={title} className={m.journeyItem}>
          <span className={`${m.avatar} ${m[`tone_${tone}`]}`} style={{ width: 34, height: 34 }}><Icon size={15} /></span>
          <span className={m.stack}>
            <b className={m.strong}>{title}</b>
            <span className={m.linked}>{type} · <Link2 size={10} />{evidence} evidence</span>
          </span>
          <Status kind={status} />
        </div>
      ))}
    </div>
  );
}

export function IdentityMock() {
  return (
    <div className={`${m.surface} ${m.identity}`} aria-hidden="true">
      <div className={m.between}>
        <span className={m.row}>
          <Avatar initials="AO" tone="sand" size={40} />
          <span className={m.stack}><b className={m.strong}>Adaeze Okafor</b><span className={m.muted}>Engineering student · Lagos</span></span>
        </span>
        <span className={m.row}><Globe size={13} className={m.muted} /><span className={m.toggle} /></span>
      </div>
      <div className={m.identityGrid}>
        <div className={m.identityBox}>
          <span className={m.micro}>Skills</span>
          <div className={m.skills}>
            <span className={m.skill}><BadgeCheck size={11} />Circuit design</span>
            <span className={m.skill}><BadgeCheck size={11} />Python</span>
            <span className={m.skill}>CAD</span>
            <span className={m.skill}>Field testing</span>
          </div>
        </div>
        <div className={m.identityBox}>
          <span className={m.micro}>Achievements</span>
          <div className={m.between} style={{ marginTop: 8 }}><span>Documented</span><b className={m.strong}>11</b></div>
          <div className={m.between} style={{ marginTop: 6 }}><span>Verified</span><b className={m.strong}>6</b></div>
          <div className={m.between} style={{ marginTop: 6 }}><span>Credentials</span><b className={m.strong}>2</b></div>
        </div>
        <div className={m.identityBox} style={{ gridColumn: '1 / -1' }}>
          <div className={m.between}><span className={m.micro}>Credential history</span><span className={m.muted}>2 issued</span></div>
          <ul className={m.credHistory}>
            <li><IconTile icon={BadgeCheck} />Solar irrigation prototype<time>Oct 2026</time></li>
            <li><IconTile icon={BadgeCheck} />Data analysis short course<time>Jun 2026</time></li>
          </ul>
        </div>
        <div className={m.identityBox} style={{ gridColumn: '1 / -1' }}>
          <div className={m.between}>
            <span className={m.row}><Lock size={13} className={m.muted} />Contact details visible to</span>
            <span className={m.row}><span className={m.muted}>Only me</span><span className={`${m.toggle} ${m.toggleOff}`} /></span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function VerificationMock() {
  return (
    <div className={m.verifyStage} aria-hidden="true">
      <div className={`${m.surface} ${m.review}`}>
        <div className={m.between}>
          <span className={m.row}><IconTile icon={FileText} tone="plain" /><span className={m.stack}><b className={m.strong}>Evidence review</b><span className={m.muted}>Solar irrigation prototype</span></span></span>
          <Status kind="pending" label="In review" />
        </div>
        <dl className={m.reviewMeta}>
          <dt>Issuer</dt><dd className={m.row}><Building2 size={12} />Faculty of Engineering · authorised verifier</dd>
          <dt>Method</dt><dd>Document review against supervisor logs</dd>
          <dt>Evidence</dt><dd>3 files · integrity checked</dd>
        </dl>
        <div className={m.decision}>
          <span><X size={13} />Request changes</span>
          <span className={m.approve}><Check size={13} strokeWidth={3} />Approve record</span>
        </div>
      </div>
      <div className={m.verifyPair}>
        <div className={`${m.surface} ${m.signed}`}>
          <div className={m.between}><span className={m.strong}>Credential issued</span><Status kind="signed" label="Signed" /></div>
          <div className={m.signature}>
            <span className={m.muted}>Signature</span>
            <span className={m.mono}>ES256 · eyJhbGciOiJFUzI1…</span>
          </div>
        </div>
        <div className={`${m.surface} ${m.checker}`}>
          <span className={m.strong}>Public checker</span>
          <div className={m.checkerInput}><Search size={12} /><span className={m.mono}>7f3a…e21c</span></div>
          <div className={m.checkerResult}>
            <div className={m.between}><span className={m.muted}>Signature</span><Status kind="valid" label="Authentic" /></div>
            <div className={m.between}><span className={m.muted}>Status</span><Status kind="valid" /></div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function RecruitmentMock() {
  return (
    <div className={`${m.surface} ${m.board}`} aria-hidden="true">
      <div className={m.boardCol}>
        <div className={m.between}><span className={m.strong}>Opportunities</span><span className={m.muted}>Open roles</span></div>
        <div className={`${m.opp} ${m.oppActive}`}>
          <div className={m.row}>
            <span className={m.logoMark} style={{ background: 'linear-gradient(145deg,#4c97f6,#1558c9)' }}>EF</span>
            <span className={m.stack}><b className={m.strong}>Graduate engineer trainee</b><span className={m.muted}>Engineering firm · <span style={{ color: 'var(--blue-deep)' }}>Verified employer</span></span></span>
          </div>
          <div className={m.oppMeta}><span><MapPin size={11} />Lagos</span><span><Briefcase size={11} />Full-time</span><span><CalendarDays size={11} />Closes 15 Dec</span></div>
        </div>
        <div className={m.opp}>
          <div className={m.row}>
            <span className={m.logoMark} style={{ background: 'linear-gradient(145deg,#8c9aad,#3b4757)' }}>DA</span>
            <span className={m.stack}><b className={m.strong}>Data analyst intern</b><span className={m.muted}>Analytics studio</span></span>
          </div>
          <div className={m.oppMeta}><span><MapPin size={11} />Remote</span><span><Clock3 size={11} />6 months</span></div>
        </div>
        <div className={m.opp}>
          <div className={m.row}>
            <span className={m.logoMark} style={{ background: 'linear-gradient(145deg,#8fd3c1,#2c8c78)' }}>AG</span>
            <span className={m.stack}><b className={m.strong}>Field research assistant</b><span className={m.muted}>Agritech start-up</span></span>
          </div>
          <div className={m.oppMeta}><span><MapPin size={11} />Ibadan</span><span><Briefcase size={11} />Contract</span></div>
        </div>
      </div>
      <div className={m.boardCol}>
        <div className={m.between}>
          <span className={m.row}><Avatar initials="AO" tone="sand" size={34} /><span className={m.stack}><b className={m.strong}>Adaeze Okafor</b><span className={m.muted}>Applied · Graduate engineer trainee</span></span></span>
          <Status kind="pending" label="Under review" />
        </div>
        <div className={m.skills} style={{ marginTop: 12 }}>
          <span className={m.skill}><BadgeCheck size={11} />Circuit design</span>
          <span className={m.skill}><BadgeCheck size={11} />Python</span>
          <span className={m.skill}>CAD</span>
          <span className={m.skill}>B.Eng (in progress)</span>
        </div>
        <div className={m.candidateRecords}>
          <span className={m.micro}>Records shared by candidate</span>
          <div className={m.candidateRecord}><IconTile icon={FolderKanban} /><span className={m.stack}><b className={m.strong}>Solar irrigation prototype</b><span className={m.muted}>3 evidence files</span></span><Status kind="verified" /></div>
          <div className={m.candidateRecord}><IconTile icon={KeyRound} /><span className={m.stack}><b className={m.strong}>Data analysis short course</b><span className={m.muted}>Signed credential</span></span><Status kind="valid" /></div>
          <div className={m.candidateRecord}><IconTile icon={Briefcase} /><span className={m.stack}><b className={m.strong}>Renewable energy internship</b><span className={m.muted}>2 evidence files</span></span><Status kind="pending" /></div>
        </div>
        <div className={m.notice}><Info size={13} />Shared by the candidate until 14 Dec. The employer makes the hiring decision.</div>
      </div>
    </div>
  );
}

