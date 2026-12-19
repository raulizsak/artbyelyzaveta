"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { PaintingMedia } from "@/lib/catalog";

type Selection = {
  slug: string;
  title: string;
  image: PaintingMedia;
  dimensions: string;
};

export function FeaturedArt({ works }: { works: Selection[] }) {
  const [index, setIndex] = useState(0);
  const reduce = useReducedMotion();
  const { slug, title, image, dimensions } = works[index] ?? works[0];
  const step = (direction: number) =>
    setIndex((i) => (i + direction + works.length) % works.length);
  return (
    <section
      className="hero__art"
      aria-label="Selected paintings"
      onKeyDown={(event) => {
        if (
          works.length < 2 ||
          !["ArrowLeft", "ArrowRight"].includes(event.key)
        )
          return;
        event.preventDefault();
        step(event.key === "ArrowLeft" ? -1 : 1);
      }}
    >
      <Link
        className="hero__frame"
        href={"/shop/" + slug}
        aria-label={"View " + title}
      >
        <AnimatePresence initial={false}>
          <motion.span
            key={slug}
            className="hero__slide"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduce ? 0 : 0.35 }}
          >
            <Image
              alt={image.alt}
              fetchPriority="high"
              loading="eager"
              sizes="(max-width: 900px) 94vw, 52vw"
              src={image.src}
              width={image.width}
              height={image.height}
            />
          </motion.span>
        </AnimatePresence>
      </Link>
      <div className="art-caption">
        <div aria-live="polite" aria-atomic="true">
          <Link href={"/shop/" + slug}>
            {title} <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
          <small>{dimensions}</small>
        </div>
        {works.length > 1 && (
          <div className="art-controls">
            <button
              type="button"
              onClick={() => step(-1)}
              aria-label="Previous painting"
            >
              <ArrowLeft size={18} />
            </button>
            <span>
              {index + 1} / {works.length}
            </span>
            <button
              type="button"
              onClick={() => step(1)}
              aria-label="Next painting"
            >
              <ArrowRight size={18} />
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
