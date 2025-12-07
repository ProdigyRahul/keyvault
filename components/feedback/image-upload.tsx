"use client";

import { useState, useCallback } from "react";
import { CldUploadWidget, CldImage } from "next-cloudinary";
import { ImagePlus, X, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface ImageUploadProps {
  value: string[];
  onChange: (urls: string[]) => void;
  maxImages?: number;
  disabled?: boolean;
}

interface CloudinaryResult {
  info: {
    secure_url: string;
    public_id: string;
  };
}

export function ImageUpload({
  value = [],
  onChange,
  maxImages = 5,
  disabled = false,
}: ImageUploadProps) {
  const [isUploading, setIsUploading] = useState(false);

  const onUpload = useCallback(
    (result: CloudinaryResult) => {
      if (value.length >= maxImages) {
        toast.error(`Maximum ${maxImages} images allowed`);
        return;
      }
      onChange([...value, result.info.secure_url]);
    },
    [value, onChange, maxImages]
  );

  const onRemove = useCallback(
    (urlToRemove: string) => {
      onChange(value.filter((url) => url !== urlToRemove));
    },
    [value, onChange]
  );

  return (
    <div className="space-y-4">
      {/* Image previews */}
      {value.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
          {value.map((url, index) => (
            <div
              key={url}
              className="relative aspect-video rounded-lg overflow-hidden border border-border bg-muted group"
            >
              <CldImage
                src={url}
                alt={`Upload ${index + 1}`}
                fill
                className="object-cover"
                sizes="(max-width: 640px) 50vw, (max-width: 768px) 33vw, 25vw"
              />
              <button
                type="button"
                onClick={() => onRemove(url)}
                disabled={disabled}
                className={cn(
                  "absolute top-2 right-2 p-1.5 rounded-full bg-destructive text-destructive-foreground",
                  "opacity-0 group-hover:opacity-100 transition-opacity",
                  "hover:bg-destructive/90 focus:opacity-100",
                  disabled && "cursor-not-allowed"
                )}
                aria-label="Remove image"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Upload button */}
      {value.length < maxImages && (
        <CldUploadWidget
          uploadPreset="keyvault_feedback"
          signatureEndpoint="/api/cloudinary/signature"
          options={{
            maxFiles: maxImages - value.length,
            maxFileSize: 5 * 1024 * 1024, // 5MB
            resourceType: "image",
            sources: ["local", "camera", "url"],
            clientAllowedFormats: ["png", "jpg", "jpeg", "gif", "webp"],
            multiple: true,
            folder: "keyvault/feedback",
          }}
          onSuccess={(result) => {
            setIsUploading(false);
            onUpload(result as CloudinaryResult);
          }}
          onError={(error) => {
            setIsUploading(false);
            console.error("Upload error:", error);
            toast.error("Failed to upload image. Please try again.");
          }}
          onOpen={() => setIsUploading(true)}
          onClose={() => setIsUploading(false)}
        >
          {({ open }) => (
            <Button
              type="button"
              variant="outline"
              onClick={() => open()}
              disabled={disabled || isUploading}
              className="w-full h-32 border-dashed"
            >
              {isUploading ? (
                <div className="flex flex-col items-center gap-2 text-muted-foreground">
                  <Loader2 className="h-8 w-8 animate-spin" />
                  <span className="text-sm">Uploading...</span>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-2 text-muted-foreground">
                  <ImagePlus className="h-8 w-8" />
                  <span className="text-sm">
                    Click to upload screenshots (max {maxImages - value.length})
                  </span>
                  <span className="text-xs">PNG, JPG, GIF up to 5MB</span>
                </div>
              )}
            </Button>
          )}
        </CldUploadWidget>
      )}

      {value.length >= maxImages && (
        <p className="text-sm text-muted-foreground text-center">
          Maximum {maxImages} images reached
        </p>
      )}
    </div>
  );
}
