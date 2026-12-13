import React, { useRef, useState } from 'react';
import {
  Download,
  Globe,
  HardDriveUpload,
  ImagePlus,
  RefreshCw,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import type {
  AspectRatioId,
  GeneratedImageRecord,
  ImageSizeId,
} from '../types/studio';

const RESOLUTIONS: ImageSizeId[] = ['1K', '2K', '4K'];
const ASPECT_RATIOS: AspectRatioId[] = ['1:1', '16:9', '4:3', '3:4', '9:16', '21:9', '3:2', '2:3'];

interface ImageStudioViewProps {
  history: GeneratedImageRecord[];
  loadingHistory: boolean;
  generating: boolean;
  error: string | null;
  onGenerate: (params: {
    prompt: string;
    imageSize: ImageSizeId;
    aspectRatio: AspectRatioId;
    searchGrounding: boolean;
    referenceImage?: { data: string; mimeType: string };
  }) => Promise<GeneratedImageRecord | null>;
  onDeleteImage: (id: number) => void;
  onSaveToDrive: (record: GeneratedImageRecord) => void;
}

export const ImageStudioView: React.FC<ImageStudioViewProps> = ({
  history,
  loadingHistory,
  generating,
  error,
  onGenerate,
  onDeleteImage,
  onSaveToDrive,
}) => {
  const [prompt, setPrompt] = useState('');
  const [imageSize, setImageSize] = useState<ImageSizeId>('1K');
  const [aspectRatio, setAspectRatio] = useState<AspectRatioId>('16:9');
  const [searchGrounding, setSearchGrounding] = useState(false);
  const [referenceImage, setReferenceImage] = useState<{
    data: string;
    mimeType: string;
    name: string;
    preview: string;
  } | null>(null);
  const [selected, setSelected] = useState<GeneratedImageRecord | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeImage = selected ?? history[0] ?? null;

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
      if (match) {
        setReferenceImage({
          mimeType: match[1],
          data: match[2],
          name: file.name,
          preview: dataUrl,
        });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || generating) return;
    const result = await onGenerate({
      prompt: prompt.trim(),
      imageSize,
      aspectRatio,
      searchGrounding,
      referenceImage: referenceImage
        ? { data: referenceImage.data, mimeType: referenceImage.mimeType }
        : undefined,
    });
    if (result) {
      setSelected(result);
    }
  };

  const handleDownload = (img: GeneratedImageRecord) => {
    const a = document.createElement('a');
    a.href = img.imageDataUrl;
    a.download = `g-ai-studio-${img.resolution.toLowerCase()}-${img.id || Date.now()}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  return (
    <div className="h-full overflow-y-auto px-6 py-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#232834] pb-4">
          <div>
            <h2 className="font-display text-xl font-semibold text-white">
              Image Studio
            </h2>
            <p className="text-xs text-[#94A3B8] mt-1 font-mono">
              gemini-nano-banana-3 · Configurable 1K, 2K &amp; 4K output · Texture &amp; concept asset generation for Blender
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#12151B] border border-[#232834]">
            {RESOLUTIONS.map((size) => (
              <button
                key={size}
                type="button"
                onClick={() => setImageSize(size)}
                className={`px-3 py-1 text-xs font-mono font-medium rounded-md transition-colors cursor-pointer ${
                  imageSize === size
                    ? 'bg-[#4F8BFF] text-white'
                    : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                {size}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="rounded-xl border border-[#232834] bg-[#12151B] p-4 space-y-4">
          <textarea
            rows={3}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Describe a PBR seamless material, Blender environment concept, icon sheet, or edit instruction…"
            className="w-full rounded-lg border border-[#232834] bg-[#0B0D11] px-3.5 py-2.5 text-sm text-[#F1F5F9] placeholder-[#64748B] focus:border-[#4F8BFF] focus:outline-none resize-none"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                aria-label="Aspect ratio"
                value={aspectRatio}
                onChange={(e) => setAspectRatio(e.target.value as AspectRatioId)}
                className="rounded-lg border border-[#232834] bg-[#0B0D11] px-3 py-1.5 text-xs font-mono text-[#F1F5F9] focus:border-[#4F8BFF] focus:outline-none cursor-pointer"
              >
                {ASPECT_RATIOS.map((ratio) => (
                  <option key={ratio} value={ratio} className="bg-[#12151B]">
                    Aspect {ratio}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setSearchGrounding((s) => !s)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  searchGrounding
                    ? 'border-[#4F8BFF] bg-[#4F8BFF]/15 text-[#93C5FD]'
                    : 'border-[#232834] bg-[#0B0D11] text-[#94A3B8] hover:text-white'
                }`}
              >
                <Globe className="w-3.5 h-3.5" />
                <span>Web + Image Search</span>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFilePick}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#232834] bg-[#0B0D11] px-3 py-1.5 text-xs font-medium text-[#94A3B8] hover:text-white transition-colors cursor-pointer"
              >
                <ImagePlus className="w-3.5 h-3.5" />
                <span>Reference Image</span>
              </button>

              {referenceImage && (
                <span className="inline-flex items-center gap-1.5 text-xs text-[#CBD5E1]">
                  <img
                    src={referenceImage.preview}
                    alt={referenceImage.name}
                    className="w-5 h-5 rounded object-cover border border-[#232834]"
                  />
                  <span className="truncate max-w-[120px]">{referenceImage.name}</span>
                  <button
                    type="button"
                    onClick={() => setReferenceImage(null)}
                    className="text-[#64748B] hover:text-white cursor-pointer"
                    aria-label="Clear reference image"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </span>
              )}
            </div>

            <button
              type="submit"
              disabled={generating || !prompt.trim()}
              className="inline-flex items-center gap-2 rounded-lg bg-[#4F8BFF] px-4 py-2 text-xs font-medium text-white hover:bg-[#6BA0FF] transition-colors disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Wand2 className="w-3.5 h-3.5" />
              <span>{generating ? `Generating ${imageSize}…` : `Generate ${imageSize}`}</span>
            </button>
          </div>

          {error && (
            <div className="rounded-lg border border-red-500/40 bg-red-950/30 px-3.5 py-2.5 text-xs text-red-200">
              {error}
            </div>
          )}
        </form>

        {/* Active Preview Canvas */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 rounded-xl border border-[#232834] bg-[#12151B] p-4 space-y-3">
            {generating ? (
              <div className="aspect-video w-full rounded-lg border border-[#232834] bg-[#0B0D11] flex flex-col items-center justify-center gap-2 animate-pulse">
                <RefreshCw className="w-5 h-5 text-[#4F8BFF] animate-spin" />
                <p className="text-xs font-mono text-[#94A3B8]">
                  Rendering {imageSize} ({aspectRatio}) via gemini-nano-banana-3…
                </p>
              </div>
            ) : activeImage ? (
              <>
                <div className="rounded-lg overflow-hidden border border-[#232834] bg-[#0B0D11] flex items-center justify-center max-h-[460px]">
                  <img
                    src={activeImage.imageDataUrl}
                    alt={activeImage.prompt}
                    referrerPolicy="no-referrer"
                    className="max-h-[460px] w-auto object-contain"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="min-w-0">
                    <p className="text-xs text-[#E2E8F0] line-clamp-2">{activeImage.prompt}</p>
                    <p className="text-xs text-[#64748B] font-mono mt-1">
                      {activeImage.resolution} · {activeImage.aspectRatio}
                      {activeImage.searchGrounded ? ' · Search Grounded' : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleDownload(activeImage)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#232834] bg-[#181C24] px-3 py-1.5 text-xs font-medium text-[#F1F5F9] hover:border-[#4F8BFF] transition-colors cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onSaveToDrive(activeImage)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#232834] bg-[#181C24] px-3 py-1.5 text-xs font-medium text-[#F1F5F9] hover:border-[#4F8BFF] transition-colors cursor-pointer"
                    >
                      <HardDriveUpload className="w-3.5 h-3.5" />
                      <span>Save to Drive</span>
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <div className="aspect-video w-full rounded-lg border border-dashed border-[#232834] bg-[#0B0D11] flex flex-col items-center justify-center text-center p-6 space-y-2">
                <p className="font-display text-sm font-medium text-[#CBD5E1]">
                  No image rendered yet
                </p>
                <p className="text-xs text-[#64748B] max-w-sm">
                  Select 1K, 2K, or 4K resolution above and enter a prompt to generate concept art, UI mocks, or PBR textures.
                </p>
              </div>
            )}
          </div>

          {/* Persisted Gallery Sidebar */}
          <div className="rounded-xl border border-[#232834] bg-[#12151B] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-white">Render History</h3>
              <span className="text-xs font-mono text-[#64748B] tabular-nums">
                {history.length} saved
              </span>
            </div>

            {loadingHistory ? (
              <div className="grid grid-cols-2 gap-2.5">
                {[1, 2, 3, 4].map((k) => (
                  <div key={k} className="aspect-square rounded-lg bg-[#181C24] animate-pulse" />
                ))}
              </div>
            ) : history.length === 0 ? (
              <p className="text-xs text-[#64748B] py-8 text-center">
                Signed-in generations save automatically to your Cloud SQL history.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-2.5 max-h-[420px] overflow-y-auto pr-1">
                {history.map((item) => (
                  <div
                    key={item.id}
                    className={`group relative rounded-lg overflow-hidden border transition-colors ${
                      activeImage?.id === item.id ? 'border-[#4F8BFF]' : 'border-[#232834]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelected(item)}
                      className="block w-full aspect-square bg-[#0B0D11] cursor-pointer"
                    >
                      <img
                        src={item.imageDataUrl}
                        alt={item.prompt}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </button>
                    <div className="flex items-center justify-between px-2 py-1 bg-[#0B0D11]/90 text-[11px] font-mono text-[#94A3B8]">
                      <span>{item.resolution}</span>
                      {item.id > 0 && (
                        <button
                          type="button"
                          onClick={() => onDeleteImage(item.id)}
                          className="text-[#64748B] hover:text-red-400 cursor-pointer"
                          aria-label="Delete image"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
