import {useEffect,useState} from 'react';
import {defaultSetup,moduleStatus,type Setup} from '../api/types';
import {ModuleActions} from './ModuleActions';
import {Properties} from './Properties';
import {useSimStore} from '../store/useSimStore';
import {Icon} from './Icons';
export function ControlDeck(){
  const [properties,setProperties]=useState(false);
  const t=useSimStore(s=>s.telemetry);const command=useSimStore(s=>s.command);const connected=useSimStore(s=>s.connected);const panel=useSimStore(s=>s.panelOpen);const labels=useSimStore(s=>s.labels);
  const [setup,setSetup]=useState<Setup>(defaultSetup);const [tab,setTab]=useState<'setup'|'faults'>('setup');
  const setupKey=JSON.stringify(t?.setup);
  useEffect(()=>{if(t)setSetup(t.setup);},[setupKey]); // Only remote setup changes replace a draft.
  const change=(p:Partial<Setup>)=>setSetup(s=>({...s,...p}));
  return <aside className="tools-panel"><div className="pane-title"><div><Icon name="tools"/><h2>Workbench</h2></div><span className="tag">CONTROLS</span></div>
    <div className="segmented"><button className={tab==='setup'?'active':''} onClick={()=>setTab('setup')}>Setup</button><button className={tab==='faults'?'active':''} onClick={()=>setTab('faults')}>Fault injection</button></div>
    <div className="tools-scroll"><fieldset disabled={!connected}>
    {tab==='setup'?<><details className="tool-section"><summary><h3><Icon name="battery"/>Battery pack</h3></summary><p className="muted">Configure the load before charging.</p><label>Nominal voltage<div className="voltage-options">{([24,36,48,80,96] as const).map(v=><button key={v} className={setup.voltage===v?'active':''} onClick={()=>change({voltage:v})} disabled={t?.charging}>{v}<small>V</small></button>)}</div></label>
      <label>Battery chemistry<select value={setup.chemistry} disabled={t?.charging} onChange={e=>change({chemistry:e.target.value as Setup['chemistry']})}><option>Li-Ion</option><option>TPPL</option><option>Flooded Lead-Acid</option></select></label>
      <label>Capacity <output>{setup.capacity_ah} Ah</output><input type="range" min="50" max="3000" step="50" disabled={t?.charging} value={setup.capacity_ah} onChange={e=>change({capacity_ah:+e.target.value})}/></label>
      <label>Starting charge <output>{setup.starting_soc}%</output><input type="range" min="0" max="100" value={setup.starting_soc} disabled={t?.charging} onChange={e=>change({starting_soc:+e.target.value})}/><div className="range-ends"><span>Empty</span><span>Full</span></div></label>
      <button className="apply-button" disabled={t?.charging} onClick={()=>void command({action:'configure',setup})}><Icon name="check" size={15}/>Apply battery setup</button>{t?.charging&&<p className="fine">Stop charging to change the battery.</p>}</details>
      <details className="tool-section"><summary><h3><Icon name="chip"/>Power bank</h3></summary><div className="row"><label>Modules<select value={setup.module_count} disabled={t?.charging} onChange={e=>change({module_count:+e.target.value})}>{[1,2,3].map(n=><option key={n} value={n}>{n} × {setup.module_kw} kW</option>)}</select></label><label>Rated DC amps<input type="number" min="10" max="600" disabled={t?.charging} value={setup.rated_current} onChange={e=>change({rated_current:+e.target.value})}/></label></div><button className="apply-button" disabled={t?.charging} onClick={()=>void command({action:'configure',setup})}><Icon name="check" size={15}/>Apply power bank setup</button>
      <div className="module-list">{t?.modules.map(m=><div className="module-item" key={m.id}>
        <button className="module-label" aria-label={`Inspect bay ${m.id}`} onClick={()=>useSimStore.getState().setView({selectedModule:m.id,panelOpen:true})}>
          <Icon name="chip"/><span>Module {m.id}<small>{m.status==='REMOVED'?'Empty bay':`${m.output_kw.toFixed(2)} kW · ${m.temp_c.toFixed(1)} °C`}</small></span>
          <span className={`module-state ${m.status.toLowerCase()}`}>{moduleStatus[m.status]}</span>
        </button>
        <ModuleActions module={m}/>
      </div>)}</div></details>
    </>:<details className="tool-section"><summary><h3><Icon name="warning"/>Fault injection</h3></summary><p className="muted">Observe protection and graceful derating.</p>{(['module_1','module_2','module_3','anti_arc','reverse_polarity','overtemp'] as const).map((fault,i)=>{const status=t?.modules[i]?.status;const installed=!fault.startsWith('module') || status==='ONLINE'||status==='FAULT';const active=fault.startsWith('module')?t?.modules[i]?.status==='FAULT':t?.faults[fault];return <button key={fault} disabled={!installed} className={`fault-button ${active?'injected':''}`} onClick={()=>void command({action:'fault',fault,enabled:!active})}><Icon name={fault.startsWith('module')?'chip':'warning'}/><span>{fault.startsWith('module')?`Module ${i+1} failure`:fault.replaceAll('_',' ')}</span><span className="toggle-pill">{active?'Clear':'Inject'}</span></button>;})}<button className="apply-button" onClick={()=>void command({action:'acknowledge'})}><Icon name="check"/>Acknowledge alarms</button><p className="fine">Module faults reduce available current without ending the session. Critical faults stop output and require a new start after clearing.</p></details>}
    <details className="tool-section"><summary><h3><Icon name="grid"/>Synova Sync</h3></summary><div className="sync-heading"><span>Peak shaving</span><button aria-pressed={(t?.grid_power_limit_kw??100)<100} className={(t?.grid_power_limit_kw??100)<100?'active':''} onClick={()=>void command({action:'limits',grid_power_limit_kw:(t?.grid_power_limit_kw??100)<100?100:8,facility_load_kw:0})}>{(t?.grid_power_limit_kw??100)<100?'Enabled':'Disabled'}</button></div>
    <label>Facility AC budget <output>{(t?.grid_power_limit_kw??100)>=100?'Unlimited':`${t?.grid_power_limit_kw.toFixed(1)} kW`}</output><input type="range" min="0" max="25" step=".5" value={Math.min(25,t?.grid_power_limit_kw??25)} onChange={e=>void command({action:'limits',grid_power_limit_kw:+e.target.value})}/></label>
    <label>Other facility load <output>{t?.facility_load_kw.toFixed(1)??'0.0'} kW</output><input type="range" min="0" max="25" step=".5" value={t?.facility_load_kw??0} onChange={e=>void command({action:'limits',facility_load_kw:+e.target.value})}/></label><p className="fine">Charger draw follows remaining AC headroom.</p></details>
    </fieldset><details className="tool-section"><summary><h3><Icon name="cube"/>Inspection tools</h3></summary>
      <div className="inspection-grid">
        <button className={panel?'active':''} aria-pressed={panel} onClick={()=>useSimStore.getState().setView({panelOpen:!panel})}><Icon name="panel"/>Service panel</button>
        <button className={labels?'active':''} aria-pressed={labels} onClick={()=>useSimStore.getState().setView({labels:!labels})}><Icon name="eye"/>Part labels</button>
        <button className="properties-button" aria-haspopup="dialog" onClick={()=>setProperties(true)}><Icon name="grid"/>Properties</button>
      </div><p className="fine">Drag to orbit · Scroll to zoom · Click a module to inspect</p>
    </details>
    {properties&&<Properties close={()=>setProperties(false)}/>}
    <button className="reset-button" disabled={!connected} onClick={()=>void command({action:'reset'})}><Icon name="reset" size={16}/>Reset charge session</button></div>
    <div className="tools-foot"><Icon name="plug" size={14}/>{t?.modules.filter(m=>m.status==='ONLINE').length??0} / {t?.setup.module_count??3} power modules available</div>
  </aside>;
}
