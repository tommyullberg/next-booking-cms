export type AdminTab =
  | "dashboard"
  | "sections"
  | "pages"
  | "page-editor"
  | "navigation-menus"
  | "media"
  | "categories"
  | "administrators"
  | "settings"
  | "bookings-dashboard"
  | "bookings"
  | "objects"
  | "prices-availability"
  | "object-prices"
  | "landlords"
  | "optionals"
  | "amenities"
  | "mail-templates"
  | "booking-settings"
  | "discrepancies";

export type PageStatus = "NEW" | "PUBLISHED" | "ARCHIVED";

export * from "./preferences";

