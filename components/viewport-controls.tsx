"use client";

import IconButton from "@/components/icon-button";
import { type Ref } from "react";
import type { ReactZoomPanPinchRef } from "react-zoom-pan-pinch";

interface ViewportControlsProps {
  transformRef: Ref<ReactZoomPanPinchRef>;
  onFit: () => void;
}

export default function ViewportControls({
  transformRef,
  onFit,
}: ViewportControlsProps) {
  const getRef = () =>
    (transformRef as { current: ReactZoomPanPinchRef | null })?.current ?? null;

  return (
    <div className="toolbar flex flex-col gap-1">
      <IconButton
        icon="zoom-in"
        label="Zoom in"
        onClick={() => getRef()?.zoomIn()}
      />
      <IconButton
        icon="zoom-out"
        label="Zoom out"
        onClick={() => getRef()?.zoomOut()}
      />
      <IconButton icon="zoom-to-fit" label="Fit to screen" onClick={onFit} />
    </div>
  );
}
