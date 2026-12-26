import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { DEFAULT_FALLBACK, DEFAULT_MODEL } from '../services/providers';
import type { Purpose } from '../services/types';
export type Lang = 'pt' | 'en';
export type ThemeChoice = 'dark' | 'light' | 'system';
interface SettingsState {
  hydrated:boolean; lang:Lang; theme:ThemeChoice; biometricLock:boolean; acceptedTerms:string|null; purposes:Purpose[];
  persistHistory:boolean; fastModel:string; deepModel:string; fallbackModel:string; analysisCount:number;
  set:(patch:Partial<Omit<SettingsState,'set'|'hydrated'>>)=>void;
}
export const useSettings=create<SettingsState>()(persist(set=>({hydrated:false,lang:'pt',theme:'dark',biometricLock:false,acceptedTerms:null,purposes:[],persistHistory:false,fastModel:DEFAULT_MODEL,deepModel:DEFAULT_MODEL,fallbackModel:DEFAULT_FALLBACK,analysisCount:0,set:patch=>set(patch)}),{
 name:'radar-mobile-settings-v1',version:1,
 // A primeira compilação guardava uma finalidade só.
 migrate:(saved)=>{const {purpose,...rest}=saved as SettingsState&{purpose?:Purpose|null};return {...rest,purposes:rest.purposes??(purpose?[purpose]:[])};},
 storage:createJSONStorage(()=>AsyncStorage),partialize:({hydrated,set,...rest})=>rest,onRehydrateStorage:()=>()=>{useSettings.setState({hydrated:true,...(Platform.OS==='web'?{biometricLock:false,persistHistory:false}:{})});}
}));
