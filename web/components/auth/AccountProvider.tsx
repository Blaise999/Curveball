"use client";
import {createContext,useContext,type ReactNode} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
export type AccountState={authenticated:boolean;account:{id:string;email:string;name:string;wallet:string|null}|null;address:string|null;providers:{google:boolean;github:boolean;email:boolean}};
export async function authApi<T=any>(action:string,body?:unknown):Promise<T> {
 const res=await fetch('/api/auth/'+action,{method:body===undefined?'GET':'POST',headers:body===undefined?{}:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),credentials:'same-origin',cache:'no-store'});
 const data=await res.json();if(!res.ok) throw new Error(data.error || 'Request failed');return data;
}
const Context=createContext<{state:AccountState|undefined;loading:boolean;error:string;refresh:()=>Promise<void>}>({state:undefined,loading:true,error:'',refresh:async()=>{}});
export const useIdentity=()=>useContext(Context);
export function AccountProvider({children}:{children:ReactNode}) {
 const qc=useQueryClient();
 const q=useQuery({queryKey:['account-session'],queryFn:()=>authApi<AccountState>('me'),retry:false,refetchInterval:false,staleTime:30000});
 async function refresh(){await qc.invalidateQueries({queryKey:['account-session']});await qc.invalidateQueries({queryKey:['social-session']});}
 return <Context.Provider value={{state:q.data,loading:q.isPending,error:q.error?.message || '',refresh}}>{children}</Context.Provider>;
}
