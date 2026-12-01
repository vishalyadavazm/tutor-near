"use client";

import { useEffect, useRef, useState } from "react";
import ImageCropDialog from "@/components/ui/ImageCropDialog";
import { validateCropSource, type ProfileImageTarget } from "@/lib/image-crop";

export default function useProfileImageCropper(onApply: (file: File, preview: string, target: ProfileImageTarget) => void) {
  const [pending, setPending] = useState<{ file: File; target: ProfileImageTarget } | null>(null);
  const [errors, setErrors] = useState({ photo: "", banner: "" });
  const [sources, setSources] = useState<Partial<Record<ProfileImageTarget, File>>>({});
  const previews = useRef<Partial<Record<ProfileImageTarget, string>>>({});

  useEffect(() => {
    const urls = previews.current;
    return () => { Object.values(urls).forEach((url) => { if (url) URL.revokeObjectURL(url); }); };
  }, []);

  function selectImage(file: File, target: ProfileImageTarget) {
    const error = validateCropSource(file);
    setErrors((current) => ({ ...current, [target]: error || "" }));
    if (!error) setPending({ file, target });
  }

  return {
    errors,
    selectImage,
    readjustImage: (target: ProfileImageTarget) => {
      const file = sources[target];
      if (file) setPending({ file, target });
    },
    editor: pending && <ImageCropDialog
      key={`${pending.target}-${pending.file.name}-${pending.file.lastModified}`}
      file={pending.file}
      target={pending.target}
      onCancel={() => setPending(null)}
      onApply={(file) => {
        const previous = previews.current[pending.target];
        const preview = URL.createObjectURL(file);
        previews.current[pending.target] = preview;
        setSources((current) => ({ ...current, [pending.target]: pending.file }));
        onApply(file, preview, pending.target);
        if (previous) URL.revokeObjectURL(previous);
        setPending(null);
      }}
    />,
  };
}
