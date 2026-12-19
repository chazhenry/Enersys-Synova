import {useEffect,useRef,useState} from 'react';
import {request} from './api/client';
import {useAuth} from './store/useAuth';
import {connectTelemetry,useSimStore} from './store/useSimStore';
import {useChat} from './store/useChat';
import {SignIn} from './components/SignIn';
import {ThemeToggle} from './components/ThemeToggle';
import {ChargerModel} from './components/ChargerModel';
import {ControlDeck} from './components/ControlDeck';
import {ChatPanel} from './components/ChatPanel';
import {TouchscreenHMI} from './components/TouchscreenHMI';
import {TelemetryCharts} from './components/TelemetryCharts';
import {ProtocolPanel} from './components/ProtocolPanel';
import {Icon} from './components/Icons';
import {PanelSplitter} from './components/PanelSplitter';
import {moduleStatus} from './api/types';
import {ModuleActions} from './components/ModuleActions';
import {APP_VERSION} from './version';

interface Models {selected:string|null;can_edit:boolean;models:{id:string;available:boolean;reason:string|null}[]}
function ModelSettings({close}:{close:()=>void}){const [data,setData]=useState<Models|null>(null);const [error,setError]=useState('');useEffect(()=>{void request<Models>('/models').then(setData).catch(e=>setError(e.message));},[]);return <div className="modal-scrim" onClick={close}><section className="settings-modal" role="dialog" aria-modal="true" aria-labelledby="settings-title" onClick={e=>e.stopPropagation()}><div className="pane-title"><h2 id="settings-title">Assistant settings</h2><button onClick={close} aria-label="Close settings"><Icon name="close"/></button></div><label>System chatbot model<select value={data?.selected??''} disabled={!data?.can_edit} onChange={e=>{void request('/models',{model:e.target.value}).then(()=>setData(d=>d?{...d,selected:e.target.value}:d)).catch(e=>setError(e.message));}}>{data?.models.map(m=><option key={m.id} disabled={!m.available} value={m.id}>{m.id}{m.available?'':` (${m.reason})`}</option>)}</select></label><p className="fine">Uses the HVAC assistant's configured providers and automatic fallback. Provider credentials stay on the backend.</p>{data&&!data.can_edit&&<p className="fine">Only the owner can change system models.</p>}<p className="error">{error}</p><button onClick={()=>{const blob=new Blob([JSON.stringify(useSimStore.getState().telemetry,null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='synova-state.json';a.click();URL.revokeObjectURL(a.href);}}>Export simulator snapshot</button></section></div>;}
export function App(){
  const user=useAuth(s=>s.user);const token=useAuth(s=>s.token);const t=useSimStore(s=>s.telemetry);const connected=useSimStore(s=>s.connected);const error=useSimStore(s=>s.error);const docked=useSimStore(s=>s.hmiDocked);const panel=useSimStore(s=>s.panelOpen);const command=useSimStore(s=>s.command);
  const [bottom,setBottom]=useState<'telemetry'|'protocols'>('telemetry');const [settings,setSettings]=useState(false);const [mobile,setMobile]=useState<'sim'|'tools'|'chat'>('sim');
  const workspace=useRef<HTMLElement>(null);
  useEffect(()=>{if(!token)return;const disconnect=connectTelemetry();void request('/visits',{app_version:APP_VERSION}).catch(()=>{});return disconnect;},[token]);
  useEffect(()=>{if(!token){useChat.getState().clear();useSimStore.setState({telemetry:null,samples:[],frames:[]});setSettings(false);}},[token]);
  // Drei projects the cabinet LCD into the DOM. Keep that entire scene out
  // of the signed-out document, including during registration and logout.
  if(!user || !token)return <SignIn/>;
  return <div className={`app mobile-${mobile}`}><header className="topbar"><div className="brand-lockup"><span className="brand-mark"><Icon name="bolt" size={23}/></span><div><strong>SYNOVA<span className="brand-thin"> LAB</span></strong><small className="brand-version">v{APP_VERSION}</small></div></div><span className="header-divider"/><span className="project-name">EnerSys Synova™ Sync <span className="tag">SiC · 15 kW</span></span>
      <div className="workspace-header-controls" role="group" aria-label="Simulator controls">
        <span className={`scene-status ${t?.led??'white'}`}><i/>{t?.stage.replaceAll('_',' ')??'CONNECTING'}</span>
        <div className="header-scene-actions">
          <button title="Reset camera" aria-label="Reset camera" onClick={()=>useSimStore.getState().setView({cameraKey:useSimStore.getState().cameraKey+1})}><Icon name="reset" size={16}/></button>
          <button title={panel?'Install honeycomb service panel':'Remove honeycomb service panel'} aria-label="Toggle service panel" aria-pressed={panel} className={panel?'active':''} onClick={()=>useSimStore.getState().setView({panelOpen:!panel})}><Icon name="panel" size={16}/></button>
          <button title={docked?'Move HMI to cabinet':'Dock HMI'} aria-label="Toggle HMI docking" aria-pressed={!docked} onClick={()=>useSimStore.getState().setView({hmiDocked:!docked})}><Icon name="grid" size={16}/></button>
        </div>
        <div className="speed-control" role="group" aria-label="Simulation speed"><span>SIM SPEED</span>{([1,10,60] as const).map(speed=><button key={speed} disabled={!connected} aria-pressed={t?.multiplier===speed} className={t?.multiplier===speed?'active':''} onClick={()=>void command({action:'speed',multiplier:speed})}>{speed}×</button>)}</div>
      </div>
      <div className="topbar-right"><span className="live-connection"><span className={`connection-dot ${connected?'online':''}`}/>{connected?'Live connection':'Disconnected'}</span><ThemeToggle/><button className="icon-button" aria-label="Assistant settings" title="Assistant settings" disabled={!user} onClick={()=>setSettings(true)}><Icon name="settings"/></button>{user&&<button className="user-button" title={`Sign out ${user.email}`} onClick={()=>{void request('/auth/logout',{}).catch(()=>{}).finally(()=>useAuth.getState().clearSession());}}><span>{user.fname?.[0]??user.email[0]}</span><Icon name="logout" size={16}/></button>}</div></header>
    <nav className="mobile-tabs"><button onClick={()=>setMobile('tools')}>Workbench</button><button onClick={()=>setMobile('sim')}>Simulator</button><button onClick={()=>setMobile('chat')}>Assistant</button></nav>
    <main className="workspace" ref={workspace}><ControlDeck/><section className="simulation-pane">
    <div className="scene"><ChargerModel/>
    {docked&&<div className="docked-hmi"><div className="dock-label"><span>CHARGER TOUCHSCREEN</span></div><TouchscreenHMI/></div>}
    <ModuleInspector/>
    <div className="scene-bottom"><span><Icon name="eye" size={14}/>Orbit · Zoom · Inspect</span><span>SiC TSC DAB topology</span></div></div>
    {error&&<div className="error-banner" role="alert"><Icon name="warning" size={15}/>{error}<button onClick={()=>useSimStore.setState({error:null})} aria-label="Dismiss error"><Icon name="close" size={14}/></button></div>}
    <div className="session-strip"><div><span>DC OUTPUT</span><strong>{t?.dc_kw.toFixed(2)??'0.00'} <small>kW</small></strong></div><div><span>AC INPUT</span><strong>{t?.ac_kw.toFixed(2)??'0.00'} <small>kW</small></strong></div><div><span>DELIVERED</span><strong>{t?.kwh.toFixed(3)??'0.000'} <small>kWh</small></strong></div><div><span>AVAILABLE</span><strong>{t?.max_dc_current.toFixed(0)??'300'} <small>A</small></strong></div><button className={t?.charging?'stop-charge':'primary'} disabled={!connected||t?.system_state===3||t?.complete} onClick={()=>void command({action:t?.charging?'stop':'start'})}><Icon name={t?.charging?'stop':'play'} size={16}/>{t?.charging?'Stop charge':'Start charge'}</button></div>
    <section className={`diagnostics ${bottom}`}><div className="diagnostic-tabs"><div><button className={bottom==='telemetry'?'active':''} onClick={()=>setBottom('telemetry')}><Icon name="chart" size={15}/>Live telemetry</button><button className={bottom==='protocols'?'active':''} onClick={()=>setBottom('protocols')}><Icon name="plug" size={15}/>Protocol inspector</button></div><span className="fine">{bottom==='telemetry'?'10 Hz · simulation time':'MODBUS TCP + CAN'}</span></div>{bottom==='telemetry'?<TelemetryCharts/>:<ProtocolPanel/>}</section>
    </section><PanelSplitter container={workspace}/><ChatPanel/></main><footer className="statusbar"><span><span className={`connection-dot ${connected?'online':''}`}/>{connected?'Physics engine online':'Physics engine disconnected'}<i/>dt 100 ms<i/>{t?.sim_time.toFixed(1)??'0.0'}s simulated</span><span>Educational model <i/>v{APP_VERSION}</span></footer>{settings&&<ModelSettings close={()=>setSettings(false)}/>}</div>;
}
function ModuleInspector(){
  const id=useSimStore(s=>s.selectedModule);
  const m=useSimStore(s=>s.telemetry?.modules.find(m=>m.id===id));
  if(!m)return null;
  return <div className="module-inspector">
    <div><strong>{m.status==='REMOVED'?'Empty bay':'Power module'} {m.id}</strong>
      <button aria-label="Close module inspector" onClick={()=>useSimStore.getState().setView({selectedModule:null})}><Icon name="close" size={14}/></button>
    </div>
    <p className={`module-state ${m.status.toLowerCase()}`}>{moduleStatus[m.status]}</p>
    {m.status==='REMOVED'?<p className="empty-bay">Insert a replacement, then start it to restore output.</p>:<dl>
      <div><dt>DC output</dt><dd>{m.output_kw.toFixed(2)} kW</dd></div>
      <div><dt>Temperature</dt><dd>{m.temp_c.toFixed(1)} °C</dd></div>
      <div><dt>Cooling fan</dt><dd>{m.fan_rpm.toFixed(0)} rpm</dd></div>
    </dl>}
    <ModuleActions module={m}/>
  </div>;
}
