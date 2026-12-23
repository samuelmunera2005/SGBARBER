export const BUSINESS = {
  name: "SG Barber",
  owner: "Samuel Gómez Agudelo",
  whatsapp: "573043004442", // wa.me format (country code + number)
  whatsappDisplay: "+57 304 300 4442",
  serviceName: "Corte completo",
  serviceDescription: "Corte, barba, cejas, masaje capilar y mascarilla exfoliante",
  servicePrice: 30000,
  serviceDurationMin: 60,
  birthdayPrice: 15000,
  loyaltyEvery: 10,
  travelBufferMin: 30,
  coverage: "Medellín, Bello y zona sur",
  timeZone: "America/Bogota",
} as const;

export const DEFAULT_MUNICIPALITIES = [
  { name: "Medellín", fee: 5000, sort_order: 1 },
  { name: "Bello", fee: 10000, sort_order: 2 },
  { name: "Envigado", fee: 15000, sort_order: 3 },
  { name: "Itagüí", fee: 15000, sort_order: 4 },
  { name: "Sabaneta", fee: 15000, sort_order: 5 },
  { name: "La Estrella", fee: 15000, sort_order: 6 },
  { name: "Caldas", fee: 15000, sort_order: 7 },
] as const;

export const STATUS_LABELS: Record<string, string> = {
  pending: "Pendiente",
  confirmed: "Confirmado",
  completed: "Atendido",
  cancelled: "Cancelado",
  no_show: "No asistió",
  rejected: "Rechazado",
};

export function formatCOP(value: number) {
  return value.toLocaleString("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  });
}

export function normalizePhone(raw: string) {
  let digits = (raw || "").replace(/\D/g, "");
  // Accept local 10-digit numbers (3xxxxxxxxx) and normalize to 57...
  if (digits.length === 10 && digits.startsWith("3")) digits = "57" + digits;
  // If starts with 57 and has 12 digits, ok
  return digits;
}

export function isValidPhone(raw: string) {
  const d = normalizePhone(raw);
  return d.length >= 10 && d.length <= 13;
}

export function whatsappLink(phone: string, text: string) {
  const p = normalizePhone(phone);
  return `https://wa.me/${p}?text=${encodeURIComponent(text)}`;
}

export function mapsLink(address: string, municipality: string) {
  const q = `${address}, ${municipality}, Antioquia, Colombia`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

export function getBirthdayPromo(args: {
  birthday: string | null | undefined; // YYYY-MM-DD
  appointmentDate: string; // YYYY-MM-DD
  birthdayYearUsed: number | null | undefined;
  servicePrice: number;
  birthdayPrice: number;
}) {
  const { birthday, appointmentDate, birthdayYearUsed, servicePrice, birthdayPrice } = args;
  if (!birthday) return { applies: false, discount: 0, reason: "" };
  const b = birthday.slice(5, 10); // MM-DD
  const a = appointmentDate.slice(5, 10);
  const year = Number(appointmentDate.slice(0, 4));
  if (b !== a) return { applies: false, discount: 0, reason: "" };
  if (birthdayYearUsed === year) {
    return { applies: false, discount: 0, reason: "Promo de cumpleaños ya usada este año" };
  }
  return {
    applies: true,
    discount: Math.max(0, servicePrice - birthdayPrice),
    reason: "Promo cumpleaños",
  };
}

export function computeTotal(args: {
  servicePrice: number;
  travelFee: number;
  loyaltyApplies: boolean;
  birthdayDiscount: number; // discount amount on service
}) {
  const { servicePrice, travelFee, loyaltyApplies, birthdayDiscount } = args;
  // Loyalty (10th cut) wins over birthday. Domicilio always charged.
  if (loyaltyApplies) {
    return {
      discount: servicePrice,
      total: travelFee,
      promoType: "loyalty" as const,
      promoLabel: "Corte gratis (10º corte)",
    };
  }
  if (birthdayDiscount > 0) {
    return {
      discount: birthdayDiscount,
      total: servicePrice - birthdayDiscount + travelFee,
      promoType: "birthday" as const,
      promoLabel: "Promo cumpleaños",
    };
  }
  return {
    discount: 0,
    total: servicePrice + travelFee,
    promoType: null,
    promoLabel: null,
  };
}
