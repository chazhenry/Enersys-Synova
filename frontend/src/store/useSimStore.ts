import {create} from 'zustand';
import {request, websocketUrl} from '../api/client';
import {useAuth} from './useAuth';
import type {CanFrame, SimCommand, Telemetry} from '../api/types';
export interface Sample {t:number; voltage:number; current:number; efficiency:number; heat:number}
interface State {
  telemetry:Telemetry|null; connected:boolean; error:string|null; samples:Sample[]; frames:CanFrame[];
  panelOpen:boolean; labels:boolean; hmiDocked:boolean; selectedModule:number|null; cameraKey:number;
  command:(cmd:SimCommand)=>Promise<void>; ingest:(t:Telemetry)=>void;
  setView:(v:Partial<Pick<State,'panelOpen'|'labels'|'hmiDocked'|'selectedModule'|'cameraKey'>>)=>void;
}
export const useSimStore=create<State>((set,get)=>({
  telemetry:null, connected:false,error:null,samples:[],frames:[],panelOpen:false,labels:false,hmiDocked:true,selectedModule:null,cameraKey:0,
  setView:v=>set(v.panelOpen===false?{...v,selectedModule:null}:v),
  ingest:t=>{
    // An HTTP action response and a WebSocket sample can arrive out of order.
    // Only a new session should close the cover or erase the chart history.
    const prev=get().telemetry;
    const reset=prev && (t.session_id!==prev.session_id || (!get().connected && t.tick<prev.tick));
    if(prev && get().connected && (t.session_id<prev.session_id ||
      (t.session_id===prev.session_id && (t.tick<prev.tick ||
        (t.tick===prev.tick && (t.events.at(-1)?.id??0)<(prev.events.at(-1)?.id??0))))))return;
    const last=get().samples.at(-1);
    const sample={t:t.sim_time,voltage:t.dc_voltage,current:t.dc_current,efficiency:t.efficiency_pct,heat:t.btu_hr};
    set({telemetry:t,...(reset?{panelOpen:false,selectedModule:null}:{}),samples:reset?[sample]:last?.t===t.sim_time?get().samples:[...get().samples,sample].slice(-240),
      frames:reset?t.can_frames:[...get().frames,...t.can_frames].slice(-60)});
  },
  command:async cmd=>{try{const t=await request<Telemetry>('/command',cmd);get().ingest(t);set({error:null});}catch(e){set({error:e instanceof Error?e.message:'Command failed.'});}},
}));
export function connectTelemetry():()=>void {
  let disposed=false;let timer:ReturnType<typeof setTimeout>;let socket:WebSocket|null=null;
  const connect=()=>{
    const token=useAuth.getState().token;if(!token || disposed)return;
    socket=new WebSocket(websocketUrl());
    socket.onopen=()=>socket?.send(JSON.stringify({token}));
    socket.onmessage=event=>{try{const t=JSON.parse(String(event.data)) as Telemetry;useSimStore.getState().ingest(t);useSimStore.setState({connected:true});}catch{/* ignore invalid frame */}};
    socket.onclose=event=>{useSimStore.setState({connected:false});if(event.code===4401){useAuth.getState().clearSession();return;}if(!disposed)timer=setTimeout(connect,1800);};
    socket.onerror=()=>socket?.close();
  };
  connect();
  return()=>{disposed=true;clearTimeout(timer);socket?.close();useSimStore.setState({connected:false});};
}
