import {useAuth} from '../store/useAuth';
export const API_BASE = (import.meta.env.VITE_API_BASE as string|undefined)?.replace(/\/$/,'') ?? '/api';
export async function request<T>(path:string, body?:unknown):Promise<T> {
  const token=useAuth.getState().token;
  const response=await fetch(`${API_BASE}${path}`,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
  if(!response.ok){
    if(response.status===401 && token) useAuth.getState().clearSession();
    const data=await response.json().catch(()=>({detail:'Request failed.'})) as {detail?:unknown};
    throw new Error(typeof data.detail==='string'?data.detail:JSON.stringify(data.detail ?? 'Request failed.'));
  }
  if(response.status===204) return undefined as T;
  return response.json() as Promise<T>;
}
export function websocketUrl():string {const url=new URL(`${API_BASE}/ws`,location.href);url.protocol=url.protocol==='https:'?'wss:':'ws:';return url.toString();}
