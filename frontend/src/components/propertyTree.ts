const descriptions:Record<string,string>={
  session_id:'Session number since the simulator started.',
  tick:'Physics steps since the last reset.',
  sim_time:'Simulated time since reset (s).',
  dt:'Simulated seconds per physics step.',
  multiplier:'Simulation speed relative to real time.',
  setup:'Battery and charger configuration.',
  'setup.voltage':'Nominal battery voltage (V).',
  'setup.capacity_ah':'Rated battery capacity (Ah).',
  'setup.chemistry':'Battery chemistry and charge profile.',
  'setup.starting_soc':'Initial state of charge (%).',
  'setup.module_count':'Configured power module count.',
  'setup.module_kw':'Maximum DC output per module (kW).',
  'setup.rated_current':'Current limit with every module online (A).',
  'setup.ambient_c':'Surrounding air temperature (°C).',
  modules:'Power modules in bay order.',
  'modules[].id':'Bay number, starting at 1.',
  'modules[].status':'Online, stopped (OFFLINE), faulted or removed.',
  'modules[].temp_c':'Module temperature (°C).',
  'modules[].output_kw':'Module contribution to DC output (kW).',
  'modules[].fan_rpm':'Cooling fan speed (rpm).',
  charging:'Whether a charge session is active.',
  complete:'Whether the battery has finished charging.',
  stage:'Current charge phase or operating state.',
  system_state:'0 idle · 1 charging · 2 derated · 3 fault.',
  led:'Current cabinet indicator color.',
  critical:'A protection trip or no online modules blocks output.',
  cv_voltage:'Constant-voltage target for this profile (V).',
  effective_ac_limit_kw:'AC ceiling after facility and PLC limits (kW).',
  event_id:'Sequence number for the next event.',
  soc:'Current battery state of charge (%).',
  v_oc:'Estimated battery open-circuit voltage (V).',
  r_int:'Estimated battery internal resistance (Ω).',
  dc_voltage:'DC output voltage (V).',
  dc_current:'Current supplied to the battery (A).',
  dc_kw:'DC power delivered to the battery (kW).',
  ac_kw:'Charger input power from the grid (kW).',
  kwh:'DC energy delivered this session (kWh).',
  ac_kwh:'AC energy consumed this session (kWh).',
  heat_w:'Power lost as heat (W).',
  btu_hr:'Heat dissipation rate (BTU/hr).',
  efficiency_pct:'DC output as a percentage of AC input.',
  charge_seconds:'Simulated time spent charging (s).',
  max_dc_current:'Current ceiling for the online modules (A).',
  available_kw:'Combined rating of online modules (kW).',
  grid_power_limit_kw:'Total facility power budget (kW).',
  facility_load_kw:'Facility demand excluding this charger (kW).',
  plc_power_limit_w:'PLC power cap (W). Null releases the override.',
  fault_mask:'Active fault bits in Modbus register 40006.',
  faults:'Latched system protection trips.',
  'faults.anti_arc':'Anti-arc protection tripped.',
  'faults.reverse_polarity':'Battery polarity reversed.',
  'faults.overtemp':'Thermal protection tripped.',
  registers:'Modbus holding registers 40001–40010.',
  can_frames:'Simulated CAN broadcasts for this tick.',
  'can_frames[].id':'CAN message identifier in hexadecimal.',
  'can_frames[].dlc':'Payload length in bytes.',
  'can_frames[].data':'Hexadecimal payload, least significant byte first.',
  'can_frames[].t':'Simulated transmission time (s).',
  events:'Most recent simulator events, up to 80.',
  'events[].id':'Event sequence number.',
  'events[].t':'Simulated time of the event (s).',
  'events[].kind':'Event severity or category.',
  'events[].text':'Message recorded in the event log.',
  'events[].acknowledged':'Whether an operator acknowledged this event.'
};
const registers=['System state','DC voltage × 10','DC current × 10','AC power (W)','State of charge (%)','Fault bits','Reserved','Reserved','Reserved','PLC limit (W), 65535 releases'];
function describe(path:string){
  const item=/^(modules|registers|events|can_frames)\[(\d+)\]$/.exec(path);
  if(item){
    const i=Number(item[2]);
    if(item[1]==='registers')return `${40001+i} · ${registers[i]??'Holding register'}`;
    if(item[1]==='modules')return `Power module in bay ${i+1}.`;
    return item[1]==='events'?`Log entry ${i+1}.`:`CAN frame ${i+1}.`;
  }
  return descriptions[path.replace(/\[\d+\]/g,'[]')]??path.replaceAll('_',' ');
}

export type Sort={column:'key'|'value';direction:'ascending'|'descending'};
export type PropertyNode={
  key:string;path:string;description:string;value:string;kind:string;
  numericValue?:number;
  children:PropertyNode[];
};
const compare=new Intl.Collator('en',{numeric:true,sensitivity:'base'});
const displayNumber=new Intl.NumberFormat('en-US',{maximumFractionDigits:3,useGrouping:false});

// Sort siblings only. Array indices always refer to the original JSON snapshot.
export function buildTree(data:object,sort:Sort|null,query:string,parent=''):PropertyNode[]{
  const rows:PropertyNode[]=[];
  for(const [name,raw] of Object.entries(data)){
    const key=Array.isArray(data)?`[${name}]`:name;
    const path=Array.isArray(data)?parent+key:parent?`${parent}.${key}`:key;
    const branch=raw!==null&&typeof raw==='object';
    const description=describe(path);
    const value=Array.isArray(raw)?`[${raw.length}]`:branch?`{${Object.keys(raw).length}}`:
      typeof raw==='number'?displayNumber.format(raw):raw===''?'""':String(raw);
    const match=!query||[path,value,description].some(s=>s.toLowerCase().includes(query));
    const children=branch?buildTree(raw,sort,match?'':query,path):[];
    if(match||children.length)rows.push({key,path,value,description,kind:branch?'branch':raw===null?'empty':typeof raw,
      ...(typeof raw==='number'?{numericValue:raw}:{}),children});
  }
  if(sort)rows.sort((a,b)=>{
    const delta=sort.column==='value'&&a.numericValue!==undefined&&b.numericValue!==undefined
      ?a.numericValue-b.numericValue:compare.compare(a[sort.column],b[sort.column]);
    return sort.direction==='ascending'?delta:-delta;
  });
  return rows;
}
