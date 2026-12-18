import { ACCOUNT_REOPEN_WINDOW_DAYS } from "@outfiqe/utils";

export const CLOSURE_EXPLANATION_COPY = {
  heading: "Before you close your account",
  hiddenHeading: "What is hidden straight away",
  hiddenItems: ["Your profile.", "Your posts and outfit builds.", "Your comments."],
  deletedHeading: `What is deleted after ${ACCOUNT_REOPEN_WINDOW_DAYS} days`,
  deletedItems: ["Your profile, addresses and photo.", "Your content.", "Your photos."],
  keptHeading: "What we keep",
  keptItems: [
    "Orders, payments and other financial records that the law requires us to keep.",
    "Anything under an open report or a legal hold, until that is resolved.",
    "Your name, email and phone number, in a locked record only authorised staff can open, for legal and fraud-prevention purposes.",
  ],
  reopenHeading: "Changing your mind",
  reopenText: `You can reopen your account within ${ACCOUNT_REOPEN_WINDOW_DAYS} days. We email you a reminder before that time ends.`,
  downloadHeading: "Your data",
  downloadText: "You cannot download your data once your account is closed. Download it first.",
};
