"use client";

import { X, ImageIcon } from "lucide-react";
import { useState, useRef } from "react";

interface DiagramUploaderProps {
  onInsert?: (snippet: string) => void;
  label?: string;
  compact?: boolean;
}

export function DiagramUploader({ onInsert, label = "Upload Diagram", compact = false }: DiagramUploaderProps) {
  const [preview, setPreview] = useState<string | null>(null);
  const [diagramName, setDiagramName] = useState("Diagram");
  const [fileSize, setFileSize] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Resize and optimize image on client canvas
  const processImageFile = (file: File) => {
    if (!file.type.startsWith("image/")) {
      alert("Please select a valid image file (PNG, JPG, WebP, SVG).");
      return;
    }

    setIsProcessing(true);
    const cleanName = file.name.replace(/\.[^/.]+$/, "").replace(/[-_]/g, " ");
    setDiagramName(cleanName || "Diagram");

    const reader = new FileReader();
    reader.onload = (e) => {
      const result = e.target?.result as string;

      // For SVG, keep as is
      if (file.type === "image/svg+xml") {
        setPreview(result);
        setFileSize(`${Math.round(file.size / 1024)} KB`);
        setIsProcessing(false);
        return;
      }

      // For raster images (PNG, JPG, etc.), compress to max 900px width
      const img = new Image();
      img.onload = () => {
        const maxWidth = 900;
        const maxHeight = 700;
        let width = img.width;
        let height = img.height;

        if (width > maxWidth || height > maxHeight) {
          const ratio = Math.min(maxWidth / width, maxHeight / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");

        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          // Convert to WebP if supported, fallback to JPEG
          const optimizedDataUrl = canvas.toDataURL("image/webp", 0.88);
          setPreview(optimizedDataUrl);
          const approxKb = Math.round((optimizedDataUrl.length * 3) / 4 / 1024);
          setFileSize(`${approxKb} KB`);
        } else {
          setPreview(result);
          setFileSize(`${Math.round(file.size / 1024)} KB`);
        }
        setIsProcessing(false);
      };
      img.onerror = () => {
        setPreview(result);
        setIsProcessing(false);
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processImageFile(file);
  };

  const getMarkdownTag = () => {
    if (!preview) return "";
    return `\n\n![${diagramName}](${preview})\n\n`;
  };

  const handleCopy = async () => {
    const tag = getMarkdownTag();
    if (!tag) return;
    try {
      await navigator.clipboard.writeText(tag);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      alert("Failed to copy. Please copy manually from the preview.");
    }
  };

  const handleInsert = () => {
    const tag = getMarkdownTag();
    if (tag && onInsert) {
      onInsert(tag);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleClear = () => {
    setPreview(null);
    setFileSize(null);
    setCopied(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  return (
    <div className={`bg-slate-100 rounded-xl ${compact ? "p-3" : "p-4"} space-y-3`}>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ImageIcon className="size-5 shrink-0 text-slate-600" aria-hidden />
          <span className="text-[13px] font-semibold text-slate-900 tracking-tight">
            {label}
          </span>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileChange}
          className="sr-only"
          id={`diagram-upload-${label.replace(/\s+/g, "-")}`}
        />
        <label
          htmlFor={`diagram-upload-${label.replace(/\s+/g, "-")}`}
          className="btn btn-sm btn-line bg-card"
        >
          {preview ? "Change image" : "Choose an image"}
        </label>
      </div>

      {isProcessing && (
        <div className="text-[13px] text-slate-500 flex items-center gap-2 py-2">
          <span className="w-3.5 h-3.5 border-2 border-slate-900 border-t-transparent rounded-full animate-spin" />
          Optimizing diagram resolution and size...
        </div>
      )}

      {preview && !isProcessing && (
        <div className="space-y-3 pt-1 border-t border-slate-200">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-1 w-full">
              <span className="text-xs font-bold text-slate-600 shrink-0">Caption:</span>
              <input
                type="text"
                value={diagramName}
                onChange={(e) => setDiagramName(e.target.value)}
                placeholder="Figure title, e.g., Triangle ABC"
                className="text-[13px] border border-slate-300 rounded px-2 py-1 bg-card flex-1 focus:ring-1 focus:ring-slate-900 outline-none"
              />
              {fileSize && (
                <span className="text-xs font-mono text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded shrink-0">
                  {fileSize}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-auto">
              {onInsert && (
                <button
                  type="button"
                  onClick={handleInsert}
                  className="btn btn-sm btn-solid"
                >
                  {copied ? "Inserted" : "Insert in question"}
                </button>
              )}

              <button
                type="button"
                onClick={handleCopy}
                className="btn btn-sm btn-line bg-card"
              >
                {copied ? "Copied" : "Copy tag"}
              </button>

              <button
                type="button"
                onClick={handleClear}
                className="text-slate-400 hover:text-rose-700 text-[13px] px-1.5 py-1"
                title="Remove image"
              >
                <X className="size-4" aria-label="Close" />
              </button>
            </div>
          </div>

          {/* Diagram Preview Thumbnail */}
          <div className="relative bg-card border border-slate-200 rounded-lg p-2 flex justify-center items-center max-h-48 overflow-hidden group">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={preview}
              alt={diagramName}
              className="max-h-44 object-contain rounded"
            />
          </div>
        </div>
      )}
    </div>
  );
}
