import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { uid } from './format';

// ============================================================
// GAMBAR di Supabase Storage (bucket privat "images").
// Di aplikasi, "id" gambar = PATH file di bucket:
//   project/<project_id>/<uuid>.jpg   (desain, pola, bahan; semua peran boleh lihat)
//   nota/<uuid>.jpg                    (foto nota uang; owner/admin saja)
//   logo/<uuid>.png                    (logo usaha)
// Gambar diunduh sekali, lalu disimpan di memori (cache) selama aplikasi terbuka.
// ============================================================

const BUCKET = 'images';
const cache = new Map<string, string>(); // path -> data URL
const pending = new Map<string, Promise<string | null>>();
const failedAt = new Map<string, number>();
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

export type ImgKind = 'project' | 'nota' | 'logo';
export const newImgPath = (kind: ImgKind, projectId?: string) =>
  kind === 'project' ? `project/${projectId}/${uid()}.jpg` : kind === 'nota' ? `nota/${uid()}.jpg` : `logo/${uid()}.png`;

// UUID di nama file dipakai sebagai id baris tabel project_images (supaya penyimpanan ulang tidak bikin data ganda)
export const imgRowId = (path: string) => /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.[a-z]+$/i.exec(path)?.[1] ?? null;

const toBlob = (dataUrl: string): Blob => {
  const [head, b64] = dataUrl.split(',');
  const mime = /data:(.*?);base64/.exec(head)?.[1] || 'image/jpeg';
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: mime });
};

const blobToDataUrl = (b: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = reject;
    r.readAsDataURL(b);
  });

export function fetchImg(path: string): Promise<string | null> {
  const hit = cache.get(path);
  if (hit) return Promise.resolve(hit);
  let p = pending.get(path);
  if (!p) {
    p = (async () => {
      try {
        const { data, error } = await supabase.storage.from(BUCKET).download(path);
        if (error || !data) throw error || new Error('kosong');
        const url = await blobToDataUrl(data);
        cache.set(path, url);
        notify();
        return url;
      } catch {
        failedAt.set(path, Date.now());
        return null;
      } finally {
        pending.delete(path);
      }
    })();
    pending.set(path, p);
  }
  return p;
}

// Versi sinkron: langsung mengembalikan gambar jika sudah ada di cache; jika belum, mulai mengunduh di belakang layar.
export function loadImg(path?: string | null): string | null {
  if (!path) return null;
  const hit = cache.get(path);
  if (hit) return hit;
  if (!pending.has(path) && (failedAt.get(path) ?? 0) < Date.now() - 20000) void fetchImg(path);
  return null;
}

// Hook untuk komponen: otomatis tampil ulang saat gambar selesai diunduh
export function useImg(path?: string | null): string | null {
  const [, tick] = useState(0);
  useEffect(() => {
    const l = () => tick((n) => n + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  return loadImg(path);
}

// Unggah ke Storage. true = berhasil.
// upsert: timpa jika path sudah ada (dipakai Pulihkan Backup). silent: jangan tampilkan alert jika gagal.
export async function uploadImg(path: string, dataUrl: string, opts: { upsert?: boolean; silent?: boolean } = {}): Promise<boolean> {
  const blob = toBlob(dataUrl);
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: blob.type, upsert: !!opts.upsert });
  if (error) {
    if (!opts.silent) alert('Gambar gagal diunggah: ' + error.message);
    return false;
  }
  cache.set(path, dataUrl);
  notify();
  return true;
}

export function delImg(path: string) {
  cache.delete(path);
  void supabase.storage.from(BUCKET).remove([path]);
}

export function clearImgCache() {
  cache.clear();
  failedAt.clear();
}

export function compressImage(file: File, max = 900, quality = 0.65): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL('image/jpeg', quality));
      };
      img.onerror = reject;
      img.src = reader.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// Logo: tetap PNG (transparan tetap transparan), maksimal 480px agar ringan.
export function compressLogo(file: File, max = 480): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL('image/png'));
      };
      img.onerror = reject;
      img.src = reader.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
