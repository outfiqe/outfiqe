import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

export const FINISH_CROP_LABEL = "Finish cropping";

export const choosePhoto = (name: string) => {
  const fileInput = document.querySelector<HTMLInputElement>('input[type="file"]');
  if (!fileInput) throw new Error("No photo input on screen");
  const photo = new File(["x"], name, { type: "image/jpeg" });
  fireEvent.change(fileInput, { target: { files: Object.assign([photo], { item: () => photo }) } });
};

export const chooseAndCropPhoto = async (name: string) => {
  choosePhoto(name);
  await userEvent.click(await screen.findByRole("button", { name: FINISH_CROP_LABEL }));
};
