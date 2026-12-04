import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Camera,
  Upload,
  RefreshCw,
  X,
  Check,
  Trash2,
  AlertCircle,
  User,
  Sparkles,
} from 'lucide-react';

interface PhotoCaptureModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (photoDataUrl: string) => void;
  onRemove?: () => void;
  currentPhoto?: string;
  title?: string;
  subtitle?: string;
  initialTab?: 'upload' | 'camera' | 'presets';
  showPresets?: boolean;
  saveButtonLabel?: string;
}

// Preset ID Avatar illustrations (high quality SVG data URIs)
const PRESET_AVATARS = [
  {
    id: 'male-1',
    label: 'Male Professional',
    url: `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160"><rect width="160" height="160" rx="80" fill="%23E2E8F0"/><circle cx="80" cy="62" r="32" fill="%23D97706"/><path d="M48 60 Q80 20 112 60 Q112 36 80 32 Q48 36 48 60 Z" fill="%231E293B"/><circle cx="70" cy="60" r="3.5" fill="%231E293B"/><circle cx="90" cy="60" r="3.5" fill="%231E293B"/><path d="M74 72 Q80 77 86 72" stroke="%2392400E" stroke-width="2.5" fill="none" stroke-linecap="round"/><path d="M28 144 C28 106 52 98 80 98 C108 98 132 106 132 144 Z" fill="%231E3A8A"/><polygon points="80,102 72,118 80,140 88,118" fill="%23DC2626"/><polygon points="68,98 80,112 92,98" fill="%23FFFFFF"/></svg>`,
  },
  {
    id: 'female-1',
    label: 'Female Professional',
    url: `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160"><rect width="160" height="160" rx="80" fill="%23FCE7F3"/><path d="M42 66 Q80 14 118 66 Q122 105 116 122 Q110 88 106 82 Q54 82 50 122 Q44 105 42 66 Z" fill="%2318181B"/><circle cx="80" cy="66" r="30" fill="%23FBBF24"/><circle cx="71" cy="64" r="3.5" fill="%231E293B"/><circle cx="89" cy="64" r="3.5" fill="%231E293B"/><path d="M74 77 Q80 82 86 77" stroke="%23B45309" stroke-width="2.5" fill="none" stroke-linecap="round"/><path d="M30 144 C30 108 52 102 80 102 C108 102 130 108 130 144 Z" fill="%23047857"/><circle cx="80" cy="116" r="4" fill="%23FBBF24"/></svg>`,
  },
  {
    id: 'male-senior',
    label: 'Senior Resident',
    url: `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160"><rect width="160" height="160" rx="80" fill="%23FEF3C7"/><circle cx="80" cy="64" r="32" fill="%23F59E0B"/><path d="M50 56 Q80 34 110 56 Q108 40 80 38 Q52 40 50 56 Z" fill="%2394A3B8"/><circle cx="70" cy="62" r="3.5" fill="%231E293B"/><circle cx="90" cy="62" r="3.5" fill="%231E293B"/><circle cx="70" cy="62" r="7" stroke="%23334155" stroke-width="2" fill="none"/><circle cx="90" cy="62" r="7" stroke="%23334155" stroke-width="2" fill="none"/><line x1="77" y1="62" x2="83" y2="62" stroke="%23334155" stroke-width="2"/><path d="M73 76 Q80 81 87 76" stroke="%2378350F" stroke-width="2.5" fill="none" stroke-linecap="round"/><path d="M26 144 C26 108 52 100 80 100 C108 100 134 108 134 144 Z" fill="%23475569"/><polygon points="80,100 70,144 90,144" fill="%23F1F5F9"/></svg>`,
  },
  {
    id: 'female-senior',
    label: 'Senior Female',
    url: `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160"><rect width="160" height="160" rx="80" fill="%23EDE9FE"/><path d="M46 68 Q80 28 114 68 Q118 95 112 110 Q106 84 104 80 Q56 80 54 110 Q48 95 46 68 Z" fill="%2394A3B8"/><circle cx="80" cy="66" r="30" fill="%23FBBF24"/><circle cx="71" cy="64" r="3.5" fill="%231E293B"/><circle cx="89" cy="64" r="3.5" fill="%231E293B"/><circle cx="71" cy="64" r="6.5" stroke="%235B21B6" stroke-width="1.8" fill="none"/><circle cx="89" cy="64" r="6.5" stroke="%235B21B6" stroke-width="1.8" fill="none"/><line x1="77.5" y1="64" x2="82.5" y2="64" stroke="%235B21B6" stroke-width="1.8"/><path d="M74 78 Q80 83 86 78" stroke="%23B45309" stroke-width="2.5" fill="none" stroke-linecap="round"/><path d="M28 144 C28 108 52 102 80 102 C108 102 132 108 132 144 Z" fill="%236D28D9"/><circle cx="80" cy="116" r="4" fill="%23FDE047"/></svg>`,
  },
];

