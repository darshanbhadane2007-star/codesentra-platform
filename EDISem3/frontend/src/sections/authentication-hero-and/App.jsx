import { useEffect, useRef, useState } from 'react';

const ASSET_URLS = {
  'create-organization_2x': 'https://assets.21st.dev/42nd/studio/5e292a815f064ecbf4de80f6399988fb413a1b23d8a2a3d921854df03cf79cbc/assets/create-organization_2x.1zyw5onyavff7.webp',
  'organization-list_2x': 'https://assets.21st.dev/42nd/studio/5e292a815f064ecbf4de80f6399988fb413a1b23d8a2a3d921854df03cf79cbc/assets/organization-list_2x.16lz1x64a1any.webp',
  'organization-switcher_2x': 'https://assets.21st.dev/42nd/studio/5e292a815f064ecbf4de80f6399988fb413a1b23d8a2a3d921854df03cf79cbc/assets/organization-switcher_2x.246pgq5gzby42.webp',
  'sign-in_2x': 'https://assets.21st.dev/42nd/studio/5e292a815f064ecbf4de80f6399988fb413a1b23d8a2a3d921854df03cf79cbc/assets/sign-in_2x.1gmw0wa141dem.webp',
  'sign-up_2x': 'https://assets.21st.dev/42nd/studio/5e292a815f064ecbf4de80f6399988fb413a1b23d8a2a3d921854df03cf79cbc/assets/sign-up_2x.2eoh00kayhjvu.webp',
  'user-avatar': 'https://assets.21st.dev/42nd/studio/5e292a815f064ecbf4de80f6399988fb413a1b23d8a2a3d921854df03cf79cbc/assets/user-avatar.1wtoqp_epfnsp.png',
  'user-profile_2x': 'https://assets.21st.dev/42nd/studio/5e292a815f064ecbf4de80f6399988fb413a1b23d8a2a3d921854df03cf79cbc/assets/user-profile_2x.05rljjdinsruf.webp',
  'waitlist_2x': 'https://assets.21st.dev/42nd/studio/5e292a815f064ecbf4de80f6399988fb413a1b23d8a2a3d921854df03cf79cbc/assets/waitlist_2x.1_n8sh2w6ynyu.webp',
};

const asset = (name) => ASSET_URLS[name] || '';
const userTabs = ['Sign In & Sign Up', 'User Button', 'User Profile'];

function Avatar({ size = 36 }) {
  return <img className="avatar" width={size} height={size} src={asset('user-avatar')} alt="" />;
}

function Cursor({ x, y }) {
  return (
    <svg className="demo-cursor" style={{ left: x, top: y }} width="23" height="23" viewBox="0 0 23 23">
      <path d="M5.6 4.3C5.4 3.5 6.3 2.8 7.1 3.2L17.1 9C17.9 9.5 17.7 10.6 16.9 10.8L12.6 12 10.4 15.4C9.9 16.2 8.8 16 8.5 15.2Z" fill="#131316" stroke="white" />
    </svg>
  );
}

