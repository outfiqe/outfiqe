"use client";

import { BACK_LINK_CLASS_NAME, BackLinkLabel } from "@outfiqe/design-system";
import { Button, CheriqIcon, toast, Tooltip } from "@outfiqe/design-system";
import { ANALYTICS_EVENTS, THRIFT_CONDITION_LABEL } from "@outfiqe/utils";
import { Share2, Shirt, Zap } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import { useTrackView } from "@/features/analytics/hooks/useTrackView";
import { useAuth } from "@/features/auth/context/AuthContext";
import { useAddToCart } from "@/features/cart";
import { saveBuyNowPayload } from "@/features/checkout";
import { ReviewsSection } from "@/features/product-reviews";
import { shareOrCopyLink } from "@/features/pwa";
import { ProductFitSection } from "@/features/size-fit";
import { useToggleWishlist, WORK_ACCOUNT_CANNOT_SAVE_PRODUCT_MESSAGE } from "@/features/wishlist";
import { AppImage } from "@/shared/components/AppImage";
import { useFeatureFlag } from "@/shared/hooks/useFeatureFlag";
import { cn } from "@/shared/lib/cn";

const PRODUCT_IMAGE_SIZES = "(min-width: 1024px) 40vw, 100vw";
const PRODUCT_THUMBNAIL_SIZE = "64px";
const ONLY_ONE_SIZE = 1;

import type { ProductDetail as ProductDetailType } from "../api/productDetailSchemas";
import { ProductInformation } from "./ProductInformation";
import { QuantitySelector } from "./QuantitySelector";
import { ReportProductButton } from "./ReportProductButton";
import { SeenOnCreators } from "./SeenOnCreators";
import { ShippingInfo } from "./ShippingInfo";
import { SizeSelector } from "./SizeSelector";
import { ThriftPurchaseConfirmModal } from "./ThriftPurchaseConfirmModal";
import { TrustLine } from "./TrustLine";

type PendingThriftAction = "cart" | "buy" | null;

type ProductDetailProps = {
  product: ProductDetailType;
};

