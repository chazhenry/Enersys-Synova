import {useState} from 'react';
import {request} from '../api/client';
import type {Session} from '../api/types';
import {useAuth} from '../store/useAuth';
import {APP_VERSION} from '../version';
import {passwordRequirements} from '../auth/password';
import {Icon} from './Icons';
export function SignIn(){
  const [register,setRegister]=useState(false);const [email,setEmail]=useState(()=>{try{return localStorage.getItem('synova.email')??'';}catch{return '';}});
  const [password,setPassword]=useState('');const [confirm,setConfirm]=useState('');const [fname,setFname]=useState('');const [lname,setLname]=useState('');const [show,setShow]=useState(false);
  const [busy,setBusy]=useState(false);const [error,setError]=useState('');
  return <div className="login-scrim"><section className="login-card" aria-labelledby="login-title"><div className="login-visual"><img src={`${import.meta.env.BASE_URL}references/frontFace2.jpg`} alt="Synova Sync charger reference"/><div><span className="eyebrow">INDUSTRIAL ENERGY LAB</span><h1 id="login-title">Power. Understood.</h1><p>Explore the charger. See the physics.<br/>Build your understanding.</p></div></div><form onSubmit={e=>{e.preventDefault();setBusy(true);setError('');void request<Session>(`/auth/${register?'register':'login'}`,{email,password,...(register?{fname,lname,confirmPassword:confirm}:{})}).then(s=>useAuth.getState().setSession(s)).catch(e=>setError(String(e.message))).finally(()=>setBusy(false));}}>
    <div className="brand-lockup"><span className="brand-mark"><Icon name="bolt" size={24}/></span><div><strong>SYNOVA<span className="brand-thin"> LAB</span></strong><small className="brand-version">v{APP_VERSION}</small></div></div>
    <h2>{register?'Create your account':'Welcome to the lab'}</h2><p className="muted">{register?'Your workspace for hands-on learning.':'Sign in to your interactive charging workspace.'}</p>
    {register&&<div className="row"><label>First name<input value={fname} onChange={e=>setFname(e.target.value)} required autoComplete="given-name"/></label><label>Last name<input value={lname} onChange={e=>setLname(e.target.value)} required autoComplete="family-name"/></label></div>}
    <label>Email address<input type="email" autoComplete="username" value={email} required onChange={e=>setEmail(e.target.value)}/></label>
    <label>Password<span className="password-field"><input type={show?'text':'password'} autoComplete={register?'new-password':'current-password'} value={password} required={register} onChange={e=>setPassword(e.target.value)} maxLength={128}/><button type="button" onClick={()=>setShow(!show)} aria-label={show?'Hide password':'Show password'}><Icon name="eye"/></button></span></label>
    {register&&<><label>Confirm password<input type={show?'text':'password'} value={confirm} required onChange={e=>setConfirm(e.target.value)} autoComplete="new-password"/></label><div className="password-rules">{passwordRequirements(password).filter(r=>r.display!==false).map(r=><span key={r.label} className={r.met?'good':''}>{r.met?'✓':'○'} {r.label}</span>)}</div></>}
    {error&&<p className="error" role="alert">{error}</p>}<button className="primary login-submit" disabled={busy||(register&&(!passwordRequirements(password).every(r=>r.met)||password!==confirm))}>{busy?'Connecting…':register?'Create account':'Sign in'}</button>
    <button className="link" type="button" onClick={()=>{setRegister(!register);setError('');setPassword('');setConfirm('');}}>{register?'Already have an account? Sign in':'New here? Create an account'}</button><div className="login-foot">Private educational simulator <span>v{APP_VERSION}</span></div>
  </form></section></div>;
}
