import * as ImagePicker from 'expo-image-picker';
import { Camera, Images } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Image, View } from 'react-native';
import { AnalysisForm } from '@/components/AnalysisForm';
import { Button } from '@/components/Button';
import { Radar } from '@/components/Radar';
import { Txt } from '@/components/Txt';
import { useAnalysis } from '@/hooks/queries';
import { useT } from '@/i18n';
import { Checkbox } from '@/components/Checkbox';
import { useSettings } from '@/store/settings';
import { prepareImage } from '@/services/image';
import { discardTempFile } from '@/services/temp-files';
import { toast } from '@/store/toast';

const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1, exif: false };

export default function ImageScreen() {
  const t = useT();
  const analysis = useAnalysis();
  const pt=useSettings(s=>s.lang==='pt');
  const [cloud,setCloud]=useState(false);
  const [uri, setUri] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);
  // Remove a cópia temporária ao trocar de imagem e ao sair da tela.
  useEffect(() => () => { if (uri) discardTempFile(uri); }, [uri]);

  const pick = async (source: 'camera' | 'gallery') => {
    try {
      if (source === 'camera' && !(await ImagePicker.requestCameraPermissionsAsync()).granted) {
        return toast(t.image.cameraDenied, 'error');
      }
      const picked = await (source === 'camera' ? ImagePicker.launchCameraAsync(options) : ImagePicker.launchImageLibraryAsync(options));
      const asset = picked.assets?.[0];
      if (!asset) return;
      setOpening(true);
      const prepared = await prepareImage(asset.uri, asset.width, asset.height);
      discardTempFile(asset.uri);
      setCloud(false);
      setUri(prepared);
    } catch {
      toast(t.image.failed, 'error');
    } finally {
      setOpening(false);
    }
  };

  return (
    <AnalysisForm
      kind="image" submitLabel={t.image.submit} note={pt?'OCR local por padrão. A opção Cloud Vision envia a imagem ao Google; use somente documentos autorizados, sem dados sensíveis.':'Local OCR by default. Cloud Vision sends the image to Google; use only authorized non-sensitive documents.'} busy={analysis.isPending} disabled={!uri || opening}
      onSubmit={async (opts) => {
        if (!uri) return;
        try {
          analysis.mutate({ input: { kind: 'image', uri, cloud }, options: opts });
        } catch {
          toast(t.image.failed, 'error');
        }
      }}
    >
      <View className="h-64 items-center justify-center gap-4 overflow-hidden rounded-2xl bg-surface">
        {uri ? (
          <Image source={{ uri }} resizeMode="contain" accessibilityLabel={t.image.selected} style={{ width: '100%', height: '100%' }} />
        ) : (
          <>
            <Radar size={104} active={opening} blips={false} />
            <Txt tone="muted" className="px-6 text-center">{t.image.empty}</Txt>
          </>
        )}
      </View>
      <View className="flex-row gap-2.5">
        <Button className="flex-1 px-3" variant="secondary" icon={Camera} label={t.image.camera} disabled={opening} onPress={() => void pick('camera')} />
        <Button className="flex-1 px-3" variant="secondary" icon={Images} label={t.image.gallery} disabled={opening} onPress={() => void pick('gallery')} />
      </View>
      <Checkbox checked={cloud} onChange={setCloud} label={pt?'Autorizar envio deste documento não sensível ao Cloud Vision':'Authorize sending this non-sensitive document to Cloud Vision'} />
    </AnalysisForm>
  );
}
