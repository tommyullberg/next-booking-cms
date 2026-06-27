"use client";

import React, { useState, useEffect } from "react";
import {
  useAvailabilitySearchQuery,
  useCreateBookingMutation,
  useBookingObjectsQuery,
  useBookingSettingsQuery,
} from "./hooks";
import {
  Search,
  Users,
  Calendar,
  Dog,
  Sparkles,
  CheckCircle2,
  Loader2,
  ArrowRight,
  Home,
} from "lucide-react";
import { SearchMatchItem } from "./types";
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  DatePicker,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  FormField,
  Loader,
} from "@cms/components/ui";
import {
  usePublicLocale,
  usePublicTranslations,
} from "@cms/i18n/public/provider";
import { getPublicIntlTag } from "@cms/i18n/public/get-public-messages";

/** Minimum time (in ms) to display the search loader animation when triggered */
export const MIN_SEARCH_LOADER_DURATION_MS = 900;

export interface AvailabilitySearchProps {
  onSelectBooking?: (item: SearchMatchItem) => void;
  className?: string;
  initialObjectId?: string;
}

/**
 * Calculates the next turnover day strictly after today and spans 1 week (7 nights) until the following turnover day.
 */
function getInitialTurnoverDates(turnoverDay: "SUNDAY" | "SATURDAY" = "SUNDAY") {
  const targetDayOfWeek = turnoverDay === "SATURDAY" ? 6 : 0;
  const now = new Date();

  // Days until next turnover day strictly after today (1 to 7 days ahead)
  const daysUntilNext = (targetDayOfWeek - now.getDay() + 7) % 7 || 7;
  const start = new Date(now);
  start.setDate(now.getDate() + daysUntilNext);

  // End date is exactly 7 days after start date
  const end = new Date(start);
  end.setDate(start.getDate() + 7);

  return {
    startDate: start.toISOString().split("T")[0],
    endDate: end.toISOString().split("T")[0],
  };
}

