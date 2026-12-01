/**
 * Barrel export untuk konstanta domain, tipe data, dan helper utilitas
 * Kopsika Platform (re-export dari `constants.ts` dan `utils.ts`).
 */
export {
  APPAREL_SIZES,
  DEMO_ACCOUNTS,
  ONLINE_PAYMENT_OPTIONS,
  ORDER_STATUS_META,
  ORDER_STEP_RANK,
  ORDER_TIMELINE_STEPS,
  PRODUCT_CATEGORIES,
} from "./constants.ts";

export type {
  OrderStatus,
  PaymentMethod,
  Product,
  ProductCategory,
  Profile,
  SalesCsvRow,
  ShuAllocationResult,
  ShuInputMember,
  UserRole,
} from "./constants.ts";

/**
 * Barrel export untuk konstanta domain, tipe data, dan helper utilitas
 * Kopsika Platform (re-export dari `constants.ts` dan `utils.ts`).
 */
export {
  calculatePoints,
  calculateProportionalShu,
  formatCompactRupiah,
  formatRupiah,
  formatShortDate,
  formatTimeWib,
  generateSalesCsv,
  buildWibTrendDays,
  getCurrentWibYear,
  getDefaultReportDateRange,
  getInitials,
  getStockStatus,
  isSafeImageUrl,
  isSafeNextPath,
} from "./utils.ts";
