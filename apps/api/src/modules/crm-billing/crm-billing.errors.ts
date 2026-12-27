import { HTTP_STATUS } from "#constants/http.constants.js";
import { AppError } from "#middlewares/error-handler.js";

export const crmBillingErrors = {
  invoiceNotFound: () =>
    new AppError("INVOICE_NOT_FOUND", "Invoice not found.", HTTP_STATUS.NOT_FOUND),
  checkoutChanged: () =>
    new AppError(
      "CHECKOUT_CHANGED",
      "This payment was changed in another tab. Please try again.",
      HTTP_STATUS.CONFLICT,
    ),
};
