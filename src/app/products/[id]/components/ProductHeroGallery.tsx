"use client";

import { useState } from "react";

interface ProductHeroGalleryProps {
  title: string;
  coverImage: string;
  galleryImages: string[];
  hasSamples?: boolean;
}

export default function ProductHeroGallery({
  title,
  coverImage,
  galleryImages,
  hasSamples = false,
}: ProductHeroGalleryProps) {
  const gallery = galleryImages && galleryImages.length > 0 ? galleryImages : [coverImage];
  const [activeImage, setActiveImage] = useState(coverImage);
  const [isZoomed, setIsZoomed] = useState(false);

  return (
    <>
      <div className="lg:col-span-6 min-w-0 flex flex-col gap-space-md">
        {/* Main Book Stage */}
        <div className="relative w-full bg-surface-deep p-4 sm:p-space-lg lg:p-space-2xl flex flex-col items-center justify-center min-h-[340px] sm:min-h-[460px] lg:min-h-[540px] overflow-hidden group shadow-2xl">
          {/* Background Glow Element */}
          <div className="absolute -top-24 -left-24 w-64 sm:w-80 h-64 sm:h-80 rounded-full bg-primary-container/10 blur-3xl pointer-events-none"></div>

          {/* Realistic Editorial Book Mockup with Spine Depth */}
          <div className="relative w-full flex items-center justify-center transition-transform duration-500 ease-out group-hover:scale-[1.02]">
            <div className="absolute -bottom-6 w-[80%] h-8 bg-surface-container-lowest/80 blur-xl pointer-events-none"></div>

            {/* Book Construct: Spine + Front Cover */}
            <div className="flex items-stretch shadow-2xl max-w-full">
              <div className="w-4 sm:w-5 md:w-7 bg-surface-container-highest flex flex-col justify-between items-center py-4 sm:py-6 px-0.5 shadow-inner shrink-0">
                <span className="font-label-sm text-[7px] sm:text-[8px] uppercase tracking-widest text-text-muted [writing-mode:vertical-rl] rotate-180">
                  TML STUDIO
                </span>
                <span className="font-headline-sm text-[9px] sm:text-[11px] font-bold text-text-editorial [writing-mode:vertical-rl] rotate-180 tracking-widest">
                  DIGITAL EDITION
                </span>
                <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-primary-container"></span>
              </div>

              <div className="w-[230px] sm:w-[320px] md:w-[350px] max-w-[calc(100vw-5.5rem)] aspect-[1/1.42] bg-surface-card relative overflow-hidden flex flex-col justify-between">
                <img
                  className="absolute inset-0 w-full h-full object-cover transition-opacity duration-300"
                  alt={title}
                  src={activeImage}
                />
                <div className="absolute inset-0 bg-gradient-to-tr from-surface-deep/30 via-transparent to-primary/10 pointer-events-none"></div>

                {/* Zoom trigger placed cleanly at bottom-right so title stays clear */}
                <button
                  type="button"
                  onClick={() => setIsZoomed(true)}
                  className="absolute bottom-2 right-2 bg-surface-deep/90 text-text-editorial hover:text-primary-container px-2.5 py-1 text-[10px] font-label-sm uppercase flex items-center gap-1 backdrop-blur-sm shadow-md transition-colors"
                >
                  <span className="material-symbols-outlined text-[14px]">fullscreen</span>
                  <span>Zoom</span>
                </button>
              </div>
            </div>
          </div>

          {hasSamples && (
            <div className="mt-space-md sm:mt-space-lg z-10 flex items-center gap-space-sm">
              <a
                className="inline-flex items-center gap-space-2xs px-space-sm py-1.5 bg-surface-variant hover:bg-surface-card text-text-editorial font-label-sm text-label-sm uppercase tracking-wider transition-colors"
                href="#spread-preview"
              >
                <span className="material-symbols-outlined text-primary-container text-[16px]">
                  menu_book
                </span>
                <span>View Inside Pages</span>
              </a>
            </div>
          )}
        </div>

        {/* Carousel Thumbnails */}
        {gallery.length > 1 && (
          <div className="grid grid-cols-4 sm:grid-cols-5 gap-space-xs">
            {gallery.slice(0, 5).map((img, idx) => (
              <button
                type="button"
                key={idx}
                onClick={() => setActiveImage(img)}
                className={`thumb-btn flex flex-col items-center gap-1 p-1.5 sm:p-space-xs hover:bg-surface-card-hover text-left transition-colors ${
                  activeImage === img
                    ? "bg-surface-card ring-1 ring-border-active"
                    : "bg-surface-deep"
                }`}
              >
                <div className="w-full aspect-[3/4] bg-surface-canvas overflow-hidden">
                  <img
                    className="w-full h-full object-cover"
                    src={img}
                    alt={`Preview ${idx + 1}`}
                  />
                </div>
                <span className="font-label-sm text-[9px] uppercase tracking-wider text-text-editorial truncate w-full text-center">
                  0{idx + 1}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* LIGHTBOX MODAL FOR ZOOM PREVIEW */}
      {isZoomed && (
        <div
          className="fixed inset-0 z-[100] bg-surface-deep/95 backdrop-blur-md flex items-center justify-center p-3 sm:p-space-md"
          onClick={() => setIsZoomed(false)}
        >
          <div
            className="relative bg-surface-canvas max-w-2xl w-full p-4 sm:p-space-lg shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setIsZoomed(false)}
              className="absolute top-3 right-3 text-text-muted hover:text-text-editorial text-label-md uppercase flex items-center gap-1"
            >
              <span className="material-symbols-outlined">close</span> Close
            </button>
            <div className="w-full aspect-[3/4] bg-surface-deep mt-space-md overflow-hidden flex items-center justify-center">
              <img
                className="w-full h-full object-contain"
                alt="High-resolution zoomed view"
                src={activeImage}
              />
            </div>
            <div className="mt-space-sm text-center font-mono text-[11px] text-text-muted uppercase truncate">
              Preview • {title}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
