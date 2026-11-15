"use client";

import { useState, useRef } from "react";
import { createUploadPath, getUploadMode } from "../actions";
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
      const aiDataUse = allowAiAnalysis && nonConfidential ? AI_DATA_USE_ATTESTATION : undefined;
      let stored: { url: string; pathname: string; assetId: string };
      if ((await getUploadMode()) === "server") {
        stored = await uploadThroughServer(file, aiDataUse, setProgress);
      } else {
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
            ...(aiDataUse ? { aiDataUse } : {}),
          }),
        });
        if (!completion.ok) {
          const result = await completion.json().catch(() => null) as { error?: string } | null;
          throw new Error(result?.error ?? "The upload finished but could not be saved. Please try again.");
        }
        const result = await completion.json() as { assetId: string };
        stored = { url: newBlob.url, pathname: newBlob.pathname, assetId: result.assetId };
      }
      setUploadedFiles(prev => [...prev, file.name]);
      onUploadSuccess?.({ ...stored, contentType: file.type });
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
      >
        <input
          type="file"
          aria-label="Project document"
          ref={fileInputRef}
          onChange={handleFileChange}
          hidden
          accept={ALLOWED_MIME_TYPES.join(",")}
        />
        
        {uploading ? (
          <div>
            <p className="upload-zone-progress-label">Uploading... {Math.round(progress)}%</p>
            <progress className="upload-progress" max={100} value={progress} aria-label="Upload progress" />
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
      {allowAiAnalysis && <label className="upload-ai-consent">
        <input type="checkbox" checked={nonConfidential} disabled={uploading} onChange={event => setNonConfidential(event.target.checked)} />
        <span>
          Allow AI analysis: this is a non-confidential test document with no customer, personal or sensitive information.
        </span>
      </label>}
      <p className="upload-privacy-note">
        {allowAiAnalysis && nonConfidential
          ? "After a clean malware scan, PDF text will be sent to NVIDIA's hosted evaluation API for extraction."
          : "AI analysis is off for this upload. The file is stored and scanned, but its content is not sent to any AI provider; enter project values manually."}
        {allowAiAnalysis && <> The current AI service is an evaluation arrangement, so confidential and customer documents must not be analyzed.</>} <a href="/privacy">See data handling details</a>.
      </p>
      
      {uploadedFiles.length > 0 && (
        <div className="upload-done">
          <h4>Successfully Uploaded</h4>
          <ul>
            {uploadedFiles.map((name, i) => (
              <li key={i}>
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

/** Sends the file to /api/uploads/direct, reporting upload progress. */
function uploadThroughServer(file: File, aiDataUse: string | undefined, onProgress: (percent: number) => void): Promise<{ url: string; pathname: string; assetId: string }> {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    form.append("file", file);
    if (aiDataUse) form.append("aiDataUse", aiDataUse);
    const request = new XMLHttpRequest();
    request.open("POST", "/api/uploads/direct");
    request.upload.onprogress = (event) => { if (event.lengthComputable) onProgress((event.loaded / event.total) * 100); };
    request.onerror = () => reject(new Error("Upload failed. Check your connection and try again."));
    request.onload = () => {
      let body: { assetId?: string; pathname?: string; url?: string; error?: string } | null = null;
      try { body = JSON.parse(request.responseText); } catch { /* not JSON */ }
      if (request.status >= 200 && request.status < 300 && body?.assetId && body.pathname) {
        resolve({ assetId: body.assetId, pathname: body.pathname, url: body.url ?? body.pathname });
      } else {
        reject(new Error(body?.error ?? "The upload could not be saved. Please try again."));
      }
    };
    request.send(form);
  });
}