function Glow() {
  const ref = useRef();
  useEffect(() => {
    let raf;
    const c = ref.current;
    const ctx = c.getContext('2d');
    function draw(t) {
      const w = c.clientWidth;
      const h = c.clientHeight;
      if (c.width !== w || c.height !== h) {
        c.width = w;
        c.height = h;
      }
      ctx.clearRect(0, 0, w, h);
      for (let y = 0; y < h; y += 3) {
        for (let x = 0; x < w; x += 3) {
          const edge = Math.min(x, y, w - x, h - y);
          if (edge > 37) continue;
          const fade = Math.max(0, 1 - Math.abs(edge - 18) / 20);
          const v = 0.5 + 0.5 * Math.sin(x * 0.035 + y * 0.027 + t * 0.0015);
          ctx.fillStyle = `rgba(${110 + v * 25},${140 + v * 30},255,${fade * (0.08 + v * 0.2)})`;
          ctx.fillRect(x, y, 0.65, 0.65);
        }
      }
      raf = requestAnimationFrame(draw);
    }
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);
  return <div className="glow"><i /><canvas ref={ref} /></div>;
}

function Choice({ items, value, onChange, name }) {
  return (
    <div className="choices small" role="radiogroup" aria-label={name}>
      {items.map((text, i) => (
        <label key={text} className={value === i ? 'selected' : ''}>
          <input type="radio" name={name} value={text} checked={value === i} onChange={() => onChange(i)} />
          <span className="dot" />
          {text}
        </label>
      ))}
    </div>
  );
}

function Google() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20">
      <path fill="#4285F4" d="M19 10.2c0-.6-.1-1.3-.2-1.9H10v3.6h5a4.2 4.2 0 0 1-1.9 2.7v2.3h3.1C18 15.2 19 13 19 10.2Z" />
      <path fill="#34A853" d="M10 19c2.6 0 4.8-.9 6.3-2.3l-3.1-2.3c-.8.5-1.9.9-3.2.9-2.4 0-4.5-1.6-5.2-3.8H1.6v2.4A9.5 9.5 0 0 0 10 19Z" />
      <path fill="#FBBC05" d="M4.8 11.5a6 6 0 0 1 0-3V6.1H1.6a9 9 0 0 0 0 7.8Z" />
      <path fill="#EA4335" d="M10 4.7c1.4 0 2.6.5 3.6 1.4l2.7-2.7A9 9 0 0 0 1.6 6.1l3.2 2.4C5.5 6.3 7.6 4.7 10 4.7Z" />
    </svg>
  );
}

function GitHub() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16">
      <path fill="black" d="M8 1a7 7 0 0 0-2.2 13.6c.3.1.5-.1.5-.3v-1.2c-2 .4-2.4-.9-2.4-.9-.3-.8-.8-1-1-1.1-.5-.4 0-.4 0-.4.7 0 1.1.7 1.1.7.6 1.1 1.6.8 2 .6 0-.4.2-.7.4-.9-1.6-.2-3.2-.8-3.2-3.5 0-.8.3-1.4.7-1.9-.1-.2-.3-1 .1-1.9 0 0 .6-.2 1.9.7a6.9 6.9 0 0 1 3.6 0c1.4-.9 2-.7 2-.7.3.9.1 1.7 0 1.9.5.5.7 1.1.7 1.9 0 2.7-1.6 3.3-3.2 3.5.3.2.5.6.5 1.3v1.9c0 .2.1.4.5.3A7 7 0 0 0 8 1" />
    </svg>
  );
}

function FakeInput({ label, text, placeholder, active = false }) {
  return (
    <div className="fake-field">
      <label>{label}</label>
      <div className={'fake-input ' + (active ? 'focused' : '')}>
        {text || <span>{placeholder}</span>}
        {active && <i className="caret" />}
      </div>
    </div>
  );
}

function Signup({ time }) {
  const t = time % 10;
  const email = t < 2 ? '' : t < 4 ? 'chris.walker@example.com'.slice(0, Math.floor((t - 2) * 13)) : 'chris.walker@example.com';
  const pwd = t < 4.4 ? '' : '•••••••••••'.slice(0, Math.floor((t - 4.4) * 10));
  const x = t < 1.8 ? 220 : t < 4.3 ? 230 : t < 6 ? 240 : 264;
  const y = t < 1.8 ? 120 : t < 4.3 ? 290 : t < 6 ? 375 : 438;
  return (
    <div className="auth-card panel">
      <Glow />
      <div className="auth-inner">
        <div className="auth-heading">
          <h2>Create your account</h2>
          <p>Welcome! Please fill in the details to get started.</p>
        </div>
        <div className="socials">
          <div className={'mock-button ' + (t < 1.8 ? 'demo-hover' : '')}>
            <Google />Continue with Google<span className="last-used">Last used</span>
          </div>
          <div className="mock-button">
            <GitHub />Continue with GitHub
          </div>
        </div>
        <div className="or"><i />or<i /></div>
        <FakeInput label="Email address" text={email} placeholder="Enter your email address" active={t >= 2 && t < 4.4} />
        <FakeInput label="Password" text={pwd} placeholder="Enter your password" active={t >= 4.4 && t < 6} />
        <div className={'mock-button dark ' + (t > 6 ? 'demo-hover' : '')}>Continue <b>▸</b></div>
      </div>
      <div className="card-footer">Already have an account? <strong>Sign in</strong></div>
      <Cursor x={x} y={y} />
      {t > 7 && t < 8.5 && <div className="sheen" />}
    </div>
  );
}

