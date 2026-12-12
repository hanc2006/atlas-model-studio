import {createStore} from 'zustand/vanilla';
import {createContext,useContext,type Dispatch,type SetStateAction} from 'react';
import {useStore} from 'zustand';
import * as demo from './atlas';
export type DialogKind='recipes'|'editor'|'logs'|'settings'|'server'|'setup'|'export'|'progress'|'comfy'|null;
export type Job={title:string;ids:string[];modelId:string|null};
export type AtlasState={models:demo.Model[];assets:demo.Asset[];recipes:demo.Recipe[];pods:demo.Pod[];settings:demo.Settings;podId:string;dialog:DialogKind;menu:boolean;selected:string[];collapsed:boolean;view:string;notice:string;edit:demo.Recipe|null;remove:demo.Asset|null;job:Job|null};
export function createAtlasStore(){return createStore<AtlasState>(()=>({models:demo.models,assets:demo.assets,recipes:demo.recipes,pods:demo.pods,settings:demo.settings,podId:'pod4',dialog:null,menu:false,selected:[],collapsed:false,view:'grid',notice:'',edit:null,remove:null,job:null}));}
export type AtlasStore=ReturnType<typeof createAtlasStore>;
export const AtlasStoreContext=createContext<AtlasStore|null>(null);
export function useAtlasState<K extends keyof AtlasState>(key:K):[AtlasState[K],Dispatch<SetStateAction<AtlasState[K]>>]{const store=useContext(AtlasStoreContext);if(!store)throw Error('Atlas store provider is missing.');const value=useStore(store,state=>state[key]);const setter:Dispatch<SetStateAction<AtlasState[K]>>=next=>{const previous=store.getState()[key];const value=typeof next==='function'?(next as (v:AtlasState[K])=>AtlasState[K])(previous):next;store.setState({[key]:value} as Pick<AtlasState,K>)};return [value,setter];}
