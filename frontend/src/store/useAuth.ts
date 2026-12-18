import {create} from 'zustand';
import type {Session, User} from '../api/types';
export const useAuth = create<{user: User|null; token: string|null; expiresAt: number; setSession:(s:Session)=>void; clearSession:()=>void}>((set)=>({
  user:null, token:null, expiresAt:0,
  setSession:s=>{try{localStorage.setItem('synova.email',s.user.email);}catch{/* storage optional */}set(s);},
  clearSession:()=>set({user:null,token:null,expiresAt:0}),
}));
