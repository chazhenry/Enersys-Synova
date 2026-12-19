import {create} from 'zustand';
import {request} from '../api/client';
import {moduleStatus, type ChatReply} from '../api/types';
import {useSimStore} from './useSimStore';
export interface Message {id:string;role:'user'|'assistant'|'error';content:string;replyId?:string;provider?:string;actions?:string[];errors?:string[]}
function prompts():string[]{try{const raw:unknown=JSON.parse(localStorage.getItem('synova.chat-prompts')??'[]');return Array.isArray(raw)?raw.filter((x):x is string=>typeof x==='string').slice(0,100):[];}catch{return [];}}
interface ChatState {messages:Message[];pending:boolean;prompts:string[];send:(text:string)=>Promise<void>;clear:()=>void}
export const useChat=create<ChatState>((set,get)=>({messages:[],pending:false,prompts:prompts(),clear:()=>set({messages:[]}),
  send:async raw=>{
    const text=raw.trim();if(!text||get().pending)return;
    const history=get().messages.filter(m=>m.role!=='error').map(m=>({role:m.role,content:m.content})).slice(-16);
    const next=[text,...get().prompts.filter(p=>p!==text)].slice(0,100);try{localStorage.setItem('synova.chat-prompts',JSON.stringify(next));}catch{/* optional */}
    set(s=>({pending:true,prompts:next,messages:[...s.messages,{id:crypto.randomUUID(),role:'user',content:text}]}));
    try{
      if(text.startsWith('/')){
        const [name,arg]=text.toLowerCase().split(/\s+/);let content='';const sim=useSimStore.getState();
        if(name==='/l'){sim.setView({labels:!sim.labels});content=`Part labels ${!sim.labels?'enabled':'hidden'}.`;}
        else if(name==='/panel'){sim.setView({panelOpen:!sim.panelOpen});content=`Service panel ${!sim.panelOpen?'opened':'closed'}.`;}
        else if(name==='/status'){const t=sim.telemetry;content=t?`${t.stage} · ${t.dc_voltage.toFixed(1)} V · ${t.dc_current.toFixed(1)} A · ${t.soc.toFixed(1)}% SoC. ${t.modules.map(m=>'M'+m.id+' '+moduleStatus[m.status]).join(' · ')}`:'Waiting for telemetry.';}
        else if(['/start','/stop','/reset','/speed'].includes(name??'')){
          if(name==='/speed'&&![1,10,60].includes(Number(arg)))throw new Error('Use /speed 1, /speed 10 or /speed 60.');
          await sim.command({action:name!.slice(1),...(name==='/speed'?{multiplier:Number(arg)}:{})});
          if(useSimStore.getState().error)throw new Error(useSimStore.getState().error!);
          content='Simulation command applied.';
        }else content='Commands: `/l` part labels · `/panel` service panel · `/start` · `/stop` · `/reset` · `/status` · `/speed 1|10|60`. You can also ask me to change the battery setup or inject a fault.';
        set(s=>({messages:[...s.messages,{id:crypto.randomUUID(),role:'assistant',content}]}));
      }else{
        const res=await request<ChatReply>('/chat',{message:text,history});
        useSimStore.getState().ingest(res.state);
        if(res.actions.some(a=>a.action==='insert'||a.status==='REMOVED'))useSimStore.getState().setView({panelOpen:true});
        for(const action of res.actions){if(action.action==='view'){const view:Record<string,boolean>={};if(typeof action.panel_open==='boolean')view.panelOpen=action.panel_open;if(typeof action.labels==='boolean')view.labels=action.labels;if(typeof action.hmi_docked==='boolean')view.hmiDocked=action.hmi_docked;useSimStore.getState().setView(view);}}
        set(s=>({messages:[...s.messages,{id:crypto.randomUUID(),role:'assistant',content:res.reply,replyId:res.reply_id,provider:res.provider,actions:res.actions.map(a=>a.action==='module'?`M${a.module_id} · ${moduleStatus[a.status as keyof typeof moduleStatus]}`:a.action==='insert'?`M${a.module_id} · Inserted`:a.action),errors:res.errors}]}));
      }
    }catch(e){set(s=>({messages:[...s.messages,{id:crypto.randomUUID(),role:'error',content:e instanceof Error?e.message:String(e)}]}));}
    finally{set({pending:false});}
  },
}));
