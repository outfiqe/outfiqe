import type { CropSurfaceProps } from "@outfiqe/design-system";

import { FINISH_CROP_LABEL } from "./productPhotoMocks";

const WHOLE_PHOTO = { x: 0, y: 0, width: 100, height: 100 };

export const CropSurfaceStub = ({ onCropComplete, overlay }: CropSurfaceProps) => (
  <div>
    <button type="button" onClick={() => onCropComplete(WHOLE_PHOTO)}>
      {FINISH_CROP_LABEL}
    </button>
    {overlay}
  </div>
);
