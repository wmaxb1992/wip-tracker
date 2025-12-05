import { useState, useRef } from "preact/hooks";

interface UploadModalProps {
  cutId: string;
  field: string;
  onClose: () => void;
  onUploaded: () => void;
}

export default function UploadModal({ cutId, field, onClose, onUploaded }: UploadModalProps) {
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleUpload = async () => {
    const file = fileRef.current?.files?.[0];
    if (!file) return;

    setUploading(true);
    const formData = new FormData();
    formData.append("file", file);
    formData.append("cutId", cutId);
    formData.append("field", field);

    await fetch("/api/upload", { method: "POST", body: formData });
    setUploading(false);
    onUploaded();
  };

  return (
    <div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div class="bg-white rounded-lg p-6 w-96">
        <h3 class="text-lg font-bold mb-4">Upload Photo</h3>
        <input type="file" ref={fileRef} accept="image/*" class="mb-4 w-full" />
        <div class="flex justify-end gap-2">
          <button type="button" onClick={onClose} class="px-4 py-2 border rounded">
            Cancel
          </button>
          <button 
            type="button" 
            onClick={handleUpload} 
            disabled={uploading}
            class="px-4 py-2 bg-blue-500 text-white rounded disabled:opacity-50"
          >
            {uploading ? "Uploading..." : "Upload"}
          </button>
        </div>
      </div>
    </div>
  );
}

