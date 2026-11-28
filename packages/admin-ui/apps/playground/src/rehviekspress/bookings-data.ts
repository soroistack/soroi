import type { BadgeTone } from "@kaarel/admin-ui";

export type BookingStatus = "done" | "waiting" | "next" | "accepted" | "cancelled" | "noShow";

export interface Booking {
  id: string;
  day: string;
  time: string;
  name: string;
  phone: string;
  plate: string;
  service: string;
  address: string;
  priceCents: number;
  status: BookingStatus;
}

export const bookingStatuses: Record<BookingStatus, { label: string; tone: BadgeTone }> = {
  done: { label: "Tehtud", tone: "success" },
  waiting: { label: "Ootel", tone: "neutral" },
  next: { label: "Järgmine", tone: "accent" },
  accepted: { label: "Vastu võetud", tone: "info" },
  cancelled: { label: "Tühistatud", tone: "danger" },
  noShow: { label: "Ei ilmunud", tone: "danger" },
};

export const dayTitles: Record<string, string> = {
  "2026-10-30": "Täna, reede 30.10",
  "2026-10-31": "Laupäev 31.10",
  "2026-11-02": "Esmaspäev 2.11",
};

export const bookings: Booking[] = [
  { id: "b1", day: "2026-10-30", time: "09:00", name: "Kertu Lõhmus", phone: "5341 2290", plate: "123 BRT", service: "Rehvivahetus kuni 16″", address: "Mustamäe tee 44, Tallinn", priceCents: 4900, status: "done" },
  { id: "b2", day: "2026-10-30", time: "10:30", name: "Mart Tamm", phone: "5566 7781", plate: "487 MKL", service: "Rehvivahetus 17″", address: "Pärnu mnt 102, Tallinn", priceCents: 5900, status: "next" },
  { id: "b3", day: "2026-10-30", time: "12:00", name: "Siim Kallas", phone: "5012 3344", plate: "902 TTA", service: "Rehvivahetus 18″ + hoiustamine", address: "Töökoda, Aiandi tee 19/1", priceCents: 11900, status: "accepted" },
  { id: "b4", day: "2026-10-30", time: "13:30", name: "Anneli Ots", phone: "5890 1122", plate: "655 BCD", service: "Rehvivahetus kuni 16″", address: "Kadaka tee 7, Tallinn", priceCents: 4900, status: "waiting" },
  { id: "b5", day: "2026-10-30", time: "15:00", name: "Priit Mägi", phone: "5223 9087", plate: "311 HJK", service: "Rehvi parandus", address: "Narva mnt 13, Tallinn", priceCents: 3500, status: "cancelled" },
  { id: "b6", day: "2026-10-30", time: "16:30", name: "Liisa Pärn", phone: "5371 6640", plate: "720 LMN", service: "Rehvivahetus 17″", address: "Sõpruse pst 201, Tallinn", priceCents: 5900, status: "accepted" },
  { id: "b7", day: "2026-10-30", time: "18:00", name: "Rasmus Kuusk", phone: "5409 3318", plate: "048 PRS", service: "Rehvivahetus 19″", address: "Viimsi, Randvere tee 8", priceCents: 8900, status: "waiting" },
  { id: "b8", day: "2026-10-31", time: "09:00", name: "Merike Raud", phone: "5612 0045", plate: "561 ABC", service: "Rehvivahetus kuni 16″", address: "Lasnamäe, Punane 16", priceCents: 4900, status: "accepted" },
  { id: "b9", day: "2026-10-31", time: "10:30", name: "Tõnis Vares", phone: "5077 2231", plate: "199 VRS", service: "Rehvivahetus 18″", address: "Töökoda, Aiandi tee 19/1", priceCents: 6900, status: "accepted" },
  { id: "b10", day: "2026-10-31", time: "12:00", name: "Helena Saar", phone: "5398 4412", plate: "882 SRH", service: "Rehvivahetus 17″ + hoiustamine", address: "Kristiine, Tulika 19", priceCents: 10900, status: "noShow" },
  { id: "b11", day: "2026-11-02", time: "09:00", name: "Joosep Kask", phone: "5521 7765", plate: "404 KSK", service: "Rehvivahetus kuni 16″", address: "Pirita tee 26, Tallinn", priceCents: 4900, status: "waiting" },
  { id: "b12", day: "2026-11-02", time: "10:30", name: "Eva Lepik", phone: "5644 1209", plate: "275 LPK", service: "Rehvivahetus 17″", address: "Haabersti, Õismäe tee 78", priceCents: 5900, status: "accepted" },
];

export const euros = new Intl.NumberFormat("et-EE", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});