function UserButton({ time }) {
  const t = time % 9;
  return (
    <div className="user-demo">
      <div className="user-trigger"><Avatar size={28} /></div>
      <div className={'user-pop panel ' + (t < 0.8 ? 'closed' : '')}>
        <Glow />
        <div className="user-details">
          <Avatar size={40} />
          <div>Chris Walker<small>chris.walker@example.com</small></div>
        </div>
        <div className="user-actions">
          <div className={t > 2 && t < 4 ? 'demo-hover' : ''}>⚙ &nbsp;Manage Account</div>
          <div className={t > 4 && t < 6 ? 'demo-hover' : ''}>⇥ &nbsp;Sign out</div>
        </div>
        <div className={'add-account ' + (t > 6 ? 'demo-hover' : '')}><span>＋</span>Add account</div>
      </div>
      <Cursor x={t < 1 ? 330 : t < 4 ? 170 : t < 6 ? 280 : 230} y={t < 1 ? 10 : t < 6 ? 108 : 160} />
    </div>
  );
}

function Sidebar({ active = 0 }) {
  const items = ['Profile', 'Security', 'Billing', 'API keys'];
  return (
    <aside>
      <h2>Account</h2>
      <p>Manage your account info.</p>
      <nav>
        {items.map((n, i) => (
          <div className={i === active ? 'active' : ''} key={n}>
            <span>{['◉', '◈', '▰', '‹›'][i]}</span>
            {n}
          </div>
        ))}
      </nav>
    </aside>
  );
}

