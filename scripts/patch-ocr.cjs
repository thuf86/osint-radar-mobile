// Pin a bundled Latin-script OCR model and fix file:// URIs from Expo ImageManipulator.
const fs=require('node:fs'),path=require('node:path');
const dir=path.join(__dirname,'../node_modules/expo-text-extractor/android');
function replace(file,old,newValue){
 const p=path.join(dir,file);const s=fs.readFileSync(p,'utf8');
 if(s.includes(newValue))return;
 if(!s.includes(old))throw Error('OCR dependency changed: '+file);
 fs.writeFileSync(p,s.replace(old,newValue));
}
replace('build.gradle',"com.google.android.gms:play-services-mlkit-text-recognition:19.0.1","com.google.mlkit:text-recognition:16.0.1");
replace('src/main/java/expo/modules/textextractor/ExpoTextExtractorModule.kt','uriString.startsWith("content://")','uriString.startsWith("content://") || uriString.startsWith("file://")');
console.log('OCR: modelo incluído no APK e suporte a URI file://.');
