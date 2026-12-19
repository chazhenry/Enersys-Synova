import {useEffect, useRef, useState} from 'react';
import type {Telemetry} from '../api/types';
import {useSimStore} from '../store/useSimStore';
import {Icon} from './Icons';
import {buildTree,type PropertyNode,type Sort} from './propertyTree';

function exportSnapshot(data:Telemetry){
  const file=new Blob([JSON.stringify(data,null,2)+'\n'],{type:'application/json'});
  const link=document.createElement('a');
  link.href=URL.createObjectURL(file);
  link.download=`synova-session-${data.session_id}-tick-${data.tick}.json`;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),1000);
}

export function Properties({close}:{close:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null);
  const list=useRef<HTMLDivElement>(null);
  const [query,setQuery]=useState('');
  const [sort,setSort]=useState<Sort|null>(null);
  const [defaultOpen,setDefaultOpen]=useState(false);
  const [overrides,setOverrides]=useState<Record<string,boolean>>({setup:true});
  const [filterClosed,setFilterClosed]=useState<Record<string,boolean>>({});
  const [frozen,setFrozen]=useState<Telemetry|null>(null);
  const data=useSimStore(s=>frozen??s.telemetry);
  const connected=useSimStore(s=>s.connected);
  useEffect(()=>{
    const element=dialog.current!;
    element.showModal();
    return ()=>element.close();
  },[]);
  const filter=query.trim().toLowerCase();
  const matches=data?buildTree(data,sort,filter):[];
  const visible:{node:PropertyNode;depth:number;open:boolean}[]=[];
  function visit(nodes:PropertyNode[],depth=0){
    for(const node of nodes){
      const open=filter?!filterClosed[node.path]:overrides[node.path]??defaultOpen;
      visible.push({node,depth,open});
      if(open&&node.children.length)visit(node.children,depth+1);
    }
  }
  visit(matches);
  function toggle(path:string,open:boolean){
    if(filter)setFilterClosed(s=>({...s,[path]:open}));
    else setOverrides(s=>({...s,[path]:!open}));
  }
  function expandAll(open:boolean){
    setDefaultOpen(open);
    setOverrides({});
    if(filter)setFilterClosed(open?{}:Object.fromEntries(matches.map(n=>[n.path,true])));
  }
  function sortHeader(column:Sort['column'],label:string){
    const direction=sort?.column===column?sort.direction:'none';
    return <th scope="col" aria-sort={direction}><button onClick={()=>{
      setSort({column,direction:direction==='ascending'?'descending':'ascending'});
      list.current?.scrollTo(0,0);
    }}>{label} <span aria-hidden="true">{direction==='ascending'?'↑':direction==='descending'?'↓':'↕'}</span></button></th>;
  }
  return <dialog ref={dialog} className="properties" aria-labelledby="properties-title"
    onCancel={close} onClick={e=>{if(e.target===e.currentTarget)close();}}>
    <section>
      <header className="pane-title">
        <div><Icon name="grid"/><h2 id="properties-title">Properties</h2></div>
        <button aria-label="Close properties" onClick={close}><Icon name="close"/></button>
      </header>
      <div className="properties-search">
        <input type="search" aria-label="Filter properties" placeholder="Find a key, value or description" value={query}
          onChange={e=>{setQuery(e.target.value);setFilterClosed({});list.current?.scrollTo(0,0);}}/>
        <button disabled={!data} aria-pressed={!!frozen} onClick={()=>setFrozen(frozen?null:data)}
          title="Freeze only this view. The simulation keeps running.">{frozen?'Resume live':'Freeze values'}</button>
        <button className="primary" disabled={!data} title="Download the entire snapshot, including hidden properties"
          onClick={()=>data&&exportSnapshot(data)}><Icon name="insert" size={14}/>Export to JSON</button>
      </div>
      <div className="tree-controls">
        <button onClick={()=>expandAll(true)}>Expand all</button>
        <button onClick={()=>expandAll(false)}>Collapse all</button>
        {sort&&<button onClick={()=>setSort(null)}>Reset sort</button>}
      </div>
      <div className="properties-list" ref={list}>
        <table aria-label="Simulation properties">
          <thead><tr>{sortHeader('key','Key')}{sortHeader('value','Value')}<th scope="col">Description</th></tr></thead>
          <tbody>{visible.map(({node,depth,open})=><tr key={node.path} className={node.children.length?'tree-group':''}>
            <th scope="row" title={node.path}>
              <div style={{paddingLeft:depth*17}}>
                {node.children.length?<button aria-expanded={open} aria-label={`${open?'Collapse':'Expand'} ${node.path}`}
                  onClick={()=>toggle(node.path,open)}><Icon name="chevron" size={14}/>{node.key}</button>:<span>{node.key}</span>}
              </div>
            </th>
            <td className={node.kind}>{node.value}</td><td className="property-description">{node.description}</td>
          </tr>)}</tbody>
        </table>
        {!matches.length&&<p>{data?'No matching properties.':'Waiting for simulator data…'}</p>}
      </div>
      <footer><span>{frozen?'Frozen view':connected?'Live':'Disconnected'} · Tick {data?.tick??'—'}</span>
        <span>{visible.length} visible {visible.length===1?'row':'rows'}</span></footer>
    </section>
  </dialog>;
}