function Profile({ time }) {
  const t = time % 13;
  const page = t < 1.5 ? 0 : t < 5 ? 1 : t < 8.5 ? 2 : 3;
  return (
    <div className="profile panel">
      <Glow />
      <Sidebar active={page} />
      <div className="profile-body">
        {page === 0 ? (
          <>
            <h3>Profile details</h3>
            <div className="profile-row">
              <span>Profile</span>
              <div><Avatar size={40} />Chris Walker</div>
              <small>Update profile</small>
            </div>
            {[
              ['Email Addresses', 'chris.walker@example.com', '＋ Add email address'],
              ['Phone number', '+1 (555) 123-4567', '＋ Add phone number'],
              ['Connected accounts', 'Google · chris.walker@example.com', '＋ Connect account'],
            ].map(([a, b, c]) => (
              <div className="profile-row" key={a}>
                <span>{a}</span>
                <div className="stack">{b}<span>{c}</span></div>
              </div>
            ))}
          </>
        ) : page === 1 ? (
          <>
            <h3>Security</h3>
            <div className="profile-row">
              <span>Password</span>
              <div>••••••••••<span style={{ marginLeft: 100, fontSize: 9 }}>Reset password</span></div>
            </div>
            <div className="profile-row">
              <span>Two-step verification</span>
              <div className="stack">
                ▣　Authenticator app　<small>Primary</small>
                <span>▯　SMS Code +1 (555) 123-4567</span>
                <span>♙　Backup Codes</span>
                <span>＋ Add SMS code verification</span>
              </div>
            </div>
            <div className="profile-row">
              <span>Active devices</span>
              <div className="stack">
                <div>▯　 iPhone <small>This device</small><p>　　 Safari 17.1.1<br />　　 196.172.122.88 (Detroit, US)<br />　　 Today, 4:51PM</p></div>
                <div>▰　 Macintosh<p>　　 Chrome 119.0.0<br />　　 196.172.122.88 (Detroit, US)<br />　　 Today, 4:51PM</p></div>
              </div>
            </div>
            <div className="profile-row">
              <span>Account termination</span>
              <div style={{ color: '#ff4343' }}>Delete account</div>
            </div>
          </>
        ) : page === 2 ? (
          <>
            <h3>Billing</h3>
            <div className="sub-tabs">Subscription　 Statements　 Payments</div>
            <h4>Subscription</h4>
            <div className="billing-box"><b>Silver</b><small>Renews May 7, 2026</small><span>$9.99 / month</span></div>
            <p className="billing-actions">⇆ Switch plans <span>⚙ Manage</span></p>
            <h4>Payment Methods</h4>
            <div className="profile-row">▰ Visa ···4242　 <small>Default</small></div>
            <p>＋ Add new payment method</p>
          </>
        ) : (
          <>
            <h3>API keys</h3>
            <div className="toolbar">
              <div className="search">⌕　Search keys</div>
              <span className="mini-button dark">Add a new key</span>
            </div>
            <table>
              <thead>
                <tr><td>Date</td><td>Last used</td><td>Actions</td></tr>
              </thead>
              <tbody>
                {[1, 2].map((n) => (
                  <tr key={n}>
                    <td>test-example-0{n}<small>Created Jan {n + 4} · Expires February {n + 3}, 2026</small></td>
                    <td>01/1{6 - n}/2026</td>
                    <td>···</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>
      <Cursor x={75} y={page === 0 ? 116 : page === 1 ? 141 : page === 2 ? 167 : 430} />
    </div>
  );
}

function Background({ tab }) {
  const layout = [
    [
      ['user-profile', -316, -115, 720],
      ['organization-list', -48, 406, 352],
      ['waitlist', 420, -253, 360],
      ['sign-in', 796, 297, 360],
      ['create-organization', 976, -550, 352],
    ],
    [
      ['organization-list', 56, 14, 352],
      ['organization-switcher', 424, -15, 352],
      ['sign-in', 792, -138, 360],
      ['waitlist', 792, 311, 360],
      ['user-profile', 56, 456, 720],
    ],
    [
      ['organization-switcher', 240, -178, 352],
      ['sign-up', 1008, 317, 352],
      ['waitlist', 1008, -73, 352],
      ['organization-list', -550, -20, 352],
    ],
  ][tab];
  return (
    <div className="background-mask">
      <div className="background-mosaic">
        {layout.map(([name, x, y, w], i) => (
          <img key={i} src={asset(name + '_2x')} style={{ left: x, top: y, width: w }} alt="" />
        ))}
      </div>
    </div>
  );
}

export default function App() {
  const [tab, setTab] = useState(0);
  const [time, setTime] = useState(0);
  const start = useRef(performance.now());

  useEffect(() => {
    start.current = performance.now();
    setTime(0);
  }, [tab]);

  useEffect(() => {
    let r;
    function frame() {
      setTime((performance.now() - start.current) / 1000);
      r = requestAnimationFrame(frame);
    }
    r = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(r);
  }, []);

  return (
    <main id="hero">
      <div className="hero-container">
        <div className="demo">
          <div className="stage">
            <Background tab={tab} />
            <div className="stage-center" key={tab}>
              {tab === 0 ? <Signup time={time} /> : tab === 1 ? <UserButton time={time} /> : <Profile time={time} />}
            </div>
          </div>
          <div className="subnav">
            <Choice items={userTabs} value={tab} name="User Authentication demo" onChange={setTab} />
          </div>
        </div>
      </div>
    </main>
  );
}
