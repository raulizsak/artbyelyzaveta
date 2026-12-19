"use client";

import Image from "next/image";
import { ArrowLeft, ArrowRight, Expand, Sofa } from "lucide-react";
import { useCallback, useEffect, useMemo, useState, useRef } from "react";
import { motion, useReducedMotion } from "motion/react";
import BasicModal from "@/components/smoothui/basic-modal";
import type { Painting } from "@/lib/catalog";

export function ProductGallery({ painting }: { painting: Painting }) {
  const [active, setActive] = useState(0);
  const [lightbox, setLightbox] = useState(false);
  const [roomPreview, setRoomPreview] = useState(false);
  const [roomIndex, setRoomIndex] = useState(0);
  const media = painting.media;
  const current = media[active];
  const rooms = useMemo(
    () => media.filter((item) => item.kind === "room"),
    [media],
  );
  const currentRoom = rooms[roomIndex] ?? null;
  const reduce = useReducedMotion();
  const start = useRef<{
    x: number;
    y: number;
    time: number;
    moved: boolean;
  } | null>(null);
  const pendingTap = useRef<number | undefined>(undefined);
  const clearTap = useCallback(
    () => window.clearTimeout(pendingTap.current),
    [],
  );
  useEffect(() => clearTap, [clearTap]);
  const step = (delta: number) =>
    setActive((i) => (i + delta + media.length) % media.length);
  // Touch browsers may leave focus on the document after tapping a modal button.
  useEffect(() => {
    if (!lightbox) return;
    function move(event: KeyboardEvent) {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      const delta = event.key === "ArrowLeft" ? -1 : 1;
      setActive((i) => (i + delta + media.length) % media.length);
    }
    document.addEventListener("keydown", move);
    return () => document.removeEventListener("keydown", move);
  }, [lightbox, media.length]);
  const swipe = {
    onTouchStart(event: React.TouchEvent) {
      clearTap();
      const point = event.touches[0];
      start.current =
        event.touches.length === 1
          ? {
              x: point.clientX,
              y: point.clientY,
              time: event.timeStamp,
              moved: false,
            }
          : null;
    },
    onTouchMove(event: React.TouchEvent) {
      const origin = start.current;
      if (!origin) return;
      const point = event.touches[0];
      if (Math.hypot(point.clientX - origin.x, point.clientY - origin.y) > 8)
        origin.moved = true;
    },
    onTouchCancel() {
      start.current = null;
    },
    onTouchEnd(event: React.TouchEvent) {
      if (!start.current) return;
      const point = event.changedTouches[0];
      const dx = point.clientX - start.current.x;
      const dy = point.clientY - start.current.y;
      const tap =
        !start.current.moved &&
        Math.hypot(dx, dy) <= 8 &&
        event.timeStamp - start.current.time < 350;
      start.current = null;
      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.5)
        step(dx < 0 ? 1 : -1);
      else if (tap && !lightbox) {
        // Chromium can suppress the click on the first tap after a fast swipe.
        // Let a normal click win, then handle only a missed single-finger tap.
        pendingTap.current = window.setTimeout(() => setLightbox(true), 120);
      }
    },
  };

  return (
    <div
      className="product-gallery"
      onKeyDown={(event) => {
        if (
          !lightbox &&
          !roomPreview &&
          (event.key === "ArrowLeft" || event.key === "ArrowRight")
        ) {
          event.preventDefault();
          step(event.key === "ArrowRight" ? 1 : -1);
        }
      }}
    >
      <div className="product-gallery__main" {...swipe}>
        <button
          aria-label="Open image full screen"
          onClick={() => {
            clearTap();
            setLightbox(true);
          }}
          type="button"
        >
          <Image
            alt={current.alt}
            fetchPriority="high"
            height={current.height}
            loading="eager"
            sizes="(max-width: 900px) 100vw, 58vw"
            src={current.src}
            width={current.width}
          />
          <span>
            <Expand aria-hidden="true" size={16} /> View larger
          </span>
        </button>
      </div>
      <div aria-label="Painting views" className="product-gallery__thumbs">
        {media.map((image, index) => (
          <button
            aria-label={`Show view ${index + 1}`}
            aria-pressed={active === index}
            key={image.src}
            onClick={() => setActive(index)}
            type="button"
          >
            <Image alt="" height={110} src={image.thumbnailSrc} width={110} />
          </button>
        ))}
      </div>
      {rooms.length ? (
        <button
          className="room-preview-button"
          onClick={() => setRoomPreview(true)}
          type="button"
        >
          <Sofa aria-hidden="true" size={18} /> Preview in a room
        </button>
      ) : null}

      <BasicModal
        isOpen={lightbox}
        onClose={() => setLightbox(false)}
        size="full"
        title={`${painting.title} — view ${active + 1}`}
      >
        <motion.div
          className="lightbox-image"
          key={current.src}
          initial={reduce ? false : { opacity: 0.6, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.23 }}
          {...swipe}
        >
          <Image
            alt={current.alt}
            height={current.height}
            sizes="90vw"
            src={current.largeSrc}
            width={current.width}
          />
        </motion.div>
        {media.length > 1 && (
          <div className="gallery-nav">
            <button
              type="button"
              aria-label="Previous view"
              onClick={() => step(-1)}
            >
              <ArrowLeft size={18} />
            </button>
            <span aria-live="polite">
              {active + 1} / {media.length}
            </span>
            <button
              type="button"
              aria-label="Next view"
              onClick={() => step(1)}
            >
              <ArrowRight size={18} />
            </button>
          </div>
        )}
      </BasicModal>

      <BasicModal
        isOpen={roomPreview}
        onClose={() => setRoomPreview(false)}
        size="full"
        title="See it in a room"
      >
        <p className="modal-intro">
          Room previews illustrate scale and styling. Any frame shown is for
          illustration only and is not included.
        </p>
        {currentRoom ? (
          <div className="room-preview-single">
            <Image
              alt={currentRoom.alt}
              height={currentRoom.height}
              key={currentRoom.id}
              sizes="(max-width: 700px) 90vw, 70vw"
              src={currentRoom.largeSrc}
              width={currentRoom.width}
            />
            <div
              aria-label="Choose a room setting"
              className="room-preview-choices"
            >
              {rooms.map((image, index) => (
                <button
                  aria-pressed={index === roomIndex}
                  key={image.id}
                  onClick={() => setRoomIndex(index)}
                  type="button"
                >
                  Room {index + 1}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <p>No room previews are available for this painting yet.</p>
        )}
      </BasicModal>
    </div>
  );
}