export const PhotoCaptureModal: React.FC<PhotoCaptureModalProps> = ({
  isOpen,
  onClose,
  onSave,
  onRemove,
  currentPhoto,
  title = 'Add Resident Profile Photo',
  subtitle = 'Upload an image file, take a live webcam photo, or select an official preset',
  initialTab = 'upload',
  showPresets = true,
  saveButtonLabel = 'Save Profile Pic',
}) => {
  const [activeTab, setActiveTab] = useState<'upload' | 'camera' | 'presets'>(initialTab);
  const [selectedPhoto, setSelectedPhoto] = useState<string | null>(currentPhoto || null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');

  const facingModeRef = useRef<'user' | 'environment'>('user');
  const streamRef = useRef<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Clean up camera stream safely using ref (never triggers premature cleanup)
  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setStream(null);
  }, []);

  // Start webcam
  const startCamera = useCallback(async (facing?: 'user' | 'environment') => {
    const targetFacing = facing ?? facingModeRef.current;
    stopCamera();
    setCameraError(null);

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Camera access is not supported by this browser.');
      }

      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: targetFacing,
          width: { ideal: 640 },
          height: { ideal: 640 },
        },
        audio: false,
      });

      streamRef.current = mediaStream;
      setStream(mediaStream);
    } catch (err: unknown) {
      console.warn('Camera error:', err);
      const error = err as Error;
      if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
        setCameraError('Camera permission was denied. Please allow camera permissions in your browser or choose "Upload File" instead.');
      } else if (error.name === 'NotFoundError' || error.name === 'DevicesNotFoundError') {
        setCameraError('No camera found on this device. You can upload an image file instead.');
      } else {
        setCameraError('Unable to access camera: ' + (error.message || 'Please use file upload.'));
      }
    }
  }, [stopCamera]);

  // Sync current photo & initial tab when opening/closing modal
  useEffect(() => {
    if (isOpen) {
      setSelectedPhoto(currentPhoto || null);
      const resolvedTab = initialTab === 'presets' && !showPresets ? 'upload' : initialTab;
      setActiveTab(resolvedTab);
      setCameraError(null);
      setUploadError(null);
      if (resolvedTab === 'camera') {
        void startCamera();
      } else {
        stopCamera();
      }
    } else {
      stopCamera();
    }
  }, [isOpen, currentPhoto, initialTab, showPresets, startCamera, stopCamera]);

  // Attach active MediaStream once <video> is mounted
  useEffect(() => {
    if (activeTab === 'camera' && stream && videoRef.current) {
      videoRef.current.srcObject = stream;
      videoRef.current.play().catch(() => {});
    }
  }, [activeTab, stream]);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };
  }, []);

  // Switch to camera tab
  const handleTabChange = (tab: 'upload' | 'camera' | 'presets') => {
    setActiveTab(tab);
    if (tab === 'camera') {
      void startCamera();
    } else {
      stopCamera();
    }
  };

  // Capture frame from video stream to base64
  const takeSnapshot = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const width = video.videoWidth || 640;
    const height = video.videoHeight || 480;

    // Create square crop centered
    const size = Math.min(width, height);
    const startX = (width - size) / 2;
    const startY = (height - size) / 2;

    const canvas = document.createElement('canvas');
    const targetSize = 380;
    canvas.width = targetSize;
    canvas.height = targetSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // If front camera, flip horizontally for natural mirror image
    if (facingMode === 'user') {
      ctx.translate(targetSize, 0);
      ctx.scale(-1, 1);
    }

    ctx.drawImage(video, startX, startY, size, size, 0, 0, targetSize, targetSize);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);

    setSelectedPhoto(dataUrl);
    stopCamera();
  };

  // Compress & crop uploaded image to optimized standard square data URL
  const processImageFile = (file: File) => {
    setUploadError(null);
    if (!file.type.startsWith('image/')) {
      setUploadError('Please select a valid image file (JPG, PNG, WEBP, GIF).');
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setUploadError('Image exceeds the 10MB limit. Please choose a smaller photo.');
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => {
      setUploadError('Could not read the selected image file. Please try another file.');
    };
    reader.onload = (e) => {
      const rawResult = e.target?.result as string;
      if (!rawResult) {
        setUploadError('Image file appears empty. Please try another file.');
        return;
      }

      const img = new Image();
      img.onerror = () => {
        setUploadError('Unsupported image format in this browser. Try JPG, PNG, or WEBP.');
      };
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          const targetSize = 320;
          canvas.width = targetSize;
          canvas.height = targetSize;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            setSelectedPhoto(rawResult);
            return;
          }

          const minDim = Math.min(img.width, img.height);
          const startX = (img.width - minDim) / 2;
          const startY = (img.height - minDim) / 2;

          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, targetSize, targetSize);
          ctx.drawImage(img, startX, startY, minDim, minDim, 0, 0, targetSize, targetSize);
          const optimizedUrl = canvas.toDataURL('image/jpeg', 0.82);
          setSelectedPhoto(optimizedUrl);
        } catch {
          setSelectedPhoto(rawResult);
        }
      };
      img.src = rawResult;
    };
    reader.readAsDataURL(file);
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      processImageFile(file);
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) {
      processImageFile(file);
    }
  };

  const handleSave = () => {
    if (selectedPhoto) {
      onSave(selectedPhoto);
      onClose();
    }
  };

  const handleRemove = () => {
    setSelectedPhoto(null);
    if (onRemove) {
      onRemove();
    }
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div
      onClick={() => {
        stopCamera();
        onClose();
      }}
      className="fixed inset-0 z-[95] bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-in fade-in duration-150"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden flex flex-col max-h-[92dvh]"
      >
        {/* Modal Header */}
        <div className="p-4 bg-[#F4F7FB] border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-bold text-[#233B63] flex items-center gap-2 truncate">
              <Camera className="w-4 h-4 text-blue-600 shrink-0" />
              <span className="truncate">{title}</span>
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            aria-label="Close photo capture"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 md:p-1.5 bg-white md:bg-transparent border border-slate-200 md:border-transparent text-slate-700 md:text-slate-400 hover:text-slate-700 rounded-xl md:rounded-lg text-xs font-bold shrink-0 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4 md:w-5 md:h-5" />
            <span className="md:hidden">Close</span>
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex border-b border-slate-200 bg-white px-3 gap-2">
          <button
            type="button"
            onClick={() => handleTabChange('upload')}
            className={`py-2.5 px-3 text-xs font-semibold flex items-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
              activeTab === 'upload'
                ? 'border-blue-600 text-blue-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Upload className="w-3.5 h-3.5" /> Upload File
          </button>

          <button
            type="button"
            onClick={() => handleTabChange('camera')}
            className={`py-2.5 px-3 text-xs font-semibold flex items-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
              activeTab === 'camera'
                ? 'border-blue-600 text-blue-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Camera className="w-3.5 h-3.5" /> Take Photo
          </button>

          {showPresets && (
            <button
              type="button"
              onClick={() => handleTabChange('presets')}
              className={`py-2.5 px-3 text-xs font-semibold flex items-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
                activeTab === 'presets'
                  ? 'border-blue-600 text-blue-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" /> Presets
            </button>
          )}
        </div>

        {/* Modal Body */}
        <div className="p-4 sm:p-5 flex-1 overflow-y-auto space-y-4">
          {/* TAB 1: UPLOAD FILE */}
          {activeTab === 'upload' && (
            <div className="space-y-3">
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileInput}
                accept="image/png, image/jpeg, image/jpg, image/webp, image/gif"
                className="hidden"
              />
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-slate-300 hover:border-blue-500 bg-slate-50/70 hover:bg-blue-50/30 rounded-2xl p-6 text-center transition-all cursor-pointer flex flex-col items-center justify-center gap-2 group"
              >
                <div className="w-12 h-12 rounded-full bg-blue-100 group-hover:bg-blue-200 text-blue-700 flex items-center justify-center transition-colors">
                  <Upload className="w-6 h-6" />
                </div>
                <div>
                  <span className="text-xs font-bold text-slate-700 group-hover:text-blue-700 block">
                    Click to browse or drag &amp; drop photo
                  </span>
                  <span className="text-[11px] text-slate-400">
                    Supports JPG, PNG, WEBP (Max 10MB, auto-optimized)
                  </span>
                </div>
              </div>

              {uploadError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{uploadError}</span>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: TAKE PHOTO WITH CAMERA */}
          {activeTab === 'camera' && (
            <div className="space-y-3">
              {cameraError ? (
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 space-y-3">
                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <h4 className="text-xs font-bold">Camera Access Notification</h4>
                      <p className="text-[11px] text-amber-700 mt-1 leading-relaxed">{cameraError}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => startCamera()}
                      className="px-3 py-1.5 bg-amber-200 hover:bg-amber-300 text-amber-900 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" /> Retry Camera
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTabChange('upload')}
                      className="px-3 py-1.5 bg-white border border-amber-300 hover:bg-amber-100 text-amber-900 rounded-lg text-xs font-semibold cursor-pointer"
                    >
                      Use File Upload Instead
                    </button>
                  </div>
                </div>
              ) : (
                <div className="relative rounded-2xl overflow-hidden bg-slate-900 aspect-square max-w-[320px] mx-auto shadow-md border border-slate-700 flex items-center justify-center">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className={`w-full h-full object-cover ${facingMode === 'user' ? 'scale-x-[-1]' : ''}`}
                  />

                  {/* ID Portrait Oval Alignment Guide */}
                  <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                    <div className="w-44 h-56 rounded-[50%] border-2 border-dashed border-white/70 shadow-xs flex items-center justify-center">
                      <span className="text-[10px] text-white/90 bg-black/40 px-2 py-0.5 rounded-full font-medium">
                        Center face here
                      </span>
                    </div>
                  </div>

                  {/* Camera Controls Bar */}
                  <div className="absolute bottom-3 inset-x-0 flex items-center justify-center gap-4 px-4">
                    <button
                      type="button"
                      onClick={() => {
                        const next = facingMode === 'user' ? 'environment' : 'user';
                        facingModeRef.current = next;
                        setFacingMode(next);
                        void startCamera(next);
                      }}
                      title="Flip camera"
                      className="w-9 h-9 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center backdrop-blur-xs transition-colors cursor-pointer"
                    >
                      <RefreshCw className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={takeSnapshot}
                      title="Capture photo"
                      className="w-13 h-13 rounded-full bg-white hover:bg-slate-100 p-1 flex items-center justify-center shadow-lg transition-transform active:scale-95 cursor-pointer"
                    >
                      <div className="w-10 h-10 rounded-full border-2 border-blue-600 bg-blue-500 hover:bg-blue-600 flex items-center justify-center text-white">
                        <Camera className="w-5 h-5" />
                      </div>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: PRESETS */}
          {showPresets && activeTab === 'presets' && (
            <div className="space-y-3">
              <p className="text-xs text-slate-600">
                Choose a pre-rendered professional ID avatar template:
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {PRESET_AVATARS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setSelectedPhoto(preset.url)}
                    className={`p-2.5 rounded-xl border flex flex-col items-center gap-2 transition-all cursor-pointer ${
                      selectedPhoto === preset.url
                        ? 'border-blue-600 bg-blue-50/50 ring-2 ring-blue-500/20'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <img
                      src={preset.url}
                      alt={preset.label}
                      className="w-16 h-16 rounded-full object-cover border border-slate-200 shadow-2xs"
                    />
                    <span className="text-[11px] font-semibold text-slate-700 text-center leading-tight">
                      {preset.label}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* PREVIEW OF SELECTED PHOTO */}
          {selectedPhoto && (
            <div className="pt-2 border-t border-slate-100 flex items-center justify-between bg-slate-50 p-3 rounded-xl border border-slate-200/60">
              <div className="flex items-center gap-3">
                <img
                  src={selectedPhoto}
                  alt="Profile preview"
                  className="w-14 h-14 rounded-full object-cover border-2 border-blue-500 shadow-xs bg-white"
                />
                <div>
                  <span className="text-xs font-bold text-slate-800 block">Selected Photo</span>
                  <span className="text-[10px] text-emerald-600 font-semibold flex items-center gap-1">
                    <Check className="w-3 h-3" /> Ready to apply
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {activeTab === 'camera' && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedPhoto(null);
                      void startCamera();
                    }}
                    className="px-2.5 py-1.5 text-xs text-slate-600 hover:text-slate-800 bg-white border border-slate-300 rounded-lg font-medium cursor-pointer"
                  >
                    Retake
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedPhoto(null)}
                  className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                  title="Remove selected photo"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-3.5 bg-[#F4F7FB] border-t border-slate-200 flex items-center justify-between">
          <div>
            {currentPhoto && (
              <button
                type="button"
                onClick={handleRemove}
                className="px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" /> Remove Current Photo
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                stopCamera();
                onClose();
              }}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200/70 rounded-xl transition-colors cursor-pointer"
            >
              Cancel
            </button>

            <button
              type="button"
              onClick={handleSave}
              disabled={!selectedPhoto}
              className={`px-4 py-2 text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-xs transition-all cursor-pointer ${
                selectedPhoto
                  ? 'bg-[#233B63] hover:bg-[#1a2d4c] text-white'
                  : 'bg-slate-200 text-slate-400 cursor-not-allowed'
              }`}
            >
              <Check className="w-3.5 h-3.5" /> {saveButtonLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
