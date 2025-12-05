import { Handlers, PageProps } from "$fresh/server.ts";
import { supabase } from "../../utils/supabase.ts";

interface CutData {
  id: string;
  cut_number: string;
  style_name: string;
  pattern_url: string;
  mini_marker_url: string;
}

export const handler: Handlers = {
  async GET(_req, ctx) {
    const cutId = ctx.params.cutId;
    console.log("Upload mini marker page - cutId:", cutId);

    const { data: cut, error } = await supabase
      .from("cuts")
      .select("id, cut_number, style_name, pattern_url, mini_marker_url")
      .eq("id", cutId)
      .single();

    console.log("Cut query result:", { cut, error });

    if (error || !cut) {
      return ctx.render({ error: "Cut not found" });
    }

    return ctx.render({ cut });
  },
};

export default function UploadMiniMarkerPage({ data }: PageProps<{ cut?: CutData; error?: string }>) {
  if (data.error) {
    return (
      <div class="min-h-screen bg-gray-100 flex items-center justify-center p-4">
        <div class="bg-white rounded-lg shadow-lg p-8 max-w-md w-full text-center">
          <i class="fa-solid fa-exclamation-circle text-red-500 text-5xl mb-4"></i>
          <h1 class="text-xl font-bold text-gray-800 mb-2">Error</h1>
          <p class="text-gray-600">{data.error}</p>
        </div>
      </div>
    );
  }

  const cut = data.cut!;
  const patternName = cut.pattern_url?.split('/').pop()?.replace(/\.[^/.]+$/, '') || 'N/A';

  return (
    <html>
      <head>
        <title>Upload Mini Marker - {cut.cut_number}</title>
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css" />
        <link href="https://fonts.googleapis.com/css2?family=VT323&display=swap" rel="stylesheet" />
        <style>{`
          * { font-family: 'VT323', monospace; }
          .upload-zone { border: 2px dashed #d1d5db; transition: all 0.2s; }
          .upload-zone:hover, .upload-zone.dragover { border-color: #7c3aed; background: #f5f3ff; }
        `}</style>
      </head>
      <body class="min-h-screen bg-gradient-to-br from-purple-50 to-blue-50 flex items-center justify-center p-4">
        <div class="bg-white rounded-2xl shadow-xl p-8 max-w-lg w-full">
          <div class="text-center mb-6">
            <div class="inline-flex items-center justify-center w-16 h-16 bg-purple-100 rounded-full mb-4">
              <i class="fa-solid fa-ruler-combined text-purple-600 text-2xl"></i>
            </div>
            <h1 class="text-2xl font-bold text-gray-800">Upload Mini Marker</h1>
            <p class="text-gray-500 mt-1">Cut #{cut.cut_number}</p>
          </div>

          <div class="bg-gray-50 rounded-lg p-4 mb-6">
            <div class="grid grid-cols-2 gap-3 text-sm">
              <div><span class="text-gray-500">Style:</span> <span class="font-medium">{cut.style_name || 'N/A'}</span></div>
              <div><span class="text-gray-500">Pattern:</span> <span class="font-medium">{patternName}</span></div>
            </div>
          </div>

          {cut.mini_marker_url && (
            <div class="bg-green-50 border border-green-200 rounded-lg p-4 mb-6">
              <div class="flex items-center gap-3">
                <i class="fa-solid fa-check-circle text-green-500 text-xl"></i>
                <div>
                  <p class="font-medium text-green-800">Mini Marker Already Uploaded</p>
                  <a href={cut.mini_marker_url} target="_blank" class="text-green-600 text-sm hover:underline">
                    View current file →
                  </a>
                </div>
              </div>
            </div>
          )}

          <div id="upload-zone" class="upload-zone rounded-xl p-8 text-center cursor-pointer">
            <i class="fa-solid fa-cloud-arrow-up text-4xl text-gray-400 mb-3"></i>
            <p class="text-gray-600 font-medium">Click to upload or drag & drop</p>
            <p class="text-gray-400 text-sm mt-1">PDF, PNG, JPG, PLT, ZIP</p>
            <input type="file" id="file-input" class="hidden" accept=".pdf,.png,.jpg,.jpeg,.plt,.zip" />
          </div>

          <div id="upload-status" class="hidden mt-4 text-center"></div>
          <div id="success-message" class="hidden mt-6 bg-green-50 border border-green-200 rounded-lg p-4 text-center">
            <i class="fa-solid fa-check-circle text-green-500 text-3xl mb-2"></i>
            <p class="font-medium text-green-800">Upload Successful!</p>
            <p class="text-green-600 text-sm">The mini marker has been uploaded.</p>
          </div>
        </div>

        <script>{`
          const zone = document.getElementById('upload-zone');
          const input = document.getElementById('file-input');
          const status = document.getElementById('upload-status');
          const success = document.getElementById('success-message');
          const cutId = '${cut.id}';

          zone.addEventListener('click', () => input.click());
          zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('dragover'); });
          zone.addEventListener('dragleave', () => zone.classList.remove('dragover'));
          zone.addEventListener('drop', (e) => { e.preventDefault(); zone.classList.remove('dragover'); handleFile(e.dataTransfer.files[0]); });
          input.addEventListener('change', () => { if (input.files[0]) handleFile(input.files[0]); });

          async function handleFile(file) {
            zone.innerHTML = '<i class="fa-solid fa-spinner fa-spin text-4xl text-purple-500 mb-3"></i><p class="text-gray-600">Uploading...</p>';
            const formData = new FormData();
            formData.append('file', file);
            formData.append('cutId', cutId);
            formData.append('field', 'mini_marker_url');
            try {
              const resp = await fetch('/api/upload', { method: 'POST', body: formData });
              if (resp.ok) {
                zone.classList.add('hidden');
                success.classList.remove('hidden');
              } else {
                throw new Error('Upload failed');
              }
            } catch (err) {
              zone.innerHTML = '<i class="fa-solid fa-exclamation-circle text-4xl text-red-500 mb-3"></i><p class="text-red-600">Upload failed. Click to retry.</p>';
            }
          }
        `}</script>
      </body>
    </html>
  );
}

