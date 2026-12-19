import {useSimStore} from '../store/useSimStore';
import {Icon} from './Icons';
import {moduleStatus} from '../api/types';
export const ledColors:Record<string,string>={white:'#aebdcc',blue:'#5aa2f0',green:'#4fbf7a',amber:'#f5a623',red:'#ff6b5e'};
export function TouchscreenHMI({embedded=false}:{embedded?:boolean}){
  const t=useSimStore(s=>s.telemetry);const command=useSimStore(s=>s.command);if(!t)return <div className="hmi">Connecting to charger…</div>;
  const warning=t.events.filter(e=>['warning','danger'].includes(e.kind)&&!e.acknowledged).at(-1);
  return <section className={`hmi ${embedded?'hmi-embedded':''}`} style={{borderColor:ledColors[t.led]}} aria-label="Charger touchscreen">
    <div className="hmi-head"><strong>SYNOVA <small>SYNC</small></strong><span className={`status-text ${t.led}`}>{t.stage.replaceAll('_',' ')}</span></div>
    <div className="hmi-main"><div className="soc-ring" style={{background:`conic-gradient(${ledColors[t.led]} ${t.soc*3.6}deg,#263440 0)`}}><div><strong>{t.soc.toFixed(0)}<small>%</small></strong><span>STATE OF CHARGE</span></div></div><div className="hmi-readings"><p><strong>{t.dc_voltage.toFixed(1)}</strong><span>V DC</span></p><p><strong>{t.dc_current.toFixed(1)}</strong><span>AMPS</span></p><p><strong>{t.dc_kw.toFixed(2)}</strong><span>kW</span></p></div></div>
    <div className="hmi-energy"><span>{t.setup.voltage} V · {t.setup.chemistry}</span><strong>{t.kwh.toFixed(3)} <small>kWh delivered</small></strong></div>
    <div className="hmi-modules">{t.modules.map(m=><div key={m.id}><span>M{m.id} <i className={`module-state ${m.status.toLowerCase()}`}>{moduleStatus[m.status]}</i></span><div className="health-track"><b style={{width:`${m.status==='ONLINE'?100:0}%`,background:m.temp_c>65?'var(--warn)':'var(--good)'}}/></div></div>)}</div>
    {warning&&<p className="hmi-warning"><Icon name="warning" size={12}/>{warning.text}</p>}
    <div className="hmi-controls"><button className={t.charging?'':'primary'} disabled={t.system_state===3||t.complete} onClick={()=>void command({action:t.charging?'stop':'start'})}><Icon name={t.charging?'stop':'play'} size={14}/>{t.charging?'Stop':'Start'}</button><select aria-label="HMI charge profile" value={t.setup.chemistry} disabled={t.charging} onChange={e=>void command({action:'configure',setup:{...t.setup,chemistry:e.target.value}})}><option>Li-Ion</option><option>TPPL</option><option>Flooded Lead-Acid</option></select><button title="Acknowledge alarms" aria-label="Acknowledge alarms" onClick={()=>void command({action:'acknowledge'})}><Icon name="check" size={14}/></button></div>
  </section>;
}