export function AvailabilitySearch({
  onSelectBooking,
  className = "",
  initialObjectId,
}: AvailabilitySearchProps) {
  const publicLocale = usePublicLocale();
  const t = usePublicTranslations("availabilitySearch");
  const intlTag = getPublicIntlTag(publicLocale);

  // Fetch available booking units and global booking settings
  const { data: bookingObjects = [] } = useBookingObjectsQuery();
  const { data: bookingSettings } = useBookingSettingsQuery();

  const [datesManuallyModified, setDatesManuallyModified] = useState(false);
  const [startDate, setStartDate] = useState(() => getInitialTurnoverDates().startDate);
  const [endDate, setEndDate] = useState(() => getInitialTurnoverDates().endDate);
  const [guests, setGuests] = useState(2);
  const [pets, setPets] = useState(0);
  const [flexDays, setFlexDays] = useState(2);
  const [selectedObjectId, setSelectedObjectId] = useState<string>(initialObjectId || "all");
  const [searchTriggered, setSearchTriggered] = useState(false);

  const [bookingModalItem, setBookingModalItem] = useState<SearchMatchItem | null>(null);
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [bookingSuccess, setBookingSuccess] = useState(false);
  const [isAnimatingSearch, setIsAnimatingSearch] = useState(false);

  const createMutation = useCreateBookingMutation();

  // Adjust default start and end dates based on effective turnover day until user manually changes them
  useEffect(() => {
    if (!datesManuallyModified && !searchTriggered) {
      const selectedObj = bookingObjects.find((b: any) => String(b.id) === selectedObjectId);
      const objTurnover = selectedObj?.price_matrix?.booking_settings?.defaultTurnoverDay;
      const effectiveTurnover = objTurnover || bookingSettings?.defaultTurnoverDay || "SUNDAY";
      const { startDate: newStart, endDate: newEnd } = getInitialTurnoverDates(effectiveTurnover);
      setStartDate(newStart);
      setEndDate(newEnd);
    }
  }, [bookingSettings, selectedObjectId, bookingObjects, datesManuallyModified, searchTriggered]);

  // Check URL query parameters for objectId / unit on initial load (only selects object, no auto-search)
  useEffect(() => {
    if (typeof window !== "undefined") {
      const urlParams = new URLSearchParams(window.location.search);
      const urlObj = urlParams.get("objectId") || urlParams.get("unit") || urlParams.get("object");
      if (urlObj) {
        setSelectedObjectId(urlObj);
      }
    }
  }, []);

  // When booking objects load, match slug or ID if an object parameter was provided
  useEffect(() => {
    if (typeof window !== "undefined" && bookingObjects.length > 0) {
      const urlParams = new URLSearchParams(window.location.search);
      const urlObj = urlParams.get("objectId") || urlParams.get("unit") || urlParams.get("object");
      if (urlObj) {
        const found = bookingObjects.find((b: any) => String(b.id) === urlObj || b.slug === urlObj);
        if (found) {
          setSelectedObjectId(String(found.id));
        }
      }
    }
  }, [bookingObjects]);

  const { data, isLoading, isFetching, refetch } = useAvailabilitySearchQuery({
    startDate,
    endDate,
    guests,
    pets,
    flexDays,
    objectId: selectedObjectId !== "all" ? selectedObjectId : undefined,
    enabled: searchTriggered,
  });

  const isSearching = isLoading || isFetching || isAnimatingSearch;

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchTriggered) {
      refetch();
    } else {
      setSearchTriggered(true);
    }
    if (MIN_SEARCH_LOADER_DURATION_MS > 0) {
      setIsAnimatingSearch(true);
      setTimeout(() => {
        setIsAnimatingSearch(false);
      }, MIN_SEARCH_LOADER_DURATION_MS);
    }
  };

  const handleBookItem = (item: SearchMatchItem) => {
    if (onSelectBooking) {
      onSelectBooking(item);
    } else {
      setBookingModalItem(item);
    }
  };

  const handleConfirmBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingModalItem) return;

    await createMutation.mutateAsync({
      objectId: bookingModalItem.object.id,
      startDate: bookingModalItem.startDate,
      endDate: bookingModalItem.endDate,
      customerName,
      customerEmail,
      customerPhone,
      guestsCount: guests,
      petsCount: pets,
    });

    setBookingSuccess(true);
    setTimeout(() => {
      setBookingSuccess(false);
      setBookingModalItem(null);
    }, 3000);
  };

  return (
    <div className={`space-y-8 ${className}`}>
      {/* Search Input Bar - split into two spacious rows */}
      <form
        onSubmit={handleSearch}
        className="rounded-3xl border border-neutral-300 bg-neutral-100 p-6 shadow-xl shadow-black/10 dark:border-slate-800 dark:bg-slate-900/95 dark:shadow-2xl grid grid-cols-1 md:grid-cols-3 gap-4 items-end transition-colors"
      >
        {/* Row 1, Column 1: Unit / Object Selector */}
        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-700 dark:text-slate-400 mb-1 flex items-center gap-1.5">
            <Home className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
            <span>{t("accommodationLabel")}</span>
          </label>
          <select
            value={selectedObjectId}
            onChange={(e) => {
              const val = e.target.value;
              setSelectedObjectId(val);
              if (typeof window !== "undefined") {
                const url = new URL(window.location.href);
                if (val && val !== "all") {
                  url.searchParams.set("objectId", val);
                } else {
                  url.searchParams.delete("objectId");
                  url.searchParams.delete("unit");
                  url.searchParams.delete("object");
                }
                window.history.replaceState({}, "", url.toString());
              }
            }}
            className="w-full rounded-xl border border-neutral-400/80 dark:border-slate-700 bg-white dark:bg-slate-950/70 p-2.5 text-xs font-medium text-neutral-900 dark:text-white focus:outline-none focus:border-sky-500 transition-colors"
          >
            <option value="all" className="bg-white dark:bg-slate-900 text-neutral-900 dark:text-white">
              {t("allUnits")}
            </option>
            {bookingObjects.map((obj: any) => (
              <option
                key={obj.id}
                value={String(obj.id)}
                className="bg-white dark:bg-slate-900 text-neutral-900 dark:text-white"
              >
                {obj.name}
              </option>
            ))}
          </select>
        </div>

        {/* Row 1, Column 2: Check-in Date */}
        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-700 dark:text-slate-400 mb-1 flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
            <span>{t("checkInLabel")}</span>
          </label>
          <DatePicker
            value={startDate}
            onChange={(val) => {
              setStartDate(val);
              setDatesManuallyModified(true);
            }}
            locale={publicLocale}
            allowClear={false}
            minDate={new Date().toISOString().split("T")[0]}
          />
        </div>

        {/* Row 1, Column 3: Check-out Date */}
        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-700 dark:text-slate-400 mb-1 flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
            <span>{t("checkOutLabel")}</span>
          </label>
          <DatePicker
            value={endDate}
            onChange={(val) => {
              setEndDate(val);
              setDatesManuallyModified(true);
            }}
            locale={publicLocale}
            allowClear={false}
            minDate={startDate}
          />
        </div>

        {/* Row 2, Column 1: Guests & Pets */}
        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-700 dark:text-slate-400 mb-1 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
            <span>{t("guestsPetsLabel")}</span>
          </label>
          <div className="grid grid-cols-2 gap-1.5">
            <select
              value={guests}
              onChange={(e) => setGuests(Number(e.target.value))}
              className="w-full rounded-xl border border-neutral-400/80 dark:border-slate-700 bg-white dark:bg-slate-950/70 p-2.5 text-xs font-medium text-neutral-900 dark:text-white focus:outline-none focus:border-sky-500 transition-colors"
            >
              {[1, 2, 3, 4, 5, 6, 8, 10].map((n) => (
                <option key={n} value={n} className="bg-white dark:bg-slate-900 text-neutral-900 dark:text-white">
                  {n === 1 ? t("guestsOptionSingular") : t("guestsOption", { count: n })}
                </option>
              ))}
            </select>
            <select
              value={pets}
              onChange={(e) => setPets(Number(e.target.value))}
              className="w-full rounded-xl border border-neutral-400/80 dark:border-slate-700 bg-white dark:bg-slate-950/70 p-2.5 text-xs font-medium text-neutral-900 dark:text-white focus:outline-none focus:border-sky-500 transition-colors"
            >
              <option value={0} className="bg-white dark:bg-slate-900 text-neutral-900 dark:text-white">{t("noPets")}</option>
              <option value={1} className="bg-white dark:bg-slate-900 text-neutral-900 dark:text-white">{t("onePet")}</option>
              <option value={2} className="bg-white dark:bg-slate-900 text-neutral-900 dark:text-white">{t("twoPets")}</option>
            </select>
          </div>
        </div>

        {/* Row 2, Column 2: Flexible Dates */}
        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-700 dark:text-slate-400 mb-1 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            <span>{t("flexDatesLabel")}</span>
          </label>
          <select
            value={flexDays}
            onChange={(e) => setFlexDays(Number(e.target.value))}
            className="w-full rounded-xl border border-neutral-400/80 dark:border-slate-700 bg-white dark:bg-slate-950/70 p-2.5 text-xs font-medium text-neutral-900 dark:text-white focus:outline-none focus:border-sky-500 transition-colors"
          >
            <option value={0} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">{t("flexExact")}</option>
            <option value={1} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">{t("flexOneDay")}</option>
            <option value={2} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">{t("flexTwoDays")}</option>
            <option value={3} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">{t("flexThreeDays")}</option>
          </select>
        </div>

        {/* Row 2, Column 3: Search Action Button */}
        <div>
          <button
            type="submit"
            disabled={isLoading || isFetching}
            className="h-10 w-full flex items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-sky-600/20 hover:bg-sky-500 transition disabled:opacity-50 cursor-pointer"
          >
            {isSearching ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Search className="w-4 h-4" />
            )}
            <span>{t("searchButton")}</span>
          </button>
        </div>
      </form>

      {/* Results Presentation View */}
      {searchTriggered && (
        <div className="space-y-8">
          {/* Error Banner */}
          {!isSearching && data?.error && (
            <Alert variant="destructive">
              <AlertTitle>{t("searchErrorTitle")}</AlertTitle>
              <AlertDescription>{data.error}</AlertDescription>
            </Alert>
          )}

          {/* 1. Exact Matches */}
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <span className="h-3 w-3 rounded-full bg-emerald-500 inline-block shadow-sm shadow-emerald-500/50" />
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {t("exactMatchesHeading", {
                  count: isSearching ? "..." : data?.exactMatches?.length || 0,
                })}
              </h3>
            </div>

            {isSearching ? (
              <Loader
                variant="scanner"
                theme="emerald"
                label={t("exactLoaderLabel")}
                sublabel={t("exactLoaderSublabel")}
              />
            ) : data?.exactMatches?.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/50 dark:border-slate-800 dark:bg-slate-900/40 p-6 text-center text-xs text-slate-600 dark:text-slate-400">
                {t("noExactMatches")}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {data?.exactMatches.map((item) => (
                  <div
                    key={`${item.object.id}-${item.startDate}`}
                    className="rounded-3xl border border-slate-200 bg-white p-5 shadow-lg dark:border-slate-800 dark:bg-slate-900/95 flex flex-col justify-between transition-colors"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                          {item.object.name}
                        </h4>
                        <span className="rounded-full bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-500/30 px-2.5 py-0.5 text-[11px] font-semibold">
                          {t("availableBadge")}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mb-3">
                        {t("dateRangeNights", {
                          start: item.startDate,
                          end: item.endDate,
                          nights: item.nights,
                        })}{" "}
                        ·{" "}
                        {t("unitSpecs", {
                          beds: item.object.bed_count || 0,
                          sqm: item.object.size_sqm || 140,
                        })}
                      </p>
                    </div>

                    <div className="flex items-center justify-between border-t border-slate-100 dark:border-slate-800 pt-3">
                      <div>
                        <span className="text-xs text-slate-500 dark:text-slate-400">{t("totalPriceLabel")}</span>
                        {item.hasPriceError ? (
                          <div className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                            {item.priceErrorMessage || t("priceMissing")}
                          </div>
                        ) : (
                          <div className="text-base font-bold text-sky-700 dark:text-sky-400 font-mono">
                            {item.totalPrice.toLocaleString(intlTag)} SEK
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleBookItem(item)}
                        disabled={item.hasPriceError}
                        title={item.hasPriceError ? (item.priceErrorMessage || t("cannotBookWithoutPrice")) : undefined}
                        className="flex items-center gap-1.5 rounded-xl bg-sky-700 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-600 transition shadow-md shadow-sky-700/20 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                      >
                        <span>{t("bookNow")}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 2. Alternative Suggestions (+- X days) */}
          {flexDays > 0 && (
            <div className="space-y-4">
              <div className="flex items-center gap-2.5">
                <span className="h-3 w-3 rounded-full bg-amber-500 inline-block shadow-sm shadow-amber-500/50" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {t("alternativesHeading", {
                    days: flexDays,
                    count: isSearching ? "..." : data?.alternatives?.length || 0,
                  })}
                </h3>
              </div>

              {isSearching ? (
                <Loader
                  variant="scanner"
                  theme="amber"
                  label={t("altLoaderLabel", { days: flexDays })}
                  sublabel={t("altLoaderSublabel")}
                />
              ) : data?.alternatives?.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/50 dark:border-slate-800 dark:bg-slate-900/40 p-6 text-center text-xs text-slate-600 dark:text-slate-400">
                  {t("noAlternatives")}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {data?.alternatives.map((item) => (
                    <div
                      key={`alt-${item.object.id}-${item.startDate}`}
                      className="rounded-3xl border border-amber-300/40 bg-amber-50/60 p-5 shadow-lg dark:border-amber-500/30 dark:bg-slate-900/95 flex flex-col justify-between hover:border-amber-500/50 transition-colors"
                    >
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                            {item.object.name}
                          </h4>
                          <span className="rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30 px-2.5 py-0.5 text-[11px] font-semibold">
                            {item.offsetDays && item.offsetDays > 0
                              ? t("offsetDaysPositive", { days: item.offsetDays })
                              : t("offsetDays", { days: item.offsetDays || 0 })}
                          </span>
                        </div>
                        <p className="text-xs text-slate-700 dark:text-slate-300 mb-3">
                          {t("suggestedDateLabel")}{" "}
                          <strong className="font-semibold text-slate-900 dark:text-amber-300">
                            {t("dateRangeNights", {
                              start: item.startDate,
                              end: item.endDate,
                              nights: item.nights,
                            })}
                          </strong>
                        </p>
                      </div>

                      <div className="flex items-center justify-between border-t border-amber-500/20 dark:border-slate-800 pt-3">
                        <div>
                          <span className="text-xs text-slate-500 dark:text-slate-400">{t("totalPriceLabel")}</span>
                          {item.hasPriceError ? (
                            <div className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                              {item.priceErrorMessage || t("priceMissing")}
                            </div>
                          ) : (
                            <div className="text-base font-bold text-slate-900 dark:text-white font-mono">
                              {item.totalPrice.toLocaleString(intlTag)} SEK
                            </div>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => handleBookItem(item)}
                          disabled={item.hasPriceError}
                          title={item.hasPriceError ? (item.priceErrorMessage || t("cannotSelectWithoutPrice")) : undefined}
                          className="flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-500 transition shadow-md shadow-amber-600/20 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                        >
                          <span>{t("selectDates")}</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Booking Modal */}
      <Dialog
        open={Boolean(bookingModalItem)}
        onOpenChange={(open) => {
          if (!open) setBookingModalItem(null);
        }}
      >
        {bookingModalItem && (
          <DialogContent
            size="sm"
            hideCloseButton
            className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900 text-slate-900 dark:text-white"
          >
            <DialogTitle className="text-lg font-bold mb-1">{t("modalTitle")}</DialogTitle>
            <DialogDescription className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              {t("modalDesc", {
                name: bookingModalItem.object.name,
                start: bookingModalItem.startDate,
                end: bookingModalItem.endDate,
                nights: bookingModalItem.nights,
              })}
            </DialogDescription>

            {bookingSuccess ? (
              <div className="flex flex-col items-center justify-center p-6 text-center text-emerald-600 dark:text-emerald-400 space-y-2">
                <CheckCircle2 className="w-12 h-12" />
                <h4 className="font-bold text-sm">{t("successTitle")}</h4>
                <p className="text-xs text-slate-500">
                  {t("successDesc")}
                </p>
              </div>
            ) : (
              <form onSubmit={handleConfirmBooking} className="space-y-4">
                {/* required={false}: inputs keep their native required attribute but no asterisk is shown, as before */}
                <FormField label={t("nameLabel")} required={false} labelVariant="booking">
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder={t("namePlaceholder")}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-950/70 p-2.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
                  />
                </FormField>

                <FormField label={t("emailLabel")} required={false} labelVariant="booking">
                  <input
                    type="email"
                    required
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder={t("emailPlaceholder")}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-950/70 p-2.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
                  />
                </FormField>

                <FormField label={t("phoneLabel")} labelVariant="booking">
                  <input
                    type="tel"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder={t("phonePlaceholder")}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-950/70 p-2.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
                  />
                </FormField>

                <div className="border-t border-slate-200 dark:border-slate-800 pt-3 flex items-center justify-between">
                  <span className="text-xs text-slate-500">{t("totalLabel")}</span>
                  <span className="text-sm font-bold text-sky-700 dark:text-sky-400">
                    {bookingModalItem.totalPrice.toLocaleString(intlTag)} SEK
                  </span>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setBookingModalItem(null)}
                  >
                    {t("cancel")}
                  </Button>
                  <Button
                    type="submit"
                    variant="default"
                    size="sm"
                    loading={createMutation.isPending}
                  >
                    <span>{t("submitButton")}</span>
                  </Button>
                </div>
              </form>
            )}
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
