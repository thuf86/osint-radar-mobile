// Usa o modelo latino incluído no APK (o pacote original baixa pelo Google Play), aceita file:// e libera a memória do leitor.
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
replace('src/main/java/expo/modules/textextractor/ExpoTextExtractorModule.kt','promise.reject(CodedException("err", error))\n          }','promise.reject(CodedException("err", error))\n          }\n          .addOnCompleteListener { recognizer.close() }');
console.log('OCR: modelo incluído no APK e suporte a URI file://.');
