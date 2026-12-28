// Ajustes nas dependências nativas, refeitos a cada instalação. Falha se o pacote mudar, em vez de seguir sem o ajuste.
const fs = require('node:fs'), path = require('node:path');
const modules = path.join(__dirname, '../node_modules');

function replace(file, old, next) {
  const p = path.join(modules, file), s = fs.readFileSync(p, 'utf8');
  if (s.includes(next)) return;
  if (!s.includes(old)) throw Error(`A dependência mudou: ${file}`);
  fs.writeFileSync(p, s.replace(old, next));
}

// OCR: modelo latino dentro do APK (o pacote original baixa pelo Google Play), aceita file:// e libera a memória do leitor.
const ocr = 'expo-text-extractor/android/';
const extractor = `${ocr}src/main/java/expo/modules/textextractor/ExpoTextExtractorModule.kt`;
replace(`${ocr}build.gradle`, 'com.google.android.gms:play-services-mlkit-text-recognition:19.0.1', 'com.google.mlkit:text-recognition:16.0.1');
replace(extractor, 'uriString.startsWith("content://")', 'uriString.startsWith("content://") || uriString.startsWith("file://")');
replace(extractor, 'promise.reject(CodedException("err", error))\n          }', 'promise.reject(CodedException("err", error))\n          }\n          .addOnCompleteListener { recognizer.close() }');

// Modelos locais: usa as bibliotecas prontas da própria versão (conferidas por SHA-256) em vez de compilar por horas.
const llama = 'llama.rn/android/';
replace(`${llama}gradle.properties`, 'rnllamaBuildFromSource=true', 'rnllamaBuildFromSource=false');
// Cada variante tem 16 MB. Ficam a genérica, a básica e as duas aceleradas dos celulares atuais; GPU e NPU são experimentais.
const keep = new Set(['librnllama.so', 'librnllama_v8.so', 'librnllama_v8_2_dotprod.so', 'librnllama_v8_2_dotprod_i8mm.so']);
const libs = path.join(modules, llama, 'src/main/jniLibs/arm64-v8a');
for (const name of keep) if (!fs.existsSync(path.join(libs, name))) throw Error(`Biblioteca de modelos ausente: ${name}. Rode node node_modules/llama.rn/install/download-native-artifacts.js`);
for (const name of fs.readdirSync(libs)) if (name.endsWith('.so') && !keep.has(name)) fs.rmSync(path.join(libs, name));
fs.rmSync(path.join(modules, 'llama.rn/bin'), { recursive: true, force: true });
console.log('Dependências nativas ajustadas: OCR no APK e modelos locais.');
