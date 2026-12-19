import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Brush, Frame, ShieldCheck } from "lucide-react";
import SmoothButton from "@/components/ui/smoothui/smooth-button";
import { paintingDimensions } from "@/lib/catalog";
import { getPaintings } from "@/lib/catalog-data";
import { FeaturedArt } from "@/components/featured-art";
import { PaintingCard } from "@/components/painting-card";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Original oil paintings from Melbourne",
  alternates: { canonical: "/home" },
};

export default async function HomePage() {
  const paintings = await getPaintings();
  const available = paintings.filter((item) => item.status === "available");
  const selection = (available.length ? available : paintings).slice(0, 4);
  if (!selection.length) {
    return (
      <main className="page-shell shell" id="main-content">
        <header className="page-intro">
          <p className="eyebrow">Oil paintings · Melbourne, Australia</p>
          <h1>Original oil paintings by a Ukrainian artist.</h1>
          <p>New original works are being prepared for the collection.</p>
        </header>
      </main>
    );
  }
  const highlights = available.slice(1, 4);
  return (
    <main id="main-content">
      <section className="hero shell">
        <div className="hero__copy">
          <p className="eyebrow">Elyzaveta Izsak · Melbourne, Australia</p>
          <h1>
            Original oil paintings by a <em>Ukrainian artist.</em>
          </h1>
          <p className="hero__lede">
            A river before rain, white petals in shadow, cattle in the last
            light of day. Explore Elyzaveta’s landscapes and still lifes.
          </p>
          <div className="button-row">
            <SmoothButton
              asChild
              className="cta cta--primary"
              size="lg"
              variant="solid"
            >
              <Link href="/shop">Shop Original Paintings</Link>
            </SmoothButton>
            <SmoothButton
              asChild
              className="cta cta--secondary"
              size="lg"
              variant="outline"
            >
              <Link href="/commissions">Commission a Painting</Link>
            </SmoothButton>
          </div>
        </div>
        <FeaturedArt
          works={selection.map((p) => ({
            slug: p.slug,
            title: p.title,
            image: p.media[0],
            dimensions: paintingDimensions(p),
          }))}
        />
      </section>

      <section className="trust-strip shell" aria-label="Artwork assurances">
        <span>
          <Brush aria-hidden="true" /> One-of-one original
        </span>
        <span>
          <Frame aria-hidden="true" /> Ready to hang
        </span>
        <span>
          <ShieldCheck aria-hidden="true" /> Certificate included
        </span>
      </section>

      {highlights.length > 0 && (
        <section className="featured shell">
          <div className="section-heading">
            <div>
              <p className="eyebrow">From the studio</p>
              <h2>Available paintings</h2>
            </div>
            <Link className="text-link" href="/shop">
              Shop all <ArrowRight aria-hidden="true" size={16} />
            </Link>
          </div>
          <div className="studio-works">
            {highlights.map((p) => (
              <PaintingCard key={p.id} painting={p} />
            ))}
          </div>
        </section>
      )}

      <section className="editorial-split shell">
        <div className="editorial-split__image">
          <Image
            alt="Elyzaveta standing in a leafy garden"
            fill
            sizes="(max-width: 800px) 100vw, 48vw"
            src="/optimized/artist/lisa-portrait-main.webp"
          />
        </div>
        <div className="editorial-split__copy">
          <p className="eyebrow">Meet the artist</p>
          <h2>Meet Elyzaveta Izsak</h2>
          <p>
            In her Melbourne studio, Elyzaveta paints the way light changes a
            familiar place. Look closely at a field or a riverbank and you’ll
            find individual strokes of ochre, grey and green.
          </p>
          <Link className="view-painting" href="/about">
            About Elyzaveta <ArrowRight aria-hidden="true" size={18} />
          </Link>
        </div>
      </section>

      <section className="commission-banner shell">
        <div>
          <p className="eyebrow">Made for your story</p>
          <h2>Have a place or memory you would love painted?</h2>
        </div>
        <div className="commission-banner__process">
          <p className="eyebrow">How it works</p>
          <ol>
            <li>
              <span>01</span>
              <div>
                <strong>Share your idea</strong>
                <p>
                  Tell Elyzaveta about the place, memory, atmosphere or image
                  you would like painted.
                </p>
              </div>
            </li>
            <li>
              <span>02</span>
              <div>
                <strong>Receive a personal quote</strong>
                <p>
                  Size, complexity, timing and pricing are considered
                  individually.
                </p>
              </div>
            </li>
            <li>
              <span>03</span>
              <div>
                <strong>Approve &amp; begin</strong>
                <p>
                  If you would like to proceed, the commission is confirmed
                  before work begins.
                </p>
              </div>
            </li>
          </ol>
          <p className="commission-banner__prompt">
            You can send a reference photo with your enquiry.
          </p>
          <SmoothButton
            asChild
            className="cta cta--secondary-light"
            size="lg"
            variant="outline"
          >
            <Link href="/commissions">
              Explore Commission <ArrowRight aria-hidden="true" size={17} />
            </Link>
          </SmoothButton>
        </div>
      </section>
    </main>
  );
}
