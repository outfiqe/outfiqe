import { ACCOUNT_REOPEN_WINDOW_DAYS } from "@outfiqe/utils";

export const CLOSURE_EXPLANATION_COPY = {
  heading: "Before you close your account",
  hiddenHeading: "What is hidden straight away",
  hiddenItems: ["Your profile.", "Your posts and outfit builds.", "Your comments."],
  deletedHeading: `What is deleted after ${ACCOUNT_REOPEN_WINDOW_DAYS} days`,
  deletedItems: ["Your personal details.", "Your content.", "Your photos."],
  keptHeading: "What we keep",
  keptItems: [
    "Orders, payments and other financial records that the law requires us to keep.",
    "Anything under an open report or a legal hold, until that is resolved.",
  ],
  moneyOwedHeading: "Money you are owed",
  moneyOwedText:
    "After the reopen window we pay what you are owed to the verified bank account you choose below. We will email you about the payout.",
  reopenHeading: "Changing your mind",
  reopenText: `You can reopen your account within ${ACCOUNT_REOPEN_WINDOW_DAYS} days. We email you a reminder before that time ends.`,
  downloadHeading: "Your data",
  downloadText: "You cannot download your data once your account is closed. Download it first.",
};
