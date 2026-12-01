export type ProfileImageTarget = "photo" | "banner";

export const PROFILE_IMAGE_SETTINGS = {
  photo: { title: "Adjust profile photo", width: 512, height: 512, maxBytes: 1024 * 1024 },
  banner: { title: "Adjust cover photo", width: 1600, height: 400, maxBytes: 2 * 1024 * 1024 },
} as const;

/** Source rectangle in original-image pixels, shared by the preview and export. */
export function imageCropRect(
  imageWidth: number, imageHeight: number, aspect: number, zoom: number, panX: number, panY: number,
) {
  if (imageWidth <= 0 || imageHeight <= 0 || aspect <= 0) throw new Error("Invalid image dimensions.");
  const boundedZoom = Math.max(1, zoom);
  const width = Math.min(imageWidth, imageHeight * aspect) / boundedZoom;
  const height = width / aspect;
  const clampPan = (value: number) => Math.max(-1, Math.min(1, value));
  return {
    x: (imageWidth - width) * (1 - clampPan(panX)) / 2,
    y: (imageHeight - height) * (1 - clampPan(panY)) / 2,
    width,
    height,
  };
}

export function validateCropSource(file: Pick<File, "type" | "size">): string | null {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return "Choose a JPG, PNG, or WebP image.";
  if (file.size > 20 * 1024 * 1024) return "Choose an image smaller than 20 MB.";
  return null;
}

export async function exportCroppedImage(canvas: HTMLCanvasElement, target: ProfileImageTarget): Promise<File> {
  const { maxBytes } = PROFILE_IMAGE_SETTINGS[target];
  for (const quality of [0.92, 0.8, 0.65, 0.5]) {
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((value) => value ? resolve(value) : reject(new Error("Unable to prepare this image.")), "image/jpeg", quality);
    });
    if (blob.size <= maxBytes) return new File([blob], `${target}-${Date.now()}.jpg`, { type: "image/jpeg" });
  }
  throw new Error("This image is too large after cropping. Try another image.");
}
