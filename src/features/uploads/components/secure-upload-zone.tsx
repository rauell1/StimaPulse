"use client";

import { useState, useRef } from "react";
import { createUploadPath } from "../actions";
import { AI_DATA_USE_ATTESTATION, ALLOWED_MIME_TYPES, MAX_UPLOAD_SIZE } from "../schemas";

export interface SecureUploadZoneProps {
  allowAiAnalysis?: boolean;
  onUploadSuccess?: (blob: { url: string, pathname: string, assetId: string, contentType: string }) => void;
  onUploadError?: (error: string) => void;
}

export function SecureUploadZone({ onUploadSuccess, onUploadError, allowAiAnalysis = true }: SecureUploadZoneProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [uploadedFiles, setUploadedFiles] = useState<string[]>([]);
  const [nonConfidential, setNonConfidential] = useState(false);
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
    if (uploading) return;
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
      // Loaded on first upload so the blob client does not weigh down the assessment page.
      const { upload } = await import("@vercel/blob/client");
      const newBlob = await upload(await createUploadPath(), file, {
        access: "private",
        contentType: file.type,
        handleUploadUrl: "/api/uploads",
        clientPayload: JSON.stringify({
          fileName: file.name,
          contentType: file.type,
          byteSize: file.size,
        }),
        // Multipart uploads retry individual chunks instead of restarting a
        // large file when a connection briefly drops.
        multipart: true,
        onUploadProgress: (progressEvent) => {
          setProgress(progressEvent.percentage);
        },
      });

      const completion = await fetch("/api/uploads/complete", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          url: newBlob.url,
          pathname: newBlob.pathname,
          fileName: file.name,
          contentType: file.type,
          byteSize: file.size,
          ...(allowAiAnalysis && nonConfidential ? { aiDataUse: AI_DATA_USE_ATTESTATION } : {}),
        }),
      });
      if (!completion.ok) {
        const result = await completion.json().catch(() => null) as { error?: string } | null;
        throw new Error(result?.error ?? "The upload finished but could not be saved. Please try again.");
      }
      const result = await completion.json() as { assetId: string };

      setUploadedFiles(prev => [...prev, file.name]);
      onUploadSuccess?.({ ...newBlob, assetId: result.assetId, contentType: file.type });
    } catch (error) {
      setTimeout(() => {
        onUploadError?.(error instanceof Error ? error.message : "Upload failed");
      }, 0);
    } finally {
      setUploading(false);
      setProgress(0);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  return (
    <div>
      <div
        className={`upload-zone ${isDragging ? "dragging" : ""} ${uploading ? "uploading" : ""}`}
        onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        style={{
          border: "2px dashed var(--line)",
          padding: "24px 16px",
          borderRadius: "12px",
          textAlign: "center",
          position: "relative",
          background: isDragging ? "var(--soft)" : "#fff",
          boxSizing: "border-box",
          width: "100%",
        }}
      >
        <input
          type="file"
          aria-label="Project document"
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
          <div className="upload-zone-body">
            <p className="upload-zone-title">Drag a document here, or</p>
            <button type="button" className="primary-button" onClick={() => fileInputRef.current?.click()} disabled={uploading}>Choose document</button>
            <p className="upload-zone-hint">
              PDF, Word, Excel or image, up to 20 MB. Files are checked for malware before anyone can open them.
            </p>
          </div>
        )}
      </div>
      {allowAiAnalysis && <label style={{ display: "flex", gap: "8px", alignItems: "flex-start", marginTop: "12px", fontSize: "13px" }}>
        <input type="checkbox" checked={nonConfidential} disabled={uploading} onChange={event => setNonConfidential(event.target.checked)} />
        <span>
          Allow AI analysis: this is a non-confidential test document with no customer, personal or sensitive information.
        </span>
      </label>}
      <p style={{ color: "var(--muted)", fontSize: "13px" }}>
        {allowAiAnalysis && nonConfidential
          ? "After a clean malware scan, PDF text will be sent to NVIDIA's hosted evaluation API for extraction."
          : "AI analysis is off for this upload. The file is stored and scanned, but its content is not sent to any AI provider; enter project values manually."}
        {allowAiAnalysis && <> The current AI service is an evaluation arrangement, so confidential and customer documents must not be analyzed.</>} <a href="/privacy">See data handling details</a>.
      </p>
      
      {uploadedFiles.length > 0 && (
        <div style={{ marginTop: "16px" }}>
          <h4 style={{ fontSize: "12px", textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--muted)", marginBottom: "8px" }}>Successfully Uploaded</h4>
          <ul style={{ display: "flex", flexDirection: "column", gap: "8px", listStyle: "none", padding: 0, margin: 0 }}>
            {uploadedFiles.map((name, i) => (
              <li key={i} style={{ display: "flex", alignItems: "center", gap: "8px", background: "var(--soft)", padding: "12px 16px", borderRadius: "8px", fontSize: "14px", fontWeight: 500 }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--moss)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>
                {name} (waiting for malware scan)
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
