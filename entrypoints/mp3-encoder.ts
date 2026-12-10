import { encodeMp3 } from '@/src/lib/mp3';

export default defineUnlistedScript(() => {
  (globalThis as { __igfEncodeMp3?: typeof encodeMp3 }).__igfEncodeMp3 = encodeMp3;
});
