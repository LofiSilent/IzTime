// Сжатие тяжёлых моделей без видимой потери качества (для слабых устройств).
//   node tools/optimize_glb.mjs <вход.glb> <выход.glb> [keep=Клип1,Клип2] [webp]
// Что делается:
//   • keep — оставить только перечисленные анимации (остальные клипы модели в истории не используются);
//   • resample — убрать ключевые кадры, которые и так получаются интерполяцией (движение не меняется);
//   • prune/dedup — выбросить неиспользуемые и повторяющиеся данные;
//   • webp — текстуры в WebP в том же разрешении (качество 88);
//   • meshopt — сжатие геометрии и анимаций (в браузере распаковывает MeshoptDecoder из three.js).
// Зависимости ставятся отдельно (не в проект): npm i @gltf-transform/core @gltf-transform/extensions
//   @gltf-transform/functions meshoptimizer sharp draco3dgltf
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { resample, prune, dedup, meshopt, textureCompress } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import draco3d from 'draco3dgltf';
import sharp from 'sharp';

const [, , src, out, ...opts] = process.argv;
const kv = Object.fromEntries(opts.filter((o) => o.includes('=')).map((o) => o.split('=')));
const keep = kv.keep ? new Set(kv.keep.split(',')) : null;

await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder,
  'draco3d.decoder': await draco3d.createDecoderModule(), 'draco3d.encoder': await draco3d.createEncoderModule(),
});
const doc = await io.read(src);
const root = doc.getRoot();
if (keep) {
  for (const a of root.listAnimations()) if (!keep.has(a.getName())) a.dispose();
  console.log('animations kept:', root.listAnimations().map((a) => a.getName()).join(', '));
}
const steps = [resample(), dedup(), prune()];
if (opts.includes('webp')) steps.push(textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 88 }));
steps.push(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await doc.transform(...steps);
await io.write(out, doc);
console.log('written', out);
