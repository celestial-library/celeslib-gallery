/**
 * Utility kompresi & konversi gambar berbasis HTML5 Canvas API untuk sisi client.
 * Memangkas beban transfer jaringan, mengonversi otomatis ke WebP,
 * dan mempertahankan rasio aspek secara proporsional.
 */

export interface CompressImageOptions {
  maxWidth?: number;
  maxHeight?: number;
  quality?: number; // 0.1 to 1.0 (default: 0.82)
  targetType?: string; // default: 'image/webp'
}

export async function compressImage(
  file: File,
  options: CompressImageOptions = {}
): Promise<File> {
  const {
    maxWidth,
    maxHeight,
    quality = 0.82,
    targetType = 'image/webp',
  } = options;

  // Jika file bukan gambar, kembalikan apa adanya
  if (!file.type.startsWith('image/')) {
    return file;
  }

  return new Promise<File>((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);

      let { width, height } = img;

      // Hitung dimensi proporsional tanpa distorsi (downscaling only)
      if (maxWidth && width > maxWidth) {
        height = Math.round((height * maxWidth) / width);
        width = maxWidth;
      }

      if (maxHeight && height > maxHeight) {
        width = Math.round((width * maxHeight) / height);
        height = maxHeight;
      }

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, width);
      canvas.height = Math.max(1, height);

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        // Fallback jika konteks canvas gagal dibuat
        resolve(file);
        return;
      }

      // Kualitas rendering tinggi untuk downscaling
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, width, height);

      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve(file);
            return;
          }

          // Ganti ekstensi nama file dengan .webp jika target adalah webp
          const extension = targetType === 'image/webp' ? '.webp' : '.jpg';
          const baseName = file.name.replace(/\.[^/.]+$/, '');
          const newFileName = `${baseName}${extension}`;

          const compressedFile = new File([blob], newFileName, {
            type: blob.type || targetType,
            lastModified: Date.now(),
          });

          resolve(compressedFile);
        },
        targetType,
        quality
      );
    };

    img.onerror = (err) => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error(`Gagal memuat gambar untuk kompresi: ${err}`));
    };

    img.src = objectUrl;
  });
}
