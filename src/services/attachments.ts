import { saveFile } from './storage';
import { uid } from './actions/common';

const MAX = 700 * 1024; // localStorage is only ~5 MB in total
const read = (blob: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.onerror = no; r.readAsDataURL(blob); });

/** Stores a photo (compressed) or a small PDF and returns its id. */
export async function storeAttachment(file: File) {
  let data: string;
  if (file.type.startsWith('image/')) {
    const img = await createImageBitmap(file);
    const scale = Math.min(1, 1200 / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = img.width * scale; c.height = img.height * scale;
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    data = c.toDataURL('image/jpeg', 0.72);
  } else if (file.type === 'application/pdf') {
    if (file.size > MAX) throw new Error('PDF is too large for the demo. Use a file under 700 KB, or a photo.');
    data = await read(file);
  } else throw new Error('Upload a photo or a PDF.');
  const id = uid();
  saveFile(id, data);
  return { fileId: id, fileName: file.name };
}
