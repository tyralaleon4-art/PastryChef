// Drawing a decoded photo respects EXIF orientation and strips camera metadata.
export async function preparePhoto(file: File, invoice = false) {
  if (file.size > 25 * 1024 * 1024) throw new Error("size");
  if (!/^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type))
    throw new Error("format");
  const image = new Image();
  image.src = URL.createObjectURL(file);
  try {
    await image.decode();
    const scale = Math.min(
      1,
      (invoice ? 2400 : 2000) /
        Math.max(image.naturalWidth, image.naturalHeight),
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(image.naturalWidth * scale);
    canvas.height = Math.round(image.naturalHeight * scale);
    const ctx = canvas.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    for (const quality of [invoice ? 0.9 : 0.83, 0.74, 0.62]) {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", quality),
      );
      if (blob && blob.size <= 3 * 1024 * 1024) return blob;
    }
    throw new Error("size");
  } finally {
    URL.revokeObjectURL(image.src);
  }
}