export const ProductDetail = ({ product }: ProductDetailProps) => {
  const router = useRouter();
  const { isAuthenticated, isShopper, isWorkAccount } = useAuth();
  const canShop = !isAuthenticated || isShopper;
  const wishlistMutation = useToggleWishlist();
  const addToCartMutation = useAddToCart();
  const isSizeFitOn = useFeatureFlag("size_fit");
  useTrackView(
    ANALYTICS_EVENTS.PRODUCT_DETAIL_VIEW,
    {
      product_id: product.id,
      brand_id: product.brand.id,
      product_price_npr: product.effectivePrice,
      is_thrift: product.isThrift,
    },
    product.id,
  );

  const [isSaved, setIsSaved] = useState(product.isSaved);
  const [lastSeenIsSaved, setLastSeenIsSaved] = useState(product.isSaved);
  if (product.isSaved !== lastSeenIsSaved) {
    setLastSeenIsSaved(product.isSaved);
    setIsSaved(product.isSaved);
  }

  const [pendingThriftAction, setPendingThriftAction] = useState<PendingThriftAction>(null);
  const [hasConfirmedThriftPurchase, setHasConfirmedThriftPurchase] = useState(false);

  const availableSizes = product.sizes.filter((size) => size.inStock);
  const isSoldOut = availableSizes.length === 0;

  const [firstAvailableSize] = availableSizes;
  const onlyAvailableSizeId =
    availableSizes.length === ONLY_ONE_SIZE && firstAvailableSize ? firstAvailableSize.id : null;
  const [selectedSizeId, setSelectedSizeId] = useState<string | null>(onlyAvailableSizeId);
  const [hasTriedWithoutSize, setHasTriedWithoutSize] = useState(false);
  const sizeOptionsRef = useRef<HTMLDivElement>(null);
  const [quantity, setQuantity] = useState(1);

  const galleryImages =
    product.images.length > 0 ? product.images : product.imageUrl ? [product.imageUrl] : [];
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const activeImage = galleryImages[selectedImageIndex] ?? galleryImages[0];

  const needsSizeChoice = !isSoldOut && !selectedSizeId;
  const shouldShowSizePrompt = needsSizeChoice && hasTriedWithoutSize;
  const canPurchase = !isSoldOut;

  const goToSignIn = () => router.push(`/login?redirect=/product/${product.id}`);
  const gated = (action: () => void) => (isAuthenticated ? action() : goToSignIn());

  const toggleSaved = () => {
    const next = !isSaved;
    setIsSaved(next);
    wishlistMutation.mutate(
      { productId: product.id, saved: isSaved },
      { onError: () => setIsSaved(!next) },
    );
  };

  const shareProduct = async () => {
    const outcome = await shareOrCopyLink({
      title: product.name,
      text: `${product.name} by ${product.brand.name} on Outfiqe`,
      url: `${window.location.origin}/product/${product.id}`,
    });
    if (outcome === "copied") toast.success("Link copied");
    if (outcome === "failed") toast.error("Couldn't share or copy the link");
  };

  const addToCart = () => {
    if (!selectedSizeId) return;
    addToCartMutation.mutate(
      { productId: product.id, sizeId: selectedSizeId, qty: quantity },
      { onSuccess: () => toast.success("Added to your bag.") },
    );
  };

  const buyNow = () => {
    const selectedSize = product.sizes.find((size) => size.id === selectedSizeId);
    if (!selectedSize) return;

    saveBuyNowPayload({
      productId: product.id,
      sizeId: selectedSize.id,
      qty: quantity,
      productName: product.name,
      brandName: product.brand.name,
      imageUrl: activeImage ?? product.imageUrl,
      sizeLabel: selectedSize.label,
      unitPrice: product.effectivePrice,
    });
    router.push("/checkout?buyNow=1");
  };

  const promptForSize = () => {
    setHasTriedWithoutSize(true);
    sizeOptionsRef.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
  };

  const requestPurchase = (action: "cart" | "buy") => {
    if (!selectedSizeId) {
      promptForSize();
      return;
    }
    if (product.isThrift && !hasConfirmedThriftPurchase) {
      setPendingThriftAction(action);
      return;
    }
    if (action === "cart") addToCart();
    else buyNow();
  };

  const confirmThriftPurchase = () => {
    setHasConfirmedThriftPurchase(true);
    const action = pendingThriftAction;
    setPendingThriftAction(null);
    if (action === "cart") addToCart();
    else if (action === "buy") buyNow();
  };

  const scrollToSeenOn = () => {
    document.getElementById("seen-on-creators")?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 pt-6 sm:px-6 lg:px-8">
      <button type="button" onClick={() => router.back()} className={BACK_LINK_CLASS_NAME}>
        <BackLinkLabel>Back</BackLinkLabel>
      </button>

      <div className="grid grid-cols-1 gap-8 pb-10 lg:grid-cols-2 lg:gap-14">
        {/* Zone 1: official product photography — the brand's, never mixed with creator photos. */}
        <div>
          <div className="relative flex aspect-4/5 items-center justify-center overflow-hidden rounded-2xl bg-muted">
            {activeImage ? (
              <AppImage
                src={activeImage}
                image={selectedImageIndex === 0 ? product.image : undefined}
                alt={product.name}
                fill
                sizes={PRODUCT_IMAGE_SIZES}
                eager
              />
            ) : (
              <Shirt className="size-20 text-foreground/25" strokeWidth={1} />
            )}
          </div>

          {galleryImages.length > 1 && (
            <div className="mt-3 flex gap-2.5">
              {galleryImages.map((image, index) => (
                <button
                  key={image}
                  type="button"
                  onClick={() => setSelectedImageIndex(index)}
                  aria-label={`Show photo ${index + 1}`}
                  aria-current={index === selectedImageIndex}
                  className={cn(
                    "relative aspect-square w-16 shrink-0 overflow-hidden rounded-lg border bg-muted transition-colors",
                    index === selectedImageIndex ? "border-foreground" : "border-transparent",
                  )}
                >
                  <AppImage src={image} alt="" fill sizes={PRODUCT_THUMBNAIL_SIZE} />
                </button>
              ))}
            </div>
          )}
        </div>

        <div>
          <Link
            href={`/brand/${product.brand.id}`}
            prefetch={false}
            className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground transition-colors hover:text-primary-strong"
          >
            {product.brand.name} →
          </Link>
          <h1 className="mt-2 font-display text-2xl font-extrabold uppercase leading-tight tracking-tight text-foreground sm:text-3xl">
            {product.name}
          </h1>
          {product.isThrift && (
            <div className="mt-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-thrift/10 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-thrift-strong">
                Thrift
                {product.thriftConditionRating && (
                  <>
                    <span aria-hidden>·</span>
                    {THRIFT_CONDITION_LABEL[product.thriftConditionRating]}
                  </>
                )}
              </span>
              {product.thriftConditionNotes && (
                <p className="mt-1.5 text-xs text-muted-foreground">
                  {product.thriftConditionNotes}
                </p>
              )}
            </div>
          )}
          {product.discountPercent ? (
            <div className="mt-3 flex items-center gap-2">
              <p className="font-display text-xl font-semibold text-foreground">
                Rs. {product.effectivePrice.toLocaleString()}
              </p>
              <p className="text-sm text-muted-foreground line-through">
                Rs. {product.price.toLocaleString()}
              </p>
              <span className="rounded bg-destructive/10 px-1.5 py-0.5 text-[11px] font-bold text-destructive">
                {product.discountPercent}% OFF
              </span>
            </div>
          ) : (
            <p className="mt-3 font-display text-xl font-semibold text-foreground">
              Rs. {product.price.toLocaleString()}
            </p>
          )}

          <TrustLine
            wornByCount={product.wornByCount}
            creators={product.seenOnCreators}
            onClick={scrollToSeenOn}
          />

          <SizeSelector
            ref={sizeOptionsRef}
            sizes={product.sizes}
            selected={selectedSizeId}
            onSelect={setSelectedSizeId}
            isDisabled={!canShop}
            isMissingChoice={shouldShowSizePrompt}
          />
          {isSizeFitOn && product.hasSizeChart && (
            <ProductFitSection
              productName={product.name}
              sizes={product.sizes}
              isStretchable={product.isStretchable}
              selectedSizeId={selectedSizeId}
              onSelectSize={setSelectedSizeId}
            />
          )}

          <QuantitySelector
            quantity={quantity}
            onChange={setQuantity}
            isDisabled={isSoldOut || !canShop}
          />

          <div className="mt-5 flex flex-wrap gap-2.5">
            {canShop && (
              <div className="flex min-w-0 flex-[1_1_15rem] gap-2.5">
                <Button
                  variant="outline"
                  className="flex-1"
                  disabled={!canPurchase}
                  isLoading={addToCartMutation.isPending}
                  onClick={() => gated(() => requestPurchase("cart"))}
                >
                  Add to bag
                </Button>
                <Button
                  className="flex-1"
                  disabled={!canPurchase}
                  onClick={() => gated(() => requestPurchase("buy"))}
                >
                  <Zap className="size-4" />
                  Buy now
                </Button>
              </div>
            )}
            <div className="flex shrink-0 gap-2.5">
              {isWorkAccount ? (
                <Tooltip content={WORK_ACCOUNT_CANNOT_SAVE_PRODUCT_MESSAGE}>
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label="Stash"
                    disabled
                    className="size-11 shrink-0"
                  >
                    <CheriqIcon className="size-[18px]" />
                  </Button>
                </Tooltip>
              ) : (
                <Button
                  variant="outline"
                  size="icon"
                  aria-pressed={isSaved}
                  aria-label="Stash"
                  onClick={() => gated(toggleSaved)}
                  disabled={wishlistMutation.isPending}
                  className={cn("size-11 shrink-0", isSaved && "border-primary text-primary")}
                >
                  <CheriqIcon className="size-[18px]" isCheriqed={isSaved} />
                </Button>
              )}
              <Button
                variant="outline"
                size="icon"
                aria-label="Share"
                onClick={() => void shareProduct()}
                className="size-11 shrink-0"
              >
                <Share2 className="size-[18px]" />
              </Button>
            </div>
          </div>
          {!canShop ? (
            <p className="mt-2 text-xs text-muted-foreground">
              Shopping is available on customer accounts.
            </p>
          ) : isSoldOut ? (
            <p className="mt-2 text-sm font-semibold text-foreground">
              {product.isThrift ? "Sold — this one-of-a-kind piece is gone" : "Out of stock"}
            </p>
          ) : shouldShowSizePrompt ? (
            <p role="alert" className="mt-2 text-xs text-destructive">
              Select a size to continue.
            </p>
          ) : null}

          <ShippingInfo />

          <ProductInformation product={product} />

          <ReportProductButton productId={product.id} onSignInRequired={goToSignIn} />
        </div>
      </div>

      <SeenOnCreators productId={product.id} creators={product.seenOnCreators} />

      <ReviewsSection productId={product.id} initialRatingSummary={product} />

      {pendingThriftAction && (
        <ThriftPurchaseConfirmModal
          conditionRating={product.thriftConditionRating}
          conditionNotes={product.thriftConditionNotes}
          onConfirm={confirmThriftPurchase}
          onCancel={() => setPendingThriftAction(null)}
        />
      )}
    </div>
  );
};
