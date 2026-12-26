import { extractTextFromImage,isSupported } from 'expo-text-extractor';
export async function localOCR(uri:string){if(!isSupported)throw Error('OCR_UNAVAILABLE');return (await extractTextFromImage(uri)).join('\n');}
