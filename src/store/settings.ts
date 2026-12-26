import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { Purpose } from '../services/types';
export type Lang = 'pt' | 'en';
export type ThemeChoice = 'dark' | 'light' | 'system';
interface SettingsState {
  hydrated:boolean; lang:Lang; theme:ThemeChoice; biometricLock:boolean; acceptedTerms:string|null; purpose:Purpose|null;
  persistHistory:boolean; fastModel:string; deepModel:string; fallbackModel:string; analysisCount:number;
  set:(patch:Partial<Omit<SettingsState,'set'|'hydrated'>>)=>void;
}
export const useSettings=create<SettingsState>()(persist(set=>({hydrated:false,lang:'pt',theme:'dark',biometricLock:false,acceptedTerms:null,purpose:null,persistHistory:false,fastModel:'gemini-2.5-flash',deepModel:'gemini-2.5-flash',fallbackModel:'gemini-3.1-flash-lite',analysisCount:0,set:patch=>set(patch)}),{
 name:'radar-mobile-settings-v1',storage:createJSONStorage(()=>AsyncStorage),partialize:({hydrated,set,...rest})=>rest,onRehydrateStorage:()=>()=>{useSettings.setState({hydrated:true,...(Platform.OS==='web'?{biometricLock:false,persistHistory:false}:{})});}
}));
