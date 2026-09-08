"use client";

import { useState, useRef } from "react";
import { upload } from "@vercel/blob/client";
import { ALLOWED_MIME_TYPES, MAX_UPLOAD_SIZE } from "../schemas";

export interface SecureUploadZoneProps {
  onUploadSuccess?: (assetId: string) => void;
  onUploadError?: (error: string) => void;
}

export function SecureUploadZone({ onUploadSuccess, onUploadError }: SecureUploadZoneProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      await processFile(e.target.files[0]);
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      await processFile(e.dataTransfer.files[0]);
    }
  };

  const processFile = async (file: File) => {
    // Client-side pre-validation
    if (!(ALLOWED_MIME_TYPES as readonly string[]).includes(file.type)) {
      onUploadError?.("Invalid file type. Please upload a PDF, Word, Excel, or Image file.");
      return;
    }
    
    if (file.size > MAX_UPLOAD_SIZE) {
      onUploadError?.("File exceeds the 20MB limit.");
      return;
    }

    setUploading(true);
    setProgress(0);

    try {
      const newBlob = await upload(file.name, file, {
        access: "public",
        handleUploadUrl: "/api/uploads",
        onUploadProgress: (progressEvent) => {
          setProgress(progressEvent.percentage);
        },
      });

      // Usually, onUploadSuccess should probably return our database record ID,
      // but Vercel Blob client returns the blob object. We can either return the url,
      // or if we need the assetId, the API handleUpload endpoint should ideally return it.
      // For now, we signal success. The caller will have to refresh or poll the assets list.
      onUploadSuccess?.(newBlob.url);
    } catch (error) {
      onUploadError?.(error instanceof Error ? error.message : "Upload failed");
    } finally {
      setUploading(false);
      setProgress(0);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  return (
    <div
      className={`upload-zone ${isDragging ? "dragging" : ""} ${uploading ? "uploading" : ""}`}
      onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
      style={{
        border: "2px dashed var(--line)",
        padding: "40px",
        borderRadius: "12px",
        textAlign: "center",
        cursor: "pointer",
        position: "relative",
        background: isDragging ? "var(--soft)" : "#fff",
      }}
      onClick={() => fileInputRef.current?.click()}
    >
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        style={{ display: "none" }}
        accept={ALLOWED_MIME_TYPES.join(",")}
      />
      
      {uploading ? (
        <div>
          <p style={{ fontWeight: 600 }}>Uploading... {Math.round(progress)}%</p>
          <div style={{ width: "100%", height: "8px", background: "var(--line)", borderRadius: "4px", marginTop: "12px", overflow: "hidden" }}>
            <div style={{ width: `${progress}%`, height: "100%", background: "var(--moss)", transition: "width 0.2s" }} />
          </div>
        </div>
      ) : (
        <div>
          <p style={{ fontWeight: 600, margin: "0 0 8px 0" }}>Click or drag a file to upload</p>
          <p style={{ color: "var(--muted)", fontSize: "13px", margin: 0 }}>
            PDF, Word, Excel, Images up to 20MB.<br />
            Files will be scanned for malware before they are accessible.
          </p>
        </div>
      )}
    </div>
  );
}
